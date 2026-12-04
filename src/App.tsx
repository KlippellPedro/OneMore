import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { HashRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { rodarSeed } from './db/seed'
import { usuarioAtual, iniciarSyncAutomatico } from './lib/sync'
import { secaoDe } from './lib/secoes'
import { larguraDe, temAbas, temBarraLateral, CLASSE_LARGURA } from './lib/layout'
import { iniciarLembretes, publicarAgenda } from './lib/lembretes'
import { publicarCartao } from './lib/amigos'
import { iniciarPulso } from './lib/pulso'
import { useTreinoAoVivo } from './state/aoVivo'
import { atualizarEnvios } from './lib/avisos'
import { sanearXP } from './lib/xp'
import { lerLinkDeSenha, type LinkSenha } from './lib/linkSenha'
import { lerRetornoDoGoogle, avisoDeErroGoogle, type RetornoGoogle } from './lib/googleRetorno'
import { useUI } from './state/ui'
import { Feedback } from './components/Feedback'
import { AplicarTema } from './components/AplicarTema'
import { Icone } from './components/Icone'
import { VoltaDoGoogle } from './components/VoltaDoGoogle'
import { LimiteDeErro } from './components/LimiteDeErro'
import { usePerfilCarregado, useSessaoAtiva } from './state/hooks'
import { useConta } from './state/conta'
import { TabBar, MiniPlayer, BarraLateral, useEsconderComTeclado } from './components/Navegacao'

import Home from './pages/Home'
import Entrada from './pages/Entrada'

/**
 * Cada tela (fora o Inicio e a Entrada) e um pedaco separado do JS. Num pacote
 * so eram ~880 KB pra o celular ler e compilar antes do primeiro quadro, mesmo
 * que a pessoa so fosse olhar o Inicio. Os pedacos sao baixados logo depois que
 * o app abre (ver `adiantarPaginas`) e o service worker guarda todos, entao
 * trocar de tela continua instantaneo - e offline, na academia.
 */
const PAGINAS = {
  Treinos: () => import('./pages/Treinos'),
  Programas: () => import('./pages/Programas'),
  EditorRotina: () => import('./pages/EditorRotina'),
  Sessao: () => import('./pages/Sessao'),
  DetalheSessao: () => import('./pages/DetalheSessao'),
  Exercicios: () => import('./pages/Exercicios'),
  DetalheExercicio: () => import('./pages/DetalheExercicio'),
  Dieta: () => import('./pages/Dieta'),
  PlanoAlimentar: () => import('./pages/PlanoAlimentar'),
  Alimentos: () => import('./pages/Alimentos'),
  Diario: () => import('./pages/Diario'),
  ImprimirDiario: () => import('./pages/ImprimirDiario'),
  ImprimirDieta: () => import('./pages/ImprimirDieta'),
  ListaCompras: () => import('./pages/ListaCompras'),
  Progresso: () => import('./pages/Progresso'),
  Perfil: () => import('./pages/Perfil'),
  EditarPerfil: () => import('./pages/EditarPerfil'),
  Conta: () => import('./pages/Conta'),
  Configuracoes: () => import('./pages/Configuracoes'),
  SeusDados: () => import('./pages/SeusDados'),
  Lembretes: () => import('./pages/Lembretes'),
  Privacidade: () => import('./pages/Privacidade'),
  Social: () => import('./pages/Social'),
  AdicionarAmigo: () => import('./pages/AdicionarAmigo'),
  PerfilAmigo: () => import('./pages/PerfilAmigo'),
  AoVivo: () => import('./pages/AoVivo'),
  Conversa: () => import('./pages/Conversa'),
  PrivacidadeSocial: () => import('./pages/PrivacidadeSocial'),
  Notificacoes: () => import('./pages/Notificacoes'),
  Equipe: () => import('./pages/Equipe'),
  Aluno: () => import('./pages/Aluno'),
  ProgramaAluno: () => import('./pages/ProgramaAluno'),
  DietaAluno: () => import('./pages/DietaAluno'),
}

const Treinos = lazy(PAGINAS.Treinos)
const Programas = lazy(PAGINAS.Programas)
const EditorRotina = lazy(PAGINAS.EditorRotina)
const Sessao = lazy(PAGINAS.Sessao)
const DetalheSessao = lazy(PAGINAS.DetalheSessao)
const Exercicios = lazy(PAGINAS.Exercicios)
const DetalheExercicio = lazy(PAGINAS.DetalheExercicio)
const Dieta = lazy(PAGINAS.Dieta)
const PlanoAlimentar = lazy(PAGINAS.PlanoAlimentar)
const Alimentos = lazy(PAGINAS.Alimentos)
const Diario = lazy(PAGINAS.Diario)
const ImprimirDiario = lazy(PAGINAS.ImprimirDiario)
const ImprimirDieta = lazy(PAGINAS.ImprimirDieta)
const ListaCompras = lazy(PAGINAS.ListaCompras)
const Progresso = lazy(PAGINAS.Progresso)
const Perfil = lazy(PAGINAS.Perfil)
const EditarPerfil = lazy(PAGINAS.EditarPerfil)
const Conta = lazy(PAGINAS.Conta)
const Configuracoes = lazy(PAGINAS.Configuracoes)
const SeusDados = lazy(PAGINAS.SeusDados)
const Lembretes = lazy(PAGINAS.Lembretes)
const Privacidade = lazy(PAGINAS.Privacidade)
const Social = lazy(PAGINAS.Social)
const AdicionarAmigo = lazy(PAGINAS.AdicionarAmigo)
const PerfilAmigo = lazy(PAGINAS.PerfilAmigo)
const AoVivo = lazy(PAGINAS.AoVivo)
const Conversa = lazy(PAGINAS.Conversa)
const PrivacidadeSocial = lazy(PAGINAS.PrivacidadeSocial)
const Notificacoes = lazy(PAGINAS.Notificacoes)
const Equipe = lazy(PAGINAS.Equipe)
const Aluno = lazy(PAGINAS.Aluno)
const ProgramaAluno = lazy(PAGINAS.ProgramaAluno)
const DietaAluno = lazy(PAGINAS.DietaAluno)

/**
 * Baixa as outras telas quando o navegador estiver folgado: a primeira visita
 * a cada tela nao espera rede, e quem abre o app em casa e vai pra academia
 * sem internet ja tem tudo (mesmo antes de o service worker terminar de instalar).
 */
function adiantarPaginas() {
  const carregar = () => { for (const f of Object.values(PAGINAS)) f().catch(() => {}) }
  if ('requestIdleCallback' in window) window.requestIdleCallback(carregar, { timeout: 4000 })
  else setTimeout(carregar, 1500)
}

/** Enquanto o pedaco da tela chega (so na primeira vez, e quase sempre instantaneo). */
function CarregandoTela() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-label="Carregando">
      <div className="w-8 h-8 rounded-full border-2 border-line border-t-accent animate-spin" />
    </div>
  )
}

