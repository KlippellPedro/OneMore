import { API, chamar, ErroApi } from '../sync/sync'
import { db } from '../../db'
import { useConta } from '../../state/conta'
import { useSocial } from '../../state/social'
import { usePresenca } from '../../state/presenca'
import { useUI } from '../../state/ui'
import type { PresencaAmigo, TreinoAoVivo } from './aoVivo'
import { previaDaConversa, primeiroNome, quemMandouAgora } from './conversa'
import { listarConversas } from './mensagens'

/**
 * O "pulso": a cada 20 s, com o app na tela e a pessoa logada, o aparelho
 * avisa o servidor que esta online (ou treinando) e recebe de volta tudo que o
 * Social precisa - presenca dos amigos, versoes dos cartoes, envios e mensagens
 * que esperam. E uma requisicao so; com o Social aberto vai a cada 10 s. Com o
 * app em segundo plano nao ha consulta nenhuma.
 *
 * Nada aqui pode atrapalhar o treino: erro de rede e engolido (a presenca
 * velha vence sozinha, ver VALIDADE_PRESENCA_MS) e nunca vira aviso na tela.
 * Offline na academia o app funciona igual.
 */

const INTERVALO_MS = 20_000
const INTERVALO_SOCIAL_MS = 10_000
/** Conta sem amigo nem codigo: so volta a perguntar de hora em hora (pode ter ligado em outro aparelho). */
const SEM_SOCIAL_MS = 60 * 60_000
/** Mudou o treino (serie feita, exercicio trocado): espera um instante e manda a foto nova. */
const ESPERA_TREINO_MS = 2_000
const PRAZO_PULSO_MS = 8_000

interface RespostaPulso {
  usaSocial: boolean
  amigos: PresencaAmigo[]
  naoLidas: number
  porAmigo: Record<string, number>
  cartoes: Record<string, string>
  envios: number
}

/** A foto do treino em andamento, ou null. Quem a mantem em dia e o hook useTreinoAoVivo. */
let treinoAtual: TreinoAoVivo | null = null
let assinaturaTreino = ''
/** A conversa aberta na tela agora: o servidor nao manda push de quem ja esta lendo. */
let conversaAberta: string | null = null
let marcarPulso: ((ms: number) => void) | null = null
let ultimaPergunta = 0

export interface RespostaAoVivo {
  estado: 'online' | 'treinando' | 'offline'
  treino: TreinoAoVivo | null
  /** Quando a foto do treino foi atualizada pela ultima vez (ISO). */
  atualizadoEm: string | null
}

/** A foto do momento do treino de um amigo. 403 = nao e amigo, ou ele desligou o ao-vivo. */
export const lerTreinoAoVivo = (id: string) =>
  chamar<RespostaAoVivo>(`/social/ao-vivo?id=${encodeURIComponent(id)}`, {}, PRAZO_PULSO_MS)

/** Publica (ou tira) a foto do treino. Igual ao que ja foi mandado, nao faz nada. */
export function definirTreinoAoVivo(t: TreinoAoVivo | null) {
  const assinatura = t ? JSON.stringify(t) : ''
  if (assinatura === assinaturaTreino) return
  assinaturaTreino = assinatura
  treinoAtual = t
  marcarPulso?.(ESPERA_TREINO_MS)
}

export function definirConversaAberta(id: string | null) {
  if (id === conversaAberta) return
  conversaAberta = id
  marcarPulso?.(500)
}

/** Pede um sinal daqui a `ms` (a mudanca de privacidade, por exemplo, nao espera os 20 s). */
export function pedirPulso(ms = 0) {
  marcarPulso?.(ms)
}

/** Acabou de ligar amigos ou codigo: pergunta ja, sem esperar a hora de descanso. */
export function acordarPulso() {
  usePresenca.getState().definir({ usaSocial: null })
  ultimaPergunta = 0
  marcarPulso?.(0)
}

async function corpoDoPulso() {
  // so leitura (getPerfil abre transacao de escrita, e isto roda a cada 20 s)
  const social = (await db.perfil.get('me'))?.social ?? {}
  // escondido manda sobre tudo: nem o treino aparece
  if (social.online === false) return { estado: 'oculto' as const }
  if (treinoAtual) {
    const aoVivo = social.aoVivo !== false
    return { estado: 'treinando' as const, aoVivo, ...(aoVivo ? { treino: treinoAtual } : {}), conversa: conversaAberta }
  }
  return { estado: 'online' as const, conversa: conversaAberta }
}

let jaViuSinal = false

