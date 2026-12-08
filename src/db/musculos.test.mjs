import test from 'node:test'
import assert from 'node:assert/strict'
import { EXERCICIOS_SEED } from './seedExercicios.ts'
import { GRUPOS_MUSCULARES, NAO_E_MUSCULO } from './catalogoExercicios.ts'
import { seriesPorGrupo } from '../lib/treino/treino.ts'

/**
 * O cartao "Series por musculo" soma meia serie pra cada musculo secundario. Um
 * secundario errado aparece direto como volume errado na tela, entao o catalogo
 * e conferido aqui: a regra e "so entra o musculo que trabalha de verdade no
 * movimento" (Pelland et al. 2026), nao o que so estabiliza ou segura a barra.
 */
const porId = new Map(EXERCICIOS_SEED.map(e => [e.id, e]))
const MUSCULOS = new Set(GRUPOS_MUSCULARES.map(g => g.id))
const sec = id => porId.get(id)?.gruposSecundarios ?? []
const ex = id => {
  const e = porId.get(id)
  assert.ok(e, `exercicio ${id} nao existe no catalogo`)
  return e
}

test('todo secundario e um musculo de verdade, diferente do principal e sem repeticao', () => {
  const erros = []
  for (const e of EXERCICIOS_SEED) {
    const lista = e.gruposSecundarios ?? []
    for (const g of lista) {
      if (!MUSCULOS.has(g)) erros.push(`${e.nome}: "${g}" nao e musculo`)
      if (g === e.grupo) erros.push(`${e.nome}: ${g} e principal e secundario`)
    }
    if (new Set(lista).size !== lista.length) erros.push(`${e.nome}: secundario repetido (${lista.join(',')})`)
    // mais que 3 apoios e sinal de que estabilizador entrou na conta
    if (lista.length > 3) erros.push(`${e.nome}: ${lista.length} secundarios`)
  }
  assert.deepEqual(erros, [])
})

test('cardio e corpo inteiro nao sao musculo: nao entram como secundario', () => {
  for (const e of EXERCICIOS_SEED) {
    for (const g of NAO_E_MUSCULO) {
      assert.ok(!(e.gruposSecundarios ?? []).includes(g), `${e.nome} tem ${g} como secundario`)
    }
  }
})

test('empurrar trabalha o triceps e puxar trabalha o biceps (Pelland 2026, tabela 1)', () => {
  for (const id of ['supino-reto-com-barra', 'supino-reto-com-halteres', 'supino-na-maquina', 'flexao-de-braco']) {
    assert.ok(sec('ex_' + id).includes('triceps'), `${id} sem triceps`)
  }
  for (const id of ['supino-reto-com-barra', 'supino-na-maquina', 'flexao-de-braco']) {
    assert.ok(sec('ex_' + id).includes('ombro'), `${id} sem ombro (deltoide anterior)`)
  }
  for (const id of ['desenvolvimento-militar-com-barra', 'desenvolvimento-com-halteres']) {
    assert.ok(sec('ex_' + id).includes('triceps'), `${id} sem triceps`)
  }
  for (const id of ['puxada-frontal-na-polia', 'barra-fixa-pronada', 'remada-curvada-com-barra', 'remada-baixa-no-cabo', 'remada-unilateral-com-halter']) {
    assert.ok(sec('ex_' + id).includes('biceps'), `${id} sem biceps`)
  }
})

test('o agachamento fez crescer gluteo e adutores, nao o posterior de coxa (Plotkin 2023)', () => {
  assert.deepEqual(sec('ex_agachamento-livre'), ['gluteo', 'adutores'])
  for (const id of ['agachamento-livre', 'leg-press-horizontal', 'leg-press-45']) {
    assert.ok(!sec('ex_' + id).includes('posterior'), `${id} nao devia ter posterior`)
  }
  for (const id of ['elevacao-pelvica-hip-thrust', 'ponte-de-gluteo', 'elevacao-pelvica-na-maquina', 'elevacao-pelvica-no-smith']) {
    assert.deepEqual(sec('ex_' + id), [], `${id} nao devia ter secundario`)
  }
})

test('levantamento terra: principal posterior; dorsal e trapezio so seguram a barra', () => {
  const terra = ex('ex_levantamento-terra')
  assert.equal(terra.grupo, 'posterior')
  assert.deepEqual([...terra.gruposSecundarios].sort(), ['gluteo', 'lombar', 'quadriceps'])
  const sumo = ex('ex_terra-sumo')
  assert.equal(sumo.grupo, 'gluteo')
  assert.ok(!sumo.gruposSecundarios.includes('costas'))
})

test('estabilizador nao conta: lombar na remada, abdomen na flexao, ombro no encolhimento', () => {
  assert.ok(!sec('ex_remada-curvada-com-barra').includes('lombar'))
  assert.ok(!sec('ex_remada-curvada-com-halteres').includes('lombar'))
  assert.ok(!sec('ex_flexao-de-braco').includes('abdomen'))
  assert.deepEqual(sec('ex_encolhimento-com-barra'), [])
  assert.deepEqual(sec('ex_ab-wheel'), [])
})

test('antebraco: so onde o braquiorradial e motor (martelo e inversa), nao na rosca reta', () => {
  for (const id of ['rosca-martelo', 'rosca-inversa', 'rosca-inversa-com-halteres', 'rosca-martelo-na-corda']) {
    assert.ok(sec('ex_' + id).includes('antebraco'), `${id} devia ter antebraco`)
  }
  for (const id of ['rosca-direta-com-barra', 'rosca-direta-com-halteres', 'rosca-alternada-com-halteres']) {
    assert.ok(!sec('ex_' + id).includes('antebraco'), `${id} nao devia ter antebraco`)
  }
})

test('com o catalogo de verdade: 5 series de rosca + 5 de remada = 7,5 de biceps (exemplo do artigo)', () => {
  const rotinas = [{
    dias: [1],
    itens: [
      { exercicioId: 'ex_rosca-direta-com-barra', series: 5 },
      { exercicioId: 'ex_remada-curvada-com-barra', series: 5 },
    ],
  }]
  const musculosDe = id => {
    const e = porId.get(id)
    return e ? { principal: e.grupo, secundarios: e.gruposSecundarios } : undefined
  }
  const so = Object.fromEntries(seriesPorGrupo(rotinas, musculosDe).map(l => [l.grupo, l.series]))
  const com = Object.fromEntries(seriesPorGrupo(rotinas, musculosDe, { secundarios: true }).map(l => [l.grupo, l.series]))
  assert.equal(so.biceps, 5)
  assert.equal(com.biceps, 7.5)
  assert.equal(com.costas, 5)
})
