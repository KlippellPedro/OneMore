/**
 * Login com o Google, feito pelo SERVIDOR: OAuth 2.0 + OpenID Connect, fluxo de
 * codigo com PKCE. A pessoa vai pro Google e volta pra ca; nenhum script do
 * Google roda na pagina. Por isso a CSP do site nao muda e o segredo do cliente
 * nunca chega ao navegador.
 *
 * Ordem das coisas:
 *   1. GET /api/google/entrar  -> guarda state, verifier e nonce num cookie
 *      HttpOnly e manda a pessoa pro Google;
 *   2. o Google devolve pra GET /api/google/retorno?code&state;
 *   3. aqui o codigo vira um id_token (POST direto pro Google, por TLS), o
 *      token e conferido e a conta e escolhida: ja ligada ao Google, ligada
 *      pelo e-mail, ou nova.
 *
 * A parte pura (validar o token, o endereco de volta, escolher a conta) e
 * exportada e testada sem rede; o que toca banco ou internet recebe as
 * dependencias por argumento.
 */
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { consultar } from './banco.js'
import { normalizarEmail, emailCanonico, emailValido } from './email.js'
import { urlPublica } from './correio.js'

const GOOGLE_AUTORIZACAO = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token'

/* ------------------------------------------------------------------ */
/* CONFIGURACAO                                                        */
/* ------------------------------------------------------------------ */

/** So aceita enderecos de maquina local: o desvio de desenvolvimento nunca aponta pra fora. */
const urlLocal = v => {
  try {
    const u = new URL(String(v ?? ''))
    return (u.protocol === 'http:' || u.protocol === 'https:')
      && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname) ? u : null
  } catch { return null }
}

/**
 * `null` quando o Google esta desligado: faltam as chaves, ou (em producao) o
 * endereco publico, de onde sai o redirect_uri. Esse endereco vem SEMPRE da
 * configuracao, nunca do cabecalho Host - que da pra forjar.
 *
 * GOOGLE_AUTH_URL e GOOGLE_TOKEN_URL existem so pra testar com um Google falso
 * (servidor/google-falso.mjs) e sao ignoradas com PRODUCAO=1.
 */
export function lerConfigGoogle(env = process.env) {
  const clientId = String(env.GOOGLE_CLIENT_ID ?? '').trim()
  const segredo = String(env.GOOGLE_CLIENT_SECRET ?? '').trim()
  const base = urlPublica(env)
  if (!clientId || !segredo || !base) return null
  const desvio = env.PRODUCAO === '1' ? null : urlLocal(env.GOOGLE_AUTH_URL)
  const desvioToken = env.PRODUCAO === '1' ? null : urlLocal(env.GOOGLE_TOKEN_URL)
  return {
    clientId,
    segredo,
    redirectUri: `${base}/api/google/retorno`,
    urlAutorizacao: desvio ? desvio.toString() : GOOGLE_AUTORIZACAO,
    urlToken: desvioToken ? desvioToken.toString() : GOOGLE_TOKEN,
    // com o Google falso, a foto tambem vem dele
    origemFalsa: desvio ? desvio.origin : null,
  }
}

export const googleConfigurado = (env = process.env) => !!lerConfigGoogle(env)

/* ------------------------------------------------------------------ */
/* ENDERECO DE VOLTA E DESAFIO                                         */
/* ------------------------------------------------------------------ */

/**
 * Pra onde o app volta depois do Google. So um caminho interno do app (#/...):
 * aceitar qualquer endereco seria um redirecionamento aberto. Qualquer outra
 * coisa vira o inicio.
 */
export const FORMATO_VOLTAR = /^#\/[A-Za-z0-9\-_/?=&]{0,200}$/
export const voltarSeguro = v => (typeof v === 'string' && FORMATO_VOLTAR.test(v) ? v : '#/')
export const intencaoSegura = v => (v === 'conectar' ? 'conectar' : 'entrar')

/** O que o servidor lembra entre ir pro Google e voltar. Cada valor e aleatorio e de uso unico. */
export function novoDesafio() {
  return {
    state: randomBytes(32).toString('base64url'),
    verifier: randomBytes(32).toString('base64url'),
    nonce: randomBytes(16).toString('base64url'),
  }
}

/** PKCE S256: o Google guarda isto e, na troca do codigo, confere que quem troca e quem pediu. */
export const desafioDe = verifier => createHash('sha256').update(verifier).digest('base64url')

export function urlDeAutorizacao(cfg, { state, verifier, nonce }) {
  const u = new URL(cfg.urlAutorizacao)
  u.search = new URLSearchParams({
    client_id: cfg.clientId,
    redirect_uri: cfg.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: desafioDe(verifier),
    code_challenge_method: 'S256',
    nonce,
    prompt: 'select_account',
  }).toString()
  return u.toString()
}

