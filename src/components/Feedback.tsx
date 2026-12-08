import { useEffect, useId, useMemo, useRef } from 'react'
import { useUI, vibrar, type LevelUpInfo } from '../state/ui'
import { rankDoNivel, proximoRank, GRUPOS_CONQUISTA, indiceDoRank, type Conquista } from '../lib/xp/xp'
import { tocarNivel, tocarRank, tocarConquista } from '../lib/app/som'
import { pl } from '../lib/app/format'
import { Btn } from './ui'
import { useDialogo } from './useDialogo'
import { Icone } from './Icone'
import { PassosRank } from './Ranks'

const CORES_CONFETE = ['#8b6dd6', '#9b7fc7', '#d9b654', '#4caf87', '#4f9aad', '#c25f70']

/**
 * Posicao, atraso, duracao e giro de cada peca, tirados do indice por uma
 * sequencia de baixa discrepancia (razao aurea) em vez de Math.random: parece
 * espalhado do mesmo jeito, mas a renderizacao fica pura - o mesmo confete em
 * toda renderizacao, sem sorteio no meio do render.
 */
const fracao = (i: number, passo: number) => (i * passo) % 1

/** Confete de puro CSS - sem lib, algumas divs caindo com rotacao e cor variadas. */
function Confete({ quantidade = 24 }: { quantidade?: number }) {
  const pecas = useMemo(() => Array.from({ length: quantidade }, (_, i) => ({
    id: i,
    left: fracao(i + 1, 0.618034) * 100,
    delay: fracao(i + 1, 0.754878) * 0.35,
    duracao: 1.1 + fracao(i + 1, 0.569840) * 0.7,
    cor: CORES_CONFETE[i % CORES_CONFETE.length],
    rotacao: Math.round(fracao(i + 1, 0.311562) * 360),
  })), [quantidade])

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {pecas.map(p => (
        <span key={p.id} className="confete" style={{
          left: `${p.left}%`, background: p.cor,
          animationDelay: `${p.delay}s`, animationDuration: `${p.duracao}s`,
          transform: `rotate(${p.rotacao}deg)`,
        }} />
      ))}
    </div>
  )
}

