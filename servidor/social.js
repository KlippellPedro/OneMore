/**
 * Presenca e treino ao vivo. Quem esta online e quem esta treinando, e a "foto
 * do momento" do treino em andamento, que so os AMIGOS conseguem ler.
 *
 * O estado ao vivo mora na MEMORIA do processo (um Map): o app roda num
 * processo so na Discloud, e presenca que some quando o servidor reinicia e
 * aceitavel - em um minuto os aparelhos mandam o sinal de novo. So o "visto por
 * ultimo" vai pro banco (tabela `presenca`), e no maximo uma vez a cada 5
 * minutos por conta, pra nao pesar.
 *
 * Privacidade: o que sai daqui e nome da rotina, nomes de exercicio, cargas e
 * repeticoes. Nada de dieta, peso, medidas, glicemia, saude ou e-mail - e o
 * que nao esta na lista de campos validados abaixo e descartado.
 *
 * As partes puras (validarPulso, validarTreinoAoVivo e a classe Presenca, com
 * o relogio injetavel) sao testadas em social.test.mjs, sem banco.
 */
import { consultar } from './banco.js'
import { uuidValido } from './amigos.js'

/* ------------------------------------------------------------------ */
/* PRAZOS                                                              */
/* ------------------------------------------------------------------ */

/** Online vale 75 s depois do ultimo sinal (o aparelho manda um a cada 20 s). */
export const ONLINE_MS = 75_000
/**
 * Treinando vale 20 min depois do ultimo sinal: o celular trava a tela no
 * descanso e o JavaScript do app para, entao o sinal some mesmo com a pessoa
 * no meio do treino.
 */
export const TREINANDO_MS = 20 * 60_000
/** O "visto por ultimo" vai pro banco no maximo a cada 5 min por conta. */
export const VISTO_GRAVA_MS = 5 * 60_000
/** Quem nao da sinal ha mais que isto sai da memoria (o banco guarda o visto). */
const ESQUECER_MS = 60 * 60_000

/* ------------------------------------------------------------------ */
/* VALIDACAO (pura)                                                    */
/* ------------------------------------------------------------------ */

export const ESTADOS = ['online', 'treinando', 'ausente', 'oculto']
export const MAX_EXERCICIOS = 25
export const MAX_SERIES = 15

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const inteiro = (v, max) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0
}
const decimal = (v, max) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n * 10) / 10, 0), max) : 0
}
/** Ano 2100: nenhum treino de verdade comeca depois disso. */
const MAX_MS = 4_102_444_800_000

/**
 * A foto do momento do treino, limpa. Campo estranho some, numero fora da faixa
 * e cortado, lista comprida e aparada. null = nem objeto era.
 */
export function validarTreinoAoVivo(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) return null
  const exercicios = (Array.isArray(t.exercicios) ? t.exercicios : [])
    .filter(e => e && typeof e === 'object')
    .slice(0, MAX_EXERCICIOS)
    .map(e => ({
      nome: texto(e.nome, 60) || 'Exercicio',
      series: (Array.isArray(e.series) ? e.series : [])
        .filter(s => s && typeof s === 'object')
        .slice(0, MAX_SERIES)
        .map(s => ({ carga: decimal(s.carga, 2000), reps: inteiro(s.reps, 1000), feita: s.feita === true })),
    }))
  const total = Math.max(inteiro(t.total, 1000), 0)
  const feitas = Math.min(inteiro(t.feitas, 1000), total || 1000)
  const atual = t.atual == null ? null : inteiro(t.atual, MAX_EXERCICIOS - 1)
  return {
    v: 1,
    nome: texto(t.nome, 60) || 'Treino',
    inicio: inteiro(t.inicio, MAX_MS),
    feitas,
    total,
    atual: atual != null && atual < exercicios.length ? atual : null,
    exercicios,
  }
}

/**
 * O sinal do aparelho, limpo: `{ estado, treino, aoVivo, conversa }` ou null se
 * o estado nao e um dos quatro. `treino` so existe com estado `treinando` e com
 * `aoVivo` ligado; `conversa` e a conversa que esta aberta na tela (ver
 * mensagens.js), pra nao mandar push de quem ja esta lendo.
 */
