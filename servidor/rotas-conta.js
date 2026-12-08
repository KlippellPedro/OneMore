/**
 * Conta, sessao, senha e login com o Google (ver google.js e auth.js).
 * Cada handler e (req, res); quem despacha e o tratarApi, em api.js.
 */
import { consultar } from './banco.js'
import { CABECALHOS_SEGURANCA } from './seguranca.js'
import {
  COOKIE, hashSenha, conferirSenha, criarSessao, usuarioDaSessao, encerrarSessao, criarUsuario,
  acharPorEmail, normalizarEmail, emailValido, problemaNaSenha, mudarSenha, encerrarOutras, lerCookie,
  cookieSessao, cookieLimpo, cookieSimples, metodosDe, criarRedefinicao, usuarioDaRedefinicao,
  redefinirComToken, VALIDADE_REDEFINICAO_MIN, FORMATO_TOKEN,
} from './auth.js'
import {
  lerConfigGoogle, googleConfigurado, voltarSeguro, intencaoSegura, novoDesafio, urlDeAutorizacao,
  NOME_COOKIE as COOKIE_GOOGLE, empacotarDesafio, abrirDesafio, iguais, destinoDoApp, lerPayloadDoJwt,
  validarIdToken, trocarCodigo, baixarFoto, guardarPerfil, tomarPerfil, escolherConta, bancoGoogle,
  desligarGoogle,
} from './google.js'
import { mascararEmail } from './email.js'
import { emailConfigurado, enviarEmail, linkDeRedefinicao, urlPublica } from './correio.js'
import { emailRedefinirSenha, emailSenhaAlterada } from './modelos-email.js'
import { responder, erro, lerCorpo, LIMITE_CORPO_CONTA, exigirLogin } from './http.js'
import { freadoPorIp, freadoPorConta, esqueciPorIpDemais, esqueciPorContaDemais, desfrear } from './freios.js'

const SENHA_MINIMA = 8
const MSG_EMAIL_EM_USO = 'Já existe uma conta com esse e-mail. Entre nela ou use "Esqueci a senha".'
const MSG_LINK_INVALIDO = 'Esse link venceu ou já foi usado. Peça um novo.'
/**
 * Nenhuma senha de verdade chega perto disso. Sem um teto, um corpo de ate
 * 12 MB (o limite do lerCorpo acima) virava uma senha gigante jogada direto
 * no scrypt - que e caro DE PROPOSITO (16 MB de memoria, ~100 ms por
 * tentativa, ver hashSenha em auth.js). Poucas requisicoes assim ja pressionam
 * CPU e os 512 MB de RAM do processo, e essas rotas nao exigem login.
 */
export const SENHA_MAXIMA = 128

