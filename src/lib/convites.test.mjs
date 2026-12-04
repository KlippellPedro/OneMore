import test from 'node:test'
import assert from 'node:assert/strict'
import { dispensadoAinda, usoSuficienteParaConvidar, DIAS_SEM_AVISO } from './convites.ts'

const DIA = 24 * 60 * 60 * 1000
const AGORA = Date.UTC(2026, 11, 4)

test('"Agora nao" cala o recado por 30 dias, e volta no 31o', () => {
  assert.equal(dispensadoAinda(AGORA - 29 * DIA, AGORA), true)
  assert.equal(dispensadoAinda(AGORA - DIAS_SEM_AVISO * DIA, AGORA), false)
  assert.equal(dispensadoAinda(AGORA - 90 * DIA, AGORA), false)
})

test('quem nunca dispensou ve o recado', () => {
  assert.equal(dispensadoAinda(null, AGORA), false)
  assert.equal(dispensadoAinda(Number.NaN, AGORA), false)
})

test('convite de conta: precisa de uma semana E de tres treinos', () => {
  assert.equal(usoSuficienteParaConvidar({ treinos: 3, primeiroTreino: AGORA - 7 * DIA, agora: AGORA }), true)
  assert.equal(usoSuficienteParaConvidar({ treinos: 2, primeiroTreino: AGORA - 30 * DIA, agora: AGORA }), false, 'poucos treinos')
  assert.equal(usoSuficienteParaConvidar({ treinos: 10, primeiroTreino: AGORA - 6 * DIA, agora: AGORA }), false, 'muito novo')
  assert.equal(usoSuficienteParaConvidar({ treinos: 0, primeiroTreino: null, agora: AGORA }), false)
})
