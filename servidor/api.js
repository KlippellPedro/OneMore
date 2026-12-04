/**
 * A API do OneMore. Mora no MESMO servidor que serve o site, sob /api/, e isso
 * e uma decisao de projeto: mesma origem significa zero CORS, zero mixed
 * content e cookie HttpOnly funcionando - que e o unico jeito de guardar
 * sessao sem deixar o token ao alcance de qualquer script da pagina.
 *
 * Rotas:
 *   POST   /api/conta    cria a conta e ja deixa logado (uma conta por e-mail)
 *   DELETE /api/conta    apaga a conta e tudo dela (logado + confirma a senha)
 *   POST   /api/sessao   entra
 *   DELETE /api/sessao   sai
 *   GET    /api/eu       quem esta logado (204 se ninguem)
 *   POST   /api/senha/esqueci    manda por e-mail o link de redefinir a senha (sem login; sempre 204)
 *   POST   /api/senha/link       confere se o link do e-mail ainda vale (sem login)
 *   POST   /api/senha/redefinir  cria a senha nova com o link do e-mail e ja entra (sem login)
 *   PUT    /api/senha        troca a senha sabendo a atual (logado); fecha as OUTRAS sessoes
 *   DELETE /api/sessoes/outras  sai de todos os outros aparelhos, menos este (logado)
 *   GET    /api/config   o que o servidor oferece (hoje: se o login com Google esta ligado)
 *   GET    /api/google/entrar    comeca o login com Google: guarda o desafio e redireciona (302)
 *   GET    /api/google/retorno   o Google volta pra ca com o codigo: confere, escolhe a conta, entra (302)
 *   GET    /api/google/perfil    nome e foto do Google, uma vez so, logo depois de entrar (logado)
 *   DELETE /api/google           desliga o Google da conta; so quem tem senha (logado)
 *   GET    /api/dados    baixa o backup da conta (204 se ainda nao enviou nada)
 *   PUT    /api/dados    sobe o backup da conta
 *   GET    /api/push/chave      chave VAPID publica, pro navegador se inscrever
 *   POST   /api/push/inscricao  este aparelho aceita push (logado)
 *   DELETE /api/push/inscricao  este aparelho nao quer mais (logado)
 *   PUT    /api/push/agenda     os proximos lembretes deste aparelho (logado)
 *   POST   /api/push/teste      manda um aviso agora, pra conferir (logado)
 *   GET    /api/amigos          meu codigo de convite + amigos com o cartao de cada um (logado)
 *   POST   /api/amigos          vira amigo de quem e dono do codigo (logado)
 *   DELETE /api/amigos          desfaz uma amizade, dos dois lados (logado)
 *   POST   /api/amigos/convite  gera ou troca meu codigo de convite (logado)
 *   DELETE /api/amigos/convite  desliga meu codigo: ninguem mais me adiciona (logado)
 *   PUT    /api/amigos/cartao   o resumo que meus amigos veem (logado)
 *   PUT    /api/social/pulso    o sinal deste aparelho (online, treinando) e a resposta com a presenca dos amigos (logado)
 *   GET    /api/social/ao-vivo?id=  a foto do momento do treino de um amigo (logado, so amigo)
 *   GET    /api/conversas       minhas conversas: a ultima mensagem de cada e quantas nao li (logado)
 *   GET    /api/conversas/mensagens?com=&antes=|depois=  uma pagina da conversa (logado, amigo ou equipe)
 *   POST   /api/conversas/mensagens  manda texto, reacao, "bora treinar?" ou treino (logado, amigo ou equipe)
 *   PUT    /api/conversas/lida  marco a conversa como lida (logado)
 *   GET    /api/envios          treinos e dietas que mandaram pra mim, pendentes (logado)
 *   POST   /api/envios          manda treino ou dieta pra amigos (logado)
 *   DELETE /api/envios          usei ou recusei: tira da caixa (logado)
 *   GET    /api/equipe          minha equipe (se sou treinador) e a equipe em que sou aluno (logado)
 *   POST   /api/equipe          cria minha equipe de treinador (logado)
 *   PUT    /api/equipe          muda nome, meu nome ou o codigo da equipe (logado)
 *   DELETE /api/equipe          desfaz minha equipe (logado)
 *   POST   /api/equipe/entrar   entro numa equipe com o codigo, dizendo o que libero (logado)
 *   PUT    /api/equipe/permissoes  mudo o que libero pro treinador (logado)
 *   DELETE /api/equipe/sair     saio da equipe em que sou aluno (logado)
 *   GET    /api/equipe/aluno?id=  o que um aluno meu liberou (logado, treinador)
 *   DELETE /api/equipe/aluno    tiro um aluno da equipe (logado, treinador)
 *   PUT    /api/equipe/prescricao  mando treino ou dieta montados pra um aluno (logado, treinador)
 */
