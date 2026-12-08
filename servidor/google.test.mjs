import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  lerConfigGoogle, googleConfigurado, voltarSeguro, intencaoSegura, novoDesafio, desafioDe, urlDeAutorizacao,
  empacotarDesafio, abrirDesafio, iguais, destinoDoApp, lerPayloadDoJwt, validarIdToken, trocarCodigo,
  fotoPermitida, tipoDaImagem, baixarFoto, guardarPerfil, tomarPerfil, escolherConta,
} from './google.js'

const ENV = {
  GOOGLE_CLIENT_ID: 'cliente.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'segredo',
  URL_PUBLICA: 'https://onemore.exemplo.app', PRODUCAO: '1',
}
const cfg = lerConfigGoogle(ENV)

/* ---------- configuracao ---------- */

test('config: sem chave, sem segredo ou sem endereco publico em producao, o Google fica desligado', () => {
  assert.equal(googleConfigurado({}), false)
  assert.equal(googleConfigurado({ ...ENV, GOOGLE_CLIENT_SECRET: '' }), false)
  assert.equal(googleConfigurado({ ...ENV, GOOGLE_CLIENT_ID: ' ' }), false)
  assert.equal(googleConfigurado({ ...ENV, URL_PUBLICA: '' }), false, 'em producao, sem URL_PUBLICA nao ha redirect_uri')
  assert.equal(googleConfigurado(ENV), true)
})

test('config: o redirect_uri sai so do endereco publico (nunca de cabecalho)', () => {
  assert.equal(cfg.redirectUri, 'https://onemore.exemplo.app/api/google/retorno')
  assert.equal(lerConfigGoogle({ ...ENV, URL_PUBLICA: 'https://x.app///' }).redirectUri, 'https://x.app/api/google/retorno')
  // desenvolvimento sem URL_PUBLICA: cai no Vite local
  assert.equal(lerConfigGoogle({ ...ENV, PRODUCAO: '', URL_PUBLICA: '' }).redirectUri, 'http://localhost:5173/api/google/retorno')
})

test('config: o Google falso de teste so vale fora de producao e so em maquina local', () => {
  const dev = { ...ENV, PRODUCAO: '', GOOGLE_AUTH_URL: 'http://127.0.0.1:8098/auth', GOOGLE_TOKEN_URL: 'http://127.0.0.1:8098/token' }
  const c = lerConfigGoogle(dev)
  assert.equal(c.urlAutorizacao, 'http://127.0.0.1:8098/auth')
  assert.equal(c.urlToken, 'http://127.0.0.1:8098/token')
  assert.equal(c.origemFalsa, 'http://127.0.0.1:8098')
  // em producao os desvios sao ignorados, mesmo se alguem os colocar nas variaveis
  const prod = lerConfigGoogle({ ...dev, PRODUCAO: '1' })
  assert.equal(prod.urlAutorizacao, 'https://accounts.google.com/o/oauth2/v2/auth')
  assert.equal(prod.urlToken, 'https://oauth2.googleapis.com/token')
  assert.equal(prod.origemFalsa, null)
  // e nunca aponta pra fora da maquina
  const fora = lerConfigGoogle({ ...dev, GOOGLE_AUTH_URL: 'https://malicioso.com/auth', GOOGLE_TOKEN_URL: 'https://malicioso.com/token' })
  assert.equal(fora.urlAutorizacao, 'https://accounts.google.com/o/oauth2/v2/auth')
  assert.equal(fora.urlToken, 'https://oauth2.googleapis.com/token')
})

/* ---------- endereco de volta ---------- */

test('voltar: so caminho interno do app; o resto vira o inicio', () => {
  assert.equal(voltarSeguro('#/conta'), '#/conta')
  assert.equal(voltarSeguro('#/social/adicionar?convite=K7Q2-XP9M'), '#/social/adicionar?convite=K7Q2-XP9M')
  assert.equal(voltarSeguro('#/'), '#/')
  for (const ruim of [
    'https://malicioso.com', '//malicioso.com', 'javascript:alert(1)', '/conta', '#//malicioso.com/x y',
    '#/a b', '#/a%2f', '#/<script>', '', null, undefined, 42, '#/' + 'a'.repeat(300),
  ]) assert.equal(voltarSeguro(ruim), '#/', String(ruim).slice(0, 30))
})

