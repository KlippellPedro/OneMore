/**
 * Teste de seguranca da API de ponta a ponta, por HTTP, contra um servidor
 * LOCAL com banco descartavel. Cria contas, tenta ler e mexer no que e dos
 * outros (backup, caixa de envios, alunos de outro treinador), forca bruta,
 * CSRF, corpo gigante e exclusao de conta - e confere que tudo e barrado.
 *
 * Nao entra no `npm test` porque precisa de Postgres. Pra rodar:
 *
 *   docker run -d --name onemore-pg -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=onemore -p 127.0.0.1:55432:5432 postgres:16-alpine
 *   DATABASE_URL=postgres://postgres:teste@127.0.0.1:55432/onemore node servidor.js --porta=8099
 *   npm run test:api            (ou ONEMORE_API=http://127.0.0.1:8099/api npm run test:api)
 *
 * O bloco "esqueci a senha" precisa ler os e-mails que o servidor mandou: suba o
 * servidor com EMAIL_CAIXA=<pasta> (ele grava cada e-mail la, sem mandar pra
 * ninguem) e rode o teste com ONEMORE_CAIXA=<a mesma pasta>. Pra testar o
 * vencimento do link, passe tambem ONEMORE_DB=<a DATABASE_URL do banco
 * descartavel>. Sem isso, o bloco inteiro e pulado e avisa.
 *
 * NUNCA aponte isto pra producao: ele cria contas e as apaga. Por isso so
 * aceita localhost.
 */
const B = process.env.ONEMORE_API || 'http://127.0.0.1:8099/api'
if (!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//.test(B)) {
  console.error(`Recusado: ${B} nao e local. Este teste cria e apaga contas.`)
  process.exit(2)
}
let falhas = 0, ok = 0
const checar = (cond, nome, extra = '') => {
  if (cond) { ok++; console.log('  ok   ', nome) } else { falhas++; console.log('  FALHA', nome, extra) }
}
const sufixo = Date.now().toString(36)
let ipN = 1
async function req(metodo, rota, corpo, cookie, hdr = {}) {
  const r = await fetch(B + rota, {
    method: metodo,
    headers: {
      ...(corpo !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      'x-forwarded-for': `10.0.${Math.floor(ipN / 250)}.${ipN++ % 250}`,
      ...hdr,
    },
    body: corpo === undefined ? undefined : (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)),
  })
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch { /* nao e json */ }
  return { s: r.status, j, t, h: r.headers }
}
const ck = r => (r.h.get('set-cookie') || '').split(';')[0]
async function conta(nome) {
  const email = `${nome}-${sufixo}@teste.dev`
  const r = await req('POST', '/conta', { email, senha: 'Senha-forte-' + nome })
  return { email, cookie: ck(r), r }
}

console.log('# contas')
const A = await conta('a'), Bc = await conta('b'), C = await conta('c')
checar(A.r.s === 201 && A.cookie.startsWith('onemore_sessao='), 'cria conta A com cookie')
checar(/HttpOnly/.test(A.r.h.get('set-cookie')) && /SameSite=Lax/.test(A.r.h.get('set-cookie')), 'cookie HttpOnly + SameSite')
checar(A.r.j?.codigo === undefined, 'o cadastro nao devolve mais codigo de recuperacao (a senha se redefine por e-mail)')
const dup = await req('POST', '/conta', { email: A.email.replace('@', '+x@'), senha: 'Outra-senha-123' })
checar(dup.s === 409, 'mesma caixa com +tag nao cria 2a conta', dup.s)
const fraca = await req('POST', '/conta', { email: `f-${sufixo}@teste.dev`, senha: '12345678' })
checar(fraca.s === 400, 'senha comum recusada')
const longa = await req('POST', '/conta', { email: `g-${sufixo}@teste.dev`, senha: 'x'.repeat(5000) })
  .catch(() => ({ s: 'conexao-cortada' }))
checar(longa.s === 413, 'senha gigante recusada com 413 legivel', longa.s)

console.log('# sessao')
checar((await req('GET', '/dados')).s === 401, 'GET /dados sem login = 401')
checar((await req('GET', '/eu', undefined, 'onemore_sessao=lixo')).s === 204, 'cookie forjado nao autentica')
const login = await req('POST', '/sessao', { email: A.email, senha: 'Senha-forte-a' })
checar(login.s === 200, 'login A')
const A2 = ck(login)
const errado = await req('POST', '/sessao', { email: A.email, senha: 'errada-errada' })
const inexistente = await req('POST', '/sessao', { email: `nao-${sufixo}@teste.dev`, senha: 'errada-errada' })
checar(errado.s === 401 && inexistente.s === 401 && errado.j.erro === inexistente.j.erro, 'mesma msg pra senha errada e e-mail inexistente')
await req('DELETE', '/sessao', undefined, A2)
checar((await req('GET', '/eu', undefined, A2)).s === 204, 'logout invalida o token no servidor')

console.log('# trocar senha e sair dos outros aparelhos')
{
  const D = await conta('d')
  const entrar = async senha => req('POST', '/sessao', { email: D.email, senha })
  const D2 = ck(await entrar('Senha-forte-d'))
  const nova = { atual: 'Senha-forte-d', nova: 'Nova-senha-d1' }
  checar((await req('PUT', '/senha', nova)).s === 401, 'trocar a senha sem login = 401')
  checar((await req('PUT', '/senha', { nova: nova.nova }, D.cookie)).s === 401, 'trocar a senha sem informar a atual = 401')
  checar((await req('PUT', '/senha', { atual: 'errada-errada', nova: nova.nova }, D.cookie)).s === 401, 'senha atual errada = 401')
  checar((await req('PUT', '/senha', { ...nova, nova: 'curta' }, D.cookie)).s === 400, 'senha nova curta = 400')
  checar((await req('PUT', '/senha', { ...nova, nova: '12345678' }, D.cookie)).s === 400, 'senha nova comum = 400')
  checar((await req('PUT', '/senha', { ...nova, nova: nova.atual }, D.cookie)).s === 400, 'senha nova igual a atual = 400')
  checar((await req('PUT', '/senha', nova, D.cookie, { 'sec-fetch-site': 'cross-site' })).s === 403, 'trocar a senha cross-site = 403')
  checar((await req('GET', '/eu', undefined, D2)).s === 200, 'nenhuma tentativa barrada derrubou sessao')

  checar((await req('PUT', '/senha', nova, D.cookie)).s === 204, 'troca a senha com a atual certa')
  checar((await req('GET', '/eu', undefined, D.cookie)).s === 200, 'a sessao que trocou a senha continua')
  checar((await req('GET', '/eu', undefined, D2)).s === 204, 'as outras sessoes da conta caem na troca de senha')
  checar((await entrar('Senha-forte-d')).s === 401, 'a senha antiga nao entra mais')
  const D3 = ck(await entrar(nova.nova))
  checar(D3.startsWith('onemore_sessao='), 'a senha nova entra')

  // sair dos outros aparelhos: so este fica
  const D4 = ck(await entrar(nova.nova))
  checar((await req('DELETE', '/sessoes/outras')).s === 401, 'sair dos outros sem login = 401')
  checar((await req('DELETE', '/sessoes/outras', undefined, D3, { 'sec-fetch-site': 'cross-site' })).s === 403, 'sair dos outros cross-site = 403')
  const fora = await req('DELETE', '/sessoes/outras', undefined, D3)
  checar(fora.s === 200 && fora.j?.encerradas >= 2, 'encerra as outras sessoes e diz quantas', `${fora.s} ${fora.t}`)
  checar((await req('GET', '/eu', undefined, D3)).s === 200, 'a sessao que pediu continua')
  checar((await req('GET', '/eu', undefined, D4)).s === 204 && (await req('GET', '/eu', undefined, D.cookie)).s === 204,
    'as outras sessoes morreram')
  checar((await req('GET', '/eu', undefined, A.cookie)).s === 200, 'sessao de OUTRA conta nao e tocada')
  const vazio = await req('DELETE', '/sessoes/outras', undefined, D3)
  checar(vazio.s === 200 && vazio.j?.encerradas === 0, 'sem outras sessoes, encerra 0')
}

