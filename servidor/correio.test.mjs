import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import tls from 'node:tls'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  codificarCabecalho, formatarEndereco, analisarRemetente, montarMensagem, enviarSmtp,
} from './smtp.js'
import {
  urlPublica, lerConfiguracao, emailConfigurado, linkDeRedefinicao, enviarEmail, provedorAtual, resumoDoProvedor,
} from './correio.js'

/* Certificado autoassinado so pra estes testes (localhost, curva P-256, 100 anos). Nao protege nada. */
const KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgtRzyCiS3bNXyZeBl
f/301NaQ9xk6ZXhWcDuvVF6l9kChRANCAATC0wtdWW2AgveiOH1lAth+Wj734duU
e9HPcoNODhFsf9U7+9s3dy+FtKMGnhhtKAYdmkUoYinMg76hUENYiRQS
-----END PRIVATE KEY-----
`
const CERT = `-----BEGIN CERTIFICATE-----
MIIBmjCCAUGgAwIBAgIULKgLDL3CX7CUR1D3f1hdRc8sZikwCgYIKoZIzj0EAwIw
FDESMBAGA1UEAwwJbG9jYWxob3N0MCAXDTI2MTIwNDIyMDMwNloYDzIxMjYxMTEw
MjIwMzA2WjAUMRIwEAYDVQQDDAlsb2NhbGhvc3QwWTATBgcqhkjOPQIBBggqhkjO
PQMBBwNCAATC0wtdWW2AgveiOH1lAth+Wj734duUe9HPcoNODhFsf9U7+9s3dy+F
tKMGnhhtKAYdmkUoYinMg76hUENYiRQSo28wbTAdBgNVHQ4EFgQU63dwlkBWZH0Q
TO2RNoy5Vl2Kqa0wHwYDVR0jBBgwFoAU63dwlkBWZH0QTO2RNoy5Vl2Kqa0wDwYD
VR0TAQH/BAUwAwEB/zAaBgNVHREEEzARgglsb2NhbGhvc3SHBH8AAAEwCgYIKoZI
zj0EAwIDRwAwRAIgem9Dj36Tt/J7tt+hJyM44hMpW5E+Cy9ejP/VrgJ9Ze0CIElm
X1rFTOJwbovAAfgJeA5kmYlmnTojf52BNpOe6lwl
-----END CERTIFICATE-----
`

/* ---------- um servidor SMTP de mentira ---------- */

/**
 * modo: 'direto' = TLS ja na conexao (porta 465); 'starttls' = abre em texto e
 * oferece STARTTLS (587); 'puro' = so texto, e ainda assim oferece AUTH (o
 * cliente nao pode cair nessa).
 */
async function servidorSmtp({ modo, senha = 'segredo', mudo = false }) {
  const registro = { comandos: [], mensagem: null, autenticou: false, vazouSenha: false }

  function atender(bruto) {
    let sock = bruto
    let buf = ''
    let emDados = false
    let dados = ''
    let fase = 'inicio'
    const dizer = t => sock.write(t + '\r\n')
    const cifrado = () => modo === 'direto' || sock instanceof tls.TLSSocket
    const ehloResposta = () => {
      if (modo === 'starttls' && !cifrado()) return dizer('250-fake\r\n250 STARTTLS')
      return dizer('250-fake\r\n250 AUTH PLAIN LOGIN')
    }

    function linha(l) {
      if (emDados) {
        if (l === '.') { emDados = false; registro.mensagem = dados; return dizer('250 guardado') }
        // desfaz o dot-stuffing, como um servidor de verdade
        dados += (l.startsWith('..') ? l.slice(1) : l) + '\r\n'
        return
      }
      if (fase === 'login-usuario') { fase = 'login-senha'; return dizer('334 UGFzc3dvcmQ6') }
      if (fase === 'login-senha') {
        fase = 'inicio'
        if (Buffer.from(l, 'base64').toString() === senha) { registro.autenticou = true; return dizer('235 ok') }
        return dizer('535 5.7.8 credenciais recusadas')
      }
      registro.comandos.push(/^AUTH PLAIN/i.test(l) ? 'AUTH PLAIN <oculto>' : l)
      const c = l.toUpperCase()
      if (c.startsWith('EHLO')) return ehloResposta()
      if (c === 'STARTTLS') {
        dizer('220 pode comecar')
        sock.removeAllListeners('data')
        buf = ''
        sock = new tls.TLSSocket(bruto, { isServer: true, key: KEY, cert: CERT })
        sock.on('data', d => receber(d.toString()))
        sock.on('error', () => {})
        return
      }
      if (c.startsWith('AUTH PLAIN')) {
        if (!cifrado()) registro.vazouSenha = true
        const [, usuario, pass] = Buffer.from(l.split(' ')[2], 'base64').toString().split('\0')
        if (usuario === 'conta@x.com' && pass === senha) { registro.autenticou = true; return dizer('235 autenticado') }
        return dizer('535 5.7.8 usuario ou senha incorretos')
      }
      if (c === 'AUTH LOGIN') { fase = 'login-usuario'; return dizer('334 VXNlcm5hbWU6') }
      if (c.startsWith('MAIL FROM')) return dizer('250 ok')
      if (c.startsWith('RCPT TO')) return dizer('250 ok')
      if (c === 'DATA') { emDados = true; return dizer('354 manda') }
      if (c === 'QUIT') { dizer('221 tchau'); return sock.end() }
      dizer('502 nao entendi')
    }
    function receber(texto) {
      buf += texto
      let i
      while ((i = buf.indexOf('\r\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 2); linha(l) }
    }
    sock.on('data', d => receber(d.toString()))
    sock.on('error', () => {})
    if (!mudo) dizer('220 fake pronto')
  }

  const servidor = modo === 'direto'
    ? tls.createServer({ key: KEY, cert: CERT }, atender)
    : net.createServer(atender)
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok))
  return { porta: servidor.address().port, registro, fechar: () => new Promise(ok => servidor.close(ok)) }
}

const DE = { nome: 'OneMore', email: 'conta@x.com' }
const PARA = 'pessoa@exemplo.com'
const base = { host: '127.0.0.1', usuario: 'conta@x.com', senha: 'segredo', de: DE, para: PARA, ca: CERT, tempoMs: 5000 }
const msg = (extra = {}) => montarMensagem({
  de: DE, para: PARA, assunto: 'Redefina sua senha do OneMore', texto: 'Olá!\n.linha que começa com ponto\nFim', html: '<p>Olá, você!</p>', ...extra,
})

/** Decodifica a parte `tipo` (text/plain ou text/html) de uma mensagem multipart montada por montarMensagem. */
function parte(mensagem, tipo) {
  const m = mensagem.match(new RegExp(`Content-Type: ${tipo.replace('/', '\\/')}; charset=UTF-8\\r?\\nContent-Transfer-Encoding: base64\\r?\\n\\r?\\n([\\s\\S]*?)\\r?\\n--`))
  assert.ok(m, `parte ${tipo} nao encontrada`)
  return Buffer.from(m[1].replace(/\s+/g, ''), 'base64').toString('utf8')
}

/* ---------- mensagem ---------- */

test('codificarCabecalho: ASCII passa direto, acento vira palavra codificada que volta igual', () => {
  assert.equal(codificarCabecalho('Redefina sua senha'), 'Redefina sua senha')
  const c = codificarCabecalho('Sua senha do OneMore foi alterada — atenção, ação necessária!')
  assert.match(c, /^=\?UTF-8\?B\?/)
  const decodificado = c.split(/\r\n /).map(w => Buffer.from(w.match(/^=\?UTF-8\?B\?(.*)\?=$/)[1], 'base64').toString('utf8')).join('')
  assert.equal(decodificado, 'Sua senha do OneMore foi alterada — atenção, ação necessária!')
})

test('codificarCabecalho: cada palavra cabe em 75 caracteres e nunca corta uma letra no meio', () => {
  const longo = 'ção'.repeat(60) + '😀'.repeat(20)
  for (const palavra of codificarCabecalho(longo).split(/\r\n /)) {
    assert.ok(palavra.length <= 75, `palavra com ${palavra.length} caracteres`)
    const bytes = Buffer.from(palavra.match(/^=\?UTF-8\?B\?(.*)\?=$/)[1], 'base64')
    assert.ok(!bytes.toString('utf8').includes('\uFFFD'), 'cortou um caractere no meio')
  }
})

test('cabecalho com quebra de linha e recusado (senao o assunto injetaria destinatarios)', () => {
  assert.throws(() => codificarCabecalho('oi\r\nBcc: vitima@x.com'))
  assert.throws(() => formatarEndereco({ nome: 'A\nB', email: 'a@b.com' }))
  assert.throws(() => formatarEndereco({ email: 'a@b.com\r\nBcc: x@y.com' }))
  assert.throws(() => formatarEndereco({ email: 'sem-arroba' }))
  assert.throws(() => montarMensagem({ de: DE, para: 'a@b.com>\r\nBcc: x@y.com', assunto: 'x', texto: 'x', html: 'x' }))
})

test('formatarEndereco e analisarRemetente: nome entre aspas, acento codificado, e volta', () => {
  assert.equal(formatarEndereco({ nome: 'OneMore', email: 'a@b.com' }), '"OneMore" <a@b.com>')
  assert.equal(formatarEndereco({ email: 'a@b.com' }), 'a@b.com')
  assert.match(formatarEndereco({ nome: 'Equipe Ação', email: 'a@b.com' }), /^=\?UTF-8\?B\?.*\?= <a@b\.com>$/)
  assert.deepEqual(analisarRemetente('OneMore <ola@onemore.app>'), { nome: 'OneMore', email: 'ola@onemore.app' })
  assert.deepEqual(analisarRemetente('"One More" <ola@onemore.app>'), { nome: 'One More', email: 'ola@onemore.app' })
  assert.deepEqual(analisarRemetente('ola@onemore.app'), { nome: null, email: 'ola@onemore.app' })
  assert.equal(analisarRemetente('isso nao e um endereco'), null)
  assert.equal(analisarRemetente(''), null)
  assert.equal(analisarRemetente(undefined), null)
})

test('montarMensagem: cabecalhos de e-mail automatico, multipart e as duas versoes inteiras', () => {
  const m = msg()
  assert.match(m, /^From: "OneMore" <conta@x\.com>\r\n/)
  assert.match(m, /\r\nTo: pessoa@exemplo\.com\r\n/)
  assert.match(m, /\r\nSubject: Redefina sua senha do OneMore\r\n/)
  assert.match(m, /\r\nMIME-Version: 1\.0\r\n/)
  assert.match(m, /\r\nAuto-Submitted: auto-generated\r\n/)
  assert.match(m, /\r\nMessage-ID: <[0-9a-f-]+@x\.com>\r\n/)
  assert.match(m, /\r\nDate: \w{3}, \d{2} \w{3} \d{4} \d\d:\d\d:\d\d \+0000\r\n/)
  assert.match(m, /Content-Type: multipart\/alternative; boundary="[^"]+"/)
  assert.equal(parte(m, 'text/plain'), 'Olá!\n.linha que começa com ponto\nFim')
  assert.equal(parte(m, 'text/html'), '<p>Olá, você!</p>')
  for (const l of m.split('\r\n')) assert.ok(l.length <= 998, 'linha maior que o limite do SMTP')
})

/* ---------- SMTP de ponta a ponta contra o servidor de mentira ---------- */

test('SMTP com TLS direto (porta 465): loga, manda e a mensagem chega inteira', async () => {
  const srv = await servidorSmtp({ modo: 'direto' })
  try {
    await enviarSmtp({ ...base, porta: srv.porta, seguro: true, mensagem: msg() })
    assert.ok(srv.registro.autenticou, 'deveria ter feito login')
    assert.deepEqual(srv.registro.comandos.filter(c => /^(MAIL|RCPT)/.test(c)), ['MAIL FROM:<conta@x.com>', `RCPT TO:<${PARA}>`])
    const m = srv.registro.mensagem
    assert.equal(parte(m, 'text/plain'), 'Olá!\n.linha que começa com ponto\nFim')
    assert.equal(parte(m, 'text/html'), '<p>Olá, você!</p>')
  } finally { await srv.fechar() }
})

test('SMTP com STARTTLS (porta 587): sobe pra TLS ANTES de mandar a senha', async () => {
  const srv = await servidorSmtp({ modo: 'starttls' })
  try {
    await enviarSmtp({ ...base, porta: srv.porta, seguro: false, mensagem: msg() })
    assert.ok(srv.registro.autenticou)
    assert.ok(!srv.registro.vazouSenha, 'a senha nao pode ter ido em texto puro')
    const ordem = srv.registro.comandos.map(c => c.split(' ')[0])
    assert.ok(ordem.indexOf('STARTTLS') < ordem.indexOf('AUTH'), 'STARTTLS tem que vir antes do AUTH')
    assert.equal(parte(srv.registro.mensagem, 'text/html'), '<p>Olá, você!</p>')
  } finally { await srv.fechar() }
})

test('SMTP sem TLS: recusa mandar a senha, mesmo o servidor oferecendo AUTH', async () => {
  const srv = await servidorSmtp({ modo: 'puro' })
  try {
    await assert.rejects(
      enviarSmtp({ ...base, porta: srv.porta, seguro: false, mensagem: msg() }),
      /nao oferece conexao cifrada/,
    )
    assert.ok(!srv.registro.vazouSenha && !srv.registro.autenticou)
    assert.ok(!srv.registro.comandos.some(c => c.startsWith('AUTH')), 'nem chegou a pedir o AUTH')
  } finally { await srv.fechar() }
})

test('SMTP: senha errada vira erro claro e a senha nunca aparece na mensagem', async () => {
  const srv = await servidorSmtp({ modo: 'direto' })
  try {
    await assert.rejects(
      enviarSmtp({ ...base, senha: 'senha-errada-123', porta: srv.porta, seguro: true, mensagem: msg() }),
      e => /login/.test(e.message) && /535/.test(e.message) && !e.message.includes('senha-errada-123'),
    )
    assert.ok(!srv.registro.mensagem)
  } finally { await srv.fechar() }
})

test('SMTP: certificado que nao e de confianca e recusado (nada de mandar a senha pra qualquer um)', async () => {
  const srv = await servidorSmtp({ modo: 'direto' })
  try {
    // sem passar o `ca` de teste, o certificado autoassinado nao e confiavel
    await assert.rejects(enviarSmtp({ ...base, ca: undefined, porta: srv.porta, seguro: true, mensagem: msg() }))
    assert.ok(!srv.registro.autenticou)
  } finally { await srv.fechar() }
})

test('SMTP: servidor que nao responde estoura o prazo em vez de pendurar o pedido', async () => {
  const srv = await servidorSmtp({ modo: 'direto', mudo: true })
  try {
    const t0 = Date.now()
    await assert.rejects(
      enviarSmtp({ ...base, porta: srv.porta, seguro: true, mensagem: msg(), tempoMs: 300 }),
      /demorou demais/,
    )
    assert.ok(Date.now() - t0 < 3000)
  } finally { await srv.fechar() }
})

/* ---------- configuracao ---------- */

test('urlPublica: vem da configuracao, sem barra no fim; em producao e obrigatoria', () => {
  assert.equal(urlPublica({ URL_PUBLICA: 'https://onemore.discloud.app/' }), 'https://onemore.discloud.app')
  assert.equal(urlPublica({ URL_PUBLICA: ' https://x.com// ' }), 'https://x.com')
  assert.equal(urlPublica({}), 'http://localhost:5173', 'no desenvolvimento cai no Vite local')
  assert.equal(urlPublica({ PRODUCAO: '1' }), null, 'em producao sem URL_PUBLICA nao ha como montar o link')
  assert.equal(urlPublica({ PRODUCAO: '1', URL_PUBLICA: 'javascript:alert(1)' }), null, 'so http(s)')
  assert.equal(urlPublica({ PRODUCAO: '1', URL_PUBLICA: 'onemore.app' }), null, 'sem protocolo nao vale')
})

test('linkDeRedefinicao: o token vai depois do # (nunca chega a um servidor) e o Host da requisicao nao entra', () => {
  const env = { URL_PUBLICA: 'https://onemore.app' }
  assert.equal(linkDeRedefinicao('abc_DEF-123', env), 'https://onemore.app/#/redefinir-senha?token=abc_DEF-123')
  assert.throws(() => linkDeRedefinicao('x', { PRODUCAO: '1' }))
})

test('lerConfiguracao: qual provedor vale, e o que falta pra valer', () => {
  assert.equal(lerConfiguracao({}), null)
  assert.equal(emailConfigurado({}), false)

  const resend = { RESEND_API_KEY: 're_123', EMAIL_REMETENTE: 'OneMore <ola@onemore.app>', URL_PUBLICA: 'https://onemore.app', PRODUCAO: '1' }
  assert.equal(lerConfiguracao(resend).tipo, 'resend')
  assert.deepEqual(lerConfiguracao(resend).de, { nome: 'OneMore', email: 'ola@onemore.app' })
  assert.equal(emailConfigurado(resend), true)
  assert.equal(provedorAtual(resend), 'resend')
  assert.equal(lerConfiguracao({ RESEND_API_KEY: 're_123' }), null, 'Resend sem remetente verificado nao manda')
  assert.equal(emailConfigurado({ ...resend, URL_PUBLICA: '' }), false, 'sem URL_PUBLICA em producao nao ha link')

  const smtp = { SMTP_HOST: 'smtp.gmail.com', SMTP_USUARIO: 'eu@gmail.com', SMTP_SENHA: 'abcd efgh ijkl mnop', URL_PUBLICA: 'https://onemore.app', PRODUCAO: '1' }
  const c = lerConfiguracao(smtp)
  assert.equal(c.tipo, 'smtp')
  assert.equal(c.porta, 465)
  assert.deepEqual(c.de, { nome: 'OneMore', email: 'eu@gmail.com' }, 'sem EMAIL_REMETENTE o remetente e o proprio usuario')
  assert.equal(lerConfiguracao({ ...smtp, SMTP_PORTA: '587' }).porta, 587)
  assert.equal(lerConfiguracao({ SMTP_HOST: 'smtp.x.com' }), null, 'sem usuario nem remetente nao ha de quem mandar')

  assert.equal(lerConfiguracao({ ...resend, ...smtp }).tipo, 'resend', 'Resend ganha do SMTP quando os dois existem')
})

test('SMTP do Gmail: a senha de app colada com os espacos do Google (ou entre aspas) vale igual', () => {
  const base = { SMTP_HOST: 'smtp.gmail.com', SMTP_USUARIO: 'eu@gmail.com', URL_PUBLICA: 'https://onemore.app', PRODUCAO: '1' }
  for (const colada of ['abcd efgh ijkl mnop', ' abcdefghijklmnop ', '"abcd efgh ijkl mnop"', "'abcdefghijklmnop'", 'abcd efgh ijkl mnop\n']) {
    assert.equal(lerConfiguracao({ ...base, SMTP_SENHA: colada }).senha, 'abcdefghijklmnop', JSON.stringify(colada))
  }
  assert.equal(lerConfiguracao({ ...base, SMTP_HOST: 'smtp.googlemail.com', SMTP_SENHA: 'abcd efgh' }).senha, 'abcdefgh')
  // outro servidor: o espaco do meio pode ser da senha, so as pontas e as aspas saem
  assert.equal(lerConfiguracao({ ...base, SMTP_HOST: 'smtp.outro.com', SMTP_SENHA: ' "uma senha longa" ' }).senha, 'uma senha longa')
  // valores com aspas ou espaco nas pontas, como saem do painel
  const c = lerConfiguracao({ ...base, SMTP_HOST: ' "smtp.gmail.com" ', SMTP_USUARIO: ' "eu@gmail.com" ', SMTP_PORTA: '"587"', SMTP_SENHA: 'x', EMAIL_REMETENTE: '"OneMore <eu@gmail.com>"' })
  assert.deepEqual([c.host, c.usuario, c.porta, c.de.email, c.de.nome], ['smtp.gmail.com', 'eu@gmail.com', 587, 'eu@gmail.com', 'OneMore'])
})

test('resumoDoProvedor: mostra usuario e tamanho da senha, nunca a senha nem a chave', () => {
  const smtp = { SMTP_HOST: 'smtp.gmail.com', SMTP_USUARIO: 'eu@gmail.com', SMTP_SENHA: 'abcd efgh ijkl mnop', URL_PUBLICA: 'https://onemore.app', PRODUCAO: '1' }
  const r = resumoDoProvedor(smtp)
  assert.match(r, /smtp smtp\.gmail\.com:465, usuario eu@gmail\.com, senha com 16 caracteres/)
  assert.ok(!r.includes('abcd') && !r.includes('mnop'))
  const resend = resumoDoProvedor({ RESEND_API_KEY: 're_segredo', EMAIL_REMETENTE: 'OneMore <ola@onemore.app>' })
  assert.equal(resend, 'resend, remetente ola@onemore.app')
  assert.equal(resumoDoProvedor({}), null)
})

test('EMAIL_CAIXA e so desenvolvimento: em producao e ignorada', () => {
  assert.equal(lerConfiguracao({ EMAIL_CAIXA: './caixa' }).tipo, 'caixa')
  assert.equal(lerConfiguracao({ EMAIL_CAIXA: './caixa', PRODUCAO: '1' }), null)
})

/* ---------- envio ---------- */

test('enviarEmail pelo Resend: pedido certo, e erro do servico vira excecao sem vazar a chave', async () => {
  const env = { RESEND_API_KEY: 're_segredo_123', EMAIL_REMETENTE: 'OneMore <ola@onemore.app>' }
  const visto = []
  const fetchOk = async (url, init) => {
    visto.push({ url, init })
    return new Response(JSON.stringify({ id: 'abc-1' }), { status: 200 })
  }
  const r = await enviarEmail({ para: 'p@x.com', assunto: 'Oi', texto: 't', html: '<b>h</b>' }, env, { fetch: fetchOk })
  assert.equal(r.id, 'abc-1')
  assert.equal(visto[0].url, 'https://api.resend.com/emails')
  assert.equal(visto[0].init.method, 'POST')
  assert.equal(visto[0].init.headers.Authorization, 'Bearer re_segredo_123')
  const corpo = JSON.parse(visto[0].init.body)
  assert.deepEqual(corpo.to, ['p@x.com'])
  assert.equal(corpo.from, '"OneMore" <ola@onemore.app>')
  assert.equal(corpo.subject, 'Oi')
  assert.equal(corpo.html, '<b>h</b>')
  assert.equal(corpo.text, 't')

  const fetchRuim = async () => new Response('{"message":"The domain is not verified"}', { status: 403 })
  await assert.rejects(
    enviarEmail({ para: 'p@x.com', assunto: 'Oi', texto: 't', html: 'h' }, env, { fetch: fetchRuim }),
    e => /403/.test(e.message) && /not verified/.test(e.message) && !e.message.includes('re_segredo_123'),
  )
})

test('enviarEmail sem nada configurado: erro claro', async () => {
  await assert.rejects(enviarEmail({ para: 'p@x.com', assunto: 'a', texto: 'b', html: 'c' }, {}), /nao configurado/)
})

test('enviarEmail pela caixa de teste: grava o arquivo com tudo, sem mandar pra ninguem', async () => {
  const pasta = await mkdtemp(join(tmpdir(), 'onemore-caixa-'))
  try {
    await enviarEmail({ para: 'p@x.com', assunto: 'Assunto', texto: 'texto', html: '<p>html</p>' }, { EMAIL_CAIXA: pasta })
    const arquivos = await readdir(pasta)
    assert.equal(arquivos.length, 1)
    const j = JSON.parse(await readFile(join(pasta, arquivos[0]), 'utf8'))
    assert.deepEqual({ para: j.para, assunto: j.assunto, texto: j.texto, html: j.html }, { para: 'p@x.com', assunto: 'Assunto', texto: 'texto', html: '<p>html</p>' })
  } finally { await rm(pasta, { recursive: true, force: true }) }
})

test('enviarEmail por SMTP usa o remetente e o destino certos', async () => {
  const srv = await servidorSmtp({ modo: 'direto' })
  try {
    const env = { SMTP_HOST: '127.0.0.1', SMTP_PORTA: String(srv.porta), SMTP_USUARIO: 'conta@x.com', SMTP_SENHA: 'segredo', EMAIL_REMETENTE: 'OneMore <conta@x.com>' }
    await enviarEmail({ para: PARA, assunto: 'Olá', texto: 'texto', html: '<p>html</p>' }, env, { smtp: { ca: CERT, seguro: true, tempoMs: 5000 } })
    assert.ok(srv.registro.autenticou)
    assert.match(srv.registro.mensagem, /^From: "OneMore" <conta@x\.com>/)
    assert.equal(parte(srv.registro.mensagem, 'text/plain'), 'texto')
  } finally { await srv.fechar() }
})