test('voltar: nao existe jeito de a query sair da propria origem', () => {
  // o destino sempre comeca com "/" + "?" ou "#": caminho relativo na mesma origem
  for (const v of ['#/conta', 'https://x.com', '//x.com']) assert.match(destinoDoApp({ entrou: 'google' }, v), /^\/\?entrou=google#\//)
  assert.equal(destinoDoApp({}, '#/conta'), '/#/conta')
})

test('intencao: so "conectar" muda o padrao', () => {
  assert.equal(intencaoSegura('conectar'), 'conectar')
  for (const v of ['entrar', 'x', '', null, undefined]) assert.equal(intencaoSegura(v), 'entrar')
})

/* ---------- desafio PKCE ---------- */

test('desafio: valores aleatorios e longos; o challenge e o SHA-256 do verifier em base64url', () => {
  const a = novoDesafio(), b = novoDesafio()
  assert.notEqual(a.state, b.state)
  assert.notEqual(a.verifier, b.verifier)
  assert.ok(a.state.length >= 43 && a.verifier.length >= 43 && a.nonce.length >= 16)
  assert.equal(desafioDe(a.verifier), createHash('sha256').update(a.verifier).digest('base64url'))
  // vetor de teste do RFC 7636, apendice B
  assert.equal(desafioDe('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('url de autorizacao: leva tudo que o Google exige, com PKCE S256', () => {
  const d = novoDesafio()
  const u = new URL(urlDeAutorizacao(cfg, d))
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth')
  const q = u.searchParams
  assert.equal(q.get('client_id'), cfg.clientId)
  assert.equal(q.get('redirect_uri'), cfg.redirectUri)
  assert.equal(q.get('response_type'), 'code')
  assert.equal(q.get('scope'), 'openid email profile')
  assert.equal(q.get('state'), d.state)
  assert.equal(q.get('nonce'), d.nonce)
  assert.equal(q.get('code_challenge'), desafioDe(d.verifier))
  assert.equal(q.get('code_challenge_method'), 'S256')
  assert.equal(q.get('prompt'), 'select_account')
  assert.equal(q.get('code_verifier'), null, 'o verifier nunca vai na ida')
  assert.equal(q.get('client_secret'), null, 'o segredo nunca vai na ida')
})

test('cookie do desafio: ida e volta, e rejeita o que nao tem cara de ser nosso', () => {
  const d = { ...novoDesafio(), voltar: '#/conta', intencao: 'conectar' }
  assert.deepEqual(abrirDesafio(empacotarDesafio(d)), d)
  // voltar e intencao sao revalidados mesmo vindo do cookie
  const mexido = abrirDesafio(empacotarDesafio({ ...d, voltar: 'https://x.com', intencao: 'qualquer' }))
  assert.equal(mexido.voltar, '#/')
  assert.equal(mexido.intencao, 'entrar')
  for (const ruim of [null, undefined, '', 'nao-e-base64-de-json', empacotarDesafio({ state: 'curto' }),
    empacotarDesafio({ ...d, state: 'x'.repeat(500) }), empacotarDesafio([]), empacotarDesafio('texto')]) {
    assert.equal(abrirDesafio(ruim), null)
  }
})

test('iguais: tempo constante, e vazio nunca confere com vazio', () => {
  assert.equal(iguais('abc', 'abc'), true)
  assert.equal(iguais('abc', 'abd'), false)
  assert.equal(iguais('abc', 'abcd'), false)
  assert.equal(iguais('', ''), false)
  assert.equal(iguais(null, undefined), false)
})

/* ---------- id_token ---------- */

const AGORA = Date.UTC(2026, 11, 4, 12, 0, 0)
const bom = (extra = {}) => ({
  iss: 'https://accounts.google.com', aud: cfg.clientId, sub: '1098765432', exp: AGORA / 1000 + 3000,
  nonce: 'nonce-de-teste-1234', email: 'Ana.Souza@Gmail.com', email_verified: true, name: 'Ana Souza',
  picture: 'https://lh3.googleusercontent.com/a/xyz=s96-c', ...extra,
})
const opts = { clientId: cfg.clientId, nonce: 'nonce-de-teste-1234', agora: AGORA }

test('id_token valido: devolve sub, e-mail minusculo, nome e foto', () => {
  const r = validarIdToken(bom(), opts)
  assert.deepEqual(r, {
    ok: true, sub: '1098765432', email: 'ana.souza@gmail.com', nome: 'Ana Souza',
    foto: 'https://lh3.googleusercontent.com/a/xyz=s96-c',
  })
})

test('id_token: emissor errado, destinatario errado, vencido, nonce errado e e-mail nao verificado sao recusados', () => {
  const recusa = (extra, motivo) => {
    const r = validarIdToken(bom(extra), opts)
    assert.equal(r.ok, false, JSON.stringify(extra))
    assert.equal(r.motivo, motivo)
  }
  recusa({ iss: 'https://evil.com' }, 'emissor')
  recusa({ iss: undefined }, 'emissor')
  recusa({ aud: 'outro-cliente' }, 'destinatario')
  recusa({ aud: undefined }, 'destinatario')
  recusa({ exp: AGORA / 1000 - 3600 }, 'vencido')
  recusa({ exp: '9999999999' }, 'vencido')
  recusa({ exp: undefined }, 'vencido')
  recusa({ nonce: 'outro-nonce' }, 'nonce')
  recusa({ nonce: undefined }, 'nonce')
  recusa({ email_verified: false }, 'email nao verificado')
  recusa({ email_verified: 'false' }, 'email nao verificado')
  recusa({ email_verified: undefined }, 'email nao verificado')
  recusa({ sub: '' }, 'sub')
  recusa({ sub: 123 }, 'sub')
  recusa({ sub: 'x'.repeat(300) }, 'sub')
  recusa({ email: 'nao-e-email' }, 'email')
  recusa({ email: undefined }, 'email')
})

test('id_token: aceita os dois emissores do Google, o "true" em texto e uma pequena folga de relogio', () => {
  assert.equal(validarIdToken(bom({ iss: 'accounts.google.com' }), opts).ok, true)
  assert.equal(validarIdToken(bom({ email_verified: 'true' }), opts).ok, true)
  assert.equal(validarIdToken(bom({ exp: AGORA / 1000 - 30 }), opts).ok, true, 'venceu ha 30 s: dentro da folga')
  assert.equal(validarIdToken(bom({ exp: AGORA / 1000 - 120 }), opts).ok, false)
})

test('id_token: varios destinatarios exigem azp igual ao cliente', () => {
  assert.equal(validarIdToken(bom({ aud: [cfg.clientId, 'outro'], azp: cfg.clientId }), opts).ok, true)
  assert.equal(validarIdToken(bom({ aud: [cfg.clientId, 'outro'], azp: 'outro' }), opts).motivo, 'azp')
  assert.equal(validarIdToken(bom({ aud: ['outro-1', 'outro-2'] }), opts).motivo, 'destinatario')
})

test('id_token: sem nonce esperado nunca passa, e nome e foto sao limpos', () => {
  assert.equal(validarIdToken(bom(), { ...opts, nonce: '' }).ok, false)
  assert.equal(validarIdToken(null, opts).ok, false)
  assert.equal(validarIdToken('texto', opts).ok, false)
  const r = validarIdToken(bom({ name: `  Ana\n\u0000${'x'.repeat(200)}`, picture: 'https://x/' + 'a'.repeat(600) }), opts)
  assert.equal(r.ok, true)
  assert.ok(!r.nome.includes('\n') && !r.nome.includes('\u0000') && r.nome.length <= 60)
  assert.equal(r.foto, null, 'url de foto gigante some')
})

test('jwt: le o miolo; o que nao e jwt vira null', () => {
  const jwt = ['cabecalho', Buffer.from(JSON.stringify({ sub: '1' })).toString('base64url'), 'assinatura'].join('.')
  assert.deepEqual(lerPayloadDoJwt(jwt), { sub: '1' })
  for (const ruim of [null, '', 'a.b', 'a.b.c.d', 'a.%%%.c', 'a.' + Buffer.from('[1]').toString('base64url') + '.c',
    'a.' + Buffer.from('"texto"').toString('base64url') + '.c']) assert.equal(lerPayloadDoJwt(ruim), null)
})

/* ---------- troca do codigo ---------- */

test('troca do codigo: manda tudo que o Google pede, inclusive o verifier, e devolve o id_token', async () => {
  let visto
  const buscar = async (url, init) => {
    visto = { url, init }
    return { ok: true, status: 200, json: async () => ({ id_token: 'a.b.c', access_token: 'x' }) }
  }
  const r = await trocarCodigo(cfg, { code: 'codigo-1', verifier: 'verif-1' }, buscar)
  assert.equal(r.id_token, 'a.b.c')
  assert.equal(visto.url, 'https://oauth2.googleapis.com/token')
  assert.equal(visto.init.method, 'POST')
  const corpo = new URLSearchParams(visto.init.body)
  assert.equal(corpo.get('grant_type'), 'authorization_code')
  assert.equal(corpo.get('code'), 'codigo-1')
  assert.equal(corpo.get('code_verifier'), 'verif-1')
  assert.equal(corpo.get('client_id'), cfg.clientId)
  assert.equal(corpo.get('client_secret'), cfg.segredo)
  assert.equal(corpo.get('redirect_uri'), cfg.redirectUri)
  assert.ok(visto.init.signal, 'tem prazo')
})

test('troca do codigo: recusa do Google ou resposta sem id_token vira erro, sem vazar o corpo', async () => {
  await assert.rejects(
    trocarCodigo(cfg, { code: 'x', verifier: 'y' }, async () => ({ ok: false, status: 400, json: async () => ({ error: 'invalid_grant', error_description: 'segredo interno' }) })),
    e => /400 invalid_grant/.test(e.message) && !/segredo interno/.test(e.message),
  )
  await assert.rejects(
    trocarCodigo(cfg, { code: 'x', verifier: 'y' }, async () => ({ ok: true, status: 200, json: async () => ({}) })),
    /id_token/,
  )
  await assert.rejects(
    trocarCodigo(cfg, { code: 'x', verifier: 'y' }, async () => ({ ok: true, status: 200, json: async () => { throw new Error('nao e json') } })),
    /id_token/,
  )
})

/* ---------- foto ---------- */

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1, 2, 3])
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')])
const corpoDe = buf => ({ ok: true, body: (async function* () { yield buf })() })

test('foto: so baixa do dominio de fotos do Google, por https', () => {
  for (const ok of ['https://lh3.googleusercontent.com/a/abc=s96-c', 'https://googleusercontent.com/x']) {
    assert.equal(fotoPermitida(ok, cfg), true, ok)
  }
  for (const ruim of [
    'http://lh3.googleusercontent.com/a', 'https://evil.com/a', 'https://googleusercontent.com.evil.com/a',
    'https://evilgoogleusercontent.com/a', 'file:///etc/passwd', 'http://169.254.169.254/latest/meta-data', 'lixo', '',
  ]) assert.equal(fotoPermitida(ruim, cfg), false, ruim)
})

test('foto: com o Google falso de teste, so a origem dele', () => {
  const falso = lerConfigGoogle({ ...ENV, PRODUCAO: '', GOOGLE_AUTH_URL: 'http://127.0.0.1:8098/auth' })
  assert.equal(fotoPermitida('http://127.0.0.1:8098/foto.png', falso), true)
  assert.equal(fotoPermitida('http://127.0.0.1:9999/foto.png', falso), false)
  assert.equal(fotoPermitida('http://127.0.0.1:8098/foto.png', cfg), false, 'em producao nao')
})

test('foto: reconhece PNG, JPEG e WEBP pelo conteudo; SVG e lixo nao', () => {
  assert.equal(tipoDaImagem(PNG), 'image/png')
  assert.equal(tipoDaImagem(JPG), 'image/jpeg')
  assert.equal(tipoDaImagem(WEBP), 'image/webp')
  assert.equal(tipoDaImagem(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null)
  assert.equal(tipoDaImagem(Buffer.from('GIF89a......')), null)
  assert.equal(tipoDaImagem(Buffer.alloc(0)), null)
})

test('foto: baixa como data URL, pede 256 px e nao segue redirecionamento', async () => {
  let visto
  const url = await baixarFoto('https://lh3.googleusercontent.com/a/abc=s96-c', cfg, async (u, init) => {
    visto = { u, init }
    return corpoDe(PNG)
  })
  assert.equal(visto.u, 'https://lh3.googleusercontent.com/a/abc=s256-c')
  assert.equal(visto.init.redirect, 'error')
  assert.equal(url, `data:image/png;base64,${PNG.toString('base64')}`)
  // sem sufixo de tamanho, ele e acrescentado
  await baixarFoto('https://lh3.googleusercontent.com/a/abc', cfg, async u => { visto = { u }; return corpoDe(JPG) })
  assert.equal(visto.u, 'https://lh3.googleusercontent.com/a/abc=s256-c')
})

test('foto: grande demais, tipo errado, erro de rede ou endereco de fora devolvem null', async () => {
  const bom_ = 'https://lh3.googleusercontent.com/a/abc'
  assert.equal(await baixarFoto(bom_, cfg, async () => corpoDe(Buffer.concat([PNG, Buffer.alloc(200 * 1024)]))), null)
  assert.equal(await baixarFoto(bom_, cfg, async () => corpoDe(Buffer.from('<svg></svg>'))), null)
  assert.equal(await baixarFoto(bom_, cfg, async () => ({ ok: false })), null)
  assert.equal(await baixarFoto(bom_, cfg, async () => { throw new Error('rede') }), null)
  let chamou = false
  assert.equal(await baixarFoto('https://evil.com/a.png', cfg, async () => { chamou = true; return corpoDe(PNG) }), null)
  assert.equal(chamou, false, 'nem chega a pedir')
  assert.equal(await baixarFoto(null, cfg, async () => corpoDe(PNG)), null)
})

/* ---------- nome e foto pendentes ---------- */

test('perfil pendente: sai uma vez so e vence em 10 minutos', () => {
  guardarPerfil('u1', { nome: 'Ana', foto: 'https://x' }, 1000)
  assert.deepEqual(tomarPerfil('u1', 1000 + 5 * 60_000), { nome: 'Ana', foto: 'https://x' })
  assert.equal(tomarPerfil('u1', 1000 + 5 * 60_000), null, 'apagado depois de entregue')
  guardarPerfil('u2', { nome: 'Bia', foto: null }, 1000)
  assert.equal(tomarPerfil('u2', 1000 + 11 * 60_000), null)
  assert.equal(tomarPerfil('nao-existe'), null)
})

/* ---------- qual conta ---------- */

/** Banco de mentira: uma lista de contas e o registro do que foi chamado. */
function banco(contas = []) {
  const chamadas = []
  return {
    contas, chamadas,
    async porSub(sub) { return contas.find(c => c.google_sub === sub) ?? null },
    async porEmail(email) { return contas.find(c => c.email === email) ?? null },
    async ligar(id, sub, o) {
      chamadas.push(['ligar', id, sub, o])
      const c = contas.find(x => x.id === id)
      if (!c || c.google_sub) return null
      c.google_sub = sub
      if (o.removerSenha) c.senha_hash = null
      return { ok: true }
    },
    async criar(email, sub) {
      chamadas.push(['criar', email, sub])
      const c = { id: `novo-${contas.length}`, email, google_sub: sub, senha_hash: null, email_verificado: true }
      contas.push(c)
      return { id: c.id, email }
    },
  }
}
const G = { sub: 'sub-ana', email: 'ana@gmail.com', nome: 'Ana', foto: null }

test('conta: ja ligada ao Google e a conta dela, sem ligar nada', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: 'sub-ana', senha_hash: null }])
  const r = await escolherConta(G, 'entrar', null, db)
  assert.deepEqual(r, { usuario: db.contas[0], como: 'existente', senhaRemovida: false })
  assert.equal(db.chamadas.length, 0)
})

