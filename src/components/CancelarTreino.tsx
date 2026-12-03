import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Btn, Card, Confirmar } from './ui'
import { descartarSessao, restaurarSessao } from '../lib/acoes'
import { useUI, vibrar } from '../state/ui'
import { horaDe, pl } from '../lib/format'
import { isoDia } from '../db'
import type { Sessao } from '../db/types'

/**
 * Cancelar um treino em andamento - o caso e tocar em Comecar sem querer.
 *
 * Sem serie marcada cancela direto: nao ha nada a perder, e uma pergunta a mais
 * so atrapalha quem quer sair. Com serie marcada, confirma antes. Nos dois
 * casos o aviso traz Desfazer, que devolve o treino como estava.
 *
 * Devolve `pedir` (o botao chama) e `dialogo` (renderize em qualquer lugar da
 * tela). `executar` pula a confirmacao, pra quem ja perguntou do seu jeito.
 */
export function useCancelarTreino({ aoCancelar, aoDesfazer }: {
  /** Depois de apagar - a tela do treino volta pro inicio. */
  aoCancelar?: () => void
  /** Depois de pôr de volta - a tela do treino reabre ele. */
  aoDesfazer?: (id: string) => void
} = {}) {
  const { toast } = useUI()
  const [confirmando, setConfirmando] = useState<Sessao | null>(null)

  async function executar(s: Sessao) {
    setConfirmando(null)
    const apagada = await descartarSessao(s.id)
    if (!apagada) return
    vibrar(20)
    aoCancelar?.()
    toast('Treino cancelado', 'ok', undefined, {
      rotulo: 'Desfazer',
      fazer: async () => {
        await restaurarSessao(apagada)
        aoDesfazer?.(apagada.id)
      },
    })
  }

  function pedir(s: Sessao) {
    if (s.series.some(x => x.feito)) setConfirmando(s)
    else executar(s)
  }

  const marcadas = confirmando?.series.filter(x => x.feito).length ?? 0
  const dialogo = (
    <Confirmar aberto={!!confirmando} perigo titulo="Cancelar o treino?"
      texto={`Você já marcou ${pl(marcadas, 'série')}. Cancelando, o treino é descartado e nada disso conta. Pra guardar o que fez, finalize em vez de cancelar.`}
      nao="Voltar" sim="Cancelar treino"
      onNao={() => setConfirmando(null)}
      onSim={() => confirmando && executar(confirmando)} />
  )

  return { pedir, executar, dialogo }
}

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
