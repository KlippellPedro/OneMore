/* eslint-disable no-undef */
/**
 * Parte do service worker que cuida dos lembretes.
 *
 * Entra no sw.js gerado pelo Workbox via `workbox.importScripts` (vite.config).
 * Roda quando o Android acorda o app pelo Periodic Background Sync - ou seja,
 * com o app fechado. Nao tem React, nao tem Dexie: le o IndexedDB na unha.
 *
 * A agenda (`lembretes`) ja vem com titulo e corpo prontos do app. Aqui so
 * confere se o aviso ainda faz sentido (ja bebeu? ja comeu? ja treinou?) e
 * mostra.
 */

const BANCO = 'onemore'
const MIN = 60000
const JANELA = 90 * MIN

async function abrirBanco() {
  // abrir um banco que nao existe CRIA um vazio, e ai o app tropeca na migracao
  if (indexedDB.databases) {
    const lista = await indexedDB.databases()
    if (!lista.some(b => b.name === BANCO)) throw new Error('banco ainda nao existe')
  }
  return new Promise((ok, erro) => {
    // sem versao: abre o que existir e nunca dispara upgrade (quem migra e o app)
    const req = indexedDB.open(BANCO)
    req.onsuccess = () => ok(req.result)
    req.onerror = () => erro(req.error)
    req.onblocked = () => erro(new Error('banco bloqueado'))
  })
}

function pedir(req) {
  return new Promise((ok, erro) => {
    req.onsuccess = () => ok(req.result)
    req.onerror = () => erro(req.error)
  })
}

function temLoja(bd, nome) {
  return Array.from(bd.objectStoreNames).includes(nome)
}

function ler(bd, loja) {
  if (!temLoja(bd, loja)) return Promise.resolve([])
  return pedir(bd.transaction(loja, 'readonly').objectStore(loja).getAll())
}

function lerUm(bd, loja, chave) {
  if (!temLoja(bd, loja)) return Promise.resolve(undefined)
  return pedir(bd.transaction(loja, 'readonly').objectStore(loja).get(chave))
}

function marcarDisparado(bd, lembrete) {
  return new Promise(ok => {
    const tx = bd.transaction('lembretes', 'readwrite')
    tx.objectStore('lembretes').put({ ...lembrete, disparadoEm: Date.now() })
    tx.oncomplete = ok
    tx.onerror = ok
    tx.onabort = ok
  })
}

function diaDe(ts) {
  const d = new Date(ts)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const umDecimal = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** "Almoço" e "Almoco" sao a mesma refeicao - mesma regra do mesmoTexto do app. */
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Como o aviso aparece. TEM que bater com opcoesNotificacao em lib/lembretes/lembretes.ts:
 * o mesmo aviso sai daqui (app fechado) ou de la (app aberto).
 */
function opcoes(tipo, corpo, rota, ts, tag, ref) {
  return {
    body: corpo,
    icon: 'icon-192.png',
    // silhueta branca: o Android pinta o selo da barra de status inteiro de branco
    badge: 'badge-96.png',
    // lembrete: um aviso por tipo; mensagem: um por conversa (a tag vem do servidor)
    tag: tag || tipo,
    // sem renotify, o aviso que substitui outro do mesmo tipo chega mudo
    renotify: true,
    timestamp: ts,
    lang: 'pt-BR',
    // `ref` e a refeicao: os botoes "Comi" e "Outra coisa" abrem a Dieta com ela (ver Dieta.tsx)
    data: ref ? { rota, ref } : { rota },
    actions: tipo === 'agua'
      ? [{ action: 'beber', title: '+250 ml' }]
      : tipo === 'refeicao' && ref
        ? [{ action: 'comi', title: 'Comi' }, { action: 'outra', title: 'Outra coisa' }]
        : [],
  }
}

/** Mesma regra do app (lib/lembretes/lembretes.ts): nao cobra o que ja foi feito. */
async function avaliar(bd, l) {
  if (l.tipo === 'agua') {
    const a = await lerUm(bd, 'agua', l.data)
    const ml = (a && a.ml) || 0
    const meta = l.metaMl || 0
    if (meta > 0 && ml >= meta) return null
    if (ml > 0) {
      const falta = meta - ml
      const quanto = falta >= 1000 ? `${umDecimal(falta / 1000)} L` : `${Math.round(falta)} ml`
      return `Você bebeu ${umDecimal(ml / 1000)} L - faltam ${quanto}`
    }
    return l.corpo
  }

  if (l.tipo === 'refeicao') {
    const doDia = (await ler(bd, 'dieta')).filter(r => r.data === l.data)
    if (doDia.some(r => semAcento(r.refeicao) === semAcento(l.ref))) return null
    // "pulei" e "comi outra coisa no lugar" resolvem a refeicao como comer (lib/dieta/opcoes.ts).
    // `ler` devolve [] se o banco ainda e de uma versao sem a tabela
    const chave = semAcento(l.ref)
    const marcada = (await ler(bd, 'marcasDieta')).some(m =>
      m.data === l.data && m.alvo !== '_dia' && m.estado !== 'fechado' && semAcento(m.alvo) === chave)
    return marcada ? null : l.corpo
  }

  if (l.tipo === 'treino') {
    const sessoes = await ler(bd, 'sessoes')
    const treinou = sessoes.some(s => s.concluida && diaDe(s.inicio) === l.data)
    return treinou ? null : l.corpo
  }

  if (l.tipo === 'fechar') {
    // dia ja fechado: nao cobra (`ler` devolve [] se o banco ainda nao tem a tabela)
    const fechado = (await ler(bd, 'marcasDieta')).some(m => m.data === l.data && m.alvo === '_dia' && m.estado === 'fechado')
    return fechado ? null : l.corpo
  }

  if (l.tipo === 'glicemia') {
    const doDia = (await ler(bd, 'glicemia')).filter(g => g.data === l.data)
    return doDia.some(g => Math.abs(g.ts - l.ts) <= 60 * MIN) ? null : l.corpo
  }

  return l.corpo
}

async function checarLembretes() {
  let bd
  try {
    bd = await abrirBanco()
  } catch {
    return
  }
  if (!temLoja(bd, 'lembretes')) return

  const agora = Date.now()
  const vencidos = (await ler(bd, 'lembretes'))
    .filter(l => !l.disparadoEm && l.ts <= agora && l.ts > agora - JANELA)
    .sort((a, b) => a.ts - b.ts)

  for (const l of vencidos) {
    let corpo = null
    try {
      corpo = await avaliar(bd, l)
    } catch {
      corpo = l.corpo
    }
    if (corpo) {
      try {
        await self.registration.showNotification(l.titulo, opcoes(l.tipo, corpo, l.rota, l.ts, undefined, l.ref))
      } catch {
        // permissao revogada no meio do caminho: para por aqui e deixa os
        // proximos pendentes, em vez de marcar como avisado sem ter avisado
        return
      }
    }
    await marcarDisparado(bd, l)
  }
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'lembretes') event.waitUntil(checarLembretes())
})

