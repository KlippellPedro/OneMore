import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BarraTopo } from '../components/BarraTopo'
import { BotaoIcone } from '../components/BotaoIcone'
import { Segmentado } from '../components/Segmentado'
import { Avatar } from '../components/Avatar'
import { Badge } from '../components/Badge'
import { Icone } from '../components/Icone'
import { ListaConversas } from '../components/ListaConversas'
import { Reacoes } from '../components/Reacoes'
import { Grupo, ListaItem } from '../components/ListaItem'
import { EsqueletoLista } from '../components/Esqueleto'
import { Btn, Card, Secao, Sheet, Vazio } from '../components/ui'
import { usePerfil } from '../state/hooks'
import { useConta } from '../state/conta'
import { useSocial } from '../state/social'
import { usePresenca, presencaVigente } from '../state/presenca'
import { hoje } from '../db'
import { cartaoLocal, type Amigo } from '../lib/social/amigos'
import { estadoEquipe, type EstadoEquipe } from '../lib/social/equipe'
import { quandoFoi, type Cartao } from '../lib/social/cartao'
import { calcNivel, rankDoNivel } from '../lib/xp/xp'
import {
  atividadeDosAmigos, linhaDeEstado, marcaDeRecordes, medalhaDe, pessoaDoAmigo, rankingDaSemana,
  recordesNovos, streakDoCartao, topDoRanking, type ItemAtividade, type LinhaRanking, type Medalha, type Pessoa,
} from '../lib/social/ranking'
import { descreverPresenca, ordenarComPresenca, type PresencaAmigo } from '../lib/social/aoVivo'
import { n0, n1, pl } from '../lib/app/format'

/**
 * A aba Social: amigos, ranking da semana e atividade. Tudo vem do cartao que
 * cada amigo publica (lib/social/cartao.ts) - nada de dieta, peso, saude nem e-mail.
 * No celular sao tres abas (Amigos | Atividade | Conversas); no PC as duas
 * primeiras ficam lado a lado e as conversas tem tela propria (balao no topo).
 */

type Aba = 'amigos' | 'atividade' | 'conversas'

const COR_MEDALHA: Record<Medalha, string> = { ouro: '#e0b04a', prata: '#b6bfc9', bronze: '#c9814a' }

const volume = (kg: number) => (kg >= 1000 ? `${n1(kg / 1000)} t` : `${n0(kg)} kg`)

/** Marca dos recordes de cada amigo na ultima visita: so pra o card "bateu um recorde novo". */
const CHAVE_PRS = 'onemore:social:prs'
function lerMarca(): Record<string, number> | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_PRS) ?? 'null')
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null
  } catch { return null }
}
function gravarMarca(m: Record<string, number>) {
  try { localStorage.setItem(CHAVE_PRS, JSON.stringify(m)) } catch { /* sem storage */ }
}

