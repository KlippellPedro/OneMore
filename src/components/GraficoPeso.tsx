import { useEffect, useRef, useState } from 'react'
import { n1, dataNumerica } from '../lib/app/format'
import { diasEntre, type PontoTendencia } from '../lib/dieta/tendencia'

/**
 * O peso com a tendencia por cima: pontos pequenos (a balanca de cada dia, que oscila) e a
 * linha da tendencia (o que sobra sem a oscilacao). O eixo X e a DATA - dias sem pesagem
 * ocupam espaco, nao se escondem - e o peso alvo entra como linha tracejada quando cabe.
 */
export function GraficoPeso({ serie, pesoAlvo, altura = 160 }: {
  serie: PontoTendencia[]
  pesoAlvo?: number
  altura?: number
}) {
  const [W, setW] = useState(320)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const o = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    o.observe(el)
    return () => o.disconnect()
  }, [])

  if (serie.length < 2) return <div ref={caixa} />
  const H = altura
  const padY = 16
  const padX = 6
  const inicio = serie[0].data
  const total = Math.max(1, diasEntre(inicio, serie[serie.length - 1].data))

  const valores = serie.flatMap(p => (p.peso !== undefined ? [p.peso, p.tendencia] : [p.tendencia]))
  // o alvo so puxa o eixo quando esta perto: um alvo longe achataria a curva toda
  const faixa = Math.max(...valores) - Math.min(...valores) || 1
  const alvoPerto = pesoAlvo !== undefined && pesoAlvo >= Math.min(...valores) - faixa * 1.5 && pesoAlvo <= Math.max(...valores) + faixa * 1.5
  const todos = alvoPerto ? [...valores, pesoAlvo!] : valores
  const lo = Math.min(...todos) - faixa * 0.1
  const hi = Math.max(...todos) + faixa * 0.1
  const px = (data: string) => padX + (diasEntre(inicio, data) / total) * (W - padX * 2)
  const py = (v: number) => padY + (1 - (v - lo) / (hi - lo)) * (H - padY * 2)

  const linha = serie.map((p, i) => `${i ? 'L' : 'M'}${px(p.data).toFixed(1)} ${py(p.tendencia).toFixed(1)}`).join(' ')
  const ultimo = serie[serie.length - 1]

  return (
    <div ref={caixa}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" style={{ height: altura }} role="img"
        aria-label={`Peso e tendência: ${n1(ultimo.tendencia)} kg de tendência`}>
        {[0, 0.5, 1].map(t => (
          <line key={t} x1={padX} x2={W - padX} y1={padY + t * (H - padY * 2)} y2={padY + t * (H - padY * 2)}
            stroke="var(--color-line)" strokeWidth="1" strokeDasharray="3 5" opacity="0.55" />
        ))}
        {alvoPerto && (
          <g>
            <line x1={padX} x2={W - padX} y1={py(pesoAlvo!)} y2={py(pesoAlvo!)}
              stroke="var(--color-good)" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.8" />
            <text x={W - padX} y={py(pesoAlvo!) - 4} textAnchor="end" fontSize="9.5" fill="var(--color-good)">
              alvo {n1(pesoAlvo!)}
            </text>
          </g>
        )}
        {serie.filter(p => p.peso !== undefined).map(p => (
          <circle key={p.data} cx={px(p.data)} cy={py(p.peso!)} r="2.4" fill="var(--color-muted)" opacity="0.55" />
        ))}
        <path d={linha} fill="none" stroke="var(--color-accent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={px(ultimo.data)} cy={py(ultimo.tendencia)} r="4.2" fill="var(--color-accent)" />
      </svg>
      <div className="flex items-center justify-between text-[10.5px] text-muted mt-1 px-1 tabular-nums">
        <span>{dataNumerica(serie[0].data)}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><i className="inline-block w-1.5 h-1.5 rounded-full bg-muted/60" />balança</span>
          <span className="flex items-center gap-1"><i className="inline-block w-3 h-[3px] rounded bg-accent" />tendência</span>
        </span>
        <span>{dataNumerica(ultimo.data)}</span>
      </div>
    </div>
  )
}