/** Erro numa tela nao derruba o app; trocar de rota zera o erro (ver LimiteDeErro). */
function RotasProtegidas({ children }: { children: ReactNode }) {
  const loc = useLocation()
  return (
    <LimiteDeErro key={loc.pathname}>
      <Suspense fallback={<CarregandoTela />}>{children}</Suspense>
    </LimiteDeErro>
  )
}

function AoTrocarDeRota() {
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  return null
}

/**
 * Glicemia so existe pra quem ligou diabetes tipo 1 no perfil. Esconder a aba
 * nao basta: sem isso o /diario continua abrindo por link, por atalho da tela
 * inicial ou por historico do navegador.
 */
function SoDiabetes({ children }: { children: ReactNode }) {
  const perfil = usePerfilCarregado()
  if (!perfil) return null
  if (perfil.diabetesTipo1 !== true) return <Navigate to="/" replace />
  return <>{children}</>
}

/**
 * O link de convite que as pessoas ja compartilharam e `#/amigos?convite=X`. A
 * tela de Amigos virou a aba Social, e o convite agora cai em "Adicionar
 * amigo" - o link continua abrindo, e leva o codigo junto.
 */
function RedirecionaAmigos() {
  const loc = useLocation()
  return <Navigate to={{ pathname: '/social/adicionar', search: loc.search }} replace />
}

/** Ponte entre o treino em andamento (banco) e o pulso de presenca: so existe depois do banco abrir. */
function LigarTreinoAoVivo() {
  useTreinoAoVivo()
  return null
}