export const NOME_COOKIE = 'onemore_google'

export const empacotarDesafio = d => Buffer.from(JSON.stringify(d), 'utf8').toString('base64url')

/** Le o cookie de volta. Nao confia em nada: formato errado vira null, e voltar/intencao sao revalidados. */
export function abrirDesafio(texto) {
  try {
    const d = JSON.parse(Buffer.from(String(texto ?? ''), 'base64url').toString('utf8'))
    const ok = k => typeof d?.[k] === 'string' && d[k].length >= 16 && d[k].length <= 128
    if (!ok('state') || !ok('verifier') || !ok('nonce')) return null
    return {
      state: d.state, verifier: d.verifier, nonce: d.nonce,
      voltar: voltarSeguro(d.voltar), intencao: intencaoSegura(d.intencao),
    }
  } catch { return null }
}

/** Comparacao de tempo constante: um `===` entregaria, pelo tempo, quantos caracteres do state bateram. */
export function iguais(a, b) {
  const x = Buffer.from(String(a ?? '')), y = Buffer.from(String(b ?? ''))
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

/** Endereco pra onde o servidor manda a pessoa de volta: a query vai ANTES do #, fora do roteador do app. */
export function destinoDoApp(params, voltar) {
  const q = new URLSearchParams(params).toString()
  return `/${q ? `?${q}` : ''}${voltarSeguro(voltar)}`
}

/* ------------------------------------------------------------------ */
/* ID TOKEN                                                            */
/* ------------------------------------------------------------------ */

/** O id_token e um JWT; aqui so se le o miolo (ver validarIdToken sobre a assinatura). */
export function lerPayloadDoJwt(jwt) {
  const partes = String(jwt ?? '').split('.')
  if (partes.length !== 3) return null
  try {
    const p = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'))
    return p && typeof p === 'object' && !Array.isArray(p) ? p : null
  } catch { return null }
}

const EMISSORES = new Set(['https://accounts.google.com', 'accounts.google.com'])
/** Folga de relogio entre este servidor e o Google. */
const FOLGA_MS = 60_000

// eslint-disable-next-line no-control-regex
const texto = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '')

/**
 * Confere o miolo do id_token e devolve `{ ok: true, sub, email, nome, foto }`
 * ou `{ ok: false, motivo }`.
 *
 * A assinatura NAO e conferida de proposito: o token chegou direto do Google,
 * numa conexao TLS que NOS abrimos (troca do codigo), e o OpenID Connect Core,
 * secao 3.1.3.7, dispensa a verificacao nesse caso. O que importa conferir e o
 * que diz respeito a ESTE login: quem emitiu, pra quem, ate quando, o nonce e
 * se o Google garante que o e-mail e da pessoa. Nunca use esta funcao pra um
 * token que veio do navegador.
 */
export function validarIdToken(p, { clientId, nonce, agora = Date.now() }) {
  if (!p || typeof p !== 'object') return { ok: false, motivo: 'token ilegivel' }
  if (!EMISSORES.has(p.iss)) return { ok: false, motivo: 'emissor' }
  const auds = Array.isArray(p.aud) ? p.aud : [p.aud]
  if (!auds.includes(clientId)) return { ok: false, motivo: 'destinatario' }
  // varios destinatarios: o token precisa ter sido pedido por este cliente
  if (auds.length > 1 && p.azp !== clientId) return { ok: false, motivo: 'azp' }
  if (typeof p.exp !== 'number' || p.exp * 1000 < agora - FOLGA_MS) return { ok: false, motivo: 'vencido' }
  if (!nonce || !iguais(p.nonce, nonce)) return { ok: false, motivo: 'nonce' }
  // o Google manda booleano; clientes antigos mandavam o texto "true"
  if (p.email_verified !== true && p.email_verified !== 'true') return { ok: false, motivo: 'email nao verificado' }
  if (typeof p.sub !== 'string' || !p.sub || p.sub.length > 255) return { ok: false, motivo: 'sub' }
  const email = normalizarEmail(p.email)
  if (!emailValido(email)) return { ok: false, motivo: 'email' }
  return {
    ok: true,
    sub: p.sub,
    email,
    nome: texto(p.name, 60),
    foto: typeof p.picture === 'string' && p.picture.length <= 500 ? p.picture : null,
  }
}

/* ------------------------------------------------------------------ */
/* TROCA DO CODIGO                                                     */
/* ------------------------------------------------------------------ */

/**
 * POST direto pro Google. `buscar` e injetavel (testes). Nao registra o corpo da
 * resposta: so o codigo de erro que o Google da (invalid_grant...), que ajuda a
 * achar configuracao errada sem vazar nada.
 */