console.log('# esqueci a senha (link por e-mail)')
{
  const CAIXA = process.env.ONEMORE_CAIXA
  const DBURL = process.env.ONEMORE_DB
  checar((await req('POST', '/recuperacao', {}, A.cookie)).s === 404, 'a rota do codigo de recuperacao nao existe mais')
  checar((await req('POST', '/senha', { email: A.email, codigo: 'ABCD-2345-EFGH', senha: 'Nova-senha-123' })).s === 404, 'a troca de senha por codigo nao existe mais')
  if (!CAIXA) {
    console.log('  pulado: suba o servidor com EMAIL_CAIXA=<pasta> e rode com ONEMORE_CAIXA=<a mesma pasta>')
  } else {
    const { readdir, readFile } = await import('node:fs/promises')
    const { join } = await import('node:path')
    const esperar = ms => new Promise(ok => setTimeout(ok, ms))
    /** Os e-mails que chegaram pra este endereco, do mais antigo pro mais novo. */
    async function caixaDe(email) {
      const achados = []
      for (const nome of (await readdir(CAIXA).catch(() => [])).sort()) {
        const j = JSON.parse(await readFile(join(CAIXA, nome), 'utf8').catch(() => 'null'))
        if (j && j.para === email) achados.push(j)
      }
      return achados
    }
    /** O servidor responde antes de mandar: espera o e-mail aparecer (ate ~4 s). */
    async function esperarEmail(email, quantos) {
      for (let i = 0; i < 40; i++) {
        const l = await caixaDe(email)
        if (l.length >= quantos) return l
        await esperar(100)
      }
      return caixaDe(email)
    }
    const tokenDe = m => decodeURIComponent(m.texto.match(/token=([A-Za-z0-9_%-]+)/)[1])

    const E = await conta('rs1')
    const antes = (await caixaDe(E.email)).length
    checar(antes === 0, 'caixa de teste comeca vazia pra essa conta', antes)

    // --- pedido
    const esq = await req('POST', '/senha/esqueci', { email: E.email })
    checar(esq.s === 204, 'pedir o link responde 204', `${esq.s} ${esq.t}`)
    const [m1] = await esperarEmail(E.email, 1)
    checar(!!m1, 'o e-mail com o link chegou')
    checar(m1?.assunto === 'Redefina sua senha do OneMore', 'assunto do e-mail', m1?.assunto)
    checar(/^https?:\/\/[^/]+\/#\/redefinir-senha\?token=[A-Za-z0-9_-]{43}$/m.test(m1?.texto ?? ''), 'o texto puro traz o link com o token no #')
    checar(m1 && m1.html.includes('Criar nova senha') && m1.html.includes(E.email), 'o HTML traz o botao e o e-mail da conta')
    const t1 = m1 ? tokenDe(m1) : ''

    // --- a resposta nao entrega quem tem conta
    const fantasma = `fantasma-${sufixo}@teste.dev`
    const esqFant = await req('POST', '/senha/esqueci', { email: fantasma })
    checar(esqFant.s === 204 && esqFant.t === esq.t, 'e-mail sem conta recebe a MESMA resposta (nao revela quem tem conta)', `${esqFant.s}`)
    await esperar(800)
    checar((await caixaDe(fantasma)).length === 0, 'e-mail sem conta nao recebe nada')
    checar((await req('POST', '/senha/esqueci', { email: 'isso-nao-e-email' })).s === 400, 'e-mail com formato invalido = 400')
    checar((await req('POST', '/senha/esqueci', {})).s === 400, 'sem e-mail = 400')
    checar((await req('POST', '/senha/esqueci', { email: E.email.replace('@', '+tag@').toUpperCase() })).s === 204, 'maiuscula e +tag caem na mesma conta (204)')
    const [, m2] = await esperarEmail(E.email, 2)
    checar(!!m2, 'a variacao com +tag tambem gerou o e-mail (e foi pro endereco cadastrado)')
    const t2 = m2 ? tokenDe(m2) : ''
    checar(t1 && t2 && t1 !== t2, 'cada pedido gera um token diferente')

    // --- so um link vale por vez
    const l1 = await req('POST', '/senha/link', { token: t1 })
    checar(l1.s === 410, 'o link antigo morreu quando pediram outro', l1.s)
    const l2 = await req('POST', '/senha/link', { token: t2 })
    checar(l2.s === 200 && l2.j?.email === `${E.email[0]}******@teste.dev` && !String(l2.t).includes(E.email), 'o link novo vale e mostra o e-mail so mascarado', l2.t)
    for (const lixo of ['', 'curto', 'A'.repeat(43), 'x'.repeat(3000), "'; drop table usuarios; --" + 'A'.repeat(20)]) {
      const r = await req('POST', '/senha/link', { token: lixo }).catch(() => ({ s: 'cortada' }))
      checar(r.s === 410 || r.s === 413, `token lixo (${String(lixo).slice(0, 12)}...) nao vale`, r.s)
    }
    checar((await req('POST', '/senha/link', { token: t2 })).s === 200, 'conferir o link nao gasta o link')

    // --- redefinir
    const SENHA_NOVA = 'Cavalo-bateria-grampo-9'
    const sessaoAntiga = E.cookie
    checar((await req('POST', '/senha/redefinir', { token: t2, senha: 'curta' })).s === 400, 'senha curta = 400')
    checar((await req('POST', '/senha/redefinir', { token: t2, senha: '12345678' })).s === 400, 'senha comum = 400')
    checar((await req('POST', '/senha/redefinir', { token: t2, senha: E.email })).s === 400, 'senha igual ao e-mail = 400')
    checar((await req('POST', '/senha/redefinir', { token: t2, senha: 'x'.repeat(200) })).s === 400, 'senha longa demais = 400')
    checar((await req('POST', '/senha/link', { token: t2 })).s === 200, 'senha recusada NAO gasta o link')
    checar((await req('POST', '/senha/redefinir', { token: 'B'.repeat(43), senha: SENHA_NOVA })).s === 410, 'token que nunca existiu = 410')
    checar((await req('POST', '/senha/redefinir', { senha: SENHA_NOVA })).s === 410, 'sem token = 410')
    checar((await req('GET', '/eu', undefined, sessaoAntiga)).s === 200, 'nenhuma tentativa barrada derrubou a sessao')

    const ok = await req('POST', '/senha/redefinir', { token: t2, senha: SENHA_NOVA })
    checar(ok.s === 200 && ok.j?.email === E.email, 'redefine com o link certo', `${ok.s} ${ok.t}`)
    const sessaoNova = ck(ok)
    checar(sessaoNova.startsWith('onemore_sessao=') && /HttpOnly/.test(ok.h.get('set-cookie')), 'e ja entra (cookie HttpOnly)')
    checar((await req('GET', '/eu', undefined, sessaoNova)).s === 200, 'a sessao nova funciona')
    checar((await req('GET', '/eu', undefined, sessaoAntiga)).s === 204, 'as sessoes de antes caem')
    checar((await req('POST', '/sessao', { email: E.email, senha: 'Senha-forte-rs1' })).s === 401, 'a senha antiga nao entra mais')
    checar((await req('POST', '/sessao', { email: E.email, senha: SENHA_NOVA })).s === 200, 'a senha nova entra')
    checar((await req('POST', '/senha/redefinir', { token: t2, senha: 'Outra-senha-forte-7' })).s === 410, 'o link nao funciona duas vezes')
    checar((await req('POST', '/senha/link', { token: t2 })).s === 410, 'e a conferencia tambem diz que ja foi usado')

    // --- aviso de senha alterada
    const todos = await esperarEmail(E.email, 3)
    checar(todos.some(m => m.assunto === 'Sua senha do OneMore foi alterada'), 'chegou o aviso "sua senha foi alterada"')
    checar(!todos.some(m => (m.texto + m.html).includes(SENHA_NOVA)), 'nenhum e-mail leva a senha')

    // --- trocar a senha logado tambem anula link pendente e avisa
    await req('POST', '/senha/esqueci', { email: E.email })
    const m4 = (await esperarEmail(E.email, 4))[3]
    const t4 = m4 ? tokenDe(m4) : ''
    checar((await req('POST', '/senha/link', { token: t4 })).s === 200, 'novo link valido antes de trocar a senha dentro do app')
    const troca = await req('PUT', '/senha', { atual: SENHA_NOVA, nova: 'Outra-senha-forte-7' }, sessaoNova)
    checar(troca.s === 204, 'troca a senha dentro do app', troca.s)
    checar((await req('POST', '/senha/link', { token: t4 })).s === 410, 'trocar a senha dentro do app anula o link que estava no e-mail')
    const apos = await esperarEmail(E.email, 5)
    checar(apos.filter(m => m.assunto === 'Sua senha do OneMore foi alterada').length === 2, 'trocar dentro do app tambem manda o aviso')

    // --- freio por e-mail alvo: 3 por hora, sem mudar a resposta
    const F = await conta('rs2')
    for (let i = 0; i < 3; i++) await req('POST', '/senha/esqueci', { email: F.email })
    const quarto = await req('POST', '/senha/esqueci', { email: F.email })
    checar(quarto.s === 204, 'o 4o pedido na hora ainda responde 204 (o freio nao muda a resposta)')
    await esperar(1500)
    checar((await caixaDe(F.email)).length === 3, 'mas so 3 e-mails saem por hora pra um mesmo endereco', (await caixaDe(F.email)).length)

    // --- freio por IP
    let freouIp = false
    for (let i = 0; i < 12 && !freouIp; i++) {
      const r = await req('POST', '/senha/esqueci', { email: `ip-${i}-${sufixo}@teste.dev` }, undefined, { 'x-forwarded-for': '10.88.0.1' })
      if (r.s === 429) freouIp = true
    }
    checar(freouIp, 'muitos pedidos do mesmo IP levam 429')

    // --- vencimento (precisa do banco descartavel)
    if (!DBURL) {
      console.log('  pulado o teste de vencimento: passe ONEMORE_DB=<DATABASE_URL do banco descartavel>')
    } else if (!/@(127\.0\.0\.1|localhost|\[::1\])[:/]/.test(DBURL)) {
      console.log('  Recusado: ONEMORE_DB nao e local.')
      falhas++
    } else {
      const pg = (await import('pg')).default
      const c = new pg.Client({ connectionString: DBURL })
      await c.connect()
      try {
        const G = await conta('rs3')
        await req('POST', '/senha/esqueci', { email: G.email })
        const [mg] = await esperarEmail(G.email, 1)
        const tg = tokenDe(mg)
        checar((await req('POST', '/senha/link', { token: tg })).s === 200, 'link recem-pedido vale')
        const { rowCount } = await c.query("update redefinicoes_senha set expira_em = now() - interval '1 minute' where usuario_id = (select id from usuarios where email = $1)", [G.email])
        checar(rowCount === 1, 'forcei o vencimento do link')
        checar((await req('POST', '/senha/link', { token: tg })).s === 410, 'link vencido nao vale')
        checar((await req('POST', '/senha/redefinir', { token: tg, senha: 'Cavalo-bateria-grampo-9' })).s === 410, 'link vencido nao redefine')
        checar((await req('POST', '/sessao', { email: G.email, senha: 'Senha-forte-rs3' })).s === 200, 'a senha antiga continua valendo')
        const guardado = await c.query('select token_hash from redefinicoes_senha where usuario_id = (select id from usuarios where email = $1)', [G.email])
        checar(guardado.rows.every(r => r.token_hash !== tg && !r.token_hash.includes(tg)), 'o banco guarda so o hash do token, nunca o token')
      } finally { await c.end() }
    }
  }
}

console.log('# login com Google (Google falso)')
{
  const FALSO = process.env.ONEMORE_GOOGLE
  const cfg = (await req('GET', '/config')).j
  if (!FALSO) {
    console.log('  pulado: suba servidor/google-falso.mjs e o servidor com as variaveis do Google (veja o topo de google-falso.mjs) e rode com ONEMORE_GOOGLE=http://127.0.0.1:8098')
  } else if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(FALSO)) {
    console.log('  Recusado: ONEMORE_GOOGLE nao e local.'); falhas++
  } else if (!cfg?.google) {
    console.log('  Recusado: o servidor diz google:false - suba-o com GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_AUTH_URL e GOOGLE_TOKEN_URL'); falhas++
  } else {
    const pg = process.env.ONEMORE_DB ? (await import('pg')).default : null
    const sub = n => 'sub-' + sufixo + '-' + n
    const mail = n => n + '-g-' + sufixo + '@teste.dev'
    const persona = p => fetch(FALSO + '/persona', { method: 'POST', body: JSON.stringify(p) })
    const ip = () => ({ 'x-forwarded-for': '10.77.' + Math.floor(ipN / 250) + '.' + (ipN++ % 250) })
    const cookiesDe = r => r.headers.getSetCookie().map(c => c.split(';')[0])
    const nomeCookie = (r, nome) => cookiesDe(r).find(c => c.startsWith(nome + '='))
    /**
     * O vai-e-volta inteiro, como o navegador faria (sem seguir redirecionamento, pra ler cada um).
     * Devolve a resposta FINAL do /retorno: { s, loc, sessao, r }.
     */
    async function viaGoogle(p, { intencao = 'entrar', voltar = '#/conta', cookie = '', mexer = x => x, codigoAntigo } = {}) {
      await persona(p)
      const ida = await fetch(B + '/google/entrar?intencao=' + intencao + '&voltar=' + encodeURIComponent(voltar), { redirect: 'manual', headers: ip() })
      const meu = nomeCookie(ida, 'onemore_google')
      const noGoogle = await fetch(ida.headers.get('location'), { redirect: 'manual' })
      const volta = new URL(noGoogle.headers.get('location'))
      const q = mexer({ code: codigoAntigo ?? volta.searchParams.get('code'), state: volta.searchParams.get('state'), error: volta.searchParams.get('error'), cookie: meu })
      const params = new URLSearchParams()
      for (const k of ['code', 'state', 'error']) if (q[k]) params.set(k, q[k])
      const r = await fetch(B + '/google/retorno?' + params, {
        redirect: 'manual', headers: { ...ip(), cookie: [q.cookie, cookie].filter(Boolean).join('; ') },
      })
      return { s: r.status, loc: r.headers.get('location') ?? '', sessao: nomeCookie(r, 'onemore_sessao'), r, ida, codigo: volta.searchParams.get('code') }
    }
    const ok_ = r => r.s === 302 && /^\/\?entrou=google/.test(r.loc) && !!r.sessao
    const erro_ = (r, motivo = 'erro') => r.s === 302 && r.loc.startsWith('/?google=' + motivo) && !r.sessao

    // --- a ida
    const ida = await fetch(B + '/google/entrar?voltar=%23%2Fconta', { redirect: 'manual', headers: ip() })
    const destino = new URL(ida.headers.get('location'))
    checar(ida.status === 302 && destino.origin === FALSO, 'entrar redireciona pro Google', ida.status)
    checar(destino.searchParams.get('code_challenge_method') === 'S256' && destino.searchParams.get('code_challenge')?.length === 43, 'a ida leva PKCE S256')
    checar(destino.searchParams.get('state')?.length >= 43 && !!destino.searchParams.get('nonce'), 'a ida leva state e nonce')
    checar(destino.searchParams.get('redirect_uri') === 'http://localhost:5173/api/google/retorno', 'o redirect_uri vem da configuracao, nao do Host')
    const ckGoogle = ida.headers.getSetCookie().find(c => c.startsWith('onemore_google='))
    checar(/HttpOnly/.test(ckGoogle) && /SameSite=Lax/.test(ckGoogle) && /Path=\/api\/google/.test(ckGoogle) && /Max-Age=600/.test(ckGoogle), 'cookie do desafio: HttpOnly, SameSite=Lax, so pra /api/google, 10 min')
    checar(!ida.headers.get('location').includes('verifier'), 'o verifier nao viaja pro Google na ida')
    const hostil = await fetch(B + '/google/entrar?voltar=' + encodeURIComponent('https://malicioso.com'), { redirect: 'manual', headers: ip() })
    checar(hostil.status === 302, 'voltar hostil nao quebra a ida')

    // --- conta nova
    const novo = await viaGoogle({ sub: sub(1), email: mail('nova'), name: 'Nova Pessoa' })
    checar(ok_(novo) && novo.loc === '/?entrou=google&conta=nova#/conta', 'conta nova entra pelo Google e volta pro lugar de onde saiu', novo.loc)
    checar(/Max-Age=0/.test(novo.r.headers.getSetCookie().find(c => c.startsWith('onemore_google='))), 'o cookie do desafio e apagado na volta')
    const euNovo = await req('GET', '/eu', undefined, novo.sessao)
    checar(euNovo.j?.email === mail('nova') && euNovo.j?.metodos?.google === true && euNovo.j?.metodos?.senha === false, '/eu diz que entra so pelo Google')
    const perfil = await req('GET', '/google/perfil', undefined, novo.sessao)
    checar(perfil.s === 200 && perfil.j.nome === 'Nova Pessoa' && /^data:image\/png;base64,/.test(perfil.j.foto ?? ''), 'perfil do Google: nome e foto baixada pelo servidor (data URL)')
    checar((await req('GET', '/google/perfil', undefined, novo.sessao)).s === 204, 'o perfil sai uma vez so')
    checar((await req('GET', '/google/perfil')).s === 401, 'perfil exige login')
    const semSenha = await req('POST', '/sessao', { email: mail('nova'), senha: 'qualquer-coisa-123' })
    const inexistente = await req('POST', '/sessao', { email: mail('nunca-existiu'), senha: 'qualquer-coisa-123' })
    checar(semSenha.s === 401 && semSenha.j.erro === inexistente.j.erro, 'login com senha numa conta so do Google nao revela nada')
    checar((await req('GET', '/dados', undefined, novo.sessao)).s === 204, 'a conta nova ja pode usar o backup')

    // --- entrar de novo (mesmo google_sub) e e-mail do Google que mudou
    const de_novo = await viaGoogle({ sub: sub(1), email: mail('nova-trocou'), name: 'Nova Pessoa' })
    checar(ok_(de_novo) && !/conta=nova/.test(de_novo.loc), 'voltar a entrar pelo Google nao cria outra conta')
    checar((await req('GET', '/eu', undefined, de_novo.sessao)).j?.email === mail('nova'), 'o google_sub manda: e a mesma conta mesmo com o e-mail do Google diferente')

    // --- defesas
    const stateErrado = await viaGoogle({ sub: sub(2), email: mail('x2') }, { mexer: q => ({ ...q, state: 'state-forjado-' + 'x'.repeat(40) }) })
    checar(erro_(stateErrado), 'state errado e recusado')
    const semState = await viaGoogle({ sub: sub(2), email: mail('x2') }, { mexer: q => ({ ...q, state: '' }) })
    checar(erro_(semState), 'sem state e recusado')
    const semCookie = await viaGoogle({ sub: sub(2), email: mail('x2') }, { mexer: q => ({ ...q, cookie: '' }) })
    checar(erro_(semCookie), 'sem o cookie do desafio e recusado')
    const cookieLixo = await viaGoogle({ sub: sub(2), email: mail('x2') }, { mexer: q => ({ ...q, cookie: 'onemore_google=lixo' }) })
    checar(erro_(cookieLixo), 'cookie do desafio adulterado e recusado')
    const reuso = await viaGoogle({ sub: sub(3), email: mail('x3') })
    checar(ok_(reuso), 'conta x3 entra')
    const repetido = await viaGoogle({ sub: sub(3), email: mail('x3') }, { codigoAntigo: reuso.codigo })
    checar(erro_(repetido), 'o mesmo codigo nao troca duas vezes')
    const cancelou = await viaGoogle({ sub: sub(4), email: mail('x4'), cancelar: true })
    checar(erro_(cancelou, 'cancelado'), 'cancelar no Google volta com google=cancelado')
    const falhou = await viaGoogle({ sub: sub(4), email: mail('x4'), erro: true })
    checar(erro_(falhou), 'erro do Google volta com google=erro')
    for (const defeito of ['nonce', 'aud', 'iss', 'exp']) {
      checar(erro_(await viaGoogle({ sub: sub(4), email: mail('x4'), adulterar: defeito })), 'id_token com ' + defeito + ' adulterado e recusado')
    }
    checar(erro_(await viaGoogle({ sub: sub(4), email: mail('x4'), email_verified: false })), 'e-mail nao verificado pelo Google e recusado')
    checar((await req('POST', '/sessao', { email: mail('x4'), senha: 'Senha-forte-123' })).s === 401, 'nenhuma dessas tentativas criou conta')
    const hostilVolta = await viaGoogle({ sub: sub(5), email: mail('x5') }, { voltar: 'https://malicioso.com' })
    checar(ok_(hostilVolta) && hostilVolta.loc === '/?entrou=google&conta=nova#/', 'voltar=https://malicioso.com vira #/', hostilVolta.loc)
    const comConsulta = await viaGoogle({ sub: sub(6), email: mail('x6') }, { voltar: '#/social/adicionar?convite=K7Q2-XP9M' })
    checar(comConsulta.loc.endsWith('#/social/adicionar?convite=K7Q2-XP9M'), 'voltar interno com ?convite= e mantido')
    checar(erro_(await viaGoogle({ sub: sub(2), email: mail('x2') }, { mexer: q => ({ ...q, code: 'codigo-inventado' }) })), 'codigo inventado e recusado')

    // --- conta antiga com senha, e-mail NUNCA confirmado: ligar apaga a senha (pre-sequestro)
    const antiga = await conta('gantiga')
    const antigaOutra = await req('POST', '/sessao', { email: antiga.email, senha: 'Senha-forte-gantiga' })
    await req('PUT', '/dados', { payload: { app: 'onemore', perfil: { nome: 'Dados da antiga' }, dados: {} } }, antiga.cookie)
    const ligou = await viaGoogle({ sub: sub(7), email: antiga.email, name: 'Dona Antiga' })
    checar(ok_(ligou) && /senha=removida/.test(ligou.loc) && !/conta=nova/.test(ligou.loc), 'conta com senha e e-mail nao confirmado: liga e avisa que a senha saiu', ligou.loc)
    checar((await req('GET', '/eu', undefined, ligou.sessao)).j?.email === antiga.email, 'e a MESMA conta (os dados dela estao la)')
    const mt = (await req('GET', '/eu', undefined, ligou.sessao)).j?.metodos
    checar(mt?.google === true && mt?.senha === false, 'agora entra so pelo Google')
    checar((await req('GET', '/eu', undefined, antiga.cookie)).s === 204 && (await req('GET', '/eu', undefined, ck(antigaOutra))).s === 204, 'as sessoes antigas foram derrubadas')
    checar((await req('POST', '/sessao', { email: antiga.email, senha: 'Senha-forte-gantiga' })).s === 401, 'a senha antiga (de quem pode ter se cadastrado antes) nao serve mais')
    checar((await req('GET', '/dados', undefined, ligou.sessao)).j?.payload?.perfil?.nome === 'Dados da antiga', 'os treinos (backup) da conta antiga continuam la')

    // --- conta antiga com e-mail JA confirmado (precisa do banco descartavel): ligar mantem a senha
    if (pg) {
      const c = new pg.Client({ connectionString: process.env.ONEMORE_DB })
      await c.connect()
      try {
        const confirmada = await conta('gconf')
        await c.query('update usuarios set email_verificado = true where email = $1', [confirmada.email])
        const lig = await viaGoogle({ sub: sub(8), email: confirmada.email })
        checar(ok_(lig) && !/senha=removida/.test(lig.loc), 'e-mail ja confirmado: liga e NAO apaga a senha')
        checar((await req('POST', '/sessao', { email: confirmada.email, senha: 'Senha-forte-gconf' })).s === 200, 'e a senha continua entrando')
        const m2 = (await req('GET', '/eu', undefined, lig.sessao)).j?.metodos
        checar(m2?.google === true && m2?.senha === true, 'entra com os dois')
        const g = await c.query('select google_sub, senha_hash from usuarios where email = $1', [confirmada.email])
        checar(g.rows[0].google_sub === sub(8), 'o banco guarda o google_sub')
      } finally { await c.end() }
    } else console.log('  pulado o caso do e-mail ja confirmado: passe ONEMORE_DB')

    // --- e-mail ja ligado a OUTRO Google nao e tomado
    const emUso = await viaGoogle({ sub: sub(9), email: mail('nova') })
    checar(erro_(emUso, 'em-uso'), 'o e-mail de uma conta ligada a outro Google nao e tomado por um terceiro')

    // --- conectar o Google numa conta logada
    const logada = await conta('gcon')
    const sem = await viaGoogle({ sub: sub(10), email: mail('gcon-google') }, { intencao: 'conectar' })
    checar(erro_(sem, 'sem-sessao'), 'conectar sem estar logado e recusado')
    const con = await viaGoogle({ sub: sub(10), email: mail('gcon-google') }, { intencao: 'conectar', cookie: logada.cookie })
    checar(con.s === 302 && con.loc === '/?conectou=google#/conta' && !con.sessao, 'conectar liga e NAO troca a sessao', con.loc)
    const m3 = (await req('GET', '/eu', undefined, logada.cookie)).j
    checar(m3?.email === logada.email && m3.metodos.google === true && m3.metodos.senha === true, 'a conta passa a entrar com os dois, mesmo com o e-mail do Google diferente')
    checar((await req('POST', '/sessao', { email: logada.email, senha: 'Senha-forte-gcon' })).s === 200, 'a senha continua valendo')
    const outraConta = await conta('gcon2')
    const tomou = await viaGoogle({ sub: sub(10), email: mail('gcon-google') }, { intencao: 'conectar', cookie: outraConta.cookie })
    checar(erro_(tomou, 'em-uso'), 'um Google que ja e de outra conta nao liga numa segunda')
    const segundo = await viaGoogle({ sub: sub(11), email: mail('gcon-google-2') }, { intencao: 'conectar', cookie: logada.cookie })
    checar(erro_(segundo, 'ja-tem-google'), 'conta que ja tem um Google nao liga outro sem desconectar')

    // --- desconectar
    checar((await req('DELETE', '/google')).s === 401, 'desconectar exige login')
    const des = await req('DELETE', '/google', undefined, logada.cookie)
    checar(des.s === 204, 'desconectar (conta com senha)')
    checar((await req('GET', '/eu', undefined, logada.cookie)).j?.metodos?.google === false, 'e o Google sai dos metodos')
    checar((await req('DELETE', '/google', undefined, logada.cookie)).s === 400, 'desconectar sem Google ligado da 400')
    const soGoogle = await req('DELETE', '/google', undefined, novo.sessao)
    checar(soGoogle.s === 400 && /senha/i.test(soGoogle.j.erro), 'conta so do Google nao pode desconectar (ficaria sem jeito de entrar)')

    // --- criar senha numa conta so do Google
    const cria = await req('PUT', '/senha', { nova: 'Cavalo-bateria-grampo-9' }, novo.sessao)
    checar(cria.s === 204, 'conta so do Google cria senha sem informar a atual')
    const m4 = (await req('GET', '/eu', undefined, novo.sessao)).j?.metodos
    checar(m4?.google === true && m4?.senha === true, 'passa a ter os dois metodos')
    checar((await req('POST', '/sessao', { email: mail('nova'), senha: 'Cavalo-bateria-grampo-9' })).s === 200, 'e entra com e-mail e senha')
    checar((await req('PUT', '/senha', { nova: 'Outra-senha-forte-77' }, novo.sessao)).s === 401, 'depois de ter senha, trocar exige a atual')

    // --- excluir conta so do Google pede o e-mail
    persona({ sub: sub(12), email: mail('apagar') })
    const apagar = await viaGoogle({ sub: sub(12), email: mail('apagar') })
    const semConf = await req('DELETE', '/conta', {}, apagar.sessao)
    checar(semConf.s === 400, 'excluir conta so do Google sem confirmacao: 400')
    checar((await req('DELETE', '/conta', { confirmacao: 'outro@teste.dev' }, apagar.sessao)).s === 400, 'com o e-mail errado: 400')
    checar((await req('DELETE', '/conta', { senha: 'qualquer-coisa-123' }, apagar.sessao)).s === 400, 'senha nao serve onde nao ha senha')
    checar((await req('DELETE', '/conta', { confirmacao: mail('apagar').toUpperCase() }, apagar.sessao)).s === 200, 'digitando o e-mail (qualquer caixa) a conta e excluida')
    checar((await req('GET', '/eu', undefined, apagar.sessao)).s === 204, 'e a sessao morre junto')
    const volta = await viaGoogle({ sub: sub(12), email: mail('apagar') })
    checar(ok_(volta) && /conta=nova/.test(volta.loc), 'o mesmo Google depois da exclusao comeca uma conta nova, vazia')
    await persona({})
  }
}

