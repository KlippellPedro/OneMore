import { useSyncExternalStore } from 'react'

/**
 * O aparelho principal e um mouse (ou trackpad)? E o que separa "toque" de
 * "clique" - nao a largura da tela: um tablet de 1100px na horizontal e largo
 * mas e dedo, e uma janela estreita no PC e pequena mas e mouse.
 */
const CONSULTA = '(hover: hover) and (pointer: fine)'

function assinar(avisar: () => void) {
  const m = window.matchMedia(CONSULTA)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}

export function useMouse(): boolean {
  return useSyncExternalStore(assinar, () => window.matchMedia(CONSULTA).matches, () => false)
}

/** As palavras que mudam de um aparelho pro outro. Todas tem a forma do celular e a do PC. */
export interface Gestos {
  /** "um toque" / "um clique" */
  toque: string
  /** "Toque em..." / "Clique em..." */
  Toque: string
  /** "Tocar pra editar" / "Clicar pra editar" */
  Tocar: string
  /** O aparelho onde o app esta aberto: "celular" / "computador". */
  aparelho: string
}

const NO_CELULAR: Gestos = { toque: 'toque', Toque: 'Toque', Tocar: 'Tocar', aparelho: 'celular' }
const NO_PC: Gestos = { toque: 'clique', Toque: 'Clique', Tocar: 'Clicar', aparelho: 'computador' }

export function gestosDe(mouse: boolean): Gestos {
  return mouse ? NO_PC : NO_CELULAR
}

/** Texto de tela que fala em "toque"/"celular" tem que dizer "clique"/"computador" pra quem usa mouse. */
export function useGestos(): Gestos {
  return gestosDe(useMouse())
}
