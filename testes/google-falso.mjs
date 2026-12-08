/**
 * Um "Google" FALSO, so pra desenvolver e testar o login com Google sem
 * credencial de verdade. Faz o mesmo vai-e-volta do Google (OAuth 2.0 com PKCE +
 * OpenID Connect): recebe a pessoa em /auth, devolve pro app com um codigo,
 * troca o codigo por um id_token em /token.
 *
 * NAO e seguro e nao assina nada: escuta so em 127.0.0.1 e o servidor do OneMore
 * so aceita apontar pra ele fora de producao (ver lerConfigGoogle).
 *
 * Como usar (tres terminais, ou tres processos em segundo plano):
 *
 *   node testes/google-falso.mjs                            # porta 8098
 *   GOOGLE_CLIENT_ID=teste-client-id GOOGLE_CLIENT_SECRET=teste-client-secret \
 *   GOOGLE_AUTH_URL=http://127.0.0.1:8098/auth GOOGLE_TOKEN_URL=http://127.0.0.1:8098/token \
 *   DATABASE_URL=... node servidor.js --porta=8099          # o servidor, apontando pra ele
 *   npm run dev                                             # o app em localhost:5173
 *
 * Quem "entra" e a persona atual. Troque com:
 *   curl -X POST 127.0.0.1:8098/persona -d '{"email":"bia@teste.dev","name":"Bia"}'
 * Campos: sub, email, name, picture, email_verified, e os de defeito de teste:
 *   cancelar: true   -> o Google volta com error=access_denied
 *   erro: true       -> volta com error=server_error
 *   adulterar: "nonce" | "aud" | "iss" | "exp"   -> o id_token sai errado de proposito
 *   semFoto: true    -> o token vem sem "picture"
 */
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { deflateSync } from 'node:zlib'

const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1]
const PORTA = Number(arg('porta') ?? process.env.GOOGLE_FALSO_PORTA ?? 8098)
const CLIENTE = arg('cliente') ?? process.env.GOOGLE_CLIENT_ID ?? 'teste-client-id'
const SEGREDO = arg('segredo') ?? process.env.GOOGLE_CLIENT_SECRET ?? 'teste-client-secret'
const ORIGEM = `http://127.0.0.1:${PORTA}`

const PADRAO = {
  sub: 'fake-sub-ana', email: 'ana.google@teste.dev', name: 'Ana Google', email_verified: true,
}
let persona = { ...PADRAO }
const codigos = new Map()

/* ---- uma foto de verdade (PNG 64x64 degrade) gerada na hora, sem arquivo ---- */
const TABELA = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = buf => {
  let c = 0xffffffff
  for (const b of buf) c = TABELA[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'ascii')
  const tam = Buffer.alloc(4); tam.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])))
  return Buffer.concat([tam, t, dados, crc])
}
function fotoPng(n = 64) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2
  const linhas = []
  for (let y = 0; y < n; y++) {
    const l = Buffer.alloc(1 + n * 3)
    for (let x = 0; x < n; x++) { l[1 + x * 3] = 40 + x * 3; l[2 + x * 3] = 120 + y; l[3 + x * 3] = 220 - y * 2 }
    linhas.push(l)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr), bloco('IDAT', deflateSync(Buffer.concat(linhas))), bloco('IEND', Buffer.alloc(0)),
  ])
}
const FOTO = fotoPng()

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url')

function idToken(p, nonce) {
  const agora = Math.floor(Date.now() / 1000)
  const corpo = {
    iss: 'https://accounts.google.com', azp: CLIENTE, aud: CLIENTE, sub: p.sub, email: p.email,
    email_verified: p.email_verified !== false, name: p.name, nonce, iat: agora, exp: agora + 3600,
    ...(p.semFoto ? {} : { picture: p.picture ?? `${ORIGEM}/foto.png` }),
  }
  if (p.adulterar === 'nonce') corpo.nonce = 'nonce-adulterado-de-proposito'
  if (p.adulterar === 'aud') { corpo.aud = 'outro-cliente'; corpo.azp = 'outro-cliente' }
  if (p.adulterar === 'iss') corpo.iss = 'https://evil.example.com'
  if (p.adulterar === 'exp') corpo.exp = agora - 7200
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64(corpo)}.semassinatura`
}

const json = (res, status, corpo) => {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
  res.end(JSON.stringify(corpo))
}
const lerCorpo = req => new Promise(ok => {
  let t = ''
  req.on('data', d => { t += d })
  req.on('end', () => ok(t))
})

createServer(async (req, res) => {
  const url = new URL(req.url, ORIGEM)

  if (url.pathname === '/auth' && req.method === 'GET') {
    const q = url.searchParams
    const volta = new URL(q.get('redirect_uri') ?? 'http://invalido')
    if (q.get('client_id') !== CLIENTE || q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256'
      || !q.get('state') || !q.get('nonce') || !q.get('code_challenge')) {
      res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Erro 400: invalid_request (Google falso)')
    }
    volta.searchParams.set('state', q.get('state'))
    if (persona.cancelar) volta.searchParams.set('error', 'access_denied')
    else if (persona.erro) volta.searchParams.set('error', 'server_error')
    else {
      const codigo = randomBytes(24).toString('base64url')
      codigos.set(codigo, { persona: { ...persona }, desafio: q.get('code_challenge'), nonce: q.get('nonce'), redirect: q.get('redirect_uri') })
      volta.searchParams.set('code', codigo)
    }
    res.writeHead(302, { location: volta.toString() }); return res.end()
  }

  if (url.pathname === '/token' && req.method === 'POST') {
    const q = new URLSearchParams(await lerCorpo(req))
    const c = codigos.get(q.get('code'))
    codigos.delete(q.get('code')) // codigo de uso unico
    if (!c) return json(res, 400, { error: 'invalid_grant', error_description: 'Bad Request' })
    if (q.get('client_id') !== CLIENTE || q.get('client_secret') !== SEGREDO) return json(res, 401, { error: 'invalid_client' })
    if (q.get('grant_type') !== 'authorization_code' || q.get('redirect_uri') !== c.redirect) return json(res, 400, { error: 'redirect_uri_mismatch' })
    // PKCE: quem troca precisa ser quem pediu
    if (createHash('sha256').update(String(q.get('code_verifier'))).digest('base64url') !== c.desafio) {
      return json(res, 400, { error: 'invalid_grant', error_description: 'Bad Request' })
    }
    return json(res, 200, {
      access_token: 'fake-access-token', expires_in: 3599, scope: 'openid email profile', token_type: 'Bearer',
      id_token: idToken(c.persona, c.nonce),
    })
  }

  if (url.pathname === '/persona' && req.method === 'POST') {
    try { persona = { ...PADRAO, ...JSON.parse((await lerCorpo(req)) || '{}') } } catch { return json(res, 400, { erro: 'json' }) }
    return json(res, 200, persona)
  }
  if (url.pathname === '/persona' && req.method === 'GET') return json(res, 200, persona)

  if (url.pathname === '/foto.png') {
    res.writeHead(200, { 'content-type': 'image/png' }); return res.end(FOTO)
  }
  res.writeHead(404, { 'content-type': 'text/plain' }); res.end('nao')
}).listen(PORTA, '127.0.0.1', () => console.log(`Google falso em ${ORIGEM} (cliente ${CLIENTE})`))