console.log('# CSRF')
const csrf = await req('PUT', '/dados', { payload: { app: 'onemore', dados: {} } }, A.cookie, { 'sec-fetch-site': 'cross-site' })
checar(csrf.s === 403, 'escrita cross-site bloqueada')

console.log('# relato de erro (sem login, sem banco)')
checar((await req('POST', '/erro', { mensagem: 'teste e2e', origem: 'tela', rota: '#/x?y=1' })).s === 204, 'relato sem login = 204')
checar((await req('POST', '/erro', { origem: 'tela' })).s === 400, 'relato sem mensagem = 400')
checar((await req('POST', '/erro', { mensagem: 'x' }, undefined, { 'sec-fetch-site': 'cross-site' })).s === 403, 'relato cross-site = 403')
checar((await req('POST', '/erro', { mensagem: 'x'.repeat(20_000) })).s === 413, 'relato gigante = 413 (corpo cortado no teto)')
checar((await req('GET', '/erro')).s === 404, 'GET /erro nao existe (404): so POST')

console.log('# dados (backup) - so o dono')
const payloadA = {
  app: 'onemore', versao: 1,
  dados: {
    perfil: [{ id: 'me', nome: 'A' }],
    glicemia: [{ id: 'g1', valor: 99 }],
    sessoes: [{ id: 's1', concluida: 1, inicio: Date.now(), series: [{ exercicioId: 'supino', feito: true }] }],
  },
}
checar((await req('PUT', '/dados', { payload: payloadA }, A.cookie)).s === 200, 'A grava backup')
checar((await req('PUT', '/dados', { payload: { app: 'outro' } }, A.cookie)).s === 400, 'payload de outro app recusado')
const bLe = await req('GET', '/dados', undefined, Bc.cookie)
checar(bLe.s === 204, 'B nao enxerga backup de A (204 vazio)', bLe.s)
{
  // estado grande desce comprimido e chega inteiro (o fetch descompacta sozinho)
  const grande = { ...payloadA, dados: { ...payloadA.dados, dieta: Array.from({ length: 400 }, (_, i) => ({ id: 'd' + i, data: '2026-01-01', refeicao: 'Almoço', gramas: 100 })) } }
  checar((await req('PUT', '/dados', { payload: grande }, A.cookie)).s === 200, 'A grava backup grande')
  const lido = await req('GET', '/dados', undefined, A.cookie, { 'accept-encoding': 'gzip' })
  checar(lido.s === 200 && lido.h.get('content-encoding') === 'gzip' && lido.j?.payload?.dados?.dieta?.length === 400,
    'backup grande desce em gzip e chega inteiro', `${lido.s} ${lido.h.get('content-encoding')}`)
  checar((await req('PUT', '/dados', { payload: payloadA }, A.cookie)).s === 200, 'A volta ao backup pequeno')
}
checar((await req('PUT', '/dados', '{lixo', A.cookie)).s === 400, 'JSON invalido = 400')

