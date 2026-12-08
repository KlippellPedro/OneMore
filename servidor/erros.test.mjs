import test from 'node:test'
import assert from 'node:assert/strict'
import {
  limparRelato, limparTexto, limparRota, linhaDoRelato, MAX_MENSAGEM, MAX_PILHA,
} from './erros.js'

test('limparRelato: um relato normal passa com os campos certos', () => {
  const r = limparRelato({
    mensagem: 'Cannot read properties of undefined (reading "id")',
    pilha: 'TypeError: x\n    at f (https://app.exemplo.com/assets/index-abc.js:1:2)',
    origem: 'tela', rota: '#/treinos', versao: '2026-12-08T10:00:00.000Z',
  })
  assert.deepEqual(Object.keys(r).sort(), ['mensagem', 'origem', 'pilha', 'rota', 'versao'])
  assert.equal(r.origem, 'tela')
  assert.equal(r.rota, '#/treinos')
})

test('limparRelato: sem mensagem (ou corpo que nao e objeto) nao e relato', () => {
  for (const ruim of [null, undefined, 'texto', 42, [], {}, { mensagem: '' }, { mensagem: '   ' }, { mensagem: 7 }]) {
    assert.equal(limparRelato(ruim), null, JSON.stringify(ruim))
  }
})

test('limparRelato: campo gigante e cortado no teto, nao recusado', () => {
  const r = limparRelato({ mensagem: 'a'.repeat(5000), pilha: 'b'.repeat(50_000), versao: 'v'.repeat(500) })
  assert.equal(r.mensagem.length, MAX_MENSAGEM)
  assert.equal(r.pilha.length, MAX_PILHA)
  assert.ok(r.versao.length <= 40)
})

test('limparRelato: origem fora da lista vira "outro" e campo que nao e texto vira vazio', () => {
  const r = limparRelato({ mensagem: 'x', origem: '<script>', rota: { a: 1 }, pilha: ['a'], versao: 3 })
  assert.equal(r.origem, 'outro')
  assert.equal(r.rota, '')
  assert.equal(r.pilha, '')
  assert.equal(r.versao, '')
})

test('limparTexto: e-mail e segredo de URL somem; caractere de controle tambem', () => {
  const t = limparTexto('falhou pra ana.silva+x@gmail.com em /x?token=abc123&codigo=ZZ9 \u0000fim\u0007', 500)
  assert.ok(!t.includes('ana.silva'), t)
  assert.ok(t.includes('[e-mail]'), t)
  assert.ok(!t.includes('abc123') && !t.includes('ZZ9'), t)
  assert.ok(![...t].some(c => c.charCodeAt(0) < 9), 'sem caractere de controle')
})

test('limparTexto: mantem quebra de linha e acento (a pilha precisa deles)', () => {
  assert.equal(limparTexto('linha 1\n  linha 2 ção', 100), 'linha 1\n  linha 2 ção')
})

test('limparRota: tira a query e corta no teto', () => {
  assert.equal(limparRota('#/dieta?aluno=123&token=abc'), '#/dieta')
  assert.equal(limparRota('#/' + 'x'.repeat(1000)).length, 120)
  assert.equal(limparRota(undefined), '')
})

test('linhaDoRelato: e uma linha so, com a marca [erro-app] e JSON que volta inteiro', () => {
  const relato = limparRelato({ mensagem: 'boom', pilha: 'a\nb\nc', origem: 'janela' })
  const linha = linhaDoRelato(relato)
  assert.ok(linha.startsWith('[erro-app] '))
  assert.ok(!linha.includes('\n'), 'quebra de linha na pilha tem que sair escapada')
  assert.deepEqual(JSON.parse(linha.slice('[erro-app] '.length)), relato)
})
