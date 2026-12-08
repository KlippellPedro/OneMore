/**
 * Curva de nivel e ranks - a parte PURA do XP (sem banco), pra poder ser
 * testada no node e usada em qualquer tela. `lib/xp/xp.ts` reexporta tudo daqui,
 * entao quem ja importava de la continua igual.
 */

import { pl } from '../app/format.ts'

/** XP necessario para sair do nivel n e ir pro n+1. */
export function xpDoNivel(n: number) {
  return Math.round(100 * Math.pow(n, 1.35))
}

/** XP acumulado total necessario para ESTAR no nivel n. */
export function xpAcumuladoAte(n: number) {
  let t = 0
  for (let i = 1; i < n; i++) t += xpDoNivel(i)
  return t
}

export interface EstadoNivel {
  nivel: number
  xpNoNivel: number
  xpParaProximo: number
  progresso: number // 0..1
  xpTotal: number
}

export function calcNivel(xpTotal: number): EstadoNivel {
  let nivel = 1
  let restante = Math.max(0, Math.floor(xpTotal))
  while (restante >= xpDoNivel(nivel) && nivel < 999) {
    restante -= xpDoNivel(nivel)
    nivel++
  }
  const need = xpDoNivel(nivel)
  return {
    nivel,
    xpNoNivel: restante,
    xpParaProximo: need,
    progresso: need ? restante / need : 0,
    xpTotal,
  }
}

export interface Rank {
  nome: string
  letra: string
  cor: string
  /** Primeiro nivel do rank. */
  min: number
  /** Uma linha pra escada de ranks - o que esse degrau diz de quem chegou nele. */
  frase: string
}

/** Letra ao estilo classificacao de cacadores - vai de E (Ferro) a SSS (Lenda). */
export const RANKS: Rank[] = [
  { nome: 'Ferro', letra: 'E', cor: '#8892a0', min: 1, frase: 'Todo mundo começa aqui. O difícil é voltar amanhã.' },
  { nome: 'Bronze', letra: 'D', cor: '#a97544', min: 5, frase: 'O hábito pegou. Já não é mais só empolgação.' },
  { nome: 'Prata', letra: 'C', cor: '#b6bfc9', min: 10, frase: 'Sua rotina tem forma. Os números começam a aparecer.' },
  { nome: 'Ouro', letra: 'B', cor: '#c9a049', min: 20, frase: 'Meses de treino. Quem te vê já percebe a constância.' },
  { nome: 'Platina', letra: 'A', cor: '#5cae9b', min: 35, frase: 'Pouca gente chega aqui. Disciplina virou identidade.' },
  { nome: 'Diamante', letra: 'S', cor: '#6a9ec4', min: 55, frase: 'Anos de ferro. Você já não treina pra provar nada.' },
  { nome: 'Mestre', letra: 'SS', cor: '#9b7fc7', min: 80, frase: 'Referência da academia. Os outros copiam seu treino.' },
  { nome: 'Lenda', letra: 'SSS', cor: '#c96a4a', min: 100, frase: 'O topo. Não tem mais degrau - só a próxima série.' },
]

/** Posicao do rank na escada (0 = Ferro). */
export function indiceDoRank(nivel: number): number {
  let i = 0
  RANKS.forEach((r, k) => { if (nivel >= r.min) i = k })
  return i
}

export function rankDoNivel(nivel: number): Rank {
  return RANKS[indiceDoRank(nivel)]
}

/** O rank seguinte, ou null no topo. */
export function proximoRank(nivel: number): Rank | null {
  return RANKS[indiceDoRank(nivel) + 1] ?? null
}

export interface InfoRank {
  atual: Rank
  /** null = ja esta no ultimo rank. */
  proximo: Rank | null
  indice: number
  niveisParaProximo: number
  /** XP que falta pra ENTRAR no proximo rank (0 no topo). */
  xpParaProximo: number
  /** 0..1 do caminho entre o inicio deste rank e o do proximo, medido em XP (1 no topo). */
  progresso: number
}

/**
 * Onde a pessoa esta na escada de ranks. O progresso e por XP, nao por nivel:
 * os niveis ficam mais caros, entao "metade dos niveis" nao e metade do
 * caminho - e a barra mentiria perto do fim.
 */
export function infoRank(xpTotal: number): InfoRank {
  const { nivel } = calcNivel(xpTotal)
  const indice = indiceDoRank(nivel)
  const atual = RANKS[indice]
  const proximo = RANKS[indice + 1] ?? null
  if (!proximo) {
    return { atual, proximo: null, indice, niveisParaProximo: 0, xpParaProximo: 0, progresso: 1 }
  }
  const de = xpAcumuladoAte(atual.min)
  const ate = xpAcumuladoAte(proximo.min)
  const feito = Math.max(0, Math.floor(xpTotal) - de)
  return {
    atual, proximo, indice,
    niveisParaProximo: proximo.min - nivel,
    xpParaProximo: Math.max(0, ate - Math.floor(xpTotal)),
    progresso: Math.min(1, feito / (ate - de)),
  }
}

/** "Faltam 4 niveis pro rank Bronze [D]" - uma frase so, pra caber em qualquer cartao. */
export function textoProximoRank(info: InfoRank): string {
  if (!info.proximo) return `Você está no rank máximo: ${info.atual.nome}`
  return `Faltam ${pl(info.niveisParaProximo, 'nível', 'níveis')} pro rank ${info.proximo.nome} [${info.proximo.letra}]`
}
