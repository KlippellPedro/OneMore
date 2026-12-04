import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hashSenha, conferirSenha, normalizarEmail, emailValido, FORMATO_TOKEN, VALIDADE_REDEFINICAO_MIN,
} from './auth.js'
import { mascararEmail } from './email.js'

test('senha continua funcionando como antes', async () => {
  const h = await hashSenha('senhaforte123')
  assert.ok(await conferirSenha('senhaforte123', h))
  assert.ok(!await conferirSenha('senhaforte124', h))
})

test('e-mail normaliza e valida', () => {
  assert.equal(normalizarEmail('  Pedro@Teste.COM '), 'pedro@teste.com')
  assert.ok(emailValido('a@b.com'))
  assert.ok(!emailValido('naoehemail'))
})

/* ---------- uma conta por e-mail ---------- */

import { emailCanonico, problemaNaSenha } from './auth.js'

test('emailCanonico: maiuscula, espaco e forma Unicode nao criam outra conta', () => {
  assert.equal(emailCanonico('  Pedro@Teste.COM '), 'pedro@teste.com')
  assert.equal(emailCanonico('ｐedro@teste.com'), 'pedro@teste.com') // "p" de largura total
})

test('emailCanonico: +etiqueta cai na mesma caixa em qualquer provedor', () => {
  assert.equal(emailCanonico('ana+treino@empresa.com.br'), 'ana@empresa.com.br')
  assert.equal(emailCanonico('ana+a+b@empresa.com.br'), 'ana@empresa.com.br')
})

test('emailCanonico: Gmail ignora ponto e googlemail.com e gmail.com', () => {
  const base = emailCanonico('pedro@gmail.com')
  for (const v of ['p.edro@gmail.com', 'P.E.D.R.O@GMAIL.COM', 'pedro+x@gmail.com', 'pedro@googlemail.com']) {
    assert.equal(emailCanonico(v), base, v)
  }
})

test('emailCanonico: ponto NAO e ignorado fora do Gmail (la sao caixas diferentes)', () => {
  assert.notEqual(emailCanonico('a.b@empresa.com'), emailCanonico('ab@empresa.com'))
})

test('emailCanonico: pessoas diferentes continuam diferentes', () => {
  assert.notEqual(emailCanonico('pedro@gmail.com'), emailCanonico('pedra@gmail.com'))
  assert.notEqual(emailCanonico('a@x.com'), emailCanonico('a@y.com'))
})

test('emailCanonico: lixo sem arroba nao estoura', () => {
  assert.equal(emailCanonico('naoehemail'), 'naoehemail')
  assert.equal(emailCanonico(undefined), '')
  assert.equal(emailCanonico('+x@a.com'), '+x@a.com')
})

test('emailValido: barra os formatos quebrados mais comuns', () => {
  for (const ruim of ['', 'a@b', 'a@@b.com', 'a b@c.com', 'a@b..com', '.a@b.com', 'a.@b.com',
    'a@.b.com', 'a@b.c', 'a\n@b.com', `${'x'.repeat(65)}@b.com`, `a@${'b'.repeat(250)}.com`]) {
    assert.ok(!emailValido(ruim), `deveria recusar: ${JSON.stringify(ruim)}`)
  }
  for (const bom of ['a@b.co', 'pedro.klippel+x@gmail.com', 'a_b-c@sub.dominio.com.br']) {
    assert.ok(emailValido(bom), `deveria aceitar: ${bom}`)
  }
})

test('problemaNaSenha: recusa senha comum, repetida e igual ao e-mail', () => {
  assert.ok(problemaNaSenha('12345678'))
  assert.ok(problemaNaSenha('Password123'))
  assert.ok(problemaNaSenha('aaaaaaaaaa'))
  assert.ok(problemaNaSenha('pedro@teste.com', 'pedro@teste.com'))
  assert.ok(problemaNaSenha('pedroklippel', 'pedroklippel@teste.com'))
  assert.equal(problemaNaSenha('cavalo-bateria-grampo', 'pedro@teste.com'), null)
})

/* ---------- redefinir a senha por link ---------- */

test('o formato do token barra lixo antes de chegar ao banco', () => {
  const bom = 'A'.repeat(43)
  assert.ok(FORMATO_TOKEN.test(bom))
  assert.ok(FORMATO_TOKEN.test('abc_DEF-123'.padEnd(43, 'x')))
  for (const ruim of ['', 'curto', 'A'.repeat(42), 'A'.repeat(44), `${'A'.repeat(42)}!`, `${'A'.repeat(42)}=`,
    `${'A'.repeat(42)} `, `'; drop table usuarios;--${'A'.repeat(30)}`]) {
    assert.ok(!FORMATO_TOKEN.test(ruim), `deveria recusar: ${JSON.stringify(ruim)}`)
  }
})

test('o link vale por pouco tempo (uma chave da conta largada na caixa de entrada)', () => {
  assert.ok(VALIDADE_REDEFINICAO_MIN >= 15 && VALIDADE_REDEFINICAO_MIN <= 120, String(VALIDADE_REDEFINICAO_MIN))
})

test('mascararEmail: mostra a primeira letra e o dominio, e nunca o e-mail inteiro', () => {
  assert.equal(mascararEmail('pedro@gmail.com'), 'p****@gmail.com')
  assert.equal(mascararEmail('  PEDRO@Gmail.com '), 'p****@gmail.com')
  assert.equal(mascararEmail('a@x.com'), 'a**@x.com')
  assert.equal(mascararEmail('nome.muito.comprido@empresa.com.br'), 'n******@empresa.com.br')
  assert.equal(mascararEmail('semarroba'), '')
  assert.equal(mascararEmail(undefined), '')
})