import { promisify } from 'node:util'
import { gzip as gzipCb } from 'node:zlib'
import { consultar, configurado, pronto } from './banco.js'
import { CABECALHOS_SEGURANCA } from './seguranca.js'
import {
  chaveVapid, validarInscricao, validarAgenda, salvarInscricao, apagarInscricao,
  salvarAgenda, enviarTeste, avisarAgora,
} from './push.js'
import {
  validarMensagem, resumoDaMensagem, mensagensDemais, ligacao, naoRecebe, nomeDe, cutucouRecentemente,
  reacaoRepetida, criarMensagem, lerMensagens, marcarLida, naoLidas, listarConversas,
  apagarConversaSeSemVinculo, apagarConversasSemVinculo,
} from './mensagens.js'
import {
  normalizarConvite, formatarConvite, uuidValido, validarCartao,
  meuConvite, novoConvite, apagarConvite, adicionarAmigo, removerAmigo, listarAmigos, salvarCartao,
} from './amigos.js'
import {
  validarPulso, presenca, gravarVisto, apagarVisto, usaSocial, amigosComVisto, contarEnvios,
  montarAmigos, versoesDosCartoes, aoVivoDe,
} from './social.js'
import {
  LIMITE_PACOTE, validarPermissoes, problemaNoPacote, textoLimpo,
  minhaEquipe, equipeQueParticipo, criarEquipe, editarEquipe, apagarEquipe, entrarNaEquipe,
  mudarPermissoes, sairDaEquipe, removerAluno, lerAluno, prescrever,
  recebidos, enviarParaAmigos, resolverEnvio,
} from './equipe.js'
import {
  COOKIE, hashSenha, conferirSenha, criarSessao, usuarioDaSessao, encerrarSessao,
  criarUsuario, acharPorEmail, normalizarEmail, emailCanonico, emailValido, problemaNaSenha,
  mudarSenha, encerrarOutras, lerCookie, cookieSessao, cookieLimpo, cookieSimples, metodosDe,
  criarRedefinicao, usuarioDaRedefinicao, redefinirComToken, VALIDADE_REDEFINICAO_MIN, FORMATO_TOKEN,
} from './auth.js'
import {
  lerConfigGoogle, googleConfigurado, voltarSeguro, intencaoSegura, novoDesafio, urlDeAutorizacao, NOME_COOKIE as COOKIE_GOOGLE,
  empacotarDesafio, abrirDesafio, iguais, destinoDoApp, lerPayloadDoJwt, validarIdToken, trocarCodigo, baixarFoto,
  guardarPerfil, tomarPerfil, escolherConta, bancoGoogle, desligarGoogle,
} from './google.js'
import { mascararEmail } from './email.js'
import { emailConfigurado, enviarEmail, linkDeRedefinicao, urlPublica } from './correio.js'
import { emailRedefinirSenha, emailSenhaAlterada } from './modelos-email.js'

/** O backup inteiro vai num JSON so. 12 MB cobre anos de treino com folga. */
const LIMITE_CORPO = 12 * 1024 * 1024
/** E-mail + senha (ou token + senha): cabe de sobra em 4 KB, mesmo com folga generosa. */
export const LIMITE_CORPO_CONTA = 4 * 1024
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
/** Agenda de push: ate 200 avisos de ~300 bytes cada. */
const LIMITE_CORPO_AGENDA = 128 * 1024
/** Cartao de amigos: o cheio (40 dias, 5 treinos, 3 recordes) tem ~2 KB, mais a foto de ate 16 mil caracteres. */
const LIMITE_CORPO_CARTAO = 32 * 1024
/** Sinal de presenca: o cheio leva a foto do treino (ate 25 exercicios de 15 series, ~15 KB); o normal tem 1 a 3 KB. */
const LIMITE_CORPO_PULSO = 24 * 1024
/** Mensagem: ate 1000 caracteres (4 bytes por emoji no pior caso) mais a referencia do treino. */
const LIMITE_CORPO_MENSAGEM = 8 * 1024

/* ------------------------------------------------------------------ */
/* HELPERS                                                             */
/* ------------------------------------------------------------------ */

function responder(res, status, corpo, cabecalhos = {}) {
  const texto = corpo === undefined ? '' : JSON.stringify(corpo)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CABECALHOS_SEGURANCA,
    ...cabecalhos,
  })
  res.end(texto)
}

const erro = (res, status, msg, cab) => responder(res, status, { erro: msg }, cab)

/**
 * `limite` e por chamada, nao fixo em LIMITE_CORPO: as rotas de conta
 * (e-mail + senha, no maximo umas dezenas de bytes) nao tem motivo pra aceitar
 * o mesmo teto de 12 MB do backup. Sem um limite proprio pra elas, um corpo
 * gigante era lido e bufferizado POR INTEIRO antes de qualquer validacao de
 * campo rodar - poucas requisicoes assim concorrentes ja pressionam os 512 MB
 * de RAM do processo, numa rota que nem exige login. Cortando aqui, durante o
 * streaming, a conexao e derrubada assim que passa do teto - nunca chega a
 * bufferizar o resto.
 */
