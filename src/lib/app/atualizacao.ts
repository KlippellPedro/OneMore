import { useUI } from '../../state/ui'
import { decidir, type Situacao } from './atualizacaoRegra'

/**
 * Atualizacao automatica do PWA: a pessoa abre o app e ve a versao nova, sem
 * Ctrl+F5 nem fechar e abrir de novo. A regra de QUANDO recarregar sozinho esta
 * em `atualizacaoRegra.ts`; aqui moram so os ouvintes do navegador.
 *
 * Como o navegador atualiza: ao abrir, o service worker entrega a versao que ja
 * tem guardada (por isso o app abre na hora, ate offline) e, em paralelo, baixa
 * a nova. O `sw.js` gerado usa skipWaiting + clientsClaim, entao a versao nova
 * assume sozinha assim que termina de baixar e o navegador avisa a pagina com
 * `controllerchange`. Sem ninguem ouvindo isso, a pagina continuava velha ate a
 * abertura seguinte. O `servidor.js` ja serve o sw.js sem cache.
 */

const CHAVE_RECARGA = 'onemore:recarga-auto'
const ENTRE_CHECAGENS_MS = 30_000
const CHECAGEM_PERIODICA_MS = 30 * 60_000
/** Tipos de <input> em que nao se digita texto: foco neles nao segura a recarga. */
const SEM_TEXTO = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'image', 'color'])

/** Quando a pessoa entrou no app: abriu, ou voltou pra ele depois de te-lo escondido. */
let entrouEm = Date.now()
let ultimaChecagem = 0
/** Ha versao nova no ar esperando a pagina recarregar. */
let pendente = false
let avisou = false

function ultimaRecarga(): number {
  try { return Number(sessionStorage.getItem(CHAVE_RECARGA)) || 0 } catch { return 0 }
}

function recarregar() {
  // a marca sobrevive a recarga (sessionStorage): e ela que impede o loop
  try { sessionStorage.setItem(CHAVE_RECARGA, String(Date.now())) } catch { /* sem sessionStorage */ }
  location.reload()
}

function situacao(): Situacao {
  const a = document.activeElement
  const digitando = a instanceof HTMLTextAreaElement
    || a instanceof HTMLSelectElement
    || (a instanceof HTMLInputElement && !SEM_TEXTO.has(a.type))
    || (a instanceof HTMLElement && a.isContentEditable)
  return {
    idadeMs: Date.now() - entrouEm,
    hash: location.hash,
    dialogoAberto: !!document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]'),
    digitando,
    oculto: document.visibilityState === 'hidden',
    desdeUltimaRecargaMs: ultimaRecarga() ? Date.now() - ultimaRecarga() : Infinity,
  }
}

/** Ha versao nova pronta: recarrega se for seguro, senao avisa (uma vez) e espera o app sair de cena. */
function aplicarSeSeguro() {
  if (!pendente) return
  if (decidir(situacao()) === 'recarregar') { recarregar(); return }
  if (avisou) return
  avisou = true
  useUI.getState().toast('Nova versão pronta', 'info', 'Toque pra atualizar agora', { rotulo: 'Atualizar', fazer: recarregar })
}

function procurarVersaoNova() {
  const agora = Date.now()
  if (agora - ultimaChecagem < ENTRE_CHECAGENS_MS) return
  ultimaChecagem = agora
  // sem rede o update() falha: normal, tenta de novo na proxima vez
  navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {})
}

export function iniciarAtualizacao() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return

  // Primeira visita: ainda nao ha service worker controlando, e o `controllerchange`
  // que vem quando o primeiro assume nao e atualizacao nenhuma.
  const jaTinhaControle = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!jaTinhaControle) return
    pendente = true
    aplicarSeSeguro()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      // voltar pro app conta como entrar de novo: e o melhor momento pra atualizar
      entrouEm = Date.now()
      procurarVersaoNova()
    } else {
      aplicarSeSeguro()
    }
  })
  window.addEventListener('online', procurarVersaoNova)
  setInterval(() => { if (document.visibilityState === 'visible') procurarVersaoNova() }, CHECAGEM_PERIODICA_MS)

  // Um pedaco do app que o servidor nao tem mais (a versao desta aba ficou pra
  // tras): so recarregar resolve. O Vite dispara este evento no import() que falhou.
  window.addEventListener('vite:preloadError', e => {
    if (Date.now() - ultimaRecarga() < 20_000) return
    e.preventDefault()
    recarregar()
  })

  procurarVersaoNova()
}
