import { Link, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, diaMais } from '../db'
import { usePerfil } from '../state/hooks'
import { estatisticasGlicemia, FAIXA_ALVO, classificarGlicemia } from '../lib/acoes/acoes'
import { GraficoGlicemia } from '../components/GraficoGlicemia'
import { nomeMomento } from '../lib/saude/glicemia'
import { n0, dataCurta, horaDe } from '../lib/app/format'
import type { RegistroGlicemia } from '../db/types'

export default function ImprimirDiario() {
  const [params] = useSearchParams()
  const paramDias = params.get('dias')
  const numeroDias = Number(paramDias)
  const dias = paramDias === '0' ? 0
    : paramDias && /^\d+$/.test(paramDias) && Number.isSafeInteger(numeroDias) && numeroDias > 0
      ? numeroDias : 30
  const perfil = usePerfil()

  const todos = useLiveQuery(() => db.glicemia.orderBy('ts').toArray(), [], []) ?? []
  const limite = dias ? diaMais(hoje(), -(dias - 1)) : null
  const registros = todos.filter(r => !limite || r.data >= limite)
  const stats = estatisticasGlicemia(registros)

  const porDia = (() => {
    const mapa = new Map<string, RegistroGlicemia[]>()
    for (const r of registros) {
      if (!mapa.has(r.data)) mapa.set(r.data, [])
      mapa.get(r.data)!.push(r)
    }
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  })()

  const geradoEm = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })
  const faixaDatas = porDia.length
    ? `${dataCurta(porDia[0][0])} a ${dataCurta(porDia[porDia.length - 1][0])}`
    : 'sem medições'
  const intervalo = dias
    ? `Últimos ${dias} dias · ${faixaDatas}`
    : `Todo o histórico · ${faixaDatas}`

  return (
    <main id="print-root" className="min-h-screen bg-white text-gray-900 font-sans">
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          html, body, #root { background: #fff !important; color: #111827 !important; }
          #print-root { min-height: 0 !important; }
          #print-root .text-muted { color: #64748b !important; }
          .sem-quebra { break-inside: avoid; page-break-inside: avoid; }
          table { page-break-inside: auto; }
          thead { display: table-header-group; }
          tr { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>

      <div className="max-w-[900px] mx-auto px-5 py-6 sm:px-8 sm:py-8">
        <div className="print:hidden flex justify-between items-center mb-6">
          <Link to="/diario" className="text-sm text-gray-500">‹ Voltar pro diário</Link>
          <button onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-bold">
            Imprimir ou salvar PDF
          </button>
        </div>

        <header className="mb-6 pb-5 border-b border-gray-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-purple-700 mb-2">OneMore · Saúde</p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Diário de glicemia</h1>
              <p className="text-sm text-gray-600 mt-1">{perfil.nome} · {intervalo}</p>
            </div>
            <div className="text-right text-[11px] text-gray-500 shrink-0">
              <p>Gerado em</p>
              <p className="font-semibold text-gray-700">{geradoEm}</p>
            </div>
          </div>
        </header>

        {registros.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-6 text-center text-sm text-gray-500">
            Nenhuma medição registrada nesse período.
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5 sem-quebra">
              <MetaBox rotulo="Medições" valor={String(stats.total)} />
              <MetaBox rotulo="Média" valor={`${n0(stats.media)} mg/dL`} />
              <MetaBox rotulo="Medições na faixa" valor={`${n0(stats.pctAlvo * 100)}%`} />
              <MetaBox rotulo="Variabilidade (CV)" valor={`${n0(stats.cv)}%`} />
            </section>

            <section className="rounded-2xl border border-gray-200 p-4 mb-5 sem-quebra">
              <h2 className="text-sm font-bold mb-3">Leituras no período</h2>
              <GraficoGlicemia registros={registros} />
              <p className="text-[10.5px] text-gray-500 leading-relaxed mt-2">
                Cada ponto representa uma leitura registrada; o app não mede os intervalos entre elas.
              </p>
            </section>

            <section className="rounded-2xl border border-gray-200 p-4 mb-6 sem-quebra">
              <div className="flex justify-between text-[10px] text-gray-600 mb-2">
                <span>Distribuição das leituras por faixa</span>
                <span>{FAIXA_ALVO.min}–{FAIXA_ALVO.max} mg/dL é uma referência geral</span>
              </div>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-gray-100 border border-gray-200">
                {stats.bandas.map(b => b.pct > 0 && (
                  <div key={b.id} style={{ width: `${b.pct * 100}%`, background: corSolida(b.id) }} />
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-x-3 gap-y-2 mt-3">
                {stats.bandas.map(b => (
                  <div key={b.id} className="flex items-center gap-1.5 text-[10px] text-gray-600">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: corSolida(b.id) }} />
                    <span>{b.rotulo} ({b.legenda}) <b className="text-gray-900">{n0(b.pct * 100)}%</b></span>
                  </div>
                ))}
              </div>
              <p className="text-[10.5px] text-gray-500 mt-3 leading-relaxed">
                Percentuais calculados sobre as medições registradas, não sobre o tempo contínuo.
                As faixas não definem sua meta pessoal; confirme-a com sua equipe de saúde.
              </p>
            </section>

            <section>
              <div className="flex items-end justify-between gap-3 mb-2">
                <h2 className="text-sm font-bold">Histórico detalhado</h2>
                <p className="text-[10px] text-gray-500">Valores em mg/dL</p>
              </div>
              <table className="w-full text-[10.5px] sm:text-[11px] border-collapse" style={{ tableLayout: 'fixed' }}>
                <colgroup>
                  <col style={{ width: '10%' }} /><col style={{ width: '8%' }} />
                  <col style={{ width: '9%' }} /><col style={{ width: '13%' }} />
                  <col style={{ width: '13%' }} /><col style={{ width: '14%' }} />
                  <col style={{ width: '8%' }} /><col style={{ width: '25%' }} />
                </colgroup>
                <thead>
                  <tr className="text-left text-[9px] uppercase tracking-wide text-gray-500 border-b-2 border-gray-800">
                    <th className="py-2 pr-1">Data</th>
                    <th className="py-2 pr-1">Hora</th>
                    <th className="py-2 pr-1 text-right">mg/dL</th>
                    <th className="py-2 px-1">Faixa*</th>
                    <th className="py-2 px-1">Contexto</th>
                    <th className="py-2 px-1 text-right">Insulina informada</th>
                    <th className="py-2 px-1 text-right">Carbo</th>
                    <th className="py-2 pl-2">Observação</th>
                  </tr>
                </thead>
                <tbody>
                  {porDia.map(([data, regs]) => regs.map(r => (
                    <tr key={r.id} className="border-b border-gray-100 align-top">
                      <td className="py-2 pr-1 text-gray-500 whitespace-nowrap">{dataCurta(data)}</td>
                      <td className="py-2 pr-1 tabular-nums whitespace-nowrap">{horaDe(r.ts)}</td>
                      <td className="py-2 pr-1 text-right tabular-nums font-bold">{n0(r.valor)}</td>
                      <td className="py-2 px-1">{classificarGlicemia(r.valor).rotulo}</td>
                      <td className="py-2 px-1 break-words">{nomeMomento(r.momento)}</td>
                      <td className="py-2 px-1 text-right tabular-nums break-words">
                        {r.insulinaUnidades != null
                          ? `${n0(r.insulinaUnidades)} u ${r.insulinaTipo === 'basal' ? 'basal' : 'rápida'}`
                          : '—'}
                      </td>
                      <td className="py-2 px-1 text-right tabular-nums">{r.carboG != null ? `${n0(r.carboG)} g` : '—'}</td>
                      <td className="py-2 pl-2 text-gray-600 break-words">{r.obs || '—'}</td>
                    </tr>
                  ))) }
                </tbody>
              </table>
              <p className="text-[9.5px] text-gray-500 mt-2">* Classificação pelas faixas gerais exibidas neste relatório.</p>
            </section>
          </>
        )}

        <footer className="mt-8 pt-4 border-t border-gray-200 text-[10px] text-gray-500 leading-relaxed">
          Registro pessoal gerado pelo OneMore. Não é laudo, não avalia se um valor é bom ou ruim e
          não recomenda frequência de medição, dose de insulina ou ajuste de tratamento.
        </footer>
      </div>
    </main>
  )
}

function corSolida(bandaId: string) {
  switch (bandaId) {
    case 'muito-baixa': return '#8f2431'
    case 'baixa': return '#d44952'
    case 'alvo': return '#22a06b'
    case 'alta': return '#dc9421'
    case 'muito-alta': return '#c94b37'
    default: return '#94a3b8'
  }
}

function MetaBox({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-gray-50 px-2 py-3 text-center">
      <p className="text-[9px] uppercase tracking-wider text-gray-500 font-semibold">{rotulo}</p>
      <p className="text-[15px] sm:text-[17px] font-black mt-1 tabular-nums">{valor}</p>
    </div>
  )
}
