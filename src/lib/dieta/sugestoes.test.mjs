import test from 'node:test'
import assert from 'node:assert/strict'
import {
  tipoRefeicao, alvoDaRefeicao, sugerirOpcoes, igualarAoPadrao, papelDaCategoria, FOLGA_KCAL,
} from './sugestoes.ts'
import { escalarRefeicao } from './escalar.ts'
import { macrosDe, somaMacros } from './nutricao.ts'
import { temConflito } from './restricoes.ts'
import { MODELOS_REFEICAO } from '../../db/refeicoesModelo.ts'
import { ALIMENTOS_SEED } from '../../db/seedAlimentos.ts'
import { DIETAS_PRONTAS } from '../../db/dietasProntas.ts'

const alimentos = new Map(ALIMENTOS_SEED.map(a => [a.id, a]))
const it = (id, gramas) => ({ alimentoId: 'al_' + id, qtd: 1, medida: 'g', gramas })
const macrosDe_ = itens => somaMacros(...itens.map(i => macrosDe(alimentos.get(i.alimentoId), i.gramas)))

const CAFE = [it('aveia-em-flocos', 30), it('banana-prata', 60), it('ovo-de-galinha-cozido', 170), it('leite-integral', 200), it('pasta-de-amendoim-integral', 5)]
const ALMOCO = [it('arroz-branco-cozido', 100), it('feijao-carioca-cozido', 70), it('peito-de-frango-grelhado', 120), it('brocolis-cozido', 80), it('cenoura-crua', 60), it('azeite-de-oliva', 2.5)]
const LANCHE = [it('pao-de-forma-integral', 40), it('maca', 90), it('queijo-minas-frescal', 90)]
const PRE = [it('batata-doce-cozida', 150), it('pao-frances', 15)]

const pedir = (nome, itens, extra = {}) => sugerirOpcoes({ refeicao: { nome, itens }, alimentos, porPagina: 50, ...extra })

/* ---------- tipo da refeicao ---------- */

test('tipoRefeicao: pelo nome, com e sem acento, e o treino ganha do lanche', () => {
  assert.equal(tipoRefeicao('Café da manhã'), 'cafe')
  assert.equal(tipoRefeicao('Cafe'), 'cafe')
  assert.equal(tipoRefeicao('Lanche da tarde'), 'lanche')
  assert.equal(tipoRefeicao('Almoço'), 'principal')
  assert.equal(tipoRefeicao('Jantar'), 'principal')
  assert.equal(tipoRefeicao('Ceia'), 'ceia')
  assert.equal(tipoRefeicao('Pré-treino'), 'preTreino')
  assert.equal(tipoRefeicao('Lanche pré-treino'), 'preTreino')
  assert.equal(tipoRefeicao('Pós-treino'), 'posTreino')
})

test('tipoRefeicao: nome que nao diz nada vai pelo horario', () => {
  const casos = [['07:30', 'cafe'], ['10:30', 'lanche'], ['12:30', 'principal'], ['16:00', 'lanche'], ['20:00', 'principal'], ['23:00', 'ceia'], ['03:00', 'ceia']]
  for (const [h, t] of casos) assert.equal(tipoRefeicao('Refeição 3', h), t, h)
  assert.equal(tipoRefeicao('Refeição 3'), 'lanche', 'sem nome nem hora')
})

/* ---------- biblioteca ---------- */

test('biblioteca: ids unicos, tipos validos e tudo existe no catalogo', () => {
  const idsM = MODELOS_REFEICAO.map(m => m.id)
  assert.equal(new Set(idsM).size, idsM.length)
  for (const m of MODELOS_REFEICAO) {
    assert.ok(['cafe', 'lanche', 'principal', 'preTreino', 'ceia'].includes(m.tipo), m.id)
    assert.ok(m.slots.length > 0, m.id)
    for (const s of m.slots) assert.ok(alimentos.has(s.alimento), `${m.id}: ${s.alimento} nao existe no catalogo`)
  }
  const porTipo = t => MODELOS_REFEICAO.filter(m => m.tipo === t).length
  assert.deepEqual([porTipo('cafe'), porTipo('lanche'), porTipo('principal'), porTipo('preTreino'), porTipo('ceia')], [8, 8, 12, 4, 4])
})

