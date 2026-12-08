import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { useMapaAlimentos, usePerfil, useRegistrosDoDia } from '../state/hooks'
import { gastoDiario, macrosDoRegistro, totalDoDia } from '../lib/dieta/nutricao'
import { balancoDaSemana, diasDaSemanaAte, impactoDoLancamento } from '../lib/dieta/balanco'
import { segundaDe } from '../lib/social/cartao'
import { temDiarioGlicemia } from '../lib/saude/saude'
import { n0 } from '../lib/app/format'
import { Sheet, Btn } from './ui'

/**
 * O que o lancamento fez com o dia e com a semana, logo depois de lancar.
 *
 * O tom e de conta, nao de bronca: mostra o numero, compara com a meta E com o
 * gasto do corpo (passar da meta nao e engordar) e lembra que o que decide e a
 * semana. As frases vem de lib/dieta/balanco.ts - uma regra so pra todas as telas.
 */

export interface DadosImpacto {
  nome: string
  adicionado: { kcal: number; carb: number }
  /** "fora do plano" ou "no lugar de Almoco". */
  onde: string
}

export function CartaoImpacto({ dados, data, fechar, onDesfazer }: {
  dados: DadosImpacto | null
  data: string
  fechar: () => void
  onDesfazer: () => void
}) {
  // monta so com o cartao aberto: sem consulta de semana rodando a toa na Dieta
  if (!dados) return null
  return <Conteudo dados={dados} data={data} fechar={fechar} onDesfazer={onDesfazer} />
}

function Conteudo({ dados, data, fechar, onDesfazer }: {
  dados: DadosImpacto; data: string; fechar: () => void; onDesfazer: () => void
}) {
  const perfil = usePerfil()
  const mapa = useMapaAlimentos()
  const doDia = useRegistrosDoDia(data)
  const segunda = segundaDe(data)
  const daSemana = useLiveQuery(
    () => db.dieta.where('data').between(segunda, data, true, true).toArray(),
    [segunda, data], [],
  ) ?? []

  const gasto = gastoDiario(perfil)
  const total = totalDoDia(doDia, mapa).kcal
  const dias = diasDaSemanaAte(segunda, data).map(d => {
    const regs = daSemana.filter(r => r.data === d)
    return {
      data: d,
      registrado: regs.length > 0,
      kcal: regs.reduce((t, r) => t + macrosDoRegistro(r, mapa.get(r.alimentoId)).kcal, 0),
    }
  })

  const impacto = impactoDoLancamento({
    adicionado: dados.adicionado,
    totalDoDia: total,
    meta: perfil.metaKcal,
    gasto,
    objetivo: perfil.objetivo,
    semana: balancoDaSemana(dias, gasto),
    carboPrimeiro: temDiarioGlicemia(perfil),
  })

  // regua: de 0 ate o maior entre o que comeu e o gasto, com a meta e o gasto marcados
  const teto = Math.max(total, gasto, perfil.metaKcal) * 1.08 || 1
  const pos = (v: number) => `${Math.min(100, Math.max(0, (v / teto) * 100))}%`
  const passouMeta = impacto.difMeta > 25

  return (
    <Sheet aberto fechar={fechar} titulo="Anotado">
      <p className="text-[12px] text-muted mb-1 truncate">{dados.nome} · {dados.onde}</p>
      <p className="text-[26px] font-black leading-tight tabular-nums mb-4">{impacto.titulo}</p>

      <div className="mb-5" role="img"
        aria-label={`Hoje ${n0(total)} kcal. Meta ${n0(perfil.metaKcal)}. Gasto estimado ${n0(gasto)}.`}>
        <div className="relative h-3 rounded-full bg-surface-2 overflow-hidden">
          <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ${
            passouMeta ? 'bg-warn' : 'bg-accent'}`} style={{ width: pos(total) }} />
          {/* meta e gasto ficam muito perto um do outro: duas cores, e o nome vai na legenda */}
          <span className="absolute inset-y-0 w-0.5 bg-txt" style={{ left: pos(perfil.metaKcal) }} />
          <span className="absolute inset-y-0 w-0.5 bg-accent-2" style={{ left: pos(gasto) }} />
        </div>
        <p className="flex items-center gap-4 mt-2 text-[11px] text-muted font-semibold">
          <span className="flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-txt" aria-hidden="true" />meta {n0(perfil.metaKcal)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-0.5 h-3 bg-accent-2" aria-hidden="true" />gasto estimado {n0(gasto)}
          </span>
        </p>
      </div>

      <div className="space-y-2.5 mb-5">
        {impacto.linhas.map(l => (
          <p key={l} className="text-[13px] leading-relaxed text-txt/90">{l}</p>
        ))}
      </div>

      <p className="text-[11px] text-muted leading-relaxed mb-4">
        Estimativa: o gasto vem do seu perfil (peso, altura, idade e nível de atividade) e
        1 kg de gordura equivale a cerca de 7.700 kcal. Dias sem registro não entram na conta.
      </p>

      <div className="flex gap-2">
        <Btn size="lg" className="shrink-0 px-5" onClick={onDesfazer}>Desfazer</Btn>
        <Btn variant="primary" size="lg" className="flex-1" onClick={fechar} focoInicial>Beleza</Btn>
      </div>
    </Sheet>
  )
}
