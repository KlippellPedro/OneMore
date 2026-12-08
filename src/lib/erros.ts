/**
 * Relato de erro de producao. Antes, um erro de tela (LimiteDeErro) ou uma
 * promessa rejeitada sem tratamento so aparecia no console do aparelho de quem
 * tomou - ou seja, so essa pessoa sabia, e quem mantem o app nunca. Aqui o erro
 * vai pro servidor (POST /api/erro), que o transforma numa linha `[erro-app]`
 * no log (ver servidor/erros.js). Sem servico de terceiros, sem conta.
 *
 * O que sai do aparelho: mensagem, pilha (arquivos do build, nao dados de
 * quem usa), a tela (so o caminho, sem query nem ids), a versao do app e de
 * onde veio. Nada de treino, dieta, nome, e-mail ou IP guardado aqui. Cada erro
 * repetido vale uma vez so por abertura do app, e ha um teto de relatos por
 * abertura: um erro em laco nao vira enchente.
 *
 * Este arquivo e puro de proposito (nada de window no topo): `criarRelator`
 * recebe tudo de fora, entao os testes rodam no node. `instalarRelatorDeErros`
 * e quem liga isto ao navegador de verdade.
 */

export type OrigemErro = 'janela' | 'promessa' | 'tela'

export interface Relato {
  mensagem: string
  pilha: string
  origem: OrigemErro
  rota: string
  versao: string
}

/** Quantos relatos uma abertura do app manda, no maximo. O resto e o mesmo problema de novo. */
export const MAX_RELATOS_POR_ABERTURA = 5

/**
 * O que NAO e bug do app, e sim barulho: rede caindo (o app trata e mostra
 * "sem conexao"), versao velha pedindo pedaco que nao existe mais (o
 * LimiteDeErro ja manda recarregar), o aviso inofensivo do navegador de que
 * o layout mudou no meio de um quadro, e o service worker que o navegador nao
 * deixa registrar (aba privada, webview, politica da empresa): o registro e
 * automatico, sem tratamento de falha, e o app funciona igual sem ele.
 */
const RUIDO = [
  /ServiceWorker/,
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /Failed to fetch|Load failed|NetworkError|Network request failed|AbortError|The user aborted|signal timed out/i,
  /Sem conexão com o servidor/i,
  /dynamically imported module|Importing a module script failed|Loading chunk/i,
]

/** Erro que nasceu em extensao do navegador, nao no nosso codigo. */
const DE_EXTENSAO = /(?:chrome|moz|safari-web)-extension:\/\//i

export function ehRuido(mensagem: string, pilha: string): boolean {
  return RUIDO.some(r => r.test(mensagem)) || DE_EXTENSAO.test(pilha)
}

/** Mensagem e pilha de qualquer coisa que tenha sido lancada - nem tudo que se da `throw` e um Error. */
export function descrever(valor: unknown): { mensagem: string; pilha: string } {
  if (valor instanceof Error) return { mensagem: valor.message || valor.name, pilha: valor.stack ?? '' }
  if (typeof valor === 'string') return { mensagem: valor, pilha: '' }
  // objeto solto (ou nada): descrever o conteudo poderia levar dado de quem usa pro log
  return { mensagem: `Rejeição sem Error (${valor === null ? 'null' : typeof valor})`, pilha: '' }
}

/**
 * A tela onde estava, sem query e sem o que parece id: `#/equipe/aluno/3f2a…`
 * vira `#/equipe/aluno/:id`. So o formato da rota interessa pra achar o bug.
 */
export function rotaSegura(hash: string): string {
  const caminho = (hash || '#/').split('?')[0]
  return caminho
    .split('/')
    .map(parte => (/^[0-9a-f-]{8,}$/i.test(parte) || /^\d+$/.test(parte) ? ':id' : parte))
    .join('/')
}

/** Identifica "o mesmo erro": mensagem mais a primeira linha da pilha que aponta pra um arquivo. */
export function impressao(mensagem: string, pilha: string): string {
  const linha = pilha.split('\n').find(l => /\bat\b|@/.test(l) && /:\d+:\d+/.test(l)) ?? ''
  return `${mensagem}|${linha.trim()}`
}

interface Dependencias {
  enviar: (relato: Relato) => void
  /** A tela de agora (location.hash). Funcao, nao valor: muda a cada navegacao. */
  rota: () => string
  versao: string
  limite?: number
}

/** Devolve `relatar(origem, valor)`: true se mandou, false se descartou (ruido, repetido ou teto). */
export function criarRelator(dep: Dependencias) {
  const limite = dep.limite ?? MAX_RELATOS_POR_ABERTURA
  const vistos = new Set<string>()
  let enviados = 0

  return function relatar(origem: OrigemErro, valor: unknown): boolean {
    if (enviados >= limite) return false
    const { mensagem, pilha } = descrever(valor)
    if (!mensagem.trim() || ehRuido(mensagem, pilha)) return false
    const chave = impressao(mensagem, pilha)
    if (vistos.has(chave)) return false
    vistos.add(chave)
    enviados++
    try {
      dep.enviar({
        mensagem: mensagem.slice(0, 300),
        pilha: pilha.slice(0, 1500),
        origem,
        rota: rotaSegura(dep.rota()),
        versao: dep.versao,
      })
    } catch {
      // reportar o erro nunca pode causar outro erro
    }
    return true
  }
}

/* ------------------------------------------------------------------ */
/* Ligacao com o navegador                                             */
/* ------------------------------------------------------------------ */

let relator: ReturnType<typeof criarRelator> | null = null

/** Manda o relato sem esperar resposta e sem nunca falhar: erro ao relatar erro some em silencio. */
function enviarAoServidor(relato: Relato) {
  fetch('/api/erro', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(relato),
    // a aba pode estar fechando justamente por causa do erro
    keepalive: true,
  }).catch(() => {})
}

/**
 * Liga os dois alarmes globais do navegador. Em desenvolvimento nao liga:
 * la o erro ja esta na sua frente, e relatar seria mandar lixo do `npm run dev`
 * pro log de producao.
 */
export function instalarRelatorDeErros() {
  if (relator || import.meta.env.DEV) return
  relator = criarRelator({
    enviar: enviarAoServidor,
    rota: () => location.hash,
    versao: typeof __COMPILADO_EM__ === 'string' ? __COMPILADO_EM__ : '',
  })
  window.addEventListener('error', e => relator?.('janela', e.error ?? e.message))
  window.addEventListener('unhandledrejection', e => relator?.('promessa', e.reason))
}

/** Pro LimiteDeErro: o erro de renderizacao ja foi pego por ele, so falta avisar. */
export function relatarErroDeTela(erro: unknown) {
  if (import.meta.env.DEV) return
  relator?.('tela', erro)
}
