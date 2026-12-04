/**
 * Cliente SMTP minimo + montagem da mensagem (MIME). So o necessario pra mandar
 * e-mail transacional por um servidor que exige login - o Gmail com senha de
 * app, Brevo, Mailgun, Zoho... - sem puxar uma dependencia pra Discloud.
 *
 * Duas regras de seguranca que NAO sao opcionais:
 *  - a senha so e enviada depois que a conexao esta cifrada (TLS direto na 465,
 *    ou STARTTLS na 587). Servidor que nao oferece TLS = erro, nunca login em
 *    texto puro;
 *  - nenhum cabecalho aceita quebra de linha (senao o "assunto" viraria um jeito
 *    de injetar destinatarios).
 */
import net from 'node:net'
import tls from 'node:tls'
import { randomUUID } from 'node:crypto'

const CRLF = '\r\n'

/* ------------------------------------------------------------------ */
/* MENSAGEM                                                            */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line no-control-regex
const NAO_ASCII = /[^\x20-\x7E]/

function semQuebra(texto, rotulo) {
  const t = String(texto ?? '')
  if (/[\r\n\0]/.test(t)) throw new Error(`${rotulo} com quebra de linha.`)
  return t
}

/**
 * Cabecalho com acento vira "palavra codificada" (RFC 2047): =?UTF-8?B?...?=.
 * Cada palavra tem no maximo 75 caracteres, entao o texto e fatiado por letra
 * inteira (nunca no meio de um caractere de varios bytes) e as fatias vao em
 * linhas dobradas.
 */
export function codificarCabecalho(texto) {
  const t = semQuebra(texto, 'Cabecalho')
  if (!NAO_ASCII.test(t)) return t
  const palavras = []
  let atual = ''
  for (const letra of t) {
    if (Buffer.byteLength(atual + letra) > 42) { palavras.push(atual); atual = '' }
    atual += letra
  }
  if (atual) palavras.push(atual)
  return palavras.map(p => `=?UTF-8?B?${Buffer.from(p, 'utf8').toString('base64')}?=`).join(CRLF + ' ')
}

/** `{ nome, email }` -> `Nome <email>` (o nome entre aspas, ou codificado se tiver acento). */
export function formatarEndereco({ nome, email }) {
  const e = semQuebra(email, 'Endereco')
  if (!/^[^\s<>"@]+@[^\s<>"@]+$/.test(e)) throw new Error('Endereco de e-mail invalido.')
  if (!nome) return e
  const n = semQuebra(nome, 'Nome')
  return NAO_ASCII.test(n) ? `${codificarCabecalho(n)} <${e}>` : `"${n.replace(/(["\\])/g, '\\$1')}" <${e}>`
}

/** `OneMore <ola@x.com>` ou `ola@x.com` -> `{ nome, email }`. Devolve null se nao for um endereco. */
export function analisarRemetente(texto) {
  const t = String(texto ?? '').trim()
  const m = t.match(/^(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+)>$/)
  if (m) return { nome: (m[1] ?? '').trim() || null, email: m[2] }
  return /^[^\s<>"@]+@[^\s<>"@]+$/.test(t) ? { nome: null, email: t } : null
}

/** Base64 em linhas de 76 caracteres, como o MIME pede. */
const base64Em76 = texto => (Buffer.from(texto, 'utf8').toString('base64').match(/.{1,76}/g) ?? []).join(CRLF)

/**
 * Mensagem multipart/alternative: texto puro E html. Quem le em cliente que nao
 * mostra html (ou prefere texto) ve a versao simples; o resto ve a bonita.
 * Tudo em base64 UTF-8: acento nenhum se perde no caminho.
 */
export function montarMensagem({ de, para, assunto, texto, html, data = new Date(), id = randomUUID() }) {
  const limite = `=_onemore_${randomUUID().replace(/-/g, '')}`
  const dominio = de.email.split('@')[1]
  const linhas = [
    `From: ${formatarEndereco(de)}`,
    `To: ${formatarEndereco({ email: para })}`,
    `Subject: ${codificarCabecalho(assunto)}`,
    `Date: ${data.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${id}@${dominio}>`,
    'MIME-Version: 1.0',
    // e-mail automatico: nao responda, e nao gere "estou de ferias" em resposta
    'Auto-Submitted: auto-generated',
    'X-Auto-Response-Suppress: All',
    `Content-Type: multipart/alternative; boundary="${limite}"`,
    '',
    `--${limite}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Em76(texto),
    `--${limite}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Em76(html),
    `--${limite}--`,
    '',
  ]
  return linhas.join(CRLF)
}

/* ------------------------------------------------------------------ */
/* CONVERSA SMTP                                                       */
/* ------------------------------------------------------------------ */

