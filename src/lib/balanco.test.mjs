import test from 'node:test'
import assert from 'node:assert/strict'
import { balancoDaSemana, diasDaSemanaAte, impactoDoLancamento, KCAL_POR_KG } from './balanco.ts'

const GASTO = 2850
const META = 2300

test('balancoDaSemana: dia sem registro nao entra como 0 kcal', () => {
  const b = balancoDaSemana([
    { data: '2026-12-07', kcal: 2300, registrado: true },
    { data: '2026-12-08', kcal: 0, registrado: false },
    { data: '2026-12-09', kcal: 2690, registrado: true },
  ], GASTO)
  // 550 + 160: o dia em branco nao soma os 2.850 de "deficit" que ele teria como 0 kcal
  assert.equal(b.saldo, 710)
  assert.equal(b.diasComRegistro, 2)
  assert.equal(b.diasSemRegistro, 1)
  assert.equal(b.kg, 710 / KCAL_POR_KG)
})

test('balancoDaSemana: semana sem nenhum registro nao inventa saldo', () => {
  const b = balancoDaSemana([{ data: '2026-12-07', kcal: 0, registrado: false }], GASTO)
  assert.equal(b.saldo, 0)
  assert.equal(b.diasComRegistro, 0)
})

test('balancoDaSemana: acima do gasto vira saldo negativo (superavit)', () => {
  const b = balancoDaSemana([{ data: '2026-12-07', kcal: 3200, registrado: true }], GASTO)
  assert.equal(b.saldo, -350)
  assert.ok(b.kg < 0)
})

test('diasDaSemanaAte: de segunda ate o dia, sem passar de 7', () => {
  assert.deepEqual(diasDaSemanaAte('2026-12-07', '2026-12-09'), ['2026-12-07', '2026-12-08', '2026-12-09'])
  assert.equal(diasDaSemanaAte('2026-12-07', '2026-12-30').length, 7)
  assert.deepEqual(diasDaSemanaAte('2026-12-07', '2026-12-07'), ['2026-12-07'])
})

const semana = balancoDaSemana([
  { data: '2026-12-07', kcal: 2300, registrado: true },
  { data: '2026-12-08', kcal: 2250, registrado: true },
  { data: '2026-12-09', kcal: 0, registrado: false },
  { data: '2026-12-10', kcal: 2350, registrado: true },
  { data: '2026-12-11', kcal: 2690, registrado: true },
], GASTO)

test('impacto: o acai passa da meta mas segue abaixo do gasto (exemplo do plano)', () => {
  const i = impactoDoLancamento({
    adicionado: { kcal: 790, carb: 148 }, totalDoDia: 2690, meta: META, gasto: GASTO,
    objetivo: 'cutting', semana,
  })
  assert.equal(i.difMeta, 390)
  assert.equal(i.difGasto, -160)
  assert.match(i.titulo, /^790 kcal · 148 g de carbo$/)
  assert.match(i.linhas[0], /390 acima da meta/)
  assert.match(i.linhas[1], /160 kcal abaixo do seu gasto/)
  assert.match(i.linhas[1], /o déficit só foi menor/)
  // 550 + 600 + 500 + 160
  assert.match(i.linhas[2], /déficit de 1\.810 kcal/)
  assert.match(i.linhas[2], /1 dia sem registro/)
})

test('impacto: quem conta carbo ve o carbo antes da caloria', () => {
  const i = impactoDoLancamento({
    adicionado: { kcal: 790, carb: 148 }, totalDoDia: 2690, meta: META, gasto: GASTO,
    objetivo: 'cutting', semana, carboPrimeiro: true,
  })
  assert.match(i.titulo, /^148 g de carbo · 790 kcal$/)
})

test('impacto: passar do gasto nao e castigo - aponta a semana', () => {
  const i = impactoDoLancamento({
    adicionado: { kcal: 900, carb: 100 }, totalDoDia: 3100, meta: META, gasto: GASTO,
    objetivo: 'cutting', semana,
  })
  assert.match(i.linhas[1], /Passou do seu gasto \(2\.850\) em 250 kcal/)
  assert.match(i.linhas[1], /decide é a semana/)
})

test('impacto: ganhar massa e o inverso - abaixo do gasto e o que falta', () => {
  const abaixo = impactoDoLancamento({
    adicionado: { kcal: 300, carb: 40 }, totalDoDia: 2600, meta: 3200, gasto: GASTO,
    objetivo: 'bulking', semana,
  })
  assert.match(abaixo.linhas[0], /faltam 600/)
  assert.match(abaixo.linhas[1], /250 kcal abaixo do seu gasto/)
  assert.match(abaixo.linhas[1], /falta isso pro dia ter superávit/)

  const acima = impactoDoLancamento({
    adicionado: { kcal: 300, carb: 40 }, totalDoDia: 3300, meta: 3200, gasto: GASTO,
    objetivo: 'bulking', semana,
  })
  assert.match(acima.linhas[1], /superávit de hoje está feito/)
})

test('impacto: sem nenhum dia registrado a linha da semana some', () => {
  const vazia = balancoDaSemana([], GASTO)
  const i = impactoDoLancamento({
    adicionado: { kcal: 100, carb: 10 }, totalDoDia: 100, meta: META, gasto: GASTO,
    objetivo: 'manutencao', semana: vazia,
  })
  assert.equal(i.linhas.length, 2)
})

test('impacto: dia dentro de 25 kcal da meta conta como "na meta"', () => {
  const i = impactoDoLancamento({
    adicionado: { kcal: 100, carb: 10 }, totalDoDia: 2310, meta: META, gasto: GASTO,
    objetivo: 'manutencao', semana,
  })
  assert.match(i.linhas[0], /na meta/)
})

test('impactoDoLancamento: saldo da semana perto de zero nao vira "-0,0 kg"', () => {
  const r = impactoDoLancamento({
    adicionado: { kcal: 300, carb: 40 }, totalDoDia: 2400, meta: 2300, gasto: 2850, objetivo: 'cutting',
    semana: { saldo: 251, diasComRegistro: 1, diasSemRegistro: 0, kg: 251 / 7700 },
  })
  const semana = r.linhas.find(l => l.startsWith('Semana'))
  assert.ok(semana.includes('≈ 0 kg'), semana)
  assert.ok(!semana.includes('−0,0'), semana)
})