// tambem serve pra um empurrao manual vindo do app
self.addEventListener('message', event => {
  if (event.data && event.data.tipo === 'checar-lembretes') {
    event.waitUntil(checarLembretes())
  }
})

/* ------------------------------------------------------------------ */
/* PUSH DO SERVIDOR                                                    */
/* ------------------------------------------------------------------ */

/**
 * O navegador exige que todo push mostre uma notificacao (o iPhone chega a
 * cancelar a inscricao de quem nao mostra). Quando o aviso nao vale mais, isto
 * cumpre a regra sem incomodar: mostra mudo e fecha na mesma hora.
 */
async function cumprirSemMostrar() {
  await self.registration.showNotification('OneMore', { tag: 'onemore-silencioso', silent: true })
  const abertas = await self.registration.getNotifications({ tag: 'onemore-silencioso' })
  for (const n of abertas) n.close()
}

/**
 * Chegou um aviso do servidor (servidor/push.js), na hora em que ele vence.
 * A agenda local diz se o app ja avisou e se ainda vale - o servidor so sabe
 * o que o aparelho mandou da ultima vez.
 */
async function entregarPush(aviso) {
  if (aviso.tipo === 'teste') {
    return self.registration.showNotification(aviso.titulo, opcoes('teste', aviso.corpo, aviso.rota, Date.now()))
  }

  // app aberto na tela: o rodizio de la avisa no mesmo minuto - nao duplica
  const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (janelas.some(c => c.visibilityState === 'visible')) return

  // mensagem de amigo: nao e lembrete, nao tem o que "avaliar" - so mostra. O app
  // aberto ja avisou por dentro (balao), por isso a checagem de cima vale aqui tambem
  if (aviso.tipo === 'mensagem') {
    return self.registration.showNotification(aviso.titulo, opcoes('mensagem', aviso.corpo, aviso.rota, Date.now(), aviso.tag))
  }

  let bd = null
  let l = null
  try {
    bd = await abrirBanco()
    if (temLoja(bd, 'lembretes')) l = await lerUm(bd, 'lembretes', aviso.id)
  } catch { /* sem banco: confia no que o servidor mandou */ }

  // o app ja mostrou esse (estava aberto quando venceu)
  if (l && l.disparadoEm) return cumprirSemMostrar()

  let corpo = aviso.corpo
  if (bd && l) {
    try { corpo = await avaliar(bd, l) } catch { corpo = aviso.corpo }
  }
  if (corpo === null) {
    // ja bebeu, ja comeu, ja treinou
    await marcarDisparado(bd, l)
    return cumprirSemMostrar()
  }

  // o aviso do servidor nao leva a refeicao: ela vem da agenda local, quando o app a guardou
  await self.registration.showNotification(aviso.titulo, opcoes(aviso.tipo, corpo, aviso.rota, aviso.ts, undefined, l && l.ref))
  if (bd && l) await marcarDisparado(bd, l)
}

self.addEventListener('push', event => {
  let aviso = null
  try { aviso = event.data ? event.data.json() : null } catch { aviso = null }
  if (!aviso || !aviso.titulo) return
  event.waitUntil(entregarPush(aviso))
})

/* ------------------------------------------------------------------ */
/* TOQUE NA NOTIFICACAO                                                */
/* ------------------------------------------------------------------ */

self.addEventListener('notificationclick', event => {
  event.notification.close()
  // o botao "+250 ml" abre o app ja registrando a agua (ver Home.tsx) - a conta
  // do XP e da meta mora no app, nao aqui
  // "Comi" e "Outra coisa" da refeicao abrem a Dieta com o pedido - quem lanca e o app
  const dados = event.notification.data || {}
  let rota = dados.rota || '#/'
  if (event.action === 'beber') rota = '#/?beber=250'
  else if (event.action === 'comi' && dados.ref) rota = '#/dieta?comer=' + encodeURIComponent(dados.ref)
  else if (event.action === 'outra' && dados.ref) rota = '#/dieta?outra=' + encodeURIComponent(dados.ref)
  const url = new URL(rota, self.registration.scope).href
  event.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const c of abertas) {
      if (!('focus' in c)) continue
      await c.focus()
      try {
        if ('navigate' in c) { await c.navigate(url); return }
      } catch { /* aba que o service worker nao controla: abre outra */ }
      break
    }
    await self.clients.openWindow(url)
  })())
})