console.log('# amigos')
const convA = (await req('POST', '/amigos/convite', {}, A.cookie)).j.convite
checar(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(convA), 'convite gerado')
checar((await req('POST', '/amigos', { codigo: convA }, A.cookie)).s === 400, 'nao adiciona a si mesmo')
const add = await req('POST', '/amigos', { codigo: convA }, Bc.cookie)
checar(add.s === 201, 'B vira amigo de A')
checar(!JSON.stringify(add.j).includes(A.email), 'resposta de amigo nao vaza e-mail')
await req('PUT', '/amigos/cartao', {
  cartao: { nome: '<img src=x onerror=alert(1)>', xp: 1e15, extra: 'x', dias: ['2026-01-01', 'lixo'] },
}, A.cookie)
const amigosB = await req('GET', '/amigos', undefined, Bc.cookie)
const cartao = amigosB.j.amigos[0]?.cartao
checar(cartao && cartao.xp === 1_000_000_000 && !('extra' in cartao) && cartao.dias.length === 1, 'cartao validado campo a campo no servidor')

console.log('# envios - IDOR')
const pacote = { app: 'onemore', tipo: 'semana', rotinas: [{ nome: 'T', itens: [] }] }
const idAvistoPorB = amigosB.j.amigos[0].id
const envA = await req('POST', '/envios', { para: [idAvistoPorB], tipo: 'treino', nome: 'x', conteudo: pacote }, Bc.cookie)
checar(envA.s === 201, 'B manda treino pra amigo A')
const idBvistoPorA = (await req('GET', '/amigos', undefined, A.cookie)).j.amigos[0].id
const envNaoAmigo = await req('POST', '/envios', { para: [idBvistoPorA], tipo: 'treino', nome: 'x', conteudo: pacote }, C.cookie)
checar(envNaoAmigo.s === 409, 'C (nao amigo) nao consegue mandar pra B', envNaoAmigo.s)
const caixaA = await req('GET', '/envios', undefined, A.cookie)
const idEnvio = caixaA.j.envios[0]?.id
checar(!!idEnvio, 'A recebeu o envio')
await req('DELETE', '/envios', { id: idEnvio }, C.cookie)
checar((await req('GET', '/envios', undefined, A.cookie)).j.envios.length === 1, 'C nao apaga envio da caixa de A')
checar((await req('GET', '/envios', undefined, C.cookie)).j.envios.length === 0, 'C nao ve a caixa de A')

