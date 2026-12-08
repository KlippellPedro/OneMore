import { useState } from 'react'

/**
 * Refaz o estado quando alguma das dependências muda — e na primeira
 * renderização, como o `useEffect` faria. É o que o React recomenda no lugar de
 * `useEffect(() => setX(...), [dep])`: o estado já sai certo na MESMA
 * renderização, sem desenhar um quadro com o valor velho e sem renderizar de novo
 * depois.
 *
 * `redefinir` só pode chamar `set...` do próprio componente. As dependências têm
 * que ser valores estáveis (número, texto, booleano): um objeto novo a cada
 * renderização refaria o estado sem parar.
 */
export function useRedefinirQuando(deps: readonly unknown[], redefinir: () => void) {
  const [vistas, setVistas] = useState<readonly unknown[] | null>(null)
  if (vistas === null || deps.length !== vistas.length || deps.some((d, i) => !Object.is(d, vistas[i]))) {
    setVistas(deps)
    redefinir()
  }
}