test('conta: mesmo google_sub vale mesmo se o e-mail do Google mudou', async () => {
  const db = banco([{ id: 'a', email: 'ana@antigo.com', google_sub: 'sub-ana', senha_hash: null }])
  const r = await escolherConta({ ...G, email: 'ana@novo.com' }, 'entrar', null, db)
  assert.equal(r.como, 'existente')
  assert.equal(r.usuario.id, 'a')
})

test('conta: sem conta nenhuma, cria uma nova sem senha', async () => {
  const db = banco()
  const r = await escolherConta(G, 'entrar', null, db)
  assert.equal(r.como, 'nova')
  assert.equal(r.usuario.email, 'ana@gmail.com')
  assert.deepEqual(db.chamadas, [['criar', 'ana@gmail.com', 'sub-ana']])
})

test('conta: conta com o mesmo e-mail e e-mail JA verificado e ligada e mantem a senha', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: 'hash', email_verificado: true }])
  const r = await escolherConta(G, 'entrar', null, db)
  assert.deepEqual([r.como, r.senhaRemovida, r.usuario.id], ['ligada', false, 'a'])
  assert.equal(db.contas[0].senha_hash, 'hash')
  assert.deepEqual(db.chamadas[0][3], { confirmarEmail: true, removerSenha: false })
})

