// Teste de telas: abre o site COMPILADO num Chrome de verdade e usa o app como uma
// pessoa usaria. Pega o que os testes unitarios nao pegam - tela que quebra ao
// abrir, erro no console, componente que estoura com dado real, rota que some.
//
//   npm run build:site && npm run test:telas
//
// O que faz:
//  1. primeiro acesso (aparelho limpo, sem API): tela de entrada (abre e fecha a
//     politica de privacidade, que e um pedaco a parte) -> "so neste
//     aparelho" -> responde o questionario inteiro -> cai na Home com treino e dieta;
//  2. abre CADA rota do app (as com id, tanto com dado real quanto com id que nao
//     existe) e exige: nada de erro no console, nada de excecao, nada de "Algo deu
//     errado nesta tela", nada vazando pra fora da largura do celular;
//  3. no editor de treino em tela larga: ajustar um exercicio grava sozinho, e
//     trocar de exercicio com ajuste pendente nao perde nada (autosave);
//  4. a calculadora de anilhas volta ao valor certo a cada vez que abre;
//  5. faz um bi-set e roda o treino: serie do primeiro = sem descanso, serie do
//     segundo = descanso.
//
// Sem dependencia nova: fala com o Chrome pelo protocolo de depuracao (CDP) usando
// o WebSocket do proprio Node. Chrome: variavel CHROME_PATH, ou o que estiver
// instalado (Chrome, Chromium ou Edge). A API responde 503: o app e offline-first
// e tem que abrir e funcionar assim.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { injetarUrlPublica } from '../servidor/pagina.js'

const RAIZ = resolve(fileURLToPath(new URL('..', import.meta.url)))
const SITE = resolve(RAIZ, process.argv[2] ?? 'site')
const esperar = ms => new Promise(r => setTimeout(r, ms))

// ---------------------------------------------------------------- Chrome

function acharChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const fixos = {
    win32: [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: [],
  }[process.platform] ?? []
  for (const c of fixos) if (existsSync(c)) return c
  for (const nome of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [nome], { encoding: 'utf8' })
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0]
  }
  return null
}

// ---------------------------------------------------------------- servidor do build

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.map': 'application/json', '.txt': 'text/plain',
}

function servirBuild() {
  return new Promise(ok => {
    const servidor = createServer(async (req, res) => {
      const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname)
      if (caminho.startsWith('/api/')) {
        res.writeHead(503, { 'Content-Type': 'application/json' })
        return res.end('{"erro":"sem servidor neste teste"}')
      }
      const arq = normalize(join(SITE, caminho === '/' ? 'index.html' : caminho))
      if (!arq.startsWith(SITE)) { res.writeHead(403); return res.end() }
      try {
        let dados = await readFile(arq)
        if (arq.endsWith('index.html')) {
          dados = Buffer.from(injetarUrlPublica(dados.toString('utf8'), `http://127.0.0.1:${servidor.address().port}`))
        }
        res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] ?? 'application/octet-stream' })
        res.end(dados)
      } catch {
        res.writeHead(404); res.end('nao achei')
      }
    })
    servidor.listen(0, '127.0.0.1', () => ok(servidor))
  })
}

// ---------------------------------------------------------------- CDP

async function abrirChrome(caminhoChrome, perfil) {
  const args = [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--window-size=375,812', 'about:blank',
  ]
  // o Chrome dos runners do GitHub nao sobe com a sandbox ligada
  if (process.env.CI) args.unshift('--no-sandbox')
  const chrome = spawn(caminhoChrome, args, { stdio: 'ignore' })
  let porta
  for (let i = 0; i < 80 && !porta; i++) {
    await esperar(250)
    try { porta = Number(readFileSync(join(perfil, 'DevToolsActivePort'), 'utf8').split('\n')[0]) } catch { /* ainda subindo */ }
  }
  if (!porta) { chrome.kill(); throw new Error('o Chrome nao abriu a porta de depuracao em 20 s') }

  let alvos = []
  for (let i = 0; i < 40; i++) {
    try { alvos = await (await fetch(`http://127.0.0.1:${porta}/json`)).json() } catch { /* ainda subindo */ }
    if (alvos.some(a => a.type === 'page')) break
    await esperar(250)
  }
  const pagina = alvos.find(a => a.type === 'page')
  if (!pagina) { chrome.kill(); throw new Error('o Chrome abriu sem nenhuma aba') }

  const ws = new WebSocket(pagina.webSocketDebuggerUrl)
  await new Promise((ok, no) => { ws.addEventListener('open', ok); ws.addEventListener('error', no) })
  let seq = 0
  const pendentes = new Map()
  const ouvintes = new Map()
  ws.addEventListener('message', m => {
    const o = JSON.parse(m.data)
    if (o.id && pendentes.has(o.id)) { pendentes.get(o.id)(o); pendentes.delete(o.id) }
    else if (o.method) for (const f of ouvintes.get(o.method) ?? []) f(o.params)
  })
  return {
    cmd: (method, params = {}) => new Promise(res => { const id = ++seq; pendentes.set(id, res); ws.send(JSON.stringify({ id, method, params })) }),
    on: (evento, f) => ouvintes.set(evento, [...(ouvintes.get(evento) ?? []), f]),
    fechar: () => { try { ws.close() } catch { /* ja fechou */ } chrome.kill() },
  }
}

