import test from 'node:test'
import assert from 'node:assert/strict'
import {
  montarTreinoAoVivo, progressoDoTreino, cronometro, textoDaSerie, volumeFeito, minutosEmTexto, vistoHa,
  descreverPresenca, ordenarComPresenca, MAX_EXERCICIOS_AO_VIVO, MAX_SERIES_AO_VIVO,
} from './aoVivo.ts'

const serie = (exercicioId, n, carga, reps, feito, extra = {}) => ({ exercicioId, serie: n, carga, reps, feito, ...extra })
const nomes = { sup: 'Supino reto', cru: 'Crucifixo', tri: 'Triceps corda' }
const nomeDe = id => nomes[id]

const SESSAO = {
  nome: '  Peito e Triceps ', inicio: 1_700_000_000_000,
  series: [
    serie('sup', 1, 40, 12, true, { aquecimento: true }),
    serie('sup', 1, 80, 10, true), serie('sup', 2, 80, 9, true), serie('sup', 3, 80, 8, true),
    serie('cru', 1, 16, 12, true), serie('cru', 2, 16, 12, false), serie('cru', 3, 16, 12, false),
    serie('tri', 1, 30, 12, false), serie('tri', 2, 30, 12, false),
  ],
}

/* ---------- montarTreinoAoVivo ---------- */

test('montarTreinoAoVivo: placar, exercicio atual e ordem', () => {
  const t = montarTreinoAoVivo(SESSAO, nomeDe)
  assert.equal(t.nome, 'Peito e Triceps')
  assert.equal(t.inicio, SESSAO.inicio)
  assert.deepEqual(t.exercicios.map(e => e.nome), ['Supino reto', 'Crucifixo', 'Triceps corda'])
  // aquecimento nao entra: 3 + 3 + 2 series de trabalho
  assert.equal(t.total, 8)
  assert.equal(t.feitas, 4)
  // o supino esta completo; o crucifixo e o primeiro com serie por fazer
  assert.equal(t.atual, 1)
  assert.deepEqual(t.exercicios[0].series[0], { carga: 80, reps: 10, feita: true })
})

test('montarTreinoAoVivo: o aquecimento nao aparece em lugar nenhum', () => {
  const t = montarTreinoAoVivo(SESSAO, nomeDe)
  assert.ok(!t.exercicios[0].series.some(s => s.carga === 40))
})

test('montarTreinoAoVivo: series fora de ordem saem em ordem; tudo feito = sem atual', () => {
  const t = montarTreinoAoVivo({
    nome: 'A', inicio: 1,
    series: [serie('sup', 3, 70, 8, true), serie('sup', 1, 70, 10, true), serie('sup', 2, 70, 9, true)],
  }, nomeDe)
  assert.deepEqual(t.exercicios[0].series.map(s => s.reps), [10, 9, 8])
  assert.equal(t.atual, null)
  assert.equal(t.feitas, 3)
})

test('montarTreinoAoVivo: sessao vazia, nome vazio e exercicio sem nome', () => {
  const t = montarTreinoAoVivo({ nome: '   ', inicio: 5, series: [serie('xyz', 1, 10, 10, false)] }, nomeDe)
  assert.equal(t.nome, 'Treino')
  assert.equal(t.exercicios[0].nome, 'Exercício')
  assert.equal(t.atual, 0)
  const vazio = montarTreinoAoVivo({ nome: 'X', inicio: 5, series: [] }, nomeDe)
  assert.equal(vazio.total, 0)
  assert.equal(vazio.atual, null)
  assert.deepEqual(vazio.exercicios, [])
})

test('montarTreinoAoVivo: respeita os tetos do servidor (25 exercicios, 15 series)', () => {
  const series = []
  for (let e = 0; e < 40; e++) for (let n = 1; n <= 20; n++) series.push(serie(`e${e}`, n, 10, 10, false))
  const t = montarTreinoAoVivo({ nome: 'Gigante', inicio: 1, series }, id => id)
  assert.equal(t.exercicios.length, MAX_EXERCICIOS_AO_VIVO)
  assert.ok(t.exercicios.every(e => e.series.length <= MAX_SERIES_AO_VIVO))
})

test('montarTreinoAoVivo: nome longo e cortado em 60', () => {
  assert.equal(montarTreinoAoVivo({ nome: 'x'.repeat(200), inicio: 1, series: [] }, nomeDe).nome.length, 60)
})

test('montarTreinoAoVivo: so leva o que o servidor aceita (nada de rpe, id ou notas)', () => {
  const t = montarTreinoAoVivo({
    nome: 'A', inicio: 1, notas: 'dor no joelho',
    series: [serie('sup', 1, 10, 10, true, { rpe: 9, ts: 123 })],
  }, nomeDe)
  const json = JSON.stringify(t)
  for (const proibido of ['rpe', 'ts', 'dor no joelho', '"sup"', 'exercicioId']) assert.ok(!json.includes(proibido), proibido)
})

/* ---------- pequenos formatadores ---------- */

test('progressoDoTreino fica entre 0 e 1', () => {
  assert.equal(progressoDoTreino({ feitas: 4, total: 8 }), 0.5)
  assert.equal(progressoDoTreino({ feitas: 0, total: 0 }), 0)
  assert.equal(progressoDoTreino({ feitas: 9, total: 8 }), 1)
})

