import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Avatar } from '../components/Avatar'
import { Icone } from '../components/Icone'
import { ListaConversas } from '../components/ListaConversas'
import { useVoltar } from '../components/useVoltar'
import { EsqueletoLista } from '../components/Esqueleto'
import { Btn, Vazio } from '../components/ui'
import { useConta } from '../state/conta'
import { useSocial } from '../state/social'
import { useUI } from '../state/ui'
import { usePresenca, presencaVigente } from '../state/presenca'
import { hoje } from '../db'
import { ErroApi } from '../lib/sync/sync'
import { definirConversaAberta } from '../lib/social/pulso'
import { descreverPresenca } from '../lib/social/aoVivo'
import { linhaDeEstado } from '../lib/social/ranking'
import {
  lerMensagens, mandarMensagem, marcarComoLida, listarConversas, novoUuid,
} from '../lib/social/mensagens'
import {
  MAX_TEXTO, frasePorEvento, horaDaMensagem, itensDaConversa, mesclar, primeiroNome, ultimaSeq,
  type Mensagem, type RefTreino,
} from '../lib/social/conversa'
import { n0, pl } from '../lib/app/format'

/**
 * A conversa com um amigo (ou com o treinador / aluno). No celular e tela
 * cheia: cabecalho, mensagens e a caixa de texto no lugar das abas. No PC a lista
 * de conversas fica ao lado. Atualiza de 3 em 3 s com a tela visivel (e nada com
 * ela escondida); o servidor nao manda push de quem esta com esta conversa aberta.
 *
 * O texto das mensagens e sempre texto: nunca vira HTML nem link clicavel.
 */

const A_CADA_MS = 3_000
/** Quao perto do fim conta como "estou lendo o fim" (px): ai a lista acompanha as mensagens novas. */
const PERTO_DO_FIM = 80
const MAX_LINHAS = 5

/** A area visivel de verdade: no iPhone o teclado encolhe so a visual, e a caixa de texto tem que subir junto. */
function useAreaVisivel() {
  const [a, setA] = useState(() => ({ top: 0, height: window.visualViewport?.height ?? window.innerHeight }))
  useEffect(() => {
    const vv = window.visualViewport
    const atualizar = () => setA({ top: vv?.offsetTop ?? 0, height: vv?.height ?? window.innerHeight })
    atualizar()
    vv?.addEventListener('resize', atualizar)
    vv?.addEventListener('scroll', atualizar)
    window.addEventListener('resize', atualizar)
    return () => {
      vv?.removeEventListener('resize', atualizar)
      vv?.removeEventListener('scroll', atualizar)
      window.removeEventListener('resize', atualizar)
    }
  }, [])
  return a
}

function useLargo() {
  const [largo, setLargo] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)')
    const f = () => setLargo(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return largo
}

