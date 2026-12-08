/**
 * O lado social: amigos e convites, cartao, presenca e treino ao vivo, conversas
 * (ver amigos.js, social.js e mensagens.js).
 */
import { avisarAgora } from './push.js'
import {
  validarMensagem, resumoDaMensagem, mensagensDemais, ligacao, naoRecebe, nomeDe, cutucouRecentemente,
  reacaoRepetida, criarMensagem, lerMensagens, marcarLida, naoLidas, listarConversas,
  apagarConversaSeSemVinculo,
} from './mensagens.js'
import {
  normalizarConvite, formatarConvite, uuidValido, validarCartao, meuConvite, novoConvite, apagarConvite,
  adicionarAmigo, removerAmigo, listarAmigos, salvarCartao,
} from './amigos.js'
import {
  validarPulso, presenca, gravarVisto, apagarVisto, usaSocial, amigosComVisto, contarEnvios, montarAmigos,
  versoesDosCartoes, aoVivoDe,
} from './social.js'
import { responder, erro, lerCorpo, LIMITE_CORPO_CONTA, exigirLogin } from './http.js'
import { freadoNoConvite, desfrearConvite } from './freios.js'

/** Cartao de amigos: o cheio (40 dias, 5 treinos, 3 recordes) tem ~2 KB, mais a foto de ate 16 mil caracteres. */
const LIMITE_CORPO_CARTAO = 32 * 1024
/** Sinal de presenca: o cheio leva a foto do treino (ate 25 exercicios de 15 series, ~15 KB); o normal tem 1 a 3 KB. */
const LIMITE_CORPO_PULSO = 24 * 1024
/** Mensagem: ate 1000 caracteres (4 bytes por emoji no pior caso) mais a referencia do treino. */
const LIMITE_CORPO_MENSAGEM = 8 * 1024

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

export const ROTAS = {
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
}
