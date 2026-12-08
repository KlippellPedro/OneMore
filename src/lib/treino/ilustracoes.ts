/**
 * Regras (puras) de como as ilustracoes de exercicio chegam offline.
 *
 * Os 318 SVGs eram metade do que o service worker baixava na primeira
 * instalacao (1,4 MB de 2,9 MB) - concorrendo com o app abrir, no 4G da
 * academia. Agora ficam FORA do pre-cache (vite.config.ts): o service worker
 * guarda cada um na primeira vez que e aberto (stale-while-revalidate, entao um
 * desenho revisado chega sozinho) e, com o app parado e a rede boa, o app puxa
 * em segundo plano os que faltam - primeiro os dos exercicios que a pessoa
 * USA. A tela nunca depende disso: ImagemExercicio some sozinha se o desenho
 * nao carrega.
 */

/** O mesmo nome do `cacheName` em vite.config.ts (o ilustracoes.test.mjs confere). */
export const NOME_CACHE_ILUSTRACOES = 'ilustracoes'

/** Quantos desenhos baixam ao mesmo tempo: o suficiente pra acabar logo sem disputar banda com o uso. */
export const CONCORRENCIA = 3

interface Ambiente {
  online: boolean
  /** O service worker ja controla esta pagina - e ele quem guarda o que for baixado. */
  temControle: boolean
  /** "Economia de dados" ligada. */
  economizaDados: boolean
  /** navigator.connection.effectiveType, quando o navegador informa. */
  tipoRede?: string
}

/** Vale aquecer agora? So com rede boa, sem pedido de economia e com o service worker no controle. */
export function devoAquecer(a: Ambiente): boolean {
  if (!a.online || !a.temControle || a.economizaDados) return false
  return !(a.tipoRede && /(^|-)2g$/.test(a.tipoRede))
}

/** Prioritarias primeiro (os exercicios da pessoa), depois o resto, sem repetir nenhuma. */
export function ordenarParaAquecer(prioritarias: string[], demais: string[]): string[] {
  return [...new Set([...prioritarias, ...demais])]
}
