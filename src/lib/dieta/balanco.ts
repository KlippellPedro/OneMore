import type { Perfil } from '../../db/types'
import { maisDias } from '../social/cartao.ts'
import { n0, n1 } from '../app/format.ts'

/**
 * O quanto o dia (e a semana) ficou do que precisava: as contas por tras do
 * cartao de impacto depois de lancar algo fora do plano. Puro - testado sem
 * banco. A regra de cada frase mora aqui, nao na tela, pra ficar a mesma em
 * todo lugar que mostrar o numero.
 *
 * Duas linhas de comparacao, de proposito: a META (que ja tem o deficit embutido)
 * e o GASTO do corpo. Passar da meta nao e o mesmo que engordar - o corpo so
 * ganha se passar do gasto, e a semana e o que decide.
 */

/** 1 kg de gordura corporal ~ 7.700 kcal. Estimativa, sempre mostrada com "≈". */
export const KCAL_POR_KG = 7700

export interface DiaDeKcal {
  data: string
  kcal: number
  /** false = a pessoa nao registrou nada nesse dia: nao entra na conta (nao e 0 kcal). */
  registrado: boolean
}

export interface BalancoSemana {
  /** Soma de (gasto - comido) so dos dias com registro. Positivo = deficit. */
  saldo: number
  diasComRegistro: number
  diasSemRegistro: number
  /** Quilos estimados pelo saldo (positivo = perdeu). */
  kg: number
}

/**
 * Saldo da semana. Dia sem registro NAO entra como 0 kcal: contar zero
 * mostraria um deficit enorme de quem so esqueceu de anotar - e o app passaria a
 * premiar o esquecimento.
 */
export function balancoDaSemana(dias: DiaDeKcal[], gasto: number): BalancoSemana {
  const com = dias.filter(d => d.registrado)
  const saldo = com.reduce((t, d) => t + (gasto - d.kcal), 0)
  return {
    saldo, diasComRegistro: com.length, diasSemRegistro: dias.length - com.length,
    kg: saldo / KCAL_POR_KG,
  }
}

/** Os dias da semana de `data` (segunda a `data`), do mais velho pro mais novo. */
export function diasDaSemanaAte(segunda: string, data: string): string[] {
  const dias: string[] = []
  for (let d = segunda; d <= data && dias.length < 7; d = maisDias(d, 1)) dias.push(d)
  return dias
}

export type ObjetivoDieta = Perfil['objetivo']

export interface EntradaImpacto {
  /** O que acabou de entrar (kcal e carboidrato). */
  adicionado: { kcal: number; carb: number }
  /** Total do dia JA com o que entrou. */
  totalDoDia: number
  meta: number
  gasto: number
  objetivo: ObjetivoDieta
  semana: BalancoSemana
  /** Pra quem conta carbo, o carbo vem antes da caloria no texto. */
  carboPrimeiro?: boolean
}

export interface Impacto {
  titulo: string
  linhas: string[]
  /** Quanto passou da meta (>0) ou faltou (<0). */
  difMeta: number
  /** Quanto passou do gasto (>0) ou ficou abaixo (<0). */
  difGasto: number
}

const kg = (v: number) => n1(Math.abs(v))

/** O texto do cartao de impacto. Ver as regras de 6.4 em docs/planos/2026-12-08-dieta.md. */
export function impactoDoLancamento(e: EntradaImpacto): Impacto {
  const difMeta = e.totalDoDia - e.meta
  const difGasto = e.totalDoDia - e.gasto

  const titulo = e.carboPrimeiro
    ? `${n0(e.adicionado.carb)} g de carbo · ${n0(e.adicionado.kcal)} kcal`
    : `${n0(e.adicionado.kcal)} kcal · ${n0(e.adicionado.carb)} g de carbo`

  const linhas: string[] = []
  linhas.push(
    `Hoje: ${n0(e.totalDoDia)} de ${n0(e.meta)} kcal` +
    (Math.abs(difMeta) < 25 ? ' - na meta.' : difMeta > 0 ? ` - ${n0(difMeta)} acima da meta.` : ` - faltam ${n0(-difMeta)}.`),
  )

  if (e.objetivo === 'bulking') {
    // ganhar massa e o inverso: o que pesa e ficar abaixo do gasto
    if (difGasto >= 0) linhas.push(`Já passou do seu gasto (${n0(e.gasto)}) em ${n0(difGasto)} kcal: o superávit de hoje está feito.`)
    else linhas.push(`Ainda ${n0(-difGasto)} kcal abaixo do seu gasto (${n0(e.gasto)}): falta isso pro dia ter superávit.`)
  } else if (difGasto <= 0) {
    // perder ou manter: abaixo do gasto = o corpo ainda usou reserva
    linhas.push(
      e.objetivo === 'cutting' && difMeta > 0
        ? `Ainda ${n0(-difGasto)} kcal abaixo do seu gasto (${n0(e.gasto)}): hoje não teve ganho, o déficit só foi menor.`
        : `${n0(-difGasto)} kcal abaixo do seu gasto (${n0(e.gasto)}).`,
    )
  } else {
    linhas.push(`Passou do seu gasto (${n0(e.gasto)}) em ${n0(difGasto)} kcal. Um dia assim pesa pouco: o que decide é a semana.`)
  }

  const s = e.semana
  if (s.diasComRegistro > 0) {
    const sinal = s.saldo >= 0 ? 'déficit' : 'superávit'
    const semReg = s.diasSemRegistro > 0
      ? `, com ${s.diasSemRegistro} ${s.diasSemRegistro === 1 ? 'dia' : 'dias'} sem registro`
      : ''
    // saldo pequeno vira "perto de 0 kg": "−0,0 kg" nao diz nada e parece erro
    const emKg = Math.abs(s.kg) < 0.05 ? '≈ 0 kg' : `≈ ${s.saldo >= 0 ? '−' : '+'}${kg(s.kg)} kg`
    linhas.push(`Semana: ${sinal} de ${n0(Math.abs(s.saldo))} kcal até agora (${emKg})${semReg}.`)
  }

  return { titulo, linhas, difMeta, difGasto }
}
