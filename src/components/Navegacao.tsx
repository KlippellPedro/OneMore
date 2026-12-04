import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { usePerfil, useSessaoAtiva } from '../state/hooks'
import { useSocial } from '../state/social'
import { vibrar } from '../state/ui'
import { abaDe, temAbas, temBarraLateral, type Aba } from '../lib/layout'
import { secaoDe } from '../lib/secoes'
import { cronometro } from '../lib/format'
import { navegarComTransicao } from '../lib/transicao'
import { Icone } from './Icone'
import { Badge } from './Badge'
import { BotaoConta, Sino } from './AcoesConta'

/** As cinco abas de baixo. O Perfil saiu daqui: a porta pra ele e o avatar do topo. */
const ABAS: { id: Aba; to: string; label: string; icone: string }[] = [
  { id: 'inicio', to: '/', label: 'Início', icone: 'casa' },
  { id: 'treino', to: '/treinos', label: 'Treino', icone: 'halter' },
  { id: 'dieta', to: '/dieta', label: 'Dieta', icone: 'prato' },
  { id: 'progresso', to: '/progresso', label: 'Progresso', icone: 'barras' },
  { id: 'social', to: '/social', label: 'Social', icone: 'pessoas' },
]

/** Clique comum num link de aba: navega com o esmaecer. Com Ctrl/Cmd/botao do meio deixa o navegador abrir em outra aba. */
function comEsmaecer(e: React.MouseEvent, ir: () => void) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  navegarComTransicao(ir)
}

/** A aba acesa usa a cor da propria secao, nao o roxo de sempre. */
const corDe = (to: string) => secaoDe(to).cor

/**
 * Barra de baixo (celular). Aba acesa: pilula na cor da secao atras do icone,
 * que vira a versao cheia, e rotulo em negrito. Tocar na aba que ja esta acesa
 * volta pra raiz dela, e se ja estiver na raiz rola pro topo.
 */
