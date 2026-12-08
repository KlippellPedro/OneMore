import test from 'node:test'
import assert from 'node:assert/strict'
import { lerCaminho, otimizarCaminho, otimizarSvg } from './otimizar-svg.mjs'

test('lerCaminho: relativo vira absoluto, h/v viram linha, z volta ao inicio', () => {
  const segs = lerCaminho('M10 10l5 0v5h-5z m2 2l1 1')
  assert.deepEqual(segs.map(s => s.t), ['M', 'L', 'L', 'L', 'Z', 'M', 'L'])
  assert.deepEqual(segs[3].p, [10, 15])
  // depois do z, o m relativo parte do início do subcaminho (10,10)
  assert.deepEqual(segs[5].p, [12, 12])
})

test('lerCaminho: S reflete o controle da cúbica anterior', () => {
  const segs = lerCaminho('M0 0C0 5 5 10 10 10S20 15 20 10')
  assert.deepEqual(segs[2].p, [15, 10, 20, 15, 20, 10])
})

test('lerCaminho: flags do arco colados ("a5 5 0 0110 0")', () => {
  const [, arco] = lerCaminho('M0 0a5 5 0 0110 0')
  assert.deepEqual(arco.f, [0, 1])
  assert.deepEqual(arco.p, [10, 0])
})

test('lerCaminho: comando que não entendemos dá erro em vez de sair errado', () => {
  assert.throws(() => lerCaminho('M0 0T5 5'), /T/)
  assert.throws(() => lerCaminho('M0 0Q'), /número/)
})

test('otimizarCaminho: inteiros, relativo e h/v', () => {
  assert.equal(otimizarCaminho('M10.4 10.6L15.6 10.6L15.6 15.7z'), 'M10 11h6v5z')
})

test('otimizarCaminho: erro de arredondamento não acumula (cada ponto sai do absoluto)', () => {
  // 20 passos de 0.4: o absoluto chega a 8, e é aí que a figura termina
  const d = 'M0 0' + 'l0.4 0'.repeat(20) + 'l0 10z'
  assert.equal(otimizarCaminho(d), 'M0 0h8v10z')
})

test('otimizarCaminho: retas na mesma direção viram uma', () => {
  assert.equal(otimizarCaminho('M0 0L10 0L20 0L20 10z'), 'M0 0h20v10z')
})

test('otimizarCaminho: cúbica reta vira reta', () => {
  assert.equal(otimizarCaminho('M0 0C3 0 7 0 10 0L10 10z'), 'M0 0h10v10z')
})

test('otimizarCaminho: cúbica de verdade continua curva', () => {
  const d = otimizarCaminho('M0 0C0 20 20 20 20 0L20 -10z')
  assert.match(d, /[cq]/)
})

test('otimizarCaminho: manchinha de menos de 3 px some, o resto fica', () => {
  const d = otimizarCaminho('M0 0h10v10zM100 100h1v1z')
  assert.equal(d, 'M0 0h10v10z')
})

test('otimizarCaminho: mais de um subcaminho usa m relativo ao ponto atual', () => {
  assert.equal(otimizarCaminho('M0 0h10v10zM20 20h10v10z'), 'M0 0h10v10zm20 20h10v10z')
})

test('otimizarSvg: só aceita o formato das figuras (um path branco)', () => {
  const ok = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><path fill="#fff" fill-rule="evenodd" d="M0 0h10v10z"/></svg>'
  assert.match(otimizarSvg(ok), /<path fill="#fff" fill-rule="evenodd" d="M0 0h10v10z"\/>/)
  assert.throws(() => otimizarSvg('<svg><circle r="5"/></svg>'), /formato/)
  assert.throws(() => otimizarSvg(ok.replace('#fff', '#74b9ff')), /formato/)
})
