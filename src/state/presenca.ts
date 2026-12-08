import { create } from 'zustand'
import type { PresencaAmigo } from '../lib/social/aoVivo'

/**
 * A presenca dos amigos (online, treinando) como o ultimo sinal ao servidor
 * devolveu (lib/social/pulso.ts). Fica numa store a parte do resto do social: muda a
 * cada 10-20 s e so as linhas que mostram a bolinha precisam redesenhar.
 */
interface PresencaState {
  porAmigo: Record<string, PresencaAmigo>
  /** null = ainda nao perguntou; false = a conta nao tem amigo nem codigo (ai o aparelho quase nao pergunta). */
  usaSocial: boolean | null
  /** Quando o ultimo sinal voltou, em ms. Sem ele (rede caiu) a presenca esta velha e nao vale. */
  recebidoEm: number
  definir: (p: Partial<Pick<PresencaState, 'porAmigo' | 'usaSocial' | 'recebidoEm'>>) => void
  limpar: () => void
}

export const usePresenca = create<PresencaState>(set => ({
  porAmigo: {},
  usaSocial: null,
  recebidoEm: 0,
  definir: p => set(p),
  limpar: () => set({ porAmigo: {}, usaSocial: null, recebidoEm: 0 }),
}))

/** Presenca vale ate 90 s depois do ultimo retorno: passou disso sem sinal, nao se afirma nada. */
export const VALIDADE_PRESENCA_MS = 90_000

/** O que se sabe do amigo agora, ou undefined se a informacao esta velha. */
export function presencaVigente(
  porAmigo: Record<string, PresencaAmigo>, recebidoEm: number, id: string, agora = Date.now(),
): PresencaAmigo | undefined {
  return agora - recebidoEm <= VALIDADE_PRESENCA_MS ? porAmigo[id] : undefined
}