export async function trocarCodigo(cfg, { code, verifier }, buscar = fetch) {
  const r = await buscar(cfg.urlToken, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.segredo,
      redirect_uri: cfg.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  })
  const corpo = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`o Google recusou a troca do codigo (${r.status} ${String(corpo?.error ?? '').slice(0, 60)})`)
  if (typeof corpo?.id_token !== 'string') throw new Error('o Google nao devolveu o id_token')
  return corpo
}

/* ------------------------------------------------------------------ */
/* FOTO                                                                */
/* ------------------------------------------------------------------ */

const LIMITE_FOTO = 200 * 1024

/**
 * So baixa de onde o Google guarda foto (googleusercontent.com, por https) -
 * o endereco vem de dentro de um token, mas ainda assim o servidor nao deve sair
 * buscando URL qualquer (SSRF). Com o Google falso de teste, so a origem dele.
 */
export function fotoPermitida(url, cfg) {
  try {
    const u = new URL(url)
    if (cfg?.origemFalsa && u.origin === cfg.origemFalsa) return true
    return u.protocol === 'https:' && (u.hostname === 'googleusercontent.com' || u.hostname.endsWith('.googleusercontent.com'))
  } catch { return false }
}

/** PNG, JPEG ou WEBP pelo conteudo - o Content-Type nao basta (SVG com script e o motivo de nunca aceitar SVG). */
export function tipoDaImagem(buf) {
  if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png'
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** Foto do perfil do Google como data URL (ate 200 KB), ou null. O navegador nunca fala com o Google pra isso. */
export async function baixarFoto(url, cfg, buscar = fetch) {
  if (!url || !fotoPermitida(url, cfg)) return null
  try {
    let alvo = url
    // o Google entrega 96 px por padrao; =s256-c pede um quadrado de 256
    if (!cfg?.origemFalsa || new URL(url).origin !== cfg.origemFalsa) alvo = url.replace(/=s\d+(-c)?$/, '') + '=s256-c'
    // sem seguir redirecionamento: um 302 pra outro lugar fugiria da lista acima
    const r = await buscar(alvo, { signal: AbortSignal.timeout(8000), redirect: 'error' })
    if (!r.ok || !r.body) return null
    const pedacos = []
    let total = 0
    for await (const parte of r.body) {
      total += parte.length
      if (total > LIMITE_FOTO) return null
      pedacos.push(parte)
    }
    const buf = Buffer.concat(pedacos)
    const tipo = tipoDaImagem(buf)
    return tipo ? `data:${tipo};base64,${buf.toString('base64')}` : null
  } catch { return null }
}

/* ------------------------------------------------------------------ */
/* NOME E FOTO PENDENTES                                               */
/* ------------------------------------------------------------------ */

const VALIDADE_PERFIL_MS = 10 * 60 * 1000
const MAX_PERFIS = 5000
const perfis = new Map()

/** O app busca o nome e a foto UMA vez, logo depois de voltar do Google; fica na memoria, nao no banco. */
export function guardarPerfil(usuarioId, { nome, foto }, agora = Date.now()) {
  if (perfis.size >= MAX_PERFIS) perfis.delete(perfis.keys().next().value)
  perfis.set(usuarioId, { nome, foto, ate: agora + VALIDADE_PERFIL_MS })
}

export function tomarPerfil(usuarioId, agora = Date.now()) {
  const p = perfis.get(usuarioId)
  perfis.delete(usuarioId)
  return p && p.ate > agora ? { nome: p.nome, foto: p.foto } : null
}

setInterval(() => {
  const agora = Date.now()
  for (const [id, p] of perfis) if (p.ate < agora) perfis.delete(id)
}, 5 * 60 * 1000).unref()

/* ------------------------------------------------------------------ */
/* QUAL CONTA                                                          */
/* ------------------------------------------------------------------ */

/**
 * Decide quem e a pessoa que voltou do Google. `db` traz as quatro operacoes de
 * banco (porSub, porEmail, ligar, criar) - injetadas pra testar sem Postgres.
 *
 * `intencao: 'entrar'`:
 *   1. ja existe conta com este google_sub: e ela;
 *   2. existe conta com o mesmo e-mail (forma canonica): liga o Google a ela;
 *   3. senao, cria a conta (sem senha).
 * `intencao: 'conectar'`: exige quem esta logado e liga o Google a ESSA conta.
 *
 * Ligar pelo e-mail tem um risco que o Google nao resolve: o cadastro com senha
 * NAO confirma o e-mail. Alguem poderia criar a conta com o e-mail de outra
 * pessoa ANTES dela, e quando ela entrasse com o Google a conta seria ligada -
 * com a senha do outro ainda valendo. Por isso, se a conta tem senha e o e-mail
 * nunca foi confirmado, a ligacao apaga a senha e derruba as sessoes (o Google
 * acabou de provar quem le aquela caixa). Quem e dono de verdade cria outra
 * senha em Conta e seguranca, se quiser.
 *
 * Devolve `{ usuario, como, senhaRemovida }` ou `{ erro }` (sem-sessao, em-uso,
 * ja-tem-google).
 */
export async function escolherConta(google, intencao, sessao, db) {
  if (intencao === 'conectar') {
    if (!sessao) return { erro: 'sem-sessao' }
    const dono = await db.porSub(google.sub)
    if (dono) return dono.id === sessao.id ? { usuario: dono, como: 'conectada', senhaRemovida: false } : { erro: 'em-uso' }
    const mesmoEmail = emailCanonico(google.email) === emailCanonico(sessao.email)
    const r = await db.ligar(sessao.id, google.sub, { confirmarEmail: mesmoEmail, removerSenha: false })
    if (!r) return { erro: 'ja-tem-google' }
    if (r.repetido) return { erro: 'em-uso' }
    return { usuario: { id: sessao.id, email: sessao.email }, como: 'conectada', senhaRemovida: false }
  }

  const porSub = await db.porSub(google.sub)
  if (porSub) return { usuario: porSub, como: 'existente', senhaRemovida: false }

  const porEmail = await db.porEmail(google.email)
  if (porEmail) {
    // o e-mail ja esta ligado a OUTRA identidade do Google: nao se troca isso sem a pessoa pedir
    if (porEmail.google_sub) return { erro: 'em-uso' }
    const removerSenha = !!porEmail.senha_hash && !porEmail.email_verificado
    const r = await db.ligar(porEmail.id, google.sub, { confirmarEmail: true, removerSenha })
    if (!r) return { erro: 'ja-tem-google' }
    if (r.repetido) return { erro: 'em-uso' }
    return { usuario: { id: porEmail.id, email: porEmail.email }, como: 'ligada', senhaRemovida: removerSenha }
  }

  try {
    const usuario = await db.criar(google.email, google.sub)
    return { usuario, como: 'nova', senhaRemovida: false }
  } catch (e) {
    // corrida: alguem criou a conta (ou ligou o Google) entre a checagem e o insert. Olha de novo, uma vez
    if (e.code !== '23505') throw e
    const apos = (await db.porSub(google.sub)) ?? (await db.porEmail(google.email))
    if (!apos) throw e
    return { usuario: { id: apos.id, email: apos.email }, como: 'existente', senhaRemovida: false }
  }
}

/* ------------------------------------------------------------------ */
/* BANCO                                                               */
/* ------------------------------------------------------------------ */

/** As operacoes reais de `escolherConta`. */
export const bancoGoogle = {
  async porSub(sub) {
    const { rows } = await consultar('select id, email, senha_hash from usuarios where google_sub = $1', [sub])
    return rows[0] ?? null
  },

  async porEmail(email) {
    const { rows } = await consultar(
      `select id, email, senha_hash, google_sub, email_verificado from usuarios
        where email_canonico = $2
        order by (email = $1) desc, criado_em asc
        limit 1`,
      [email, emailCanonico(email)],
    )
    return rows[0] ?? null
  },

  /**
   * Grava o google_sub na conta (so se ela ainda nao tem um). Devolve null se
   * a conta ja tem outro Google, `{ repetido: true }` se este Google ja e de outra
   * conta (corrida contra o indice unico), ou `{ ok: true }`.
   */
  async ligar(usuarioId, sub, { confirmarEmail, removerSenha }) {
    try {
      const { rowCount } = await consultar(
        `update usuarios set google_sub = $2,
                email_verificado = email_verificado or $3,
                senha_hash = case when $4 then null else senha_hash end
          where id = $1 and google_sub is null`,
        [usuarioId, sub, confirmarEmail, removerSenha],
      )
      if (!rowCount) return null
    } catch (e) {
      if (e.code === '23505') return { repetido: true }
      throw e
    }
    if (removerSenha) {
      await consultar('delete from sessoes where usuario_id = $1', [usuarioId])
      await consultar('delete from redefinicoes_senha where usuario_id = $1', [usuarioId])
    }
    return { ok: true }
  },

  async criar(email, sub) {
    const id = randomUUID()
    await consultar(
      `insert into usuarios (id, email, email_canonico, senha_hash, google_sub, email_verificado)
       values ($1, $2, $3, null, $4, true)`,
      [id, email, emailCanonico(email), sub],
    )
    return { id, email }
  },
}

/** Solta o Google da conta. So se ela tem senha: sem isso a pessoa se trancaria pra fora. */
export async function desligarGoogle(usuarioId) {
  const { rowCount } = await consultar(
    'update usuarios set google_sub = null where id = $1 and senha_hash is not null and google_sub is not null',
    [usuarioId],
  )
  return rowCount > 0
}
