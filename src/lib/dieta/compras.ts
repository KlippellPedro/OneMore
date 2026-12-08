import type { Alimento, PlanoRefeicao } from '../../db/types'
import { equivalentes, type Substituto } from './substituicoes.ts'
import { opcaoDoDia } from './opcoes.ts'
import { maisDias } from '../social/cartao.ts'
import { n0, n1 } from '../app/format.ts'

/**
 * Transforma o cardapio do plano numa lista de mercado: junta o mesmo alimento
 * de todas as refeicoes, multiplica pelos dias e traz as trocas de cada item -
 * o que interessa no corredor do mercado e "se não tiver, levo o que?".
 */

/** Ordem de corredor, nao ordem de macro: hortifruti, acougue, mercearia. */
const ORDEM_CATEGORIAS = [
  'Frutas', 'Verduras e legumes', 'Proteínas', 'Laticínios', 'Carboidratos',
  'Leguminosas', 'Gorduras', 'Molhos', 'Bebidas', 'Doces e lanches',
  'Fast food e salgados', 'Pratos prontos', 'Suplementos',
]

export interface ItemCompra {
  alimento: Alimento
  /** Quanto o cardapio usa por dia, somando todas as refeicoes. */
  gramasDia: number
  gramasTotal: number
  /** Em quais refeicoes ele aparece. */
  refeicoes: string[]
  /** Quantas unidades comprar, quando o alimento e contado na unidade. */
  unidades: number | null
  /** Equivalentes ja na quantidade total do periodo. */
  trocas: { nome: string; gramas: number; alimento: Alimento }[]
}

export interface GrupoCompra {
  categoria: string
  itens: ItemCompra[]
}

/** "1,2 kg" / "450 g" / "3,5 L" - quantidade de mercado, sem precisao falsa. */
export function pesoCompra(gramas: number, unidade: 'g' | 'ml') {
  if (gramas >= 1000) return `${n1(gramas / 1000)} ${unidade === 'ml' ? 'L' : 'kg'}`
  if (gramas >= 100) return `${n0(Math.round(gramas / 10) * 10)} ${unidade}`
  // abaixo de 20 g arredondar de 5 em 5 faz a conta do dia nao fechar com a do periodo
  if (gramas >= 20) return `${n0(Math.round(gramas / 5) * 5)} ${unidade}`
  return `${n0(gramas)} ${unidade}`
}

/** Medida do tipo "unidade", "unidade média"... - so essas dao pra contar no carrinho. */
function medidaUnidade(a: Alimento) {
  return a.medidas.find(m => m.nome.toLowerCase().startsWith('unidade')) ?? null
}

export function listaDeCompras(
  planos: PlanoRefeicao[],
  mapa: Map<string, Alimento>,
  pool: Alimento[],
  dias: number,
  opts: { priorizarCarbo?: boolean; trocasPorItem?: number; rodizioDesde?: string } = {},
): GrupoCompra[] {
  // gramas do periodo inteiro por alimento. Sem rodizio, o padrao de cada refeicao se repete todo dia;
  // com `rodizioDesde`, cada dia usa a opcao que vale nele (alternar, por dia da semana ou o padrao)
  const porAlimento = new Map<string, { gramas: number; refeicoes: string[] }>()
  const somar = (p: PlanoRefeicao, itens: PlanoRefeicao['itens'], vezes: number) => {
    for (const it of itens) {
      const atual = porAlimento.get(it.alimentoId) ?? { gramas: 0, refeicoes: [] }
      atual.gramas += it.gramas * vezes
      if (!atual.refeicoes.includes(p.nome)) atual.refeicoes.push(p.nome)
      porAlimento.set(it.alimentoId, atual)
    }
  }
  for (const p of planos) {
    if (opts.rodizioDesde) {
      for (let d = 0; d < dias; d++) somar(p, opcaoDoDia(p, maisDias(opts.rodizioDesde, d)).itens, 1)
    } else {
      somar(p, p.itens, dias)
    }
  }

  const itens: ItemCompra[] = []
  for (const [id, { gramas: gramasTotal, refeicoes }] of porAlimento) {
    const a = mapa.get(id)
    if (!a) continue
    const gramas = dias > 0 ? gramasTotal / dias : 0

    // as trocas saem de uma porcao de referencia e depois escalam pro periodo:
    // porcao gigante estoura o limite do calculo e nao acharia equivalente nenhum
    const ref = Math.min(gramas, 250)
    const escala = ref > 0 ? gramasTotal / ref : 0
    const eq = equivalentes(a, ref, pool, {
      priorizarCarbo: opts.priorizarCarbo, limite: opts.trocasPorItem ?? 3,
    })

    const md = medidaUnidade(a)
    itens.push({
      alimento: a,
      gramasDia: gramas,
      gramasTotal,
      refeicoes,
      unidades: md && md.gramas > 0 ? Math.ceil(gramasTotal / md.gramas) : null,
      trocas: eq.lista.map((s: Substituto) => ({
        nome: s.alimento.nome, alimento: s.alimento, gramas: s.gramas * escala,
      })),
    })
  }

  const grupos = new Map<string, ItemCompra[]>()
  for (const i of itens) {
    const c = i.alimento.categoria
    grupos.set(c, [...(grupos.get(c) ?? []), i])
  }

  return [...grupos.entries()]
    .map(([categoria, lista]) => ({
      categoria,
      itens: lista.sort((x, y) => x.alimento.nome.localeCompare(y.alimento.nome, 'pt-BR')),
    }))
    .sort((a, b) => {
      const ia = ORDEM_CATEGORIAS.indexOf(a.categoria)
      const ib = ORDEM_CATEGORIAS.indexOf(b.categoria)
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)
    })
}
