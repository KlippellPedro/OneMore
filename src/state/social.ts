import { create } from 'zustand'
import { ErroApi } from '../lib/sync/sync'
import { listarAmigos, type Amigo } from '../lib/social/amigos'
import { usePresenca } from './presenca'

/**
 * O social do app: contadores (sino, aba Social, menu da conta) e a lista de
 * amigos com o cartao de cada um. A lista fica aqui, e nao dentro da tela, pra
 * voltar pro Social ser instantaneo (mostra o que ja tinha e atualiza por
 * baixo) e pro perfil do amigo achar a pessoa sem pedir tudo de novo.
 *
 * Tudo aqui e "manda e esquece": erro de rede deixa o que estava e nunca vira
 * tela de erro por cima de dados que ja temos - na academia quase nunca tem sinal.
 */
export type CargaSocial = 'inicial' | 'carregando' | 'ok' | 'sem-conta' | 'offline'

interface SocialState {
  /** Mensagens que ainda nao li, de todas as conversas. */
  naoLidas: number
  /** Treinos e dietas recebidos que ainda nao decidi. */
  envios: number
  /** Quantas mensagens nao li de cada pessoa (id da outra conta -> numero). */
  porAmigo: Record<string, number>
  definir: (p: Partial<Pick<SocialState, 'naoLidas' | 'envios' | 'porAmigo'>>) => void
  /** Abri a conversa: zera o contador dela na hora, sem esperar o proximo sinal. */
  lerConversa: (id: string) => void

  /** null = ainda nao carregou (ou a conta mudou). */
  amigos: Amigo[] | null
  /** Meu codigo de convite, se tenho um. */
  convite: string | null
  carga: CargaSocial
  /** Busca de novo. Se ja ha lista, ela continua na tela enquanto atualiza. */
  carregarAmigos: () => Promise<void>
  /** Sai da conta: nada de amigo da conta antiga fica na memoria. */
  limparSocial: () => void
}

let emVoo: Promise<void> | null = null

export const useSocial = create<SocialState>((set, get) => ({
  naoLidas: 0,
  envios: 0,
  porAmigo: {},
  definir: p => set(p),
  lerConversa: id => set(s => {
    const n = s.porAmigo[id] ?? 0
    if (!n) return s
    const resto = { ...s.porAmigo }
    delete resto[id]
    return { porAmigo: resto, naoLidas: Math.max(0, s.naoLidas - n) }
  }),

  amigos: null,
  convite: null,
  carga: 'inicial',

  carregarAmigos: () => {
    // duas telas pedindo juntas (hub + perfil do amigo) esperam a mesma resposta
    if (emVoo) return emVoo
    if (!get().amigos) set({ carga: 'carregando' })
    emVoo = (async () => {
      try {
        const r = await listarAmigos()
        set({ amigos: r?.amigos ?? [], convite: r?.convite ?? null, carga: 'ok' })
      } catch (e) {
        if (e instanceof ErroApi && e.status === 401) {
          set({ amigos: null, convite: null, carga: 'sem-conta' })
        } else {
          // sem rede: com lista na mao, segue com ela; sem, mostra o aviso
          set(s => ({ carga: s.amigos ? 'ok' : 'offline' }))
        }
      } finally {
        emVoo = null
      }
    })()
    return emVoo
  },

  limparSocial: () => {
    usePresenca.getState().limpar()
    set({ amigos: null, convite: null, carga: 'inicial', naoLidas: 0, envios: 0, porAmigo: {} })
  },
}))

/** O que o sino mostra: tudo que espera uma resposta minha. */
export const totalDoSino = (s: Pick<SocialState, 'naoLidas' | 'envios'>) => s.naoLidas + s.envios
