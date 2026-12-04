import { create } from 'zustand'

/**
 * Contadores do social, que alimentam o sino, a aba Social e o menu da conta.
 * Hoje so os envios (treino ou dieta que mandaram pra mim) tem fonte; a
 * presenca e as mensagens entram nas proximas fases e preenchem o resto daqui.
 *
 * Tudo aqui e "manda e esquece": erro de rede deixa o numero como estava e
 * nunca vira tela de erro - na academia quase nunca tem sinal.
 */
interface SocialState {
  /** Mensagens que ainda nao li, de todas as conversas. */
  naoLidas: number
  /** Treinos e dietas recebidos que ainda nao decidi. */
  envios: number
  definir: (p: Partial<Pick<SocialState, 'naoLidas' | 'envios'>>) => void
}

export const useSocial = create<SocialState>(set => ({
  naoLidas: 0,
  envios: 0,
  definir: p => set(p),
}))

/** O que o sino mostra: tudo que espera uma resposta minha. */
export const totalDoSino = (s: Pick<SocialState, 'naoLidas' | 'envios'>) => s.naoLidas + s.envios
