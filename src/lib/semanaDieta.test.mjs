import test from 'node:test'
import assert from 'node:assert/strict'
import { semanaDaDieta, marcaDoDia, alturaDaBarra } from './semanaDieta.ts'
import { idDaMarca, ALVO_DIA } from './opcoes.ts'

// semana de 2026-12-07 (segunda) a 2026-12-13 (domingo)
const SEG = '2026-12-07'
const dia = (n) => `2026-12-${String(7 + n).padStart(2, '0')}`
const GASTO = 2850
const META = 2300

const totais = (...pares) => new Map(pares.map(([d, kcal, prot = 150, registros = 5]) => [dia(d), { kcal, prot, registros }]))
const fechado = (d, metaKcal) => ({
  id: idDaMarca(dia(d), ALVO_DIA), data: dia(d), alvo: ALVO_DIA, estado: 'fechado', metaKcal, atualizadoEm: 1,
})

test('dia sem registro nao entra como 0 kcal: fica de fora do saldo e da media', () => {
  const s = semanaDaDieta({
    segunda: SEG, hoje: dia(3), metaKcal: META, gasto: GASTO, marcas: [],
    // segunda e quarta com registro, terca em branco
    porDia: totais([0, 2300], [2, 2690]),
  })
  assert.equal(s.dias[1].registrado, false)
  assert.equal(s.dias[1].kcal, 0)
  assert.equal(s.diasSemRegistro, 1)
  // 550 + 160, e nao + 2.850 do dia em branco
  assert.equal(s.balanco.saldo, 710)
  assert.equal(s.mediaKcal, (2300 + 2690) / 2)
})

test('dias que ainda nao chegaram nao sao "sem registro"', () => {
  const s = semanaDaDieta({
    segunda: SEG, hoje: dia(1), metaKcal: META, gasto: GASTO, marcas: [], porDia: totais([0, 2300]),
  })
  assert.equal(s.dias.length, 7)
  assert.deepEqual(s.dias.map(d => d.quando), ['passado', 'hoje', 'futuro', 'futuro', 'futuro', 'futuro', 'futuro'])
  assert.equal(s.diasSemRegistro, 0)
  assert.equal(s.balanco.diasComRegistro, 1)
})

test('hoje, em andamento, nao puxa o saldo: so entra depois de fechado', () => {
  const entrada = {
    segunda: SEG, hoje: dia(2), metaKcal: META, gasto: GASTO,
    porDia: totais([0, 2300], [1, 2400], [2, 900]),
  }
  const aberto = semanaDaDieta({ ...entrada, marcas: [] })
  // 900 kcal as 11h nao e um deficit de 1.950: o dia ainda nao acabou
  assert.equal(aberto.dias[2].conta, false)
  assert.equal(aberto.balanco.saldo, 550 + 450)
  assert.equal(aberto.mediaKcal, (2300 + 2400) / 2)

  const fechando = semanaDaDieta({ ...entrada, marcas: [fechado(2, META)] })
  assert.equal(fechando.dias[2].conta, true)
  assert.equal(fechando.balanco.saldo, 550 + 450 + 1950)
  assert.equal(fechando.diasFechados, 1)
})

test('dia que passou com registro parcial (so o almoco) nao puxa um deficit falso', () => {
  const entrada = {
    segunda: SEG, hoje: dia(3), metaKcal: META, gasto: GASTO,
    porDia: totais([0, 2300], [1, 600]),
  }
  const s = semanaDaDieta({ ...entrada, marcas: [] })
  assert.equal(s.dias[1].parcial, true)
  assert.equal(s.dias[1].conta, false)
  assert.equal(s.diasParciais, 1)
  assert.equal(s.balanco.saldo, 550)
  assert.equal(s.mediaKcal, 2300)
  // fechar o dia e dizer "foi isso mesmo": passa a contar
  const fechou = semanaDaDieta({ ...entrada, marcas: [fechado(1, META)] })
  assert.equal(fechou.dias[1].conta, true)
  assert.equal(fechou.dias[1].parcial, false)
  assert.equal(fechou.balanco.saldo, 550 + (GASTO - 600))
})

test('a meta do dia e a da epoca em que foi fechado', () => {
  const s = semanaDaDieta({
    segunda: SEG, hoje: dia(4), metaKcal: 2000, gasto: GASTO, porDia: totais([0, 2300], [1, 2100]),
    marcas: [fechado(0, 2300)],
  })
  assert.equal(s.dias[0].meta, 2300)
  // o que nao foi fechado usa a meta de agora
  assert.equal(s.dias[1].meta, 2000)
})

test('semana sem nenhum registro: sem media e sem saldo inventado', () => {
  const s = semanaDaDieta({ segunda: SEG, hoje: dia(3), metaKcal: META, gasto: GASTO, marcas: [], porDia: new Map() })
  assert.equal(s.mediaKcal, null)
  assert.equal(s.mediaProt, null)
  assert.equal(s.balanco.saldo, 0)
  assert.equal(s.diasSemRegistro, 3)
})

test('media de proteina so dos dias que contam', () => {
  const s = semanaDaDieta({
    segunda: SEG, hoje: dia(3), metaKcal: META, gasto: GASTO, marcas: [],
    porDia: totais([0, 2300, 160], [2, 2200, 120]),
  })
  assert.equal(s.mediaProt, 140)
})

test('marcaDoDia ignora marca de refeicao e so olha o dia fechado', () => {
  const pulada = { id: idDaMarca(dia(0), 'Almoço'), data: dia(0), alvo: 'Almoço', estado: 'pulada', atualizadoEm: 1 }
  assert.equal(marcaDoDia([pulada], dia(0)), undefined)
  assert.equal(marcaDoDia([pulada, fechado(0, META)], dia(0))?.metaKcal, META)
  assert.equal(marcaDoDia([fechado(0, META)], dia(1)), undefined)
})

test('alturaDaBarra: limita em 1 e nao devolve negativo nem NaN', () => {
  assert.equal(alturaDaBarra(1000, 2000), 0.5)
  assert.equal(alturaDaBarra(3000, 2000), 1)
  assert.equal(alturaDaBarra(0, 2000), 0)
  assert.equal(alturaDaBarra(500, 0), 0)
  assert.equal(alturaDaBarra(-5, 2000), 0)
})
