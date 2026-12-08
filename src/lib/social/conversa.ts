/**
 * A parte PURA do chat (sem rede, sem React, sem banco): tipos, agrupamento por
 * dia, previas e as frases dos eventos. Tem teste em conversa.test.mjs; a parte
 * que fala com o servidor mora em mensagens.ts.
 */

/** A lista fechada do servidor (servidor/mensagens.js): outro emoji e recusado la. */
export const EMOJIS = ['💪', '🔥', '👏', '❤️', '😮'] as const
export type Emoji = (typeof EMOJIS)[number]
export type TipoMensagem = 'texto' | 'reacao' | 'cutucar' | 'treino'

/** A que treino a reacao se refere (o dia e o nome bastam pra achar de novo). */
export interface RefReacao { dia: string | null; nome: string; aoVivo?: boolean }
/** O treino compartilhado: os mesmos campos do cartao. */
export interface RefTreino { nome: string; dia: string; series: number; volume: number; minutos: number }

export interface Mensagem {
  id: string
  /** Ordem no servidor: serve de cursor (?antes= e ?depois=). */
  seq: number
  de: string
  para: string
  tipo: TipoMensagem
  texto: string
  ref: RefReacao | RefTreino | null
  criadoEm: string
  lidaEm: string | null
}

export interface Conversa {
  /** A outra pessoa. */
  com: string
  ultima: Mensagem
  naoLidas: number
}

export const MAX_TEXTO = 1000
/** Mensagens seguidas da mesma pessoa, com ate isto entre uma e outra, formam um bloco. */
export const BLOCO_MS = 5 * 60_000

/** Primeiro nome, pra frases curtas ("Leo te chamou pra treinar"). */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] || 'Seu amigo'

/* ------------------------------------------------------------------ */
/* DIAS E HORAS                                                        */
/* ------------------------------------------------------------------ */

const doze = (ts: number) => { const d = new Date(ts); d.setHours(12, 0, 0, 0); return d.getTime() }
/** Quantos dias de calendario separam `ts` de `agora` (0 = hoje, 1 = ontem). Meio-dia evita erro de horario de verao. */
export const diasAtras = (ts: number, agora: number) => Math.round((doze(agora) - doze(ts)) / 86_400_000)

