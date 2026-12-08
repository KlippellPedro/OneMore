import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Cabecalho } from '../components/Cabecalho'
import { BotaoIcone } from '../components/BotaoIcone'
import { Menu, MenuItem } from '../components/Menu'
import { Avatar } from '../components/Avatar'
import { Icone } from '../components/Icone'
import { CartaoTreino } from '../components/CartaoTreino'
import { SheetEnviar } from '../components/SheetEnviar'
import { Reacoes } from '../components/Reacoes'
import { Btn, Chip, Confirmar, Vazio } from '../components/ui'
import { EsqueletoLista } from '../components/Esqueleto'
import { useUI } from '../state/ui'
import { useConta } from '../state/conta'
import { useSocial } from '../state/social'
import { usePresenca, presencaVigente } from '../state/presenca'
import { useRotinas } from '../state/hooks'
import { hoje } from '../db'
import { removerAmigo } from '../lib/social/amigos'
import { ErroApi } from '../lib/sync/sync'
import { mandarMensagem, novoUuid } from '../lib/social/mensagens'
import { primeiroNome } from '../lib/social/conversa'
import { pacoteDaSemanaAtual } from '../lib/social/envios'
import { calcNivel, rankDoNivel } from '../lib/xp/xp'
import { haQuanto } from '../lib/social/cartao'
import { streakDoCartao } from '../lib/social/ranking'
import { descreverPresenca } from '../lib/social/aoVivo'
import { pl } from '../lib/app/format'

/**
 * O amigo por dentro: quem e, como esta indo na semana, os ultimos treinos e
 * as maiores cargas - tudo do cartao dele (lib/social/cartao.ts). Daqui da pra mandar
 * um treino e desfazer a amizade.
 */
