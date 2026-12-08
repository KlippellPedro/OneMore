import { chamar } from '../sync/sync'
import type {
  Conversa, Emoji, Mensagem, RefReacao, RefTreino, TipoMensagem,
} from './conversa'
import { chaveDeReacao } from './conversa'

/**
 * O chat falando com o servidor (servidor/mensagens.js). A parte pura - tipos,
 * agrupamento, frases - mora em conversa.ts.
 *
 * Conversa so existe entre amigos e entre treinador e aluno; o servidor confere
 * (403 pra qualquer outra pessoa). As mensagens ficam no servidor em texto, sem
 * criptografia de ponta a ponta, ate 180 dias.
 */

const PRAZO_MS = 8_000

export interface PaginaMensagens {
  mensagens: Mensagem[]
  /** Ha mensagens mais antigas pra buscar com `antes`. */
  mais: boolean
  /** A maior seq das MINHAS mensagens que a outra pessoa ja leu (pro "visto"). */
  lidaAte: number
}

export interface ConversaDaLista extends Conversa {
  /** Nome de quem esta do outro lado (cartao ou treinador), se o servidor soube dizer. */
  nome: string | null
}

export async function listarConversas(): Promise<ConversaDaLista[]> {
  const r = await chamar<{ conversas: ConversaDaLista[] }>('/conversas', {}, PRAZO_MS)
  return r?.conversas ?? []
}

/** Sem opcoes: as ultimas 50. `antes` pede as mais velhas que a seq; `depois`, as mais novas. */
export async function lerMensagens(com: string, op: { antes?: number; depois?: number } = {}): Promise<PaginaMensagens> {
  const q = new URLSearchParams({ com })
  if (op.antes != null) q.set('antes', String(op.antes))
  if (op.depois != null) q.set('depois', String(op.depois))
  const r = await chamar<PaginaMensagens>(`/conversas/mensagens?${q}`, {}, PRAZO_MS)
  return r ?? { mensagens: [], mais: false, lidaAte: 0 }
}

export interface NovaMensagem {
  com: string
  tipo: TipoMensagem
  texto?: string
  ref?: RefReacao | RefTreino
  /** Gerado no aparelho: tentar de novo com o mesmo id nao duplica a mensagem. */
  id?: string
}

export async function mandarMensagem(m: NovaMensagem): Promise<Mensagem> {
  const r = await chamar<{ mensagem: Mensagem }>('/conversas/mensagens', {
    method: 'POST', body: JSON.stringify(m),
  }, PRAZO_MS)
  if (!r) throw new Error('O servidor não respondeu.')
  return r.mensagem
}

export async function marcarComoLida(com: string): Promise<void> {
  await chamar<null>('/conversas/lida', { method: 'PUT', body: JSON.stringify({ com }) }, PRAZO_MS)
}

/** UUID v4. crypto.randomUUID so existe em contexto seguro; o resto cobre o http de teste. */
export function novoUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0'))
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`
}

/* ------------------------------------------------------------------ */
/* REACOES JA MANDADAS                                                 */
/* ------------------------------------------------------------------ */

const CHAVE_REACOES = 'onemore:reacoes'
const MAX_REACOES_GUARDADAS = 300

function lerReacoes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_REACOES) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}

/** O botao acende quando esta reacao a este treino ja foi mandada deste aparelho. */
export function reacaoJaMandada(com: string, emoji: Emoji, ref: { dia: string | null; nome: string }) {
  return lerReacoes().includes(chaveDeReacao(com, emoji, ref))
}

export function lembrarReacao(com: string, emoji: Emoji, ref: { dia: string | null; nome: string }) {
  const chave = chaveDeReacao(com, emoji, ref)
  const lista = lerReacoes().filter(c => c !== chave)
  lista.push(chave)
  try { localStorage.setItem(CHAVE_REACOES, JSON.stringify(lista.slice(-MAX_REACOES_GUARDADAS))) } catch { /* sem espaco: o botao so nao acende */ }
}
