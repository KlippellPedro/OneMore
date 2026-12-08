import test from 'node:test'
import assert from 'node:assert/strict'
import { ALIMENTOS_SEED, FONTE_MEDIA } from './seedAlimentos.ts'
import { CATEGORIAS_ALIMENTO } from './categoriasAlimento.ts'
import { marcadoresDe } from './marcadores.ts'
import { APELIDOS_POR_ID, NOMES_COM_APELIDO, apelidosDe, casaBusca } from './apelidos.ts'

const limpar = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const porNome = new Map(ALIMENTOS_SEED.map(a => [a.nome, a]))

/**
 * Energia que os 3 macros nao mostram: alcool (7 kcal por grama) e o acido
 * acetico do vinagre (~3 kcal por grama). Nunca menos que os macros.
 */
const COM_ALCOOL = new Set([
  'Cerveja', 'Cerveja long neck e garrafa', 'Vinho tinto', 'Caipirinha',
  'Destilado (whisky, vodka, cachaça)', 'Vinagre',
])

test('todo alimento tem id unico', () => {
  const vistos = new Map()
  const repetidos = []
  for (const a of ALIMENTOS_SEED) {
    if (vistos.has(a.id)) repetidos.push(`${a.nome} = ${vistos.get(a.id)}`)
    vistos.set(a.id, a.nome)
  }
  assert.deepEqual(repetidos, [])
})

test('toda categoria usada esta na lista de categorias', () => {
  const fora = ALIMENTOS_SEED.filter(a => !CATEGORIAS_ALIMENTO.includes(a.categoria)).map(a => `${a.nome}: ${a.categoria}`)
  assert.deepEqual(fora, [])
  for (const c of ['Fast food e salgados', 'Pratos prontos']) {
    assert.ok(ALIMENTOS_SEED.some(a => a.categoria === c), `categoria vazia: ${c}`)
  }
})

test('as kcal fecham com os macros (4P + 4C + 9G) dentro de 15% - alcool a parte', () => {
  const ruins = []
  for (const a of ALIMENTOS_SEED) {
    const atwater = 4 * a.prot + 4 * a.carb + 9 * a.gord
    if (COM_ALCOOL.has(a.nome)) {
      // o que passa dos macros e o alcool: nunca menos, e no maximo o de uma bebida de ~45%
      if (a.kcal < atwater - 1 || a.kcal - atwater > 260) ruins.push(`${a.nome}: ${a.kcal} kcal vs ${atwater.toFixed(0)} dos macros`)
      continue
    }
    // a TACO calcula a kcal sem a fibra (so o carboidrato disponivel conta): a feijoada tem
    // 5,1 g de fibra em 11,6 g de carboidrato e 117 kcal, que fecham sem a fibra
    const semFibra = atwater - 4 * (a.fibra ?? 0)
    const folga = Math.max(8, atwater * 0.15)
    if (Math.min(Math.abs(a.kcal - atwater), Math.abs(a.kcal - semFibra)) > folga) ruins.push(`${a.nome}: ${a.kcal} kcal vs ${atwater.toFixed(0)} dos macros`)
  }
  assert.deepEqual(ruins, [])
})

test('a lista de energia fora dos macros so tem nomes que existem', () => {
  for (const nome of COM_ALCOOL) assert.ok(porNome.has(nome), `nao existe: ${nome}`)
})

test('as medidas caseiras tem nome e gramas positivas', () => {
  const ruins = []
  for (const a of ALIMENTOS_SEED) {
    for (const m of a.medidas) {
      if (!m.nome || !(m.gramas > 0)) ruins.push(`${a.nome}: ${JSON.stringify(m)}`)
    }
  }
  assert.deepEqual(ruins, [])
})

