import type { MarcaDieta } from '../db/types'
import { maisDias } from './cartao.ts'
import { balancoDaSemana, type BalancoSemana } from './balanco.ts'
import { ALVO_DIA, idDaMarca } from './opcoes.ts'

/**
 * A semana da dieta (segunda a domingo, a mesma regua do resto do app): as sete
 * barras do cartao Semana e as contas que ficam embaixo delas. Puro - testado sem
 * banco.
 *
 * A regra que sustenta tudo: dia sem registro NAO e 0 kcal. Ele aparece
 * hachurado ("sem registro") e fica de fora da media e do saldo. Contar zero
 * mostraria um deficit gigante de quem so esqueceu de anotar, e o app passaria
 * a premiar o esquecimento.
 */

export interface TotaisDoDia {
  kcal: number
  prot: number
  /** Quantos lancamentos o dia tem. Zero = dia em branco. */
  registros: number
}

export interface DiaDaSemana {
  data: string
  quando: 'passado' | 'hoje' | 'futuro'
  kcal: number
  prot: number
  registrado: boolean
  /** A pessoa disse "fechei o dia": registrou tudo. */
  fechado: boolean
  /** Meta do dia: a da epoca em que foi fechado, senao a de agora. */
  meta: number
  /** Entra no saldo e na media: dia que ja acabou com registro, ou o de hoje depois de fechado. */
  conta: boolean
}

export interface SemanaDieta {
  dias: DiaDaSemana[]
  balanco: BalancoSemana
  /** Dias que ja passaram sem nada anotado. Hoje em andamento nao e "sem registro". */
  diasSemRegistro: number
  diasFechados: number
  /** Media por dia, so dos dias que contam. null enquanto nao tem nenhum. */
  mediaKcal: number | null
  mediaProt: number | null
}

export interface EntradaSemana {
  /** Segunda-feira da semana. */
  segunda: string
  hoje: string
  porDia: Map<string, TotaisDoDia>
  marcas: MarcaDieta[]
  metaKcal: number
  /** Gasto diario estimado: a referencia do saldo. */
  gasto: number
}

/** A marca de "dia fechado" de uma data, se existir. */
export function marcaDoDia(marcas: MarcaDieta[], data: string): MarcaDieta | undefined {
  const id = idDaMarca(data, ALVO_DIA)
  return marcas.find(m => m.id === id && m.estado === 'fechado')
}

export function semanaDaDieta(e: EntradaSemana): SemanaDieta {
  const dias: DiaDaSemana[] = Array.from({ length: 7 }, (_, i) => {
    const data = maisDias(e.segunda, i)
    const t = e.porDia.get(data)
    const marca = marcaDoDia(e.marcas, data)
    const quando = data < e.hoje ? 'passado' : data === e.hoje ? 'hoje' : 'futuro'
    const registrado = (t?.registros ?? 0) > 0
    const fechado = !!marca
    return {
      data, quando,
      kcal: registrado ? t!.kcal : 0,
      prot: registrado ? t!.prot : 0,
      registrado, fechado,
      // a meta de quando o dia foi fechado: mudar a meta depois nao reescreve a semana
      meta: marca?.metaKcal ?? e.metaKcal,
      conta: registrado && (quando === 'passado' || (quando === 'hoje' && fechado)),
    }
  })

  const contados = dias.filter(d => d.conta)
  const media = (f: (d: DiaDaSemana) => number) =>
    contados.length ? contados.reduce((t, d) => t + f(d), 0) / contados.length : null

  return {
    dias,
    balanco: balancoDaSemana(
      dias.filter(d => d.quando !== 'futuro').map(d => ({ data: d.data, kcal: d.kcal, registrado: d.conta })),
      e.gasto,
    ),
    diasSemRegistro: dias.filter(d => d.quando === 'passado' && !d.registrado).length,
    diasFechados: dias.filter(d => d.fechado).length,
    mediaKcal: media(d => d.kcal),
    mediaProt: media(d => d.prot),
  }
}

/** Nome curto do dia da semana pra legenda das barras: S T Q Q S S D. */
export const INICIAL_DIA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const

/** Altura de uma barra (0 a 1): o maior entre o comido, a meta e o gasto fecha a escala. */
export function alturaDaBarra(valor: number, teto: number): number {
  if (!(teto > 0) || !(valor > 0)) return 0
  return Math.min(1, valor / teto)
}
