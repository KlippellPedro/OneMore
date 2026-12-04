import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decidirPop } from './pilhaVoltar.ts'

const base = { esperando: false, marcaAtual: null, abertas: [] }

test('voltar sem janela aberta e do roteador', () => {
  assert.deepEqual(decidirPop(base), { tipo: 'nada' })
})

test('voltar com a janela aberta fecha a de cima', () => {
  // a entrada da janela saiu do historico: o navegador parou na pagina (sem marca)
  assert.deepEqual(decidirPop({ ...base, abertas: ['s1'] }), { tipo: 'fechar', id: 's1' })
})

test('com duas janelas, fecha so a de cima', () => {
  // parou na entrada da de baixo: a de cima perdeu a dela
  assert.deepEqual(decidirPop({ ...base, marcaAtual: 's1', abertas: ['s1', 's2'] }), { tipo: 'fechar', id: 's2' })
  // e o proximo Voltar fecha a de baixo
  assert.deepEqual(decidirPop({ ...base, marcaAtual: null, abertas: ['s1'] }), { tipo: 'fechar', id: 's1' })
})

test('o back que o proprio app pediu nao fecha nada', () => {
  assert.deepEqual(decidirPop({ ...base, esperando: true }), { tipo: 'ignorar' })
  // com outra janela ainda aberta embaixo: continua sendo so o desfazer da de cima
  assert.deepEqual(decidirPop({ ...base, esperando: true, marcaAtual: 's1', abertas: ['s1'] }), { tipo: 'ignorar' })
})

test('entrada de janela que ja fechou e pulada, mesmo no back do proprio app', () => {
  assert.deepEqual(decidirPop({ ...base, marcaAtual: 's9' }), { tipo: 'pular' })
  assert.deepEqual(decidirPop({ ...base, esperando: true, marcaAtual: 's9', abertas: ['s2'] }), { tipo: 'pular' })
})

test('parar na entrada da propria janela aberta nao fecha nada', () => {
  assert.deepEqual(decidirPop({ ...base, marcaAtual: 's1', abertas: ['s1'] }), { tipo: 'nada' })
})
