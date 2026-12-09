import test from 'node:test'
import assert from 'node:assert/strict'
import io from 'node:fs'
import { join } from 'node:path'

const fonte = io.readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
const icones = io.readFileSync(new URL('../components/Icone.tsx', import.meta.url), 'utf8')

// codePointAt em vez de regex de faixa: dizer "acima de 127" e mais direto
// que uma classe negada, e nao esbarra na regra de caractere de controle
const temAcento = s => [...s].some(c => c.codePointAt(0) > 127)

/**
 * Isto ja quebrou o app DUAS vezes durante a acentuacao do texto de tela: os
 * valores dentro de .stores({}) sao nomes de INDICE do IndexedDB, nao texto.
 * "inicio" virou "início" e "concluida" virou "concluída", e o app inteiro
 * abriu em tela branca com SchemaError - o typecheck nao acusa nada disso.
 */
test('nenhum indice do Dexie tem acento', () => {
  const blocos = [...fonte.matchAll(/stores\(\{([\s\S]*?)\}\)/g)].map(m => m[1])
  assert.ok(blocos.length >= 5, 'deveria achar os blocos de schema')
  const ruins = []
  for (const b of blocos) {
    for (const m of b.matchAll(/'([^']*)'/g)) if (temAcento(m[1])) ruins.push(m[1])
  }
  assert.deepEqual(ruins, [], 'indice do IndexedDB precisa ser ASCII puro')
})

/** Mesmo motivo: a chave do icone e consultada por <Icone nome="..."> em ASCII. */
test('nenhuma chave de icone tem acento', () => {
  const chaves = [...icones.matchAll(/'([^']+)':\s*</g)].map(m => m[1])
  assert.ok(chaves.length >= 3)
  assert.deepEqual(chaves.filter(temAcento), [])
})

/** Caminho de modulo com acento nao resolve. */
test('nenhum import tem acento no caminho', () => {
  const arquivos = ['./index.ts', '../lib/sync/sync.ts', '../lib/dieta/nutricao.ts', '../pages/Dieta.tsx']
  for (const a of arquivos) {
    const txt = io.readFileSync(new URL(a, import.meta.url), 'utf8')
    const caminhos = [...txt.matchAll(/from\s+'([^']+)'/g)].map(m => m[1])
    assert.deepEqual(caminhos.filter(temAcento), [], a)
  }
})

/**
 * O nome de tabela dentro do sync e indexado por `db[nome]`: errou uma letra e
 * `exportar()` estoura num `undefined.toArray()`. Pior, `sincronizarEmSilencio`
 * engole o erro - foi assim que `'sessões'` deixou a sincronizacao e o backup
 * mudos por inteiro, sem nada aparecer na tela. Nem typecheck nem lint pegam:
 * o acesso e por string. Este teste pega.
 */
/**
 * Isto ja quebrou o app: toda navegacao pra treino em andamento, ficha de
 * exercicio, historico e PDF do diario usava `/sessão`, `/exercícios`,
 * `/histórico`, `/diário` com acento - a rota declarada e SEM acento
 * (`/sessao/:id` etc.), e react-router compara texto exato. O app inteiro
 * abria a sessao, mas ao navegar pra ela caia sempre no catch-all e voltava
 * pra Home, sem erro nenhum na tela. Mesma familia de bug dos testes acima -
 * so que em string de rota, nao de indice - e nem typecheck nem lint pegam
 * porque o acesso e por comparacao de texto em tempo de execucao.
 */
