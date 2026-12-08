/**
 * Conversa 1 pra 1. So conversa quem e AMIGO (tabela amizades) ou tem VINCULO DE
 * EQUIPE (treinador e aluno); qualquer outra pessoa recebe 403 - a conta nem
 * fica sabendo se o outro existe.
 *
 * Tipos de mensagem (lista fechada):
 *   texto    ate 1000 caracteres, limpos aqui
 *   reacao   um emoji da lista, com a referencia do treino ({ dia, nome })
 *   cutucar  "Bora treinar?" - no maximo uma por amigo por hora
 *   treino   um resumo de treino compartilhado (os mesmos campos do cartao)
 *
 * As mensagens NAO tem criptografia de ponta a ponta: ficam no banco, em texto,
 * ate 180 dias (ou ate desfazer a amizade / excluir a conta). A politica de
 * privacidade diz isso com todas as letras.
 *
 * As partes puras (validarMensagem, limparTexto, o freio) sao testadas em
 * mensagens.test.mjs, sem banco.
 */
import { randomUUID } from 'node:crypto'
import { consultar } from './banco.js'
import { uuidValido } from './amigos.js'

/* ------------------------------------------------------------------ */
/* VALIDACAO (pura)                                                    */
/* ------------------------------------------------------------------ */

export const EMOJIS = ['💪', '🔥', '👏', '❤️', '😮']
export const TIPOS = ['texto', 'reacao', 'cutucar', 'treino']
export const MAX_TEXTO = 1000
export const POR_PAGINA = 50
/** Mensagens com mais que isto saem do banco (giro de hora em hora). */
export const DIAS_GUARDA = 180

const DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const inteiro = (v, max) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0
}
const decimal = (v, max) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n * 10) / 10, 0), max) : 0
}
const nomeCurto = v => (typeof v === 'string' ? Array.from(v.trim()).slice(0, 60).join('') : '')

/**
 * Texto de mensagem limpo: quebra de linha unificada, sem caractere de controle
 * (fora o \n e o tab), sem os que invertem o sentido da leitura (bidi) e sem
 * pilhas de linhas em branco. Corta em MAX caracteres de verdade (por ponto de
 * codigo: nao racha um emoji ao meio).
 */
export function limparTexto(v, max = MAX_TEXTO) {
  if (typeof v !== 'string') return ''
  const s = v
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩﻿]/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
  return Array.from(s).slice(0, max).join('').trim()
}

/** A referencia de uma reacao: o treino a que ela se refere. Tudo opcional, nada alem disto passa. */
function refDaReacao(r) {
  const o = r && typeof r === 'object' && !Array.isArray(r) ? r : {}
  return {
    dia: typeof o.dia === 'string' && DIA.test(o.dia) ? o.dia : null,
    nome: nomeCurto(o.nome),
    ...(o.aoVivo === true ? { aoVivo: true } : {}),
  }
}

/** O treino compartilhado: os campos de TreinoCartao (src/lib/social/cartao.ts), e so eles. */
function refDoTreino(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null
  if (typeof r.dia !== 'string' || !DIA.test(r.dia)) return null
  return {
    nome: nomeCurto(r.nome) || 'Treino',
    dia: r.dia,
    series: inteiro(r.series, 500),
    volume: decimal(r.volume, 10_000_000),
    minutos: inteiro(r.minutos, 1440),
  }
}

/**
 * A mensagem que o aparelho quer mandar, limpa: `{ id?, com, tipo, texto, ref }`
 * ou null se nao presta. `id` (opcional) deixa o aparelho tentar de novo sem
 * duplicar a mensagem se a resposta se perdeu.
 */
export function validarMensagem(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null
  if (!uuidValido(c.com)) return null
  const base = { ...(uuidValido(c.id) ? { id: c.id.toLowerCase() } : {}), com: c.com.toLowerCase() }
  switch (c.tipo) {
    case 'texto': {
      const texto = limparTexto(c.texto)
      return texto ? { ...base, tipo: 'texto', texto, ref: null } : null
    }
    case 'reacao':
      return EMOJIS.includes(c.texto) ? { ...base, tipo: 'reacao', texto: c.texto, ref: refDaReacao(c.ref) } : null
    case 'cutucar':
      return { ...base, tipo: 'cutucar', texto: '', ref: null }
    case 'treino': {
      const ref = refDoTreino(c.ref)
      return ref ? { ...base, tipo: 'treino', texto: '', ref } : null
    }
    default:
      return null
  }
}

/** O que aparece no push e na previa da lista: o texto cortado, ou uma frase por tipo. */
export function resumoDaMensagem(m, max = 120) {
  switch (m.tipo) {
    case 'reacao': return `reagiu ${m.texto}${m.ref?.nome ? ` ao treino ${m.ref.nome}` : ' ao seu treino'}`
    case 'cutucar': return 'te chamou pra treinar 💪'
    case 'treino': return `compartilhou o treino ${m.ref?.nome ?? ''}`.trim()
    default: {
      const t = Array.from(String(m.texto ?? '').replace(/\s+/g, ' ').trim())
      return t.length > max ? `${t.slice(0, max - 1).join('')}…` : t.join('')
    }
  }
}