export function lerCorpo(req, limite = LIMITE_CORPO) {
  return new Promise((ok, falhou) => {
    let tam = 0
    let estourou = false
    const partes = []
    req.on('data', p => {
      if (estourou) return
      tam += p.length
      if (tam > limite) {
        estourou = true
        partes.length = 0
        /**
         * Para de ler, mas NAO derruba a conexao aqui: derrubando antes de
         * responder, o navegador via so "conexao fechada" - e o app mostrava
         * "Sem conexao com o servidor" pra um backup grande demais, que e outra
         * coisa. Quem fecha e o tratarApi, depois que o 413 saiu (ver `fechar`).
         */
        req.pause()
        falhou(Object.assign(new Error('Corpo da requisição grande demais.'), { status: 413, fechar: true }))
        return
      }
      partes.push(p)
    })
    req.on('end', () => {
      if (estourou) return
      if (!partes.length) return ok({})
      try {
        ok(JSON.parse(Buffer.concat(partes).toString('utf8')))
      } catch {
        falhou(Object.assign(new Error('JSON invalido.'), { status: 400 }))
      }
    })
    req.on('error', falhou)
  })
}

/**
 * Freio de forca bruta nas rotas de senha: por IP E por CONTA ao mesmo tempo.
 *
 * So por IP tem um buraco duplo: (1) um atacante com muitos IPs nunca esbarra
 * no limite de nenhum deles individualmente, e pode tentar senha sem fim
 * contra uma conta especifica; (2) mesmo de UM IP so, o cabecalho que decide
 * "qual IP" (ver ipDe) pode ser forjado pra girar a cada requisicao. O freio
 * por conta fecha os dois: ele conta pelo e-mail ALVO, nao por quem esta
 * pedindo, entao continua valendo em qualquer um dos dois casos.
 *
 * E memoria do processo: se o app reinicia, zera - e tudo bem, serve pra
 * travar forca bruta, nao pra ser contabilidade.
 */
const tentativas = new Map()
const JANELA_MS = 15 * 60 * 1000
export const MAX_POR_IP = 10
/**
 * O dobro do limite por IP de proposito: um atacante de UM IP so ja esbarra
 * no limite por IP antes de chegar aqui. Isto so entra em jogo pra quem
 * distribui as tentativas entre pelo menos dois IPs (ou os forja) - travando
 * BEM acima do que uma pessoa de carne e osso erraria a propria senha.
 */
export const MAX_POR_CONTA = 20

/**
 * `X-Forwarded-For` e uma lista "cliente, proxy1, proxy2..." - cada proxy
 * ACRESCENTA ao final o IP de quem conectou nele, sem apagar o que veio antes.
 * Pegar o PRIMEIRO valor (erro comum) pega o que o proprio cliente escreveu no
 * pedido - ele controla esse valor livremente, entao um valor forjado
 * diferente a cada requisicao fazia o freio por IP nunca acumular nada. A
 * Discloud fica entre a internet e este processo, entao o ULTIMO valor da
 * lista e o que ELA viu conectar - esse ninguem de fora forja. (Se um dia
 * entrar um segundo proxy na frente, tipo um CDN, isto precisa contar dois
 * valores do fim pra tras, nao um.)
 */
export function ipDe(req) {
  const bruto = req.headers['x-forwarded-for']
  if (typeof bruto === 'string' && bruto.trim()) {
    const partes = bruto.split(',').map(s => s.trim()).filter(Boolean)
    if (partes.length) return partes[partes.length - 1]
  }
  return req.socket.remoteAddress || '?'
}

function contar(chave, max, janelaMs = JANELA_MS) {
  const agora = Date.now()
  const reg = tentativas.get(chave)
  if (!reg || agora > reg.ate) {
    tentativas.set(chave, { n: 1, ate: agora + janelaMs })
    return false
  }
  reg.n++
  return reg.n > max
}

export const freadoPorIp = req => contar(`ip:${ipDe(req)}`, MAX_POR_IP)
/**
 * Conta pela forma CANONICA: `a@gmail.com`, `a+1@gmail.com`, `a+2@gmail.com`...
 * entram na MESMA conta (ver acharPorEmail), entao se cada grafia tivesse o
 * proprio contador o freio por conta nunca travava - bastava variar o "+".
 */
export const freadoPorConta = email => contar(`conta:${emailCanonico(email)}`, MAX_POR_CONTA)

/**
 * Freio do codigo de convite, por IP e por conta - mesma ideia do login: e um
 * segredo curto sendo adivinhado. Baldes proprios (`convite-*`), pra quem erra
 * codigo de amigo nao travar o proprio login. Sucesso zera os dois, entao so
 * o ERRO acumula: adicionar dez amigos seguidos nao trava ninguem.
 */
export const MAX_CONVITE = 10
export const freadoNoConvite = (req, usuarioId) =>
  contar(`convite-ip:${ipDe(req)}`, MAX_CONVITE) || contar(`convite-conta:${usuarioId}`, MAX_CONVITE)
function desfrearConvite(req, usuarioId) {
  tentativas.delete(`convite-ip:${ipDe(req)}`)
  tentativas.delete(`convite-conta:${usuarioId}`)
}

/**
 * Freios do "esqueci a senha". Por IP (quem dispara pedidos em massa) e por
 * E-MAIL ALVO, 3 por hora: ninguem enche a caixa de entrada de outra pessoa de
 * links. O freio por conta nunca muda a resposta (ver postSenhaEsqueci).
 */
