import type { Alimento, ComposicaoPrato } from '../../db/types'
import { macrosDe } from './nutricao.ts'

/**
 * Prato/receita da pessoa: uns ingredientes que viram UM alimento ("Strogonoff da minha mae",
 * "Marmita de sempre"). As contas ficam aqui: soma os macros dos ingredientes e divide pelo
 * peso da receita pra chegar no "por 100 g" que o resto do app entende. O prato e um alimento
 * como outro qualquer depois de salvo - entra no plano, no diario e na lista de compras sem
 * nenhum tratamento especial.
 *
 * E uma FOTOGRAFIA: se um ingrediente mudar depois, o prato nao se mexe sozinho; editar o prato
 * recalcula. Quem pesa a panela pronta informa o `pesoPronto`: a comida perde ou ganha agua
 * cozinhando, e e esse peso (nao a soma crua) que a porcao do prato vai ter na balanca.
 */

export interface PratoCalculado {
  /** Por 100 g da receita pronta. */
  kcal: number
  prot: number
  carb: number
  gord: number
  fibra: number
  /** mg por 100 g. Ausente quando algum ingrediente nao informa sodio: um numero parcial enganaria. */
  sodio?: number
  /** Gramas da receita: o peso pronto, se informado, senao a soma dos ingredientes. */
  pesoBase: number
  /** A receita inteira. */
  total: { kcal: number; prot: number; carb: number; gord: number }
  /** Uma porcao, quando a receita rende 2 ou mais. */
  porPorcao?: { gramas: number; kcal: number; prot: number; carb: number; gord: number }
  /** Ingredientes que nao estao mais no catalogo: ficaram de fora da conta. */
  faltando: number
}

const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0

export function calcularPrato(comp: ComposicaoPrato, mapa: Map<string, Alimento>): PratoCalculado | null {
  let kcal = 0, prot = 0, carb = 0, gord = 0, fibra = 0, sodio = 0, soma = 0, faltando = 0
  let sodioCompleto = true
  for (const it of comp.itens) {
    const a = mapa.get(it.alimentoId)
    if (!a || !ok(it.gramas)) { if (!a) faltando++; continue }
    const m = macrosDe(a, it.gramas)
    kcal += m.kcal; prot += m.prot; carb += m.carb; gord += m.gord; fibra += m.fibra
    if (a.sodio == null) sodioCompleto = false
    else sodio += m.sodio
    soma += it.gramas
  }
  if (soma <= 0) return null
  const pesoBase = ok(comp.pesoPronto) ? comp.pesoPronto : soma
  const por100 = (v: number) => (v / pesoBase) * 100
  const saida: PratoCalculado = {
    kcal: por100(kcal), prot: por100(prot), carb: por100(carb), gord: por100(gord), fibra: por100(fibra),
    pesoBase, total: { kcal, prot, carb, gord }, faltando,
  }
  if (sodioCompleto) saida.sodio = por100(sodio)
  const n = comp.porcoes
  if (typeof n === 'number' && Number.isInteger(n) && n >= 2) {
    saida.porPorcao = { gramas: pesoBase / n, kcal: kcal / n, prot: prot / n, carb: carb / n, gord: gord / n }
  }
  return saida
}

const r1 = (v: number) => Math.round(v * 10) / 10

/**
 * O prato como Alimento pronto pra gravar: por 100 g, com a medida "porcao" (quando rende 2 ou
 * mais) e "receita inteira". `base` traz o que ja existe (id, favorito) quando e edicao.
 */
export function alimentoDoPrato(
  base: { id: string; nome: string; marca?: string; favorito?: boolean },
  comp: ComposicaoPrato,
  mapa: Map<string, Alimento>,
): Omit<Alimento, 'atualizadoEm'> | null {
  const c = calcularPrato(comp, mapa)
  if (!c || !base.nome.trim()) return null
  const medidas = []
  if (c.porPorcao) medidas.push({ nome: 'porção', gramas: Math.round(c.porPorcao.gramas) })
  medidas.push({ nome: 'receita inteira', gramas: Math.round(c.pesoBase) })
  return {
    id: base.id, nome: base.nome.trim(), marca: base.marca, categoria: 'Pratos prontos',
    kcal: Math.round(c.kcal), prot: r1(c.prot), carb: r1(c.carb), gord: r1(c.gord),
    fibra: c.fibra > 0 ? r1(c.fibra) : undefined,
    sodio: c.sodio === undefined ? undefined : Math.round(c.sodio),
    unidadeBase: 'g', medidas, custom: true, favorito: base.favorito,
    composicao: {
      itens: comp.itens.filter(i => ok(i.gramas)),
      pesoPronto: ok(comp.pesoPronto) ? comp.pesoPronto : undefined,
      porcoes: typeof comp.porcoes === 'number' && comp.porcoes >= 2 ? Math.round(comp.porcoes) : undefined,
    },
  }
}