async function postConta(req, res) {
  if (freadoPorIp(req)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')

  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const email = normalizarEmail(corpo.email)
  const senha = String(corpo.senha ?? '')

  if (!emailValido(email)) return erro(res, 400, 'E-mail inválido.')
  if (senha.length < SENHA_MINIMA) {
    return erro(res, 400, `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
  }
  if (senha.length > SENHA_MAXIMA) {
    return erro(res, 400, `A senha pode ter no máximo ${SENHA_MAXIMA} caracteres.`)
  }
  const ruim = problemaNaSenha(senha, email)
  if (ruim) return erro(res, 400, ruim)
  // pela forma canonica: a+x@gmail.com e a.b@gmail.com sao a mesma caixa
  if (await acharPorEmail(email)) return erro(res, 409, MSG_EMAIL_EM_USO)

  let usuario
  try {
    usuario = await criarUsuario(email, senha)
  } catch (e) {
    // corrida entre dois cadastros do mesmo e-mail: o unique do banco decide
    if (e.code === '23505') return erro(res, 409, MSG_EMAIL_EM_USO)
    throw e
  }

  const { token, expira } = await criarSessao(usuario.id)
  desfrear(req, email)
  responder(res, 201, { email: usuario.email }, { 'Set-Cookie': cookieSessao(req, token, expira) })
}

/**
 * Apaga a conta e tudo que e dela. Exige a SENHA de novo (ou, na conta so do
 * Google, que nao tem senha, o proprio e-mail digitado), mesmo logado: um
 * celular desbloqueado e esquecido por ai nao pode ser o bastante pra apagar
 * (ou, pior, pra um terceiro apagar) anos de treino. As tabelas filhas
 * (sessoes, dados, push_inscricoes, push_avisos, convites, amizades, cartoes,
 * equipes, equipe_membros e envios) saem junto por `on delete cascade` - ver
 * banco.js. Os dados DESTE aparelho ficam: sao da pessoa.
 */
async function deleteConta(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const senha = String(corpo.senha ?? '').slice(0, SENHA_MAXIMA)
  // mesmo freio do login: aqui a senha tambem esta sendo adivinhada
  if (freadoPorConta(u.email)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const { rows } = await consultar('select senha_hash from usuarios where id = $1', [u.id])
  if (!rows.length) return erro(res, 401, 'Entre na sua conta.')
  if (rows[0].senha_hash) {
    if (!(await conferirSenha(senha, rows[0].senha_hash))) return erro(res, 401, 'Senha incorreta.')
  } else if (normalizarEmail(corpo.confirmacao) !== normalizarEmail(u.email)) {
    // conta so do Google nao tem senha: digitar o e-mail e o "tem certeza?"
    return erro(res, 400, 'Digite o e-mail da conta pra confirmar.')
  }
  await consultar('delete from usuarios where id = $1', [u.id])
  desfrear(req, u.email)
  responder(res, 200, { ok: true }, { 'Set-Cookie': cookieLimpo(req) })
}

/**
 * "Esqueci a senha": manda por e-mail um link de uso unico (1 hora) que abre a
 * tela de criar senha nova.
 *
 * A resposta e SEMPRE a mesma - 204 - exista a conta ou nao, esteja o freio
 * por conta estourado ou nao, e o resto do trabalho roda DEPOIS de responder:
 * assim nem a mensagem nem o tempo entregam quem tem conta aqui (a mesma
 * logica do login). O que muda a resposta e so o que nao depende da conta:
 * e-mail com formato invalido (400), freio por IP (429) e servidor sem
 * provedor de e-mail (503).
 */
async function postSenhaEsqueci(req, res) {
  if (esqueciPorIpDemais(req)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const email = normalizarEmail(corpo.email)
  if (!emailValido(email)) return erro(res, 400, 'E-mail inválido.')
  if (!emailConfigurado()) {
    console.error('[senha] pedido de redefinicao, mas o envio de e-mail nao esta configurado (veja .env.example)')
    return erro(res, 503, 'O envio de e-mail não está disponível agora. Tente mais tarde.')
  }
  responder(res, 204)
  try {
    await mandarLinkDeRedefinicao(email)
  } catch (e) {
    // so no log: a resposta ja saiu, e dizer "falhou" entregaria que a conta existe
    console.error('[senha] nao consegui mandar o link de redefinicao:', e.message)
  }
}

/** O trabalho do "esqueci a senha" depois que a resposta saiu. Exportado pros testes. */
export async function mandarLinkDeRedefinicao(email) {
  // conta o e-mail ALVO existindo ou nao: ninguem enche a caixa de outra pessoa
  if (esqueciPorContaDemais(email)) return
  const usuario = await acharPorEmail(email)
  if (!usuario) return
  const token = await criarRedefinicao(usuario.id)
  const modelo = emailRedefinirSenha({
    email: usuario.email, link: linkDeRedefinicao(token),
    validadeMin: VALIDADE_REDEFINICAO_MIN, urlBase: urlPublica(),
  })
  await enviarEmail({ para: usuario.email, ...modelo })
}

/**
 * A tela de redefinir confere o link ANTES de a pessoa digitar a senha: link
 * vencido ou ja usado avisa na hora, em vez de depois do esforco. Nao gasta o
 * link. O token tem 256 bits - nao ha o que adivinhar -, mas o freio por IP vale.
 */
async function postSenhaLink(req, res) {
  if (freadoPorIp(req)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const usuario = await usuarioDaRedefinicao(String(corpo.token ?? '').slice(0, 64))
  if (!usuario) return erro(res, 410, MSG_LINK_INVALIDO)
  responder(res, 200, { email: mascararEmail(usuario.email) })
}

/**
 * Cria a senha nova com o link do e-mail. Gasta o link, derruba todas as
 * sessoes da conta e ja deixa este aparelho logado: abrir o link no e-mail
 * prova que a pessoa e dona da caixa.
 */
async function postSenhaRedefinir(req, res) {
  if (freadoPorIp(req)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const token = String(corpo.token ?? '').slice(0, 64)
  const senha = String(corpo.senha ?? '')

  if (senha.length < SENHA_MINIMA) {
    return erro(res, 400, `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
  }
  if (senha.length > SENHA_MAXIMA) {
    return erro(res, 400, `A senha pode ter no máximo ${SENHA_MAXIMA} caracteres.`)
  }
  // confere o link antes (barato) pra senha fraca nao gastar o link, e porque
  // a regra "nao pode ser o e-mail" precisa saber de quem e a conta
  const dono = FORMATO_TOKEN.test(token) ? await usuarioDaRedefinicao(token) : null
  if (!dono) return erro(res, 410, MSG_LINK_INVALIDO)
  const ruim = problemaNaSenha(senha, dono.email)
  if (ruim) return erro(res, 400, ruim)

  const usuario = await redefinirComToken(token, senha)
  if (!usuario) return erro(res, 410, MSG_LINK_INVALIDO)

  const { token: sessao, expira } = await criarSessao(usuario.id)
  desfrear(req, usuario.email)
  avisarSenhaAlterada(usuario.email)
  responder(res, 200, { email: usuario.email }, { 'Set-Cookie': cookieSessao(req, sessao, expira) })
}

/** Aviso "sua senha foi alterada". Sem esperar: se o e-mail falhar, a troca ja valeu. */
function avisarSenhaAlterada(email) {
  if (!emailConfigurado()) return
  const quando = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }) + ' (horário de Brasília)'
  enviarEmail({ para: email, ...emailSenhaAlterada({ email, quando, urlBase: urlPublica() }) })
    .catch(e => console.error('[senha] nao consegui mandar o aviso de senha alterada:', e.message))
}