export const MAX_ESQUECI_POR_IP = 8
export const MAX_ESQUECI_POR_CONTA = 3
const HORA_MS = 60 * 60 * 1000
export const esqueciPorIpDemais = req => contar(`esqueci-ip:${ipDe(req)}`, MAX_ESQUECI_POR_IP)
export const esqueciPorContaDemais = email => contar(`esqueci-conta:${emailCanonico(email)}`, MAX_ESQUECI_POR_CONTA, HORA_MS)

/** Sucesso limpa os dois contadores - senao o uso normal ia acumulando ate travar. */
function desfrear(req, email) {
  tentativas.delete(`ip:${ipDe(req)}`)
  tentativas.delete(`conta:${emailCanonico(email)}`)
}

// a cada 30 min joga fora quem ja venceu, pro Map nao virar vazamento de memoria
setInterval(() => {
  const agora = Date.now()
  for (const [chave, reg] of tentativas) if (agora > reg.ate) tentativas.delete(chave)
}, 30 * 60 * 1000).unref()

/* ------------------------------------------------------------------ */
/* ROTAS                                                               */
/* ------------------------------------------------------------------ */

/**
 * Teto de escritas por conta, por minuto. O app legitimo fica longe disso: a
 * publicacao do backup espera 3 s depois da ultima mudanca (no maximo ~20 por
 * minuto treinando), e o resto e ocasional. Isto e rede contra script: sem
 * teto, uma conta logada podia mandar PUT /api/dados de 12 MB sem parar e
 * ocupar o banco e os 512 MB do processo. Memoria do processo, igual ao freio
 * de senha - reiniciar zera, e tudo bem.
 */
export const MAX_ESCRITAS_POR_MINUTO = 120
const escritas = new Map()

export function escritasDemais(usuarioId, agora = Date.now()) {
  const reg = escritas.get(usuarioId)
  if (!reg || agora > reg.ate) {
    escritas.set(usuarioId, { n: 1, ate: agora + 60_000 })
    return false
  }
  reg.n++
  return reg.n > MAX_ESCRITAS_POR_MINUTO
}

setInterval(() => {
  const agora = Date.now()
  for (const [chave, reg] of escritas) if (agora > reg.ate) escritas.delete(chave)
}, 10 * 60 * 1000).unref()

async function exigirLogin(req, res) {
  const u = await usuarioDaSessao(lerCookie(req, COOKIE))
  if (!u) {
    erro(res, 401, 'Entre na sua conta.')
    return null
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && escritasDemais(u.id)) {
    erro(res, 429, 'Muitas alterações seguidas. Espere um minuto.')
    return null
  }
  return u
}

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

const gzip = promisify(gzipCb)

async function getDados(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { rows } = await consultar(
    'select payload, atualizado_em from dados where usuario_id = $1', [u.id],
  )
  if (!rows.length) return responder(res, 204)
  const corpo = { payload: rows[0].payload, atualizadoEm: rows[0].atualizado_em }
  /**
   * Comprimido: e o estado INTEIRO da conta, baixado a cada sincronizacao que
   * achou novidade - com o catalogo de exercicios e alimentos ja passa de
   * 100 KB numa conta nova e chega perto de 2 MB com dois anos de treino e
   * dieta. JSON comprime ~90%, e isso e o 4G de quem esta na academia.
   */
  const texto = JSON.stringify(corpo)
  if (texto.length > 8 * 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
    const comprimido = await gzip(texto, { level: 6 })
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Encoding': 'gzip',
      Vary: 'Accept-Encoding',
      ...CABECALHOS_SEGURANCA,
    })
    return res.end(comprimido)
  }
  responder(res, 200, corpo)
}

/**
 * So o carimbo de tempo, sem o payload. Existe pra sincronizacao continua: o
 * aparelho pergunta "mudou?" de poucos em poucos segundos, e baixar o estado
 * inteiro so pra descobrir que nada mudou seria desperdicio de banda a cada
 * consulta - aqui a resposta tem algumas dezenas de bytes.
 */
async function getVersao(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { rows } = await consultar(
    'select atualizado_em from dados where usuario_id = $1', [u.id],
  )
  responder(res, 200, { atualizadoEm: rows.length ? rows[0].atualizado_em : null })
}

async function putDados(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req)
  const payload = corpo?.payload
  if (!payload || typeof payload !== 'object' || payload.app !== 'onemore') {
    return erro(res, 400, 'Dados inválidos.')
  }
  const { rows } = await consultar(
    `insert into dados (usuario_id, payload, atualizado_em) values ($1, $2, now())
     on conflict (usuario_id) do update set payload = excluded.payload, atualizado_em = now()
     returning atualizado_em`,
    [u.id, payload],
  )
  responder(res, 200, { atualizadoEm: rows[0].atualizado_em })
}

/* ------------------------------------------------------------------ */
/* PUSH (ver servidor/push.js)                                         */
/* ------------------------------------------------------------------ */

async function getChavePush(req, res) {
  const chave = chaveVapid()
  if (!chave) return erro(res, 503, 'Os avisos ainda não estão prontos no servidor. Tente daqui a pouco.')
  responder(res, 200, { chave })
}