test('conta: conta com senha e e-mail NUNCA verificado perde a senha ao ligar (protege de quem se cadastrou antes com o e-mail alheio)', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: 'hash', email_verificado: false }])
  const r = await escolherConta(G, 'entrar', null, db)
  assert.deepEqual([r.como, r.senhaRemovida], ['ligada', true])
  assert.equal(db.contas[0].senha_hash, null)
  assert.equal(db.contas[0].google_sub, 'sub-ana')
  assert.deepEqual(db.chamadas[0][3], { confirmarEmail: true, removerSenha: true })
})

test('conta: conta sem senha (nunca teve) nao tem o que remover', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: null, email_verificado: false }])
  assert.equal((await escolherConta(G, 'entrar', null, db)).senhaRemovida, false)
})

test('conta: e-mail ja ligado a OUTRO Google nao e tomado', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: 'sub-de-outra-pessoa', senha_hash: null }])
  assert.deepEqual(await escolherConta(G, 'entrar', null, db), { erro: 'em-uso' })
  assert.equal(db.chamadas.length, 0)
})

test('conta: corrida no insert - quem chegou primeiro ganha e a conta dele e usada', async () => {
  const db = banco()
  db.criar = async () => {
    db.contas.push({ id: 'corrida', email: 'ana@gmail.com', google_sub: 'sub-ana', senha_hash: null })
    throw Object.assign(new Error('duplicada'), { code: '23505' })
  }
  const r = await escolherConta(G, 'entrar', null, db)
  assert.deepEqual([r.como, r.usuario.id], ['existente', 'corrida'])
  // outro erro do banco nao e engolido
  db.criar = async () => { throw new Error('banco caiu') }
  db.contas.length = 0
  await assert.rejects(escolherConta(G, 'entrar', null, db), /banco caiu/)
})

