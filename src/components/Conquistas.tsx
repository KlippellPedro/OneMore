import { useState } from 'react'
import {
  conquistasPorGrupo, fracaoDaConquista, proximasConquistas, resumoConquistas,
  type Conquista, type StatsConquista,
} from '../lib/xp/xp'
import { n0 } from '../lib/app/format'
import { Card, Barra, Chip } from './ui'
import { Icone } from './Icone'

/**
 * Tudo de conquistas que tem tela: a aba do Progresso (resumo, "perto de sair" e
 * o catalogo por grupo) e a lista curta de "proximas" que o Perfil reaproveita.
 */

type Filtro = 'todas' | 'andamento' | 'feitas'

export function AbaConquistas({ feitas, stats }: { feitas: string[]; stats: StatsConquista }) {
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const resumo = resumoConquistas(feitas)
  const ja = new Set(feitas)
  const grupos = conquistasPorGrupo(feitas)
    .map(g => ({
      ...g,
      itens: g.itens.filter(q => filtro === 'todas' || (filtro === 'feitas') === ja.has(q.id)),
    }))
    .filter(g => g.itens.length > 0)

  return (
    <div className="pb-4 anim-fade">
      <Card className="p-4 mb-3">
        <div className="flex items-end justify-between gap-3 mb-2.5">
          <p className="text-[24px] font-black leading-none tabular-nums">
            {resumo.feitas}<span className="text-[15px] text-muted font-bold">/{resumo.total}</span>
            <span className="texto-apoio text-muted font-medium ml-2">conquistas</span>
          </p>
          <p className="texto-apoio text-xp font-bold shrink-0">+{n0(resumo.xpGanho)} XP</p>
        </div>
        <Barra valor={resumo.feitas / resumo.total} cor="var(--color-xp)" altura={7} />
        <p className="texto-apoio text-muted mt-2">
          {resumo.xpAFazer > 0
            ? `Ainda dá pra ganhar ${n0(resumo.xpAFazer)} XP de bônus.`
            : 'Você pegou todas. Não sobrou nenhuma.'}
        </p>
      </Card>

      {filtro !== 'feitas' && (
        <ProximasConquistas feitas={feitas} stats={stats} quantas={3} titulo="Perto de sair" className="mb-4" />
      )}

      <div className="flex gap-1.5 mb-4 overflow-x-auto">
        <Chip ativo={filtro === 'todas'} onClick={() => setFiltro('todas')}>Todas</Chip>
        <Chip ativo={filtro === 'andamento'} onClick={() => setFiltro('andamento')}>
          Em andamento {resumo.total - resumo.feitas}
        </Chip>
        <Chip ativo={filtro === 'feitas'} onClick={() => setFiltro('feitas')}>Conquistadas {resumo.feitas}</Chip>
      </div>

      {grupos.length === 0 && (
        <p className="text-center texto-apoio text-muted py-10">
          {filtro === 'feitas'
            ? 'Nenhuma conquistada ainda. A primeira é só concluir um treino.'
            : 'Nada em andamento: você pegou todas.'}
        </p>
      )}

      <div className="space-y-6 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-x-4 lg:gap-y-6 lg:items-start">
        {grupos.map(({ grupo, itens, feitas: nFeitas }) => (
          <section key={grupo.id} aria-label={grupo.nome}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <Icone nome={grupo.icone} tamanho={15} className="text-muted shrink-0" />
              <h3 className="texto-mini text-muted flex-1 min-w-0 truncate">{grupo.nome}</h3>
              <span className="texto-mini text-muted tabular-nums shrink-0">
                {nFeitas}/{conquistasDoGrupo(grupo.id)}
              </span>
            </div>
            <ul className="space-y-2">
              {itens.map(q => (
                <li key={q.id}><ItemConquista q={q} feita={ja.has(q.id)} stats={stats} /></li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

/** Quantas conquistas o grupo tem no total, mesmo com o filtro escondendo parte delas. */
function conquistasDoGrupo(id: string): number {
  return conquistasPorGrupo([]).find(g => g.grupo.id === id)?.itens.length ?? 0
}

function ItemConquista({ q, feita, stats }: { q: Conquista; feita: boolean; stats: StatsConquista }) {
  const oculta = !!q.secreta && !feita
  const atual = q.atual(stats)
  return (
    <Card className={`p-3.5 ${feita ? 'border-xp/30' : ''}`}>
      <div className="flex items-center gap-3">
        <div className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${
          feita ? 'bg-xp/15 text-xp' : 'bg-surface-2 text-muted/50'
        }`}>
          <Icone nome={oculta ? 'cadeado' : q.icone} tamanho={22} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`text-[13.5px] font-bold truncate ${feita ? 'text-xp' : ''}`}>
              {oculta ? 'Conquista secreta' : q.nome}
            </p>
            {feita ? (
              <span className="shrink-0 text-xp flex items-center">
                <Icone nome="check" tamanho={15} traco={2.6} />
                <span className="sr-only">Conquistada</span>
              </span>
            ) : q.xp > 0 && !oculta && (
              <span className="text-[11px] font-bold text-muted shrink-0">+{q.xp} XP</span>
            )}
          </div>
          <p className="text-[11.5px] text-muted leading-snug line-clamp-2">
            {oculta ? 'Continue treinando pra descobrir.' : q.desc}
          </p>
          {!feita && !oculta && <BarraDaConquista q={q} stats={stats} atual={atual} />}
        </div>
      </div>
    </Card>
  )
}

function BarraDaConquista({ q, stats, atual }: { q: Conquista; stats: StatsConquista; atual: number }) {
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <div className="flex-1"><Barra valor={fracaoDaConquista(q, stats)} altura={4} cor="var(--color-muted)" /></div>
      <span className="text-[11px] text-muted tabular-nums shrink-0">
        {n0(Math.min(atual, q.alvo))}/{n0(q.alvo)}
      </span>
    </div>
  )
}

/** As que estao mais perto de sair, com a barra - o empurrao pra ir atras da proxima. */
export function ProximasConquistas({ feitas, stats, quantas = 3, titulo, className = '' }: {
  feitas: string[]; stats: StatsConquista; quantas?: number; titulo?: string; className?: string
}) {
  const lista = proximasConquistas(feitas, stats, quantas)
  if (lista.length === 0) return null
  return (
    <section className={className} aria-label={titulo ?? 'Próximas conquistas'}>
      {titulo && <h3 className="texto-mini text-muted mb-2 px-1">{titulo}</h3>}
      <Card className="divide-y divide-line/40">
        {lista.map(q => (
          <div key={q.id} className="flex items-center gap-3 p-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-surface-2 text-muted flex items-center justify-center">
              <Icone nome={q.icone} tamanho={20} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[13px] font-bold truncate">{q.nome}</p>
                {q.xp > 0 && <span className="text-[11px] font-bold text-muted shrink-0">+{q.xp} XP</span>}
              </div>
              <p className="text-[11.5px] text-muted truncate">{q.desc}</p>
              <BarraDaConquista q={q} stats={stats} atual={q.atual(stats)} />
            </div>
          </div>
        ))}
      </Card>
    </section>
  )
}