console.log('# presenca e treino ao vivo')
const TREINO_VIVO = {
  v: 1, nome: 'Pernas', inicio: Date.now() - 600_000, feitas: 2, total: 4, atual: 1,
  email: 'vaza@teste.dev', glicemia: 120,
  exercicios: [
    { nome: 'Agachamento', series: [{ carga: 80, reps: 10, feita: true, nota: 'dor' }, { carga: 80, reps: 9, feita: true }] },
    { nome: 'Leg press', series: [{ carga: 200, reps: 12, feita: false }, { carga: 200, reps: 12, feita: false }] },
  ],
}
checar((await req('PUT', '/social/pulso', { estado: 'online' })).s === 401, 'pulso sem login = 401')
checar((await req('GET', `/social/ao-vivo?id=${idAvistoPorB}`)).s === 401, 'ao-vivo sem login = 401')
const semSocial = await req('PUT', '/social/pulso', { estado: 'online' }, C.cookie)
checar(semSocial.s === 200 && semSocial.j.usaSocial === false && semSocial.j.amigos.length === 0, 'conta sem amigo nem codigo: usaSocial false e nada guardado')
checar((await req('PUT', '/social/pulso', { estado: 'dormindo' }, A.cookie)).s === 400, 'estado fora da lista = 400')
checar((await req('PUT', '/social/pulso', 'lixo', A.cookie)).s === 400, 'corpo que nao e objeto = 400')
const pulsoGrande = await req('PUT', '/social/pulso', { estado: 'online', treino: 'x'.repeat(40000) }, A.cookie).catch(e => ({ s: 'conexao-cortada', e }))
checar(pulsoGrande.s === 413 || pulsoGrande.s === 'conexao-cortada', 'pulso gigante recusado (413)', pulsoGrande.s)