// ---------------------------------------------------------------- roteiro

const caminhoChrome = acharChrome()
if (!caminhoChrome) {
  console.error('Nao achei o Chrome. Instale o Chrome/Chromium ou aponte CHROME_PATH pro executavel.')
  process.exit(1)
}
if (!existsSync(join(SITE, 'index.html'))) {
  console.error(`Nao achei ${SITE}/index.html. Rode "npm run build:site" antes.`)
  process.exit(1)
}

const servidor = await servirBuild()
const origem = `http://127.0.0.1:${servidor.address().port}`
// caminho curto de proposito: o Chrome no Windows quebra com perfil em pasta funda (ver docs/desenvolvimento.md)
const perfil = join(tmpdir(), `om-t${process.pid}`)
mkdirSync(perfil, { recursive: true })
const { cmd, on, fechar } = await abrirChrome(caminhoChrome, perfil)

const problemas = []
let rotaAtual = 'primeiro acesso'
const achou = (tipo, texto) => problemas.push({ rota: rotaAtual, tipo, texto: String(texto).replace(/\s+/g, ' ').slice(0, 300) })

// a API fica fora do ar de proposito: o "Failed to load resource" dela nao e erro do app
const ehDaApi = (texto, url) => /\/api\//.test(`${url ?? ''} ${texto}`)

on('Runtime.exceptionThrown', p => achou('excecao', p.exceptionDetails.exception?.description ?? p.exceptionDetails.text))
on('Runtime.consoleAPICalled', p => {
  if (p.type !== 'error') return
  const texto = p.args.map(a => a.value ?? a.description ?? a.type).join(' ')
  if (!ehDaApi(texto)) achou('console.error', texto)
})
on('Log.entryAdded', ({ entry }) => {
  if (entry.level === 'error' && !ehDaApi(entry.text, entry.url)) achou('log', `${entry.text} ${entry.url ?? ''}`)
})
on('Page.javascriptDialogOpening', () => { cmd('Page.handleJavaScriptDialog', { accept: true }) })

for (const d of ['Page', 'Runtime', 'Log', 'Network']) await cmd(`${d}.enable`)
// o service worker nao entra na conta aqui: cada rota tem que funcionar sem ele
await cmd('Network.setBypassServiceWorker', { bypass: true })
// 375 x 812 = celular pequeno. Sem `mobile: true` de proposito: no modo celular o Chrome
// ALARGA a janela pra caber o que vazou, e a conferencia de largura nunca acharia nada
const LARGURA = 375
await cmd('Emulation.setDeviceMetricsOverride', { width: LARGURA, height: 812, deviceScaleFactor: 2, mobile: false })

async function ev(expressao) {
  const r = await cmd('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true })
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text)
  return r.result?.result?.value
}

async function esperarAte(expressao, rotulo, ms = 12000) {
  const fim = Date.now() + ms
  while (Date.now() < fim) {
    if (await ev(`Boolean(${expressao})`).catch(() => false)) return
    await esperar(100)
  }
  throw new Error(`esperei ${ms / 1000} s por: ${rotulo}`)
}

const clicar = (seletor, texto) => ev(`(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(seletor)})].find(e => e.textContent.trim().includes(${JSON.stringify(texto)}))
  if (!el) return false
  el.click(); return true
})()`)

async function tocar(seletor, texto, rotulo = `${seletor} "${texto}"`) {
  await esperarAte(`[...document.querySelectorAll(${JSON.stringify(seletor)})].some(e => e.textContent.trim().includes(${JSON.stringify(texto)}) && !e.disabled)`, rotulo)
  await clicar(seletor, texto)
}