export default function Conversa() {
  const [params] = useSearchParams()
  const id = (params.get('id') ?? '').toLowerCase()
  const nomeDica = (params.get('nome') ?? '').slice(0, 40)
  const largo = useLargo()
  const area = useAreaVisivel()

  // sem conversa escolhida: no celular a lista e a aba Conversas do Social
  if (!id && !largo) return <Navigate to="/social?aba=conversas" replace />

  return (
    <div className="fixed inset-x-0 lg:left-[232px] z-40 bg-bg" style={{ top: area.top, height: area.height }}>
      <div className="mx-auto h-full max-w-[560px] lg:max-w-[1200px] flex lg:border-x lg:border-line/40">
        <aside className="hidden lg:flex flex-col w-[340px] shrink-0 border-r border-line/60 min-h-0">
          <div className="h-14 shrink-0 px-4 flex items-center border-b border-line/60">
            <h1 className="text-[15px] font-bold">Conversas</h1>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            <ListaConversas ativa={id || undefined} semCartao />
          </div>
        </aside>
        <section className="flex-1 min-w-0 min-h-0 flex flex-col">
          {id
            ? <ConversaAberta key={id} id={id} nomeDica={nomeDica} />
            : <Vazio icone="balao" titulo="Escolha uma conversa" texto="Suas conversas ficam na coluna ao lado." />}
        </section>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

type Estado = 'carregando' | 'ok' | 'negado' | 'sem-conta' | 'rede'
interface Pendente { id: string; texto: string; falhou: boolean; motivo?: string }

function ConversaAberta({ id, nomeDica }: { id: string; nomeDica: string }) {
  const conta = useConta(s => s.estado)
  const amigos = useSocial(s => s.amigos)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const porAmigo = usePresenca(s => s.porAmigo)
  const recebidoEm = usePresenca(s => s.recebidoEm)
  const toast = useUI(s => s.toast)
  const voltar = useVoltar()
  const logada = conta === 'logada' || conta === 'offline'

  const [estado, setEstado] = useState<Estado>('carregando')
  const [msgs, setMsgs] = useState<Mensagem[]>([])
  const [mais, setMais] = useState(false)
  const [lidaAte, setLidaAte] = useState(0)
  const [pendentes, setPendentes] = useState<Pendente[]>([])
  const [texto, setTexto] = useState('')
  const [nomeServidor, setNomeServidor] = useState('')
  const [carregandoAntigas, setCarregandoAntigas] = useState(false)
  const [noFundo, setNoFundo] = useState(true)
  const [vistoSeq, setVistoSeq] = useState(0)
  const [agora, setAgora] = useState(() => Date.now())

  const lista = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  const noFundoRef = useRef(true)
  const msgsRef = useRef<Mensagem[]>([])
  const marcadaAte = useRef(0)
  const restaurar = useRef<{ altura: number; topo: number } | null>(null)

  const amigo = amigos?.find(a => a.id === id)
  const cartao = amigo?.cartao ?? null
  const rotulo = cartao?.nome || nomeServidor || nomeDica || (amigo ? 'Amigo' : 'Conversa')
  const primeiro = primeiroNome(rotulo)
  const semMensagens = !!cartao?.semMensagens

  useEffect(() => { if (logada && !amigos) carregarAmigos() }, [logada, amigos, carregarAmigos])
  useEffect(() => { msgsRef.current = msgs }, [msgs])

  // o relogio da tela (hora das mensagens, "visto ha"): so pra descrever o que ja chegou
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  // o servidor nao manda push de quem esta lendo esta conversa
  useEffect(() => {
    definirConversaAberta(id)
    return () => definirConversaAberta(null)
  }, [id])

  // nome de quem nao e amigo (treinador, aluno): so o servidor sabe
  useEffect(() => {
    if (!logada || cartao || nomeDica) return
    let vivo = true
    listarConversas().then(l => { const n = l.find(c => c.com === id)?.nome; if (vivo && n) setNomeServidor(n) }).catch(() => {})
    return () => { vivo = false }
  }, [id, logada, cartao, nomeDica])

  /** Tudo que a outra pessoa mandou e eu ainda nao marquei como lido. */
  const marcarSeHaNova = useCallback((lote: Mensagem[]) => {
    if (document.visibilityState !== 'visible') return
    const novaSeq = lote.reduce((mx, m) => (m.de === id ? Math.max(mx, m.seq) : mx), 0)
    if (novaSeq <= marcadaAte.current) return
    marcadaAte.current = novaSeq
    marcarComoLida(id).catch(() => { marcadaAte.current = 0 })
    useSocial.getState().lerConversa(id)
  }, [id])

  const irPraBaixo = useCallback((suave = false) => {
    const el = lista.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: suave ? 'smooth' : 'auto' })
  }, [])

  // primeira carga
  useEffect(() => {
    if (!logada) return
    let vivo = true
    lerMensagens(id).then(p => {
      if (!vivo) return
      noFundoRef.current = true
      setMsgs(p.mensagens)
      setVistoSeq(ultimaSeq(p.mensagens))
      setMais(p.mais)
      setLidaAte(p.lidaAte)
      setEstado('ok')
      marcarSeHaNova(p.mensagens)
    }).catch(e => {
      if (!vivo) return
      if (e instanceof ErroApi && e.status === 403) setEstado('negado')
      else if (e instanceof ErroApi && e.status === 401) setEstado('sem-conta')
      else setEstado('rede')
    })
    return () => { vivo = false }
  }, [id, logada, marcarSeHaNova])

  // mensagens novas: de 3 em 3 s, so com a tela visivel
  useEffect(() => {
    if (!logada || estado !== 'ok') return
    let vivo = true
    let timer: ReturnType<typeof setTimeout> | undefined
    async function buscar() {
      if (document.visibilityState === 'visible') {
        try {
          const p = await lerMensagens(id, { depois: ultimaSeq(msgsRef.current) })
          if (!vivo) return
          if (p.mensagens.length) {
            setMsgs(atuais => mesclar(atuais, p.mensagens))
            // lendo o fim: o que chegou ja esta a vista, nao precisa do aviso "Nova mensagem"
            if (noFundoRef.current) setVistoSeq(s => Math.max(s, ultimaSeq(p.mensagens)))
            marcarSeHaNova(p.mensagens)
          }
          setLidaAte(a => Math.max(a, p.lidaAte))
        } catch (e) {
          if (!vivo) return
          if (e instanceof ErroApi && e.status === 403) { setEstado('negado'); return }
        }
      }
      if (vivo) timer = setTimeout(buscar, A_CADA_MS)
    }
    timer = setTimeout(buscar, A_CADA_MS)
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      // o que chegou com a tela escondida so conta como lido agora
      marcarSeHaNova(msgsRef.current)
      clearTimeout(timer)
      buscar()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { vivo = false; clearTimeout(timer); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [id, logada, estado, marcarSeHaNova])

  // a lista acompanha o fim; mensagens antigas carregadas em cima nao movem o que se esta lendo
  useLayoutEffect(() => {
    const el = lista.current
    if (!el) return
    if (restaurar.current) {
      el.scrollTop = el.scrollHeight - restaurar.current.altura + restaurar.current.topo
      restaurar.current = null
      return
    }
    if (noFundoRef.current) el.scrollTop = el.scrollHeight
  }, [msgs, pendentes, estado])

  // a caixa cresce com o texto, ate 5 linhas
  useLayoutEffect(() => {
    const el = campo.current
    if (!el) return
    el.style.height = 'auto'
    const linha = parseFloat(getComputedStyle(el).lineHeight) || 22
    el.style.height = `${Math.min(el.scrollHeight, linha * MAX_LINHAS + 16)}px`
  }, [texto])

  function aoRolar() {
    const el = lista.current
    if (!el) return
    const perto = el.scrollHeight - el.scrollTop - el.clientHeight < PERTO_DO_FIM
    noFundoRef.current = perto
    setNoFundo(perto)
    if (perto) setVistoSeq(ultimaSeq(msgsRef.current))
  }

  async function carregarAntigas() {
    const el = lista.current
    if (!el || !msgs.length || carregandoAntigas) return
    setCarregandoAntigas(true)
    try {
      const p = await lerMensagens(id, { antes: msgs[0].seq })
      restaurar.current = { altura: el.scrollHeight, topo: el.scrollTop }
      setMsgs(atuais => mesclar(atuais, p.mensagens))
      setMais(p.mais)
    } catch {
      toast('Não consegui buscar as anteriores', 'erro', 'Confira a internet e tente de novo')
    } finally {
      setCarregandoAntigas(false)
    }
  }

  async function enviarTexto(conteudo: string, idLocal = novoUuid()) {
    const limpo = conteudo.trim()
    if (!limpo) return
    noFundoRef.current = true
    setPendentes(p => [...p.filter(x => x.id !== idLocal), { id: idLocal, texto: limpo, falhou: false }])
    try {
      const m = await mandarMensagem({ com: id, tipo: 'texto', texto: limpo, id: idLocal })
      setMsgs(l => mesclar(l, [m]))
      setPendentes(p => p.filter(x => x.id !== idLocal))
    } catch (e) {
      const motivo = e instanceof ErroApi && e.status < 500 && e.status !== 401 ? e.message : undefined
      setPendentes(p => p.map(x => (x.id === idLocal ? { ...x, falhou: true, motivo } : x)))
    }
  }

  function enviarDoCampo() {
    const t = texto.trim()
    if (!t) return
    setTexto('')
    enviarTexto(t)
    campo.current?.focus()
  }

  async function chamarPraTreinar() {
    noFundoRef.current = true
    try {
      const m = await mandarMensagem({ com: id, tipo: 'cutucar', id: novoUuid() })
      setMsgs(l => mesclar(l, [m]))
    } catch (e) {
      if (e instanceof ErroApi && e.status === 429) toast(`Você já chamou ${primeiro} faz pouco tempo`, 'info', 'Dá pra chamar de novo daqui a pouco')
      else toast('Não deu pra mandar', 'erro', (e as Error).message)
    }
  }

  function aoTeclar(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // no PC Enter envia e Shift+Enter pula linha; no celular Enter pula linha (o botao envia)
    const teclado = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    if (e.key === 'Enter' && !e.shiftKey && teclado && !e.nativeEvent.isComposing) {
      e.preventDefault()
      enviarDoCampo()
    }
  }

  const itens = useMemo(() => itensDaConversa(msgs, agora), [msgs, agora])
  const novasAbaixo = msgs.filter(m => m.de === id && m.seq > vistoSeq).length
  const hj = hoje()
  const pres = presencaVigente(porAmigo, recebidoEm, id)
  const sub = descreverPresenca(pres, recebidoEm || agora) ?? (cartao ? linhaDeEstado(cartao, hj) : '')
  const vazio = estado === 'ok' && !msgs.length && !pendentes.length

  return (
    <>
      <header className="shrink-0 bg-bg/95 border-b border-line/60 safe-t relative">
        <div className="flex items-center gap-2 px-3 h-14">
          <button onClick={voltar} aria-label="Voltar"
            className="toque w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-muted active:bg-surface-2 lg:hidden">
            <Icone nome="chevron-direita" tamanho={20} traco={2.2} className="rotate-180" />
          </button>
          <Link to={amigo ? `/social/amigo?id=${encodeURIComponent(id)}` : '/social'}
            className="flex-1 min-w-0 flex items-center gap-2.5 active:opacity-70">
            <Avatar nome={rotulo} foto={cartao?.foto} tamanho="sm" semente={id}
              presenca={pres && pres.estado !== 'offline' ? pres.estado : undefined} />
            <span className="min-w-0">
              <span className="block text-[15px] font-bold leading-tight truncate">{rotulo}</span>
              {sub && (
                <span className={`block text-[11.5px] truncate ${pres?.estado === 'treinando' ? 'text-treinando font-semibold' : pres?.estado === 'online' ? 'text-good' : 'text-muted'}`}>
                  {sub}
                </span>
              )}
            </span>
          </Link>
          {pres?.estado === 'treinando' && (
            <Link to={`/social/ao-vivo?id=${encodeURIComponent(id)}`} aria-label={`Acompanhar o treino de ${primeiro}`}
              className="toque w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-treinando active:bg-surface-2">
              <Icone nome="halter" tamanho={20} />
            </Link>
          )}
        </div>
      </header>

      {!logada ? (
        <Vazio icone="pessoas" titulo="Entre na sua conta" texto="Pra conversar com seus amigos, entre na sua conta."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      ) : estado === 'carregando' ? (
        <div className="flex-1 px-4 pt-6"><EsqueletoLista linhas={4} /></div>
      ) : estado === 'negado' ? (
        <Vazio icone="cadeado" titulo="Não dá pra conversar"
          texto="Só dá pra conversar com amigos e com a sua equipe."
          acao={<Link to="/social"><Btn>Voltar pro Social</Btn></Link>} />
      ) : estado === 'sem-conta' ? (
        <Vazio icone="pessoas" titulo="Sua sessão terminou" texto="Entre de novo pra ver a conversa."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      ) : estado === 'rede' ? (
        <Vazio icone="nuvem-off" titulo="Sem conexão" texto="A conversa volta quando a internet voltar."
          acao={<Btn onClick={() => location.reload()}>Tentar de novo</Btn>} />
      ) : (
        <>
          <div className="relative flex-1 min-h-0">
            <div ref={lista} onScroll={aoRolar} role="log" aria-label={`Conversa com ${rotulo}`} aria-live="polite"
              className="h-full overflow-y-auto overscroll-contain px-3 py-3">
              {mais && (
                <div className="flex justify-center mb-2">
                  <button type="button" onClick={carregarAntigas} disabled={carregandoAntigas}
                    className="h-8 px-3.5 rounded-full bg-surface-2 text-[12.5px] font-semibold text-muted active:opacity-70 disabled:opacity-60">
                    {carregandoAntigas ? 'Buscando...' : 'Ver mensagens anteriores'}
                  </button>
                </div>
              )}

              {vazio && (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 pb-8">
                  <Avatar nome={rotulo} foto={cartao?.foto} tamanho="xl" semente={id} />
                  <p className="texto-subtitulo mt-3">Diga oi pra {primeiro}</p>
                  <p className="texto-apoio text-muted mt-1 mb-4">Mande uma mensagem ou chame pra treinar.</p>
                  {!semMensagens && (
                    <button type="button" onClick={chamarPraTreinar}
                      className="h-10 px-4 rounded-full border border-accent/40 bg-accent/10 text-[13.5px] font-semibold text-accent active:bg-accent/20">
                      Bora treinar? 💪
                    </button>
                  )}
                </div>
              )}

              {itens.map(i => i.tipo === 'dia'
                ? <Dia key={i.chave} rotulo={i.rotulo} />
                : <Balao key={i.chave} m={i.m} meu={i.m.de !== id} inicio={i.inicioBloco} fim={i.fimBloco}
                    visto={i.m.de !== id && i.m.seq <= lidaAte} nome={rotulo} />)}

              {pendentes.map(p => (
                <Enviando key={p.id} p={p}
                  tentar={() => enviarTexto(p.texto, p.id)}
                  descartar={() => setPendentes(l => l.filter(x => x.id !== p.id))} />
              ))}
            </div>

            {!noFundo && novasAbaixo > 0 && (
              <button type="button" onClick={() => { noFundoRef.current = true; irPraBaixo(true) }}
                className="absolute left-1/2 -translate-x-1/2 bottom-3 h-9 pl-3.5 pr-3 rounded-full grad-accent text-white text-[13px] font-bold shadow-lg flex items-center gap-1.5 active:opacity-80">
                {novasAbaixo === 1 ? 'Nova mensagem' : `${novasAbaixo} novas mensagens`}
                <Icone nome="chevron-baixo" tamanho={16} traco={2.6} />
              </button>
            )}
          </div>

          {semMensagens ? (
            <p className="shrink-0 px-4 pt-3.5 safe-pb-3 text-center texto-apoio text-muted border-t border-line/60">
              {primeiro} não está recebendo mensagens agora.
            </p>
          ) : (
            <div className="shrink-0 border-t border-line/60 bg-bg px-3 pt-2 safe-pb-2">
              <div className="flex items-end gap-2">
                <textarea ref={campo} value={texto} rows={1} maxLength={MAX_TEXTO}
                  onChange={e => setTexto(e.target.value)} onKeyDown={aoTeclar}
                  placeholder="Escreva uma mensagem" aria-label={`Mensagem para ${rotulo}`}
                  enterKeyHint="enter" autoCapitalize="sentences"
                  className="flex-1 min-w-0 resize-none rounded-2xl bg-surface border border-line/70 px-3.5 py-2 text-[15px] leading-[22px] outline-none focus:border-accent/60 placeholder:text-muted/75 max-h-[126px]" />
                <button type="button" onPointerDown={e => e.preventDefault()} onClick={enviarDoCampo}
                  disabled={!texto.trim()} aria-label="Enviar"
                  className="w-10 h-10 shrink-0 rounded-full grad-accent text-white flex items-center justify-center active:opacity-80 disabled:opacity-35 transition-opacity">
                  <Icone nome="enviar" tamanho={19} />
                </button>
              </div>
              {texto.length > MAX_TEXTO - 100 && (
                <p className="mt-1 px-1 text-right text-[11.5px] text-muted tabular-nums">{texto.length}/{MAX_TEXTO}</p>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */

function Dia({ rotulo }: { rotulo: string }) {
  return (
    <div className="flex justify-center my-3">
      <span className="px-3 py-1 rounded-full bg-surface-2 text-[11.5px] font-semibold text-muted capitalize">{rotulo}</span>
    </div>
  )
}

function Balao({ m, meu, inicio, fim, visto, nome }: {
  m: Mensagem; meu: boolean; inicio: boolean; fim: boolean; visto: boolean; nome: string
}) {
  const ts = Date.parse(m.criadoEm)

  // reacao e "bora treinar?" sao eventos: uma linha no meio, sem balao
  if (m.tipo === 'reacao' || m.tipo === 'cutucar') {
    const frase = frasePorEvento(m, meu ? m.de : 'eu', nome)
    return (
      <div className={`flex justify-center ${inicio ? 'mt-3' : 'mt-1'}`}>
        <span className="max-w-[88%] px-3 py-1.5 rounded-full bg-surface-2 text-[12.5px] text-muted text-center">
          {m.tipo === 'cutucar' && <span aria-hidden="true">💪 </span>}{frase}
        </span>
      </div>
    )
  }

  const arredonda = meu ? (fim ? 'rounded-2xl rounded-br-md' : 'rounded-2xl') : (fim ? 'rounded-2xl rounded-bl-md' : 'rounded-2xl')
  const cor = meu ? 'grad-accent text-white' : 'bg-surface border border-line/70'

  return (
    <div className={`flex flex-col ${meu ? 'items-end' : 'items-start'} ${inicio ? 'mt-3' : 'mt-0.5'}`}>
      <div className={`max-w-[82%] px-3.5 py-2 ${arredonda} ${cor}`}>
        {m.tipo === 'treino'
          ? <TreinoCompartilhado r={m.ref as RefTreino | null} meu={meu} />
          : <p className="text-[15px] leading-[21px] whitespace-pre-wrap break-words">{m.texto}</p>}
      </div>
      {fim && (
        <p className="mt-0.5 px-1 flex items-center gap-1 text-[11px] text-muted tabular-nums">
          {horaDaMensagem(ts)}
          {meu && (
            <span className={`flex items-center ${visto ? 'text-accent' : ''}`} aria-label={visto ? 'Visto' : 'Enviada'}>
              <Icone nome="check" tamanho={12} traco={2.6} />
              {visto && <Icone nome="check" tamanho={12} traco={2.6} className="-ml-1.5" />}
            </span>
          )}
        </p>
      )}
    </div>
  )
}

function TreinoCompartilhado({ r, meu }: { r: RefTreino | null; meu: boolean }) {
  if (!r) return <p className="text-[15px]">Treino compartilhado</p>
  return (
    <div className="min-w-[180px]">
      <p className={`text-[11px] font-bold uppercase tracking-wide ${meu ? 'text-white/80' : 'text-muted'}`}>Treino</p>
      <p className="text-[15px] font-bold leading-tight break-words">{r.nome}</p>
      <p className={`mt-0.5 text-[12.5px] tabular-nums ${meu ? 'text-white/85' : 'text-muted'}`}>
        {pl(r.series, 'série')}{r.volume > 0 ? ` · ${n0(r.volume)} kg` : ''}{r.minutos > 0 ? ` · ${r.minutos} min` : ''}
      </p>
    </div>
  )
}

function Enviando({ p, tentar, descartar }: { p: Pendente; tentar: () => void; descartar: () => void }) {
  return (
    <div className="flex flex-col items-end mt-3">
      <div className={`max-w-[82%] px-3.5 py-2 rounded-2xl rounded-br-md grad-accent text-white ${p.falhou ? 'opacity-60' : 'opacity-75'}`}>
        <p className="text-[15px] leading-[21px] whitespace-pre-wrap break-words">{p.texto}</p>
      </div>
      {p.falhou ? (
        <p className="mt-1 px-1 flex items-center gap-2 text-[11.5px] text-bad">
          <button type="button" onClick={tentar} className="font-semibold underline underline-offset-2 text-left">
            {p.motivo ?? 'Não enviada. Toque pra tentar de novo'}
          </button>
          <button type="button" onClick={descartar} aria-label="Descartar mensagem" className="text-muted">
            <Icone nome="x" tamanho={13} traco={2.4} />
          </button>
        </p>
      ) : (
        <p className="mt-0.5 px-1 text-[11px] text-muted">Enviando...</p>
      )}
    </div>
  )
}