const veA = async () => (await req('PUT', '/social/pulso', { estado: 'online' }, Bc.cookie)).j.amigos.find(a => a.id === idAvistoPorB)

await req('PUT', '/social/pulso', { estado: 'online' }, A.cookie)
const a1 = await veA()
checar(a1?.estado === 'online', 'B ve A online')

await req('PUT', '/social/pulso', { estado: 'treinando', treino: TREINO_VIVO }, A.cookie)
const a2 = await veA()
checar(a2?.estado === 'treinando' && a2.treino?.nome === 'Pernas' && a2.treino.feitas === 2 && a2.treino.total === 4, 'B ve A treinando com o resumo')
checar(!('exercicios' in (a2?.treino ?? {})), 'a lista de amigos nao leva os exercicios')

const vivo = await req('GET', `/social/ao-vivo?id=${idAvistoPorB}`, undefined, Bc.cookie)
checar(vivo.s === 200 && vivo.j.estado === 'treinando' && vivo.j.treino.exercicios.length === 2, 'B acompanha o treino de A ao vivo')
checar(!/vaza@teste|glicemia|dor/.test(JSON.stringify(vivo.j)), 'o ao-vivo nao leva campo que nao e do treino (e-mail, saude, notas)')
checar(vivo.j.treino.exercicios[0].series[0].feita === true && vivo.j.treino.atual === 1, 'serie feita e exercicio atual chegam')

const vivoC = await req('GET', `/social/ao-vivo?id=${idAvistoPorB}`, undefined, C.cookie)
checar(vivoC.s === 403, 'C (nao amigo de A) nao acompanha o treino de A', vivoC.s)
checar(!/Pernas|Agachamento/.test(vivoC.t), 'a recusa nao entrega nada do treino')
checar((await req('GET', '/social/ao-vivo?id=00000000-0000-4000-8000-000000000000', undefined, Bc.cookie)).s === 403, 'id que nao existe responde igual a nao-amigo (403)')
checar((await req('GET', '/social/ao-vivo?id=lixo', undefined, Bc.cookie)).s === 400, 'id invalido = 400')
checar((await req('PUT', '/social/pulso', { estado: 'online' }, C.cookie)).j.amigos.length === 0, 'C nao ve a presenca de ninguem')

await req('PUT', '/social/pulso', { estado: 'treinando', aoVivo: false, treino: TREINO_VIVO }, A.cookie)
const a3 = await veA()
checar(a3?.estado === 'treinando' && !a3.treino, 'ao-vivo desligado: B ve "treinando" sem detalhes')
const vivo403 = await req('GET', `/social/ao-vivo?id=${idAvistoPorB}`, undefined, Bc.cookie)
checar(vivo403.s === 403 && !/Pernas|Agachamento/.test(vivo403.t), 'ao-vivo desligado: B recebe 403 sem o treino')

await req('PUT', '/social/pulso', { estado: 'oculto', treino: TREINO_VIVO }, A.cookie)
const a4 = await veA()
checar(a4?.estado === 'offline' && a4.visto === null, 'oculto: B ve A offline e sem "visto por ultimo"')
const vivoOculto = await req('GET', `/social/ao-vivo?id=${idAvistoPorB}`, undefined, Bc.cookie)
checar(vivoOculto.s === 200 && vivoOculto.j.estado === 'offline' && vivoOculto.j.treino === null, 'oculto: o ao-vivo tambem nao mostra o treino')

await req('PUT', '/social/pulso', { estado: 'online' }, A.cookie)
await req('PUT', '/social/pulso', { estado: 'ausente' }, A.cookie)
const a5 = await veA()
checar(a5?.estado === 'offline' && typeof a5.visto === 'string', 'ausente: B ve A offline com o visto por ultimo')

console.log('# equipe - IDOR')
const eq = await req('POST', '/equipe', { nome: 'Equipe C', treinador: 'Treinador C' }, C.cookie)
checar(eq.s === 201, 'C cria equipe')
const codEq = eq.j.minha.codigo
const entra = await req('POST', '/equipe/entrar', { codigo: codEq, permissoes: { corpo: false, dieta: false, glicemia: true } }, A.cookie)
checar(entra.s === 200 && entra.j.participo.permissoes.dieta === false, 'A entra na equipe sem liberar dieta')
const minha = await req('GET', '/equipe', undefined, C.cookie)
const idA = minha.j.minha.alunos[0].id
const leAluno = await req('GET', `/equipe/aluno?id=${idA}`, undefined, C.cookie)
checar(leAluno.s === 200, 'treinador C le aluno A')
checar(!JSON.stringify(leAluno.j).includes('"g1"'), 'glicemia de A nunca chega ao treinador')
checar(leAluno.j.dados && !('dieta' in leAluno.j.dados), 'dieta nao liberada nao chega')
const bLeA = await req('GET', `/equipe/aluno?id=${idA}`, undefined, Bc.cookie)
checar(bLeA.s === 404, 'B (nao treinador) nao le A', bLeA.s)
const prescB = await req('PUT', '/equipe/prescricao', { aluno: idA, tipo: 'treino', nome: 'x', conteudo: pacote }, Bc.cookie)
checar(prescB.s === 404, 'B nao prescreve pra aluno de C', prescB.s)
await req('DELETE', '/equipe/aluno', { id: idA }, Bc.cookie)
checar((await req('GET', '/equipe', undefined, C.cookie)).j.minha.alunos.length === 1, 'B nao tira aluno da equipe de C')
const sqli = await req('GET', `/equipe/aluno?id=${encodeURIComponent("' or 1=1 --")}`, undefined, C.cookie)
checar(sqli.s === 400, 'id com SQL recusado antes do banco')
const prescTipo = await req('PUT', '/equipe/prescricao', { aluno: idA, tipo: 'programa = null, dieta', nome: 'x', conteudo: pacote }, C.cookie)
checar(prescTipo.s === 400, 'tipo fora da lista nao vira SQL')