async function digitar(placeholder, valor) {
  await esperarAte(`document.querySelector('input[placeholder="${placeholder}"]')`, `campo ${placeholder}`)
  await ev(`(() => { const el = document.querySelector('input[placeholder="${placeholder}"]'); el.focus(); el.select() })()`)
  await cmd('Input.insertText', { text: valor })
}

// le um registro direto do IndexedDB (loja + chave)
const lerDb = (loja, chave) => ev(`new Promise((ok, no) => {
  const r = indexedDB.open('onemore')
  r.onerror = () => no(r.error)
  r.onsuccess = () => {
    const q = r.result.transaction(${JSON.stringify(loja)}).objectStore(${JSON.stringify(loja)}).get(${JSON.stringify(chave)})
    q.onsuccess = () => { r.result.close(); ok(q.result ?? null) }
  }
})`)

// espera o que esta gravado no banco passar numa conferencia (o autosave tem 600 ms de calma)
async function esperarDb(loja, chave, confere, rotulo, ms = 4000) {
  const fim = Date.now() + ms
  let ultimo
  while (Date.now() < fim) {
    ultimo = await lerDb(loja, chave)
    if (ultimo && confere(ultimo)) return ultimo
    await esperar(100)
  }
  throw new Error(`esperei ${ms / 1000} s por: ${rotulo}`)
}

const opcao = (grupo, n = 0) => ev(`(() => {
  const el = document.querySelectorAll('[role="radiogroup"][aria-label="${grupo}"] [role="radio"]')[${n}]
  if (!el) return false
  el.click(); return true
})()`)

const resultados = []
async function etapa(nome, fn) {
  rotaAtual = nome
  const antes = problemas.length
  try { await fn() } catch (e) { achou('falhou', e.message) }
  const meus = problemas.slice(antes)
  resultados.push({ nome, ok: meus.length === 0 })
  console.log(`${meus.length === 0 ? '  ok  ' : ' FALHA'}  ${nome}`)
  for (const p of meus) console.log(`          [${p.tipo}] ${p.texto}`)
}

// ---- 1. primeiro acesso

await etapa('primeiro acesso: entrada e questionario', async () => {
  await cmd('Page.navigate', { url: origem + '/' })

  // a politica abre dentro da propria entrada (fora do roteador) e vem num pedaco a parte do
  // codigo: o texto dela e grande e so baixa se a pessoa tocar. Tem que abrir e voltar.
  await tocar('button', 'política de privacidade', 'link da politica na entrada')
  await esperarAte(`document.body.innerText.includes('Atualizada em')`, 'texto da politica')
  await tocar('button', 'Voltar ao cadastro', 'voltar da politica')

  await tocar('button', 'Usar só neste aparelho', 'tela de entrada')

  // passo 1: dados
  await esperarAte(`document.querySelector('[role="progressbar"]')`, 'questionario')
  await digitar('Seu nome', 'Teste')
  await opcao('Sexo', 0)
  await digitar('anos', '30')
  await digitar('cm', '175')
  await digitar('kg', '75')
  await tocar('button', 'Continuar')
  // passo 2: objetivo
  await esperarAte(`document.querySelector('[role="radiogroup"][aria-label="Objetivo"]')`, 'passo do objetivo')
  await opcao('Objetivo', 0)
  await tocar('button', 'Continuar')
  // passo 3: onde, quantos dias, ha quanto tempo
  await esperarAte(`document.querySelector('[role="radiogroup"][aria-label="Tempo de treino"]')`, 'passo do treino')
  await tocar('[role="radiogroup"][aria-label="Dias de treino por semana"] button', '4')
  await opcao('Tempo de treino', 0)
  await tocar('button', 'Continuar')
  // passo 4: dia a dia
  await esperarAte(`document.querySelector('[role="radiogroup"][aria-label="Seu dia a dia fora do treino"]')`, 'passo do dia a dia')
  await opcao('Seu dia a dia fora do treino', 0)
  await tocar('button', 'Continuar')
  // resumo
  await tocar('button', 'Começar', 'resumo do plano')
  await esperarAte(`document.querySelector('nav[aria-label="Principal"]') && !document.querySelector('[role="progressbar"]')`, 'Home depois do questionario', 20000)

  const rotinas = await ev(`new Promise((ok, no) => {
    const r = indexedDB.open('onemore')
    r.onerror = () => no(r.error)
    r.onsuccess = () => { const q = r.result.transaction('rotinas').objectStore('rotinas').count(); q.onsuccess = () => { r.result.close(); ok(q.result) } }
  })`)
  if (!(rotinas >= 3)) throw new Error(`o questionario devia montar o programa (>= 3 rotinas), montou ${rotinas}`)
  if (await ev(`localStorage.getItem('onemore:questionario')`) !== 'feito') throw new Error('o questionario nao ficou marcado como feito')
})

