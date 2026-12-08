import { useNavigate } from 'react-router-dom'
import { Btn, Card } from './ui'
import { useCancelarTreino } from './useCancelarTreino'
import { horaDe } from '../lib/app/format'
import { isoDia } from '../db'
import type { Sessao } from '../db/types'

/**
 * O treino em andamento fora da tela dele (Inicio, Treino): continuar ou
 * cancelar, sem precisar entrar so pra sair de novo.
 */
export function CartaoTreinoEmAndamento({ sessao, className = '' }: { sessao: Sessao; className?: string }) {
  const nav = useNavigate()
  const cancelar = useCancelarTreino()
  const feitas = sessao.series.filter(s => s.feito).length
  // a hora em que comecou, e nao "ha 20 min": isso aqui nao fica se redesenhando
  // a cada segundo, e um contador parado mente. Treino de outro dia (esquecido
  // aberto) diz o dia - e o que mais ajuda a decidir cancelar.
  const comecou = isoDia(new Date(sessao.inicio)) === isoDia(new Date())
    ? `começou às ${horaDe(sessao.inicio)}`
    : `começou em ${new Date(sessao.inicio).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}`
  return (
    <>
    <Card className={`p-4 border-accent/40 ${className}`}>
      <button onClick={() => nav(`/sessao/${sessao.id}`)} className="w-full flex items-center gap-3 text-left mb-3">
        <span className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-bold text-[15px] truncate">{sessao.nome}</p>
          <p className="text-[12px] text-muted">
            Em andamento - {feitas}/{sessao.series.length} séries - {comecou}
          </p>
        </div>
      </button>
      <div className="flex gap-2">
        <Btn variant="danger" size="sm" className="flex-1" onClick={() => cancelar.pedir(sessao)}>
          Cancelar treino
        </Btn>
        <Btn variant="primary" size="sm" className="flex-[1.4]" onClick={() => nav(`/sessao/${sessao.id}`)}>
          Continuar
        </Btn>
      </div>
    </Card>
    {cancelar.dialogo}
    </>
  )
}