console.log('# conversas')
{
  const idA2 = idAvistoPorB          // A, como o B enxerga
  const idB2 = idBvistoPorA          // B, como o A enxerga
  const idC2 = entra.j.participo.treinadorId // C (treinador de A), como o A enxerga
  checar(/^[0-9a-f-]{36}$/.test(idC2 ?? ''), 'o aluno recebe o id do treinador pra abrir a conversa')
  const enviar = (de, para, corpo) => req('POST', '/conversas/mensagens', { com: para, ...corpo }, de.cookie)
  const ler = (de, com, q = '') => req('GET', `/conversas/mensagens?com=${com}${q}`, undefined, de.cookie)

  // sem login e cross-site
  checar((await req('GET', '/conversas')).s === 401, 'lista de conversas sem login = 401')
  checar((await req('GET', `/conversas/mensagens?com=${idB2}`)).s === 401, 'ler conversa sem login = 401')
  checar((await req('POST', '/conversas/mensagens', { com: idB2, tipo: 'texto', texto: 'oi' })).s === 401, 'mandar mensagem sem login = 401')
  checar((await req('PUT', '/conversas/lida', { com: idB2 })).s === 401, 'marcar lida sem login = 401')
  checar((await req('POST', '/conversas/mensagens', { com: idB2, tipo: 'texto', texto: 'oi' }, A.cookie, { 'sec-fetch-site': 'cross-site' })).s === 403,
    'mandar mensagem cross-site = 403')

  // amigos conversam; o texto e guardado como texto
  const m1 = await enviar(A, idB2, { tipo: 'texto', texto: 'Bora treinar amanha?' })
  checar(m1.s === 201 && m1.j.mensagem.texto === 'Bora treinar amanha?' && m1.j.mensagem.de === idA2, 'A manda texto pra B (201)', `${m1.s} ${m1.t}`)
  const script = '<script>alert(1)</script><img src=x onerror=alert(2)>'
  const m2 = await enviar(A, idB2, { tipo: 'texto', texto: script })
  checar(m2.s === 201 && m2.j.mensagem.texto === script, '<script> e guardado como texto, sem mexer')
  const lidoB = await ler(Bc, idA2)
  checar(lidoB.s === 200 && lidoB.j.mensagens.some(m => m.texto === script) && /^application\/json/.test(lidoB.h.get('content-type')),
    'B le a conversa; o texto volta igual e a resposta e JSON, nunca HTML')

  // validacao
  const ruins = [
    [{ tipo: 'sistema', texto: 'x' }, 'tipo fora da lista'],
    [{ tipo: 'texto', texto: '   ' }, 'texto vazio'],
    [{ tipo: 'texto' }, 'texto ausente'],
    [{ tipo: 'reacao', texto: '💩' }, 'emoji fora da lista'],
    [{ tipo: 'treino', ref: { nome: 'x', dia: 'ontem' } }, 'treino sem dia valido'],
  ]
  for (const [corpo, nome] of ruins) checar((await enviar(A, idB2, corpo)).s === 400, `recusa: ${nome}`)
  checar((await req('POST', '/conversas/mensagens', { com: 'lixo', tipo: 'texto', texto: 'x' }, A.cookie)).s === 400, 'conversa com id invalido = 400')
  const longo = await enviar(A, idB2, { tipo: 'texto', texto: 'a'.repeat(1500) })
  checar(longo.s === 201 && longo.j.mensagem.texto.length === 1000, 'texto acima de 1000 e cortado em 1000')
  const gigante = await enviar(A, idB2, { tipo: 'texto', texto: 'x'.repeat(20000) }).catch(() => ({ s: 'conexao-cortada' }))
  checar(gigante.s === 413 || gigante.s === 'conexao-cortada', 'corpo gigante de mensagem recusado (413)', gigante.s)

  // quem nao e amigo nem equipe: 403, e nada vaza
  checar((await ler(C, idB2)).s === 403, 'C (nao amigo de B) nao le a conversa com B (403)')
  const cEnviaB = await enviar(C, idB2, { tipo: 'texto', texto: 'oi B' })
  checar(cEnviaB.s === 403 && !/Bora treinar|script/.test(cEnviaB.t), 'C nao manda mensagem pra B (403), sem vazar nada')
  checar((await enviar(Bc, idC2, { tipo: 'texto', texto: 'oi C' })).s === 403, 'B nao manda mensagem pra C (403)')
  checar((await ler(Bc, '00000000-0000-4000-8000-000000000000')).s === 403, 'conta que nao existe responde igual a nao-amigo (403)')
  checar((await enviar(A, idA2, { tipo: 'texto', texto: 'eu comigo' })).s === 403, 'ninguem conversa consigo mesmo (403)')
  const cLeA = await ler(C, idA2)
  checar(cLeA.s === 200 && !cLeA.t.includes('Bora treinar') && !cLeA.t.includes('script'),
    'C (treinador de A) le so a conversa C-A: as de A com os amigos ficam fora')

  // contadores e leitura
  const pulsoB = await req('PUT', '/social/pulso', { estado: 'online' }, Bc.cookie)
  checar(pulsoB.j.naoLidas === 3 && pulsoB.j.porAmigo[idA2] === 3, 'o pulso de B traz as nao lidas, no total e por amigo', JSON.stringify(pulsoB.j.porAmigo))
  checar((await req('PUT', '/conversas/lida', { com: idA2 }, C.cookie)).s === 204
    && (await req('PUT', '/social/pulso', { estado: 'online' }, Bc.cookie)).j.naoLidas === 3,
    'marcar lida a conversa de outra pessoa nao zera a de B')
  const listaB = await req('GET', '/conversas', undefined, Bc.cookie)
  checar(listaB.j.conversas.length === 1 && listaB.j.conversas[0].com === idA2 && listaB.j.conversas[0].naoLidas === 3
    && listaB.j.conversas[0].ultima.texto.length === 1000, 'B lista a conversa com A, com a ultima mensagem e o contador')
  checar((await req('PUT', '/conversas/lida', { com: idA2 }, Bc.cookie)).s === 204, 'B marca a conversa como lida (204)')
  const pulsoB2 = await req('PUT', '/social/pulso', { estado: 'online' }, Bc.cookie)
  checar(pulsoB2.j.naoLidas === 0 && !(idA2 in pulsoB2.j.porAmigo), 'depois de ler, o contador zera')
  const lidoA = await ler(A, idB2)
  checar(lidoA.j.lidaAte >= m2.j.mensagem.seq, 'A ve que B leu (lidaAte)')

  // reacao, cutucar e repeticao
  const reacao = { tipo: 'reacao', texto: '💪', ref: { dia: '2026-12-03', nome: 'Pernas', x: 'lixo' } }
  const r1 = await enviar(A, idB2, reacao)
  const r2 = await enviar(A, idB2, reacao)
  checar(r1.s === 201 && r2.s === 200 && r1.j.mensagem.id === r2.j.mensagem.id, 'a mesma reacao ao mesmo treino nao vira duas mensagens')
  checar(!('x' in r1.j.mensagem.ref) && r1.j.mensagem.ref.nome === 'Pernas', 'a referencia da reacao so leva dia e nome')
  const f1 = await enviar(A, idB2, { tipo: 'reacao', texto: '💪', ref: { dia: '2026-12-04', nome: 'Pernas', aoVivo: true } })
  const f2 = await enviar(A, idB2, { tipo: 'reacao', texto: '💪', ref: { dia: '2026-12-04', nome: 'Pernas', aoVivo: true } })
  checar(f1.s === 201 && f2.s === 201, '"mandar forca" ao vivo pode repetir')
  const c1 = await enviar(A, idB2, { tipo: 'cutucar' })
  const c2 = await enviar(A, idB2, { tipo: 'cutucar' })
  checar(c1.s === 201 && c2.s === 429, 'chamar pra treinar: uma por hora por amigo (429)', `${c1.s} ${c2.s}`)
  const tr = await enviar(A, idB2, { tipo: 'treino', ref: { nome: 'Costas', dia: '2026-12-03', series: 12, volume: 4000, minutos: 55, peso: 80 } })
  checar(tr.s === 201 && !('peso' in tr.j.mensagem.ref), 'treino compartilhado so leva os campos do cartao')

  // repetir com o mesmo id nao duplica; o id de outra conta nao se pega
  // aleatorio por execucao: a mensagem fica no banco, e o id e unico no servidor todo
  const ID = crypto.randomUUID()
  const i1 = await enviar(A, idB2, { id: ID, tipo: 'texto', texto: 'com id' })
  const i2 = await enviar(A, idB2, { id: ID, tipo: 'texto', texto: 'com id' })
  checar(i1.s === 201 && i2.s === 200 && i1.j.mensagem.seq === i2.j.mensagem.seq, 'tentar de novo com o mesmo id nao duplica')
  checar((await enviar(Bc, idA2, { id: ID, tipo: 'texto', texto: 'roubei o id' })).s === 409, 'o id de uma mensagem de outra conta nao se reaproveita (409)')

  // quem nao quer receber mensagem de amigo
  await req('PUT', '/amigos/cartao', { cartao: { nome: 'A', semMensagens: true } }, A.cookie)
  const bloq = await enviar(Bc, idA2, { tipo: 'texto', texto: 'oi' })
  checar(bloq.s === 403 && /não está recebendo/.test(bloq.j.erro), 'amigo que desligou as mensagens nao recebe (403)', `${bloq.s} ${bloq.t}`)
  checar((await enviar(Bc, idA2, { tipo: 'reacao', texto: '🔥', ref: { dia: '2026-12-01', nome: 'X' } })).s === 403, 'nem reacao chega pra quem desligou')
  checar((await enviar(A, idB2, { tipo: 'texto', texto: 'eu posso escrever' })).s === 201, 'quem desligou ainda consegue escrever')

  // equipe: treinador e aluno conversam sem ser amigos, e mesmo com as mensagens de amigos desligadas
  const eqIda = await enviar(C, idA2, { tipo: 'texto', texto: 'Oi A, como foi o treino?' })
  checar(eqIda.s === 201, 'treinador manda mensagem pro aluno (mesmo com mensagens de amigos desligadas)', `${eqIda.s} ${eqIda.t}`)
  checar((await enviar(A, idC2, { tipo: 'texto', texto: 'Foi bom!' })).s === 201, 'aluno responde ao treinador')
  const listaA = await req('GET', '/conversas', undefined, A.cookie)
  checar(listaA.j.conversas.some(c => c.com === idC2 && c.nome === 'Treinador C'), 'a lista traz o nome do treinador pra quem nao e amigo')
  await req('PUT', '/amigos/cartao', { cartao: { nome: 'A' } }, A.cookie)
  checar((await enviar(Bc, idA2, { tipo: 'texto', texto: 'voltou?' })).s === 201, 'religou as mensagens: o amigo volta a poder escrever')

  // freio e paginacao, num par a parte (o freio trava a conta por um minuto)
  const E = await conta('e'), F = await conta('f')
  const convE = (await req('POST', '/amigos/convite', {}, E.cookie)).j.convite
  await req('POST', '/amigos', { codigo: convE }, F.cookie)
  const idE = (await req('GET', '/amigos', undefined, F.cookie)).j.amigos[0].id
  const idF = (await req('GET', '/amigos', undefined, E.cookie)).j.amigos[0].id
  let n429 = 0, enviadas = 0
  for (let i = 0; i < 34; i++) {
    const r = await enviar(F, idE, { tipo: 'texto', texto: `rajada ${i}` })
    if (r.s === 429) n429++; else if (r.s === 201) enviadas++
  }
  checar(n429 > 0 && enviadas === 30, 'mais de 30 mensagens por minuto trava (429)', `${enviadas} enviadas, ${n429} barradas`)
  for (let i = 0; i < 24; i++) await enviar(E, idF, { tipo: 'texto', texto: `volume ${i}` })
  const p1 = await ler(E, idF)
  checar(p1.j.mensagens.length === 50 && p1.j.mais === true, 'a primeira pagina tem 50 e avisa que ha mais', `${p1.j.mensagens.length} ${p1.j.mais}`)
  const seqs = p1.j.mensagens.map(m => m.seq)
  checar(seqs.every((s, i) => i === 0 || s > seqs[i - 1]), 'as mensagens vem da mais velha pra mais nova')
  const p0 = await ler(E, idF, `&antes=${seqs[0]}`)
  checar(p0.j.mensagens.length === 4 && p0.j.mensagens.every(m => m.seq < seqs[0]) && p0.j.mais === false, '`antes` traz as mais velhas e acaba', `${p0.j.mensagens.length}`)
  const pN = await ler(E, idF, `&depois=${seqs[seqs.length - 3]}`)
  checar(pN.j.mensagens.length === 2 && pN.j.mais === false, '`depois` traz so as mais novas que o cursor')
  checar((await ler(E, idF, '&antes=abc')).s === 400, 'cursor que nao e numero = 400')
  checar((await ler(E, idF, '&depois=-1')).s === 400, 'cursor negativo = 400')

  // desfazer a amizade apaga a conversa, dos dois lados
  checar((await req('GET', '/conversas', undefined, E.cookie)).j.conversas.length === 1, 'E e F tem uma conversa')
  await req('DELETE', '/amigos', { id: idE }, F.cookie)
  checar((await req('GET', '/conversas', undefined, E.cookie)).j.conversas.length === 0
    && (await req('GET', '/conversas', undefined, F.cookie)).j.conversas.length === 0, 'desfazer a amizade apaga a conversa dos dois lados')
  checar((await ler(E, idF)).s === 403 && (await enviar(E, idF, { tipo: 'texto', texto: 'ainda ai?' })).s === 403, 'ex-amigos nao conversam mais (403)')

  // ... mas se ha vinculo de equipe, a conversa fica
  const convA2 = (await req('POST', '/amigos/convite', {}, A.cookie)).j.convite
  await req('POST', '/amigos', { codigo: convA2 }, C.cookie)
  await req('DELETE', '/amigos', { id: idA2 }, C.cookie)
  const aindaC = await ler(C, idA2)
  checar(aindaC.s === 200 && aindaC.j.mensagens.some(m => m.texto === 'Foi bom!'), 'desfazer a amizade nao apaga a conversa de treinador e aluno')
}

