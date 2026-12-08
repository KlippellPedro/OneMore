import type { ItemRotina } from '../../db/types'

/**
 * Bi-set e tri-set: exercicios feitos em sequencia, sem descanso entre eles - o
 * descanso vem so depois de passar por todos (uma "rodada"). O campo
 * `ItemRotina.supersetId` ja existia no modelo e viajava nas semanas salvas e
 * nos treinos mandados, mas nenhuma tela criava nem executava um bloco.
 *
 * REGRA: um bloco e uma sequencia de exercicios VIZINHOS na rotina com o mesmo
 * `supersetId` (no minimo 2). Id sobrando num exercicio sozinho, ou o mesmo id
 * em dois pedacos separados, nao e bloco - o que le (a sessao, a duracao, a
 * tela) usa so `blocosDe`, entao dado velho ou meio desfeito nunca vira bloco
 * fantasma. Quem ESCREVE (juntar, tirar, reordenar) passa por `normalizarSupersets`,
 * que reescreve os ids pra bater com os blocos de verdade.
 *
 * Tudo aqui e puro: nada de banco, nada de tela.
 */

/** Indices (na lista) de cada bloco, na ordem em que aparecem. */
export function blocosDe(itens: ItemRotina[]): number[][] {
  const blocos: number[][] = []
  let atual: number[] = []
  const fechar = () => { if (atual.length >= 2) blocos.push(atual); atual = [] }
  itens.forEach((it, i) => {
    const id = it.supersetId
    if (!id) return fechar()
    if (atual.length && itens[atual[0]].supersetId === id) atual.push(i)
    else { fechar(); atual = [i] }
  })
  fechar()
  return blocos
}

const idNovo = () => `ss_${Math.random().toString(36).slice(2, 10)}`

/**
 * Reescreve os ids pra bater com os blocos de verdade: cada bloco com um id
 * proprio (reaproveita o que ele ja tem, se nenhum outro bloco usa) e todo
 * exercicio fora de bloco sem id. Devolve a MESMA lista se nada precisou mudar.
 */
export function normalizarSupersets(itens: ItemRotina[], gerar: () => string = idNovo): ItemRotina[] {
  const ids: (string | undefined)[] = itens.map(() => undefined)
  const usados = new Set<string>()
  for (const bloco of blocosDe(itens)) {
    const existente = itens[bloco[0]].supersetId!
    const id = usados.has(existente) ? gerar() : existente
    usados.add(id)
    for (const i of bloco) ids[i] = id
  }
  if (itens.every((it, i) => it.supersetId === ids[i])) return itens
  return itens.map((it, i) => {
    if (it.supersetId === ids[i]) return it
    const { supersetId: _fora, ...resto } = it
    return ids[i] ? { ...resto, supersetId: ids[i] } : resto
  })
}

/** Liga o exercicio `i` ao seguinte: os dois (e o bloco de cada um, se ja tinham) viram um bloco so. */
export function juntarComProximo(itens: ItemRotina[], i: number, gerar: () => string = idNovo): ItemRotina[] {
  if (i < 0 || i + 1 >= itens.length) return itens
  const blocos = blocosDe(itens)
  const deI = blocos.find(b => b.includes(i))
  const deJ = blocos.find(b => b.includes(i + 1))
  const id = (deI && itens[deI[0]].supersetId) || (deJ && itens[deJ[0]].supersetId) || gerar()
  const membros = new Set([...(deI ?? [i]), ...(deJ ?? [i + 1])])
  return normalizarSupersets(itens.map((it, k) => (membros.has(k) ? { ...it, supersetId: id } : it)), gerar)
}

/** Tira o exercicio `i` do bloco. Se sobrar um so, o bloco se desfaz; se ele era do meio, os de cada lado se soltam. */
export function tirarDoBloco(itens: ItemRotina[], i: number, gerar: () => string = idNovo): ItemRotina[] {
  if (!itens[i]?.supersetId) return itens
  const { supersetId: _fora, ...resto } = itens[i]
  return normalizarSupersets(itens.map((it, k) => (k === i ? resto : it)), gerar)
}

export interface InfoBloco {
  /** A, B, C... na ordem em que os blocos aparecem no treino. */
  letra: string
  /** 1 = primeiro exercicio do bloco. */
  posicao: number
  total: number
  /** "Bi-set", "Tri-set" ou "Super-série de 4". */
  nome: string
  /** Os exercicios do bloco, na ordem de execucao. */
  membros: string[]
  /** Descanso depois de cada rodada: o maior entre os exercicios do bloco. */
  descansoSeg: number
}

export function nomeDoBloco(total: number): string {
  return total === 2 ? 'Bi-set' : total === 3 ? 'Tri-set' : `Super-série de ${total}`
}

/** O bloco de cada exercicio da rotina (por id do exercicio). Exercicio fora de bloco nao aparece. */
export function infoDosBlocos(itens: ItemRotina[]): Map<string, InfoBloco> {
  const mapa = new Map<string, InfoBloco>()
  blocosDe(itens).forEach((bloco, n) => {
    const membros = bloco.map(i => itens[i].exercicioId)
    const descansoSeg = Math.max(0, ...bloco.map(i => itens[i].descansoSeg))
    bloco.forEach((i, k) => mapa.set(itens[i].exercicioId, {
      letra: String.fromCharCode(65 + (n % 26)), posicao: k + 1, total: bloco.length,
      nome: nomeDoBloco(bloco.length), membros, descansoSeg,
    }))
  })
  return mapa
}

export interface ProgressoDoExercicio {
  exercicioId: string
  /** Series de trabalho ja feitas (aquecimento nao conta), contando a que acabou de ser marcada. */
  feitas: number
  /** Series de trabalho que ainda faltam. */
  pendentes: number
}

/**
 * Acabou de marcar uma serie de `atual`: pra onde vai agora? Devolve o
 * exercicio do bloco que esta ATRAS na rodada (menos series feitas que `atual`
 * e ainda com serie por fazer), procurando a partir do seguinte e dando a volta.
 * `null` = a rodada fechou (ou nao ha mais nada no bloco): hora de descansar.
 */
export function proximoNoBloco(membros: ProgressoDoExercicio[], atual: string): string | null {
  const k = membros.findIndex(m => m.exercicioId === atual)
  if (k === -1) return null
  const feitasAtual = membros[k].feitas
  for (let passo = 1; passo < membros.length; passo++) {
    const m = membros[(k + passo) % membros.length]
    if (m.pendentes > 0 && m.feitas < feitasAtual) return m.exercicioId
  }
  return null
}