/* ------------------------------------------------------------------ */
/* FREIO                                                               */
/* ------------------------------------------------------------------ */

/** Mensagens por minuto por conta, alem do freio geral de escritas (api.js). */
export const MAX_MENSAGENS_POR_MINUTO = 30
const janelas = new Map()

/** true = passou do limite. O relogio e injetavel pra testar. */
export function mensagensDemais(usuarioId, agora = Date.now()) {
  const reg = janelas.get(usuarioId)
  if (!reg || agora > reg.ate) {
    janelas.set(usuarioId, { n: 1, ate: agora + 60_000 })
    return false
  }
  reg.n++
  return reg.n > MAX_MENSAGENS_POR_MINUTO
}

setInterval(() => {
  const agora = Date.now()
  for (const [id, reg] of janelas) if (agora > reg.ate) janelas.delete(id)
}, 10 * 60_000).unref()

/* ------------------------------------------------------------------ */
/* QUEM PODE CONVERSAR                                                 */
/* ------------------------------------------------------------------ */

/**
 * Como duas contas se ligam: 'amigos', 'equipe' (treinador e aluno) ou null.
 * Equipe vale mesmo se o aluno desligou as mensagens de amigos: o treinador
 * nao e "amigo", e a conversa faz parte do acompanhamento.
 */
export async function ligacao(a, b) {
  if (!uuidValido(a) || !uuidValido(b) || a === b) return null
  const { rows } = await consultar(
    `select exists (select 1 from amizades where a = least($1::uuid, $2::uuid) and b = greatest($1::uuid, $2::uuid)) as amigos,
            exists (select 1 from equipe_membros m join equipes e on e.id = m.equipe_id
                     where (e.dono = $1 and m.usuario_id = $2) or (e.dono = $2 and m.usuario_id = $1)) as equipe`,
    [a, b],
  )
  if (rows[0].amigos) return 'amigos'
  if (rows[0].equipe) return 'equipe'
  return null
}

/** A pessoa desligou "receber mensagens" (o cartao leva essa chave: semMensagens). */
export async function naoRecebe(usuarioId) {
  const { rows } = await consultar(
    "select (cartao->>'semMensagens') = 'true' as nao from cartoes where usuario_id = $1", [usuarioId],
  )
  return rows[0]?.nao === true
}

/** Nome de quem manda, pra o titulo do push: o do cartao, o da equipe (treinador) ou generico. */
export async function nomeDe(usuarioId) {
  const { rows } = await consultar(
    `select coalesce(
              (select cartao->>'nome' from cartoes where usuario_id = $1),
              (select treinador from equipes where dono = $1),
              'Alguem') as nome`,
    [usuarioId],
  )
  return rows[0].nome
}

/* ------------------------------------------------------------------ */
/* BANCO                                                               */
/* ------------------------------------------------------------------ */

const COLUNAS = 'id, seq, de, para, tipo, texto, ref, criado_em, lida_em'
const formatar = r => ({
  id: r.id, seq: Number(r.seq), de: r.de, para: r.para, tipo: r.tipo, texto: r.texto, ref: r.ref ?? null,
  criadoEm: r.criado_em, lidaEm: r.lida_em ?? null,
})

/** Cutucar e uma por amigo por hora. true = ja cutucou ha menos de uma hora. */
export async function cutucouRecentemente(de, para) {
  const { rowCount } = await consultar(
    `select 1 from mensagens where de = $1 and para = $2 and tipo = 'cutucar'
        and criado_em > now() - interval '1 hour' limit 1`,
    [de, para],
  )
  return rowCount > 0
}

/**
 * A mesma reacao da mesma pessoa ao mesmo treino nao vira duas mensagens:
 * devolve a que ja existe. "Mandar forca" (aoVivo) nao entra: ali repetir vale.
 */
export async function reacaoRepetida(de, m) {
  if (m.tipo !== 'reacao' || m.ref?.aoVivo || !m.ref?.dia) return null
  const { rows } = await consultar(
    `select ${COLUNAS} from mensagens
      where de = $1 and para = $2 and tipo = 'reacao' and texto = $3
        and ref->>'dia' = $4 and coalesce(ref->>'nome', '') = $5 and ref->>'aoVivo' is null
      order by seq desc limit 1`,
    [de, m.com, m.texto, m.ref.dia, m.ref.nome ?? ''],
  )
  return rows[0] ? formatar(rows[0]) : null
}

/**
 * Guarda a mensagem. Com `id` repetido (o aparelho tentando de novo) devolve a
 * que ja existe, sem duplicar - desde que seja a mesma conta quem mandou.
 */
export async function criarMensagem(de, m) {
  const id = m.id ?? randomUUID()
  const { rows } = await consultar(
    `insert into mensagens (id, de, para, tipo, texto, ref)
     values ($1, $2, $3, $4, $5, $6::jsonb)
     on conflict (id) do nothing
     returning ${COLUNAS}`,
    [id, de, m.com, m.tipo, m.texto, m.ref ? JSON.stringify(m.ref) : null],
  )
  if (rows[0]) return { mensagem: formatar(rows[0]), nova: true }
  const { rows: ja } = await consultar(`select ${COLUNAS} from mensagens where id = $1 and de = $2 and para = $3`, [id, de, m.com])
  return ja[0] ? { mensagem: formatar(ja[0]), nova: false } : null
}

