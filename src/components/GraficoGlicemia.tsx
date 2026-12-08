import { classificarGlicemia, FAIXA_ALVO } from '../lib/acoes/acoes'
import { dataCurta, horaDe, n0 } from '../lib/app/format'
import type { RegistroGlicemia } from '../db/types'

/**
 * Gráfico de medições pontuais: posiciona cada leitura pelo horário real e
 * não liga os pontos, porque o app não mede os intervalos entre eles.
 */
export function GraficoGlicemia({ registros, className = '' }: {
  registros: RegistroGlicemia[]
  className?: string
}) {
  const pontos = registros
    .filter(r => Number.isFinite(r.ts) && Number.isFinite(r.valor))
    .slice()
    .sort((a, b) => a.ts - b.ts)

  if (!pontos.length) return null

  const largura = 360
  const altura = 204
  const esquerda = 42
  const direita = 14
  const topo = 14
  const fundo = 174
  const menorValor = pontos.reduce((min, p) => Math.min(min, p.valor), Number.POSITIVE_INFINITY)
  const maiorValor = pontos.reduce((max, p) => Math.max(max, p.valor), Number.NEGATIVE_INFINITY)
  const minY = Math.max(0, Math.min(40, Math.floor((menorValor - 10) / 10) * 10))
  const maxY = Math.max(260, Math.ceil((maiorValor + 10) / 10) * 10)
  const primeiroTs = pontos[0].ts
  const ultimoTs = pontos[pontos.length - 1].ts
  const minX = primeiroTs === ultimoTs ? primeiroTs - 30 * 60_000 : primeiroTs
  const maxX = primeiroTs === ultimoTs ? ultimoTs + 30 * 60_000 : ultimoTs
  const x = (ts: number) => esquerda + ((ts - minX) / (maxX - minX)) * (largura - esquerda - direita)
  const y = (valor: number) => fundo - ((valor - minY) / (maxY - minY)) * (fundo - topo)
  const niveis = [54, FAIXA_ALVO.min, FAIXA_ALVO.max, 250].filter(v => v >= minY && v <= maxY)
  const cor = (valor: number) => {
    return valor < FAIXA_ALVO.min ? '#d44952'
      : valor <= FAIXA_ALVO.max ? '#22a06b' : '#dc9421'
  }

  return (
    <div className={className}>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="block w-full h-auto"
        role="img" aria-label="Medições pontuais de glicemia ao longo do período">
        <title>Medições pontuais de glicemia</title>
        <rect x={esquerda} y={y(FAIXA_ALVO.max)} width={largura - esquerda - direita}
          height={y(FAIXA_ALVO.min) - y(FAIXA_ALVO.max)} fill="#22a06b" opacity="0.1" />
        {niveis.map(nivel => (
          <g key={nivel}>
            <line x1={esquerda} x2={largura - direita} y1={y(nivel)} y2={y(nivel)}
              stroke={nivel === FAIXA_ALVO.min || nivel === FAIXA_ALVO.max ? '#22a06b' : '#94a3b8'}
              strokeDasharray={nivel === FAIXA_ALVO.min || nivel === FAIXA_ALVO.max ? '4 4' : '2 5'}
              strokeWidth="1" opacity="0.75" />
            <text x={esquerda - 6} y={y(nivel) + 3} textAnchor="end"
              fill="#64748b" fontSize="9">{nivel}</text>
          </g>
        ))}
        <line x1={esquerda} x2={largura - direita} y1={fundo} y2={fundo} stroke="#94a3b8" strokeWidth="1" />
        {pontos.map(p => {
          const info = classificarGlicemia(p.valor)
          return (
            <circle key={p.id} cx={x(p.ts)} cy={y(p.valor)} r="4.25" fill={cor(p.valor)}
              stroke="white" strokeWidth="1.5">
              <title>{`${dataCurta(p.data)} às ${horaDe(p.ts)} · ${n0(p.valor)} mg/dL · ${info.rotulo}`}</title>
            </circle>
          )
        })}
        <text x={esquerda} y={altura - 8} textAnchor="start" fill="#64748b" fontSize="9">
          {dataCurta(pontos[0].data)}
        </text>
        {pontos[0].data !== pontos[pontos.length - 1].data && (
          <text x={largura - direita} y={altura - 8} textAnchor="end" fill="#64748b" fontSize="9">
            {dataCurta(pontos[pontos.length - 1].data)}
          </text>
        )}
        <text x={largura - direita} y={topo + 2} textAnchor="end" fill="#64748b" fontSize="8">
          mg/dL
        </text>
      </svg>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] mt-1" style={{ color: '#64748b' }}>
        <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full" style={{ background: '#22a06b' }} />Na faixa de referência</span>
        <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full" style={{ background: '#dc9421' }} />Acima da faixa</span>
        <span className="inline-flex items-center gap-1"><i className="w-2 h-2 rounded-full" style={{ background: '#d44952' }} />Abaixo da faixa</span>
      </div>
    </div>
  )
}