async function postInscricao(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const insc = validarInscricao(await lerCorpo(req, LIMITE_CORPO_CONTA))
  if (!insc) return erro(res, 400, 'Inscrição de aviso inválida.')
  await salvarInscricao(u.id, insc)
  responder(res, 200, { ok: true })
}

async function deleteInscricao(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { endpoint } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  if (typeof endpoint === 'string') await apagarInscricao(u.id, endpoint)
  responder(res, 200, { ok: true })
}

async function putAgenda(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req, LIMITE_CORPO_AGENDA)
  if (typeof corpo.endpoint !== 'string') return erro(res, 400, 'Falta o endpoint.')
  const itens = validarAgenda(corpo.itens)
  // 404 e nao 403: o aparelho cuja inscricao sumiu (expirou, outra conta) se reinscreve
  if (!(await salvarAgenda(u.id, corpo.endpoint, itens))) return erro(res, 404, 'Este aparelho não está inscrito nos avisos.')
  responder(res, 200, { avisos: itens.length })
}

async function postTestePush(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { endpoint } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  try {
    if (!(await enviarTeste(u.id, String(endpoint ?? '')))) return erro(res, 404, 'Este aparelho não está inscrito nos avisos.')
  } catch (e) {
    return erro(res, 502, `O serviço de avisos recusou (${e?.statusCode ?? 'sem resposta'}).`)
  }
  responder(res, 200, { ok: true })
}

/* ------------------------------------------------------------------ */
/* AMIGOS (ver servidor/amigos.js)                                     */
/* ------------------------------------------------------------------ */

async function getAmigos(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const [convite, amigos] = await Promise.all([meuConvite(u.id), listarAmigos(u.id)])
  responder(res, 200, { convite: formatarConvite(convite), amigos })
}

async function postConvite(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  responder(res, 200, { convite: formatarConvite(await novoConvite(u.id)) })
}

async function deleteConvite(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  await apagarConvite(u.id)
  responder(res, 200, { ok: true })
}

const MSG_AMIGO = {
  'nao-existe': [404, 'Esse código não existe (ou o dono trocou por outro).'],
  proprio: [400, 'Esse é o seu próprio código.'],
  limite: [409, 'Limite de amigos atingido.'],
}

