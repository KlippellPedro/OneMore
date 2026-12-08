import type { ItemRefeicao, ModoOpcoes, OpcaoRefeicao, RefeicaoSalva } from '../../db/types'

/**
 * Contas da dieta que nao dependem do banco: o retrato do plano pra copia
 * automatica e o texto do dia pra compartilhar. Puro - os testes importam
 * direto, sem Dexie.
 */

const num = (v: number) => Math.round(v).toLocaleString('pt-BR')
const qtd = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Copia das opcoes de uma refeicao (itens inclusos); sem opcoes devolve undefined, pra nem gravar o campo. */
export function copiarOpcoes(opcoes?: OpcaoRefeicao[]): OpcaoRefeicao[] | undefined {
  if (!opcoes?.length) return undefined
  return opcoes.map(o => ({
    ...o, itens: o.itens.map(it => ({ ...it })), ...(o.dias ? { dias: [...o.dias] } : {}),
  }))
}

/** O que da pra levar de uma refeicao pra outra (dieta salva, pacote, plano) sem perder as opcoes. */
export function extrasDaRefeicao(
  r: { opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes },
): { opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes } {
  const opcoes = copiarOpcoes(r.opcoes)
  const saida: { opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes } = {}
  if (opcoes) saida.opcoes = opcoes
  // modo so faz sentido com opcao; 'padrao' e o mesmo que nao ter
  if (opcoes && r.modo && r.modo !== 'padrao') saida.modo = r.modo
  return saida
}

/** As refeicoes do plano como ficam guardadas numa dieta salva: copia, sem id nem carimbo. */
export function retratoDoPlano(
  planos: {
    nome: string; horario: string; itens: ItemRefeicao[]; ordem: number
    opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes
  }[],
): RefeicaoSalva[] {
  return [...planos]
    .sort((a, b) => a.ordem - b.ordem)
    .map((p, i) => ({
      nome: p.nome, horario: p.horario, itens: p.itens.map(it => ({ ...it })), ordem: i,
      ...extrasDaRefeicao(p),
    }))
}

const itemCanonico = (i: ItemRefeicao) => ({ a: i.alimentoId, q: i.qtd, m: i.medida, g: i.gramas })

/**
 * Mesmo cardapio, refeicao por refeicao e item por item - o que decide se vale
 * tirar outra copia. As opcoes e o modo contam: sem isso um plano com opcoes
 * pareceria igual a uma dieta salva sem elas, nao tiraria copia, e o Desfazer
 * de "gerar cardapio" voltaria sem as opcoes que a pessoa montou.
 */
export function mesmoCardapio(a: RefeicaoSalva[], b: RefeicaoSalva[]): boolean {
  const canonico = (rs: RefeicaoSalva[]) => JSON.stringify(
    [...rs].sort((x, y) => x.ordem - y.ordem).map(r => ({
      nome: r.nome, horario: r.horario,
      itens: r.itens.map(itemCanonico),
      modo: r.opcoes?.length ? (r.modo ?? 'padrao') : 'padrao',
      opcoes: (r.opcoes ?? []).map(o => ({
        id: o.id, nome: o.nome, origem: o.origem, dias: o.dias ?? [], itens: o.itens.map(itemCanonico),
      })),
    })),
  )
  return canonico(a) === canonico(b)
}

export interface LinhaDoDia { nome: string; qtd: number; medida: string; kcal: number; carb: number }
export interface MacrosDia { kcal: number; prot: number; carb: number; gord: number }

/** Uma refeicao no texto do dia. `opcao`: a forma do rodizio que foi comida; `estado`: pulada ou trocada; `fora`: o que passou do plano. */
export interface RefeicaoDoDia {
  nome: string
  itens: LinhaDoDia[]
  opcao?: string
  estado?: 'pulada' | 'trocada'
  fora?: boolean
}

/**
 * O dia da dieta em texto, pra mandar pro nutricionista ou guardar. Carboidrato
 * vai em cada refeicao porque e o numero que quem conta carbo precisa ver. Marca o
 * que foi diferente do plano (opcao do rodizio, refeicao pulada ou trocada, o que foi
 * fora do plano) e se o dia foi fechado: quem le sabe se o que nao esta ali nao foi
 * comido ou so nao foi anotado.
 */
export function textoDoDia(d: {
  data: string
  refeicoes: RefeicaoDoDia[]
  total: MacrosDia
  metaKcal: number
  aguaMl?: number
  /** O dia foi fechado: a pessoa disse que anotou tudo. */
  fechado?: boolean
}): string {
  const linhas = [
    `Dieta - ${d.data}`,
    `${num(d.total.kcal)} kcal (meta ${num(d.metaKcal)}) - proteína ${num(d.total.prot)} g - carbo ${num(d.total.carb)} g - gordura ${num(d.total.gord)} g`,
  ]
  if (d.fechado) linhas.push('Dia fechado: tudo o que comi está anotado.')
  let fora = 0
  for (const r of d.refeicoes) {
    if (!r.itens.length && !r.estado) continue
    const kcal = r.itens.reduce((t, i) => t + i.kcal, 0)
    const carb = r.itens.reduce((t, i) => t + i.carb, 0)
    if (r.fora) fora += kcal
    const nome = r.opcao ? `${r.nome} (${r.opcao})` : r.nome
    if (!r.itens.length) {
      linhas.push('', `${nome} - ${r.estado === 'pulada' ? 'pulada' : 'trocada por outra coisa'}`)
      continue
    }
    const nota = r.estado === 'trocada' ? ', trocada por outra coisa' : ''
    linhas.push('', `${nome} - ${num(kcal)} kcal, ${num(carb)} g de carbo${nota}`)
    for (const i of r.itens) linhas.push(`- ${qtd(i.qtd)} ${i.medida} de ${i.nome}`)
  }
  if (fora > 0) linhas.push('', `Fora do plano: ${num(fora)} kcal`)
  if (d.aguaMl) linhas.push('', `Água: ${(d.aguaMl / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`)
  linhas.push('', 'Registrado no OneMore')
  return linhas.join('\n')
}