export default function PerfilAmigo() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const nav = useNavigate()
  const { toast } = useUI()
  const conta = useConta(s => s.estado)
  const amigos = useSocial(s => s.amigos)
  const carga = useSocial(s => s.carga)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const rotinas = useRotinas()
  const [ancora, setAncora] = useState<HTMLElement | null>(null)
  const [menu, setMenu] = useState(false)
  const [desfazer, setDesfazer] = useState(false)
  const [enviar, setEnviar] = useState(false)
  const [oQue, setOQue] = useState<string>('semana')
  const porAmigo = usePresenca(s => s.porAmigo)
  const recebidoEm = usePresenca(s => s.recebidoEm)
  const hj = hoje()

  const logada = conta === 'logada' || conta === 'offline'
  // sempre atualiza ao abrir: o cartao do amigo muda a cada treino dele
  useEffect(() => { if (logada) carregarAmigos() }, [logada, carregarAmigos])

  const amigo = amigos?.find(a => a.id === id)
  const c = amigo?.cartao ?? null

  if (conta === 'sem-conta' || carga === 'sem-conta') {
    return (
      <div>
        <Cabecalho titulo="Amigo" />
        <Vazio icone="pessoas" titulo="Entre na sua conta" texto="Pra ver seus amigos, entre na sua conta."
          acao={<Link to="/conta"><Btn variant="primary">Entrar</Btn></Link>} />
      </div>
    )
  }

  if (!amigos) {
    return (
      <div>
        <Cabecalho titulo="Amigo" />
        {carga === 'offline'
          ? <Vazio icone="nuvem-off" titulo="Sem conexão" texto="Os amigos voltam quando a internet voltar."
              acao={<Btn onClick={() => carregarAmigos()}>Tentar de novo</Btn>} />
          : <div className="px-4 pt-6"><EsqueletoLista linhas={3} /></div>}
      </div>
    )
  }

  if (!amigo) {
    return (
      <div>
        <Cabecalho titulo="Amigo" />
        <Vazio icone="pessoa" titulo="Esse amigo não está na sua lista"
          texto="A amizade pode ter sido desfeita."
          acao={<Link to="/social"><Btn>Voltar pro Social</Btn></Link>} />
      </div>
    )
  }

  const nivel = c ? calcNivel(c.xp).nivel : 1
  const rank = rankDoNivel(nivel)
  const streak = c ? streakDoCartao(c, hj) : 0
  const nome = c?.nome ?? 'Amigo'
  const presenca = presencaVigente(porAmigo, recebidoEm, id)
  const estadoAgora = descreverPresenca(presenca, recebidoEm)

  const semMensagens = !!c?.semMensagens
  const ultimo = c?.ultimos[0] ?? null

  async function chamarPraTreinar() {
    try {
      await mandarMensagem({ com: id, tipo: 'cutucar', id: novoUuid() })
      toast(`Chamei ${primeiroNome(nome)} pra treinar`, 'ok', 'O aviso já foi pra lá')
    } catch (e) {
      const status = e instanceof ErroApi ? e.status : 0
      if (status === 429) toast(`Você já chamou ${primeiroNome(nome)} faz pouco tempo`, 'info', 'Dá pra chamar de novo daqui a pouco')
      else if (status === 403) toast(`${primeiroNome(nome)} não está recebendo mensagens`, 'erro')
      else toast('Não deu pra chamar', 'erro', (e as Error).message)
    }
  }

  async function confirmarDesfazer() {
    try {
      await removerAmigo(id)
      setDesfazer(false)
      toast('Amizade desfeita', 'ok')
      await carregarAmigos()
      nav('/social', { replace: true })
    } catch (e) {
      toast('Não deu pra desfazer', 'erro', (e as Error).message)
    }
  }

  return (
    <div>
      <Cabecalho titulo={nome}
        acao={
          <BotaoIcone ref={setAncora} icone="mais-vertical" rotulo="Mais opções" temMenu expandido={menu}
            onClick={() => setMenu(v => !v)} />
        } />
      <Menu aberto={menu} onFechar={() => setMenu(false)} ancora={ancora} rotulo={`Opções de ${nome}`}>
        <MenuItem icone="lixeira" perigo onClick={() => setDesfazer(true)}>Desfazer amizade</MenuItem>
      </Menu>

      <div className="px-4 pt-6">
        <div className="flex flex-col items-center text-center mb-5">
          <Avatar nome={nome} foto={c?.foto} tamanho="xl" semente={id} anel={c ? rank.cor : undefined}
            presenca={presenca && presenca.estado !== 'offline' ? presenca.estado : undefined} />
          <h2 className="mt-3 text-[20px] font-extrabold leading-tight break-words max-w-full">{nome}</h2>
          {c ? (
            <p className="texto-apoio mt-1 flex flex-wrap items-center justify-center gap-x-1.5" style={{ color: rank.cor }}>
              Nível {nivel} · Rank {rank.nome}
              <span className="font-mono text-[11px] px-1.5 rounded border" style={{ borderColor: rank.cor }}>{rank.letra}</span>
              {streak > 0 && (
                <span className="inline-flex items-center gap-0.5 text-warn font-semibold">
                  · <Icone nome="chama" tamanho={14} /> {pl(streak, 'dia')} seguidos
                </span>
              )}
            </p>
          ) : (
            <p className="texto-apoio text-muted mt-1">O cartão aparece quando essa pessoa abrir o app.</p>
          )}
        </div>

        {estadoAgora && (
          <p className={`text-center texto-apoio font-semibold -mt-2 mb-4 ${
            presenca?.estado === 'treinando' ? 'text-treinando' : presenca?.estado === 'online' ? 'text-good' : 'text-muted'}`}>
            {estadoAgora}
          </p>
        )}

        {presenca?.estado === 'treinando' && (
          <Link to={`/social/ao-vivo?id=${encodeURIComponent(id)}`}
            className="mb-4 flex items-center gap-3 rounded-2xl border border-treinando/40 bg-treinando/[.08] px-4 py-3 active:bg-treinando/15">
            <span className="w-10 h-10 shrink-0 rounded-full bg-treinando/15 text-treinando flex items-center justify-center">
              <Icone nome="halter" tamanho={20} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block texto-corpo font-semibold">Acompanhar o treino</span>
              <span className="block texto-apoio text-muted">Veja série por série, ao vivo</span>
            </span>
            <Icone nome="chevron-direita" tamanho={18} className="text-muted" />
          </Link>
        )}

        <div className="grid grid-cols-3 gap-2 mb-5">
          <AcaoDoAmigo icone="balao" rotulo="Mensagem" desligada={semMensagens}
            onClick={() => nav(`/social/conversa?id=${encodeURIComponent(id)}`)} />
          <AcaoDoAmigo icone="halter" rotulo="Chamar pra treinar" desligada={semMensagens} onClick={chamarPraTreinar} />
          <AcaoDoAmigo icone="enviar" rotulo="Mandar treino" onClick={() => { setOQue('semana'); setEnviar(true) }} />
        </div>
        {semMensagens && (
          <p className="texto-apoio text-muted text-center -mt-2 mb-5">
            {primeiroNome(nome)} não está recebendo mensagens agora.
          </p>
        )}

        {ultimo && !semMensagens && (
          <div className="mb-5 rounded-2xl border border-line/70 cartao px-4 py-3 flex items-center gap-3">
            <span className="flex-1 min-w-0">
              <span className="block texto-apoio text-muted">Reagir ao último treino</span>
              <span className="block texto-corpo font-semibold truncate">{ultimo.nome}</span>
            </span>
            <Reacoes com={id} nome={nome} dia={ultimo.dia} treino={ultimo.nome} />
          </div>
        )}

        {c && (
          <CartaoTreino cartao={c} hoje={hj} semCabecalho
            atualizado={amigo.atualizadoEm ? haQuanto(new Date(amigo.atualizadoEm).getTime()) : null} />
        )}

        <p className="texto-apoio text-muted/80 text-center mt-4">
          Amigos desde {new Date(amigo.desde).toLocaleDateString('pt-BR')}
        </p>
      </div>

      <SheetEnviar aberto={enviar} fechar={() => setEnviar(false)} tipo="treino" amigoInicial={id}
        titulo={`Mandar treino pra ${nome}`}
        nomeInicial={oQue === 'semana' ? 'Minha semana de treino' : rotinas.find(r => r.id === oQue)?.nome ?? 'Treino'}
        montar={n => pacoteDaSemanaAtual(n, oQue === 'semana' ? undefined : [oQue])}>
        <p className="text-[12px] font-medium text-muted mb-1.5">O que mandar</p>
        <div className="flex gap-2 flex-wrap mb-4">
          <Chip ativo={oQue === 'semana'} onClick={() => setOQue('semana')}>Semana inteira</Chip>
          {rotinas.map(r => (
            <Chip key={r.id} ativo={oQue === r.id} onClick={() => setOQue(r.id)}>{r.nome}</Chip>
          ))}
        </div>
      </SheetEnviar>

      <Confirmar aberto={desfazer} perigo titulo="Desfazer amizade?"
        texto={`${nome} deixa de ver o seu cartão, e você deixa de ver o cartão dessa pessoa. A conversa de vocês também é apagada, dos dois lados. Pra voltar a ser amigos, um dos dois precisa usar o código do outro de novo.`}
        sim="Desfazer" onNao={() => setDesfazer(false)} onSim={confirmarDesfazer} />
    </div>
  )
}

/** Botao de acao do perfil: icone em cima, texto embaixo. `desligada` apaga o botao (o amigo nao recebe mensagens). */
function AcaoDoAmigo({ icone, rotulo, onClick, desligada }: {
  icone: string; rotulo: string; onClick?: () => void; desligada?: boolean
}) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick || desligada}
      title={desligada ? 'Não está recebendo mensagens' : undefined}
      className="min-h-[68px] rounded-2xl border border-line/70 cartao flex flex-col items-center justify-center gap-1.5 px-1 py-2 text-[11.5px] font-semibold leading-tight text-center active:scale-[.97] transition-transform disabled:opacity-40 disabled:active:scale-100">
      <Icone nome={icone} tamanho={22} className="text-accent" />
      {rotulo}
    </button>
  )
}