export function TabBar() {
  const loc = useLocation()
  const nav = useNavigate()
  const atual = abaDe(loc.pathname)
  const naoLidas = useSocial(s => s.naoLidas)
  if (!temAbas(loc.pathname)) return null

  return (
    <nav aria-label="Principal" data-barra-inferior
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none" style={{ viewTransitionName: 'abas' }}>
      {/* esmaece o conteudo que passa por tras, sem esconder o que aparece dos lados */}
      <div aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[calc(var(--base-abas)+16px)] bg-gradient-to-t from-bg/85 via-bg/40 to-transparent" />
      <div className="relative pointer-events-auto mx-3 mb-[calc(var(--folga-abas)+env(safe-area-inset-bottom,0px))] max-w-[420px] min-[444px]:mx-auto flex h-16 gap-0.5 p-1.5 rounded-[26px] bg-surface/90 backdrop-blur-xl border border-line/70 shadow-[0_12px_32px_rgba(0,0,0,.5)]">
        {ABAS.map(t => {
          const ativa = atual === t.id
          const cor = corDe(t.to)
          return (
            <Link key={t.id} to={t.to} aria-current={ativa ? 'page' : undefined}
              onClick={e => {
                vibrar(8)
                // ja esta na raiz da aba: nao navega, so sobe a pagina
                if (ativa && loc.pathname === t.to) {
                  e.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                } else comEsmaecer(e, () => nav(t.to))
              }}
              className="flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 rounded-[20px] text-muted transition-colors active:scale-[.96]"
              style={ativa ? { color: cor, background: `color-mix(in srgb, ${cor} 17%, transparent)` } : undefined}>
              <span className="relative flex items-center justify-center h-6">
                <Icone nome={t.icone} tamanho={22} cheio={ativa} />
                {t.id === 'social' && <Badge valor={naoLidas} className="absolute -top-1.5 -right-3 ring-2 ring-surface" />}
              </span>
              <span className={`text-[11px] leading-none ${ativa ? 'font-bold' : 'font-medium'}`}
                style={ativa ? { color: cor } : undefined}>{t.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

/**
 * Treino em andamento, no celular: um mini-player no estilo dos apps de
 * musica, acima das abas. Nome da rotina, cronometro vivo e series feitas.
 * Tocar volta pra Sessao. No PC quem faz esse papel e o card da barra lateral.
 */
export function MiniPlayer() {
  const sessao = useSessaoAtiva()
  const loc = useLocation()
  const agora = useAgora(sessao ? 1000 : null)
  if (!sessao || !temAbas(loc.pathname)) return null

  const feitas = sessao.series.filter(s => s.feito).length
  const total = sessao.series.length
  return (
    <Link to={`/sessao/${sessao.id}`} data-barra-inferior
      aria-label={`Treino em andamento: ${sessao.nome}. Voltar pro treino`}
      className="lg:hidden fixed left-3 right-3 bottom-[calc(var(--base-abas)+8px)] z-40 max-w-[420px] min-[444px]:mx-auto flex items-center gap-3 pl-4 pr-3 h-[52px] rounded-2xl grad-accent glow-accent text-white shadow-xl anim-up">
      <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-[13px] font-bold truncate leading-tight">{sessao.nome}</span>
        <span className="block text-[12px] font-semibold text-white/85 leading-tight tabular-nums">
          {cronometro(agora - sessao.inicio)}{total > 0 && ` · ${feitas}/${total} séries`}
        </span>
      </span>
      <Icone nome="chevron-direita" tamanho={20} className="shrink-0" />
    </Link>
  )
}

/**
 * Relogio que anda sozinho. `null` desliga. Fica aqui e nao no render porque
 * `Date.now()` no meio da renderizacao da resultado instavel.
 */
function useAgora(intervaloMs: number | null) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    if (intervaloMs == null) return
    const id = setInterval(() => setAgora(Date.now()), intervaloMs)
    return () => clearInterval(id)
  }, [intervaloMs])
  return agora
}

/* ------------------------------------------------------------------ */

interface ItemLateral { to: string; label: string; icone: string; ativo: (p: string) => boolean }

const PRINCIPAIS: ItemLateral[] = [
  { to: '/', label: 'Início', icone: 'casa', ativo: p => p === '/' },
  {
    to: '/treinos', label: 'Treino', icone: 'halter',
    // Exercicios e Programas tem item proprio logo abaixo: nao acendem dois ao mesmo tempo
    ativo: p => abaDe(p) === 'treino' && !/^\/(exercicios|treinos\/programas)/.test(p),
  },
  { to: '/dieta', label: 'Dieta', icone: 'prato', ativo: p => /^\/dieta(\/|$)/.test(p) },
  { to: '/progresso', label: 'Progresso', icone: 'barras', ativo: p => p === '/progresso' },
  { to: '/social', label: 'Social', icone: 'pessoas', ativo: p => abaDe(p) === 'social' },
]

const DIARIO: ItemLateral = { to: '/diario', label: 'Diário', icone: 'sangue', ativo: p => p.startsWith('/diario') }

/** So no PC: o que no celular fica dentro das telas de Treino e Dieta. */
const CATALOGOS: ItemLateral[] = [
  { to: '/exercicios', label: 'Exercícios', icone: 'prancheta', ativo: p => p.startsWith('/exercicios') },
  { to: '/treinos/programas', label: 'Programas', icone: 'estrela', ativo: p => p === '/treinos/programas' },
  { to: '/alimentos', label: 'Alimentos', icone: 'talheres', ativo: p => p === '/alimentos' },
]

/**
 * No PC as abas de baixo viram uma barra lateral: ali sobra espaco pra mostrar
 * os catalogos, o sino fica ao lado do nome do app, o treino em andamento vira
 * um card sempre a vista e o avatar do rodape abre o menu da conta pra cima.
 */
export function BarraLateral() {
  const loc = useLocation()
  const nav = useNavigate()
  const perfil = usePerfil()
  const sessao = useSessaoAtiva()
  const agora = useAgora(sessao ? 1000 : null)
  if (!temBarraLateral(loc.pathname)) return null

  const principais = perfil.diabetesTipo1 === true
    ? [...PRINCIPAIS.slice(0, 3), DIARIO, ...PRINCIPAIS.slice(3)]
    : PRINCIPAIS

  const item = (t: ItemLateral) => {
    const ativo = t.ativo(loc.pathname)
    return (
      <Link key={t.to} to={t.to} aria-current={ativo ? 'page' : undefined}
        onClick={e => { if (!ativo) comEsmaecer(e, () => nav(t.to)) }}
        className={`flex items-center gap-3 h-10 px-3 rounded-xl text-[14px] transition-colors hover:bg-surface-2 hover:text-txt ${
          ativo ? 'bg-surface-2 font-bold' : 'font-medium text-muted'
        }`}
        style={ativo ? { color: corDe(t.to) } : undefined}>
        <Icone nome={t.icone} tamanho={20} cheio={ativo} traco={ativo ? 2.4 : 1.9} />
        {t.label}
      </Link>
    )
  }

  const feitas = sessao?.series.filter(s => s.feito).length ?? 0
  const total = sessao?.series.length ?? 0

  return (
    <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-[232px] flex-col px-3 pt-4 pb-3 bg-bg-soft/70 border-r border-line/60 overflow-y-auto" style={{ viewTransitionName: 'lateral' }}>
      <div className="flex items-center justify-between pl-3 mb-3">
        <p className="text-[19px] font-black tracking-tight">OneMore</p>
        <Sino />
      </div>
      <nav aria-label="Principal" className="flex flex-col gap-0.5">
        {principais.map(item)}
        <div className="h-px bg-line/60 my-3 mx-3" role="separator" />
        {CATALOGOS.map(item)}
      </nav>
      <div className="mt-auto pt-4 flex flex-col gap-3">
        {sessao && (
          <Link to={`/sessao/${sessao.id}`}
            className="flex flex-col gap-0.5 px-3.5 py-3 rounded-2xl grad-accent glow-accent text-white hover:brightness-110 transition">
            <span className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-widest text-white/80">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" /> Treino em andamento
            </span>
            <span className="text-[14px] font-bold truncate">{sessao.nome}</span>
            <span className="text-[12px] font-semibold text-white/85 tabular-nums">
              {cronometro(agora - sessao.inicio)}{total > 0 && ` · ${feitas}/${total} séries`}
            </span>
          </Link>
        )}
        <div className="border-t border-line/60 pt-3">
          <BotaoConta lado="cima-esquerda" rodape />
        </div>
      </div>
    </aside>
  )
}

/**
 * Esconde as barras de baixo quando o teclado do celular abre. Elas ficam
 * `fixed` no fim da tela, e com o teclado em cima sobravam entre ele e o campo
 * de texto, comendo o espaco de quem esta digitando (o chat, os formularios).
 * O visualViewport encolhe quando o teclado aparece: mais de 150px a menos
 * e teclado, nao so a barra de endereco recolhendo.
 */
export function useEsconderComTeclado() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const conferir = () => {
      document.body.classList.toggle('teclado-aberto', window.innerHeight - vv.height > 150)
    }
    vv.addEventListener('resize', conferir)
    return () => { vv.removeEventListener('resize', conferir); document.body.classList.remove('teclado-aberto') }
  }, [])
}
