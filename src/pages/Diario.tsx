import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, diaMais, restaurarLinhas } from '../db'
import { useUI } from '../state/ui'
import { removerGlicemia, estatisticasGlicemia, classificarGlicemia, FAIXA_ALVO } from '../lib/acoes/acoes'
import { SheetGlicemia, LinhaGlicemia } from '../components/Glicemia'
import { nomeMomento } from '../lib/saude/glicemia'
import { GraficoGlicemia } from '../components/GraficoGlicemia'
import { Titulo } from '../components/Cabecalho'
import { SegmentoDieta } from '../components/SegmentoDieta'
import { Card, Btn, Chip, Vazio, Confirmar } from '../components/ui'
import { n0, pl, dataCurta } from '../lib/app/format'
import type { RegistroGlicemia } from '../db/types'

const PERIODOS = [
  { dias: 7, rotulo: '7 dias' },
  { dias: 14, rotulo: '14 dias' },
  { dias: 30, rotulo: '30 dias' },
  { dias: 90, rotulo: '90 dias' },
  { dias: 0, rotulo: 'Tudo' },
]

/** Um `[]` novo a cada render fazia os useMemo abaixo recalcularem sempre. */
const SEM_REGISTROS: RegistroGlicemia[] = []

export default function Diario() {
  const { toast } = useUI()
  const [periodo, setPeriodo] = useState(14)
  const [novaGlicemia, setNovaGlicemia] = useState(false)
  const [apagar, setApagar] = useState<string | null>(null)

  const todos = useLiveQuery(() => db.glicemia.orderBy('ts').reverse().toArray(), [], SEM_REGISTROS) ?? SEM_REGISTROS

  const registros = useMemo(() => {
    if (!periodo) return todos
    const limite = diaMais(hoje(), -(periodo - 1))
    return todos.filter(r => r.data >= limite)
  }, [todos, periodo])

  const stats = useMemo(() => estatisticasGlicemia(registros), [registros])

  const porDia = useMemo(() => {
    const mapa = new Map<string, RegistroGlicemia[]>()
    for (const r of registros) {
      if (!mapa.has(r.data)) mapa.set(r.data, [])
      mapa.get(r.data)!.push(r)
    }
    return [...mapa.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [registros])

  if (!todos.length) {
    return (
      <div>
        <Titulo titulo="Glicemia" sub="Registro e histórico" />
        <SegmentoDieta />
        <div className="px-4">
          <Vazio icone="sangue" titulo="Nenhuma medição ainda"
            texto="Registre uma medição para ver os pontos no gráfico, a distribuição das leituras e o histórico."
            acao={<Btn variant="primary" onClick={() => setNovaGlicemia(true)}>Registrar glicemia</Btn>} />
        </div>
        <SheetGlicemia aberto={novaGlicemia} fechar={() => setNovaGlicemia(false)} />
      </div>
    )
  }

  return (
    <div>
      <Titulo titulo="Glicemia" sub={pl(stats.total, 'medição', 'medições')}
        acao={<Btn size="sm" variant="primary" onClick={() => setNovaGlicemia(true)}>+ Medir</Btn>} />
      <SegmentoDieta />

      <div className="px-4">
        {/* -------- periodo -------- */}
        <div className="flex gap-1.5 mb-4 overflow-x-auto">
          {PERIODOS.map(p => (
            <Chip key={p.dias} ativo={periodo === p.dias} onClick={() => setPeriodo(p.dias)}>{p.rotulo}</Chip>
          ))}
        </div>

        <p className="text-[11px] text-muted mb-3 px-1">
          {periodo ? `Mostrando ${pl(registros.length, 'medição', 'medições')} nos últimos ${periodo} dias.`
            : `Mostrando ${pl(registros.length, 'medição', 'medições')} de todo o histórico.`}
        </p>

        {!registros.length ? (
          <Card className="p-5 text-center mb-4">
            <p className="text-[14px] font-bold">Nenhuma medição nesse período</p>
            <p className="text-[12px] text-muted leading-relaxed mt-1.5">
              Escolha outro intervalo ou registre um valor para montar o diário.
            </p>
            <Btn variant="primary" className="mt-4" onClick={() => setNovaGlicemia(true)}>
              Registrar glicemia
            </Btn>
          </Card>
        ) : (
          <>

        {/* -------- distribuição das medições -------- */}
        <Card className="p-4 mb-3">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted">Medições na faixa</h2>
          <p className="text-[30px] font-black leading-tight mt-0.5 tabular-nums" style={{ color: 'var(--color-good)' }}>
            {n0(stats.pctAlvo * 100)}%
          </p>
          <p className="text-[11px] text-muted mb-3">
            das medições entre {FAIXA_ALVO.min}-{FAIXA_ALVO.max} mg/dL
          </p>

          <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-surface-2">
            {stats.bandas.map(b => b.pct > 0 && (
              <div key={b.id} style={{ width: `${b.pct * 100}%`, background: b.cor }} title={`${b.rotulo}: ${n0(b.pct * 100)}%`} />
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3">
            {stats.bandas.map(b => (
              <div key={b.id} className="text-center">
                <span className="block w-2 h-2 rounded-full mx-auto mb-1" style={{ background: b.cor }} />
                <p className="text-[12.5px] font-black tabular-nums leading-tight">{n0(b.pct * 100)}%</p>
                <p className="text-[11px] text-muted leading-tight mt-0.5">{b.legenda}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-muted/80 leading-relaxed mt-4">
            Percentual das medições registradas; não representa o tempo real na faixa. As faixas
            são referências gerais, e a meta pessoal deve ser definida com sua equipe de saúde.
          </p>
        </Card>

        {/* -------- stats rapidos -------- */}
        <div className="grid grid-cols-3 gap-2.5 mb-3">
          <Mini rotulo="Média" valor={n0(stats.media)} sufixo="mg/dL" />
          <Mini rotulo="Variabilidade" valor={`${n0(stats.cv)}%`} sufixo="CV das leituras" />
          <Mini rotulo="Faixa" valor={`${n0(stats.minimo)}-${n0(stats.maximo)}`} sufixo="mg/dL" />
        </div>

        {/* -------- pontos registrados -------- */}
        {registros.length > 0 && (
          <Card className="p-4 mb-3">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">Medições no período</h2>
            <GraficoGlicemia registros={registros} />
            <p className="text-[11px] text-muted leading-relaxed mt-2">
              Cada ponto é uma leitura registrada. O app não mede os intervalos entre as medições.
            </p>
          </Card>
        )}

        {/* -------- media por momento -------- */}
        {stats.porMomento.length > 1 && (
          <Card className="p-4 mb-3">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-3">Média por momento</h2>
            <div className="space-y-2.5">
              {stats.porMomento.map(m => (
                <div key={m.momento} className="flex items-center gap-3">
                  <span className="text-[12.5px] flex-1 min-w-0 truncate">{nomeMomento(m.momento)}</span>
                  <span className="text-[11px] text-muted shrink-0">{pl(m.count, 'medição', 'medições')}</span>
                  <span className="text-[13px] font-bold tabular-nums w-11 text-right shrink-0"
                    style={{ color: classificarGlicemia(m.media).cor }}>
                    {n0(m.media)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* -------- historico por dia -------- */}
        <div className="flex items-center justify-between mb-2 px-1 mt-5">
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted">Histórico por dia</h2>
          <Link to={`/diario/imprimir?dias=${periodo}`} className="toque text-[12px] font-semibold text-accent">
            Imprimir / salvar PDF ›
          </Link>
        </div>

        <div className="space-y-3 pb-4">
          {porDia.map(([data, regs]) => {
            const mediaDia = regs.reduce((t, r) => t + r.valor, 0) / regs.length
            return (
              <Card key={data} className="overflow-hidden">
                <div className="flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 bg-surface-2/40">
                  <span className="text-[12.5px] font-bold flex-1">{dataCurta(data)}</span>
                  <span className="text-[11px] text-muted">média</span>
                  <span className="text-[13px] font-black tabular-nums" style={{ color: classificarGlicemia(mediaDia).cor }}>
                    {n0(mediaDia)}
                  </span>
                </div>
                {regs.map(r => <LinhaGlicemia key={r.id} r={r} onClick={() => setApagar(r.id)} />)}
              </Card>
            )
          })}
        </div>
          </>
        )}
      </div>

      <SheetGlicemia aberto={novaGlicemia} fechar={() => setNovaGlicemia(false)} />

      <Confirmar aberto={!!apagar} perigo titulo="Apagar essa medição?"
        onNao={() => setApagar(null)}
        onSim={async () => {
          const tirada = apagar ? await removerGlicemia(apagar) : undefined
          setApagar(null)
          if (tirada) toast('Medição apagada', 'ok', undefined, {
            rotulo: 'Desfazer', fazer: () => { restaurarLinhas('glicemia', [tirada]) },
          })
        }} />
    </div>
  )
}

function Mini({ rotulo, valor, sufixo, destaque }: {
  rotulo: string; valor: string; sufixo?: string; destaque?: boolean
}) {
  return (
    <Card className="p-3">
      <p className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">{rotulo}</p>
      <p className={`text-[15px] font-black tabular-nums ${destaque ? 'text-warn' : ''}`}>{valor}</p>
      {sufixo && <p className="text-[11px] text-muted mt-0.5">{sufixo}</p>}
    </Card>
  )
}
