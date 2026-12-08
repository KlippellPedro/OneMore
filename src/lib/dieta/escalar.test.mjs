import test from 'node:test'
import assert from 'node:assert/strict'
import { gerarPlano, escalarRefeicao, MODELO } from './escalar.ts'
import { macrosDe, somaMacros } from './nutricao.ts'
import { ALIMENTOS_SEED } from '../../db/seedAlimentos.ts'

const alimentos = new Map(ALIMENTOS_SEED.map(a => [a.id, a]))
const macrosDosItens = itens => somaMacros(...itens.map(i => macrosDe(alimentos.get(i.alimentoId), i.gramas)))
const alvoDe = m => ({ kcal: m.kcal, prot: m.prot, carb: m.carb, gord: m.gord })

/**
 * O que o gerador de plano devolvia ANTES de o miolo virar `escalarRefeicao` /
 * escalarModelo. Tirado do codigo antigo, com o catalogo de agora. Se um numero
 * aqui mudar, o cardapio que o app gera pra todo mundo mudou - e tem que ser de
 * proposito (e a lista abaixo atualizada junto).
 *
 * Atualizado com a conferencia dos alimentos contra a TACO (VERSAO_ALIMENTOS 2): os
 * macros de frango, ovo, iogurte, mamao e outros mudaram um pouco e as porcoes
 * escaladas acompanharam (algumas gramas a mais ou a menos em 11 refeicoes).
 */