test('biblioteca: todo modelo escala pro tamanho do tipo sem zerar nenhum item', () => {
  const alvoDoTipo = {
    cafe: { kcal: 550, prot: 35, carb: 60, gord: 18 }, lanche: { kcal: 380, prot: 20, carb: 40, gord: 12 },
    principal: { kcal: 650, prot: 45, carb: 70, gord: 18 }, preTreino: { kcal: 160, prot: 3, carb: 38, gord: 1 },
    ceia: { kcal: 190, prot: 12, carb: 10, gord: 10 },
  }
  for (const m of MODELOS_REFEICAO) {
    const { itens } = escalarRefeicao(m.slots, alvoDoTipo[m.tipo], alimentos)
    for (const s of m.slots) {
      const feito = itens.find(i => i.alimentoId === s.alimento)
      assert.ok(feito && feito.gramas > 0, `${m.id}: ${s.alimento} zerou`)
    }
  }
})

/* ---------- alvo ---------- */

test('alvoDaRefeicao: macros do padrao; sem padrao, a fatia da meta do dia; sem nada, null', () => {
  const a = alvoDaRefeicao(PRE, alimentos)
  assert.ok(Math.abs(a.kcal - macrosDe_(PRE).kcal) < 1e-9)
  const dia = { kcal: 2400, prot: 150, carb: 260, gord: 75 }
  const fatia = alvoDaRefeicao([], alimentos, { metaDia: dia, refeicoes: 6 })
  assert.deepEqual([fatia.kcal, fatia.prot, fatia.gord], [400, 25, 12.5])
  assert.ok(Math.abs(fatia.carb - 260 / 6) < 1e-9)
  assert.equal(alvoDaRefeicao([], alimentos), null)
  assert.equal(alvoDaRefeicao([{ alimentoId: 'sumiu', qtd: 1, medida: 'g', gramas: 50 }], alimentos), null, 'item que nao existe nao conta')
})

/* ---------- sugestoes ---------- */

test('almoco: pelo menos 3 sugestoes na primeira pagina, rapido, e todas do tamanho do padrao', () => {
  const t0 = performance.now()
  const r = sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: ALMOCO }, alimentos })
  assert.ok(performance.now() - t0 < 300, 'em menos de 300 ms')
  assert.ok(r.sugestoes.length >= 3, `so ${r.sugestoes.length}`)
  const alvo = macrosDe_(ALMOCO)
  for (const s of pedir('Almoço', ALMOCO).sugestoes) {
    assert.ok(Math.abs(s.macros.kcal - alvo.kcal) / alvo.kcal <= FOLGA_KCAL, `${s.nome}: ${Math.round(s.macros.kcal)} x ${Math.round(alvo.kcal)}`)
    assert.ok(s.macros.prot >= alvo.prot * 0.8, `${s.nome}: proteina`)
    assert.ok(s.itens.every(i => i.gramas > 0))
  }
})

test('ordem: da mais parecida pra menos, com a primeira rotulada e rotulos sem repeticao', () => {
  const lista = pedir('Almoço', ALMOCO).sugestoes
  for (let i = 1; i < lista.length; i++) assert.ok(lista[i].score >= lista[i - 1].score)
  assert.deepEqual(lista[0].rotulos.filter(r => r !== 'RÁPIDA'), ['MAIS PARECIDA'])
  for (const rotulo of ['MAIS PARECIDA', 'MAIS PROTEÍNA', 'MAIS LEVE']) {
    assert.ok(lista.filter(s => s.rotulos.includes(rotulo)).length <= 1, rotulo)
  }
  // RÁPIDA vem da receita (rapida: true), nao do placar: quem leva o rotulo tem que ser uma receita rapida.
  // No almoco o "Macarrão com atum" empata de perto com a variacao do padrao ("Almoço com atum em lata")
  // e a regra de uma por alimento principal fica com a de menor score, que muda a cada ajuste de macro
  // do catalogo - por isso a presenca do rotulo se confere no cafe, onde nao ha esse empate.
  const rapida = nome => MODELOS_REFEICAO.find(m => m.nome === nome)?.rapida === true
  for (const s of lista.filter(x => x.rotulos.includes('RÁPIDA'))) assert.ok(rapida(s.nome), s.nome)
  const cafe = pedir('Café da manhã', CAFE).sugestoes.filter(s => s.rotulos.includes('RÁPIDA'))
  assert.ok(cafe.length > 0, 'o cafe tem receita rapida entre as opcoes')
  for (const s of cafe) assert.ok(rapida(s.nome), s.nome)
})

