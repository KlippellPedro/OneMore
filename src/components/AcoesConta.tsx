import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePerfil, useNivel } from '../state/hooks'
import { useConta, useEstadoSync } from '../state/conta'
import { useSocial, totalDoSino } from '../state/social'
import { useUI } from '../state/ui'
import { sair } from '../lib/sync'
import { haQuanto } from '../lib/cartao'
import { Avatar } from './Avatar'
import { BotaoIcone } from './BotaoIcone'
import { Icone } from './Icone'
import { Menu, MenuCabecalho, MenuDivisor, MenuItem } from './Menu'
import { Confirmar } from './ui'

/** O que o icone da nuvem diz, em uma frase. Serve de rotulo pro leitor de tela. */
export function textoDoSync(estado: ReturnType<typeof useEstadoSync>) {
  switch (estado.estado) {
    case 'sincronizando': return 'Sincronizando'
    case 'offline': return 'Sem internet, sincroniza quando voltar'
    case 'falhou': return 'A última tentativa falhou'
    case 'nunca': return 'Ainda não sincronizou'
    default: return `Tudo sincronizado, ${estado.quando ? haQuanto(estado.quando.getTime()) : 'agora'}`
  }
}

/** A nuvem do estado da sincronizacao: cor e desenho dizem o que aconteceu. */
export function NuvemSync({ tamanho = 18 }: { tamanho?: number }) {
  const s = useEstadoSync()
  const icone = { ok: 'nuvem-ok', sincronizando: 'nuvem', offline: 'nuvem-off', falhou: 'nuvem-erro', nunca: 'nuvem' }[s.estado]
  const cor = { ok: 'text-good', sincronizando: 'text-accent', offline: 'text-muted', falhou: 'text-bad', nunca: 'text-muted' }[s.estado]
  return (
    <span title={textoDoSync(s)} role="img" aria-label={textoDoSync(s)}
      className={`${cor} ${s.estado === 'sincronizando' ? 'animate-pulse' : ''}`}>
      <Icone nome={icone} tamanho={tamanho} />
    </span>
  )
}

/**
 * Sino e avatar no canto do topo, no celular. O avatar abre o menu da conta:
 * perfil, social, conta, configuracoes, lembretes e sair. No PC os dois ficam na
 * barra lateral, entao aqui somem (lg:hidden) pra nao aparecer duas vezes.
 */
export function AcoesConta() {
  return (
    <div className="flex items-center lg:hidden">
      <Sino />
      <BotaoConta lado="baixo-direita" />
    </div>
  )
}

export function Sino({ className = '' }: { className?: string }) {
  const total = useSocial(totalDoSino)
  return <BotaoIcone icone="sino" rotulo="Notificações" to="/notificacoes" contador={total} className={className} />
}

/**
 * O botao do avatar e o menu que ele abre. `rodape` e o jeito do PC: o botao da
 * barra lateral mostra avatar e nome, e o menu sobe a partir dele.
 */
