import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EMOJIS, rotuloDoDia, tempoCurto, chaveDoDia, diasAtras, itensDaConversa, mesclar, ultimaSeq,
  frasePorEvento, previaDaConversa, quemMandouAgora, chaveDeReacao, primeiroNome, horaDaMensagem,
} from './conversa.ts'
import { EMOJIS as EMOJIS_SERVIDOR } from '../../../servidor/mensagens.js'

const EU = 'eu'
const ELA = 'ela'
// 4 dez 2026, 15:00 (hora local - todas as contas abaixo usam a mesma referencia)
const AGORA = new Date(2026, 11, 4, 15, 0, 0).getTime()
const em = (dias, h = 12, min = 0) => new Date(2026, 11, 4 - dias, h, min, 0).toISOString()
let n = 0
const msg = (extra = {}) => ({
  id: `id-${++n}`, seq: n, de: ELA, para: EU, tipo: 'texto', texto: 'oi', ref: null,
  criadoEm: em(0, 10), lidaEm: null, ...extra,
})

test('a lista de emojis do app e a do servidor sao a mesma - se divergir, o servidor recusa o botao', () => {
  assert.deepEqual([...EMOJIS], EMOJIS_SERVIDOR)
})

/* ---------- dias ---------- */

test('diasAtras: conta dia de calendario, nao 24 h - 23:59 de ontem ainda e ontem', () => {
  assert.equal(diasAtras(new Date(2026, 11, 3, 23, 59).getTime(), AGORA), 1)
  assert.equal(diasAtras(new Date(2026, 11, 4, 0, 1).getTime(), AGORA), 0)
  assert.equal(diasAtras(new Date(2026, 10, 30, 8).getTime(), AGORA), 4)
})

test('rotuloDoDia: Hoje, Ontem, dia da semana e data', () => {
  assert.equal(rotuloDoDia(Date.parse(em(0, 9)), AGORA), 'Hoje')
  assert.equal(rotuloDoDia(Date.parse(em(1, 23)), AGORA), 'Ontem')
  assert.match(rotuloDoDia(Date.parse(em(3)), AGORA), /^(domingo|segunda|terça|quarta|quinta|sexta|sábado)/i)
  assert.match(rotuloDoDia(Date.parse(em(20)), AGORA), /^\d{1,2} de \p{L}+\.?$/u)
  assert.match(rotuloDoDia(new Date(2025, 5, 2).getTime(), AGORA), /2025/)
})

test('tempoCurto: agora, minutos, hora do dia, ontem, dia da semana, data', () => {
  assert.equal(tempoCurto(AGORA - 20_000, AGORA), 'agora')
  assert.equal(tempoCurto(AGORA - 12 * 60_000, AGORA), '12 min')
  assert.equal(tempoCurto(new Date(2026, 11, 4, 9, 5).getTime(), AGORA), horaDaMensagem(new Date(2026, 11, 4, 9, 5).getTime()))
  assert.equal(tempoCurto(Date.parse(em(1, 20)), AGORA), 'ontem')
  assert.match(tempoCurto(Date.parse(em(4)), AGORA), /^(dom|seg|ter|qua|qui|sex|s[áa]b)/i)
  assert.match(tempoCurto(Date.parse(em(30)), AGORA), /^\d{1,2} de \p{L}+\.?$/u)
})

/* ---------- itensDaConversa ---------- */

test('itensDaConversa: um separador por dia, na ordem', () => {
  const itens = itensDaConversa([
    msg({ criadoEm: em(1, 20) }), msg({ criadoEm: em(0, 9) }), msg({ criadoEm: em(0, 10) }),
  ], AGORA)
  assert.deepEqual(itens.filter(i => i.tipo === 'dia').map(i => i.rotulo), ['Ontem', 'Hoje'])
  assert.equal(itens.length, 5)
  assert.equal(itens[0].tipo, 'dia')
  assert.equal(itens[2].tipo, 'dia')
})

test('itensDaConversa: mensagens seguidas da mesma pessoa viram um bloco; so a ultima fecha', () => {
  const itens = itensDaConversa([
    msg({ criadoEm: em(0, 10, 0) }), msg({ criadoEm: em(0, 10, 2) }), msg({ criadoEm: em(0, 10, 3) }),
  ], AGORA).filter(i => i.tipo === 'msg')
  assert.deepEqual(itens.map(i => [i.inicioBloco, i.fimBloco]), [[true, false], [false, false], [false, true]])
})

test('itensDaConversa: outra pessoa, ou mais de 5 min de pausa, abre bloco novo', () => {
  const itens = itensDaConversa([
    msg({ criadoEm: em(0, 10, 0) }),
    msg({ de: EU, para: ELA, criadoEm: em(0, 10, 1) }),
    msg({ de: EU, para: ELA, criadoEm: em(0, 10, 30) }),
  ], AGORA).filter(i => i.tipo === 'msg')
  assert.deepEqual(itens.map(i => [i.inicioBloco, i.fimBloco]), [[true, true], [true, true], [true, true]])
})

