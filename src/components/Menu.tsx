import { createContext, useContext, useEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Icone } from './Icone'
import { Badge } from './Badge'
import { useSobreposicao } from './useSobreposicao'

type Lado = 'baixo-direita' | 'cima-esquerda'

const Ctx = createContext<{ fechar: () => void }>({ fechar: () => {} })

const MARGEM = 12
const FOLGA = 8

/**
 * Menu suspenso preso a um botao: o da conta, no topo (cai pra baixo, colado
 * na direita) e no rodape da barra lateral (sobe, colado na esquerda).
 *
 * Vai pro <body> por um portal. O cabecalho tem `backdrop-filter`, que vira o
 * "bloco de contencao" de tudo que e `position: fixed` la dentro - o menu
 * abriria preso e cortado dentro do cabecalho em vez de por cima da tela.
 *
 * Teclado (padrao ARIA de menu): setas e Home/End andam entre os itens, Esc
 * fecha e devolve o foco ao botao, Tab fecha. Tocar fora fecha.
 *
 * `ancora` e o ELEMENTO do botao (guardado em estado com `ref={setAncora}`), nao
 * um ref: a posicao e calculada na hora de abrir, e ler `ref.current` no render
 * e justamente o que o React avisa pra nao fazer.
 */
export function Menu({ aberto, onFechar, ancora, lado = 'baixo-direita', rotulo, children }: {
  aberto: boolean
  onFechar: () => void
  ancora: HTMLElement | null
  lado?: Lado
  /** Nome pro leitor de tela. */
  rotulo: string
  children: ReactNode
}) {
  const painel = useRef<HTMLDivElement>(null)
  const fechar = useRef(onFechar)
  useEffect(() => { fechar.current = onFechar })
  // Voltar do celular fecha o menu
  useSobreposicao(aberto, onFechar)

  // posicao no momento de abrir. Se a janela mudar de tamanho com o menu aberto
  // ele fecha (abaixo) em vez de ficar solto no lugar errado.
  const pos = useMemo(() => {
    if (!aberto || !ancora) return null
    const r = ancora.getBoundingClientRect()
    return lado === 'baixo-direita'
      ? { top: r.bottom + FOLGA, right: Math.max(MARGEM, window.innerWidth - r.right), origem: 'top right' }
      : { bottom: window.innerHeight - r.top + FOLGA, left: Math.max(MARGEM, r.left), origem: 'bottom left' }
  }, [aberto, ancora, lado])

  useEffect(() => {
    if (!aberto) return
    const el = painel.current
    // foco no primeiro item: com o teclado o menu ja nasce navegavel
    el?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })
    const fecharAgora = () => fechar.current()
    window.addEventListener('resize', fecharAgora)
    return () => {
      window.removeEventListener('resize', fecharAgora)
      if (ancora?.isConnected) ancora.focus({ preventScroll: true })
    }
  }, [aberto, ancora])

  if (!aberto || !pos) return null

  function tecla(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onFechar(); return }
    if (e.key === 'Tab') { onFechar(); return }
    const itens = [...(painel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])]
    if (!itens.length) return
    const i = itens.indexOf(document.activeElement as HTMLElement)
    let alvo = -1
    if (e.key === 'ArrowDown') alvo = (i + 1) % itens.length
    else if (e.key === 'ArrowUp') alvo = (i - 1 + itens.length) % itens.length
    else if (e.key === 'Home') alvo = 0
    else if (e.key === 'End') alvo = itens.length - 1
    if (alvo < 0) return
    e.preventDefault()
    itens[alvo].focus()
  }

  return createPortal(
    <Ctx.Provider value={{ fechar: onFechar }}>
      {/* cobre a tela: tocar fora fecha, e o toque nao chega no que esta atras */}
      <div className="fixed inset-0 z-[55]" onPointerDown={onFechar} aria-hidden="true" />
      <div ref={painel} role="menu" aria-label={rotulo} onKeyDown={tecla}
        className="fixed z-[56] w-[min(320px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[20px] bg-surface border border-line shadow-2xl anim-menu"
        style={{
          top: 'top' in pos ? pos.top : undefined,
          right: 'right' in pos ? pos.right : undefined,
          bottom: 'bottom' in pos ? pos.bottom : undefined,
          left: 'left' in pos ? pos.left : undefined,
          ['--origem-menu' as string]: pos.origem,
        }}>
        {children}
      </div>
    </Ctx.Provider>,
    document.body,
  )
}

/** Faixa de cima do menu (quem e voce, por exemplo). Nao e item: o foco nao para nela. */
export function MenuCabecalho({ children }: { children: ReactNode }) {
  return <div className="px-4 py-3.5 border-b border-line/60">{children}</div>
}

export function MenuDivisor() {
  return <div role="separator" className="h-px bg-line/60 my-1" />
}

const ITEM = 'w-full min-h-[44px] flex items-center gap-3 px-4 py-2 text-left texto-corpo font-semibold outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2'

export function MenuItem({ icone, to, onClick, contador, perigo, direita, children }: {
  icone?: string
  to?: string
  onClick?: () => void
  contador?: number
  perigo?: boolean
  direita?: ReactNode
  children: ReactNode
}) {
  const { fechar } = useContext(Ctx)
  const conteudo = (
    <>
      {icone && <Icone nome={icone} tamanho={20} className={perigo ? 'text-bad' : 'text-muted'} />}
      <span className={`flex-1 min-w-0 truncate ${perigo ? 'text-bad' : ''}`}>{children}</span>
      <Badge valor={contador} />
      {direita}
    </>
  )
  if (to) {
    return <Link to={to} role="menuitem" tabIndex={-1} className={ITEM} onClick={fechar}>{conteudo}</Link>
  }
  return (
    <button type="button" role="menuitem" tabIndex={-1} className={ITEM}
      onClick={() => { fechar(); onClick?.() }}>
      {conteudo}
    </button>
  )
}