/** O id da conversa que esta na tela (rota #/social/conversa?id=...), ou null. */
function conversaNaTela(): string | null {
  const m = location.hash.match(/^#\/social\/conversa\?(?:[^#]*&)?id=([^&#]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

/**
 * Chegou mensagem enquanto o app esta aberto e a pessoa nao esta naquela
 * conversa: um aviso discreto no alto, com "Responder". "Mandar forca" durante
 * o treino so mostra o emoji, sem botao: nao tira ninguem da serie.
 */
function avisarDeMensagens(antes: Record<string, number>, depois: Record<string, number>) {
  const ids = quemMandouAgora(antes, depois).filter(id => id !== conversaNaTela() && id !== conversaAberta)
  if (!ids.length) return
  const { toast } = useUI.getState()
  const abrir = (id: string) => { location.hash = `#/social/conversa?id=${encodeURIComponent(id)}` }

  if (ids.length > 1) {
    toast(`${ids.length} pessoas te escreveram`, 'info', undefined, {
      rotulo: 'Abrir', fazer: () => { location.hash = '#/social?aba=conversas' },
    })
    return
  }
  const id = ids[0]
  listarConversas().then(lista => {
    const c = lista.find(x => x.com === id)
    const amigo = useSocial.getState().amigos?.find(a => a.id === id)
    const nome = c?.nome ?? amigo?.cartao?.nome ?? 'Nova mensagem'
    if (!c) return toast(nome, 'info', undefined, { rotulo: 'Responder', fazer: () => abrir(id) })
    const ref = c.ultima.ref as { aoVivo?: boolean } | null
    if (c.ultima.tipo === 'reacao' && ref?.aoVivo) return toast(`${primeiroNome(nome)} mandou ${c.ultima.texto}`, 'info')
    const previa = previaDaConversa(c.ultima, '', nome)
    if (c.ultima.tipo === 'texto') toast(nome, 'info', previa, { rotulo: 'Responder', fazer: () => abrir(id) })
    else toast(previa, 'info', undefined, { rotulo: 'Responder', fazer: () => abrir(id) })
  }).catch(() => { /* sem rede: o contador ja mostra que chegou */ })
}

function aplicar(r: RespostaPulso) {
  const porAmigo: Record<string, PresencaAmigo> = {}
  for (const a of r.amigos) porAmigo[a.id] = a
  usePresenca.getState().definir({ porAmigo, usaSocial: r.usaSocial, recebidoEm: Date.now() })
  if (!r.usaSocial) return

  const social = useSocial.getState()
  const antes = social.porAmigo
  social.definir({ envios: r.envios, naoLidas: r.naoLidas, porAmigo: r.porAmigo ?? {} })
  // o primeiro sinal depois de abrir o app so diz o que ja estava la: aviso e pro que chega com o app aberto
  if (jaViuSinal) avisarDeMensagens(antes, r.porAmigo ?? {})
  jaViuSinal = true

  // a lista de amigos so e baixada de novo quando algo mudou: gente nova, gente que saiu, cartao novo
  const lista = social.amigos
  if (lista) {
    const mudou = lista.length !== r.amigos.length
      || lista.some(a => !(a.id in porAmigo) || (r.cartoes[a.id] ?? null) !== (a.atualizadoEm ?? null))
    if (mudou) social.carregarAmigos()
  }
}

/**
 * Liga o pulso. Devolve a funcao que desliga (pro useEffect do App).
 * Chame so depois da porta de entrada (sem conta nao ha o que mandar).
 */
export function iniciarPulso(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let quando = 0
  let parado = false
  let emVoo = false

  /** Um pedido mais cedo vence; um mais tarde nao empurra o que ja esta marcado. */
  const agendar = (ms: number) => {
    if (parado) return
    const alvo = Date.now() + ms
    if (timer !== undefined && quando <= alvo) return
    clearTimeout(timer)
    quando = alvo
    timer = setTimeout(tick, ms)
  }
  marcarPulso = agendar

  const intervalo = () => (location.hash.startsWith('#/social') ? INTERVALO_SOCIAL_MS : INTERVALO_MS)
  jaViuSinal = false

  async function tick() {
    timer = undefined
    if (parado) return
    // em segundo plano nao se consulta nada: ao voltar, o visibilitychange chama de novo
    if (document.visibilityState === 'hidden') return
    if (emVoo) return agendar(2_000)

    const conta = useConta.getState().estado
    if (conta === 'carregando') return agendar(3_000)
    if (conta === 'sem-conta') return agendar(30_000)
    if (conta === 'offline') {
      // abriu sem internet e a rede voltou: confere a conta de novo, so ela sabe se ha sessao
      if (navigator.onLine) useConta.getState().atualizar()
      return agendar(10_000)
    }

    const agora = Date.now()
    if (usePresenca.getState().usaSocial === false && agora - ultimaPergunta < SEM_SOCIAL_MS) {
      return agendar(Math.min(60_000, SEM_SOCIAL_MS - (agora - ultimaPergunta)))
    }

    emVoo = true
    try {
      const r = await chamar<RespostaPulso>('/social/pulso', {
        method: 'PUT', body: JSON.stringify(await corpoDoPulso()),
      }, PRAZO_PULSO_MS)
      ultimaPergunta = Date.now()
      if (r) aplicar(r)
    } catch (e) {
      // 401: a sessao caiu; a tela Conta e o menu descobrem pela propria chamada
      if (e instanceof ErroApi && e.status === 401) useConta.getState().atualizar()
      // sem rede: fica o que ja se sabia, que perde a validade sozinho
    } finally {
      emVoo = false
    }
    agendar(intervalo())
  }

  /** Saindo do app: avisa que sumiu agora, sem esperar os 75 s do prazo de online. */
  function aoMudarVisibilidade() {
    if (document.visibilityState === 'visible') return agendar(0)
    // com treino em andamento a tela trava no descanso e isso nao e sair: o prazo de "treinando" (20 min) cuida
    if (treinoAtual || useConta.getState().estado !== 'logada' || usePresenca.getState().usaSocial === false) return
    try {
      void fetch(`${API}/social/pulso`, {
        method: 'PUT', keepalive: true, credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'ausente' }),
      }).catch(() => {})
    } catch { /* sem rede: o prazo de online resolve */ }
  }

  const aoAbrirSocial = () => { if (location.hash.startsWith('#/social')) agendar(0) }
  const aoVoltarRede = () => agendar(0)

  document.addEventListener('visibilitychange', aoMudarVisibilidade)
  window.addEventListener('hashchange', aoAbrirSocial)
  window.addEventListener('online', aoVoltarRede)
  agendar(1_500)

  return () => {
    parado = true
    clearTimeout(timer)
    marcarPulso = null
    document.removeEventListener('visibilitychange', aoMudarVisibilidade)
    window.removeEventListener('hashchange', aoAbrirSocial)
    window.removeEventListener('online', aoVoltarRede)
  }
}
