import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Cabecalho } from '../components/Cabecalho'
import { Avatar } from '../components/Avatar'
import { Icone } from '../components/Icone'
import { EsqueletoLista } from '../components/Esqueleto'
import { Btn, Card, Vazio } from '../components/ui'
import { useConta } from '../state/conta'
import { useSocial } from '../state/social'
import { useUI } from '../state/ui'
import { hoje } from '../db'
import { mandarMensagem } from '../lib/social/mensagens'
import { ErroApi } from '../lib/sync/sync'
import { lerTreinoAoVivo, type RespostaAoVivo } from '../lib/social/pulso'
import {
  cronometro, progressoDoTreino, textoDaSerie, volumeFeito, minutosEmTexto, type TreinoAoVivo,
} from '../lib/social/aoVivo'
import { n0, pl } from '../lib/app/format'

/**
 * Acompanhar o treino de um amigo em tempo quase real. Consulta o servidor a
 * cada 4 s com a tela visivel (e nada com ela escondida); o cronometro anda
 * sozinho aqui, a partir da hora que o treino comecou. So amigo le, e so se o
 * amigo deixou (Privacidade no social).
 */

const A_CADA_MS = 4_000

type Erro = 'privado' | 'sem-conta' | 'rede'
interface Visto { treino: TreinoAoVivo; em: number }