async function postAmigo(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  if (freadoNoConvite(req, u.id)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const { codigo: bruto } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const codigo = normalizarConvite(bruto)
  if (!codigo) return erro(res, 400, 'Código inválido. Ele tem 8 letras e números, tipo K7Q2-XP9M.')
  const r = await adicionarAmigo(u.id, codigo)
  // ja-amigos nao e erro: usar o codigo de novo so confirma o que ja existe
  if (r.motivo && r.motivo !== 'ja-amigos') return erro(res, ...MSG_AMIGO[r.motivo])
  desfrearConvite(req, u.id)
  const amigo = (await listarAmigos(u.id)).find(a => a.id === r.amigoId) ?? null
  responder(res, r.motivo ? 200 : 201, { amigo, jaEram: r.motivo === 'ja-amigos' })
}

async function deleteAmigo(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { id } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  if (!uuidValido(id)) return erro(res, 400, 'Amigo inválido.')
  await removerAmigo(u.id, id)
  // a conversa vai embora junto, dos dois lados - exceto se ainda ha vinculo de equipe
  await apagarConversaSeSemVinculo(u.id, id.toLowerCase())
  responder(res, 200, { ok: true })
}

async function putCartao(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const cartao = validarCartao((await lerCorpo(req, LIMITE_CORPO_CARTAO)).cartao)
  if (!cartao) return erro(res, 400, 'Cartão inválido.')
  responder(res, 200, { guardado: await salvarCartao(u.id, cartao) })
}

/* ------------------------------------------------------------------ */
/* PRESENCA E TREINO AO VIVO (ver servidor/social.js)                  */
/* ------------------------------------------------------------------ */

/**
 * O aparelho manda o sinal a cada 20 s com o app na tela e recebe de volta tudo
 * que a interface do Social precisa: presenca dos amigos, versoes dos cartoes e
 * quantos envios esperam. Conta sem amigo, codigo nem equipe nao tem pra quem
 * aparecer: nada e guardado e `usaSocial: false` faz o aparelho espacar a pergunta.
 */
async function putPulso(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const pulso = validarPulso(await lerCorpo(req, LIMITE_CORPO_PULSO))
  if (!pulso) return erro(res, 400, 'Sinal inválido.')
  if (!(await usaSocial(u.id))) {
    return responder(res, 200, { usaSocial: false, amigos: [], naoLidas: 0, porAmigo: {}, cartoes: {}, envios: 0 })
  }
  const acao = presenca.registrar(u.id, pulso)
  // escrita no banco so de vez em quando (ver VISTO_GRAVA_MS) e sem esperar resposta de ninguem
  if (acao.gravarVisto) await gravarVisto(u.id)
  if (acao.apagarVisto) await apagarVisto(u.id)
  const [linhas, envios, nao] = await Promise.all([amigosComVisto(u.id), contarEnvios(u.id), naoLidas(u.id)])
  responder(res, 200, {
    usaSocial: true,
    amigos: montarAmigos(linhas),
    naoLidas: nao.total,
    porAmigo: nao.porAmigo,
    cartoes: versoesDosCartoes(linhas),
    envios,
  })
}

async function getAoVivo(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const id = new URL(req.url, 'http://local').searchParams.get('id')
  if (!uuidValido(id)) return erro(res, 400, 'Amigo inválido.')
  const r = await aoVivoDe(u.id, id)
  // 403 tanto pra "nao e amigo" quanto pra "conta que nao existe": nao entrega quem existe
  if (r.negado === 'amigo') return erro(res, 403, 'Só amigos acompanham o treino.')
  if (r.negado === 'privado') return erro(res, 403, 'Esse amigo não deixa acompanhar o treino ao vivo.')
  responder(res, 200, r)
}

/* ------------------------------------------------------------------ */
/* CONVERSAS (ver servidor/mensagens.js)                               */
/* ------------------------------------------------------------------ */

const MSG_SEM_LIGACAO = 'Só dá pra conversar com amigos e com a sua equipe.'
const MSG_SEM_MENSAGENS = 'Essa pessoa não está recebendo mensagens.'

async function getConversas(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  responder(res, 200, { conversas: await listarConversas(u.id) })
}

/** `antes` e `depois` sao a seq de uma mensagem (cursor); ausente = undefined, lixo = NaN. */
function cursor(valor) {
  if (valor == null) return undefined
  const n = Number(valor)
  return Number.isSafeInteger(n) && n >= 0 ? n : NaN
}

async function getMensagens(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const q = new URL(req.url, 'http://local').searchParams
  const com = q.get('com')
  if (!uuidValido(com)) return erro(res, 400, 'Conversa inválida.')
  const antes = cursor(q.get('antes'))
  const depois = cursor(q.get('depois'))
  if (Number.isNaN(antes) || Number.isNaN(depois)) return erro(res, 400, 'Cursor inválido.')
  // 403 tanto pra "nao e amigo" quanto pra "conta que nao existe": nao entrega quem existe
  if (!(await ligacao(u.id, com.toLowerCase()))) return erro(res, 403, MSG_SEM_LIGACAO)
  responder(res, 200, await lerMensagens(u.id, com.toLowerCase(), { antes, depois }))
}

/** Push de mensagem: no maximo um a cada 10 s por par (rajada de reacoes nao vira rajada de avisos). */
const ultimoAviso = new Map()
const AVISO_MIN_MS = 10_000

function avisarDaMensagem(de, m) {
  const chave = `${de}>${m.para}`
  const agora = Date.now()
  if (agora - (ultimoAviso.get(chave) ?? 0) < AVISO_MIN_MS) return
  // quem esta com essa conversa aberta na tela ja esta vendo
  if (presenca.conversaAberta(m.para) === de) return
  ultimoAviso.set(chave, agora)
  if (ultimoAviso.size > 5000) for (const [k, t] of ultimoAviso) if (agora - t > 60_000) ultimoAviso.delete(k)
  nomeDe(de)
    .then(nome => avisarAgora(m.para, {
      id: m.id, tipo: 'mensagem', titulo: nome, corpo: resumoDaMensagem(m), ts: agora,
      rota: `#/social/conversa?id=${de}`, tag: `conv-${de}`,
    }, `m-${de.replace(/-/g, '').slice(0, 20)}`))
    .catch(e => console.error('[mensagens] aviso falhou:', e.message))
}

async function postMensagem(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const m = validarMensagem(await lerCorpo(req, LIMITE_CORPO_MENSAGEM))
  if (!m) return erro(res, 400, 'Mensagem inválida.')
  const lig = await ligacao(u.id, m.com)
  if (!lig) return erro(res, 403, MSG_SEM_LIGACAO)
  if (mensagensDemais(u.id)) return erro(res, 429, 'Você está mandando mensagens rápido demais. Espere um instante.')
  // equipe fala sempre; amigo so se a pessoa deixou
  if (lig === 'amigos' && (await naoRecebe(m.com))) return erro(res, 403, MSG_SEM_MENSAGENS)
  if (m.tipo === 'cutucar' && (await cutucouRecentemente(u.id, m.com))) {
    return erro(res, 429, 'Você já chamou essa pessoa faz pouco tempo.')
  }
  // a mesma reacao ao mesmo treino nao vira duas mensagens
  const repetida = await reacaoRepetida(u.id, m)
  if (repetida) return responder(res, 200, { mensagem: repetida })
  const r = await criarMensagem(u.id, m)
  if (!r) return erro(res, 409, 'Essa mensagem já existe.')
  if (r.nova) avisarDaMensagem(u.id, r.mensagem)
  responder(res, r.nova ? 201 : 200, { mensagem: r.mensagem })
}

async function putLida(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { com } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  if (!uuidValido(com)) return erro(res, 400, 'Conversa inválida.')
  await marcarLida(u.id, com.toLowerCase())
  responder(res, 204)
}

/* ------------------------------------------------------------------ */
/* ENVIOS E EQUIPE (ver servidor/equipe.js)                            */
/* ------------------------------------------------------------------ */

/** Corpo de envio/prescricao: o pacote tem teto proprio, mais uma folga pro resto. */
const LIMITE_CORPO_PACOTE = LIMITE_PACOTE + 8 * 1024

async function getEnvios(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  responder(res, 200, { envios: await recebidos(u.id) })
}

async function postEnvio(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { para, tipo, nome, conteudo } = await lerCorpo(req, LIMITE_CORPO_PACOTE)
  if (!Array.isArray(para) || !para.length) return erro(res, 400, 'Escolha pra quem mandar.')
  const ruim = problemaNoPacote(tipo, conteudo)
  if (ruim) return erro(res, 400, ruim)
  const enviados = await enviarParaAmigos(u.id, para, tipo, textoLimpo(nome, 80) || 'Treino', conteudo)
  if (!enviados) return erro(res, 409, 'Não deu pra mandar: só vai pra amigos, e a caixa deles tem limite.')
  responder(res, 201, { enviados })
}

async function deleteEnvio(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { id } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  await resolverEnvio(u.id, id)
  responder(res, 200, { ok: true })
}

async function getEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const [minha, participo] = await Promise.all([minhaEquipe(u.id), equipeQueParticipo(u.id)])
  responder(res, 200, { minha, participo })
}

