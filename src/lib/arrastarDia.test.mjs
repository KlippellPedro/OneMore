import test from 'node:test'
import assert from 'node:assert/strict'
import { aplicarArrasto } from './arrastarDia.ts'

// segunda=1, terca=2, quarta=3, quinta=4, sexta=5, sabado=6, domingo=0
const semana = () => [
  { id: 'push', nome: 'Push', dias: [1, 4] },
  { id: 'pull', nome: 'Pull', dias: [2] },
  { id: 'legs', nome: 'Legs', dias: [] },
  { id: 'solta', nome: 'Solta' },   // sem o campo dias
]
const depoisDe = (r, id) => r.mudancas.find(m => m.id === id)?.depois

test('da lista pra um dia livre: a rotina ganha o dia e mais nada muda', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'legs', deDia: null, paraDia: 3 })
  assert.deepEqual(r.mudancas, [{ id: 'legs', nome: 'Legs', antes: [], depois: [3] }])
  assert.equal(r.desalojada, undefined)
  assert.equal(r.troca, undefined)
})

test('da lista pra um dia ocupado: ganha o dia, e o outro treino fica sem ele', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'legs', deDia: null, paraDia: 2 })
  assert.deepEqual(depoisDe(r, 'legs'), [2])
  assert.deepEqual(depoisDe(r, 'pull'), [])
  assert.deepEqual(r.desalojada, { nome: 'Pull', dia: 2 })
  assert.equal(r.mudancas.length, 2)
})

test('da lista, a rotina que ja tem outros dias fica com todos', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'push', deDia: null, paraDia: 6 })
  assert.deepEqual(depoisDe(r, 'push'), [1, 4, 6])
})

test('rotina sem o campo dias (dado antigo) tambem recebe o dia', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'solta', deDia: null, paraDia: 5 })
  assert.deepEqual(r.mudancas, [{ id: 'solta', nome: 'Solta', antes: [], depois: [5] }])
})

test('soltar no dia que ela ja tem nao muda nada', () => {
  assert.deepEqual(aplicarArrasto(semana(), { rotinaId: 'push', deDia: null, paraDia: 4 }).mudancas, [])
  assert.deepEqual(aplicarArrasto(semana(), { rotinaId: 'push', deDia: 1, paraDia: 4 }).mudancas, [])
})

test('soltar de volta no dia de onde saiu nao muda nada', () => {
  assert.deepEqual(aplicarArrasto(semana(), { rotinaId: 'pull', deDia: 2, paraDia: 2 }).mudancas, [])
})

test('de um dia pra um dia livre: a rotina muda de dia (nao fica nos dois)', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'pull', deDia: 2, paraDia: 3 })
  assert.deepEqual(r.mudancas, [{ id: 'pull', nome: 'Pull', antes: [2], depois: [3] }])
  assert.equal(r.troca, undefined)
})

test('de um dia pra um dia ocupado: os dois treinos trocam de lugar', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'pull', deDia: 2, paraDia: 1 })
  assert.deepEqual(depoisDe(r, 'pull'), [1])
  assert.deepEqual(depoisDe(r, 'push'), [2, 4])
  assert.deepEqual(r.troca, { com: 'Push' })
  assert.equal(r.desalojada, undefined)
})

test('rotina de varios dias: so o dia arrastado muda, os outros ficam', () => {
  const r = aplicarArrasto(semana(), { rotinaId: 'push', deDia: 4, paraDia: 6 })
  assert.deepEqual(r.mudancas, [{ id: 'push', nome: 'Push', antes: [1, 4], depois: [1, 6] }])
})

test('dias saem ordenados, com domingo (0) primeiro como o resto do app ordena', () => {
  const r = aplicarArrasto([{ id: 'a', nome: 'A', dias: [3, 5] }], { rotinaId: 'a', deDia: null, paraDia: 0 })
  assert.deepEqual(depoisDe(r, 'a'), [0, 3, 5])
})

test('rotina que nao existe mais (apagada no meio do arrasto): nao faz nada', () => {
  assert.deepEqual(aplicarArrasto(semana(), { rotinaId: 'fantasma', deDia: null, paraDia: 2 }).mudancas, [])
})

test('nunca deixa o mesmo dia em duas rotinas', () => {
  const casos = [
    { rotinaId: 'legs', deDia: null, paraDia: 1 },
    { rotinaId: 'legs', deDia: null, paraDia: 2 },
    { rotinaId: 'pull', deDia: 2, paraDia: 4 },
    { rotinaId: 'push', deDia: 1, paraDia: 2 },
    { rotinaId: 'push', deDia: null, paraDia: 2 },
  ]
  for (const c of casos) {
    const rotinas = semana()
    const r = aplicarArrasto(rotinas, c)
    const final = rotinas.map(x => ({ ...x, dias: depoisDe(r, x.id) ?? x.dias ?? [] }))
    const vistos = final.flatMap(x => x.dias)
    assert.equal(new Set(vistos).size, vistos.length, JSON.stringify(c))
  }
})
