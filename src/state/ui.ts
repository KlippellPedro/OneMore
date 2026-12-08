import { create } from 'zustand'
import type { Conquista, GanhoXP } from '../lib/xp/xp'

export interface Toast {
  id: number
  texto: string
  sub?: string
  tipo: 'xp' | 'ok' | 'erro' | 'info'
  /** Botao no proprio aviso - o "Desfazer" de quem acabou de tirar algo. */
  acao?: AcaoToast
}

export interface AcaoToast { rotulo: string; fazer: () => void }

export interface LevelUpInfo {
  nivel: number
  /** Nivel de antes - quando o bonus de uma conquista pula varios de uma vez. */
  nivelAntes: number
  subiuRank: boolean
}

interface UIState {
  toasts: Toast[]
  levelUp: LevelUpInfo | null
  conquista: Conquista | null
  filaConquistas: Conquista[]

  toast: (texto: string, tipo?: Toast['tipo'], sub?: string, acao?: AcaoToast) => void
  fecharToast: (id: number) => void
  /** Consome o resultado de darXP(): toast de XP + level up + conquistas. */
  celebrar: (g: GanhoXP) => void
  fecharLevelUp: () => void
  proximaConquista: () => void
  /** Fecha a conquista da tela E as que esperam na fila - elas continuam desbloqueadas. */
  pularConquistas: () => void
}

let seq = 1

export const useUI = create<UIState>((set, get) => ({
  toasts: [],
  levelUp: null,
  conquista: null,
  filaConquistas: [],

  toast: (texto, tipo = 'info', sub, acao) => {
    const id = seq++
    set(s => ({ toasts: [...s.toasts, { id, texto, tipo, sub, acao }] }))
    // com botao fica mais tempo: precisa dar tempo de ler, achar e tocar
    setTimeout(() => get().fecharToast(id), acao ? 6000 : tipo === 'erro' ? 4500 : 2600)
  },

  fecharToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),

  celebrar: g => {
    if (g.xp > 0) get().toast(`+${g.xp} XP`, 'xp', g.motivo)
    const fila = g.conquistas
    set(s => ({
      // dois ganhos antes de a pessoa fechar a tela: ela mostra de onde veio ate onde foi
      levelUp: g.subiuNivel
        ? {
            nivel: g.nivel,
            nivelAntes: s.levelUp?.nivelAntes ?? g.nivelAntes,
            subiuRank: g.subiuRank || !!s.levelUp?.subiuRank,
          }
        : s.levelUp,
      filaConquistas: [...s.filaConquistas, ...fila],
    }))
    if (!get().conquista) get().proximaConquista()
  },

  fecharLevelUp: () => set({ levelUp: null }),

  proximaConquista: () => set(s => {
    const [prox, ...resto] = s.filaConquistas
    return { conquista: prox ?? null, filaConquistas: resto }
  }),

  pularConquistas: () => set({ conquista: null, filaConquistas: [] }),
}))

/** Vibra o celular, se o aparelho deixar. Pequeno reforco tatil. */
export function vibrar(padrao: number | number[] = 12) {
  try { navigator.vibrate?.(padrao) } catch { /* sem suporte */ }
}