async function postEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const nome = textoLimpo(corpo.nome, 60)
  const treinador = textoLimpo(corpo.treinador, 60)
  if (!nome || !treinador) return erro(res, 400, 'Preencha o nome da equipe e o seu nome.')
  if (!(await criarEquipe(u.id, nome, treinador))) return erro(res, 409, 'Você já tem uma equipe.')
  responder(res, 201, { minha: await minhaEquipe(u.id) })
}

async function putEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const corpo = await lerCorpo(req, LIMITE_CORPO_CONTA)
  await editarEquipe(u.id, {
    nome: textoLimpo(corpo.nome, 60), treinador: textoLimpo(corpo.treinador, 60), novoCodigo: corpo.novoCodigo === true,
  })
  responder(res, 200, { minha: await minhaEquipe(u.id) })
}

async function deleteEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  await apagarEquipe(u.id)
  await apagarConversasSemVinculo(u.id)
  responder(res, 200, { ok: true })
}

const MSG_EQUIPE = {
  'nao-existe': [404, 'Esse código de equipe não existe (ou o treinador trocou por outro).'],
  propria: [400, 'Essa é a sua própria equipe.'],
  'ja-tem': [409, 'Você já está em outra equipe. Saia dela antes de entrar nesta.'],
  lotada: [409, 'Essa equipe está lotada.'],
}

async function postEntrarEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  // codigo de equipe e o mesmo tipo de segredo curto do convite de amigo: mesmo freio
  if (freadoNoConvite(req, u.id)) return erro(res, 429, 'Muitas tentativas. Espere uns minutos.')
  const { codigo: bruto, permissoes } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  const codigo = normalizarConvite(bruto)
  if (!codigo) return erro(res, 400, 'Código inválido. Ele tem 8 letras e números, tipo K7Q2-XP9M.')
  const motivo = await entrarNaEquipe(u.id, codigo, permissoes)
  if (motivo) return erro(res, ...MSG_EQUIPE[motivo])
  desfrearConvite(req, u.id)
  responder(res, 200, { participo: await equipeQueParticipo(u.id) })
}

async function putPermissoes(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { permissoes } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  if (!(await mudarPermissoes(u.id, permissoes))) return erro(res, 404, 'Você não está em nenhuma equipe.')
  responder(res, 200, { permissoes: validarPermissoes(permissoes) })
}

async function deleteSairEquipe(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  await sairDaEquipe(u.id)
  await apagarConversasSemVinculo(u.id)
  responder(res, 200, { ok: true })
}

async function getAluno(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const id = new URL(req.url, 'http://local').searchParams.get('id')
  if (!uuidValido(id)) return erro(res, 400, 'Aluno inválido.')
  const aluno = await lerAluno(u.id, id)
  // 404 tanto pra "nao existe" quanto pra "nao e seu aluno": nao entrega quem existe
  if (!aluno) return erro(res, 404, 'Aluno não encontrado na sua equipe.')
  responder(res, 200, aluno)
}

async function deleteAluno(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { id } = await lerCorpo(req, LIMITE_CORPO_CONTA)
  if (!uuidValido(id)) return erro(res, 400, 'Aluno inválido.')
  await removerAluno(u.id, id)
  await apagarConversasSemVinculo(u.id)
  responder(res, 200, { ok: true })
}

async function putPrescricao(req, res) {
  const u = await exigirLogin(req, res)
  if (!u) return
  const { aluno, tipo, nome, conteudo } = await lerCorpo(req, LIMITE_CORPO_PACOTE)
  if (!uuidValido(aluno)) return erro(res, 400, 'Aluno inválido.')
  const ruim = problemaNoPacote(tipo, conteudo)
  if (ruim) return erro(res, 400, ruim)
  const ok = await prescrever(u.id, aluno, tipo, textoLimpo(nome, 80) || (tipo === 'treino' ? 'Treino' : 'Dieta'), conteudo)
  if (!ok) return erro(res, 404, 'Aluno não encontrado na sua equipe.')
  responder(res, 200, { ok: true })
}

