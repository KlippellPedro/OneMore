import { useState } from 'react'
import { Confirmar } from './ui'
import { descartarSessao, restaurarSessao } from '../lib/acoes/acoes'
import { useUI, vibrar } from '../state/ui'
import { pl } from '../lib/app/format'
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
