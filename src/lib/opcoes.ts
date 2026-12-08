import type { ItemRefeicao, MarcaDieta, RegistroDieta } from '../db/types'
import { semAcento } from './format.ts'
import { pendentesDoPlano } from './nutricao.ts'

/**
 * O diario alem do plano: o que foi comido fora dele, e o que a pessoa disse de
 * uma refeicao (pulei, comi outra coisa no lugar). Puro - os testes importam
 * direto, sem Dexie.
 */

/** Nome da "refeicao" dos lancamentos que nao entraram em refeicao nenhuma. */
export const REFEICAO_EXTRA = 'Fora do plano'

/** Alvo da marca do dia inteiro (ver MarcaDieta). */
export const ALVO_DIA = '_dia'

/**
 * Id da marca: o dia e a refeicao SEM acento e em minusculo. "Almoço" e "Almoco"
 * sao a mesma refeicao (mesma regra do mesmoTexto), entao tem que dar o mesmo id.
 */
export const idDaMarca = (data: string, alvo: string) =>
  `${data}|${alvo === ALVO_DIA ? ALVO_DIA : semAcento(alvo)}`

/** A marca de uma refeicao do dia, se a pessoa disse algo sobre ela. */
export function marcaDaRefeicao(marcas: MarcaDieta[], nome: string): MarcaDieta | undefined {
  const chave = semAcento(nome)
  return marcas.find(m => m.alvo !== ALVO_DIA && m.estado !== 'fechado' && semAcento(m.alvo) === chave)
}

/**
 * Itens do plano que ainda faltam comer. Refeicao pulada ou trocada por outra
 * coisa nao tem mais nada pendente: o plano dela ja foi resolvido.
 */
export function pendentesDaRefeicao(
  itens: ItemRefeicao[], registros: RegistroDieta[], marca?: MarcaDieta,
): ItemRefeicao[] {
  if (marca && (marca.estado === 'pulada' || marca.estado === 'trocada')) return []
  return pendentesDoPlano(itens, registros)
}

/**
 * O que ja foi resolvido pra efeito de lembrete: comida de verdade lancada, ou
 * marca de pulada/trocada. Mesma regra do service worker (public/lembretes-sw.js).
 */
export function refeicaoResolvida(nome: string, registros: RegistroDieta[], marcas: MarcaDieta[]): boolean {
  const chave = semAcento(nome)
  return registros.some(r => semAcento(r.refeicao) === chave) || !!marcaDaRefeicao(marcas, nome)
}

/**
 * Lancamentos que nao aparecem em nenhum cartao de refeicao do dia: os de
 * "Fora do plano" e os orfaos - refeicao que foi renomeada, apagada ou que veio
 * de outra dieta. Sem este filtro o orfao somava no total do dia e nao
 * aparecia em lugar nenhum.
 */
export function foraDasRefeicoes(registros: RegistroDieta[], nomesDoPlano: string[]): RegistroDieta[] {
  const nomes = new Set(nomesDoPlano.map(semAcento))
  return registros.filter(r => r.extra === true || !nomes.has(semAcento(r.refeicao)))
}

export interface GrupoDeLancamentos {
  /** Estavel entre desenhos: o id do grupo, ou o id do unico registro. */
  chave: string
  nome: string
  /** "23:10", quando a pessoa disse. */
  hora?: string
  registros: RegistroDieta[]
}

/**
 * Junta o que entrou junto ("acai + granola + leite condensado") num so item da
 * lista. Registro sem grupo (os de antes desta versao) fica sozinho. Em ordem
 * de quando foi lancado.
 */
export function agruparLancamentos(registros: RegistroDieta[]): GrupoDeLancamentos[] {
  const porChave = new Map<string, GrupoDeLancamentos>()
  for (const r of [...registros].sort((a, b) => a.ts - b.ts)) {
    const chave = r.grupo ?? r.id
    const g = porChave.get(chave)
    if (g) { g.registros.push(r); continue }
    porChave.set(chave, {
      chave, nome: r.grupoNome ?? r.alimentoNome ?? 'Alimento', hora: r.hora, registros: [r],
    })
  }
  return [...porChave.values()]
}

/** Id do registro rapido ("so sei as calorias"): nao existe alimento nenhum por tras. */
export const ALIMENTO_RAPIDO = 'rapido'

/** "23:10" valido (00:00 a 23:59); qualquer outra coisa vira undefined. */
export function horaValida(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim())
  if (!m) return undefined
  const h = Number(m[1])
  const min = Number(m[2])
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, '0')}:${m[2]}` : undefined
}
