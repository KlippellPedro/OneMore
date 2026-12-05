import { useNivel } from '../state/hooks'
import { RANKS, XP, infoRank, streakVivo, multiplicadorStreak, type InfoRank } from '../lib/xp'
import { n0, pl } from '../lib/format'
import { Sheet, Barra } from './ui'
import { Icone } from './Icone'

/**
 * A escada de ranks: onde a pessoa esta, o que falta pro proximo e de onde vem
 * o XP. O rank mudava de nome na tela sem ninguem saber quando - agora tem um
 * lugar que mostra o caminho inteiro.
 */

/** Os 8 degraus numa fileira: acesos ate o seu, com brilho no atual. So enfeite - o texto diz o resto. */
export function PassosRank({ indice, className = '' }: { indice: number; className?: string }) {
  return (
    <div className={`flex items-end gap-1 ${className}`} aria-hidden="true">
      {RANKS.map((r, i) => (
        <span key={r.nome} className="flex-1 rounded-full transition-all"
          style={{
            height: i === indice ? 10 : 6,
            background: i <= indice ? r.cor : 'var(--color-surface-2)',
            boxShadow: i === indice ? `0 0 10px ${r.cor}` : undefined,
          }} />
      ))}
    </div>
  )
}

/** "Faltam 4 niveis pro rank Bronze [D]" - uma frase so, pra caber em qualquer cartao. */
export function textoProximoRank(info: InfoRank): string {
  if (!info.proximo) return `Você está no rank máximo: ${info.atual.nome}`
  return `Faltam ${pl(info.niveisParaProximo, 'nível', 'níveis')} pro rank ${info.proximo.nome} [${info.proximo.letra}]`
}

/**
 * O proximo rank em barra e uma linha, pro Perfil e o Progresso. Sem `aoAbrir`
 * e so texto; com ele e um botao que abre a escada.
 */
export function ProximoRank({ xp, aoAbrir }: { xp: number; aoAbrir?: () => void }) {
  const info = infoRank(xp)
  const cor = (info.proximo ?? info.atual).cor
  const corpo = (
    <>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className="texto-apoio text-muted min-w-0">{textoProximoRank(info)}</p>
        {aoAbrir && (
          <span className="shrink-0 texto-apoio font-semibold text-accent flex items-center gap-0.5">
            Ver ranks <Icone nome="chevron-direita" tamanho={14} />
          </span>
        )}
      </div>
      <Barra valor={info.progresso} cor={cor} altura={5} />
    </>
  )
  if (!aoAbrir) return <div>{corpo}</div>
  return (
    <button type="button" onClick={aoAbrir} className="w-full text-left rounded-xl py-1 active:opacity-70">
      {corpo}
    </button>
  )
}

const FONTES_DE_XP: [string, number][] = [
  ['Treino concluído', XP.TREINO],
  ['Cada série de trabalho', XP.SERIE],
  ['Recorde de carga', XP.PR_CARGA],
  ['Recorde de série', XP.PR_REPS],
  ['Dia de dieta na régua', XP.DIETA_OK],
  ['Meta de proteína batida', XP.PROTEINA_OK],
  ['Meta de água batida', XP.AGUA_OK],
  ['Medidas registradas', XP.PESO],
  ['Refeição anotada', XP.REFEICAO],
]

export function SheetRanks({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Ranks" alto>
      {aberto && <Miolo />}
    </Sheet>
  )
}

