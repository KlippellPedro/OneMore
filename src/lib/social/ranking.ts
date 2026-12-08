import { quandoFoi, treinosNaSemana, type Cartao } from './cartao.ts'
import { maisDias } from '../app/datas.ts'
import type { Amigo } from './amigos.ts'

/**
 * A parte PURA do social: ranking da semana, feed de atividade e a linha de
 * estado de cada amigo. Tudo sai do Cartao (lib/social/cartao.ts) e de "hoje" de quem
 * le, sem Dexie nem rede - por isso roda em node, em ranking.test.mjs.
 *
 * O cartao pode ter dias de atraso (o amigo nao abriu o app), entao tudo aqui
 * e contado por quem LE, igual treinosNaSemana.
 */

/** Alguem que aparece no social: o amigo, ou a propria pessoa (com o cartao montado aqui). */
export interface Pessoa {
  id: string
  nome: string
  foto?: string
  cartao: Cartao | null
}

/** O amigo, no formato que o ranking e o feed leem (o nome e a foto vem do cartao dele). */
export const pessoaDoAmigo = (a: Pick<Amigo, 'id' | 'cartao'>): Pessoa => ({
  id: a.id, nome: a.cartao?.nome ?? 'Amigo', ...(a.cartao?.foto ? { foto: a.cartao.foto } : {}), cartao: a.cartao,
})

/**
 * A sequencia que vale hoje. Mesma regra de streakVivo (lib/xp/xp.ts): ativo hoje
 * ou ontem, ainda esta viva; mais que isso, ja quebrou. Repetida aqui so porque
 * xp.ts puxa o banco e este modulo precisa rodar sem ele.
 */
export function streakDoCartao(c: Pick<Cartao, 'streak' | 'ultimoDiaAtivo'>, hoje: string): number {
  if (!c.ultimoDiaAtivo || c.streak <= 0) return 0
  return c.ultimoDiaAtivo >= maisDias(hoje, -1) ? c.streak : 0
}

/* ------------------------------------------------------------------ */
/* RANKING DA SEMANA                                                   */
/* ------------------------------------------------------------------ */

export interface LinhaRanking {
  id: string
  nome: string
  foto?: string
  treinos: number
  /** Meta de treinos por semana da pessoa (0 = sem meta). */
  meta: number
  streak: number
  voce: boolean
  /** Posicao com empate: mesmo numero de treinos e mesma sequencia dividem a posicao (1, 1, 3). */
  pos: number
}

/**
 * Voce e os amigos, do que mais treinou na semana (segunda a hoje) pro que
 * menos. Desempate pela sequencia; depois voce primeiro, depois o nome. Amigo
 * que ainda nao mandou cartao fica de fora (nao ha o que comparar); voce sempre
 * aparece, mesmo com zero.
 */
export function rankingDaSemana(eu: Pessoa, amigos: readonly Pessoa[], hoje: string): LinhaRanking[] {
  const gente = [{ p: eu, voce: true }, ...amigos.filter(a => a.cartao).map(p => ({ p, voce: false }))]
  const linhas = gente.map(({ p, voce }) => ({
    id: p.id,
    nome: p.cartao?.nome || p.nome,
    ...(p.foto ? { foto: p.foto } : {}),
    treinos: p.cartao ? treinosNaSemana(p.cartao, hoje) : 0,
    meta: p.cartao?.metaSemana ?? 0,
    streak: p.cartao ? streakDoCartao(p.cartao, hoje) : 0,
    voce,
    pos: 0,
  }))

  linhas.sort((a, b) =>
    b.treinos - a.treinos
    || b.streak - a.streak
    || Number(b.voce) - Number(a.voce)
    || a.nome.localeCompare(b.nome, 'pt-BR'))

  linhas.forEach((l, i) => {
    const ant = linhas[i - 1]
    l.pos = ant && ant.treinos === l.treinos && ant.streak === l.streak ? ant.pos : i + 1
  })
  return linhas
}

export type Medalha = 'ouro' | 'prata' | 'bronze'

/** Medalha pros 3 primeiros - e so pra quem treinou: ninguem ganha ouro com zero treino. */
export function medalhaDe(l: Pick<LinhaRanking, 'pos' | 'treinos'>): Medalha | null {
  if (l.treinos <= 0 || l.pos > 3) return null
  return (['ouro', 'prata', 'bronze'] as const)[l.pos - 1]
}

/**
 * O recorte do ranking pro hub: os 3 primeiros mais voce, se voce ficou de fora
 * (voce nunca some). `todos` e a lista inteira, pra janela "ver tudo".
 */
export function topDoRanking(todos: readonly LinhaRanking[], n = 3): LinhaRanking[] {
  const top = todos.slice(0, n)
  const eu = todos.find(l => l.voce)
  return eu && !top.includes(eu) ? [...top, eu] : top
}

