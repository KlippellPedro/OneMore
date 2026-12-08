import test from 'node:test'
import assert from 'node:assert/strict'
import { listaDeCompras, pesoCompra } from './compras.ts'

const alim = (id, nome, categoria, extra = {}) => ({
  id, nome, categoria, kcal: 100, prot: 10, carb: 10, gord: 2, unidadeBase: 'g',
  medidas: [{ nome: 'g', gramas: 1 }], ...extra,
})
const arroz = alim('arroz', 'Arroz', 'Carboidratos')
const frango = alim('frango', 'Frango', 'Proteínas')
const ovo = alim('ovo', 'Ovo', 'Proteínas', { medidas: [{ nome: 'unidade', gramas: 50 }] })
const mapa = new Map([arroz, frango, ovo].map(a => [a.id, a]))
const item = (a, g) => ({ alimentoId: a.id, qtd: g, medida: 'g', gramas: g })

const plano = {
  id: 'p', nome: 'Almoço', horario: '12:00', ordem: 1, atualizadoEm: 0,
  itens: [item(arroz, 100), item(frango, 150)],
}
const total = (grupos, id) => grupos.flatMap(g => g.itens).find(i => i.alimento.id === id)

test('compras: sem rodizio, o padrao se repete todo dia', () => {
  const g = listaDeCompras([plano], mapa, [], 7)
  assert.equal(total(g, 'arroz').gramasTotal, 700)
  assert.equal(total(g, 'arroz').gramasDia, 100)
  assert.equal(total(g, 'frango').gramasTotal, 1050)
})

test('compras: rodizio por dia da semana soma a opcao de cada dia', () => {
  // semana de seg 2026-12-07 a dom 2026-12-13. Opcao so na segunda (1) e na quarta (3): 2 ovos
  const opcao = { id: 'o1', nome: 'Ovos', origem: 'minha', dias: [1, 3], criadoEm: 0, itens: [item(ovo, 100)] }
  const p = { ...plano, modo: 'dias', opcoes: [opcao] }
  const g = listaDeCompras([p], mapa, [], 7, { rodizioDesde: '2026-12-07' })
  // 2 dias de ovo (100 g cada) e 5 dias do padrao
  assert.equal(total(g, 'ovo').gramasTotal, 200)
  assert.equal(total(g, 'ovo').unidades, 4)
  assert.equal(total(g, 'arroz').gramasTotal, 500)
  assert.equal(total(g, 'frango').gramasTotal, 750)
})

test('compras: rodizio alternar nunca repete a forma em dois dias seguidos', () => {
  const opcao = { id: 'o1', nome: 'Ovos', origem: 'minha', criadoEm: 0, itens: [item(ovo, 100)] }
  const p = { ...plano, modo: 'alternar', opcoes: [opcao] }
  const g = listaDeCompras([p], mapa, [], 6, { rodizioDesde: '2026-12-07' })
  // 2 formas em rodizio: 3 dias de cada em 6 dias
  assert.equal(total(g, 'ovo').gramasTotal, 300)
  assert.equal(total(g, 'arroz').gramasTotal, 300)
})

test('compras: refeicao sem opcoes (ou modo padrao) ignora o rodizio', () => {
  const opcao = { id: 'o1', nome: 'Ovos', origem: 'minha', criadoEm: 0, itens: [item(ovo, 100)] }
  const g = listaDeCompras([{ ...plano, opcoes: [opcao] }], mapa, [], 7, { rodizioDesde: '2026-12-07' })
  assert.equal(total(g, 'ovo'), undefined)
  assert.equal(total(g, 'arroz').gramasTotal, 700)
})

test('compras: peso de mercado', () => {
  assert.equal(pesoCompra(1200, 'g'), '1,2 kg')
  assert.equal(pesoCompra(450, 'g'), '450 g')
})
