/**
 * O backup da conta (/api/dados) e os avisos push (ver push.js).
 */
import { promisify } from 'node:util'
import { gzip as gzipCb } from 'node:zlib'
import { consultar } from './banco.js'
import { CABECALHOS_SEGURANCA } from './seguranca.js'
import {
  chaveVapid, validarInscricao, validarAgenda, salvarInscricao, apagarInscricao, salvarAgenda, enviarTeste,
} from './push.js'
import { responder, erro, lerCorpo, LIMITE_CORPO_CONTA, exigirLogin } from './http.js'

/** Agenda de push: ate 200 avisos de ~300 bytes cada. */
const LIMITE_CORPO_AGENDA = 128 * 1024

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

export const ROTAS = {
  'GET /api/push/chave': getChavePush,
  'POST /api/push/inscricao': postInscricao,
  'DELETE /api/push/inscricao': deleteInscricao,
  'PUT /api/push/agenda': putAgenda,
  'POST /api/push/teste': postTestePush,
  'GET /api/dados': getDados,
  'GET /api/dados/versao': getVersao,
  'PUT /api/dados': putDados,
}