/* ------------------------------------------------------------------ */
/* LINHA DE ESTADO E ORDEM DOS AMIGOS                                  */
/* ------------------------------------------------------------------ */

/** O que o cartao diz do amigo, numa linha: "Treinou ontem · Costas". */
export function linhaDeEstado(c: Cartao | null, hoje: string): string {
  if (!c) return 'Ainda sem cartão'
  const ultimo = c.ultimos[0]
  if (!ultimo) return 'Ainda sem treinos'
  const quando = quandoFoi(ultimo.dia, hoje)
  // "hoje", "ontem", "há 3 dias" leem bem; uma data (12/11) pede o "em"
  return `Treinou ${/^\d/.test(quando) ? `em ${quando}` : quando} · ${ultimo.nome}`
}

/** Quem treinou mais recentemente primeiro; quem nao tem treino nem cartao, no fim; depois o nome. */
export function ordenarAmigos<T extends { cartao: Cartao | null }>(
  amigos: readonly T[], nomeDe: (a: T) => string = a => a.cartao?.nome ?? '',
): T[] {
  const dia = (a: T) => a.cartao?.ultimos[0]?.dia ?? ''
  return [...amigos].sort((a, b) =>
    dia(b).localeCompare(dia(a))
    || Number(!!b.cartao) - Number(!!a.cartao)
    || nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'))
}

/* ------------------------------------------------------------------ */
/* ATIVIDADE (FEED)                                                    */
/* ------------------------------------------------------------------ */

export interface ItemAtividade {
  id: string
  tipo: 'treino' | 'recorde'
  pessoaId: string
  nome: string
  foto?: string
  /** Dia do treino (AAAA-MM-DD). */
  dia: string
  /** Treino: o nome dele. Recorde: quantos recordes novos. */
  titulo: string
  series?: number
  volume?: number
  minutos?: number
  /** Recorde: a maior carga do cartao, pra dar um numero ao card. */
  melhor?: { nome: string; carga: number; reps: number }
}

/** Quantos recordes cada amigo bateu desde a ultima vez que vi, dado o que eu tinha guardado. */
export function recordesNovos(
  antes: Readonly<Record<string, number>> | null, amigos: readonly Pessoa[],
): Record<string, number> {
  const novos: Record<string, number> = {}
  if (!antes) return novos
  for (const a of amigos) {
    const visto = antes[a.id]
    if (a.cartao && typeof visto === 'number' && a.cartao.prs > visto) novos[a.id] = a.cartao.prs - visto
  }
  return novos
}

/** O que guardar pra a proxima vez: quantos recordes cada amigo tinha agora. */
export function marcaDeRecordes(amigos: readonly Pessoa[]): Record<string, number> {
  const marca: Record<string, number> = {}
  for (const a of amigos) if (a.cartao) marca[a.id] = a.cartao.prs
  return marca
}

/**
 * Os treinos recentes de todos os amigos, do dia mais novo pro mais velho. Quem
 * bateu recordes desde a ultima visita ganha um card especial (`recordes`,
 * de recordesNovos) logo acima do treino do mesmo dia.
 */
export function atividadeDosAmigos(
  amigos: readonly Pessoa[], hoje: string,
  opcoes: { limite?: number; recordes?: Readonly<Record<string, number>> } = {},
): ItemAtividade[] {
  const { limite = 40, recordes = {} } = opcoes
  const itens: ItemAtividade[] = []

  for (const a of amigos) {
    const c = a.cartao
    if (!c) continue
    const base = { pessoaId: a.id, nome: c.nome || a.nome, ...(a.foto ? { foto: a.foto } : {}) }

    const novos = recordes[a.id]
    if (novos > 0) {
      itens.push({
        ...base, id: `${a.id}:r:${c.prs}`, tipo: 'recorde', dia: c.ultimos[0]?.dia ?? hoje,
        titulo: novos === 1 ? 'Bateu um recorde novo' : `Bateu ${novos} recordes novos`,
        ...(c.recordes[0] ? { melhor: c.recordes[0] } : {}),
      })
    }
    c.ultimos.forEach((t, i) => {
      itens.push({
        ...base, id: `${a.id}:t:${t.dia}:${i}`, tipo: 'treino', dia: t.dia,
        titulo: t.nome, series: t.series, volume: t.volume, minutos: t.minutos,
      })
    })
  }

  itens.sort((a, b) =>
    b.dia.localeCompare(a.dia)
    || Number(b.tipo === 'recorde') - Number(a.tipo === 'recorde')
    || a.nome.localeCompare(b.nome, 'pt-BR')
    || a.id.localeCompare(b.id))
  return itens.slice(0, limite)
}