export function BotaoConta({ lado, rodape }: { lado: 'baixo-direita' | 'cima-esquerda'; rodape?: boolean }) {
  const perfil = usePerfil()
  const [aberto, setAberto] = useState(false)
  const [ancora, setAncora] = useState<HTMLElement | null>(null)
  const [saindo, setSaindo] = useState(false)
  const { estado: estadoConta, email, atualizar, limpar } = useConta()
  const sync = useEstadoSync()
  const naoLidas = useSocial(s => s.naoLidas)
  const { toast } = useUI()
  const nav = useNavigate()

  // abrir o menu confere a conta de novo: custa uma chamada pequena e evita o
  // menu dizer "sem conta" por causa de um estado velho
  useEffect(() => { if (aberto) atualizar() }, [aberto, atualizar])

  async function sairDaConta() {
    try {
      await sair()
      limpar()
      setSaindo(false)
      toast('Você saiu', 'ok', 'Os dados continuam neste aparelho')
    } catch (e) {
      setSaindo(false)
      toast('Não consegui sair', 'erro', (e as Error).message)
    }
  }

  const logada = estadoConta === 'logada' || (estadoConta === 'offline' && !!email)

  return (
    <>
      {rodape ? (
        <button ref={setAncora} type="button" onClick={() => setAberto(a => !a)}
          aria-haspopup="menu" aria-expanded={aberto}
          className="w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left transition-colors hover:bg-surface-2">
          <Avatar nome={perfil.nome} foto={perfil.fotoMini ?? perfil.foto} semente="eu" tamanho="sm" />
          <span className="flex-1 min-w-0 texto-apoio font-semibold text-txt truncate">{perfil.nome}</span>
          <Icone nome="chevron-cima" tamanho={16} className="text-muted shrink-0" />
        </button>
      ) : (
        <button ref={setAncora} type="button" onClick={() => setAberto(a => !a)}
          aria-label={`Conta de ${perfil.nome}`} aria-haspopup="menu" aria-expanded={aberto}
          className="relative w-11 h-11 shrink-0 rounded-xl flex items-center justify-center transition-colors hover:bg-surface-2">
          <Avatar nome={perfil.nome} foto={perfil.fotoMini ?? perfil.foto} semente="eu" tamanho="sm" />
        </button>
      )}

      <Menu aberto={aberto} onFechar={() => setAberto(false)} ancora={ancora} lado={lado} rotulo="Menu da conta">
        <CabecalhoDoMenu />
        {logada && sync.estado === 'falhou' && (
          <MenuItem icone="nuvem-erro" to="/conta" perigo>A última sincronização falhou</MenuItem>
        )}
        <MenuItem icone="pessoa" to="/perfil">Meu perfil</MenuItem>
        <MenuItem icone="pessoas" to="/social" contador={naoLidas}>Social</MenuItem>
        <MenuItem icone="apito" to="/equipe">Equipe e treinador</MenuItem>
        <MenuDivisor />
        <MenuItem icone="cadeado" to="/conta">Conta e segurança</MenuItem>
        <MenuItem icone="engrenagem" to="/configuracoes">Configurações</MenuItem>
        <MenuItem icone="sino" to="/lembretes">Lembretes</MenuItem>
        <MenuDivisor />
        {logada ? (
          <MenuItem icone="sair" perigo onClick={() => setSaindo(true)}>Sair</MenuItem>
        ) : (
          <MenuItem icone="pessoa-mais" onClick={() => nav('/conta')}>Entrar ou criar conta</MenuItem>
        )}
      </Menu>

      <Confirmar aberto={saindo} titulo="Sair da conta?" perigo sim="Sair"
        texto="Seus dados continuam neste aparelho. Pra voltar a sincronizar, é só entrar de novo."
        onNao={() => setSaindo(false)} onSim={sairDaConta} />
    </>
  )
}

function CabecalhoDoMenu() {
  const perfil = usePerfil()
  const { nivel, rank } = useNivel()
  const { estado, email } = useConta()
  const logada = estado === 'logada' || (estado === 'offline' && !!email)

  return (
    <MenuCabecalho>
      <div className="flex items-center gap-3">
        <Avatar nome={perfil.nome} foto={perfil.foto} semente="eu" tamanho="lg" anel={rank.cor} />
        <div className="min-w-0 flex-1">
          <p className="texto-subtitulo truncate">{perfil.nome}</p>
          <p className="texto-apoio text-muted truncate">
            {logada ? email : estado === 'carregando' ? 'Verificando a conta...' : 'Sem conta · só neste aparelho'}
          </p>
          <p className="texto-apoio mt-0.5" style={{ color: rank.cor }}>Nível {nivel} · Rank {rank.nome}</p>
        </div>
        {logada && <NuvemSync />}
      </div>
    </MenuCabecalho>
  )
}