const ANTES = {
  padrao: {
    perfil: { "metaKcal": 2400, "metaProt": 150, "metaCarb": 260, "metaGord": 75 },
    refeicoes: [
      ["Café da manhã", [["al_aveia-em-flocos", 2, "colher de sopa", 30], ["al_banana-prata", 60, "g", 60], ["al_ovo-de-galinha-cozido", 3.5, "unidade", 170], ["al_leite-integral", 1, "copo (200 ml)", 200], ["al_pasta-de-amendoim-integral", 5, "g", 5]]],
      ["Lanche da manhã", [["al_pao-de-forma-integral", 1.5, "fatia", 40], ["al_maca", 90, "g", 90], ["al_queijo-minas-frescal", 3, "fatia", 90]]],
      ["Almoço", [["al_arroz-branco-cozido", 4, "colher de sopa", 100], ["al_feijao-carioca-cozido", 3, "colher de sopa", 70], ["al_peito-de-frango-grelhado", 110, "g", 110], ["al_brocolis-cozido", 4, "colher de sopa", 80], ["al_cenoura-crua", 3, "colher de sopa", 60], ["al_azeite-de-oliva", 1, "fio", 5]]],
      ["Lanche da tarde", [["al_granola", 1, "colher de sopa", 15], ["al_mamao-papaia", 2, "fatia", 200], ["al_iogurte-natural-integral", 1, "pote", 170], ["al_whey-protein-concentrado", 1, "scoop (30 g)", 30], ["al_castanha-de-caju", 2.5, "unidade", 5]]],
      ["Pré-treino", [["al_batata-doce-cozida", 1, "unidade média", 150], ["al_pao-frances", 15, "g", 15]]],
      ["Jantar", [["al_arroz-integral-cozido", 4, "colher de sopa", 100], ["al_feijao-preto-cozido", 3, "colher de sopa", 70], ["al_patinho-grelhado", 110, "g", 110], ["al_alface", 4, "folha", 40], ["al_tomate", 1, "unidade média", 90], ["al_azeite-de-oliva", 0.5, "fio", 2.5]]],
    ],
  },
  cutting: {
    perfil: { "metaKcal": 1800, "metaProt": 160, "metaCarb": 170, "metaGord": 55 },
    refeicoes: [
      ["Café da manhã", [["al_aveia-em-flocos", 10, "g", 10], ["al_banana-prata", 20, "g", 20], ["al_ovo-de-galinha-cozido", 3.5, "unidade", 180], ["al_leite-integral", 1, "copo (200 ml)", 200], ["al_pasta-de-amendoim-integral", 2.5, "g", 2.5]]],
      ["Lanche da manhã", [["al_pao-de-forma-integral", 15, "g", 15], ["al_maca", 35, "g", 35], ["al_queijo-minas-frescal", 3.5, "fatia", 100]]],
      ["Almoço", [["al_arroz-branco-cozido", 1.5, "colher de sopa", 40], ["al_feijao-carioca-cozido", 1, "colher de sopa", 25], ["al_peito-de-frango-grelhado", 1, "file medio", 120], ["al_brocolis-cozido", 4, "colher de sopa", 80], ["al_cenoura-crua", 3, "colher de sopa", 60], ["al_azeite-de-oliva", 0.5, "fio", 2.5]]],
      ["Lanche da tarde", [["al_granola", 5, "g", 5], ["al_mamao-papaia", 0.5, "metade", 80], ["al_iogurte-natural-integral", 1, "pote", 170], ["al_whey-protein-concentrado", 1, "scoop (30 g)", 30], ["al_castanha-de-caju", 2.5, "g", 2.5]]],
      ["Pré-treino", [["al_batata-doce-cozida", 1.5, "fatia", 60], ["al_pao-frances", 5, "g", 5]]],
      ["Jantar", [["al_arroz-integral-cozido", 1.5, "colher de sopa", 40], ["al_feijao-preto-cozido", 30, "g", 30], ["al_patinho-grelhado", 110, "g", 110], ["al_alface", 4, "folha", 40], ["al_tomate", 1, "unidade média", 90], ["al_azeite-de-oliva", 0.5, "fio", 2.5]]],
    ],
  },
  bulking: {
    perfil: { "metaKcal": 3200, "metaProt": 180, "metaCarb": 400, "metaGord": 90 },
    refeicoes: [
      ["Café da manhã", [["al_aveia-em-flocos", 2.5, "colher de sopa", 40], ["al_banana-prata", 90, "g", 90], ["al_ovo-de-galinha-cozido", 4, "unidade", 210], ["al_leite-integral", 1, "copo (200 ml)", 200], ["al_pasta-de-amendoim-integral", 0.5, "colher de sopa", 7.5]]],
      ["Lanche da manhã", [["al_pao-de-forma-integral", 3, "fatia", 70], ["al_maca", 1, "unidade média", 140], ["al_queijo-minas-frescal", 3.5, "fatia", 110]]],
      ["Almoço", [["al_arroz-branco-cozido", 6, "colher de sopa", 150], ["al_feijao-carioca-cozido", 4.5, "colher de sopa", 110], ["al_peito-de-frango-grelhado", 140, "g", 140], ["al_brocolis-cozido", 4, "colher de sopa", 80], ["al_cenoura-crua", 3, "colher de sopa", 60], ["al_azeite-de-oliva", 1, "fio", 5]]],
      ["Lanche da tarde", [["al_granola", 20, "g", 20], ["al_mamao-papaia", 2, "metade", 320], ["al_iogurte-natural-integral", 1, "pote", 170], ["al_whey-protein-concentrado", 35, "g", 35], ["al_castanha-de-caju", 2.5, "unidade", 5]]],
      ["Pré-treino", [["al_batata-doce-cozida", 1.5, "unidade média", 230], ["al_pao-frances", 0.5, "unidade", 25]]],
      ["Jantar", [["al_arroz-integral-cozido", 6, "colher de sopa", 150], ["al_feijao-preto-cozido", 4.5, "colher de sopa", 110], ["al_patinho-grelhado", 120, "g", 120], ["al_alface", 4, "folha", 40], ["al_tomate", 1, "unidade média", 90], ["al_azeite-de-oliva", 1, "fio", 5]]],
    ],
  },
}

for (const [nome, esperado] of Object.entries(ANTES)) {
  test(`gerarPlano continua gerando o mesmo cardapio (${nome})`, () => {
    const g = gerarPlano(esperado.perfil, alimentos)
    const agora = g.refeicoes.map(r => [r.nome, r.itens.map(i => [i.alimentoId, i.qtd, i.medida, i.gramas])])
    assert.deepEqual(agora, esperado.refeicoes)
  })
}