export function validarPulso(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null
  if (!ESTADOS.includes(c.estado)) return null
  const aoVivo = c.aoVivo !== false
  return {
    estado: c.estado,
    aoVivo,
    treino: c.estado === 'treinando' && aoVivo ? validarTreinoAoVivo(c.treino) : null,
    conversa: uuidValido(c.conversa) ? c.conversa : null,
  }
}

/** O resumo que vai na lista de amigos: sem os exercicios (esses so no ao-vivo). */
export const resumoDoTreino = t => (t ? { nome: t.nome, inicio: t.inicio, feitas: t.feitas, total: t.total } : null)

/* ------------------------------------------------------------------ */
/* PRESENCA EM MEMORIA (pura, com relogio injetavel)                   */
/* ------------------------------------------------------------------ */

export class Presenca {
  constructor() {
    /** id da conta -> { estado, sinal, aoVivo, treino, treinoEm, gravouEm, conversa } */
    this.mapa = new Map()
  }

  /**
   * Anota o sinal de uma conta. Devolve o que fazer no banco:
   * `gravarVisto` (passou da hora de gravar) ou `apagarVisto` (a pessoa
   * escondeu a presenca: o que tinha de "visto por ultimo" some).
   */
  registrar(id, pulso, agora = Date.now()) {
    const ant = this.mapa.get(id)
    const e = {
      estado: pulso.estado,
      sinal: agora,
      aoVivo: pulso.aoVivo !== false,
      treino: null,
      treinoEm: ant?.treinoEm ?? 0,
      gravouEm: ant?.gravouEm ?? 0,
      conversa: pulso.conversa ?? null,
    }
    // escondido manda sobre tudo: nem o treino aparece
    if (pulso.estado === 'treinando' && e.aoVivo && pulso.treino) {
      e.treino = pulso.treino
      e.treinoEm = agora
    }
    const acao = { gravarVisto: false, apagarVisto: false }
    if (pulso.estado === 'oculto') {
      acao.apagarVisto = !ant || ant.estado !== 'oculto'
    } else if (pulso.estado === 'ausente' || agora - e.gravouEm >= VISTO_GRAVA_MS) {
      acao.gravarVisto = true
      e.gravouEm = agora
    }
    this.mapa.set(id, e)
    return acao
  }

  /**
   * Como a conta aparece pros amigos agora: `{ estado, visto, treino }`.
   * `estado` e online | treinando | offline; `visto` em ms (ou null se a pessoa
   * escondeu, ou se a memoria nao a conhece - ai vale o do banco); `treino` e
   * a foto do momento, so se ela deixou os amigos acompanharem.
   */
  situacao(id, agora = Date.now()) {
    const e = this.mapa.get(id)
    if (!e) return { estado: 'offline', visto: null, treino: null, conhecida: false }
    // escondido e indistinguivel de "nunca abriu o app"
    if (e.estado === 'oculto') return { estado: 'offline', visto: null, treino: null, conhecida: true }
    const idade = agora - e.sinal
    if (e.estado === 'treinando' && idade <= TREINANDO_MS) {
      return { estado: 'treinando', visto: e.sinal, treino: e.aoVivo ? e.treino : null, conhecida: true }
    }
    if (e.estado === 'online' && idade <= ONLINE_MS) {
      return { estado: 'online', visto: e.sinal, treino: null, conhecida: true }
    }
    return { estado: 'offline', visto: e.sinal, treino: null, conhecida: true }
  }

  /** Esta conta deixou os amigos acompanharem o treino? (so vale enquanto ela esta na memoria) */
  aoVivoLigado(id) {
    const e = this.mapa.get(id)
    return e ? e.aoVivo : true
  }

  /** Quando a foto do momento foi atualizada, em ms (0 = nunca). */
  treinoEm(id) {
    return this.mapa.get(id)?.treinoEm ?? 0
  }

  /** A conversa aberta na tela dessa conta, se o sinal e recente (ver mensagens.js). */
  conversaAberta(id, agora = Date.now()) {
    const e = this.mapa.get(id)
    return e && agora - e.sinal <= ONLINE_MS ? e.conversa : null
  }

  esquecer(id) { this.mapa.delete(id) }

