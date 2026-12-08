import { db } from '../../db'
import { imagemExercicio, IDS_COM_ILUSTRACAO } from '../../db/imagensExercicios'
import { NOME_CACHE_ILUSTRACOES, CONCORRENCIA, devoAquecer, ordenarParaAquecer } from './ilustracoes'

/** Os dois quadros de cada exercicio, sem os que o catalogo nao ilustra. */
const urlsDe = (ids: string[]) =>
  ids.flatMap(id => [imagemExercicio(id, 1), imagemExercicio(id, 2)]).filter((u): u is string => !!u)

/**
 * Baixa em segundo plano as ilustracoes que ainda nao estao guardadas, pra
 * academia sem sinal nao ter caixa vazia no lugar do desenho. Quem guarda e o
 * service worker (cada fetch da pagina passa por ele); aqui so se pede, e so o
 * que falta - nunca revalida o que ja esta no cache a cada abertura.
 */
export async function aquecerIlustracoes() {
  if (!('serviceWorker' in navigator) || typeof caches === 'undefined') return
  const conexao = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (!devoAquecer({
    online: navigator.onLine,
    temControle: !!navigator.serviceWorker.controller,
    economizaDados: !!conexao?.saveData,
    tipoRede: conexao?.effectiveType,
  })) return

  const rotinas = await db.rotinas.toArray()
  const dosTreinos = [...new Set(rotinas.flatMap(r => r.itens.map(i => i.exercicioId)))]
  const urls = ordenarParaAquecer(urlsDe(dosTreinos), urlsDe(IDS_COM_ILUSTRACAO))

  const cache = await caches.open(NOME_CACHE_ILUSTRACOES)
  const faltam: string[] = []
  for (const u of urls) if (!(await cache.match(u))) faltam.push(u)
  if (!faltam.length) return

  let proximo = 0
  const trabalhador = async () => {
    while (proximo < faltam.length) {
      // sem rede ou com o app em segundo plano: para, e continua na proxima abertura
      if (!navigator.onLine || document.visibilityState === 'hidden') return
      await fetch(faltam[proximo++]).catch(() => {})
    }
  }
  await Promise.all(Array.from({ length: CONCORRENCIA }, trabalhador))
}

/** Espera o app assentar (nada de disputar com a primeira tela) e roda quando o navegador esta ocioso. */
export function agendarAquecimentoDeIlustracoes() {
  setTimeout(() => {
    const rodar = () => { aquecerIlustracoes().catch(() => {}) }
    if ('requestIdleCallback' in window) window.requestIdleCallback(rodar, { timeout: 15_000 })
    else rodar()
  }, 8_000)
}