test('uma sugestao por alimento principal: tres receitas de frango nao sao tres opcoes', () => {
  const lista = pedir('Almoço', ALMOCO).sugestoes
  const principais = lista.map(s => s.principal)
  assert.equal(new Set(principais).size, principais.length)
})

test('paginacao: determinista, sem repetir entre paginas, e volta pra primeira no fim', () => {
  const todas = pedir('Almoço', ALMOCO).sugestoes.map(s => s.id)
  const pag = n => sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: ALMOCO }, alimentos, porPagina: 4, pagina: n })
  const p0 = pag(0)
  assert.equal(p0.paginas, Math.ceil(todas.length / 4))
  const juntas = Array.from({ length: p0.paginas }, (_, n) => pag(n).sugestoes.map(s => s.id)).flat()
  assert.deepEqual(juntas, todas)
  assert.equal(pag(p0.paginas).pagina, 0, 'passou da ultima: volta pra primeira')
  assert.deepEqual(pag(0), pag(0))
  assert.equal(pag(-1).pagina, p0.paginas - 1)
  // rotulo nao muda de dono quando vira a pagina
  assert.deepEqual(pag(0).sugestoes[0].rotulos, pedir('Almoço', ALMOCO).sugestoes[0].rotulos)
})

test('carbo travado: toda sugestao com carbo a menos de 5 g do padrao', () => {
  for (const [nome, itens] of [['Almoço', ALMOCO], ['Café da manhã', CAFE], ['Lanche da manhã', LANCHE], ['Pré-treino', PRE]]) {
    const alvo = macrosDe_(itens)
    const lista = pedir(nome, itens, { travaCarbo: true }).sugestoes
    assert.ok(lista.length >= 2, `${nome}: so ${lista.length}`)
    for (const s of lista) assert.ok(Math.abs(s.macros.carb - alvo.carb) <= 5, `${nome} / ${s.nome}: ${s.macros.carb.toFixed(1)} g x ${alvo.carb.toFixed(1)} g`)
  }
})

test('restricao a lactose: nenhuma sugestao com laticinio marcado', () => {
  const conflita = id => temConflito(id, ['lactose'])
  const sem = pedir('Café da manhã', CAFE, { conflita })
  assert.ok(sem.sugestoes.length > 0)
  for (const s of sem.sugestoes) {
    for (const i of s.itens) assert.ok(!conflita(i.alimentoId), `${s.nome} traz ${i.alimentoId}`)
  }
  // e sem a restricao os laticinios aparecem (o filtro esta fazendo algo)
  const com = pedir('Café da manhã', CAFE).sugestoes
  assert.ok(com.some(s => s.itens.some(i => conflita(i.alimentoId))))
})

test('restricao a ovo tira tambem as variacoes que trocam por ovo', () => {
  const conflita = id => temConflito(id, ['ovo'])
  for (const s of pedir('Café da manhã', CAFE, { conflita }).sugestoes) {
    for (const i of s.itens) assert.ok(!conflita(i.alimentoId), `${s.nome} traz ${i.alimentoId}`)
  }
})

test('jaTem: o que a pessoa ja guardou nao volta (sem acento nem caixa)', () => {
  const antes = pedir('Almoço', ALMOCO).sugestoes
  const nome = antes[0].nome
  const depois = pedir('Almoço', ALMOCO, { jaTem: [nome.toUpperCase()] }).sugestoes
  assert.ok(!depois.some(s => s.nome === nome))
  assert.equal(depois.length, antes.length - 1)
})

