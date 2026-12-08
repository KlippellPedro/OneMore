/**
 * Quando o app pode se recarregar sozinho pra pegar uma versao nova. A decisao,
 * sem tocar no navegador, pra poder ser testada: quem escuta o service worker e
 * recarrega a pagina e o `atualizacao.ts`.
 *
 * O problema que isto resolve: o PWA abre a versao que ja tem guardada e baixa a
 * nova em segundo plano. Sem recarregar, a pessoa so via a versao nova na
 * ABERTURA SEGUINTE - e acabava apelando pra Ctrl+F5 e pra fechar e abrir o app.
 *
 * A regra: recarregar sozinho e bom logo depois de abrir (ninguem fez nada ainda)
 * ou com o app escondido (ninguem ve), e RUIM no meio de um treino, com algo
 * digitado ou com uma janela aberta. Nesses casos o app so avisa.
 */

/** Depois de abrir (ou de voltar pro app) o recarregamento ainda passa batido. */
export const JANELA_ABERTURA_MS = 45_000

/** Duas recargas automaticas seguidas = algo errado: nunca entra em loop. */
export const INTERVALO_MINIMO_ENTRE_RECARGAS_MS = 20_000

/**
 * Telas em que uma recarga custa trabalho: treino em andamento, editor de treino
 * (a rota de `programas` e so uma lista), edicao do perfil e treino ao vivo.
 */
export const ROTAS_SENSIVEIS = /^#\/(sessao\/|treinos\/(?!programas)|perfil\/editar|social\/ao-vivo)/

export interface Situacao {
  /** Ha quanto tempo a pessoa entrou no app (abriu ou voltou pra ele), em ms. */
  idadeMs: number
  /** `location.hash`, ex.: "#/sessao/abc". */
  hash: string
  /** Tem Sheet, janela de confirmacao ou menu aberto (pode ter algo preenchido). */
  dialogoAberto: boolean
  /** O cursor esta num campo de texto. */
  digitando: boolean
  /** A aba/app esta escondido. */
  oculto: boolean
  /** Ha quanto tempo foi a ultima recarga automatica, em ms (Infinity = nunca). */
  desdeUltimaRecargaMs: number
}

export type Decisao = 'recarregar' | 'avisar'

export function decidir(s: Situacao): Decisao {
  if (s.desdeUltimaRecargaMs < INTERVALO_MINIMO_ENTRE_RECARGAS_MS) return 'avisar'
  if (ROTAS_SENSIVEIS.test(s.hash) || s.dialogoAberto || s.digitando) return 'avisar'
  return s.idadeMs <= JANELA_ABERTURA_MS || s.oculto ? 'recarregar' : 'avisar'
}