function Miolo() {
  const { nivel, rank, perfil } = useNivel()
  const info = infoRank(perfil.xp)
  const sequencia = streakVivo(perfil)

  return (
    <>
      {/* -------- onde voce esta -------- */}
      <div className="rounded-2xl border p-4 text-center mb-5"
        style={{ borderColor: `${rank.cor}66`, background: `color-mix(in srgb, ${rank.cor} 8%, transparent)` }}>
        <p className="texto-mini" style={{ color: rank.cor }}>Seu rank</p>
        <p className="text-[32px] font-black leading-none mt-1.5 flex items-center justify-center gap-2.5" style={{ color: rank.cor }}>
          {rank.nome}
          <span className="font-mono text-[15px] px-2 py-0.5 rounded-lg border-2">{rank.letra}</span>
        </p>
        <p className="texto-apoio text-muted mt-2">Nível {nivel} · {n0(perfil.xp)} XP no total</p>
        <PassosRank indice={info.indice} className="mt-4 mx-auto max-w-[280px]" />
        <div className="mt-4">
          <Barra valor={info.progresso} cor={(info.proximo ?? rank).cor} altura={8} brilho />
        </div>
        <p className="texto-apoio text-muted mt-2">
          {info.proximo
            ? <>{textoProximoRank(info)} · {n0(info.xpParaProximo)} XP</>
            : 'Não tem mais degrau. O resto é a próxima série.'}
        </p>
      </div>

      {/* -------- a escada, do topo pra baixo -------- */}
      <h3 className="texto-mini text-muted mb-2 px-1">A escada</h3>
      <ol className="space-y-2 mb-6">
        {RANKS.map((r, i) => ({ r, i })).reverse().map(({ r, i }) => {
          const alcancado = i < info.indice
          const atual = i === info.indice
          const proximo = RANKS[i + 1]
          return (
            <li key={r.nome} aria-current={atual ? 'step' : undefined}
              className={`flex items-center gap-3 rounded-xl border p-3 ${atual ? '' : 'border-line/60 bg-surface'} ${
                !alcancado && !atual ? 'opacity-70' : ''}`}
              style={atual ? { borderColor: r.cor, background: `color-mix(in srgb, ${r.cor} 10%, transparent)` } : undefined}>
              <span className="w-11 h-11 shrink-0 rounded-xl border-2 flex items-center justify-center font-mono font-black text-[14px]"
                style={alcancado || atual
                  ? { borderColor: r.cor, color: r.cor, background: `${r.cor}14` }
                  : { borderColor: 'var(--color-line)', color: 'var(--color-muted)' }}>
                {r.letra}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold leading-tight" style={alcancado || atual ? { color: r.cor } : undefined}>
                  {r.nome}
                </p>
                <p className="text-[11.5px] text-muted">
                  {proximo ? `Nível ${r.min} ao ${proximo.min - 1}` : `Nível ${r.min} em diante`}
                </p>
                <p className="text-[11.5px] text-muted/80 leading-snug mt-0.5">{r.frase}</p>
              </div>
              <div className="shrink-0 text-right">
                {alcancado && (
                  <span className="text-good flex items-center">
                    <Icone nome="check" tamanho={18} traco={2.4} />
                    <span className="sr-only">Alcançado</span>
                  </span>
                )}
                {atual && <span className="text-[11px] font-bold" style={{ color: r.cor }}>Você está aqui</span>}
                {!alcancado && !atual && (
                  <span className="texto-apoio text-muted tabular-nums">
                    <span className="sr-only">Faltam </span>{pl(r.min - nivel, 'nível', 'níveis')}
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {/* -------- de onde vem o XP -------- */}
      <h3 className="texto-mini text-muted mb-2 px-1">De onde vem o XP</h3>
      <div className="rounded-xl border border-line/60 bg-surface divide-y divide-line/40 mb-3">
        {FONTES_DE_XP.map(([nome, xp]) => (
          <div key={nome} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
            <span className="text-[13px]">{nome}</span>
            <span className="text-[13px] font-bold text-xp tabular-nums shrink-0">+{xp} XP</span>
          </div>
        ))}
      </div>
      <p className="texto-apoio text-muted leading-relaxed mb-2">
        Cada dia seguido de atividade soma 2% a mais em tudo, até +60% com 30 dias.
        {sequencia > 1
          ? <> Agora você está em <strong className="text-txt">{pl(sequencia, 'dia')}</strong>: {multiplicadorStreak(sequencia).toFixed(2)}x.</>
          : ' Volte amanhã pra começar a sua.'}
      </p>
      <p className="texto-apoio text-muted leading-relaxed">
        As conquistas também pagam XP, uma vez só cada. Veja as que faltam em Progresso, na aba Conquistas.
      </p>
    </>
  )
}