// sem o primeiro acesso nao ha dado nenhum: o resto so encheria a tela de falha em cascata
if (!resultados[0].ok) {
  fechar(); servidor.close()
  console.log('\nO primeiro acesso falhou: parei aqui.')
  process.exit(1)
}

// ---- 2. todas as rotas

const idDaRotina = await ev(`new Promise(ok => {
  const r = indexedDB.open('onemore')
  r.onsuccess = () => { const q = r.result.transaction('rotinas').objectStore('rotinas').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.find(x => x.itens.length >= 3)?.id ?? null) } }
})`)

const ROTAS = [
  '/', '/treinos', '/treinos/programas', `/treinos/${idDaRotina}`, '/treinos/nao-existe',
  '/sessao/nao-existe', '/historico/nao-existe',
  '/exercicios', '/exercicios/ex_supino-reto-com-barra', '/exercicios/nao-existe',
  '/dieta', '/dieta/plano', '/dieta/objetivo', '/dieta/imprimir', '/dieta/compras/imprimir',
  '/alimentos', '/diario', '/diario/imprimir',
  '/progresso', '/perfil', '/perfil/editar', '/conta',
  '/configuracoes', '/configuracoes/dados', '/configuracoes/privacidade-social', '/lembretes', '/privacidade',
  '/social', '/social/adicionar', '/social/amigo', '/social/ao-vivo', '/social/conversa', '/amigos', '/notificacoes',
  '/equipe', '/equipe/aluno/nao-existe', '/equipe/aluno/nao-existe/treino', '/equipe/aluno/nao-existe/dieta',
  '/rota-que-nao-existe',
]
// tela de impressao tem folha A4 propria: nao e feita pra caber no celular
const PODE_SER_LARGA = new Set(['/dieta/imprimir', '/dieta/compras/imprimir', '/diario/imprimir'])

for (const rota of ROTAS) {
  await etapa(`rota ${rota}`, async () => {
    await ev(`location.hash = ${JSON.stringify('#' + rota)}`)
    // lazy + transicao de entrada: espera ter conteudo, depois deixa o que e assincrono acontecer
    await esperarAte(`document.getElementById('root')?.innerText.trim().length > 15`, 'a tela ter conteudo', 8000)
    await esperar(500)
    if (await ev(`Boolean(document.querySelector('[role="alert"]')?.textContent.includes('Algo deu errado'))`)) {
      throw new Error('caiu no "Algo deu errado nesta tela"')
    }
    if (!PODE_SER_LARGA.has(rota)) {
      const largura = await ev(`document.documentElement.scrollWidth`)
      if (largura > LARGURA + 1) throw new Error(`a tela passa da largura do celular (${largura}px numa janela de ${LARGURA}px)`)
    }
  })
}

// ---- 2b. series por musculo: so principal x com secundarios

