import type { MarcaDieta } from '../../db/types'
import { maisDias } from '../social/cartao.ts'
import { balancoDaSemana, type BalancoSemana } from './balanco.ts'
import { ALVO_DIA, idDaMarca } from './opcoes.ts'

/**
 * A semana da dieta (segunda a domingo, a mesma regua do resto do app): as sete
 * barras do cartao Semana e as contas que ficam embaixo delas. Puro - testado sem
 * banco.
 *
 * Dia com registro PARCIAL (passou, nao foi fechado e tem menos de 40% da meta) tambem
 * fica de fora: quem anotou so o almoco nao comeu 600 kcal no dia, e contar isso
 * mostraria um deficit falso. Fechar o dia e o jeito de dizer "foi isso mesmo".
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
  /** Dia que ja passou com registro, mas pouco e sem fechar: provavelmente nao anotou tudo. */
  parcial: boolean
}

/** Abaixo disso da meta, um dia que passou sem ser fechado e tratado como registro parcial. */
export const MINIMO_DO_DIA = 0.4

export interface SemanaDieta {
  dias: DiaDaSemana[]
  balanco: BalancoSemana
  /** Dias que ja passaram sem nada anotado. Hoje em andamento nao e "sem registro". */
  diasSemRegistro: number
  /** Dias com registro parcial, de fora da conta (ver DiaDaSemana.parcial). */
  diasParciais: number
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
    const meta = marca?.metaKcal ?? e.metaKcal
    const kcal = registrado ? t!.kcal : 0
    const pouco = !fechado && kcal < MINIMO_DO_DIA * meta
    return {
      data, quando,
      kcal,
      prot: registrado ? t!.prot : 0,
      registrado, fechado,
      // a meta de quando o dia foi fechado: mudar a meta depois nao reescreve a semana
      meta,
      conta: registrado && ((quando === 'passado' && !pouco) || (quando === 'hoje' && fechado)),
      parcial: registrado && quando === 'passado' && pouco,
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
    diasParciais: dias.filter(d => d.parcial).length,
    diasFechados: dias.filter(d => d.fechado).length,
    mediaKcal: media(d => d.kcal),
    mediaProt: media(d => d.prot),
  }
}

export interface Diluicao {
  /** O que passou da meta nos dias que contam, ja descontado o que ficou abaixo. */
  excesso: number
  /** Dias de hoje ate sabado que dividem o excesso. Domingo nao entra: a semana acaba. */
  dias: number
  /** Quanto sai da meta de cada um desses dias. */
  porDia: number
  /** A meta de hoje com a diluicao (nunca abaixo do piso). */
  metaDeHoje: number
  /** O teto de 15% ou o piso seguraram: o excesso nao cabe todo nos dias que sobraram. */
  limitada: boolean
}

/** O maximo que a diluicao tira de uma meta num dia: acima disso vira restricao, nao ajuste. */
export const TETO_DILUICAO = 0.15

/**
 * "Diluir na semana": o que passou da meta nos dias que ja foram (liquido do que ficou abaixo)
 * vira um pouco menos de meta nos dias que faltam, em vez de culpa. So sugestao - a meta que
 * vale pro XP e pro resto do app continua a mesma. Teto de 15% da meta por dia, nunca abaixo do
 * piso, e arredonda pra baixo de 10 em 10: o app nunca pede mais do que a conta pede.
 *
 * null quando nao ha o que diluir (excesso pequeno), quando a semana acabou (domingo) ou quando
 * a semana em tela nao e a de hoje. Ganhar massa e T1 ficam de fora na tela: aqui e so a conta.
 */
export function diluirNaSemana(s: SemanaDieta, metaKcal: number, piso: number): Diluicao | null {
  const i = s.dias.findIndex(d => d.quando === 'hoje')
  if (i < 0) return null
  const dias = 6 - i
  if (dias <= 0) return null
  const excesso = Math.max(0, s.dias
    .filter(d => d.quando === 'passado' && d.conta)
    .reduce((t, d) => t + (d.kcal - d.meta), 0))
  if (excesso < 50) return null
  const bruto = excesso / dias
  const pedido = Math.floor(Math.min(bruto, TETO_DILUICAO * metaKcal) / 10) * 10
  const metaDeHoje = Math.max(piso, metaKcal - pedido)
  const porDia = Math.max(0, metaKcal - metaDeHoje)
  if (porDia < 20) return null
  return { excesso: Math.round(excesso), dias, porDia, metaDeHoje, limitada: bruto > porDia + 10 }
}

/** Nome curto do dia da semana pra legenda das barras: S T Q Q S S D. */
export const INICIAL_DIA = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const

/** Altura de uma barra (0 a 1): o maior entre o comido, a meta e o gasto fecha a escala. */
export function alturaDaBarra(valor: number, teto: number): number {
  if (!(teto > 0) || !(valor > 0)) return 0
  return Math.min(1, valor / teto)
}
