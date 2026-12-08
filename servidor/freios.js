/**
 * Os freios da API: tudo que conta tentativas na memoria do processo e diz "chega".
 * Forca bruta em senha e em codigo de convite, pedidos de "esqueci a senha" e o teto
 * de escritas por conta. Reiniciar o processo zera - e tudo bem, isto trava abuso,
 * nao faz contabilidade.
 */
import { emailCanonico } from './auth.js'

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

export function contar(chave, max, janelaMs = JANELA_MS) {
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
export function desfrearConvite(req, usuarioId) {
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
export const HORA_MS = 60 * 60 * 1000
export const esqueciPorIpDemais = req => contar(`esqueci-ip:${ipDe(req)}`, MAX_ESQUECI_POR_IP)
export const esqueciPorContaDemais = email => contar(`esqueci-conta:${emailCanonico(email)}`, MAX_ESQUECI_POR_CONTA, HORA_MS)

/** Sucesso limpa os dois contadores - senao o uso normal ia acumulando ate travar. */
export function desfrear(req, email) {
  tentativas.delete(`ip:${ipDe(req)}`)
  tentativas.delete(`conta:${emailCanonico(email)}`)
}

// a cada 30 min joga fora quem ja venceu, pro Map nao virar vazamento de memoria
setInterval(() => {
  const agora = Date.now()
  for (const [chave, reg] of tentativas) if (agora > reg.ate) tentativas.delete(chave)
}, 30 * 60 * 1000).unref()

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