test('itensDaConversa: virou o dia, abre bloco novo mesmo com poucos minutos de diferenca', () => {
  const itens = itensDaConversa([
    msg({ criadoEm: new Date(2026, 11, 3, 23, 59).toISOString() }),
    msg({ criadoEm: new Date(2026, 11, 4, 0, 1).toISOString() }),
  ], AGORA).filter(i => i.tipo === 'msg')
  assert.deepEqual(itens.map(i => i.inicioBloco), [true, true])
})

test('itensDaConversa: lista vazia nao quebra', () => {
  assert.deepEqual(itensDaConversa([], AGORA), [])
})

/* ---------- mesclar ---------- */

test('mesclar: sem repetir pelo id, na ordem do servidor, e a versao nova vence', () => {
  const a = msg({ seq: 1, id: 'a' })
  const b = msg({ seq: 2, id: 'b' })
  const c = msg({ seq: 3, id: 'c' })
  const bLida = { ...b, lidaEm: '2026-12-04T10:00:00Z' }
  const r = mesclar([a, b], [c, bLida, a])
  assert.deepEqual(r.map(m => m.id), ['a', 'b', 'c'])
  assert.equal(r[1].lidaEm, '2026-12-04T10:00:00Z')
})

test('mesclar: nada novo devolve a mesma lista (sem renderizar a toa)', () => {
  const lista = [msg()]
  assert.equal(mesclar(lista, []), lista)
})

test('ultimaSeq: a maior; lista vazia e 0', () => {
  assert.equal(ultimaSeq([msg({ seq: 4 }), msg({ seq: 9 }), msg({ seq: 7 })]), 9)
  assert.equal(ultimaSeq([]), 0)
})

/* ---------- frases ---------- */

test('primeiroNome: o primeiro; vazio vira "Seu amigo"', () => {
  assert.equal(primeiroNome('  Ana Clara Souza '), 'Ana')
  assert.equal(primeiroNome('   '), 'Seu amigo')
})

test('frasePorEvento: cutucar, nos dois sentidos', () => {
  assert.equal(frasePorEvento(msg({ tipo: 'cutucar', texto: '' }), EU, 'Ana Clara'), 'Ana te chamou pra treinar')
  assert.equal(frasePorEvento(msg({ tipo: 'cutucar', texto: '', de: EU }), EU, 'Ana Clara'), 'Você chamou Ana pra treinar')
})

test('frasePorEvento: reacao a um treino, a treino ao vivo e sem referencia', () => {
  const r = (ref, de = ELA) => msg({ tipo: 'reacao', texto: '💪', ref, de })
  assert.equal(frasePorEvento(r({ dia: '2026-12-03', nome: 'Pernas' }), EU, 'Leo'), 'Leo reagiu 💪 ao seu treino Pernas')
  assert.equal(frasePorEvento(r({ dia: '2026-12-03', nome: 'Pernas' }, EU), EU, 'Leo'), 'Você reagiu 💪 ao treino Pernas')
  assert.equal(frasePorEvento(r({ dia: '2026-12-04', nome: 'Pernas', aoVivo: true }), EU, 'Leo'), 'Leo reagiu 💪 ao seu treino de agora')
  assert.equal(frasePorEvento(r(null), EU, 'Leo'), 'Leo reagiu 💪 ao seu treino')
})

test('previaDaConversa: texto meu leva "Você:", dele nao; evento usa a frase; treino compartilhado', () => {
  assert.equal(previaDaConversa(msg({ de: EU, texto: 'bora\n\namanha' }), EU, 'Leo'), 'Você: bora amanha')
  assert.equal(previaDaConversa(msg({ texto: 'bora' }), EU, 'Leo'), 'bora')
  assert.equal(previaDaConversa(msg({ tipo: 'cutucar', texto: '' }), EU, 'Leo'), 'Leo te chamou pra treinar')
  assert.equal(previaDaConversa(msg({ tipo: 'treino', texto: '', ref: { nome: 'Costas', dia: '2026-12-03', series: 1, volume: 1, minutos: 1 } }), EU, 'Leo'),
    'Compartilhou o treino Costas')
})

/* ---------- contadores ---------- */

test('quemMandouAgora: so quem passou a ter mais nao lidas', () => {
  assert.deepEqual(quemMandouAgora({ a: 1, b: 2 }, { a: 1, b: 3, c: 1 }).sort(), ['b', 'c'])
  assert.deepEqual(quemMandouAgora({ a: 2 }, { a: 1 }), [])
  assert.deepEqual(quemMandouAgora({}, {}), [])
})

test('chaveDeReacao: muda com o emoji, o treino e a pessoa', () => {
  const ref = { dia: '2026-12-03', nome: 'Pernas' }
  const base = chaveDeReacao('x', '💪', ref)
  assert.notEqual(base, chaveDeReacao('y', '💪', ref))
  assert.notEqual(base, chaveDeReacao('x', '🔥', ref))
  assert.notEqual(base, chaveDeReacao('x', '💪', { ...ref, dia: '2026-12-04' }))
  assert.equal(base, chaveDeReacao('x', '💪', { ...ref }))
})

test('chaveDoDia: AAAA-MM-DD no horario de quem olha', () => {
  assert.equal(chaveDoDia(new Date(2026, 0, 5, 23, 30).getTime()), '2026-01-05')
})