const ROTAS = {
  'GET /api/envios': getEnvios,
  'POST /api/envios': postEnvio,
  'DELETE /api/envios': deleteEnvio,
  'GET /api/equipe': getEquipe,
  'POST /api/equipe': postEquipe,
  'PUT /api/equipe': putEquipe,
  'DELETE /api/equipe': deleteEquipe,
  'POST /api/equipe/entrar': postEntrarEquipe,
  'PUT /api/equipe/permissoes': putPermissoes,
  'DELETE /api/equipe/sair': deleteSairEquipe,
  'GET /api/equipe/aluno': getAluno,
  'DELETE /api/equipe/aluno': deleteAluno,
  'PUT /api/equipe/prescricao': putPrescricao,
  'GET /api/amigos': getAmigos,
  'POST /api/amigos': postAmigo,
  'DELETE /api/amigos': deleteAmigo,
  'POST /api/amigos/convite': postConvite,
  'DELETE /api/amigos/convite': deleteConvite,
  'PUT /api/amigos/cartao': putCartao,
  'PUT /api/social/pulso': putPulso,
  'GET /api/social/ao-vivo': getAoVivo,
  'GET /api/conversas': getConversas,
  'GET /api/conversas/mensagens': getMensagens,
  'POST /api/conversas/mensagens': postMensagem,
  'PUT /api/conversas/lida': putLida,
  'GET /api/push/chave': getChavePush,
  'POST /api/push/inscricao': postInscricao,
  'DELETE /api/push/inscricao': deleteInscricao,
  'PUT /api/push/agenda': putAgenda,
  'POST /api/push/teste': postTestePush,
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
  'GET /api/dados': getDados,
  'GET /api/dados/versao': getVersao,
  'PUT /api/dados': putDados,
}

/**
 * Uma linha por requisicao, sucesso ou erro - e nao so quando estoura excecao.
 * Sem isto, a unica visibilidade de erro era `console.error` nos casos que
 * derrubam excecao, e a falha de sincronizacao guardada no proprio aparelho
 * de quem tomou o erro (ver registrarFalha em lib/sync.ts) - que ninguem mais
 * ve sem pedir print. Isto nao manda nada pra lugar nenhum, so loga: o log da
 * Discloud ja da pra somar "quantos 503 hoje" ou "que fracao das tentativas de
 * login volta 401" sem precisar de servico de telemetria nenhum.
 */
function logarAcesso(req, caminho, status, desde) {
  console.log(`[api] ${req.method} ${caminho} -> ${status} (${Date.now() - desde}ms)`)
}

/**
 * Devolve true se tratou a requisicao. O servidor de arquivos so e consultado
 * quando isso retorna false, entao /api nunca cai no index.html.
 */
export async function tratarApi(req, res, caminho) {
  if (caminho !== '/api' && !caminho.startsWith('/api/')) return false
  const desde = Date.now()

  /**
   * CSRF, em camada dupla com o SameSite=Lax do cookie: o navegador informa em
   * `Sec-Fetch-Site` de onde veio a requisicao, e isso um site malicioso nao
   * consegue forjar. Escrita (POST/PUT/DELETE) vinda de OUTRO site e barrada
   * antes de chegar na rota. Nao se compara Origin/Host de proposito: atras do
   * proxy da Discloud o Host pode nao ser o que o navegador digitou, e isso
   * derrubaria o login de todo mundo. Navegador sem o cabecalho (antigo) segue
   * so com o SameSite - e `curl`/scripts, que nao sao vetor de CSRF, tambem.
   */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origem = req.headers['sec-fetch-site']
    if (origem === 'cross-site' || origem === 'same-site') {
      erro(res, 403, 'Requisição de outro site bloqueada.')
      logarAcesso(req, caminho, 403, desde)
      return true
    }
  }

  // sem banco a conta nao funciona, mas o site continua servindo normalmente
  if (!configurado || !pronto) {
    erro(res, 503, 'O servidor ainda não está conectado ao banco. Tente daqui a pouco.')
    logarAcesso(req, caminho, 503, desde)
    return true
  }

  const rota = ROTAS[`${req.method} ${caminho}`]
  if (!rota) {
    erro(res, 404, 'Rota não encontrada.')
    logarAcesso(req, caminho, 404, desde)
    return true
  }

  try {
    await rota(req, res)
  } catch (e) {
    // erro do cliente (400, 413) ja aparece na linha de acesso; stack so pro que e nosso
    if (!e.status || e.status >= 500) console.error(`[api] ${req.method} ${caminho}:`, e)
    if (!res.headersSent) {
      // mensagem generica pra fora: detalhe de erro interno so no log
      erro(res, e.status ?? 500, e.status ? e.message : 'Erro no servidor.',
        e.fechar ? { Connection: 'close' } : undefined)
    }
    // corpo grande demais: o resto nao vai ser lido, entao a conexao fecha depois da resposta
    if (e.fechar) res.once('finish', () => req.destroy())
  }
  logarAcesso(req, caminho, res.statusCode, desde)
  return true
}