await etapa('series por musculo: o alternador soma os secundarios e volta ao que era', async () => {
  await ev(`localStorage.removeItem('onemore:volume-semanal')`)
  await ev(`location.hash = '#/treinos'`)
  // textContent: o titulo e CAIXA ALTA por CSS e o innerText devolveria assim
  await esperarAte(`document.body.textContent.includes('Séries por músculo')`, 'o cartao de series por musculo')
  // a barra de cada musculo diz o numero no aria-label: "Bíceps: 9 séries" ou "Bíceps: 13,5 séries, sendo ..."
  const series = async grupo => {
    const rotulo = await ev(`[...document.querySelectorAll('[role="img"]')].map(e => e.getAttribute('aria-label') ?? '').find(r => r.startsWith(${JSON.stringify(grupo + ':')})) ?? null`)
    if (!rotulo) throw new Error(`nao achei a barra de ${grupo}`)
    return Number(rotulo.match(/: ([\d,]+) séries/)[1].replace(',', '.'))
  }
  const costasAntes = await series('Costas')
  const bicepsAntes = await series('Bíceps')
  if (await ev(`document.body.innerText.includes('Parte escura')`)) throw new Error('abriu no modo com secundarios sem ninguem pedir')

  await tocar('[role="tab"]', 'Com secundários', 'a aba "Com secundários"')
  await esperarAte(`document.body.innerText.includes('Parte escura')`, 'a legenda do modo com secundarios')
  if ((await ev(`localStorage.getItem('onemore:volume-semanal')`)) !== 'secundarios') throw new Error('a escolha nao ficou guardada no aparelho')
  const bicepsDepois = await series('Bíceps')
  if (!(bicepsDepois > bicepsAntes)) throw new Error(`Bíceps devia subir com as remadas e puxadas do programa: era ${bicepsAntes}, ficou ${bicepsDepois}`)
  // somar secundarios so acrescenta: nenhum musculo pode perder serie
  const costasDepois = await series('Costas')
  if (costasDepois < costasAntes) throw new Error(`Costas nao pode cair ao somar secundarios: ${costasAntes} -> ${costasDepois}`)
  if (!(await ev(`[...document.querySelectorAll('[role="img"]')].some(e => /como principal e .* como secundário/.test(e.getAttribute('aria-label') ?? ''))`))) {
    throw new Error('nenhuma barra explica a parte que vem dos secundarios')
  }

  await tocar('[role="tab"]', 'Só principal', 'a aba "Só principal"')
  await esperarAte(`!document.body.innerText.includes('Parte escura')`, 'a legenda sumir')
  const bicepsVolta = await series('Bíceps')
  if (bicepsVolta !== bicepsAntes) throw new Error(`ao voltar pra "Só principal" o Bíceps devia ser ${bicepsAntes}, mas é ${bicepsVolta}`)
  await ev(`localStorage.removeItem('onemore:volume-semanal')`)
})

// ---- 3. editor de treino no PC: autosave

await etapa('editor no PC: o ajuste grava sozinho e trocar de exercicio nao perde nada', async () => {
  await cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
  try {
    // series bem diferentes entre os dois exercicios (4 e 7): se o painel nao trocasse os valores ao mudar de
    // exercicio, a conferencia do fim nao passaria por acaso. Direto no banco, antes de abrir a tela
    await ev(`new Promise((ok, no) => {
      const r = indexedDB.open('onemore')
      r.onerror = () => no(r.error)
      r.onsuccess = () => {
        const tx = r.result.transaction('rotinas', 'readwrite')
        const st = tx.objectStore('rotinas')
        const q = st.get(${JSON.stringify(idDaRotina)})
        q.onsuccess = () => { const rot = q.result; rot.itens[0].series = 4; rot.itens[1].series = 7; st.put(rot) }
        tx.oncomplete = () => { r.result.close(); ok(true) }
      }
    })`)
    await ev(`location.hash = ${JSON.stringify('#/treinos/' + idDaRotina)}`)
    // em tela larga o painel abre sozinho no 1o exercicio
    await esperarAte(`document.body.textContent.includes('Descanso entre séries')`, 'o painel abrir no 1o exercicio')
    const antes = await lerDb('rotinas', idDaRotina)
    const s0 = antes.itens[0].series
    const s1 = antes.itens[1].series
    const nome1 = (await lerDb('exercicios', antes.itens[1].exercicioId)).nome

    // 1) um ajuste sozinho: grava depois da pausa
    await ev(`document.querySelector('button[aria-label="Aumentar 1"]').click()`)
    await esperarDb('rotinas', idDaRotina, r => r.itens[0].series === s0 + 1, 'o autosave gravar +1 serie')

    // 2) ajusta e clica em OUTRO exercicio na hora: o que estava pendente tem que ser gravado no exercicio certo
    await ev(`document.querySelector('button[aria-label="Aumentar 1"]').click()`)
    await tocar('button', nome1, 'o cartao do 2o exercicio')
    const depois = await esperarDb('rotinas', idDaRotina, r => r.itens[0].series === s0 + 2, 'gravar o ajuste pendente ao trocar de exercicio')
    if (depois.itens[1].series !== s1) throw new Error(`o 2o exercicio mudou de ${s1} pra ${depois.itens[1].series} series sem ninguem mexer`)

    // 3) e o painel passa a mostrar os valores do 2o exercicio, nao os do 1o
    await esperarAte(`document.querySelector('input[type="number"]')?.value === '${s1}'`, 'o painel mostrar as series do 2o exercicio')
  } finally {
    await cmd('Emulation.setDeviceMetricsOverride', { width: LARGURA, height: 812, deviceScaleFactor: 2, mobile: false })
  }
})

// ---- 4. anilhas

