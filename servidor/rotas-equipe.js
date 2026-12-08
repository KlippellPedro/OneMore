/**
 * Envios de treino e dieta entre amigos, equipe do personal e prescricao (ver equipe.js).
 */
import { apagarConversasSemVinculo } from './mensagens.js'
import { normalizarConvite, uuidValido } from './amigos.js'
import {
  LIMITE_PACOTE, validarPermissoes, problemaNoPacote, textoLimpo, minhaEquipe, equipeQueParticipo,
  criarEquipe, editarEquipe, apagarEquipe, entrarNaEquipe, mudarPermissoes, sairDaEquipe, removerAluno,
  lerAluno, prescrever, recebidos, enviarParaAmigos, resolverEnvio,
} from './equipe.js'
import { responder, erro, lerCorpo, LIMITE_CORPO_CONTA, exigirLogin } from './http.js'
import { freadoNoConvite, desfrearConvite } from './freios.js'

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

export const ROTAS = {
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
}
