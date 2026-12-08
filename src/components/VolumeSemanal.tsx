import { useState } from 'react'
import { Card } from './ui'
import { Segmentado } from './Segmentado'
import { corGrupo, nomeGrupo } from '../db/catalogoExercicios'
import { nq } from '../lib/app/format'
import { seriesPorGrupo, FAIXA_SEMANAL, PESO_SECUNDARIO } from '../lib/treino/treino'
import type { Exercicio, Rotina } from '../db/types'

type Modo = 'principal' | 'secundarios'

/** A escolha fica no aparelho: quem prefere ver os secundarios nao precisa trocar toda vez. */
const CHAVE_MODO = 'onemore:volume-semanal'

function modoSalvo(): Modo {
  try { return localStorage.getItem(CHAVE_MODO) === 'secundarios' ? 'secundarios' : 'principal' } catch { return 'principal' }
}

/**
 * Series de cada musculo na semana montada, com a faixa de referencia. E a
 * conta que ninguem faz de cabeca montando treino: o posterior de coxa com 3
 * series na semana inteira, o peito com 28.
 *
 * Dois jeitos de contar: so o musculo principal de cada exercicio, ou tambem os
 * secundarios (o remador trabalha o biceps), cada um valendo meia serie - ver
 * PESO_SECUNDARIO em lib/treino/treino.ts.
 */
export function VolumeSemanal({ rotinas, mapaEx }: { rotinas: Rotina[]; mapaEx: Map<string, Exercicio> }) {
  const [aberto, setAberto] = useState(false)
  const [modo, setModo] = useState<Modo>(modoSalvo)
  const comSecundarios = modo === 'secundarios'

  function trocarModo(m: Modo) {
    setModo(m)
    try { localStorage.setItem(CHAVE_MODO, m) } catch { /* sem armazenamento: vale so ate fechar o app */ }
  }

  const linhas = seriesPorGrupo(rotinas, id => {
    const ex = mapaEx.get(id)
    return ex ? { principal: ex.grupo, secundarios: ex.gruposSecundarios } : undefined
  }, { secundarios: comSecundarios })
  const comTreino = linhas.filter(l => l.series > 0)
  if (!comTreino.length) return null

  const poucos = linhas.filter(l => l.principal && l.series < FAIXA_SEMANAL.min)
  const demais = linhas.filter(l => l.principal && l.series > FAIXA_SEMANAL.max)
  const escala = Math.max(FAIXA_SEMANAL.max + 4, ...linhas.map(l => l.series))
  const pct = (v: number) => `${(v / escala) * 100}%`
  // fechado: so os musculos grandes; aberto: antebraco, abdomen, lombar... tambem
  const visiveis = aberto ? linhas : linhas.filter(l => l.principal)
  // o ombro junta as tres cabecas, e o supino so trabalha a da frente
  const ombroPorApoio = comSecundarios && linhas.some(l => l.grupo === 'ombro' && l.indireto > 0)

  return (
    <div className="mb-6">
      <div className="flex items-baseline justify-between mb-2.5 px-1">
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted">Séries por músculo</h2>
        <span className="text-[11px] text-muted">na semana</span>
      </div>
      <Card className="p-4">
        <Segmentado<Modo> rotulo="Como contar as séries" valor={modo} onChange={trocarModo} className="mb-3.5"
          opcoes={[{ id: 'principal', rotulo: 'Só principal' }, { id: 'secundarios', rotulo: 'Com secundários' }]} />

        <p className="text-[12px] text-muted leading-relaxed mb-3.5">
          {comSecundarios
            ? `Série inteira pro músculo principal e meia série pra cada músculo secundário (a remada também trabalha o bíceps). `
            : 'Conta só o músculo principal de cada exercício. '}
          {poucos.length === 0 && demais.length === 0
            ? 'Todos os músculos grandes estão na faixa de 10 a 20 séries por semana. Semana equilibrada.'
            : [
              poucos.length ? `${poucos.map(l => nomeGrupo(l.grupo)).join(', ')} com menos de ${FAIXA_SEMANAL.min}` : '',
              demais.length ? `${demais.map(l => nomeGrupo(l.grupo)).join(', ')} com mais de ${FAIXA_SEMANAL.max} (daí em diante cada série a mais rende menos)` : '',
            ].filter(Boolean).join('; ') + '. A faixa de referência pra hipertrofia é 10 a 20 séries por músculo na semana.'}
        </p>

        <div className="space-y-2">
          {visiveis.map(l => {
            const fora = l.principal && (l.series < FAIXA_SEMANAL.min || l.series > FAIXA_SEMANAL.max)
            return (
              <div key={l.grupo} className="flex items-center gap-2.5">
                <span className="w-[78px] shrink-0 text-[12px] font-medium truncate">{nomeGrupo(l.grupo)}</span>
                <div role="img" className="relative flex-1 h-2.5 rounded-full bg-surface-2 overflow-hidden"
                  aria-label={comSecundarios && l.indireto > 0
                    ? `${nomeGrupo(l.grupo)}: ${nq(l.series)} séries, sendo ${nq(l.direto)} como principal e ${nq(l.indireto)} como secundário`
                    : `${nomeGrupo(l.grupo)}: ${nq(l.series)} séries`}>
                  {/* a faixa de 10 a 20, de fundo */}
                  <div className="absolute inset-y-0 bg-good/15"
                    style={{ left: pct(FAIXA_SEMANAL.min), width: pct(FAIXA_SEMANAL.max - FAIXA_SEMANAL.min) }} />
                  <div className="absolute inset-y-0 left-0 transition-[width] duration-500"
                    style={{ width: pct(l.direto), background: corGrupo(l.grupo) }} />
                  {/* a parte que vem dos secundarios: a mesma cor, mais clara, logo depois */}
                  {l.indireto > 0 && (
                    <div className="absolute inset-y-0 transition-[width,left] duration-500"
                      style={{ left: pct(l.direto), width: pct(l.indireto), background: corGrupo(l.grupo), opacity: 0.45 }} />
                  )}
                </div>
                <span className={`w-9 shrink-0 text-right text-[12.5px] font-bold tabular-nums ${
                  !l.principal ? 'text-muted' : fora ? 'text-warn' : 'text-good'
                }`}>{nq(l.series)}</span>
              </div>
            )
          })}
        </div>

        {comSecundarios && (
          <p className="text-[11px] text-muted leading-relaxed mt-3">
            Parte escura: séries como músculo principal. Parte clara: séries como secundário (valem {nq(PESO_SECUNDARIO)} cada).
            {ombroPorApoio && ' O Ombro junta as três cabeças: o supino e o desenvolvimento trabalham a da frente, então a lateral e a de trás podem estar mais fracas do que a barra mostra.'}
          </p>
        )}

        {linhas.length > visiveis.length || aberto ? (
          <button onClick={() => setAberto(a => !a)}
            className="toque mt-3 text-[12px] font-semibold text-accent">
            {aberto ? 'Mostrar menos' : `Ver todos (${linhas.length})`}
          </button>
        ) : null}
      </Card>
    </div>
  )
}