test('toda navegacao dinamica (to=/nav com template) bate com uma <Route> declarada', () => {
  const app = io.readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
  const raizes = new Set(
    [...app.matchAll(/<Route path="\/([a-z0-9]+)/g)].map(m => m[1]),
  )
  assert.ok(raizes.size >= 5, 'deveria achar as raizes das rotas declaradas')

  const RAIZ = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  function fontes(dir, saida = []) {
    for (const nome of io.readdirSync(dir)) {
      const caminho = join(dir, nome)
      if (io.statSync(caminho).isDirectory()) { fontes(caminho, saida); continue }
      if (/\.tsx?$/.test(nome)) saida.push(caminho)
    }
    return saida
  }

  const problemas = []
  // `to=` sem letra antes (nao pode ser o "to" escondido dentro de "texto=")
  for (const arquivo of fontes(RAIZ)) {
    const txt = io.readFileSync(arquivo, 'utf8')
    for (const m of txt.matchAll(/(?<![a-zA-Z])(?:to=\{|nav\()`(\/[^`]*)`/g)) {
      const raiz = m[1].split('${')[0].split('?')[0].split('/').filter(Boolean)[0]
      if (raiz && !raizes.has(raiz)) problemas.push(`${arquivo.slice(RAIZ.length)}: ${m[1]}`)
    }
  }
  assert.deepEqual(problemas, [])
})

test('toda tabela citada no sync existe no banco', () => {
  const sync = io.readFileSync(new URL('../lib/sync/sync.ts', import.meta.url), 'utf8')
  const tabelas = [...fonte.matchAll(/^ {2}(\w+)!: Table/gm)].map(m => m[1])
  assert.ok(tabelas.length >= 10, 'deveria achar as tabelas do Dexie')

  const listas = [...sync.matchAll(/const (TABELAS\w*) = \[([\s\S]*?)\] as const/g)]
  assert.equal(listas.length, 2, 'deveria achar TABELAS e TABELAS_DERIVADAS')

  for (const [, nome, bloco] of listas) {
    const citadas = [...bloco.matchAll(/'([^']+)'/g)].map(m => m[1])
    assert.ok(citadas.length, `${nome} nao deveria estar vazia`)
    assert.deepEqual(citadas.filter(t => !tabelas.includes(t)), [], nome)
  }
})

/**
 * Mesma familia de bug das rotas: a troca em massa de acento transformou o
 * caminho das ilustracoes em `exercícios/`, e a pasta em public/ e
 * `exercicios/`. Todo desenho dava 404 e ImagemExercicio, que esconde o que
 * falha, sumia com eles sem erro nenhum na tela - o app ficou sem ilustracao
 * nenhuma e ninguem percebeu. Confere a pasta do caminho e cada arquivo.
 */
test('toda ilustracao do mapa existe em public/, no caminho que o app pede', () => {
  const mapa = io.readFileSync(new URL('./imagensExercicios.ts', import.meta.url), 'utf8')
  const pasta = mapa.match(/BASE_URL\}([^/`$]+)\/\$\{slug\}/)?.[1]
  assert.ok(pasta, 'deveria achar a pasta no template do caminho')
  const publico = new URL('../../public/', import.meta.url)
  assert.ok(io.existsSync(new URL(`${pasta}/`, publico)), `public/${pasta}/ nao existe`)

  const slugs = [...new Set([...mapa.matchAll(/^ {2}'ex_[^']+': '([^']+)',/gm)].map(m => m[1]))]
  assert.ok(slugs.length > 50, 'deveria achar os slugs do mapa')
  const faltando = slugs.flatMap(s => [1, 2].map(q => `${s}-${q}.svg`))
    .filter(arq => !io.existsSync(new URL(`${pasta}/${arq}`, publico)))
  assert.deepEqual(faltando, [])

  // Sem arquivo sobrando: ilustracao que nenhum exercicio usa so pesa no cache.
  const esperados = new Set(slugs.flatMap(s => [1, 2].map(q => `${s}-${q}.svg`)))
  // o aviso de licenca (CC BY-SA) e o unico arquivo que nao e desenho e tem que ficar junto deles
  const sobrando = io.readdirSync(new URL(`${pasta}/`, publico)).filter(arq => !esperados.has(arq) && arq !== 'LICENCA.txt')
  assert.deepEqual(sobrando, [], 'arquivos em public/exercicios que o mapa nao usa')
  assert.ok(io.existsSync(new URL(`${pasta}/LICENCA.txt`, publico)), 'falta o aviso de licenca das ilustracoes')
})

/**
 * Um estilo so: o app chegou a misturar o traco realista do Everkinetic com
 * bonecos de palito (traco de 12-18 px, detalhes em azul) e ficava feio - dois
 * estilos na mesma lista. Toda figura e um unico <path> branco preenchido; um
 * desenho a traco (stroke) ou colorido quebra isso.
 */
test('toda ilustracao segue o mesmo estilo (preenchimento branco, sem traco nem cor)', () => {
  const pasta = new URL('../../public/exercicios/', import.meta.url)
  const arquivos = io.readdirSync(pasta).filter(a => a.endsWith('.svg'))
  assert.ok(arquivos.length > 100, 'deveria achar as ilustracoes')
  const fora = arquivos.filter(a => {
    const svg = io.readFileSync(new URL(a, pasta), 'utf8')
    return !/^<svg [^>]*><path fill="#fff" fill-rule="evenodd" d="[^"]+"\/><\/svg>\s*$/.test(svg) || /stroke|#74b9ff/.test(svg)
  })
  assert.deepEqual(fora, [])
})
