import test from 'node:test'
import assert from 'node:assert/strict'
import {
  criarRelator, descrever, ehRuido, impressao, rotaSegura, MAX_RELATOS_POR_ABERTURA,
} from './erros.ts'

/** Relator de mentira: guarda o que seria enviado. */
function montar(extra = {}) {
  const enviados = []
  const relatar = criarRelator({
    enviar: r => enviados.push(r),
    rota: () => '#/treinos?x=1',
    versao: 'v-teste',
    ...extra,
  })
  return { relatar, enviados }
}

const erroComPilha = (msg, linha = 'at f (https://app/assets/index-1.js:10:5)') => {
  const e = new Error(msg)
  e.stack = `Error: ${msg}\n    ${linha}`
  return e
}

test('manda o relato com mensagem, pilha, origem, tela e versao', () => {
  const { relatar, enviados } = montar()
  assert.equal(relatar('tela', erroComPilha('x is undefined')), true)
  assert.equal(enviados.length, 1)
  const r = enviados[0]
  assert.equal(r.mensagem, 'x is undefined')
  assert.match(r.pilha, /index-1\.js:10:5/)
  assert.equal(r.origem, 'tela')
  assert.equal(r.rota, '#/treinos', 'sem a query')
  assert.equal(r.versao, 'v-teste')
})

test('o mesmo erro so vale uma vez por abertura; erro diferente passa', () => {
  const { relatar, enviados } = montar()
  assert.equal(relatar('janela', erroComPilha('igual')), true)
  assert.equal(relatar('janela', erroComPilha('igual')), false)
  assert.equal(relatar('promessa', erroComPilha('igual')), false, 'a origem nao muda que e o mesmo erro')
  assert.equal(relatar('janela', erroComPilha('igual', 'at g (https://app/assets/index-1.js:99:1)')), true,
    'mesma mensagem em outro ponto do codigo e outro erro')
  assert.equal(enviados.length, 2)
})

test('teto de relatos por abertura: um erro em laco nao vira enchente', () => {
  const { relatar, enviados } = montar()
  for (let i = 0; i < MAX_RELATOS_POR_ABERTURA + 10; i++) relatar('janela', erroComPilha(`erro ${i}`))
  assert.equal(enviados.length, MAX_RELATOS_POR_ABERTURA)
})

test('ruido nao e relatado: rede, versao velha, ResizeObserver, extensao', () => {
  const { relatar, enviados } = montar()
  for (const msg of [
    'Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.',
    'Sem conexão com o servidor.', 'ResizeObserver loop completed with undelivered notifications.',
    'Failed to fetch dynamically imported module: https://app/assets/Treinos-abc.js',
    'Script error.', 'The user aborted a request.',
    "Failed to register a ServiceWorker for scope ('https://app/') with script ('https://app/sw.js'): A bad HTTP response code (404) was received when fetching the script.",
  ]) {
    assert.equal(relatar('janela', new Error(msg)), false, msg)
  }
  assert.equal(relatar('janela', erroComPilha('boom', 'at x (chrome-extension://abc/content.js:1:1)')), false)
  assert.equal(enviados.length, 0)
})

test('erro de verdade que so menciona "fetch" no meio NAO e tratado como ruido', () => {
  assert.equal(ehRuido('Cannot read properties of undefined (reading "fetch")', ''), false)
  assert.equal(ehRuido('Unexpected token < in JSON', ''), false)
})

test('descrever: Error, texto e qualquer outra coisa lancada', () => {
  assert.equal(descrever(new Error('a')).mensagem, 'a')
  assert.equal(descrever('so texto').mensagem, 'so texto')
  // objeto solto nao tem o conteudo copiado: poderia carregar dado de quem usa
  assert.equal(descrever({ nome: 'Ana', peso: 62 }).mensagem, 'Rejeição sem Error (object)')
  assert.equal(descrever(null).mensagem, 'Rejeição sem Error (null)')
  assert.equal(descrever(undefined).mensagem, 'Rejeição sem Error (undefined)')
})

test('mensagem vazia nao e relatada', () => {
  const { relatar, enviados } = montar()
  assert.equal(relatar('janela', '   '), false)
  assert.equal(enviados.length, 0)
})

test('mensagem e pilha enormes sao cortadas antes de sair', () => {
  const { relatar, enviados } = montar()
  const e = new Error('m'.repeat(5000))
  e.stack = 'p'.repeat(20_000)
  relatar('tela', e)
  assert.equal(enviados[0].mensagem.length, 300)
  assert.equal(enviados[0].pilha.length, 1500)
})

test('se o envio falhar, relatar nao lanca (erro ao relatar erro nao pode virar outro erro)', () => {
  const { relatar } = montar({ enviar: () => { throw new Error('rede caiu') } })
  assert.doesNotThrow(() => relatar('janela', erroComPilha('qualquer')))
})

test('rotaSegura: tira query e troca o que parece id por :id', () => {
  assert.equal(rotaSegura('#/treinos?aba=1'), '#/treinos')
  assert.equal(rotaSegura('#/equipe/aluno/3f2a9c1e-7b44-4d2a-9a10-0c5e1f6b7a22'), '#/equipe/aluno/:id')
  assert.equal(rotaSegura('#/social/conversa/123456'), '#/social/conversa/:id')
  assert.equal(rotaSegura('#/dieta/semana'), '#/dieta/semana')
  assert.equal(rotaSegura(''), '#/')
})

test('impressao: usa a primeira linha de pilha que aponta pra um arquivo', () => {
  const a = impressao('x', 'Error: x\n    at f (https://a/i.js:1:2)\n    at g (https://a/i.js:5:6)')
  assert.equal(a, 'x|at f (https://a/i.js:1:2)')
  assert.equal(impressao('x', ''), 'x|')
})