await etapa('anilhas: a calculadora comeca do valor certo a cada abertura', async () => {
  await ev(`location.hash = '#/exercicios/ex_supino-reto-com-barra'`)
  const valor = () => ev(`document.querySelector('[role="dialog"] input[type="number"]')?.value`)
  await tocar('button', 'Calcular anilhas na barra', 'o botao das anilhas')
  await esperarAte(`document.querySelector('[role="dialog"] input[type="number"]')`, 'a calculadora abrir')
  const inicial = await valor()
  await ev(`document.querySelector('[role="dialog"] button[aria-label="Aumentar 2.5"]').click()`)
  await ev(`document.querySelector('[role="dialog"] button[aria-label="Aumentar 2.5"]').click()`)
  await esperarAte(`document.querySelector('[role="dialog"] input[type="number"]')?.value !== ${JSON.stringify(inicial)}`, 'o valor mudar')
  await ev(`document.querySelector('[role="dialog"] button[aria-label="Fechar"]').click()`)
  await esperarAte(`!document.querySelector('[role="dialog"]')`, 'a calculadora fechar')
  await tocar('button', 'Calcular anilhas na barra', 'o botao das anilhas, de novo')
  await esperarAte(`document.querySelector('[role="dialog"] input[type="number"]')`, 'a calculadora reabrir')
  if ((await valor()) !== inicial) throw new Error(`reabriu com ${await valor()} em vez de ${inicial}: o valor da vez anterior ficou`)
})

// ---- 5. treino com bi-set

await etapa('treino com bi-set: sem descanso no 1o, descanso no 2o', async () => {
  // liga o 1o e o 2o exercicio da rotina num bi-set (direto no banco: o editor tem teste proprio acima)
  await ev(`new Promise((ok, no) => {
    const r = indexedDB.open('onemore')
    r.onerror = () => no(r.error)
    r.onsuccess = () => {
      const tx = r.result.transaction('rotinas', 'readwrite')
      const st = tx.objectStore('rotinas')
      const q = st.get(${JSON.stringify(idDaRotina)})
      q.onsuccess = () => { const rot = q.result; rot.itens[0].supersetId = 'ss_telas'; rot.itens[1].supersetId = 'ss_telas'; st.put(rot) }
      tx.oncomplete = () => { r.result.close(); ok(true) }
    }
  })`)
  await ev(`location.hash = ${JSON.stringify('#/treinos/' + idDaRotina)}`)
  await esperarAte(`document.body.textContent.includes('Bi-set A')`, 'o editor mostrar o bi-set')
  // abre o exercicio do bloco: a ficha tem que oferecer "Tirar do bloco" (e o resto do formulario)
  await tocar('button', 'Bi-set A - 1/2', 'o cartao do 1o exercicio do bi-set')
  await esperarAte(`document.body.textContent.includes('Tirar do bloco')`, 'a ficha do exercicio com "Tirar do bloco"')
  await esperarAte(`document.body.textContent.includes('Descanso entre séries')`, 'o formulario do exercicio')
  await tocar('button[aria-label="Fechar"]', '', 'o botao Fechar da ficha')
  await esperarAte(`!document.body.textContent.includes('Tirar do bloco')`, 'a ficha fechar')
  await tocar('button', 'Começar esse treino agora')
  await esperarAte(`location.hash.startsWith('#/sessao/')`, 'abrir a sessao')
  await esperarAte(`document.querySelectorAll('button[aria-label="Série 1 feita"]').length >= 2`, 'as series na tela')

  const temDescanso = () => ev(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === '+15s')`)
  await ev(`document.querySelectorAll('button[aria-label="Série 1 feita"]')[0].click()`)
  await esperarAte(`document.body.textContent.includes('Agora: ')`, 'o aviso "Agora: <proximo exercicio>"')
  await esperar(400)
  if (await temDescanso()) throw new Error('abriu o descanso no meio do bi-set')
  await ev(`document.querySelectorAll('button[aria-label="Série 1 feita"]')[1].click()`)
  await esperarAte(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === '+15s')`, 'o descanso depois da rodada fechada')
})

// ---------------------------------------------------------------- fim

fechar()
servidor.close()
await esperar(300)
try { rmSync(perfil, { recursive: true, force: true }) } catch { /* o Chrome ainda soltando os arquivos */ }

const falhas = resultados.filter(r => !r.ok)
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} etapas ok`)
if (falhas.length) {
  console.log(`FALHARAM: ${falhas.map(f => f.nome).join(', ')}`)
  process.exit(1)
}
process.exit(0)
