import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validarMensagem, limparTexto, resumoDaMensagem, mensagensDemais,
  EMOJIS, MAX_TEXTO, MAX_MENSAGENS_POR_MINUTO,
} from './mensagens.js'
import { validarCartao } from './amigos.js'

const A = '11111111-1111-4111-8111-111111111111'
const ID = '22222222-2222-4222-8222-222222222222'

/* ---------- texto ---------- */

test('limparTexto: tira controle e bidi, unifica quebra de linha e apara', () => {
  assert.equal(limparTexto('  oi\r\ntudo\u0000 bem‮?  '), 'oi\ntudo bem?')
  assert.equal(limparTexto('a\n\n\n\n\n\nb'), 'a\n\n\nb')
  assert.equal(limparTexto('com\ttab'), 'com\ttab')
})

test('limparTexto: o que nao e texto vira vazio', () => {
  for (const ruim of [null, undefined, 42, {}, [], true]) assert.equal(limparTexto(ruim), '')
})

test('limparTexto: corta em 1000 por ponto de codigo - nao racha emoji ao meio', () => {
  const r = limparTexto('💪'.repeat(1500))
  assert.equal(Array.from(r).length, MAX_TEXTO)
  assert.ok(!r.includes('�'))
  assert.equal(r, '💪'.repeat(MAX_TEXTO))
})

/* ---------- validarMensagem ---------- */

test('validarMensagem: texto bom passa, e vem limpo', () => {
  assert.deepEqual(validarMensagem({ com: A, tipo: 'texto', texto: '  bora treinar?  ' }),
    { com: A, tipo: 'texto', texto: 'bora treinar?', ref: null })
})

test('validarMensagem: <script> e so texto - nao e removido nem executado, so guardado', () => {
  const r = validarMensagem({ com: A, tipo: 'texto', texto: '<script>alert(1)</script>' })
  assert.equal(r.texto, '<script>alert(1)</script>')
})

test('validarMensagem: texto vazio ou so espaco nao e mensagem', () => {
  for (const t of ['', '   ', '\n\n', '\u0000\u0001']) {
    assert.equal(validarMensagem({ com: A, tipo: 'texto', texto: t }), null)
  }
})

test('validarMensagem: conversa tem que ser um uuid; tipo tem que ser da lista', () => {
  assert.equal(validarMensagem({ com: 'x', tipo: 'texto', texto: 'oi' }), null)
  assert.equal(validarMensagem({ tipo: 'texto', texto: 'oi' }), null)
  assert.equal(validarMensagem({ com: A, tipo: 'sistema', texto: 'oi' }), null)
  assert.equal(validarMensagem({ com: A, texto: 'oi' }), null)
  for (const ruim of [null, undefined, 'oi', 42, [A]]) assert.equal(validarMensagem(ruim), null)
})

test('validarMensagem: o id do aparelho (pra repetir sem duplicar) so vale se for uuid', () => {
  assert.equal(validarMensagem({ id: ID, com: A, tipo: 'texto', texto: 'oi' }).id, ID)
  assert.ok(!('id' in validarMensagem({ id: 'qualquer-coisa', com: A, tipo: 'texto', texto: 'oi' })))
})

test('validarMensagem: uuid em maiuscula vira minuscula', () => {
  assert.equal(validarMensagem({ com: A.toUpperCase(), tipo: 'cutucar' }).com, A)
})

test('validarMensagem: reacao so com emoji da lista; a referencia so tem dia, nome e aoVivo', () => {
  for (const e of EMOJIS) {
    const r = validarMensagem({ com: A, tipo: 'reacao', texto: e, ref: { dia: '2026-12-03', nome: 'Pernas', xp: 9999, evil: '<b>' } })
    assert.deepEqual(r, { com: A, tipo: 'reacao', texto: e, ref: { dia: '2026-12-03', nome: 'Pernas' } })
  }
  for (const ruim of ['💩', 'oi', '', '💪💪', '🔥 ', null]) {
    assert.equal(validarMensagem({ com: A, tipo: 'reacao', texto: ruim }), null, String(ruim))
  }
})

test('validarMensagem: reacao ao vivo leva aoVivo; dia de mentira some, a reacao fica', () => {
  const r = validarMensagem({ com: A, tipo: 'reacao', texto: '💪', ref: { dia: '2026-12-03', nome: 'Pernas', aoVivo: true } })
  assert.equal(r.ref.aoVivo, true)
  const s = validarMensagem({ com: A, tipo: 'reacao', texto: '🔥', ref: { dia: '03/12/2026', nome: 'x'.repeat(200) } })
  assert.equal(s.ref.dia, null)
  assert.equal(s.ref.nome.length, 60)
  assert.deepEqual(validarMensagem({ com: A, tipo: 'reacao', texto: '👏' }).ref, { dia: null, nome: '' })
})