test('conectar: exige sessao, liga a ESSA conta e nunca mexe na senha', async () => {
  const sessao = { id: 'a', email: 'ana@gmail.com' }
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: 'hash', email_verificado: false }])
  assert.deepEqual(await escolherConta(G, 'conectar', null, db), { erro: 'sem-sessao' })
  const r = await escolherConta(G, 'conectar', sessao, db)
  assert.deepEqual([r.como, r.senhaRemovida], ['conectada', false])
  assert.equal(db.contas[0].senha_hash, 'hash')
  assert.deepEqual(db.chamadas[0][3], { confirmarEmail: true, removerSenha: false })
})

test('conectar: Google com e-mail diferente da conta liga, mas nao confirma o e-mail da conta', async () => {
  const db = banco([{ id: 'a', email: 'ana@trabalho.com', google_sub: null, senha_hash: 'hash' }])
  await escolherConta(G, 'conectar', { id: 'a', email: 'ana@trabalho.com' }, db)
  assert.equal(db.chamadas[0][3].confirmarEmail, false)
})

test('conectar: Google que ja e de outra conta, ou conta que ja tem outro Google, volta com erro', async () => {
  const db = banco([
    { id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: 'h' },
    { id: 'b', email: 'bia@gmail.com', google_sub: 'sub-ana', senha_hash: 'h' },
  ])
  assert.deepEqual(await escolherConta(G, 'conectar', { id: 'a', email: 'ana@gmail.com' }, db), { erro: 'em-uso' })
  const db2 = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: 'outro-sub', senha_hash: 'h' }])
  assert.deepEqual(await escolherConta(G, 'conectar', { id: 'a', email: 'ana@gmail.com' }, db2), { erro: 'ja-tem-google' })
  // ja conectado a este mesmo Google: nada a fazer, sem erro
  const db3 = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: 'sub-ana', senha_hash: 'h' }])
  assert.equal((await escolherConta(G, 'conectar', { id: 'a', email: 'ana@gmail.com' }, db3)).como, 'conectada')
})

test('conectar: a corrida contra o indice unico do google_sub vira erro "em-uso"', async () => {
  const db = banco([{ id: 'a', email: 'ana@gmail.com', google_sub: null, senha_hash: 'h' }])
  db.ligar = async () => ({ repetido: true })
  assert.deepEqual(await escolherConta(G, 'conectar', { id: 'a', email: 'ana@gmail.com' }, db), { erro: 'em-uso' })
})