  /** Joga fora quem sumiu ha mais de uma hora, pro Map nao crescer pra sempre. */
  podar(agora = Date.now()) {
    for (const [id, e] of this.mapa) if (agora - e.sinal > ESQUECER_MS) this.mapa.delete(id)
  }
}

/** A presenca deste processo. */
export const presenca = new Presenca()
setInterval(() => presenca.podar(), 10 * 60_000).unref()

/* ------------------------------------------------------------------ */
/* BANCO                                                               */
/* ------------------------------------------------------------------ */

export async function gravarVisto(usuarioId) {
  await consultar(
    `insert into presenca (usuario_id, visto_em) values ($1, now())
     on conflict (usuario_id) do update set visto_em = now()`,
    [usuarioId],
  )
}

export async function apagarVisto(usuarioId) {
  await consultar('delete from presenca where usuario_id = $1', [usuarioId])
}

/** Conta que usa amigos, codigo ou equipe: so ai o sinal tem pra quem aparecer. */
export async function usaSocial(usuarioId) {
  const { rows } = await consultar(
    `select exists (select 1 from convites where usuario_id = $1)
         or exists (select 1 from amizades where a = $1 or b = $1)
         or exists (select 1 from equipe_membros where usuario_id = $1)
         or exists (select 1 from equipes where dono = $1) as usa`,
    [usuarioId],
  )
  return rows[0].usa
}

/** Os amigos com o "visto por ultimo" do banco e a versao do cartao de cada um. */
export async function amigosComVisto(usuarioId) {
  const { rows } = await consultar(
    `select z.amigo as id, p.visto_em, c.atualizado_em
       from (
         select b as amigo from amizades where a = $1
         union all
         select a as amigo from amizades where b = $1
       ) z
       left join presenca p on p.usuario_id = z.amigo
       left join cartoes c on c.usuario_id = z.amigo`,
    [usuarioId],
  )
  return rows
}

export async function contarEnvios(usuarioId) {
  const { rows } = await consultar('select count(*)::int as n from envios where para = $1', [usuarioId])
  return rows[0].n
}

export async function saoAmigos(a, b) {
  const { rowCount } = await consultar(
    'select 1 from amizades where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid)',
    [a, b],
  )
  return rowCount > 0
}

const iso = ms => (ms ? new Date(ms).toISOString() : null)

/**
 * Como cada amigo aparece agora, junta memoria e banco. `visto` so vem pra quem
 * esta offline; quem escondeu a presenca vem como offline sem visto.
 */
export function montarAmigos(linhas, agora = Date.now(), reg = presenca) {
  return linhas.map(l => {
    const s = reg.situacao(l.id, agora)
    if (s.estado === 'offline') {
      const visto = s.conhecida ? s.visto : (l.visto_em ? new Date(l.visto_em).getTime() : null)
      return { id: l.id, estado: 'offline', visto: iso(visto) }
    }
    const resumo = resumoDoTreino(s.treino)
    return { id: l.id, estado: s.estado, visto: iso(s.visto), ...(resumo ? { treino: resumo } : {}) }
  })
}

/** As versoes dos cartoes: o aparelho so rebaixa o cartao de quem mudou. */
export const versoesDosCartoes = linhas => {
  const v = {}
  for (const l of linhas) if (l.atualizado_em) v[l.id] = new Date(l.atualizado_em).toISOString()
  return v
}

/**
 * A foto do momento do treino de um amigo. `negado` quando nao e amigo (nem
 * da pra saber se a conta existe) ou quando a pessoa desligou o ao-vivo.
 */
export async function aoVivoDe(usuarioId, amigoId, agora = Date.now(), reg = presenca, saoAmigosFn = saoAmigos) {
  if (!uuidValido(amigoId) || !(await saoAmigosFn(usuarioId, amigoId))) return { negado: 'amigo' }
  const s = reg.situacao(amigoId, agora)
  if (s.estado === 'offline') return { estado: 'offline', treino: null, atualizadoEm: null }
  if (!reg.aoVivoLigado(amigoId)) return { negado: 'privado' }
  return {
    estado: s.estado,
    treino: s.estado === 'treinando' ? s.treino : null,
    atualizadoEm: iso(reg.treinoEm(amigoId)),
  }
}