test('validarMensagem: cutucar nao leva texto nem referencia', () => {
  assert.deepEqual(validarMensagem({ com: A, tipo: 'cutucar', texto: 'spam', ref: { x: 1 } }),
    { com: A, tipo: 'cutucar', texto: '', ref: null })
})

test('validarMensagem: treino compartilhado leva so os campos do cartao e exige dia valido', () => {
  const r = validarMensagem({
    com: A, tipo: 'treino',
    ref: { nome: 'Pernas', dia: '2026-12-03', series: 18, volume: 5400.55, minutos: 62, peso: 80, dieta: 'x' },
  })
  assert.deepEqual(r, { com: A, tipo: 'treino', texto: '', ref: { nome: 'Pernas', dia: '2026-12-03', series: 18, volume: 5400.6, minutos: 62 } })
  assert.equal(validarMensagem({ com: A, tipo: 'treino', ref: { nome: 'Pernas', dia: 'ontem' } }), null)
  assert.equal(validarMensagem({ com: A, tipo: 'treino' }), null)
})

test('validarMensagem: numero fora da faixa e cortado no treino compartilhado', () => {
  const r = validarMensagem({ com: A, tipo: 'treino', ref: { dia: '2026-12-03', series: -4, volume: 'muito', minutos: 1e9 } })
  assert.equal(r.ref.series, 0)
  assert.equal(r.ref.volume, 0)
  assert.equal(r.ref.minutos, 1440)
  assert.equal(r.ref.nome, 'Treino')
})

/* ---------- resumo (push e lista) ---------- */

test('resumoDaMensagem: texto vira uma linha, cortada com reticencias', () => {
  assert.equal(resumoDaMensagem({ tipo: 'texto', texto: 'oi\n\ntudo   bem' }), 'oi tudo bem')
  const r = resumoDaMensagem({ tipo: 'texto', texto: 'a'.repeat(300) }, 120)
  assert.equal(Array.from(r).length, 120)
  assert.ok(r.endsWith('…'))
})

test('resumoDaMensagem: cada tipo tem sua frase', () => {
  assert.equal(resumoDaMensagem({ tipo: 'reacao', texto: '💪', ref: { nome: 'Pernas' } }), 'reagiu 💪 ao treino Pernas')
  assert.equal(resumoDaMensagem({ tipo: 'reacao', texto: '🔥', ref: null }), 'reagiu 🔥 ao seu treino')
  assert.match(resumoDaMensagem({ tipo: 'cutucar' }), /treinar/)
  assert.equal(resumoDaMensagem({ tipo: 'treino', ref: { nome: 'Costas' } }), 'compartilhou o treino Costas')
})

/* ---------- freio ---------- */

test('mensagensDemais: ate 30 por minuto; a 31a trava; passou o minuto, zera', () => {
  const quem = 'conta-do-teste-freio'
  const t0 = 1_000_000
  for (let i = 0; i < MAX_MENSAGENS_POR_MINUTO; i++) assert.equal(mensagensDemais(quem, t0 + i), false, `msg ${i + 1}`)
  assert.equal(mensagensDemais(quem, t0 + 100), true)
  assert.equal(mensagensDemais(quem, t0 + 59_000), true)
  assert.equal(mensagensDemais(quem, t0 + 61_000), false)
})

test('mensagensDemais: o freio e por conta', () => {
  const t0 = 5_000_000
  for (let i = 0; i < MAX_MENSAGENS_POR_MINUTO + 5; i++) mensagensDemais('conta-a-freio', t0)
  assert.equal(mensagensDemais('conta-b-freio', t0), false)
})

/* ---------- cartao: a chave semMensagens ---------- */

test('validarCartao: semMensagens so passa se for true; ausente fica ausente', () => {
  const base = { nome: 'Ana', xp: 1 }
  assert.equal(validarCartao({ ...base, semMensagens: true }).semMensagens, true)
  for (const v of [false, 'true', 1, null, 'sim']) assert.ok(!('semMensagens' in validarCartao({ ...base, semMensagens: v })), String(v))
  assert.ok(!('semMensagens' in validarCartao(base)))
})
