import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blocosDe, normalizarSupersets, juntarComProximo, tirarDoBloco, infoDosBlocos, nomeDoBloco, proximoNoBloco,
} from './superset.ts'
import { duracaoEstimada } from './treino.ts'

/** Gerador de id previsivel: ss_1, ss_2... */
const gerador = () => { let n = 0; return () => `ss_${++n}` }
const it = (id, ss, extra = {}) => ({ exercicioId: id, series: 3, repsAlvo: '8-12', descansoSeg: 90, ...(ss ? { supersetId: ss } : {}), ...extra })
const ids = itens => itens.map(i => i.supersetId ?? '-').join(',')

test('blocosDe: so vizinhos com o mesmo id, no minimo dois', () => {
  assert.deepEqual(blocosDe([it('a'), it('b'), it('c')]), [])
  assert.deepEqual(blocosDe([it('a', 'x'), it('b', 'x'), it('c')]), [[0, 1]])
  assert.deepEqual(blocosDe([it('a', 'x'), it('b', 'x'), it('c', 'x'), it('d', 'y'), it('e', 'y')]), [[0, 1, 2], [3, 4]])
})

test('blocosDe: id sozinho ou em pedacos separados nao e bloco', () => {
  assert.deepEqual(blocosDe([it('a', 'x'), it('b'), it('c')]), [], 'id num exercicio so')
  assert.deepEqual(blocosDe([it('a', 'x'), it('b'), it('c', 'x')]), [], 'mesmo id, mas separados')
  assert.deepEqual(blocosDe([it('a', 'x'), it('b', 'x'), it('c'), it('d', 'x')]), [[0, 1]], 'so o pedaco com 2 ou mais')
})

test('juntarComProximo: dois exercicios soltos viram um bi-set com id novo', () => {
  const r = juntarComProximo([it('a'), it('b'), it('c')], 0, gerador())
  assert.equal(ids(r), 'ss_1,ss_1,-')
})

test('juntarComProximo: entra no bloco que o vizinho ja tem, nos dois sentidos', () => {
  assert.equal(ids(juntarComProximo([it('a', 'x'), it('b', 'x'), it('c')], 1, gerador())), 'x,x,x', 'tri-set pelo fim do bloco')
  assert.equal(ids(juntarComProximo([it('a'), it('b', 'x'), it('c', 'x')], 0, gerador())), 'x,x,x', 'tri-set pelo comeco')
})

test('juntarComProximo: dois blocos vizinhos viram um so', () => {
  const r = juntarComProximo([it('a', 'x'), it('b', 'x'), it('c', 'y'), it('d', 'y')], 1, gerador())
  assert.equal(new Set(r.map(i => i.supersetId)).size, 1)
  assert.deepEqual(blocosDe(r), [[0, 1, 2, 3]])
})

test('juntarComProximo: o ultimo nao tem proximo, e id sobrando de bloco desfeito nao atrapalha', () => {
  const lista = [it('a'), it('b')]
  assert.equal(juntarComProximo(lista, 1), lista)
  const r = juntarComProximo([it('a', 'velho'), it('b'), it('c')], 0, gerador())
  assert.deepEqual(blocosDe(r), [[0, 1]])
})

test('tirarDoBloco: de um bi-set desfaz o bloco inteiro', () => {
  assert.equal(ids(tirarDoBloco([it('a', 'x'), it('b', 'x'), it('c')], 0)), '-,-,-')
})

test('tirarDoBloco: da ponta de um tri-set sobra um bi-set; do meio, os dois lados se soltam', () => {
  assert.equal(ids(tirarDoBloco([it('a', 'x'), it('b', 'x'), it('c', 'x')], 2)), 'x,x,-')
  assert.equal(ids(tirarDoBloco([it('a', 'x'), it('b', 'x'), it('c', 'x')], 1)), '-,-,-')
})

test('tirarDoBloco: exercicio que nao esta em bloco nao muda nada', () => {
  const lista = [it('a'), it('b', 'x'), it('c', 'x')]
  assert.equal(tirarDoBloco(lista, 0), lista)
})

test('normalizarSupersets: limpa id sobrando e separa dois pedacos com o mesmo id', () => {
  assert.equal(ids(normalizarSupersets([it('a', 'x'), it('b'), it('c')])), '-,-,-')
  const r = normalizarSupersets([it('a', 'x'), it('b', 'x'), it('c'), it('d', 'x'), it('e', 'x')], gerador())
  assert.equal(ids(r), 'x,x,-,ss_1,ss_1', 'o segundo pedaco ganha id proprio')
})

