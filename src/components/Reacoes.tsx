import { useState } from 'react'
import { useUI } from '../state/ui'
import { ErroApi } from '../lib/sync/sync'
import { mandarMensagem, reacaoJaMandada, lembrarReacao } from '../lib/social/mensagens'
import { primeiroNome, type Emoji } from '../lib/social/conversa'

/**
 * Os tres botoes de reacao a um treino de um amigo. Cada toque manda uma
 * mensagem do tipo "reacao" (aparece na conversa e vira aviso pra ele); o botao
 * fica aceso quando esta reacao a este treino ja foi mandada daqui - e o servidor
 * nao deixa a mesma reacao ao mesmo treino virar duas.
 */

const BOTOES: { emoji: Emoji; rotulo: string }[] = [
  { emoji: '💪', rotulo: 'Mandar força' },
  { emoji: '🔥', rotulo: 'Mandar fogo' },
  { emoji: '👏', rotulo: 'Mandar palmas' },
]

export function Reacoes({ com, nome, dia, treino, className = '' }: {
  /** O amigo que fez o treino. */
  com: string
  nome: string
  /** Dia (AAAA-MM-DD) e nome do treino a que a reacao se refere. */
  dia: string
  treino: string
  className?: string
}) {
  const toast = useUI(s => s.toast)
  const ref = { dia, nome: treino }
  // o que ja foi mandado: lido do aparelho na primeira vez, depois so cresce aqui
  const [mandadas, setMandadas] = useState<Set<Emoji>>(
    () => new Set(BOTOES.filter(b => reacaoJaMandada(com, b.emoji, ref)).map(b => b.emoji)))
  const [enviando, setEnviando] = useState<Emoji | null>(null)
  const primeiro = primeiroNome(nome)

  async function reagir(emoji: Emoji) {
    if (enviando) return
    if (mandadas.has(emoji)) return toast(`Você já mandou ${emoji}`, 'info', `${primeiro} já viu`)
    setEnviando(emoji)
    try {
      await mandarMensagem({ com, tipo: 'reacao', texto: emoji, ref })
      lembrarReacao(com, emoji, ref)
      setMandadas(s => new Set(s).add(emoji))
      toast(`${emoji} pra ${primeiro}`, 'ok')
    } catch (e) {
      const status = e instanceof ErroApi ? e.status : 0
      toast(status === 403 ? `${primeiro} não está recebendo mensagens` : 'Não deu pra mandar', 'erro',
        status === 403 ? undefined : (e as Error).message)
    } finally {
      setEnviando(null)
    }
  }

  return (
    <div className={`flex items-center gap-1.5 ${className}`} role="group" aria-label={`Reagir ao treino ${treino}`}>
      {BOTOES.map(b => {
        const acesa = mandadas.has(b.emoji)
        return (
          <button key={b.emoji} type="button" onClick={() => reagir(b.emoji)}
            aria-pressed={acesa} aria-label={`${b.rotulo} pra ${primeiro}`} disabled={enviando === b.emoji}
            className={`h-9 min-w-[44px] px-3 rounded-full border text-[17px] leading-none flex items-center justify-center transition-[transform,background-color] active:scale-90 ${
              acesa ? 'bg-accent/15 border-accent/50' : 'bg-surface-2 border-line/70 hover:bg-surface-2/70'}`}>
            <span aria-hidden="true" className={acesa ? '' : 'opacity-80'}>{b.emoji}</span>
          </button>
        )
      })}
    </div>
  )
}
