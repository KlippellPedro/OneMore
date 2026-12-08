import { create } from 'zustand'
import { useEffect, useState } from 'react'
import {
  chamar, ErroApi, ultimoSync, ultimaFalhaSync, sincronizandoAgora, EVENTO_SYNC, type Usuario,
} from '../lib/sync/sync'
import { useSocial } from './social'

/**
 * Quem e a conta deste aparelho, pra interface (menu do avatar, tela Conta,
 * aba Social). A resposta sai de GET /api/eu, que e de rede: por isso o estado
 * tem "offline" (sem internet nao da pra saber, e o app segue valendo) e o
 * ultimo e-mail visto fica guardado, pro menu nao virar "sem conta" no metro.
 */
export interface Metodos { senha: boolean; google: boolean }
type UsuarioEu = Usuario & { metodos?: Metodos }

export type EstadoConta = 'carregando' | 'sem-conta' | 'logada' | 'offline'

interface ContaState {
  estado: EstadoConta
  email: string | null
  /** Como a conta entra. Servidores antigos nao mandam: assume so senha. */
  metodos: Metodos
  atualizar: () => Promise<void>
  /** Saiu ou excluiu a conta neste aparelho. */
  limpar: () => void
}

const CHAVE = 'onemore:conta'
const SO_SENHA: Metodos = { senha: true, google: false }

function lembrado(): { email: string; metodos: Metodos } | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
    return v && typeof v.email === 'string' ? { email: v.email, metodos: v.metodos ?? SO_SENHA } : null
  } catch { return null }
}

export const useConta = create<ContaState>((set, get) => ({
  estado: 'carregando',
  email: lembrado()?.email ?? null,
  metodos: lembrado()?.metodos ?? SO_SENHA,

  atualizar: async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set({ estado: 'offline' })
      return
    }
    try {
      const u = await chamar<UsuarioEu>('/eu')
      if (!u) throw new ErroApi('Sem sessão.', 401)
      const metodos = u.metodos ?? SO_SENHA
      try { localStorage.setItem(CHAVE, JSON.stringify({ email: u.email, metodos })) } catch { /* sem storage */ }
      // outra conta entrou neste aparelho: os amigos da anterior nao ficam na memoria
      const antes = get().email
      if (antes && antes !== u.email) useSocial.getState().limparSocial()
      set({ estado: 'logada', email: u.email, metodos })
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) {
        try { localStorage.removeItem(CHAVE) } catch { /* sem storage */ }
        useSocial.getState().limparSocial()
        set({ estado: 'sem-conta', email: null, metodos: SO_SENHA })
      } else {
        // sem rede: nao da pra dizer que nao tem conta. O e-mail lembrado (se
        // houver) continua no estado, e o menu segue mostrando quem e
        set({ estado: 'offline' })
      }
    }
  },

  limpar: () => {
    try { localStorage.removeItem(CHAVE) } catch { /* sem storage */ }
    useSocial.getState().limparSocial()
    set({ estado: 'sem-conta', email: null, metodos: SO_SENHA })
  },
}))

/* ------------------------------------------------------------------ */

export type EstadoSync = 'ok' | 'sincronizando' | 'offline' | 'falhou' | 'nunca'

/**
 * O que o icone da nuvem mostra. Le o que a sincronizacao ja guarda
 * (ultimoSync e ultimaFalhaSync) e se atualiza com o evento que ela dispara a
 * cada rodada, e com o navegador ficando online/offline.
 */
export function useEstadoSync(): { estado: EstadoSync; quando: Date | null; mensagem?: string } {
  const [, forcar] = useState(0)
  useEffect(() => {
    const f = () => forcar(n => n + 1)
    window.addEventListener(EVENTO_SYNC, f)
    window.addEventListener('online', f)
    window.addEventListener('offline', f)
    return () => {
      window.removeEventListener(EVENTO_SYNC, f)
      window.removeEventListener('online', f)
      window.removeEventListener('offline', f)
    }
  }, [])

  const quando = ultimoSync()
  const falha = ultimaFalhaSync()
  if (sincronizandoAgora()) return { estado: 'sincronizando', quando }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { estado: 'offline', quando }
  if (falha) return { estado: 'falhou', quando, mensagem: falha.mensagem }
  if (!quando) return { estado: 'nunca', quando }
  return { estado: 'ok', quando }
}
