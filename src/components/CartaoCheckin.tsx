import { hoje, salvarPerfil } from '../db'
import { usePerfil } from '../state/hooks'
import { useAcompanhamento } from '../state/acompanhamento'
import { useUI, vibrar } from '../state/ui'
import { segundaDe } from '../lib/social/cartao'
import { n0, n1 } from '../lib/app/format'
import { Card, Btn } from './ui'

/**
 * O check-in da semana: peso medio contra o da semana anterior, ritmo real contra o
 * pedido, quantos dias foram anotados e UMA sugestao. Nunca muda a meta sozinho: o
 * "Ajustar" e um toque da pessoa e tem Desfazer. Responder (ou dispensar) vale pela
 * semana inteira: nao volta ate a proxima segunda.
 */

const sinal = (v: number, casas = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`

export function CartaoCheckin() {
  const perfil = usePerfil()
  const { toast } = useUI()
  const { checkin } = useAcompanhamento()
  const semana = segundaDe(hoje())
  if (!checkin || perfil.checkinSemana === semana) return null

  const s = checkin.sugestao
  const dispensar = () => { void salvarPerfil({ checkinSemana: semana }) }

  async function ajustar() {
    if (s.tipo !== 'ajustar' || s.novaMeta === undefined) return
    const antes = { metaKcal: perfil.metaKcal, metaCarb: perfil.metaCarb, checkinSemana: perfil.checkinSemana }
    // proteina e gordura ficam; o carboidrato absorve a diferenca
    const carb = Math.max(0, Math.round((s.novaMeta - perfil.metaProt * 4 - perfil.metaGord * 9) / 4))
    await salvarPerfil({ metaKcal: s.novaMeta, metaCarb: carb, checkinSemana: semana })
    vibrar()
    toast('Meta ajustada', 'ok', `${n0(s.novaMeta)} kcal por dia`, {
      rotulo: 'Desfazer', fazer: () => { void salvarPerfil(antes) },
    })
  }

  const alvo = checkin.ritmoAlvo
  return (
    <Card className="p-4 mb-3 border-accent/30">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-[13.5px] font-bold">Check-in da semana</h2>
        <p className="text-[11px] text-muted">{checkin.diasRegistrados} de 7 dias registrados</p>
      </div>
      <p className="text-[13px] leading-relaxed">
        Peso médio <b className="tabular-nums">{n1(checkin.pesoMedio)} kg</b>
        {checkin.delta !== null && <span className="text-muted"> ({sinal(checkin.delta)})</span>}
        {checkin.ritmoReal !== null && (
          <span className="text-muted">
            {' · '}ritmo real <span className="tabular-nums">{sinal(checkin.ritmoReal)} kg/sem</span>
            {alvo !== 0 && <> (alvo {sinal(alvo, 2)})</>}
          </span>
        )}
      </p>
      <p className="text-[12.5px] text-muted leading-relaxed mt-2">{s.motivo}</p>
      <div className="flex gap-2 mt-3">
        {s.tipo === 'ajustar'
          ? (
            <>
              <Btn size="sm" variant="primary" onClick={() => { void ajustar() }}>Ajustar pra {n0(s.novaMeta ?? 0)}</Btn>
              <Btn size="sm" variant="ghost" onClick={dispensar}>Agora não</Btn>
            </>
          )
          : <Btn size="sm" onClick={dispensar}>Beleza</Btn>}
      </div>
    </Card>
  )
}