/**
 * Uma pagina da conversa, da mais velha pra mais nova. `antes` (seq) pede as
 * mais antigas que essa; `depois` as mais novas. Sem nenhum, as ultimas. `mais`
 * diz se ha mais antigas pra buscar; `lidaAte` e a maior seq das MINHAS
 * mensagens que o outro ja leu (pra marcar o "visto").
 */
export async function lerMensagens(usuarioId, com, { antes, depois } = {}) {
  const par = '((de = $1 and para = $2) or (de = $2 and para = $1))'
  let rows
  if (depois != null) {
    ;({ rows } = await consultar(
      `select ${COLUNAS} from mensagens where ${par} and seq > $3 order by seq asc limit ${POR_PAGINA}`,
      [usuarioId, com, depois],
    ))
  } else {
    ;({ rows } = await consultar(
      `select ${COLUNAS} from mensagens where ${par} and ($3::bigint is null or seq < $3)
        order by seq desc limit ${POR_PAGINA + 1}`,
      [usuarioId, com, antes ?? null],
    ))
    rows.reverse()
  }
  const mais = depois == null && rows.length > POR_PAGINA
  if (mais) rows.shift()
  const { rows: l } = await consultar(
    'select max(seq) as ate from mensagens where de = $1 and para = $2 and lida_em is not null', [usuarioId, com],
  )
  return { mensagens: rows.map(formatar), mais, lidaAte: l[0].ate == null ? 0 : Number(l[0].ate) }
}

export async function marcarLida(usuarioId, com) {
  await consultar(
    'update mensagens set lida_em = now() where para = $1 and de = $2 and lida_em is null', [usuarioId, com],
  )
}

/** Quantas mensagens nao lidas, no total e por quem mandou (vai no pulso). */
export async function naoLidas(usuarioId) {
  const { rows } = await consultar(
    'select de, count(*)::int as n from mensagens where para = $1 and lida_em is null group by de', [usuarioId],
  )
  const porAmigo = {}
  let total = 0
  for (const r of rows) { porAmigo[r.de] = r.n; total += r.n }
  return { total, porAmigo }
}

/** A lista de conversas: a ultima mensagem de cada uma e quantas nao li, a mais recente primeiro. */
export async function listarConversas(usuarioId) {
  const { rows } = await consultar(
    `select p.com, m.id, m.seq, m.de, m.para, m.tipo, m.texto, m.ref, m.criado_em, m.lida_em,
            (select count(*)::int from mensagens x where x.de = p.com and x.para = $1 and x.lida_em is null) as nao_lidas,
            coalesce((select cartao->>'nome' from cartoes where usuario_id = p.com),
                     (select treinador from equipes where dono = p.com)) as nome
       from (select distinct case when de = $1 then para else de end as com
               from mensagens where de = $1 or para = $1) p
       join lateral (
         select * from mensagens
          where (de = $1 and para = p.com) or (de = p.com and para = $1)
          order by seq desc limit 1
       ) m on true
      order by m.seq desc`,
    [usuarioId],
  )
  return rows.map(r => ({ com: r.com, nome: r.nome ?? null, ultima: formatar(r), naoLidas: r.nao_lidas }))
}

/** Desfez a amizade: a conversa some dos dois lados - a menos que ainda haja vinculo de equipe. */
export async function apagarConversaSeSemVinculo(a, b) {
  if (await ligacao(a, b)) return false
  await consultar(
    'delete from mensagens where (de = $1 and para = $2) or (de = $2 and para = $1)', [a, b],
  )
  return true
}

/**
 * Equipe desfeita, aluno removido ou aluno que saiu: apaga as conversas desta
 * conta que ficaram sem NENHUM vinculo (nem amizade, nem equipe).
 */
export async function apagarConversasSemVinculo(usuarioId) {
  await consultar(
    `delete from mensagens m
      where (m.de = $1 or m.para = $1)
        and not exists (select 1 from amizades where a = least(m.de, m.para) and b = greatest(m.de, m.para))
        and not exists (select 1 from equipe_membros em join equipes e on e.id = em.equipe_id
                         where (e.dono = m.de and em.usuario_id = m.para)
                            or (e.dono = m.para and em.usuario_id = m.de))`,
    [usuarioId],
  )
}

/** O giro de hora em hora: mensagem com mais de 180 dias sai. */
export async function apagarAntigas() {
  const { rowCount } = await consultar(`delete from mensagens where criado_em < now() - interval '${DIAS_GUARDA} days'`)
  return rowCount
}

export function iniciarLimpezaDeMensagens() {
  setInterval(() => {
    apagarAntigas().catch(e => console.error('[mensagens] limpeza falhou:', e.message))
  }, 60 * 60_000).unref()
}