test('normalizarSupersets: nao mexe (mesma lista) quando ja esta certo, e nao altera a original', () => {
  const certa = [it('a', 'x'), it('b', 'x'), it('c')]
  assert.equal(normalizarSupersets(certa), certa)
  const suja = [it('a', 'x'), it('b')]
  normalizarSupersets(suja)
  assert.equal(suja[0].supersetId, 'x', 'a lista de entrada nao e alterada')
})

test('mexer na ordem: tirar um do bloco de lugar desfaz; trocar de posicao dentro do bloco mantem', () => {
  // [A(x) B(x) C] -> C sobe pra entre os dois: o bloco se rompe
  assert.equal(ids(normalizarSupersets([it('a', 'x'), it('c'), it('b', 'x')])), '-,-,-')
  // A e B trocam de lugar: continua bloco
  assert.equal(ids(normalizarSupersets([it('b', 'x'), it('a', 'x'), it('c')])), 'x,x,-')
})

test('infoDosBlocos: letra por ordem de aparicao, posicao, total e o maior descanso', () => {
  const m = infoDosBlocos([
    it('a', 'x', { descansoSeg: 60 }), it('b', 'x', { descansoSeg: 120 }),
    it('c'),
    it('d', 'y'), it('e', 'y'), it('f', 'y'),
  ])
  assert.equal(m.has('c'), false)
  assert.deepEqual(
    { l: m.get('a').letra, p: m.get('a').posicao, t: m.get('a').total, n: m.get('a').nome, d: m.get('a').descansoSeg },
    { l: 'A', p: 1, t: 2, n: 'Bi-set', d: 120 })
  assert.deepEqual(m.get('b').membros, ['a', 'b'])
  assert.equal(m.get('b').posicao, 2)
  assert.equal(m.get('f').letra, 'B')
  assert.equal(m.get('f').nome, 'Tri-set')
  assert.equal(m.get('f').posicao, 3)
})

test('nomeDoBloco', () => {
  assert.equal(nomeDoBloco(2), 'Bi-set')
  assert.equal(nomeDoBloco(3), 'Tri-set')
  assert.equal(nomeDoBloco(4), 'Super-série de 4')
})

const p = (exercicioId, feitas, pendentes) => ({ exercicioId, feitas, pendentes })

test('proximoNoBloco: marcou a do primeiro, vai pro segundo (sem descansar)', () => {
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 0, 3)], 'a'), 'b')
})

test('proximoNoBloco: marcou a do ultimo e a rodada fechou, descansa', () => {
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 1, 2)], 'b'), null)
})

test('proximoNoBloco: tri-set segue a ordem e depois da volta', () => {
  const m = [p('a', 1, 2), p('b', 0, 3), p('c', 0, 3)]
  assert.equal(proximoNoBloco(m, 'a'), 'b')
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 1, 2), p('c', 0, 3)], 'b'), 'c')
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 1, 2), p('c', 1, 2)], 'c'), null)
})

test('proximoNoBloco: exercicio sem serie pendente (menos series no bloco) e pulado', () => {
  assert.equal(proximoNoBloco([p('a', 3, 0), p('b', 2, 1)], 'a'), 'b', 'b ainda tem uma, e esta atras')
  assert.equal(proximoNoBloco([p('a', 3, 0), p('b', 3, 0)], 'a'), null, 'ninguem mais tem serie: descansa/fecha')
})

test('proximoNoBloco: voltou pra uma serie mais antiga do outro (esta adiantado) nao manda ir pra ele', () => {
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 2, 1)], 'a'), null)
})

test('proximoNoBloco: exercicio fora da lista nao decide nada', () => {
  assert.equal(proximoNoBloco([p('a', 1, 2), p('b', 0, 3)], 'z'), null)
})

test('duracaoEstimada: bi-set descansa so entre rodadas, entao dura menos que os dois soltos', () => {
  const soltos = duracaoEstimada([it('a', undefined, { series: 4, descansoSeg: 90 }), it('b', undefined, { series: 4, descansoSeg: 90 })])
  const bloco = duracaoEstimada([it('a', 'x', { series: 4, descansoSeg: 90 }), it('b', 'x', { series: 4, descansoSeg: 90 })])
  assert.ok(bloco < soltos, `${bloco} deveria ser menor que ${soltos}`)
  // 2 x 4 series fazendo (45s) + 3 descansos de 90s + 2 trocas de 90s = 810s -> 13,5min -> 15
  assert.equal(bloco, 15)
})
