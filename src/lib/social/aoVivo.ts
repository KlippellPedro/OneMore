import type { Sessao } from '../../db/types'
import { ordenarAmigos } from './ranking.ts'
import type { Cartao } from './cartao.ts'

/**
 * Presenca e treino ao vivo, a parte PURA: montar a "foto do momento" do treino
 * a partir da sessao, e escrever o estado dos amigos ("Treinando Pernas · 23
 * min · 8/18", "Online", "Visto ha 3 h"). Sem Dexie e sem rede, pra rodar em
 * node (aoVivo.test.mjs). O servidor valida o mesmo formato em
 * servidor/social.js (validarTreinoAoVivo) - os limites precisam bater.
 */

/** Os mesmos tetos do servidor: o que passar disso ele corta. */
export const MAX_EXERCICIOS_AO_VIVO = 25
export const MAX_SERIES_AO_VIVO = 15

export interface SerieAoVivo { carga: number; reps: number; feita: boolean }
export interface ExercicioAoVivo { nome: string; series: SerieAoVivo[] }

/** A foto do momento: o que o amigo ve acompanhando o treino. Sem nada de saude. */
export interface TreinoAoVivo {
  v: 1
  /** Nome da rotina, ate 60. */
  nome: string
  /** Inicio do treino em ms: o cronometro de quem acompanha anda sozinho a partir daqui. */
  inicio: number
  feitas: number
  total: number
  /** Indice do exercicio em andamento (o primeiro com serie por fazer); null = tudo feito. */
  atual: number | null
  exercicios: ExercicioAoVivo[]
}

/** O que a lista de amigos recebe: o resumo, sem os exercicios. */
export interface ResumoDoTreino { nome: string; inicio: number; feitas: number; total: number }

export interface PresencaAmigo {
  id: string
  estado: 'online' | 'treinando' | 'offline'
  /** Ultimo sinal (ISO). So vale pra quem esta offline. */
  visto: string | null
  treino?: ResumoDoTreino
}

/* ------------------------------------------------------------------ */
/* A FOTO DO MOMENTO                                                   */
/* ------------------------------------------------------------------ */

/**
 * Monta a foto do treino em andamento. Aquecimento fica de fora (nao conta pro
 * placar nem aparece). Os exercicios seguem a ordem em que aparecem na sessao,
 * e as series a ordem numerica delas. Exercicio sem nome conhecido vira
 * "Exercicio": o amigo nao precisa saber de ids.
 */
export function montarTreinoAoVivo(
  sessao: Pick<Sessao, 'nome' | 'inicio' | 'series'>,
  nomeDe: (exercicioId: string) => string | undefined,
): TreinoAoVivo {
  const ordem: string[] = []
  const grupos = new Map<string, Sessao['series']>()
  for (const s of sessao.series) {
    if (s.aquecimento) continue
    let g = grupos.get(s.exercicioId)
    if (!g) { g = []; grupos.set(s.exercicioId, g); ordem.push(s.exercicioId) }
    g.push(s)
  }

  let total = 0
  let feitas = 0
  const exercicios: ExercicioAoVivo[] = ordem.slice(0, MAX_EXERCICIOS_AO_VIVO).map(id => {
    const series = [...grupos.get(id)!].sort((a, b) => a.serie - b.serie)
    total += series.length
    feitas += series.filter(s => s.feito).length
    return {
      nome: nomeDe(id)?.trim() || 'Exercício',
      series: series.slice(0, MAX_SERIES_AO_VIVO).map(s => ({ carga: s.carga, reps: s.reps, feita: s.feito })),
    }
  })

  const atual = exercicios.findIndex(e => e.series.some(s => !s.feita))
  return {
    v: 1,
    nome: sessao.nome.trim().slice(0, 60) || 'Treino',
    inicio: sessao.inicio,
    feitas, total,
    atual: atual >= 0 ? atual : null,
    exercicios,
  }
}

