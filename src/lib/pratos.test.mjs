import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularPrato, alimentoDoPrato } from './pratos.ts'

const alim = (id, kcal, prot, carb, gord, extra = {}) => ({
  id, nome: id, categoria: 'x', kcal, prot, carb, gord, unidadeBase: 'g', medidas: [], atualizadoEm: 0, ...extra,
})
const mapa = new Map([
  alim('arroz', 130, 2.5, 28, 0.3, { sodio: 1 }),
  alim('frango', 160, 30, 0, 4, { sodio: 70 }),
  alim('azeite', 884, 0, 0, 100),
].map(a => [a.id, a]))

const comp = (itens, extra = {}) => ({ itens: itens.map(([alimentoId, gramas]) => ({ alimentoId, gramas })), ...extra })

test('prato: soma dos ingredientes dividida pelo peso da receita vira o por 100 g', () => {
  // 200 g de arroz + 200 g de frango = 400 g: 260+320 = 580 kcal -> 145 por 100 g
  const c = calcularPrato(comp([['arroz', 200], ['frango', 200]]), mapa)
  assert.equal(Math.round(c.total.kcal), 580)
  assert.equal(c.pesoBase, 400)
  assert.equal(Math.round(c.kcal), 145)
  assert.equal(Math.round(c.prot), 16) // (5 + 60) / 400 * 100 = 16,25
})

test('prato: o peso pronto (da panela) manda no por 100 g, nao a soma crua', () => {
  // cozinhou e ficou com 300 g: a mesma comida, mais concentrada
  const c = calcularPrato(comp([['arroz', 200], ['frango', 200]], { pesoPronto: 300 }), mapa)
  assert.equal(c.pesoBase, 300)
  assert.equal(Math.round(c.kcal), 193)
})

test('prato: porcoes dividem a receita e viram medida', () => {
  const c = calcularPrato(comp([['arroz', 200], ['frango', 200]], { porcoes: 4 }), mapa)
  assert.equal(Math.round(c.porPorcao.gramas), 100)
  assert.equal(Math.round(c.porPorcao.kcal), 145)
  const a = alimentoDoPrato({ id: 'usr_1', nome: ' Marmita ' }, comp([['arroz', 200], ['frango', 200]], { porcoes: 4 }), mapa)
  assert.equal(a.nome, 'Marmita')
  assert.equal(a.categoria, 'Pratos prontos')
  assert.deepEqual(a.medidas, [{ nome: 'porção', gramas: 100 }, { nome: 'receita inteira', gramas: 400 }])
  assert.equal(a.custom, true)
  assert.equal(a.composicao.porcoes, 4)
})

test('prato: 1 porcao ou menos nao cria a medida porcao', () => {
  const a = alimentoDoPrato({ id: 'u', nome: 'P' }, comp([['arroz', 100]], { porcoes: 1 }), mapa)
  assert.deepEqual(a.medidas.map(m => m.nome), ['receita inteira'])
  assert.equal(a.composicao.porcoes, undefined)
})

test('prato: sodio so aparece quando todo ingrediente informa', () => {
  assert.ok(calcularPrato(comp([['arroz', 100], ['frango', 100]]), mapa).sodio > 0)
  assert.equal(calcularPrato(comp([['arroz', 100], ['azeite', 10]]), mapa).sodio, undefined)
})

test('prato: ingrediente que sumiu do catalogo fica de fora e e contado', () => {
  const c = calcularPrato(comp([['arroz', 100], ['fantasma', 100]]), mapa)
  assert.equal(c.faltando, 1)
  assert.equal(c.pesoBase, 100)
})

test('prato: sem ingrediente valido nao ha prato', () => {
  assert.equal(calcularPrato(comp([]), mapa), null)
  assert.equal(calcularPrato(comp([['arroz', 0], ['frango', -5]]), mapa), null)
  assert.equal(alimentoDoPrato({ id: 'u', nome: '   ' }, comp([['arroz', 100]]), mapa), null)
})

test('prato: editar mantem o id e o favorito', () => {
  const a = alimentoDoPrato({ id: 'usr_9', nome: 'P', favorito: true }, comp([['arroz', 100]]), mapa)
  assert.equal(a.id, 'usr_9')
  assert.equal(a.favorito, true)
})
