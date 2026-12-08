/**
 * Contas de data que não dependem de nada do app, nem do Dexie: por isso ficam aqui e
 * qualquer módulo de regra (e os testes dele) pode importar.
 *
 * Dia é texto "AAAA-MM-DD" no fuso LOCAL. `toISOString()` é UTC e joga o treino das 21h em
 * diante pro dia seguinte no Brasil.
 */

/** "2026-11-27" -> Date à meia-noite local. */
export const doIso = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d) }

/** Date -> "2026-11-27", no dia local. */
export const paraIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Soma (ou subtrai, com `n` negativo) dias a um dia "AAAA-MM-DD". */
export const maisDias = (iso: string, n: number) => { const d = doIso(iso); d.setDate(d.getDate() + n); return paraIso(d) }

/** "agora", "há 5 min", "há 2 h", "há 3 dias" - pra dizer há quanto tempo algo aconteceu. */
export function haQuanto(ts: number, agora = Date.now()) {
  const min = Math.floor((agora - ts) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const dias = Math.floor(h / 24)
  return dias === 1 ? 'ontem' : `há ${dias} dias`
}