test('os itens de fora vem marcados como valor medio', () => {
  const novos = ALIMENTOS_SEED.filter(a => a.fonte === FONTE_MEDIA)
  assert.ok(novos.length >= 60, `esperava 60+ itens novos, achei ${novos.length}`)
  const acai = porNome.get('Açaí na tigela (com xarope)')
  assert.deepEqual(acai.medidas.map(m => m.gramas), [300, 500, 700])
  // o açai de 500 ml tem que ser um numero plausivel: nem "so a fruta" nem milkshake
  assert.ok(acai.kcal * 5 > 450 && acai.kcal * 5 < 800)
})

test('todo apelido aponta pra um alimento que existe', () => {
  const ids = new Set(ALIMENTOS_SEED.map(a => a.id))
  const fantasmas = NOMES_COM_APELIDO.filter(n => !porNome.has(n))
  assert.deepEqual(fantasmas, [])
  assert.deepEqual(Object.keys(APELIDOS_POR_ID).filter(id => !ids.has(id)), [])
})

test('a busca acha pelo apelido, sem acento e sem caixa', () => {
  const acha = (apelido, nome) =>
    assert.ok(casaBusca(porNome.get(nome), limpar(apelido)), `"${apelido}" deveria achar ${nome}`)
  acha('chope', 'Cerveja long neck e garrafa')
  acha('Chopp', 'Cerveja')
  acha('ninho', 'Leite em pó integral')
  acha('XTUDO', 'X-tudo')
  acha('açaí', 'Açaí na tigela (com xarope)')
  acha('acai', 'Açaí na tigela (com xarope)')
  acha('esfirra', 'Esfiha de carne')
  acha('pf', 'Prato feito (arroz, feijão, bife e salada)')
  acha('marmita', 'Prato feito (arroz, feijão, bife e salada)')
  acha('nutella', 'Creme de avelã')
  acha('whisky', 'Destilado (whisky, vodka, cachaça)')
  acha('pizza', 'Pizza calabresa')
  acha('pizza', 'Pizza de mussarela')
})

test('a busca pelo nome continua funcionando e nao acha o que nao tem a ver', () => {
  assert.ok(casaBusca(porNome.get('Arroz branco cozido'), 'arroz'))
  assert.ok(casaBusca(porNome.get('Arroz branco cozido'), ''))
  assert.ok(!casaBusca(porNome.get('Arroz branco cozido'), 'pizza'))
  assert.ok(!casaBusca(porNome.get('Banana prata'), 'chope'))
})

test('o apelido que a pessoa cadastra soma com os de fabrica', () => {
  const a = { id: 'al_pizza-de-mussarela', nome: 'Pizza de mussarela', apelidos: ['rodizio'] }
  assert.ok(casaBusca(a, 'rodizio'))
  assert.ok(casaBusca(a, 'pizza'))
  assert.deepEqual(apelidosDe({ id: 'al_inexistente', apelidos: ['x'] }), ['x'])
  assert.deepEqual(apelidosDe({ id: 'al_inexistente' }), [])
})

test('a comida de fora carrega os marcadores de restricao certos', () => {
  const tem = (nome, ...ms) => {
    const m = marcadoresDe(porNome.get(nome).id)
    for (const x of ms) assert.ok(m.includes(x), `${nome} deveria ter ${x} (tem ${m.join(', ') || 'nada'})`)
  }
  tem('Pizza calabresa', 'lactose', 'gluten', 'trigo', 'carne')
  tem('X-tudo', 'lactose', 'gluten', 'carne', 'ovo')
  tem('Leite condensado', 'lactose', 'leite')
  tem('Paçoca', 'amendoim')
  tem('Creme de avelã', 'castanhas', 'lactose')
  tem('Sushi (combinado)', 'peixe', 'soja')
  tem('Yakisoba', 'gluten', 'soja', 'carne')
  tem('Cerveja long neck e garrafa', 'gluten')
  tem('Brigadeiro', 'lactose')
  // fruta, agua e açaí puro nao podem acusar nada
  for (const nome of ['Açaí na tigela (com xarope)', 'Picolé de fruta', 'Vinho tinto', 'Caldo de cana', 'Goiabada']) {
    assert.deepEqual(marcadoresDe(porNome.get(nome).id), [], nome)
  }
})