/** 0 a 1; sem series ainda, 0. */
export const progressoDoTreino = (t: Pick<ResumoDoTreino, 'feitas' | 'total'>) =>
  t.total > 0 ? Math.min(1, Math.max(0, t.feitas / t.total)) : 0

/** Cronometro: 34:12, ou 1:02:05 passando de uma hora. */
export function cronometro(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const dois = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`
}

/** Carga e repeticoes de uma serie: "80x10"; carga zero (peso do corpo) fica so "x12". */
export const textoDaSerie = (s: Pick<SerieAoVivo, 'carga' | 'reps'>) => {
  const carga = Number.isInteger(s.carga) ? String(s.carga) : s.carga.toFixed(1).replace('.', ',')
  return s.carga > 0 ? `${carga}×${s.reps}` : `×${s.reps}`
}

/** Quantas series ainda faltam e o volume ja feito, pra frase "Terminou! 52 min · 9.340 kg". */
export function volumeFeito(t: Pick<TreinoAoVivo, 'exercicios'>): number {
  let v = 0
  for (const e of t.exercicios) for (const s of e.series) if (s.feita) v += s.carga * s.reps
  return Math.round(v * 10) / 10
}

/* ------------------------------------------------------------------ */
/* O ESTADO DOS AMIGOS                                                 */
/* ------------------------------------------------------------------ */

/** "23 min", "1 h", "1 h 05 min". */
export function minutosEmTexto(min: number): string {
  const m = Math.max(0, Math.floor(min))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${String(r).padStart(2, '0')} min` : `${h} h`
}

/** "ha 3 h" do sinal; null quando faz mais de um dia (ai quem fala e o cartao: "Treinou ontem"). */
export function vistoHa(visto: string | null, agora: number): string | null {
  if (!visto) return null
  const ms = agora - new Date(visto).getTime()
  if (!Number.isFinite(ms)) return null
  const min = Math.floor(ms / 60_000)
  if (min < 2) return 'agora há pouco'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  return null
}

/**
 * A linha de estado do amigo: "Treinando Pernas · 23 min · 8/18", "Online" ou
 * "Visto ha 3 h". null quando nao ha o que dizer (offline ha dias, ou
 * escondido) - a tela cai pra linha do cartao.
 */
export function descreverPresenca(p: PresencaAmigo | undefined, agora: number): string | null {
  if (!p) return null
  if (p.estado === 'treinando') {
    const t = p.treino
    if (!t) return 'Treinando agora'
    const min = Math.floor((agora - t.inicio) / 60_000)
    const partes = [`Treinando ${t.nome}`]
    if (min >= 0 && t.inicio > 0) partes.push(minutosEmTexto(min))
    if (t.total > 0) partes.push(`${t.feitas}/${t.total}`)
    return partes.join(' · ')
  }
  if (p.estado === 'online') return 'Online'
  const ha = vistoHa(p.visto, agora)
  return ha ? `Visto ${ha}` : null
}

const RANK_ESTADO = { treinando: 0, online: 1, offline: 2 } as const

/**
 * Treinando primeiro, depois online, depois quem foi visto mais recentemente.
 * Dentro de cada grupo (e entre quem nao tem sinal nenhum) vale a ordem de
 * sempre: quem treinou por ultimo, e o nome.
 */
export function ordenarComPresenca<T extends { id: string; cartao: Cartao | null }>(
  amigos: readonly T[], presenca: Readonly<Record<string, PresencaAmigo | undefined>>,
): T[] {
  const visto = (a: T) => {
    const v = presenca[a.id]?.visto
    const ms = v ? new Date(v).getTime() : 0
    return Number.isFinite(ms) ? ms : 0
  }
  const grupo = (a: T) => RANK_ESTADO[presenca[a.id]?.estado ?? 'offline']
  // sort e estavel: o que empata fica na ordem de ordenarAmigos
  return ordenarAmigos(amigos).sort((a, b) =>
    grupo(a) - grupo(b) || (grupo(a) === 2 ? visto(b) - visto(a) : 0))
}