/** Le respostas do servidor linha a linha. Uma resposta pode ter varias linhas ("250-..." ate "250 ..."). */
class Canal {
  constructor(socket) {
    this.socket = socket
    this.buf = ''
    this.linhas = []
    this.espera = null
    this.erro = null
    socket.setEncoding('utf8')
    socket.on('data', d => { this.buf += d; this.#partir() })
    socket.on('error', e => this.#falhar(e))
    socket.on('close', () => this.#falhar(new Error('Conexao SMTP encerrada pelo servidor.')))
  }

  #partir() {
    let i
    while ((i = this.buf.indexOf('\n')) >= 0) {
      this.linhas.push(this.buf.slice(0, i).replace(/\r$/, ''))
      this.buf = this.buf.slice(i + 1)
    }
    this.#acordar()
  }

  #falhar(e) {
    this.erro ??= e
    this.#acordar()
  }

  #acordar() {
    if (this.espera) { const a = this.espera; this.espera = null; a() }
  }

  /** Espera uma resposta completa e devolve `{ codigo, linhas }`. */
  async resposta() {
    for (;;) {
      // so e resposta completa quando a ultima linha tem "NNN " (espaco, nao hifen)
      const fim = this.linhas.findIndex(l => /^\d{3}( |$)/.test(l))
      if (fim >= 0) {
        const pegas = this.linhas.splice(0, fim + 1)
        return { codigo: Number(pegas[fim].slice(0, 3)), linhas: pegas.map(l => l.slice(4)) }
      }
      if (this.erro) throw this.erro
      await new Promise(ok => { this.espera = ok })
    }
  }

  enviar(texto) { this.socket.write(texto + CRLF) }
}

function esperar(resposta, aceitos, passo) {
  if (!aceitos.includes(resposta.codigo)) {
    // a mensagem do servidor ajuda a achar o problema (senha de app errada, remetente nao autorizado...)
    throw new Error(`SMTP recusou em "${passo}": ${resposta.codigo} ${resposta.linhas.join(' ').slice(0, 200)}`)
  }
  return resposta
}

/** SNI so existe pra nome de maquina: com IP o Node recusa, e a conferencia do certificado usa o IP mesmo. */
const nomeTls = host => (net.isIP(host) ? undefined : host)

function conectar({ host, porta, seguro, ca }) {
  return new Promise((ok, falhou) => {
    const aoConectar = () => ok(socket)
    const socket = seguro
      ? tls.connect({ host, port: porta, servername: nomeTls(host), ca }, aoConectar)
      : net.connect({ host, port: porta }, aoConectar)
    socket.once('error', falhou)
  })
}

/**
 * Manda uma mensagem ja montada. `exigirTls: false` existe so pros testes (um
 * servidor falso em localhost); em producao nunca vai false.
 */
export async function enviarSmtp({
  host, porta = 465, usuario, senha, de, para, mensagem,
  seguro = porta === 465, exigirTls = true, ca, tempoMs = 20_000,
}) {
  let socket = null
  let encerrar = () => {}
  const estouro = new Promise((_, falhou) => {
    const t = setTimeout(() => falhou(new Error('O servidor de e-mail demorou demais pra responder.')), tempoMs)
    encerrar = () => clearTimeout(t)
  })

  const rodar = async () => {
    socket = await conectar({ host, porta, seguro, ca })
    let canal = new Canal(socket)
    esperar(await canal.resposta(), [220], 'abertura')

    const nome = de.email.split('@')[1] || 'localhost'
    canal.enviar(`EHLO ${nome}`)
    let caps = esperar(await canal.resposta(), [250], 'EHLO').linhas.map(l => l.toUpperCase())

    if (!seguro) {
      if (caps.includes('STARTTLS')) {
        canal.enviar('STARTTLS')
        esperar(await canal.resposta(), [220], 'STARTTLS')
        socket.removeAllListeners('data')
        socket = tls.connect({ socket, servername: nomeTls(host), ca })
        await new Promise((ok, falhou) => { socket.once('secureConnect', ok); socket.once('error', falhou) })
        canal = new Canal(socket)
        canal.enviar(`EHLO ${nome}`)
        caps = esperar(await canal.resposta(), [250], 'EHLO').linhas.map(l => l.toUpperCase())
      } else if (exigirTls) {
        throw new Error('O servidor de e-mail nao oferece conexao cifrada (TLS). Nao vou mandar a senha assim.')
      }
    }

    if (usuario) {
      const auth = caps.find(c => c.startsWith('AUTH'))?.split(/[ =]/) ?? []
      if (auth.includes('PLAIN')) {
        canal.enviar(`AUTH PLAIN ${Buffer.from(`\0${usuario}\0${senha}`, 'utf8').toString('base64')}`)
        esperar(await canal.resposta(), [235], 'login')
      } else if (auth.includes('LOGIN')) {
        canal.enviar('AUTH LOGIN')
        esperar(await canal.resposta(), [334], 'login')
        canal.enviar(Buffer.from(usuario, 'utf8').toString('base64'))
        esperar(await canal.resposta(), [334], 'login')
        canal.enviar(Buffer.from(senha, 'utf8').toString('base64'))
        esperar(await canal.resposta(), [235], 'login')
      } else {
        throw new Error('O servidor de e-mail nao aceita login por usuario e senha.')
      }
    }

    canal.enviar(`MAIL FROM:<${semQuebra(de.email, 'Remetente')}>`)
    esperar(await canal.resposta(), [250], 'remetente')
    canal.enviar(`RCPT TO:<${semQuebra(para, 'Destinatario')}>`)
    esperar(await canal.resposta(), [250, 251], 'destinatario')
    canal.enviar('DATA')
    esperar(await canal.resposta(), [354], 'DATA')
    // linha que comeca com ponto leva outro ponto na frente (dot-stuffing), e o fim e "<CRLF>.<CRLF>"
    const corpo = mensagem.replace(/\r?\n/g, CRLF).replace(/^\./gm, '..')
    socket.write(corpo.endsWith(CRLF) ? corpo : corpo + CRLF)
    canal.enviar('.')
    esperar(await canal.resposta(), [250], 'envio')
    canal.enviar('QUIT')
  }

  try {
    await Promise.race([rodar(), estouro])
  } finally {
    encerrar()
    socket?.destroy()
  }
}