console.log('# limites')
const grande = await req('PUT', '/amigos/cartao', { cartao: { nome: 'x'.repeat(40000) } }, A.cookie).catch(e => ({ s: 'conexao-cortada', e }))
checar(grande.s === 413 && /grande demais/.test(grande.j?.erro ?? ''), 'corpo acima do teto da rota = 413 com mensagem', grande.s)
const enorme = await req('PUT', '/dados', { payload: { app: 'onemore', lixo: 'x'.repeat(13 * 1024 * 1024) } }, A.cookie)
  .catch(() => ({ s: 'conexao-cortada' }))
checar(enorme.s === 413 || enorme.s === 'conexao-cortada', 'backup acima de 12 MB recusado', enorme.s)
checar((await req('GET', '/eu', undefined, A.cookie)).s === 200, 'servidor segue de pe depois do corpo gigante')
const rota404 = await req('GET', '/naoexiste', undefined, A.cookie)
checar(rota404.s === 404 && !/at |Error/.test(rota404.t), '404 sem stack trace')
// site: asset que nao existe e 404 (senao o service worker guarda o index.html
// no lugar do JS); pagina desconhecida continua sendo o app
const SITE = B.replace(/\/api$/, '')
const assetFaltando = await fetch(SITE + '/assets/Nao-Existe-ABC123.js')
checar(assetFaltando.status === 404 && !/html/.test(assetFaltando.headers.get('content-type') ?? ''),
  'asset inexistente = 404, nao index.html', assetFaltando.status)
const paginaDesconhecida = await fetch(SITE + '/treinos')
checar(paginaDesconhecida.status === 200 && /html/.test(paginaDesconhecida.headers.get('content-type') ?? ''),
  'caminho de pagina continua abrindo o app')

console.log('# cabecalhos')
const h = (await req('GET', '/eu')).h
checar(h.get('x-content-type-options') === 'nosniff' && h.get('x-frame-options') === 'DENY'
  && /frame-ancestors 'none'/.test(h.get('content-security-policy')), 'nosniff, DENY, CSP')
checar(h.get('cache-control') === 'no-store', 'API no-store')

console.log('# forca bruta')
const alvo = `bruta-${sufixo}@teste.dev`
await req('POST', '/conta', { email: alvo, senha: 'Senha-forte-bruta' })
let travou = false
for (let i = 0; i < 25; i++) {
  const r = await req('POST', '/sessao', { email: alvo, senha: 'chute-' + i })
  if (r.s === 429) { travou = true; break }
}
checar(travou, 'login trava por conta mesmo trocando de IP')

console.log('# teto de escritas por conta')
let freou = false
for (let i = 0; i < 130 && !freou; i++) {
  const r = await req('PUT', '/amigos/cartao', { cartao: { nome: 'n' + i } }, C.cookie)
  if (r.s === 429) freou = true
}
checar(freou, 'conta logada nao consegue escrever sem parar (429)')
checar((await req('GET', '/equipe', undefined, C.cookie)).s === 200, 'leitura continua liberada com o teto de escrita')

console.log('# exclusao de conta')
const exclErr = await req('DELETE', '/conta', { senha: 'errada' }, Bc.cookie)
checar(exclErr.s === 401, 'excluir exige a senha certa')
const excl = await req('DELETE', '/conta', { senha: 'Senha-forte-b' }, Bc.cookie)
checar(excl.s === 200, 'B exclui a conta')
checar((await req('GET', '/eu', undefined, Bc.cookie)).s === 204, 'sessao de B morreu junto')
checar((await req('GET', '/amigos', undefined, A.cookie)).j.amigos.length === 0, 'amizade com B sumiu (cascade)')
checar(!(await req('GET', '/conversas', undefined, A.cookie)).j.conversas.some(c => c.com === idBvistoPorA), 'as mensagens de B sumiram com a conta (cascade)')

console.log(`\n${ok} ok, ${falhas} falha(s)`)
process.exit(falhas ? 1 : 0)
