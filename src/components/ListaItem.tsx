import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card } from './ui'
import { Icone } from './Icone'

/**
 * Lista no estilo dos ajustes do celular: grupo com titulo curto, e dentro
 * dele itens com icone num quadradinho colorido, titulo, uma linha de apoio e
 * o que fica na ponta (seta, chave, contador). Um componente so pra Conta,
 * Configuracoes, menu e as demais listas - antes cada tela tinha o seu.
 */
export function Grupo({ titulo, children, rodape, className = '' }: {
  titulo?: string; children: ReactNode; rodape?: string; className?: string
}) {
  return (
    <section className={`mb-5 ${className}`}>
      {titulo && <h2 className="texto-mini text-muted mb-2 px-1">{titulo}</h2>}
      <Card className="overflow-hidden">{children}</Card>
      {rodape && <p className="texto-apoio text-muted/80 mt-2 px-1">{rodape}</p>}
    </section>
  )
}

type PropsItem = {
  /** Nome do icone em Icone.tsx. */
  icone?: string
  /** Cor do quadradinho. Padrao: a cor da secao em que a tela esta. */
  corIcone?: string
  titulo: string
  sub?: string
  /** O que vai na ponta: um elemento (chave, contador) ou 'chevron'. Padrao: seta se for clicavel. */
  direita?: ReactNode | 'chevron'
  perigo?: boolean
  disabled?: boolean
  /** A linha de apoio quebra em ate duas linhas, em vez de cortar com reticencias (explicacoes ao lado de uma chave). */
  subLongo?: boolean
}

const BASE = 'w-full min-h-[52px] flex items-center gap-3 px-4 py-2.5 border-b border-line/40 last:border-0 text-left transition-colors hover:bg-surface-2/60 active:bg-surface-2 disabled:opacity-45'

export function ListaItem(props: PropsItem & { to?: string; onClick?: () => void }) {
  const { icone, corIcone, titulo, sub, direita, perigo, disabled, subLongo, to, onClick } = props
  const clicavel = !!(to || onClick)
  const cor = perigo ? 'var(--color-bad)' : corIcone ?? 'var(--cor-secao, var(--color-accent))'

  const miolo = (
    <>
      {icone && (
        <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center"
          style={{ color: cor, background: `color-mix(in srgb, ${cor} 15%, transparent)` }}>
          <Icone nome={icone} tamanho={18} />
        </span>
      )}
      <span className="flex-1 min-w-0">
        <span className={`block texto-corpo font-semibold truncate ${perigo ? 'text-bad' : ''}`}>{titulo}</span>
        {sub && <span className={`block texto-apoio text-muted ${subLongo ? 'line-clamp-2' : 'truncate'}`}>{sub}</span>}
      </span>
      {direita === 'chevron' || (direita === undefined && clicavel)
        ? <Icone nome="chevron-direita" tamanho={18} className="text-muted shrink-0" />
        : direita}
    </>
  )

  if (to) return <Link to={to} className={BASE}>{miolo}</Link>
  if (onClick) return <button type="button" onClick={onClick} disabled={disabled} className={BASE}>{miolo}</button>
  return <div className={BASE}>{miolo}</div>
}
