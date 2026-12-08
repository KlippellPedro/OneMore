import test from 'node:test'
import assert from 'node:assert/strict'
import { doIso, paraIso, maisDias, haQuanto } from './datas.ts'

test('paraIso usa o dia local, nao o UTC', () => {
  assert.equal(paraIso(new Date(2026, 10, 27, 23, 30)), '2026-11-27')
})

test('doIso e paraIso sao o inverso um do outro', () => {
  for (const dia of ['2026-01-01', '2026-02-28', '2028-02-29', '2026-12-31']) assert.equal(paraIso(doIso(dia)), dia)
})

test('maisDias atravessa mes, ano e fevereiro bissexto, pra frente e pra tras', () => {
  assert.equal(maisDias('2026-11-27', 1), '2026-11-28')
  assert.equal(maisDias('2026-11-30', 1), '2026-12-01')
  assert.equal(maisDias('2026-12-31', 1), '2027-01-01')
  assert.equal(maisDias('2027-01-01', -1), '2026-12-31')
  assert.equal(maisDias('2028-02-28', 1), '2028-02-29')
  assert.equal(maisDias('2026-02-28', 1), '2026-03-01')
  assert.equal(maisDias('2026-11-27', 0), '2026-11-27')
  assert.equal(maisDias('2026-11-27', -35), '2026-10-23')
})

test('haQuanto fala como gente', () => {
  const agora = Date.UTC(2026, 10, 27, 12)
  assert.equal(haQuanto(agora - 20_000, agora), 'agora')
  assert.equal(haQuanto(agora - 5 * 60000, agora), 'há 5 min')
  assert.equal(haQuanto(agora - 3 * 3600_000, agora), 'há 3 h')
  assert.equal(haQuanto(agora - 30 * 3600_000, agora), 'ontem')
  assert.equal(haQuanto(agora - 4 * 86400_000, agora), 'há 4 dias')
})