test('cronometro: mm:ss e h:mm:ss', () => {
  assert.equal(cronometro(0), '00:00')
  assert.equal(cronometro(34 * 60_000 + 12_000), '34:12')
  assert.equal(cronometro(3_725_000), '1:02:05')
  assert.equal(cronometro(-5000), '00:00')
})

test('textoDaSerie: carga com virgula, peso do corpo so com o x', () => {
  assert.equal(textoDaSerie({ carga: 80, reps: 10 }), '80×10')
  assert.equal(textoDaSerie({ carga: 17.5, reps: 8 }), '17,5×8')
  assert.equal(textoDaSerie({ carga: 0, reps: 12 }), '×12')
})

test('volumeFeito soma so as series feitas', () => {
  assert.equal(volumeFeito(montarTreinoAoVivo(SESSAO, nomeDe)), 80 * 10 + 80 * 9 + 80 * 8 + 16 * 12)
})

test('minutosEmTexto', () => {
  assert.equal(minutosEmTexto(0), '0 min')
  assert.equal(minutosEmTexto(23), '23 min')
  assert.equal(minutosEmTexto(60), '1 h')
  assert.equal(minutosEmTexto(65), '1 h 05 min')
})

/* ---------- descreverPresenca ---------- */

const AGORA = Date.parse('2026-12-04T15:00:00Z')
const ha = (min) => new Date(AGORA - min * 60_000).toISOString()

test('vistoHa: minutos, horas e nada depois de um dia', () => {
  assert.equal(vistoHa(ha(0), AGORA), 'agora há pouco')
  assert.equal(vistoHa(ha(17), AGORA), 'há 17 min')
  assert.equal(vistoHa(ha(180), AGORA), 'há 3 h')
  assert.equal(vistoHa(ha(60 * 24), AGORA), null)
  assert.equal(vistoHa(null, AGORA), null)
  assert.equal(vistoHa('lixo', AGORA), null)
})

test('descreverPresenca: treinando com e sem detalhes, online, visto, sem nada', () => {
  const treino = { nome: 'Pernas', inicio: AGORA - 23 * 60_000, feitas: 8, total: 18 }
  assert.equal(descreverPresenca({ id: 'a', estado: 'treinando', visto: ha(0), treino }, AGORA), 'Treinando Pernas · 23 min · 8/18')
  assert.equal(descreverPresenca({ id: 'a', estado: 'treinando', visto: ha(0) }, AGORA), 'Treinando agora')
  assert.equal(descreverPresenca({ id: 'a', estado: 'online', visto: ha(0) }, AGORA), 'Online')
  assert.equal(descreverPresenca({ id: 'a', estado: 'offline', visto: ha(180) }, AGORA), 'Visto há 3 h')
  assert.equal(descreverPresenca({ id: 'a', estado: 'offline', visto: null }, AGORA), null)
  assert.equal(descreverPresenca({ id: 'a', estado: 'offline', visto: ha(60 * 30) }, AGORA), null)
  assert.equal(descreverPresenca(undefined, AGORA), null)
})

test('descreverPresenca: relogio do amigo adiantado nao mostra tempo negativo', () => {
  const treino = { nome: 'Costas', inicio: AGORA + 5 * 60_000, feitas: 0, total: 10 }
  assert.equal(descreverPresenca({ id: 'a', estado: 'treinando', visto: ha(0), treino }, AGORA), 'Treinando Costas · 0/10')
})

/* ---------- ordenarComPresenca ---------- */

const amigo = (id, nome, dia) => ({
  id,
  cartao: dia === undefined ? null : { nome, ultimos: dia ? [{ nome: 'x', dia, series: 1, volume: 1, minutos: 1 }] : [] },
})

test('ordenarComPresenca: treinando, online, depois visto mais recente; o resto na ordem de sempre', () => {
  const lista = [
    amigo('offline-velho', 'Bia', '2026-12-03'),
    amigo('treinando', 'Caio', '2026-11-20'),
    amigo('offline-visto-agora', 'Davi', '2026-11-01'),
    amigo('online', 'Ana', '2026-11-25'),
    amigo('sem-sinal-treinou-ontem', 'Eva', '2026-12-03'),
  ]
  const presenca = {
    treinando: { id: 'treinando', estado: 'treinando', visto: ha(0) },
    online: { id: 'online', estado: 'online', visto: ha(0) },
    'offline-visto-agora': { id: 'offline-visto-agora', estado: 'offline', visto: ha(10) },
    'offline-velho': { id: 'offline-velho', estado: 'offline', visto: ha(300) },
  }
  const ordem = ordenarComPresenca(lista, presenca).map(a => a.id)
  assert.deepEqual(ordem, ['treinando', 'online', 'offline-visto-agora', 'offline-velho', 'sem-sinal-treinou-ontem'])
})

test('ordenarComPresenca: sem nenhuma presenca cai na ordem do cartao e nao muda a lista original', () => {
  const lista = [amigo('a', 'Ana', '2026-11-01'), amigo('b', 'Bia', '2026-12-01'), amigo('c', 'Cris', undefined)]
  const copia = [...lista]
  assert.deepEqual(ordenarComPresenca(lista, {}).map(a => a.id), ['b', 'a', 'c'])
  assert.deepEqual(lista, copia)
})
