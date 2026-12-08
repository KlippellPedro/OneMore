import { useSyncExternalStore } from 'react'

/** O mesmo corte do `lg:` do Tailwind - CSS e JS tem que concordar sobre o que e "PC". */
const CONSULTA = '(min-width: 1024px)'

function assinar(avisar: () => void) {
  const m = window.matchMedia(CONSULTA)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}

/**
 * A tela e larga o bastante pra layout de PC?
 *
 * So pra quando a ESTRUTURA muda (a ficha do exercicio sai da janela e vira
 * painel, a Semana e as Rotinas passam a aparecer juntas). Pra ajuste de
 * tamanho e espaco use as classes `lg:`, que nao precisam de JS.
 */
export function useTelaLarga(): boolean {
  return useSyncExternalStore(assinar, () => window.matchMedia(CONSULTA).matches, () => false)
}