/**
 * Troca a senha de quem JA esta logado. Exige a senha atual: um celular
 * desbloqueado e esquecido por ai nao pode ser o bastante pra trancar o dono
 * pra fora da propria conta. A atual esta sendo adivinhada aqui, entao passa
 * pelo mesmo freio por conta do login.
 *
 * Fecha as outras sessoes (nao a deste aparelho) e manda o aviso de senha
 * alterada por e-mail.
 */
async function putSenha(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const nova = String(corpo.nova ?? '')
  const atual = String(corpo.atual ?? '').slice(0, SENHA_MAXIMA)

  if (nova.length < SENHA_MINIMA) {
    return erro(res, 400, `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres.`)
  }
  if (nova.length > SENHA_MAXIMA) {
    return erro(res, 400, `A senha pode ter no máximo ${SENHA_MAXIMA} caracteres.`)
  }
  const ruim = problemaNaSenha(nova, u.email)
  if (ruim) return erro(res, 400, ruim)

  const { rows } = await consultar('select senha_hash from usuarios where id = $1', [u.id])
  if (!rows.length) return erro(res, 401, 'Entre na sua conta.')
  // conta que entrou so pelo Google ainda nao tem senha: nao ha atual pra conferir
  const temSenha = !!rows[0].senha_hash
  if (temSenha) {
    if (freadoPorConta(u.email)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
    if (!(await conferirSenha(atual, rows[0].senha_hash))) return erro(res, 401, 'A senha atual está incorreta.')
    if (nova === atual) return erro(res, 400, 'A nova senha precisa ser diferente da atual.')
  }

  await mudarSenha(u.id, nova, lerCookie(req, COOKIE))
  desfrear(req, u.email)
  avisarSenhaAlterada(u.email)
  responder(res, 204)
}

/** "Sair dos outros aparelhos": derruba toda sessao da conta menos a deste aparelho. */
async function deleteSessoesOutras(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  responder(res, 200, { encerradas: await encerrarOutras(u.id, lerCookie(req, COOKIE)) })
}

async function postSessao(req, res) {
  if (freadoPorIp(req)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')

  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const email = normalizarEmail(corpo.email)
  /**
   * Corta ANTES de qualquer hash, sem virar mensagem de erro nova: e um
   * segredo sendo ADIVINHADO (login), e o excesso so vira mais um jeito de
   * errar - a mesma resposta generica de "senha incorreta" logo abaixo.
   */
  const senha = String(corpo.senha ?? '').slice(0, SENHA_MAXIMA)

  // pelo e-mail ALVO, nao pelo IP de quem pede - mesmo motivo do postSenhaRedefinir
  if (freadoPorConta(email)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')

  const usuario = await acharPorEmail(email)
  /**
   * Mesma mensagem pra e-mail inexistente e senha errada, de proposito: dizer
   * "esse e-mail nao existe" entrega quem tem conta aqui. E quando o usuario
   * nao existe ainda assim roda um hash descartavel, senao a resposta voltaria
   * rapido demais e o tempo entregaria a mesma informacao.
   */
  // conta so do Google (sem senha) tambem roda o hash descartavel: senao a resposta
  // rapida entregaria que "esse e-mail existe, mas entra pelo Google"
  const ok = usuario?.senha_hash
    ? await conferirSenha(senha, usuario.senha_hash)
    : (await hashSenha(senha), false)
  if (!ok) return erro(res, 401, 'E-mail ou senha incorretos.')

  const { token, expira } = await criarSessao(usuario.id)
  desfrear(req, email)
  responder(res, 200, { email: usuario.email }, { 'Set-Cookie': cookieSessao(req, token, expira) })
}

async function deleteSessao(req, res) {
  await encerrarSessao(lerCookie(req, COOKIE))
  responder(res, 200, { ok: true }, { 'Set-Cookie': cookieLimpo(req) })
}

async function getEu(req, res) {
  const u = await usuarioDaSessao(lerCookie(req, COOKIE))
  if (!u) return responder(res, 204)
  responder(res, 200, { email: u.email, metodos: await metodosDe(u.id) })
}

/* ------------------------------------------------------------------ */
/* LOGIN COM O GOOGLE (ver servidor/google.js)                         */
/* ------------------------------------------------------------------ */

function redirecionar(res, destino, cookies = []) {
  res.writeHead(302, {
    Location: destino,
    'Cache-Control': 'no-store',
    ...CABECALHOS_SEGURANCA,
    ...(cookies.length ? { 'Set-Cookie': cookies } : {}),
  })
  res.end()
}

/**
 * Hooks de teste: o e2e e o Google falso trocam a troca do codigo e o download da
 * foto. Em producao nunca sao tocados.
 */
export const googleDeps = { trocarCodigo, baixarFoto, banco: bancoGoogle }

/** O app pergunta isto ao abrir a tela de entrada: sem chaves do Google, o botao nem aparece. */
async function getConfig(req, res) {
  responder(res, 200, { google: googleConfigurado() })
}

/**
 * Comeca o login: sorteia state, verifier e nonce, guarda no cookie (HttpOnly,
 * so pra /api/google, 10 min) e manda a pessoa pro Google. O `voltar` so vale se
 * for um caminho interno do app - ver voltarSeguro.
 */
async function getGoogleEntrar(req, res) {
  const q = new URL(req.url, 'http://local').searchParams
  const voltar = voltarSeguro(q.get('voltar'))
  const cfg = lerConfigGoogle()
  if (!cfg) return redirecionar(res, destinoDoApp({ google: 'erro' }, voltar))
  const desafio = novoDesafio()
  const cookie = cookieSimples(req, COOKIE_GOOGLE, empacotarDesafio({
    ...desafio, voltar, intencao: intencaoSegura(q.get('intencao')),
  }), { caminho: '/api/google', maxAge: 600 })
  redirecionar(res, urlDeAutorizacao(cfg, desafio), [cookie])
}

/**
 * O Google volta pra ca. Tudo que pode dar errado termina num redirecionamento
 * pro app com `?google=erro` (ou `cancelado`): a pessoa nunca fica numa tela
 * de erro do servidor, e a mensagem nunca diz o motivo (nao ha o que ela fazer).
 */
async function getGoogleRetorno(req, res) {
  const q = new URL(req.url, 'http://local').searchParams
  const desafio = abrirDesafio(lerCookie(req, COOKIE_GOOGLE))
  const voltar = desafio?.voltar ?? '#/'
  const apagar = cookieSimples(req, COOKIE_GOOGLE, '', { caminho: '/api/google', maxAge: 0 })
  const sair = (params, extra = []) => redirecionar(res, destinoDoApp(params, voltar), [apagar, ...extra])

  const cfg = lerConfigGoogle()
  if (!cfg || !desafio) return sair({ google: 'erro' })
  if (freadoPorIp(req)) return sair({ google: 'erro' })
  // o state vem ANTES de tudo: sem ele nao e uma volta do login que NOS comecamos
  if (!iguais(q.get('state'), desafio.state)) return sair({ google: 'erro' })
  if (q.get('error')) return sair({ google: q.get('error') === 'access_denied' ? 'cancelado' : 'erro' })
  const code = q.get('code')
  if (!code || code.length > 2048) return sair({ google: 'erro' })

  let google, resultado, sessaoAtual
  try {
    const tokens = await googleDeps.trocarCodigo(cfg, { code, verifier: desafio.verifier })
    const v = validarIdToken(lerPayloadDoJwt(tokens.id_token), { clientId: cfg.clientId, nonce: desafio.nonce })
    if (!v.ok) {
      console.error(`[google] id_token recusado: ${v.motivo}`)
      return sair({ google: 'erro' })
    }
    google = v
    sessaoAtual = desafio.intencao === 'conectar' ? await usuarioDaSessao(lerCookie(req, COOKIE)) : null
    resultado = await escolherConta(google, desafio.intencao, sessaoAtual, googleDeps.banco)
  } catch (e) {
    console.error('[google] o login falhou:', e.message)
    return sair({ google: 'erro' })
  }
  if (resultado.erro) return sair({ google: resultado.erro })

  const { usuario, como, senhaRemovida } = resultado
  // nome e foto ficam na memoria por 10 min pro app preencher o perfil (ver getGooglePerfil)
  guardarPerfil(usuario.id, { nome: google.nome, foto: google.foto })

  if (desafio.intencao === 'conectar') {
    return sair({ conectou: 'google' })
  }
  const { token, expira } = await criarSessao(usuario.id)
  desfrear(req, usuario.email)
  sair({ entrou: 'google', ...(como === 'nova' ? { conta: 'nova' } : {}), ...(senhaRemovida ? { senha: 'removida' } : {}) },
    [cookieSessao(req, token, expira)])
}

/** Nome e foto do Google, uma vez, pro app preencher o que a pessoa ainda nao tem. */
async function getGooglePerfil(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const p = tomarPerfil(u.id)
  if (!p) return responder(res, 204)
  const foto = p.foto ? await googleDeps.baixarFoto(p.foto, lerConfigGoogle()) : null
  responder(res, 200, { nome: p.nome, foto })
}

/** Solta o Google da conta. Sem senha nao pode: a pessoa ficaria sem jeito de entrar. */
async function deleteGoogle(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  if (!(await desligarGoogle(u.id))) {
    const m = await metodosDe(u.id)
    return m.google
      ? erro(res, 400, 'Crie uma senha antes de desconectar o Google, senão você perde o acesso à conta.')
      : erro(res, 400, 'Esta conta não está ligada ao Google.')
  }
  responder(res, 204)
}

export const ROTAS = {
  'POST /api/conta': postConta,
  'DELETE /api/conta': deleteConta,
  'POST /api/sessao': postSessao,
  'DELETE /api/sessao': deleteSessao,
  'GET /api/eu': getEu,
  'GET /api/config': getConfig,
  'GET /api/google/entrar': getGoogleEntrar,
  'GET /api/google/retorno': getGoogleRetorno,
  'GET /api/google/perfil': getGooglePerfil,
  'DELETE /api/google': deleteGoogle,
  'POST /api/senha/esqueci': postSenhaEsqueci,
  'POST /api/senha/link': postSenhaLink,
  'POST /api/senha/redefinir': postSenhaRedefinir,
  'PUT /api/senha': putSenha,
  'DELETE /api/sessoes/outras': deleteSessoesOutras,
}
