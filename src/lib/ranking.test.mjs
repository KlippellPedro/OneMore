import test from 'node:test'
import assert from 'node:assert/strict'
import {
  streakDoCartao, rankingDaSemana, medalhaDe, topDoRanking, linhaDeEstado, ordenarAmigos,
  recordesNovos, marcaDeRecordes, atividadeDosAmigos,
} from './ranking.ts'

const HOJE = '2026-11-27' // sexta; a semana comeca em 2026-11-23

const cartao = (extra = {}) => ({
  v: 1, nome: 'Ana', xp: 1000, streak: 0, melhorStreak: 0, ultimoDiaAtivo: null, metaSemana: 4,
  treinos: 10, prs: 5, dias: [], ultimos: [], recordes: [], ...extra,
})
const pessoa = (id, nome, extra = {}, semCartao = false) => ({
  id, nome, cartao: semCartao ? null : cartao({ nome, ...extra }),
})
const treino = (nome, dia, extra = {}) => ({ nome, dia, series: 12, volume: 4000, minutos: 50, ...extra })

const EU = pessoa('eu', 'Pedro', { dias: ['2026-11-26', '2026-11-24'], streak: 2, ultimoDiaAtivo: '2026-11-26' })

/* ---------- sequencia ---------- */

test('streakDoCartao: viva hoje ou ontem, quebrada depois - mesma regra do perfil', () => {
  const c = d => ({ streak: 9, ultimoDiaAtivo: d })
  assert.equal(streakDoCartao(c('2026-11-27'), HOJE), 9)
  assert.equal(streakDoCartao(c('2026-11-26'), HOJE), 9)
  assert.equal(streakDoCartao(c('2026-11-25'), HOJE), 0)
  assert.equal(streakDoCartao(c(null), HOJE), 0)
  assert.equal(streakDoCartao({ streak: 0, ultimoDiaAtivo: '2026-11-27' }, HOJE), 0)
  // relogio adiantado de quem mandou: dia "de amanha" ainda vale
  assert.equal(streakDoCartao(c('2026-11-28'), HOJE), 9)
})

/* ---------- ranking ---------- */

test('ranking: ordena por treinos na semana, e a semana e a de quem le', () => {
  const r = rankingDaSemana(EU, [
    pessoa('a', 'Ana', { dias: ['2026-11-27', '2026-11-26', '2026-11-25'] }),
    pessoa('b', 'Bia', { dias: ['2026-11-27'] }),
    // treinos da semana passada nao contam
    pessoa('c', 'Caio', { dias: ['2026-11-20', '2026-11-19', '2026-11-18', '2026-11-17'] }),
  ], HOJE)
  assert.deepEqual(r.map(l => [l.nome, l.treinos]), [['Ana', 3], ['Pedro', 2], ['Bia', 1], ['Caio', 0]])
  assert.deepEqual(r.map(l => l.pos), [1, 2, 3, 4])
  assert.equal(r.find(l => l.voce).nome, 'Pedro')
})

test('ranking: empate em treinos desempata pela sequencia viva', () => {
  const r = rankingDaSemana(pessoa('eu', 'Pedro', { dias: ['2026-11-26'] }), [
    pessoa('a', 'Ana', { dias: ['2026-11-26'], streak: 12, ultimoDiaAtivo: '2026-11-26' }),
    // sequencia velha ja quebrou: nao vale
    pessoa('b', 'Bia', { dias: ['2026-11-26'], streak: 30, ultimoDiaAtivo: '2026-11-10' }),
  ], HOJE)
  assert.deepEqual(r.map(l => l.nome), ['Ana', 'Pedro', 'Bia'])
})

test('ranking: mesmo treino e mesma sequencia dividem a posicao; voce vem primeiro no empate', () => {
  const r = rankingDaSemana(pessoa('eu', 'Zeca', { dias: ['2026-11-26'] }), [
    pessoa('a', 'Ana', { dias: ['2026-11-26'] }),
    pessoa('b', 'Bia', { dias: [] }),
  ], HOJE)
  assert.deepEqual(r.map(l => [l.nome, l.pos]), [['Zeca', 1], ['Ana', 1], ['Bia', 3]])
})

