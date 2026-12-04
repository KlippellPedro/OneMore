import test from 'node:test'
import assert from 'node:assert/strict'
import { gestosDe } from './ponteiro.ts'

test('quem usa dedo le "toque" e "celular"', () => {
  const g = gestosDe(false)
  assert.equal(g.toque, 'toque')
  assert.equal(g.Toque, 'Toque')
  assert.equal(g.Tocar, 'Tocar')
  assert.equal(g.aparelho, 'celular')
})

test('quem usa mouse le "clique" e "computador"', () => {
  const g = gestosDe(true)
  assert.equal(g.toque, 'clique')
  assert.equal(g.Toque, 'Clique')
  assert.equal(g.Tocar, 'Clicar')
  assert.equal(g.aparelho, 'computador')
})

test('as duas formas tem as mesmas palavras, e a maiuscula e so a inicial', () => {
  const dedo = gestosDe(false), mouse = gestosDe(true)
  assert.deepEqual(Object.keys(dedo), Object.keys(mouse))
  assert.equal(dedo.Toque.toLowerCase(), dedo.toque)
  assert.equal(mouse.Toque.toLowerCase(), mouse.toque)
})
