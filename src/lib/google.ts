/**
 * Login com o Google, lado do app. O servidor faz o vai-e-volta com o Google
 * (ver servidor/google.js): aqui so se manda a pessoa pra la e se le o que
 * volta no endereco (`/?entrou=google#/...`).
 *
 * Nada de script do Google na pagina: e um redirecionamento comum.
 */
import { chamar } from './sync'
import { lerLinkDeSenha } from './linkSenha'

/** Pergunta curta: sem resposta rapida o botao simplesmente nao aparece (o login por e-mail segue valendo). */
const PRAZO_CONFIG_MS = 4000

let resposta: Promise<boolean> | null = null

/**
 * O servidor tem as chaves do Google? Sem internet, ou com o servidor sem elas,
 * e `false` e o botao nao aparece. So guarda a resposta quando ela veio: uma
 * falha de rede nao fica valendo ate recarregar.
 */
export function googleDisponivel(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(false)
  if (!resposta) {
    resposta = chamar<{ google?: boolean }>('/config', {}, PRAZO_CONFIG_MS)
      .then(r => r?.google === true)
      .catch(() => { resposta = null; return false })
  }
  return resposta
}

export { lerRetornoDoGoogle, avisoDeErroGoogle, type RetornoGoogle, type MotivoErroGoogle } from './googleRetorno'

export type IntencaoGoogle = 'entrar' | 'conectar'

/** Leva a pessoa pro Google. Volta pro mesmo lugar do app (o hash atual), por isso o `voltar`. */
export function iniciarGoogle(intencao: IntencaoGoogle = 'entrar') {
  // da tela do link de senha nao se volta pro link (ja foi gasto, ou nao vale mais): volta pro inicio
  const voltar = !location.hash || lerLinkDeSenha(location.hash) ? '#/' : location.hash
  location.href = `/api/google/entrar?intencao=${intencao}&voltar=${encodeURIComponent(voltar)}`
}

/** Nome e foto do Google, uma vez, logo depois de entrar. A foto ja vem como data URL (o servidor baixou). */
export const perfilDoGoogle = () => chamar<{ nome: string; foto: string | null }>('/google/perfil')

/** Solta o Google da conta (so quem tem senha). */
export const desconectarGoogle = () => chamar('/google', { method: 'DELETE' })