test('ranking: amigo sem cartao fica de fora; voce aparece mesmo sem cartao e sem treino', () => {
  const r = rankingDaSemana(pessoa('eu', 'Pedro', {}, true), [
    pessoa('a', 'Ana', { dias: ['2026-11-26'] }),
    pessoa('b', 'Bia', {}, true),
  ], HOJE)
  assert.deepEqual(r.map(l => l.nome), ['Ana', 'Pedro'])
  assert.equal(r[1].treinos, 0)
  assert.equal(r[1].meta, 0)
})

test('ranking: so voce (sem amigos) e uma lista de um', () => {
  assert.equal(rankingDaSemana(EU, [], HOJE).length, 1)
})

test('ranking: a meta de cada um vem do cartao; a foto acompanha', () => {
  const r = rankingDaSemana(EU, [{ ...pessoa('a', 'Ana', { metaSemana: 5 }), foto: 'data:image/webp;base64,AAAA' }], HOJE)
  assert.equal(r.find(l => l.id === 'a').meta, 5)
  assert.equal(r.find(l => l.id === 'a').foto, 'data:image/webp;base64,AAAA')
  assert.ok(!('foto' in r.find(l => l.id === 'eu')))
})

test('medalha: ouro, prata e bronze pros 3 primeiros - e so de quem treinou', () => {
  assert.equal(medalhaDe({ pos: 1, treinos: 3 }), 'ouro')
  assert.equal(medalhaDe({ pos: 2, treinos: 3 }), 'prata')
  assert.equal(medalhaDe({ pos: 3, treinos: 1 }), 'bronze')
  assert.equal(medalhaDe({ pos: 4, treinos: 5 }), null)
  assert.equal(medalhaDe({ pos: 1, treinos: 0 }), null)
})

test('topDoRanking: os 3 primeiros e, se ficou de fora, voce no fim', () => {
  const amigos = ['A', 'B', 'C', 'D'].map((n, i) => pessoa(n.toLowerCase(), n, {
    dias: ['2026-11-27', '2026-11-26', '2026-11-25', '2026-11-24'].slice(0, 4 - i),
  }))
  const todos = rankingDaSemana(pessoa('eu', 'Pedro', {}), amigos, HOJE)
  const top = topDoRanking(todos)
  assert.deepEqual(top.map(l => l.nome), ['A', 'B', 'C', 'Pedro'])
  // dentro do podio: nao repete
  const podio = topDoRanking(rankingDaSemana(EU, [pessoa('a', 'Ana', {})], HOJE))
  assert.deepEqual(podio.map(l => l.nome), ['Pedro', 'Ana'])
})

/* ---------- linha de estado e ordem ---------- */

test('linhaDeEstado: fala do ultimo treino do cartao', () => {
  assert.equal(linhaDeEstado(null, HOJE), 'Ainda sem cartão')
  assert.equal(linhaDeEstado(cartao(), HOJE), 'Ainda sem treinos')
  assert.equal(linhaDeEstado(cartao({ ultimos: [treino('Costas', '2026-11-27')] }), HOJE), 'Treinou hoje · Costas')
  assert.equal(linhaDeEstado(cartao({ ultimos: [treino('Pernas', '2026-11-26')] }), HOJE), 'Treinou ontem · Pernas')
  assert.equal(linhaDeEstado(cartao({ ultimos: [treino('Peito', '2026-11-24')] }), HOJE), 'Treinou há 3 dias · Peito')
  assert.equal(linhaDeEstado(cartao({ ultimos: [treino('Peito', '2026-11-12')] }), HOJE), 'Treinou em 12/11 · Peito')
})

test('ordenarAmigos: quem treinou ha menos tempo primeiro; sem cartao por ultimo', () => {
  const a = [
    { id: '1', cartao: cartao({ nome: 'Rui', ultimos: [treino('x', '2026-11-20')] }) },
    { id: '2', cartao: null },
    { id: '3', cartao: cartao({ nome: 'Bia', ultimos: [treino('x', '2026-11-27')] }) },
    { id: '4', cartao: cartao({ nome: 'Ana', ultimos: [treino('x', '2026-11-27')] }) },
    { id: '5', cartao: cartao({ nome: 'Leo', ultimos: [] }) },
  ]
  assert.deepEqual(ordenarAmigos(a).map(x => x.id), ['4', '3', '1', '5', '2'])
  // nao mexe na lista de entrada
  assert.deepEqual(a.map(x => x.id), ['1', '2', '3', '4', '5'])
})

