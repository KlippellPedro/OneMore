/**
 * Senha, sessao e cookie. Tudo com o `node:crypto` que ja vem no Node - sem
 * bcrypt nem jsonwebtoken. Menos dependencia pra instalar na Discloud, menos
 * modulo nativo pra quebrar em deploy.
 */
import {
  randomBytes, randomUUID, scrypt, timingSafeEqual, createHash,
} from 'node:crypto'
import { promisify } from 'node:util'
import { consultar } from './banco.js'
import { normalizarEmail, emailCanonico, emailValido } from './email.js'

const scryptAsync = promisify(scrypt)

/* ------------------------------------------------------------------ */
/* SENHA                                                               */
/* ------------------------------------------------------------------ */

/**
 * scrypt com custo alto de proposito: derivar a chave leva ~100 ms, o que e
 * irrelevante pra quem digita a senha uma vez e caro pra quem tenta milhoes.
 * N*r*128 = 16 MB por hash, entao maxmem vai explicito - o padrao do Node e
 * 32 MB e estouraria se alguem subisse o N sem perceber.
 */
const N = 16384, R = 8, P = 1, TAM = 64, MAXMEM = 64 * 1024 * 1024

export async function hashSenha(senha) {
  const sal = randomBytes(16)
  const chave = await scryptAsync(senha.normalize('NFKC'), sal, TAM, { N, r: R, p: P, maxmem: MAXMEM })
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${chave.toString('base64')}`
}

export async function conferirSenha(senha, guardado) {
  try {
    const [alg, n, r, p, sal, chave] = String(guardado).split('$')
    if (alg !== 'scrypt') return false
    const esperado = Buffer.from(chave, 'base64')
    const obtido = await scryptAsync(
      senha.normalize('NFKC'), Buffer.from(sal, 'base64'), esperado.length,
      { N: +n, r: +r, p: +p, maxmem: MAXMEM },
    )
    // comparacao de tempo constante: um `===` vazaria, pelo tempo de resposta,
    // quantos bytes do hash foram acertados
    return timingSafeEqual(esperado, obtido)
  } catch {
    return false
  }
}

/* ------------------------------------------------------------------ */
/* SESSAO                                                              */
/* ------------------------------------------------------------------ */

export const COOKIE = 'onemore_sessao'
const DIAS = 90
const DURACAO_MS = DIAS * 24 * 60 * 60 * 1000

/**
 * O token guardado no banco e o SHA-256, nunca o token em si: se alguem ler a
 * tabela, nao consegue se passar por ninguem. SHA-256 puro basta aqui (e nao
 * scrypt, como na senha) porque o token ja tem 256 bits de entropia - nao ha
 * dicionario pra atacar.
 */
const hashToken = t => createHash('sha256').update(t).digest('hex')

export async function criarSessao(usuarioId) {
  const token = randomBytes(32).toString('base64url')
  const expira = new Date(Date.now() + DURACAO_MS)
  await consultar(
    'insert into sessoes (token_hash, usuario_id, expira_em) values ($1, $2, $3)',
    [hashToken(token), usuarioId, expira],
  )
  return { token, expira }
}

export async function usuarioDaSessao(token) {
  if (!token) return null
  const { rows } = await consultar(
    `select u.id, u.email, s.expira_em
       from sessoes s join usuarios u on u.id = s.usuario_id
      where s.token_hash = $1 and s.expira_em > now()`,
    [hashToken(token)],
  )
  if (!rows.length) return null
  // marca atividade sem segurar a resposta - se falhar, nao e motivo pra 500
  consultar('update sessoes set visto_em = now() where token_hash = $1', [hashToken(token)])
    .catch(() => {})
  return { id: rows[0].id, email: rows[0].email }
}

export async function encerrarSessao(token) {
  if (!token) return
  await consultar('delete from sessoes where token_hash = $1', [hashToken(token)])
}

/* ------------------------------------------------------------------ */
/* USUARIO                                                             */
/* ------------------------------------------------------------------ */

// a regra de "mesmo e-mail" mora em email.js (banco.js tambem usa, na migracao)
export { normalizarEmail, emailCanonico, emailValido }

/**
 * Uma conta por pessoa: `email_canonico` tem indice unico no banco (ver
 * banco.js), entao nem duas requisicoes simultaneas conseguem criar a mesma.
 * `email` guarda como a pessoa digitou (em minusculo) - e o que o app mostra.
 */
export async function criarUsuario(email, senha) {
  const id = randomUUID()
  await consultar(
    'insert into usuarios (id, email, email_canonico, senha_hash) values ($1, $2, $3, $4)',
    [id, email, emailCanonico(email), await hashSenha(senha)],
  )
  return { id, email }
}

/**
 * Acha pela forma canonica: quem criou a conta com `p.edro@gmail.com` entra
 * digitando `pedro@gmail.com` - e e a MESMA conta, nao uma segunda. O `order
 * by` so desempata contas antigas que ja colidiam antes desta regra existir:
 * o e-mail exato ganha, e depois a mais antiga.
 */
export async function acharPorEmail(email) {
  const { rows } = await consultar(
    `select id, email, senha_hash, google_sub, email_verificado from usuarios
      where email_canonico = $2
      order by (email = $1) desc, criado_em asc
      limit 1`,
    [email, emailCanonico(email)],
  )
  return rows[0] ?? null
}

/** Senhas que qualquer lista de vazamento tenta primeiro. Minimo 8 caracteres ja filtrou as menores. */
const SENHAS_COMUNS = new Set([
  '12345678', '123456789', '1234567890', '11111111', '00000000', '87654321',
  'password', 'password1', 'password123', 'senha123', 'senha1234', 'minhasenha',
  'qwertyui', 'qwerty123', 'qwertyuiop', 'abcd1234', 'abc12345', 'iloveyou',
  'admin123', 'onemore1', 'onemore123', 'treino123', 'academia', 'musculacao',
  '12341234', '123123123', '1q2w3e4r', 'brasil123', 'corinthians', 'flamengo1',
])

/**
 * Mensagem de erro se a senha nao serve, ou null. Alem do tamanho: nao pode ser
 * uma das senhas mais usadas, nem so repetir um caractere, nem ser o proprio
 * e-mail (ou o comeco dele) - os tres primeiros palpites de quem ataca.
 */
export function problemaNaSenha(senha, email = '') {
  const s = senha.normalize('NFKC').toLowerCase()
  const local = normalizarEmail(email).split('@')[0]
  if (SENHAS_COMUNS.has(s) || /^(.)\1+$/.test(s)) return 'Essa senha é muito comum. Escolha outra.'
  if (email && (s === normalizarEmail(email) || (local.length >= 6 && s === local))) {
    return 'A senha não pode ser igual ao e-mail.'
  }
  return null
}

/* ------------------------------------------------------------------ */
/* REDEFINIR A SENHA POR LINK                                          */
/* ------------------------------------------------------------------ */

/** Quanto tempo o link do e-mail vale. Curto de proposito: e uma chave da conta largada numa caixa de entrada. */
export const VALIDADE_REDEFINICAO_MIN = 60

/** 32 bytes em base64url = 43 caracteres. O formato barra lixo antes de ir ao banco. */
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/

/**
 * Gera o token do link. Como o da sessao, so o SHA-256 vai pro banco: quem ler a
 * tabela nao consegue montar nenhum link. Cada conta tem NO MAXIMO um link
 * valendo - pedir de novo anula o anterior (o e-mail velho nao serve mais).
 */
export async function criarRedefinicao(usuarioId) {
  const token = randomBytes(32).toString('base64url')
  const expira = new Date(Date.now() + VALIDADE_REDEFINICAO_MIN * 60 * 1000)
  await consultar('delete from redefinicoes_senha where usuario_id = $1', [usuarioId])
  await consultar(
    'insert into redefinicoes_senha (token_hash, usuario_id, expira_em) values ($1, $2, $3)',
    [hashToken(token), usuarioId, expira],
  )
  return token
}

/** De quem e este link, se ainda vale (sem gastar o link). Serve pra tela dizer "venceu" antes de a pessoa digitar a senha. */
export async function usuarioDaRedefinicao(token) {
  if (typeof token !== 'string' || !FORMATO_TOKEN.test(token)) return null
  const { rows } = await consultar(
    `select u.id, u.email from redefinicoes_senha r join usuarios u on u.id = r.usuario_id
      where r.token_hash = $1 and r.expira_em > now()`,
    [hashToken(token)],
  )
  return rows[0] ?? null
}

/**
 * Gasta o link e troca a senha NUMA instrucao so: ou os dois acontecem ou
 * nenhum. Dois pedidos simultaneos com o mesmo link nao passam os dois - o
 * delete devolve a linha pra um deles apenas. Depois derruba todas as sessoes
 * (quem redefine quer expulsar quem estiver dentro) e qualquer outro link.
 * Abrir o link prova que a pessoa le aquela caixa: o e-mail passa a contar como
 * verificado (importa pro login com Google, ver google.js).
 * Devolve { id, email } ou null se o link nao vale (errado, vencido, usado).
 */
export async function redefinirComToken(token, novaSenha) {
  if (typeof token !== 'string' || !FORMATO_TOKEN.test(token)) return null
  const hash = await hashSenha(novaSenha)
  const { rows } = await consultar(
    `with gasto as (
       delete from redefinicoes_senha where token_hash = $1 and expira_em > now() returning usuario_id
     )
     update usuarios u set senha_hash = $2, email_verificado = true from gasto where u.id = gasto.usuario_id
     returning u.id, u.email`,
    [hashToken(token), hash],
  )
  if (!rows.length) return null
  await consultar('delete from sessoes where usuario_id = $1', [rows[0].id])
  await consultar('delete from redefinicoes_senha where usuario_id = $1', [rows[0].id])
  return rows[0]
}

/** Como a conta entra: `{ senha, google }`. Conta so do Google nao tem senha. */
export async function metodosDe(usuarioId) {
  const { rows } = await consultar(
    'select senha_hash is not null as senha, google_sub is not null as google from usuarios where id = $1',
    [usuarioId],
  )
  return rows[0] ?? { senha: false, google: false }
}

/** Limpeza periodica: link vencido que ninguem usou. */
export const apagarRedefinicoesVencidas = () =>
  consultar('delete from redefinicoes_senha where expira_em < now()')

/**
 * Fecha as sessoes da conta menos a de quem pediu (o aparelho em maos). Serve
 * pra "sair dos outros aparelhos" e pra trocar a senha estando logado: quem
 * troca quer expulsar quem mais estiver dentro, nao ser expulso junto.
 * Devolve quantas sessoes cairam.
 */
export async function encerrarOutras(usuarioId, tokenAtual) {
  const { rowCount } = await consultar(
    'delete from sessoes where usuario_id = $1 and token_hash <> $2',
    [usuarioId, hashToken(String(tokenAtual ?? ''))],
  )
  return rowCount ?? 0
}

/**
 * Troca so a senha de quem esta logado e acabou de provar a atual. Diferente
 * de redefinirComToken (esqueci a senha): aqui a pessoa provou a atual e a
 * sessao deste aparelho fica.
 */
export async function mudarSenha(usuarioId, novaSenha, tokenAtual) {
  await consultar('update usuarios set senha_hash = $2 where id = $1', [usuarioId, await hashSenha(novaSenha)])
  // um link de "esqueci a senha" que ficou na caixa de entrada nao pode valer depois disso
  await consultar('delete from redefinicoes_senha where usuario_id = $1', [usuarioId])
  return encerrarOutras(usuarioId, tokenAtual)
}

/* ------------------------------------------------------------------ */
/* COOKIE                                                              */
/* ------------------------------------------------------------------ */

export function lerCookie(req, nome) {
  const bruto = req.headers.cookie
  if (!bruto) return null
  for (const parte of bruto.split(';')) {
    const i = parte.indexOf('=')
    if (i < 0) continue
    if (parte.slice(0, i).trim() === nome) {
      return decodeURIComponent(parte.slice(i + 1).trim())
    }
  }
  return null
}

/**
 * Secure so entra quando a requisicao chegou por https - senao o cookie some no
 * `localhost` do desenvolvimento. A Discloud serve https, entao em producao ele
 * e sempre marcado. SameSite=Lax ja barra CSRF vindo de outro site.
 */
function seguro(req) {
  return req.headers['x-forwarded-proto'] === 'https' || process.env.PRODUCAO === '1'
}

export function cookieSessao(req, token, expira) {
  const p = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly', 'SameSite=Lax', 'Path=/',
    `Expires=${expira.toUTCString()}`,
    `Max-Age=${Math.floor(DURACAO_MS / 1000)}`,
  ]
  if (seguro(req)) p.push('Secure')
  return p.join('; ')
}

/**
 * Cookie curto de um fluxo (ex.: a ida e volta do Google): HttpOnly, SameSite=Lax
 * e Secure pelas mesmas regras do da sessao. `maxAge: 0` apaga.
 */
export function cookieSimples(req, nome, valor, { caminho = '/', maxAge }) {
  const p = [`${nome}=${encodeURIComponent(valor)}`, 'HttpOnly', 'SameSite=Lax', `Path=${caminho}`, `Max-Age=${maxAge}`]
  if (seguro(req)) p.push('Secure')
  return p.join('; ')
}

export function cookieLimpo(req) {
  const p = [`${COOKIE}=`, 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=0']
  if (seguro(req)) p.push('Secure')
  return p.join('; ')
}
