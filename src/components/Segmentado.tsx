import { useRef, type KeyboardEvent } from 'react'
import { Badge } from './Badge'

export interface OpcaoSegmentado<T extends string> {
  id: T
  rotulo: string
  /** Contador de pendencias (mensagens nao lidas, por exemplo). */
  contador?: number
}

/**
 * Controle segmentado (Amigos | Atividade | Conversas). E uma lista de abas
 * pro leitor de tela, com as setas do teclado andando entre elas - o padrao
 * ARIA de tablist.
 */
export function Segmentado<T extends string>({ valor, opcoes, onChange, rotulo, className = '' }: {
  valor: T
  opcoes: readonly OpcaoSegmentado<T>[]
  onChange: (v: T) => void
  rotulo: string
  className?: string
}) {
  const lista = useRef<HTMLDivElement>(null)

  function tecla(e: KeyboardEvent) {
    const i = opcoes.findIndex(o => o.id === valor)
    let alvo = -1
    if (e.key === 'ArrowRight') alvo = (i + 1) % opcoes.length
    else if (e.key === 'ArrowLeft') alvo = (i - 1 + opcoes.length) % opcoes.length
    else if (e.key === 'Home') alvo = 0
    else if (e.key === 'End') alvo = opcoes.length - 1
    if (alvo < 0) return
    e.preventDefault()
    onChange(opcoes[alvo].id)
    lista.current?.querySelectorAll<HTMLElement>('[role="tab"]')[alvo]?.focus()
  }

  return (
    <div ref={lista} role="tablist" aria-label={rotulo} onKeyDown={tecla}
      className={`flex p-1 gap-1 rounded-xl bg-surface border border-line/70 ${className}`}>
      {opcoes.map(o => {
        const ativo = o.id === valor
        return (
          <button key={o.id} role="tab" type="button" aria-selected={ativo}
            tabIndex={ativo ? 0 : -1} onClick={() => onChange(o.id)}
            className={`flex-1 h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              ativo ? 'bg-surface-2 text-txt shadow-sm' : 'text-muted hover:text-txt'
            }`}>
            {o.rotulo}
            <Badge valor={o.contador} />
          </button>
        )
      })}
    </div>
  )
}