export default function Social() {
  const perfil = usePerfil()
  const conta = useConta(s => s.estado)
  const amigos = useSocial(s => s.amigos)
  const carga = useSocial(s => s.carga)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const naoLidas = useSocial(s => s.naoLidas)
  const naoLidasDe = useSocial(s => s.porAmigo)
  const [params] = useSearchParams()
  // ?aba=conversas: o aviso "Ana: bora treinar?" e o menu levam direto pra la
  const [aba, setAba] = useState<Aba>(params.get('aba') === 'conversas' ? 'conversas' : 'amigos')
  const [meu, setMeu] = useState<Cartao | null>(null)
  const [equipe, setEquipe] = useState<EstadoEquipe | null>(null)
  const [rankingAberto, setRankingAberto] = useState(false)
  // o que cada amigo tinha na ultima visita, fixo enquanto a tela esta aberta
  const [marcaAntes] = useState(lerMarca)
  const porAmigo = usePresenca(s => s.porAmigo)
  const recebidoEm = usePresenca(s => s.recebidoEm)
  const hj = hoje()

  const logada = conta === 'logada' || conta === 'offline'

  useEffect(() => {
    if (!logada) return
    carregarAmigos()
    estadoEquipe().then(setEquipe).catch(() => {})
    // volta pro app (celular desbloqueado, outra aba): atualiza
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      carregarAmigos()
      estadoEquipe().then(setEquipe).catch(() => {})
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [logada, carregarAmigos])

  useEffect(() => { cartaoLocal().then(setMeu).catch(() => {}) },
    [perfil.xp, perfil.nome, perfil.fotoMini, perfil.metaTreinosSemana, perfil.social?.foto])

  const eu: Pessoa = useMemo(() => ({
    id: 'eu', nome: perfil.nome, foto: perfil.fotoMini ?? perfil.foto, cartao: meu,
  }), [perfil.nome, perfil.fotoMini, perfil.foto, meu])
  const pessoas = useMemo(() => (amigos ?? []).map(pessoaDoAmigo), [amigos])

  // guarda quantos recordes cada um tem, pra a proxima visita saber o que e novo
  useEffect(() => { if (amigos) gravarMarca(marcaDeRecordes(pessoas)) }, [amigos, pessoas])

  const ranking = useMemo(() => rankingDaSemana(eu, pessoas, hj), [eu, pessoas, hj])
  const novos = useMemo(() => recordesNovos(marcaAntes, pessoas), [marcaAntes, pessoas])
  const atividade = useMemo(() => atividadeDosAmigos(pessoas, hj, { recordes: novos }), [pessoas, hj, novos])
  // so vale a presenca que chegou ha pouco: sem sinal (rede caiu) nao se afirma nada
  const presenca = useMemo(() => {
    const p: Record<string, PresencaAmigo> = {}
    for (const a of amigos ?? []) {
      const v = presencaVigente(porAmigo, recebidoEm, a.id)
      if (v) p[a.id] = v
    }
    return p
  }, [amigos, porAmigo, recebidoEm])
  // treinando primeiro, depois online, depois quem foi visto mais recente
  const ordenados = useMemo(() => ordenarComPresenca(amigos ?? [], presenca), [amigos, presenca])
  const treinandoAgora = ordenados.filter(a => presenca[a.id]?.estado === 'treinando')

  const topo = (
    <BarraTopo titulo="Social" conta
      sub={amigos?.length ? pl(amigos.length, 'amigo') : 'Treine junto com quem você gosta'}
      acoes={(
        <>
          {/* no celular as conversas sao uma aba; no PC, uma tela de duas colunas */}
          <BotaoIcone to="/social/conversa" icone="balao" rotulo="Conversas" contador={naoLidas} className="hidden lg:flex" />
          <BotaoIcone to="/social/adicionar" icone="pessoa-mais" rotulo="Adicionar amigo" />
        </>
      )} />
  )

  if (conta === 'sem-conta') {
    return (
      <div>
        {topo}
        <Vazio icone="pessoas" titulo="Entre pra ver seus amigos"
          texto="Com uma conta você vê como seus amigos estão treinando, compara a semana e manda treinos pra eles."
          acao={<Link to="/conta"><Btn variant="primary">Entrar ou criar conta</Btn></Link>} />
      </div>
    )
  }

  if (!logada || carga === 'inicial' || (carga === 'carregando' && !amigos)) {
    return (
      <div>
        {topo}
        <div className="px-4 pt-2"><EsqueletoLista linhas={4} /></div>
      </div>
    )
  }

  if (carga === 'sem-conta') {
    return (
      <div>
        {topo}
        <Vazio icone="pessoas" titulo="Entre pra ver seus amigos"
          texto="Sua sessão terminou. Entre de novo pra ver seus amigos."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      </div>
    )
  }

  if (carga === 'offline' || !amigos) {
    return (
      <div>
        {topo}
        <Vazio icone="nuvem-off" titulo="Sem conexão"
          texto="Seus treinos continuam funcionando. Os amigos voltam quando a internet voltar."
          acao={<Btn onClick={() => carregarAmigos()}>Tentar de novo</Btn>} />
      </div>
    )
  }

  const comCartao = pessoas.filter(p => p.cartao).length
  const temEquipe = !!(equipe?.participo || equipe?.minha)

  return (
    <div>
      {topo}

      <div className="px-4 pt-1">
        <Segmentado<Aba> className="mb-4 lg:hidden" rotulo="Seção do Social" valor={aba} onChange={setAba}
          opcoes={[
            { id: 'amigos', rotulo: 'Amigos' },
            { id: 'atividade', rotulo: 'Atividade' },
            { id: 'conversas', rotulo: 'Conversas', contador: naoLidas },
          ]} />

        {aba === 'conversas' && (
          <div className="lg:hidden">
            <Secao titulo="Conversas"><ListaConversas /></Secao>
          </div>
        )}

        <div className={`lg:grid lg:grid-cols-2 lg:gap-8 lg:items-start ${aba === 'conversas' ? 'hidden lg:grid' : ''}`}>
          {/* ---------------- amigos + ranking ---------------- */}
          <div className={`min-w-0 ${aba === 'amigos' ? '' : 'hidden lg:block'}`}>
            <CardEquipe equipe={equipe} />

            {treinandoAgora.length > 0 && (
              <Secao titulo="Treinando agora">
                <ul className="flex gap-4 overflow-x-auto -mx-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {treinandoAgora.map(a => (
                    <li key={a.id} className="shrink-0">
                      <Link to={`/social/ao-vivo?id=${encodeURIComponent(a.id)}`}
                        className="w-[72px] flex flex-col items-center gap-1.5 py-1 active:opacity-70"
                        aria-label={`Acompanhar o treino de ${a.cartao?.nome ?? 'amigo'}`}>
                        <Avatar nome={a.cartao?.nome ?? 'Amigo'} foto={a.cartao?.foto} tamanho="lg" semente={a.id} presenca="treinando" />
                        <span className="max-w-full truncate text-[12px] font-semibold">{(a.cartao?.nome ?? 'Amigo').split(' ')[0]}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Secao>
            )}

            {comCartao > 0 && (
              <Secao titulo="Ranking da semana"
                acao={ranking.length > 4
                  ? <button type="button" onClick={() => setRankingAberto(true)}
                      className="text-[12.5px] font-semibold text-accent px-1">Ver tudo ›</button>
                  : undefined}>
                <Card className="overflow-hidden divide-y divide-line/40">
                  {topDoRanking(ranking).map(l => <LinhaRank key={l.id} l={l} />)}
                </Card>
              </Secao>
            )}

            <Secao titulo="Amigos">
              {ordenados.length === 0 ? (
                <Card className="p-0">
                  <Vazio icone="pessoas" titulo="Treine com amigos"
                    texto="Veja quem treinou hoje, compare a semana e mande treinos pra quem você adicionar."
                    acao={<Link to="/social/adicionar"><Btn variant="primary">Convidar amigos</Btn></Link>} />
                </Card>
              ) : (
                <Card className="overflow-hidden divide-y divide-line/40">
                  {ordenados.map(a => <LinhaAmigo key={a.id} a={a} hj={hj} presenca={presenca[a.id]} agora={recebidoEm}
                    naoLidas={naoLidasDe[a.id] ?? 0} />)}
                </Card>
              )}
            </Secao>

            {ordenados.length > 0 && ordenados.length < 3 && (
              <Link to="/social/adicionar"
                className="mb-6 flex items-center gap-3 rounded-2xl border border-dashed border-accent/40 bg-accent/[.05] px-4 py-3.5 active:bg-accent/10">
                <span className="w-10 h-10 shrink-0 rounded-full bg-accent/15 text-accent flex items-center justify-center">
                  <Icone nome="pessoa-mais" tamanho={20} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block texto-corpo font-semibold">Convidar amigos</span>
                  <span className="block texto-apoio text-muted">Treinar junto dá mais vontade de ir</span>
                </span>
                <Icone nome="chevron-direita" tamanho={18} className="text-muted" />
              </Link>
            )}

            {!temEquipe && (
              <Grupo>
                <ListaItem icone="apito" titulo="Treinar com um personal" sub="Receba treino e dieta de um treinador"
                  to="/equipe" />
              </Grupo>
            )}
          </div>

          {/* ---------------- atividade ---------------- */}
          <div className={`min-w-0 ${aba === 'atividade' ? '' : 'hidden lg:block'}`}>
            <Secao titulo="Atividade">
              {atividade.length === 0 ? (
                <Card className="p-0">
                  <Vazio icone="faisca" titulo="Nada por aqui ainda"
                    texto="Quando seus amigos terminarem treinos, eles aparecem aqui." />
                </Card>
              ) : (
                <div className="space-y-2.5">
                  {atividade.map(i => (
                    <CardAtividade key={i.id} i={i} hj={hj}
                      podeReagir={!amigos.find(a => a.id === i.pessoaId)?.cartao?.semMensagens} />
                  ))}
                </div>
              )}
            </Secao>
          </div>
        </div>
      </div>

      <Sheet aberto={rankingAberto} fechar={() => setRankingAberto(false)} titulo="Ranking da semana">
        <p className="texto-apoio text-muted mb-3">De segunda até hoje. Empata quem tem os mesmos treinos e a mesma sequência.</p>
        <div className="rounded-2xl border border-line/70 overflow-hidden divide-y divide-line/40">
          {ranking.map(l => <LinhaRank key={l.id} l={l} />)}
        </div>
      </Sheet>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function CardEquipe({ equipe }: { equipe: EstadoEquipe | null }) {
  if (equipe?.participo) {
    return (
      <Grupo>
        <ListaItem icone="apito" titulo={`Seu treinador: ${equipe.participo.treinador}`}
          sub={equipe.participo.nome} to="/equipe" />
      </Grupo>
    )
  }
  if (equipe?.minha) {
    const n = equipe.minha.alunos.length
    return (
      <Grupo>
        <ListaItem icone="apito" titulo={`Seus alunos (${n})`}
          sub={n ? 'Painel, treinos e dietas' : 'Mande o código da equipe pro primeiro aluno'} to="/equipe" />
      </Grupo>
    )
  }
  return null
}

function LinhaRank({ l }: { l: LinhaRanking }) {
  const medalha = medalhaDe(l)
  return (
    <div className={`flex items-center gap-3 px-3.5 py-2.5 ${l.voce ? 'bg-accent/[.07]' : ''}`}>
      <span className="w-6 shrink-0 flex items-center justify-center text-[13px] font-bold text-muted tabular-nums"
        aria-label={`${l.pos}º lugar`}>
        {medalha
          ? <span style={{ color: COR_MEDALHA[medalha] }}><Icone nome="medalha" tamanho={20} preenchido /></span>
          : l.pos}
      </span>
      <Avatar nome={l.nome} foto={l.foto} tamanho="sm" semente={l.id} />
      <span className="flex-1 min-w-0 truncate texto-corpo font-semibold">{l.voce ? 'Você' : l.nome}</span>
      <span className="shrink-0 text-[13px] tabular-nums">
        <b>{l.treinos}</b>
        {l.meta > 0 && <span className="text-muted">/{l.meta}</span>}
        <span className="text-muted text-[11.5px]"> {l.treinos === 1 ? 'treino' : 'treinos'}</span>
      </span>
    </div>
  )
}

/** `agora` e a hora do ultimo sinal do servidor: a presenca se renova a cada 10-20 s, entao o relogio da linha anda junto. */
function LinhaAmigo({ a, hj, presenca, agora, naoLidas }: {
  a: Amigo; hj: string; presenca?: PresencaAmigo; agora: number; naoLidas: number
}) {
  const c = a.cartao
  const estado = descreverPresenca(presenca, agora) ?? linhaDeEstado(c, hj)
  const streak = c ? streakDoCartao(c, hj) : 0
  const rank = c ? rankDoNivel(calcNivel(c.xp).nivel) : null
  return (
    <div className="flex items-center">
      <Link to={`/social/amigo?id=${encodeURIComponent(a.id)}`}
        className="flex-1 min-w-0 flex items-center gap-3 pl-4 pr-2 py-3 hover:bg-surface-2/50 active:bg-surface-2">
        <Avatar nome={c?.nome ?? 'Amigo'} foto={c?.foto} tamanho="md" semente={a.id} anel={rank?.cor}
          presenca={presenca && presenca.estado !== 'offline' ? presenca.estado : undefined} />
        <span className="flex-1 min-w-0">
          <span className="block texto-corpo font-semibold truncate">{c?.nome ?? 'Amigo'}</span>
          <span className={`block texto-apoio ${presenca?.estado === 'treinando' ? 'text-treinando font-semibold line-clamp-2' : `truncate ${presenca?.estado === 'online' ? 'text-good' : 'text-muted'}`}`}>
            {estado}
          </span>
        </span>
        {streak > 1 && (
          <span className="shrink-0 flex items-center gap-0.5 text-[12.5px] font-bold text-warn" title="Dias seguidos">
            <Icone nome="chama" tamanho={15} />{streak}
          </span>
        )}
      </Link>
      {c?.semMensagens ? (
        <span title={`${(c.nome ?? 'Esse amigo').split(' ')[0]} não está recebendo mensagens`}
          className="w-11 h-11 mr-1.5 shrink-0 rounded-xl flex items-center justify-center text-muted opacity-35">
          <Icone nome="balao" tamanho={20} />
        </span>
      ) : (
        <Link to={`/social/conversa?id=${encodeURIComponent(a.id)}`}
          aria-label={naoLidas > 0 ? `Mensagens de ${c?.nome ?? 'amigo'}, ${naoLidas} novas` : `Mensagem para ${c?.nome ?? 'amigo'}`}
          className="relative w-11 h-11 mr-1.5 shrink-0 rounded-xl flex items-center justify-center text-muted hover:bg-surface-2 hover:text-txt active:bg-surface-2">
          <Icone nome="balao" tamanho={20} />
          {naoLidas > 0 && <Badge valor={naoLidas} className="absolute top-0.5 right-0 ring-2 ring-surface" />}
        </Link>
      )}
    </div>
  )
}

function CardAtividade({ i, hj, podeReagir }: { i: ItemAtividade; hj: string; podeReagir: boolean }) {
  const para = `/social/amigo?id=${encodeURIComponent(i.pessoaId)}`
  const quando = quandoFoi(i.dia, hj)
  if (i.tipo === 'recorde') {
    return (
      <Link to={para} className="block">
        <Card className="p-3.5 flex items-center gap-3 !border-xp/35 !bg-xp/[.07]">
          <Avatar nome={i.nome} foto={i.foto} tamanho="md" semente={i.pessoaId} />
          <span className="flex-1 min-w-0">
            <span className="block texto-corpo font-semibold truncate">{i.nome} <span className="font-medium text-muted">· {quando}</span></span>
            <span className="block texto-apoio text-xp font-semibold truncate">{i.titulo}</span>
            {i.melhor && (
              <span className="block texto-apoio text-muted truncate">
                Maior carga: {i.melhor.nome}, {n1(i.melhor.carga)} kg{i.melhor.reps ? ` x${i.melhor.reps}` : ''}
              </span>
            )}
          </span>
          <Icone nome="medalha" tamanho={26} preenchido className="shrink-0 text-xp" />
        </Card>
      </Link>
    )
  }
  return (
    <Card className="p-3.5">
      {/* o botao de reagir nao pode morar dentro do link: sao dois alvos de toque diferentes */}
      <Link to={para} className="block">
        <div className="flex items-center gap-3">
          <Avatar nome={i.nome} foto={i.foto} tamanho="md" semente={i.pessoaId} />
          <span className="flex-1 min-w-0">
            <span className="block texto-corpo font-semibold truncate">{i.nome}</span>
            <span className="block texto-apoio text-muted truncate">{i.titulo} · {quando}</span>
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2.5 pl-[52px]">
          {i.series != null && <Chip>{pl(i.series, 'série')}</Chip>}
          {!!i.volume && <Chip>{volume(i.volume)}</Chip>}
          {!!i.minutos && <Chip>{i.minutos} min</Chip>}
        </div>
      </Link>
      {podeReagir && (
        <Reacoes com={i.pessoaId} nome={i.nome} dia={i.dia} treino={i.titulo} className="mt-2.5 pl-[52px]" />
      )}
    </Card>
  )
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="text-[11.5px] px-2.5 py-1 rounded-full bg-surface-2 border border-line/70 text-muted tabular-nums">{children}</span>
}