export default function AoVivo() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const conta = useConta(s => s.estado)
  const amigos = useSocial(s => s.amigos)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const logada = conta === 'logada' || conta === 'offline'

  const [r, setR] = useState<RespostaAoVivo | null>(null)
  const [visto, setVisto] = useState<Visto | null>(null)
  const [erro, setErro] = useState<Erro | null>(null)
  const [msgErro, setMsgErro] = useState('')
  const [agora, setAgora] = useState(() => Date.now())
  const [mandando, setMandando] = useState(false)
  const nav = useNavigate()
  const { toast } = useUI()

  const amigo = amigos?.find(a => a.id === id)
  const nome = amigo?.cartao?.nome ?? 'Seu amigo'
  const primeiro = nome.split(' ')[0]

  useEffect(() => { if (logada && !amigos) carregarAmigos() }, [logada, amigos, carregarAmigos])

  // relogio da tela: o cronometro e o "atualizado ha N s" andam sem ir ao servidor
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!logada || !id) return
    let vivo = true
    let timer: ReturnType<typeof setTimeout> | undefined

    async function buscar() {
      if (document.visibilityState === 'visible') {
        try {
          const resp = await lerTreinoAoVivo(id)
          if (!vivo || !resp) return
          setR(resp)
          setErro(null)
          if (resp.treino) {
            setVisto({ treino: resp.treino, em: resp.atualizadoEm ? new Date(resp.atualizadoEm).getTime() : Date.now() })
          }
        } catch (e) {
          if (!vivo) return
          if (e instanceof ErroApi && e.status === 403) { setErro('privado'); setMsgErro(e.message); return }
          if (e instanceof ErroApi && e.status === 401) { setErro('sem-conta'); return }
          // sem rede: segue mostrando o que tinha
          setErro('rede')
        }
      }
      if (vivo) timer = setTimeout(buscar, A_CADA_MS)
    }

    buscar()
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(timer)
      buscar()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      vivo = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [id, logada])

  const titulo = r?.estado === 'treinando' ? `${primeiro} está treinando` : 'Treino ao vivo'

  if (!logada) {
    return (
      <div>
        <Cabecalho titulo="Treino ao vivo" />
        <Vazio icone="pessoas" titulo="Entre na sua conta" texto="Pra acompanhar o treino de um amigo, entre na sua conta."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      </div>
    )
  }

  if (erro === 'sem-conta') {
    return (
      <div>
        <Cabecalho titulo="Treino ao vivo" />
        <Vazio icone="pessoas" titulo="Sua sessão terminou" texto="Entre de novo pra acompanhar o treino."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      </div>
    )
  }

  if (erro === 'privado') {
    return (
      <div>
        <Cabecalho titulo="Treino ao vivo" />
        <Vazio icone="olho-fechado" titulo="Não dá pra acompanhar"
          texto={msgErro || `${primeiro} não deixa acompanhar o treino ao vivo.`}
          acao={<Link to="/social"><Btn>Voltar pro Social</Btn></Link>} />
      </div>
    )
  }

  if (!r) {
    return (
      <div>
        <Cabecalho titulo="Treino ao vivo" />
        <div className="px-4 pt-6">
          {erro === 'rede'
            ? <Vazio icone="nuvem-off" titulo="Sem conexão" texto="O treino volta a aparecer quando a internet voltar." />
            : <EsqueletoLista linhas={4} />}
        </div>
      </div>
    )
  }

  const treinando = r.estado === 'treinando' && !!r.treino

  /** A reacao leva o treino de agora (aoVivo): quem recebe, treinando, so ve um aviso discreto "Leo mandou 💪". */
  async function mandarForca() {
    if (!r?.treino || mandando) return
    setMandando(true)
    try {
      await mandarMensagem({ com: id, tipo: 'reacao', texto: '💪', ref: { dia: hoje(), nome: r.treino.nome, aoVivo: true } })
      toast(`💪 pra ${primeiro}`, 'ok')
    } catch (e) {
      const status = e instanceof ErroApi ? e.status : 0
      toast(status === 403 ? `${primeiro} não está recebendo mensagens` : status === 429 ? 'Calma, é muita força de uma vez' : 'Não deu pra mandar',
        status === 403 || status === 429 ? 'info' : 'erro', status === 403 || status === 429 ? undefined : (e as Error).message)
    } finally {
      // um respiro entre uma e outra: uma rajada de toques vira uma rajada de avisos pra quem esta na serie
      setTimeout(() => setMandando(false), 1500)
    }
  }

  return (
    <div>
      <Cabecalho titulo={titulo} />
      <div className="px-4 pt-5 pb-4">
        <div className="flex items-center gap-3 mb-5">
          <Avatar nome={nome} foto={amigo?.cartao?.foto} tamanho="lg" semente={id}
            presenca={r.estado === 'offline' ? undefined : r.estado} />
          <div className="min-w-0">
            <p className="texto-subtitulo font-bold truncate">{nome}</p>
            <p className="texto-apoio text-muted">
              {treinando ? 'Treinando agora' : r.estado === 'online' ? 'Online' : 'Offline'}
            </p>
          </div>
        </div>

        {treinando && r.treino && (
          <Treinando t={r.treino} agora={agora} atualizadoEm={r.atualizadoEm} rede={erro === 'rede'} />
        )}

        {!treinando && (
          <Terminou visto={visto} estado={r.estado} primeiro={primeiro} agora={agora} id={id} />
        )}

        {amigo?.cartao?.semMensagens ? (
          <p className="texto-apoio text-muted text-center mt-5">{primeiro} não está recebendo mensagens agora.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 mt-5">
            <Btn onClick={mandarForca} disabled={!treinando || mandando}>
              <Icone nome="faisca" tamanho={17} /> Mandar força
            </Btn>
            <Btn onClick={() => nav(`/social/conversa?id=${encodeURIComponent(id)}`)}>
              <Icone nome="balao" tamanho={17} /> Mensagem
            </Btn>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Treinando({ t, agora, atualizadoEm, rede }: {
  t: TreinoAoVivo; agora: number; atualizadoEm: string | null; rede: boolean
}) {
  const pct = Math.round(progressoDoTreino(t) * 100)
  const ha = atualizadoEm ? Math.max(0, Math.round((agora - new Date(atualizadoEm).getTime()) / 1000)) : null

  return (
    <>
      <Card className="p-4 mb-3">
        <div className="flex items-start justify-between gap-3">
          <h2 className="texto-subtitulo font-extrabold leading-tight min-w-0 break-words">{t.nome}</h2>
          <span className="shrink-0 flex items-center gap-1.5 font-mono text-[15px] font-bold tabular-nums text-treinando"
            aria-label="Tempo de treino">
            <Icone nome="relogio" tamanho={16} />{cronometro(agora - t.inicio)}
          </span>
        </div>
        <div className="mt-3 h-2 rounded-full bg-surface-2 overflow-hidden"
          role="progressbar" aria-valuemin={0} aria-valuemax={t.total} aria-valuenow={t.feitas}
          aria-label="Séries feitas">
          <div className="h-full rounded-full grad-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="texto-apoio text-muted mt-1.5 tabular-nums">{t.feitas} de {pl(t.total, 'série')}</p>
      </Card>

      <Card className="overflow-hidden divide-y divide-line/40">
        {t.exercicios.map((e, i) => {
          const completo = e.series.length > 0 && e.series.every(s => s.feita)
          const atual = t.atual === i
          return (
            <div key={i} className={`flex items-start gap-3 px-4 py-3 ${atual ? 'bg-accent/[.08]' : ''}`}>
              <span className={`mt-0.5 w-5 h-5 shrink-0 flex items-center justify-center rounded-full ${
                completo ? 'bg-good/20 text-good' : atual ? 'text-accent' : 'text-muted/50'}`}
                aria-label={completo ? 'Feito' : atual ? 'Em andamento' : 'Por fazer'}>
                {completo ? <Icone nome="check" tamanho={13} traco={2.8} />
                  : atual ? <Icone nome="chevron-direita" tamanho={16} traco={2.6} />
                  : <span className="w-1.5 h-1.5 rounded-full bg-current" />}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`texto-corpo truncate ${atual ? 'font-bold' : 'font-semibold'} ${!completo && !atual ? 'text-muted' : ''}`}>
                  {e.nome}
                </p>
                <p className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[13px] tabular-nums">
                  {e.series.map((s, k) => (
                    <span key={k} className={s.feita ? 'text-txt' : 'text-muted/80'}>{s.feita ? textoDaSerie(s) : '·'}</span>
                  ))}
                </p>
              </div>
            </div>
          )
        })}
      </Card>

      <p className="texto-apoio text-muted/80 text-center mt-3" aria-live="polite">
        {rede ? 'Sem conexão. Mostrando o último que chegou.'
          : ha == null ? '' : ha < 2 ? 'Atualizado agora' : `Atualizado há ${ha < 60 ? `${ha} s` : `${Math.floor(ha / 60)} min`}`}
      </p>
    </>
  )
}

function Terminou({ visto, estado, primeiro, agora, id }: {
  visto: Visto | null; estado: RespostaAoVivo['estado']; primeiro: string; agora: number; id: string
}) {
  // nunca viu treinando nesta visita: so informa
  if (!visto) {
    return (
      <Card className="p-5 text-center">
        <p className="texto-corpo font-semibold mb-1">{primeiro} não está treinando agora</p>
        <p className="texto-apoio text-muted mb-4">
          {estado === 'online' ? 'Está no app, mas sem treino em andamento.' : 'Quando começar um treino, ele aparece aqui.'}
        </p>
        <Link to={`/social/amigo?id=${encodeURIComponent(id)}`}><Btn size="sm">Ver perfil</Btn></Link>
      </Card>
    )
  }

  const { treino, em } = visto
  // saiu do app no meio (a ultima foto tem mais de 20 s e ele esta offline): o treino pode seguir sem internet
  if (estado === 'offline') {
    return (
      <Card className="p-5">
        <p className="texto-corpo font-bold mb-1">{primeiro} saiu do app</p>
        <p className="texto-apoio text-muted leading-relaxed">
          O treino pode continuar sem internet. Último que chegou, há {minutosEmTexto(Math.max(0, Math.round((agora - em) / 60_000)))}:
          {' '}{treino.feitas} de {pl(treino.total, 'série')} de {treino.nome}.
        </p>
      </Card>
    )
  }

  const min = Math.max(1, Math.round((em - treino.inicio) / 60_000))
  const kg = volumeFeito(treino)
  return (
    <Card className="p-5 text-center" destaque>
      <div className="flex justify-center text-good mb-2"><Icone nome="trofeu" tamanho={34} preenchido /></div>
      <p className="texto-subtitulo font-extrabold mb-1">Terminou!</p>
      <p className="texto-corpo text-muted">
        {treino.nome} · {minutosEmTexto(min)}{kg > 0 ? ` · ${n0(kg)} kg` : ''}
      </p>
    </Card>
  )
}