/** Paginas de impressao (PDF) usam layout proprio, sem a moldura de app nem padding pra nav. */
function Miolo({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const treinando = !!useSessaoAtiva()
  if (loc.pathname.includes('/imprimir')) return <>{children}</>
  // o mini-player fica em cima das abas: com treino em andamento o fim da
  // pagina precisa de mais respiro, senao o ultimo card some embaixo dele
  // (as medidas vem de --base-abas, em index.css: a barra flutua e tem altura propria)
  const respiro = !temAbas(loc.pathname) ? 'pb-24'
    : treinando ? 'pb-[calc(var(--base-abas)+5.25rem)]' : 'pb-[calc(var(--base-abas)+1.5rem)]'
  // --cor-secao desce pra arvore inteira: componente nenhum precisa saber em
  // que pagina esta, so usar a variavel
  return (
    <div className={temBarraLateral(loc.pathname) ? 'lg:pl-[232px]' : ''}
      style={{ ['--cor-secao' as string]: secaoDe(loc.pathname).cor }}>
      <div className={`mx-auto ${respiro} min-h-full lg:pb-12 lg:pt-6 lg:px-6 ${CLASSE_LARGURA[larguraDe(loc.pathname)]}`}>
        {children}
      </div>
    </div>
  )
}

/**
 * Marca que a pessoa ja passou pela porta de entrada - entrando, criando conta
 * ou escolhendo usar sem conta. So a primeira abertura mostra aquela tela.
 */
const CHAVE_ENTRADA = 'onemore:entrada'

export default function App() {
  const [pronto, setPronto] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [entrada, setEntrada] = useState<'vendo' | 'mostrar' | 'ok'>('vendo')
  /**
   * O link do e-mail de "esqueci a senha" (`#/redefinir-senha?token=...`) abre a
   * tela de nova senha ANTES de tudo: passa na frente da porta de entrada e
   * tambem de quem ja usa o app. Fica em estado (e nao so no endereco) porque o
   * HashRouter nao conhece essa rota e a trocaria pelo inicio.
   */
  const [link, setLink] = useState<LinkSenha | null>(() => lerLinkDeSenha(location.hash))
  /**
   * Voltou do Google (`/?entrou=google#/...`)? So "entrou" precisa de tela
   * propria (VoltaDoGoogle: confere o dono dos dados e completa o perfil); o
   * resto vira so um aviso. A query some do endereco logo ao abrir.
   */
  const [volta, setVolta] = useState<Extract<RetornoGoogle, { tipo: 'entrou' }> | null>(() => {
    const r = lerRetornoDoGoogle(location.search)
    return r?.tipo === 'entrou' ? r : null
  })
  // a porta de entrada ja tinha sido passada antes de ir pro Google? (a volta pode desfazer o que ela mesma marcou)
  const estavaDentro = useRef(localStorage.getItem(CHAVE_ENTRADA) === '1')
  useEsconderComTeclado()

  useEffect(() => {
    const r = lerRetornoDoGoogle(location.search)
    if (!r) return
    history.replaceState(null, '', location.pathname + location.hash)
    const { toast } = useUI.getState()
    if (r.tipo === 'conectou') toast('Google conectado', 'ok', 'Agora você também entra com ele')
    else if (r.tipo === 'erro') {
      const a = avisoDeErroGoogle(r.motivo)
      if (a) toast(a.titulo, 'erro', a.sub)
    }
  }, [])

  // app ja aberto e o link chegando (aba ou PWA reaproveitados): so muda o endereco
  useEffect(() => {
    // le o hash DO EVENTO, nao o atual: o roteador pode ja ter trocado o endereco
    // desconhecido por "#/" quando este listener roda
    const aoMudar = (e: HashChangeEvent) => {
      const novo = lerLinkDeSenha(new URL(e.newURL).hash)
      if (novo) setLink(novo)
    }
    window.addEventListener('hashchange', aoMudar)
    return () => window.removeEventListener('hashchange', aoMudar)
  }, [])

  useEffect(() => {
    rodarSeed()
      .then(() => {
        setPronto(true)
        adiantarPaginas()
        // conserta XP de treino pago em dobro e total fora do ledger (ver sanearXP)
        sanearXP().catch(e => console.error('[xp] nao consegui conferir o ledger', e))
      })
      .catch(e => {
        console.error('[banco] nao abriu', e)
        setErro(String(e))
      })
  }, [])

  useEffect(() => {
    if (localStorage.getItem(CHAVE_ENTRADA) === '1') { setEntrada('ok'); return }
    // ja tem sessao valida (voltou noutro dia, ou outro aparelho): nao pergunta
    // de novo. Offline a chamada falha, e tudo bem - cai na tela, que tem a
    // saida "usar só neste aparelho".
    usuarioAtual()
      .then(u => {
        if (!u) return setEntrada('mostrar')
        localStorage.setItem(CHAVE_ENTRADA, '1')
        setEntrada('ok')
      })
      .catch(() => setEntrada('mostrar'))
  }, [])

  function passouDaEntrada() {
    localStorage.setItem(CHAVE_ENTRADA, '1')
    setEntrada('ok')
  }

  /**
   * O Google nao deu em nada (sem sessao, ou a pessoa desistiu na tela de conta
   * diferente e ja saiu): de volta pra tela de entrada, que nasceu antes da volta
   * e ja tinha sido dispensada. Quem ja estava dentro do app antes (usando so no
   * aparelho) continua la.
   */
  function aoFalharDoGoogle() {
    setVolta(null)
    if (!estavaDentro.current) {
      localStorage.removeItem(CHAVE_ENTRADA)
      setEntrada('mostrar')
    }
    useConta.getState().atualizar()
  }

  /** Sai da tela do link: tira o token do endereco (nao fica no historico) e volta pro que estava. */
  function sairDoLink() {
    history.replaceState(null, '', location.pathname + location.search)
    setLink(null)
  }

  /** Trocou a senha e ja esta dentro da conta: segue pro app, e o menu do avatar e o sino acompanham. */
  function terminouOLink() {
    passouDaEntrada()
    sairDoLink()
    useConta.getState().atualizar()
    atualizarEnvios()
  }

  // quem e a conta deste aparelho (menu do avatar) e quantos envios esperam resposta (sino)
  useEffect(() => {
    if (!pronto || entrada !== 'ok') return
    useConta.getState().atualizar()
    atualizarEnvios()
  }, [pronto, entrada])

  // rodizio dos lembretes: so faz algo depois que o usuario liberou notificacao
  useEffect(() => {
    if (!pronto) return
    return iniciarLembretes()
  }, [pronto])

  // sincroniza sozinho ao abrir, ao voltar pro app e quando a internet volta.
  // So roda depois da porta de entrada: antes disso nao ha sessao pra usar.
  useEffect(() => {
    if (!pronto || entrada !== 'ok') return
    // a primeira sincronizacao que da certo prova que ha conta: e a deixa pra
    // ligar o push e mandar a agenda (lembrete com o app fechado), sem esperar
    // o giro de 15 min dos lembretes
    let publicou = false
    return iniciarSyncAutomatico(() => {
      // o cartao de amigos so sai se mudou, e so fica guardado pra quem usa
      // amigos (ver lib/amigos.ts); falhar aqui nao e motivo de aviso
      publicarCartao().catch(() => {})
      atualizarEnvios()
      if (publicou) return
      publicou = true
      publicarAgenda()
    })
  }, [pronto, entrada])

  // presenca: avisa os amigos que estou online ou treinando e recebe o estado deles.
  // So depois da porta de entrada (antes nao ha sessao) e so com o app na tela
  useEffect(() => {
    if (!pronto || entrada !== 'ok') return
    return iniciarPulso()
  }, [pronto, entrada])

  if (erro) {
    // o detalhe tecnico ja foi pro console; pra quem usa, o que fazer
    return (
      <div role="alert" className="min-h-full flex items-center justify-center p-8 text-center">
        <div className="max-w-[320px]">
          <div className="flex justify-center mb-4 text-bad"><Icone nome="alerta" tamanho={40} /></div>
          <p className="font-bold mb-2">Não consegui abrir os dados deste aparelho</p>
          <p className="text-[13px] text-muted leading-relaxed mb-5">
            Costuma acontecer com o navegador em modo anônimo, sem espaço livre, ou com
            o OneMore aberto em outra aba durante uma atualização. Feche as outras abas
            e tente de novo.
          </p>
          <button onClick={() => location.reload()}
            className="h-11 px-6 rounded-xl grad-accent text-white font-bold text-sm">
            Tentar de novo
          </button>
        </div>
      </div>
    )
  }

  // o link do e-mail nao espera o banco abrir nem a checagem da porta: e so servidor e tela
  if (link) {
    return (
      <LimiteDeErro>
        <Entrada key={`link-${link.token ?? ''}`} link={link} pronto={terminouOLink} aoDispensarLink={sairDoLink} />
        <Feedback /><AplicarTema />
      </LimiteDeErro>
    )
  }

  const girando = (
    <div className="min-h-full flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 border-line border-t-accent animate-spin" />
    </div>
  )
  if (!pronto) return girando

  // voltou do Google: o servidor ja abriu a sessao; falta conferir o dono dos dados e completar o perfil
  if (volta) {
    return (
      <LimiteDeErro>
        <VoltaDoGoogle retorno={volta}
          pronto={() => { passouDaEntrada(); setVolta(null); useConta.getState().atualizar(); atualizarEnvios() }}
          falhou={aoFalharDoGoogle} />
        <Feedback /><AplicarTema />
      </LimiteDeErro>
    )
  }

  if (entrada === 'vendo') return girando

  if (entrada === 'mostrar') {
    return <LimiteDeErro><Entrada key="entrada" pronto={passouDaEntrada} /><Feedback /><AplicarTema /></LimiteDeErro>
  }

  return (
    <LimiteDeErro>
    <HashRouter>
      <AoTrocarDeRota />
      <Miolo>
        <RotasProtegidas>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/treinos" element={<Treinos />} />
          <Route path="/treinos/programas" element={<Programas />} />
          <Route path="/treinos/:id" element={<EditorRotina />} />
          <Route path="/sessao/:id" element={<Sessao />} />
          <Route path="/historico/:id" element={<DetalheSessao />} />
          <Route path="/exercicios" element={<Exercicios />} />
          <Route path="/exercicios/:id" element={<DetalheExercicio />} />
          <Route path="/dieta" element={<Dieta />} />
          <Route path="/dieta/plano" element={<PlanoAlimentar />} />
          <Route path="/dieta/imprimir" element={<ImprimirDieta />} />
          <Route path="/dieta/compras/imprimir" element={<ListaCompras />} />
          <Route path="/alimentos" element={<Alimentos />} />
          <Route path="/diario" element={<SoDiabetes><Diario /></SoDiabetes>} />
          <Route path="/diario/imprimir" element={<SoDiabetes><ImprimirDiario /></SoDiabetes>} />
          <Route path="/progresso" element={<Progresso />} />
          <Route path="/perfil" element={<Perfil />} />
          <Route path="/perfil/editar" element={<EditarPerfil />} />
          <Route path="/conta" element={<Conta />} />
          <Route path="/configuracoes" element={<Configuracoes />} />
          <Route path="/configuracoes/dados" element={<SeusDados />} />
          <Route path="/configuracoes/privacidade-social" element={<PrivacidadeSocial />} />
          <Route path="/lembretes" element={<Lembretes />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/social" element={<Social />} />
          <Route path="/social/adicionar" element={<AdicionarAmigo />} />
          <Route path="/social/amigo" element={<PerfilAmigo />} />
          <Route path="/social/ao-vivo" element={<AoVivo />} />
          <Route path="/social/conversa" element={<Conversa />} />
          <Route path="/amigos" element={<RedirecionaAmigos />} />
          <Route path="/notificacoes" element={<Notificacoes />} />
          <Route path="/equipe" element={<Equipe />} />
          <Route path="/equipe/aluno/:id" element={<Aluno />} />
          <Route path="/equipe/aluno/:id/treino" element={<ProgramaAluno />} />
          <Route path="/equipe/aluno/:id/dieta" element={<DietaAluno />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </RotasProtegidas>
      </Miolo>
      <LigarTreinoAoVivo />
      <MiniPlayer />
      <TabBar />
      <BarraLateral />
      <Feedback />
      <AplicarTema />
    </HashRouter>
    </LimiteDeErro>
  )
}