/* ---------- atividade ---------- */

test('atividade: junta os ultimos treinos de todos, do dia mais novo pro mais velho', () => {
  const itens = atividadeDosAmigos([
    pessoa('a', 'Ana', { ultimos: [treino('Pernas', '2026-11-26'), treino('Costas', '2026-11-22')] }),
    pessoa('b', 'Bia', { ultimos: [treino('Peito', '2026-11-27'), treino('Ombro', '2026-11-24')] }),
    pessoa('c', 'Caio', {}, true),
  ], HOJE)
  assert.deepEqual(itens.map(i => `${i.nome}:${i.titulo}`), ['Bia:Peito', 'Ana:Pernas', 'Bia:Ombro', 'Ana:Costas'])
  assert.deepEqual(itens[0], {
    id: 'b:t:2026-11-27:0', tipo: 'treino', pessoaId: 'b', nome: 'Bia', dia: '2026-11-27',
    titulo: 'Peito', series: 12, volume: 4000, minutos: 50,
  })
})

test('atividade: no mesmo dia, o card de recorde vem antes do treino; depois o nome', () => {
  const amigos = [
    pessoa('a', 'Ana', {
      prs: 9, ultimos: [treino('Pernas', '2026-11-27')], recordes: [{ nome: 'Agachamento', carga: 120, reps: 5 }],
    }),
    pessoa('b', 'Bia', { ultimos: [treino('Peito', '2026-11-27')] }),
  ]
  const itens = atividadeDosAmigos(amigos, HOJE, { recordes: { a: 2 } })
  assert.deepEqual(itens.map(i => [i.tipo, i.nome]), [['recorde', 'Ana'], ['treino', 'Ana'], ['treino', 'Bia']])
  assert.equal(itens[0].titulo, 'Bateu 2 recordes novos')
  assert.deepEqual(itens[0].melhor, { nome: 'Agachamento', carga: 120, reps: 5 })
  assert.equal(atividadeDosAmigos(amigos, HOJE, { recordes: { a: 1 } })[0].titulo, 'Bateu um recorde novo')
})

test('atividade: tem limite, e foto/nome vem junto', () => {
  const muitos = Array.from({ length: 12 }, (_, i) => pessoa('p' + i, 'P' + i, {
    ultimos: Array.from({ length: 5 }, (_, j) => treino('T', `2026-11-${String(10 + j).padStart(2, '0')}`)),
  }))
  assert.equal(atividadeDosAmigos(muitos, HOJE).length, 40)
  assert.equal(atividadeDosAmigos(muitos, HOJE, { limite: 7 }).length, 7)
  const [um] = atividadeDosAmigos([{ ...pessoa('a', 'Ana', { ultimos: [treino('T', '2026-11-27')] }), foto: 'data:image/png;base64,AA' }], HOJE)
  assert.equal(um.foto, 'data:image/png;base64,AA')
})

test('recordesNovos: so conta quem subiu desde a marca; sem marca (1a vez) nao inventa card', () => {
  const amigos = [pessoa('a', 'Ana', { prs: 9 }), pessoa('b', 'Bia', { prs: 4 }), pessoa('c', 'Caio', { prs: 7 }), pessoa('d', 'Duda', {}, true)]
  assert.deepEqual(recordesNovos({ a: 7, b: 4, d: 0 }, amigos), { a: 2 })
  assert.deepEqual(recordesNovos(null, amigos), {})
  assert.deepEqual(recordesNovos({}, amigos), {})
  // prs que diminuiu (treino apagado) nao vira recorde
  assert.deepEqual(recordesNovos({ a: 20 }, amigos), {})
})

test('marcaDeRecordes: guarda os recordes de quem tem cartao', () => {
  assert.deepEqual(marcaDeRecordes([pessoa('a', 'Ana', { prs: 9 }), pessoa('d', 'Duda', {}, true)]), { a: 9 })
})