test('recentes: comer o alimento nos ultimos dias empurra a sugestao pra baixo', () => {
  const base = pedir('Almoço', ALMOCO).sugestoes
  const primeira = base[0]
  const depois = pedir('Almoço', ALMOCO, { recentes: new Set([primeira.principal]) }).sugestoes
  assert.notEqual(depois[0].id, primeira.id)
  assert.ok(depois.some(s => s.id === primeira.id), 'continua na lista, so desce')
})

test('favorito sobe: a sugestao com alimento favorito ganha 0,2 de bonus', () => {
  const base = pedir('Almoço', ALMOCO).sugestoes
  const alvo = base.find(s => s.origem === 'modelo' && s.id !== base[0].id)
  const fav = new Map(alimentos)
  for (const i of alvo.itens) fav.set(i.alimentoId, { ...alimentos.get(i.alimentoId), favorito: true })
  const depois = sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: ALMOCO }, alimentos: fav, porPagina: 50 }).sugestoes
  assert.ok(Math.abs(depois.find(s => s.id === alvo.id).score - (alvo.score - 0.2)) < 1e-9)
})

test('variacoes: a mesma refeicao com outra proteina, sem inventar prato esquisito', () => {
  const almoco = pedir('Almoço', ALMOCO).sugestoes.filter(s => s.origem === 'variacao')
  assert.ok(almoco.length > 0)
  for (const s of almoco) {
    assert.ok(s.nome.startsWith('Almoço com '), s.nome)
    assert.ok(!/bacon|linguiça|presunto|peru|codorna|clara|coração|fígado/i.test(s.nome), s.nome)
    assert.ok(!/frango/i.test(s.nome), `${s.nome}: troca frango por frango nao e variacao`)
  }
  // no cafe da manha, nada de peixe ou carne vermelha no lugar do ovo
  for (const s of pedir('Café da manhã', CAFE).sugestoes.filter(s => s.origem === 'variacao')) {
    assert.ok(!/salmão|tilápia|patinho|alcatra|contrafilé|camarão|sardinha/i.test(s.nome), s.nome)
  }
})

test('variacao de carbo respeita o tipo: pre-treino nao ganha farinha de mandioca', () => {
  for (const s of pedir('Pré-treino', PRE).sugestoes.filter(s => s.origem === 'variacao')) {
    assert.ok(!/farinha|pipoca|baroa|quinoa|macarr/i.test(s.nome), s.nome)
  }
})

test('modelo que sobra sem a receita completa nao entra: arroz e feijao nao somem do prato', () => {
  for (const [nome, itens] of [['Almoço', ALMOCO], ['Jantar', ALMOCO], ['Café da manhã', CAFE]]) {
    for (const s of pedir(nome, itens).sugestoes.filter(s => s.origem === 'modelo')) {
      const m = MODELOS_REFEICAO.find(x => `mod:${x.id}` === s.id)
      for (const slot of m.slots) assert.ok(s.itens.some(i => i.alimentoId === slot.alimento), `${s.nome} perdeu ${slot.alimento}`)
    }
  }
})

test('catalogo sem um alimento do modelo: o modelo some da lista em vez de quebrar', () => {
  const sem = new Map(alimentos)
  sem.delete('al_tilapia-grelhada')
  const nomes = sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: ALMOCO }, alimentos: sem, porPagina: 50 }).sugestoes.map(s => s.nome)
  assert.ok(!nomes.includes('Batata-doce, tilápia e legumes'))
  assert.ok(nomes.length >= 3)
})

test('refeicao sem padrao e sem alvo nao sugere nada; com alvo da meta do dia, sugere', () => {
  assert.deepEqual(sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: [] }, alimentos }), { sugestoes: [], pagina: 0, paginas: 1, total: 0 })
  const alvo = alvoDaRefeicao([], alimentos, { metaDia: { kcal: 2400, prot: 150, carb: 260, gord: 75 }, refeicoes: 4 })
  const r = sugerirOpcoes({ refeicao: { nome: 'Almoço', itens: [] }, alimentos, alvo })
  assert.ok(r.sugestoes.length >= 3)
})

test('pos-treino usa os modelos de lanche', () => {
  const r = pedir('Pós-treino', LANCHE)
  assert.ok(r.sugestoes.length > 0)
})