export function Feedback() {
  const { toasts, levelUp, conquista, filaConquistas, fecharToast } = useUI()

  useEffect(() => {
    if (!levelUp) return
    if (levelUp.subiuRank) { vibrar([30, 50, 30, 50, 30, 80, 120]); tocarRank() }
    else { vibrar([30, 60, 30, 60, 90]); tocarNivel() }
  }, [levelUp])

  useEffect(() => {
    if (!conquista) return
    vibrar([20, 50, 60])
    tocarConquista()
  }, [conquista])

  return (
    <>
      {/* toasts */}
      <div role="status" aria-live="polite"
        className="fixed left-0 right-0 top-0 z-[70] flex flex-col items-center gap-2 safe-pt-3 px-4 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id}
            className={`anim-pop max-w-[340px] w-full flex items-center gap-3 px-4 py-3 rounded-2xl border backdrop-blur-md shadow-lg ${
              t.tipo === 'xp' ? 'bg-xp/15 border-xp/40' :
              t.tipo === 'ok' ? 'bg-good/15 border-good/40' :
              t.tipo === 'erro' ? 'bg-bad/15 border-bad/40' :
              'bg-surface/95 border-line'
            }`}>
            {t.tipo === 'xp' && <Icone nome="raio" tamanho={20} className="shrink-0 text-xp" />}
            {t.tipo === 'ok' && <Icone nome="check" tamanho={20} className="shrink-0 text-good" traco={2.4} />}
            {t.tipo === 'erro' && <Icone nome="alerta" tamanho={20} className="shrink-0 text-bad" />}
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-bold leading-tight ${
                t.tipo === 'xp' ? 'text-xp' : t.tipo === 'ok' ? 'text-good' : t.tipo === 'erro' ? 'text-bad' : 'text-txt'
              }`}>{t.texto}</p>
              {/* 2 linhas e nao 1: o detalhe de um erro ("O servidor nao respondeu...") era
                  cortado no meio e a pessoa ficava sem saber o que houve */}
              {t.sub && <p className="text-[11.5px] leading-snug text-muted line-clamp-2">{t.sub}</p>}
            </div>
            {t.acao && (
              <button type="button"
                onClick={() => { t.acao!.fazer(); fecharToast(t.id); vibrar(12) }}
                className="pointer-events-auto shrink-0 -my-1 -mr-1 px-3 h-9 rounded-xl bg-accent/20 text-accent text-[13px] font-bold active:scale-95">
                {t.acao.rotulo}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Um dialogo so pros dois avisos: level up passa na frente de conquista, e
          trocar de um pro outro nao desmonta nada - o historico do Voltar e o foco
          ficam num lugar so. */}
      {(levelUp || conquista) && (
        <Celebracao levelUp={levelUp} conquista={conquista} restantes={filaConquistas.length} />
      )}
    </>
  )
}

/**
 * Janela de level up ou de conquista, acessivel: o foco entra no botao, Tab fica
 * la dentro, Esc e o Voltar do celular fecham, e o leitor de tela anuncia um
 * dialogo (antes era uma div clicavel que ninguem de teclado alcancava).
 */
function Celebracao({ levelUp, conquista, restantes }: {
  levelUp: LevelUpInfo | null; conquista: Conquista | null; restantes: number
}) {
  const { fecharLevelUp, proximaConquista, pularConquistas } = useUI()
  const painel = useRef<HTMLDivElement>(null)
  const fechar = levelUp ? fecharLevelUp : proximaConquista
  useDialogo(true, painel, fechar)

  // a conquista seguinte (ou o level up por cima) troca o conteudo no mesmo
  // dialogo: o botao de antes saiu da tela e levou o foco junto. Declarado
  // DEPOIS do useDialogo de proposito - o dele precisa rodar primeiro pra
  // guardar quem abriu
  const chave = levelUp ? `n${levelUp.nivel}` : `c${conquista?.id}`
  useEffect(() => {
    painel.current?.querySelector<HTMLElement>('[data-foco-inicial]')?.focus({ preventScroll: true })
  }, [chave])

  const zIndex = levelUp ? 'z-[80]' : 'z-[75]'
  return (
    <div className={`fixed inset-0 ${zIndex} flex items-center justify-center p-6 overflow-hidden`}>
      <div className={`absolute inset-0 anim-fade ${levelUp ? 'bg-black/88' : 'bg-black/85'}`}
        onClick={fechar} aria-hidden="true" />
      {/* prefixos diferentes: irmaos com a mesma key faziam o React perder um dos dois */}
      <Confete key={`confete-${chave}`} quantidade={levelUp ? (levelUp.subiuRank ? 42 : 22) : 16} />
      {levelUp
        ? <PainelNivel key={`painel-${chave}`} painel={painel} info={levelUp} aoFechar={fecharLevelUp} />
        : conquista && (
          <PainelConquista key={`painel-${chave}`} painel={painel} q={conquista} restantes={restantes}
            aoProxima={proximaConquista} aoPular={pularConquistas} />
        )}
    </div>
  )
}

function PainelNivel({ painel, info, aoFechar }: {
  painel: React.RefObject<HTMLDivElement | null>; info: LevelUpInfo; aoFechar: () => void
}) {
  const idTitulo = useId()
  const rank = rankDoNivel(info.nivel)
  const antes = rankDoNivel(info.nivelAntes)
  const proximo = proximoRank(info.nivel)
  const subiu = Math.max(1, info.nivel - info.nivelAntes)
  const realce = 'var(--color-accent-2)'

  return (
    <div ref={painel} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={idTitulo}
      className="painel-sistema relative w-full max-w-[340px] rounded-lg text-center anim-pop font-mono outline-none"
      style={info.subiuRank ? { boxShadow: `0 0 0 1px ${realce}, 0 10px 34px -12px rgba(0,0,0,.8)` } : undefined}>
      <span className="canto canto-tl" /><span className="canto canto-tr" />
      <span className="canto canto-bl" /><span className="canto canto-br" />

      {/* rolagem por dentro: o painel corta o excesso (a varredura de luz precisa disso) e
          num celular deitado a janela alta nao cabe */}
      <div className="p-6 max-h-[calc(100dvh-3rem)] overflow-y-auto">
        <p className="text-[11px] font-bold uppercase tracking-[0.35em] mb-5" style={{ color: realce }} aria-hidden="true">
          [ SISTEMA ]<span className="cursor-sistema">_</span>
        </p>

        <p id={idTitulo} className="text-[13px] uppercase tracking-widest mb-1" style={{ color: realce }}>
          {info.subiuRank
            ? '>> novo rank desbloqueado'
            : subiu > 1 ? `>> você subiu ${subiu} níveis` : '>> você subiu de nível'}
        </p>

        <div className="my-5 py-4 border-y" style={{ borderColor: 'color-mix(in srgb, var(--color-accent-2) 35%, transparent)' }}>
          <p className="text-[11px] text-muted uppercase tracking-widest mb-1">Nível</p>
          <p className="text-6xl font-black leading-none" style={{ color: rank.cor }}>{info.nivel}</p>
          {subiu > 1 && (
            <p className="text-[12px] text-muted mt-2 tabular-nums">{info.nivelAntes} → {info.nivel}</p>
          )}
        </div>

        {info.subiuRank ? (
          <p className="text-sm mb-3">
            <span className="text-muted">{antes.nome.toUpperCase()}</span>
            <span className="text-muted"> → </span>
            <span className="font-bold" style={{ color: rank.cor }}>{rank.nome.toUpperCase()}</span>
            {' '}
            <span className="px-1.5 border rounded" style={{ borderColor: rank.cor, color: rank.cor }}>{rank.letra}</span>
          </p>
        ) : (
          <p className="text-sm mb-3">
            RANK: <span className="font-bold" style={{ color: rank.cor }}>{rank.nome.toUpperCase()}</span>
            {' '}
            <span className="px-1.5 border rounded" style={{ borderColor: rank.cor, color: rank.cor }}>{rank.letra}</span>
          </p>
        )}

        <PassosRank indice={indiceDoRank(info.nivel)} className="mx-auto max-w-[220px] mb-3" />

        {info.subiuRank && (
          <p className="text-[12px] text-muted leading-relaxed mb-3">{rank.frase}</p>
        )}
        <p className="text-[12px] text-muted mb-6">
          {proximo
            ? <>Próximo rank: <span style={{ color: proximo.cor }}>{proximo.nome}</span>
              {' '}· faltam {pl(proximo.min - info.nivel, 'nível', 'níveis')}</>
            : 'Rank máximo. Você chegou no topo.'}
        </p>

        <button onClick={aoFechar} data-foco-inicial
          className="w-full min-h-11 rounded-md font-bold text-sm tracking-widest uppercase transition-colors"
          style={{
            border: `1px solid ${realce}`, color: realce,
            background: 'color-mix(in srgb, var(--color-accent-2) 10%, transparent)',
          }}>
          [ Continuar ]
        </button>
      </div>
    </div>
  )
}

function PainelConquista({ painel, q, restantes, aoProxima, aoPular }: {
  painel: React.RefObject<HTMLDivElement | null>; q: Conquista; restantes: number
  aoProxima: () => void; aoPular: () => void
}) {
  const idTitulo = useId()
  const idDesc = useId()
  const grupo = GRUPOS_CONQUISTA.find(g => g.id === q.grupo)

  return (
    <div ref={painel} role="dialog" aria-modal="true" tabIndex={-1}
      aria-labelledby={idTitulo} aria-describedby={idDesc}
      className="relative w-full max-w-[320px] max-h-[calc(100dvh-3rem)] overflow-y-auto bg-surface border border-xp/40 rounded-3xl p-6 text-center anim-pop outline-none">
      <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-xp mb-4">
        {q.secreta ? 'Conquista secreta revelada' : 'Conquista desbloqueada'}
      </p>
      <div className="flex justify-center mb-4 text-xp">
        <Icone nome={q.icone} tamanho={64} traco={1.5} />
      </div>
      <p id={idTitulo} className="text-xl font-black mb-1.5">{q.nome}</p>
      <p id={idDesc} className="text-[13px] text-muted leading-relaxed mb-3">{q.desc}</p>
      {grupo && (
        <p className="texto-mini text-muted/80 mb-4 flex items-center justify-center gap-1.5">
          <Icone nome={grupo.icone} tamanho={13} /> {grupo.nome}
        </p>
      )}
      {q.xp > 0 && (
        <p className="inline-block px-3 py-1 rounded-full bg-xp/15 text-xp text-sm font-bold mb-5">
          +{q.xp} XP
        </p>
      )}
      {restantes > 0 && (
        <p className="text-[12px] text-muted mb-3">
          Mais {pl(restantes, 'conquista')} na fila
        </p>
      )}
      <Btn variant="primary" className="w-full" onClick={aoProxima} focoInicial>
        {restantes > 0 ? 'Próxima' : 'Boa!'}
      </Btn>
      {restantes > 0 && (
        <Btn variant="ghost" className="w-full mt-1.5" onClick={aoPular}>
          Pular as outras
        </Btn>
      )}
    </div>
  )
}
