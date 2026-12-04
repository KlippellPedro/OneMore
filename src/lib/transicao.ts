/**
 * Troca de aba com um esmaecer curto (View Transitions API), no lugar do corte
 * seco. So onde o navegador sabe fazer isso (Chrome e Android, Safari 18+) e so
 * pra quem nao pediu menos movimento; no resto a navegacao e a de sempre.
 *
 * O React so pinta a tela nova um instante depois de `navegar()`: por isso a
 * transicao espera dois quadros antes de "fotografar" o estado novo. Se a tela
 * demorar mais que isso (pagina carregando), ela aparece sem animacao e nada
 * quebra.
 */
type ComTransicao = Document & { startViewTransition?: (cb: () => Promise<void> | void) => unknown }

export function navegarComTransicao(navegar: () => void) {
  const d = document as ComTransicao
  if (!d.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navegar()
    return
  }
  d.startViewTransition(() => {
    navegar()
    return new Promise<void>(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
  })
}