/* ---------- igualar ao padrao ---------- */

test('papelDaCategoria: o papel de cada categoria na hora de refazer as porcoes', () => {
  assert.equal(papelDaCategoria('Proteínas'), 'proteina')
  assert.equal(papelDaCategoria('Suplementos'), 'proteina')
  assert.equal(papelDaCategoria('Carboidratos'), 'carbo')
  assert.equal(papelDaCategoria('Frutas'), 'carbo')
  assert.equal(papelDaCategoria('Gorduras'), 'gordura')
  assert.equal(papelDaCategoria('Verduras e legumes'), 'fixo')
  assert.equal(papelDaCategoria('Categoria inventada'), 'fixo')
})

test('igualarAoPadrao: a opcao pequena cresce ate o tamanho do padrao, e a proporcao entre os carbos fica', () => {
  const pequena = [it('arroz-branco-cozido', 60), it('feijao-carioca-cozido', 30), it('peito-de-frango-grelhado', 80), it('alface', 40)]
  const alvo = alvoDaRefeicao(ALMOCO, alimentos)
  const igual = igualarAoPadrao(pequena, alvo, alimentos)
  const m = macrosDe_(igual)
  assert.ok(Math.abs(m.kcal - alvo.kcal) / alvo.kcal < 0.12, `${Math.round(m.kcal)} x ${Math.round(alvo.kcal)}`)
  assert.ok(igual.find(i => i.alimentoId === 'al_alface').gramas === 40, 'verdura (fixo) nao muda')
  const arroz = igual.find(i => i.alimentoId === 'al_arroz-branco-cozido').gramas
  const feijao = igual.find(i => i.alimentoId === 'al_feijao-carioca-cozido').gramas
  assert.ok(arroz > 60 && feijao > 30)
})

test('igualarAoPadrao: com carbo travado o carbo bate o do padrao, e item desconhecido some sem quebrar', () => {
  const alvo = alvoDaRefeicao(ALMOCO, alimentos)
  const igual = igualarAoPadrao([it('macarrao-cozido', 80), it('carne-moida-acem-refogada', 90), { alimentoId: 'sumiu', qtd: 1, medida: 'g', gramas: 10 }], alvo, alimentos, true)
  assert.ok(!igual.some(i => i.alimentoId === 'sumiu'))
  assert.ok(Math.abs(macrosDe_(igual).carb - alvo.carb) <= 5)
  const vazio = igualarAoPadrao([{ alimentoId: 'sumiu', qtd: 1, medida: 'g', gramas: 10 }], alvo, alimentos)
  assert.equal(vazio.length, 1, 'sem nada reconhecivel devolve como veio')
})

test('dietas prontas: todo alimento do padrao e das opcoes existe no catalogo, com porcao e sem nome repetido', () => {
  for (const d of DIETAS_PRONTAS) {
    for (const r of d.refeicoes) {
      for (const it of [...r.itens, ...(r.opcoes ?? []).flatMap(o => o.itens)]) {
        assert.ok(alimentos.has(it.alimentoId), `${d.id} / ${r.nome}: ${it.alimentoId} nao existe`)
        assert.ok(it.gramas > 0 && it.qtd > 0, `${d.id} / ${r.nome}: ${it.alimentoId} sem porcao`)
      }
      const nomes = (r.opcoes ?? []).map(o => o.nome)
      assert.equal(new Set(nomes).size, nomes.length, `${d.id} / ${r.nome}: opcao com nome repetido`)
    }
  }
})

test('dieta do Hibrido: as opcoes que eram texto agora sao opcoes, e nenhuma nota ficou repetindo "Opção 2"', () => {
  const h = DIETAS_PRONTAS.find(d => d.id === 'dieta-hibrido')
  const por = Object.fromEntries(h.refeicoes.map(r => [r.nome, r]))
  assert.equal(por['Café da manhã'].opcoes.length, 1)
  assert.equal(por['Almoço'].opcoes.length, 2)
  assert.equal(por['Janta'].opcoes.length, 1)
  for (const r of h.refeicoes) assert.ok(!/Opção [23]:/.test(r.nota ?? ''), r.nome)
})