export const chaveDoDia = (ts: number) => {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Hoje", "Ontem", o dia da semana (ate 6 dias atras) ou "3 de dez." (com o ano, se for de outro). */
export function rotuloDoDia(ts: number, agora: number): string {
  const n = diasAtras(ts, agora)
  if (n <= 0) return 'Hoje'
  if (n === 1) return 'Ontem'
  const d = new Date(ts)
  if (n < 7) return d.toLocaleDateString('pt-BR', { weekday: 'long' })
  const mesmoAno = d.getFullYear() === new Date(agora).getFullYear()
  return d.toLocaleDateString('pt-BR', mesmoAno
    ? { day: 'numeric', month: 'short' }
    : { day: 'numeric', month: 'short', year: 'numeric' })
}

// um formatador so: toLocaleTimeString remonta o Intl a cada chamada, e a conversa chama uma vez por balao
const FORMATO_HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const horaDaMensagem = (ts: number) => FORMATO_HORA.format(new Date(ts))

/** O tempo curto da lista de conversas: "agora", "12 min", "14:05" (hoje), "ontem", "sex.", "3 dez.". */
export function tempoCurto(ts: number, agora: number): string {
  const ms = agora - ts
  if (ms < 60_000) return 'agora'
  if (ms < 3_600_000 && diasAtras(ts, agora) === 0) return `${Math.floor(ms / 60_000)} min`
  const n = diasAtras(ts, agora)
  if (n <= 0) return horaDaMensagem(ts)
  if (n === 1) return 'ontem'
  const d = new Date(ts)
  if (n < 7) return d.toLocaleDateString('pt-BR', { weekday: 'short' })
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

/* ------------------------------------------------------------------ */
/* A LISTA DA CONVERSA                                                 */
/* ------------------------------------------------------------------ */

export type ItemConversa =
  | { tipo: 'dia'; chave: string; rotulo: string }
  | { tipo: 'msg'; chave: string; m: Mensagem; inicioBloco: boolean; fimBloco: boolean }

/**
 * Mensagens (da mais velha pra mais nova) em itens de tela: um separador a cada
 * dia novo e, em cada mensagem, se ela abre e/ou fecha um bloco de mensagens
 * seguidas da mesma pessoa (so a primeira mostra espaco em cima, so a ultima
 * mostra a hora).
 */
export function itensDaConversa(mensagens: Mensagem[], agora: number): ItemConversa[] {
  const itens: ItemConversa[] = []
  let diaAnterior = ''
  for (let i = 0; i < mensagens.length; i++) {
    const m = mensagens[i]
    const ts = Date.parse(m.criadoEm)
    const dia = chaveDoDia(ts)
    if (dia !== diaAnterior) {
      itens.push({ tipo: 'dia', chave: `dia-${dia}`, rotulo: rotuloDoDia(ts, agora) })
      diaAnterior = dia
    }
    const ant = mensagens[i - 1]
    const prox = mensagens[i + 1]
    const junto = (a: Mensagem | undefined, b: Mensagem) =>
      !!a && a.de === b.de && chaveDoDia(Date.parse(a.criadoEm)) === chaveDoDia(Date.parse(b.criadoEm))
        && Math.abs(Date.parse(b.criadoEm) - Date.parse(a.criadoEm)) <= BLOCO_MS
    itens.push({
      tipo: 'msg', chave: m.id, m,
      inicioBloco: !junto(ant, m),
      fimBloco: !prox || !junto(m, prox),
    })
  }
  return itens
}

/** Junta mensagens novas nas que ja temos: sem repetir (pelo id) e na ordem do servidor (seq). */
export function mesclar(atuais: Mensagem[], novas: Mensagem[]): Mensagem[] {
  if (!novas.length) return atuais
  const porId = new Map<string, Mensagem>()
  for (const m of atuais) porId.set(m.id, m)
  // a versao do servidor vence (ela traz a seq e o "lida")
  for (const m of novas) porId.set(m.id, m)
  return [...porId.values()].sort((a, b) => a.seq - b.seq)
}

export const ultimaSeq = (mensagens: Mensagem[]) =>
  mensagens.reduce((mx, m) => Math.max(mx, m.seq), 0)

/* ------------------------------------------------------------------ */
/* FRASES                                                              */
/* ------------------------------------------------------------------ */

const ehRefReacao = (r: Mensagem['ref']): r is RefReacao => !!r && 'dia' in r && !('series' in r)

/** O que uma reacao diz, na voz de quem le: "Você reagiu 💪 ao treino Pernas" / "Leo reagiu 🔥 ao seu treino". */
export function frasePorEvento(m: Mensagem, meuId: string, nomeDoOutro: string): string {
  const meu = m.de === meuId
  const outro = primeiroNome(nomeDoOutro)
  if (m.tipo === 'cutucar') return meu ? `Você chamou ${outro} pra treinar` : `${outro} te chamou pra treinar`
  if (m.tipo === 'reacao') {
    const ref = ehRefReacao(m.ref) ? m.ref : null
    const ao = ref?.aoVivo ? (meu ? 'ao treino de agora' : 'ao seu treino de agora')
      : ref?.nome ? (meu ? `ao treino ${ref.nome}` : `ao seu treino ${ref.nome}`)
      : (meu ? 'ao treino' : 'ao seu treino')
    return `${meu ? 'Você' : outro} reagiu ${m.texto} ${ao}`
  }
  return m.texto
}

/** A linha de baixo de cada conversa na lista. */
export function previaDaConversa(m: Mensagem, meuId: string, nomeDoOutro: string): string {
  const meu = m.de === meuId
  if (m.tipo === 'texto') {
    const t = m.texto.replace(/\s+/g, ' ').trim()
    return meu ? `Você: ${t}` : t
  }
  if (m.tipo === 'treino') {
    const nome = (m.ref as RefTreino | null)?.nome ?? 'treino'
    return meu ? `Você compartilhou o treino ${nome}` : `Compartilhou o treino ${nome}`
  }
  return frasePorEvento(m, meuId, nomeDoOutro)
}

/* ------------------------------------------------------------------ */
/* CONTADORES                                                          */
/* ------------------------------------------------------------------ */

/** Quem passou a ter mais mensagens nao lidas do que antes (pro aviso "Ana: bora treinar?"). */
export function quemMandouAgora(antes: Record<string, number>, depois: Record<string, number>): string[] {
  return Object.keys(depois).filter(id => (depois[id] ?? 0) > (antes[id] ?? 0))
}

/** O que identifica uma reacao a um treino, pra acender o botao que ja foi apertado. */
export const chaveDeReacao = (com: string, emoji: string, ref: { dia: string | null; nome: string }) =>
  `${com}|${emoji}|${ref.dia ?? ''}|${ref.nome}`
