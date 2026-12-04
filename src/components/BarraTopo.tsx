import type { ReactNode } from 'react'
import { AcoesConta } from './AcoesConta'

/**
 * Topo das telas de aba (Inicio, Treino, Dieta, Progresso, Social): titulo
 * grande a esquerda e, a direita, as acoes da tela mais o sino e o avatar da
 * conta. Telas internas continuam com o Cabecalho (voltar + titulo).
 *
 * O fio colorido embaixo e a cor da secao - diz onde voce esta antes de ler.
 */
export function BarraTopo({ titulo, sub, acoes, esquerda, conta, fio = true }: {
  titulo?: string
  sub?: string
  /** Acoes da tela, antes do sino e do avatar. */
  acoes?: ReactNode
  /** No lugar do titulo (a Home usa pra saudacao). */
  esquerda?: ReactNode
  /** Poe o sino e o avatar da conta na ponta (no celular; no PC eles ficam na barra lateral). */
  conta?: boolean
  /** O tracinho na cor da secao embaixo do titulo. A Home nao tem: la o topo e uma saudacao. */
  fio?: boolean
}) {
  return (
    <header className="px-4 pt-4 pb-3 safe-t">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-0.5">
          {esquerda ?? (
            <>
              <h1 className="texto-display">{titulo}</h1>
              {sub && <p className="texto-apoio text-muted mt-0.5">{sub}</p>}
            </>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0 -mr-1">
          {acoes}
          {conta && <AcoesConta />}
        </div>
      </div>
      {fio && (
        <div className="h-[3px] w-12 rounded-full mt-3"
          style={{ background: 'var(--cor-secao, var(--color-accent))' }} />
      )}
    </header>
  )
}