test('gerarPlano so usa o que existe no catalogo e descarta a refeicao que ficou sem nada', () => {
  const sem = new Map([...alimentos].filter(([id]) => !['al_batata-doce-cozida', 'al_pao-frances'].includes(id)))
  const g = gerarPlano(ANTES.padrao.perfil, sem)
  assert.deepEqual(g.refeicoes.map(r => r.nome), ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Jantar'])
})

/* ---------- escalarRefeicao: uma refeicao so ---------- */

const modelo = nome => MODELO.find(m => m.nome === nome)

test('escalarRefeicao: pro alvo do proprio padrao devolve uma refeicao do mesmo tamanho', () => {
  for (const [nome, itens] of ANTES.padrao.refeicoes) {
    const alvo = alvoDe(macrosDosItens(itens.map(([alimentoId, qtd, medida, gramas]) => ({ alimentoId, qtd, medida, gramas }))))
    const r = escalarRefeicao(modelo(nome).slots, alvo, alimentos)
    assert.ok(Math.abs(r.macros.kcal - alvo.kcal) / alvo.kcal < 0.12, `${nome}: kcal ${r.macros.kcal} x ${alvo.kcal}`)
    assert.ok(r.itens.every(i => i.gramas > 0), `${nome}: nada zerado`)
  }
})

test('escalarRefeicao: alvo maior pede mais comida, e proteina nunca fica abaixo da porcao minima', () => {
  const almoco = modelo('Almoço').slots
  const pequeno = escalarRefeicao(almoco, { kcal: 350, prot: 25, carb: 40, gord: 8 }, alimentos)
  const grande = escalarRefeicao(almoco, { kcal: 900, prot: 55, carb: 110, gord: 25 }, alimentos)
  assert.ok(grande.macros.kcal > pequeno.macros.kcal * 1.5)
  const frango = pequeno.itens.find(i => i.alimentoId === 'al_peito-de-frango-grelhado')
  assert.ok(frango.gramas >= 110, 'file de frango nao vira 47 g')
})

test('escalarRefeicao: slot de alimento que nao existe e ignorado', () => {
  const slots = [{ alimento: 'nao-existe', papel: 'carbo' }, ...modelo('Almoço').slots]
  const r = escalarRefeicao(slots, { kcal: 600, prot: 40, carb: 70, gord: 15 }, alimentos)
  assert.ok(r.itens.length > 0)
  assert.ok(r.itens.every(i => alimentos.has(i.alimentoId)))
})

test('escalarRefeicao travaCarbo: o carbo fica a menos de 5 g do alvo, e as kcal sobram ou faltam', () => {
  const refeicoes = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Lanche da tarde', 'Pré-treino', 'Jantar']
  let conferidos = 0
  for (const nome of refeicoes) {
    for (const carb of [30, 45, 62, 80]) {
      const alvo = { kcal: 100000, prot: 30, carb, gord: 12 }   // kcal enorme: so o carbo manda
      const r = escalarRefeicao(modelo(nome).slots, alvo, alimentos, { travaCarbo: true })
      const fixoCarb = macrosDosItens(r.itens).carb
      // refeicao cujo carbo dos fixos/proteina ja passa do alvo nao da pra travar: so confere o resto
      const semCarboSlot = r.itens.filter(i => modelo(nome).slots.find(s => s.alimento === i.alimentoId)?.papel !== 'carbo')
      const base = macrosDosItens(semCarboSlot).carb
      if (base <= carb - 5) {
        assert.ok(Math.abs(fixoCarb - carb) <= 5, `${nome} @${carb} g: deu ${fixoCarb.toFixed(1)} g`)
        conferidos++
      }
    }
  }
  assert.ok(conferidos >= 18, `so ${conferidos} casos conferidos: o teste esta pulando demais`)
})

test('escalarRefeicao travaCarbo: sem carb no alvo o carbo dos slots de carbo vai a zero', () => {
  const r = escalarRefeicao(modelo('Pré-treino').slots, { kcal: 500, prot: 0, carb: 0, gord: 0 }, alimentos, { travaCarbo: true })
  assert.equal(r.itens.length, 0, 'pre-treino e so carbo: sem carbo no alvo nao sobra nada')
})

test('escalarRefeicao e deterministico: a mesma entrada da sempre a mesma saida', () => {
  const alvo = { kcal: 640, prot: 45, carb: 70, gord: 18 }
  const a = escalarRefeicao(modelo('Jantar').slots, alvo, alimentos)
  const b = escalarRefeicao(modelo('Jantar').slots, alvo, alimentos)
  assert.deepEqual(a, b)
})
