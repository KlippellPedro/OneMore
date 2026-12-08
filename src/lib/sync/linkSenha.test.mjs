import test from 'node:test'
import assert from 'node:assert/strict'
import { lerLinkDeSenha, FORMATO_TOKEN } from './linkSenha.ts'

const TOKEN = 'oBOEHbI0WrAlLqxweCX793viPJBhAkuxH4UF_cBlkGg'

test('o link do e-mail entrega o token', () => {
  assert.equal(TOKEN.length, 43)
  assert.deepEqual(lerLinkDeSenha(`#/redefinir-senha?token=${TOKEN}`), { token: TOKEN })
})

test('outros enderecos do app nao sao a tela de redefinir', () => {
  for (const h of ['', '#', '#/', '#/social', '#/redefinir', '#/redefinir-senhas?token=' + TOKEN, '#/conta?x=#/redefinir-senha',
    '/redefinir-senha?token=' + TOKEN]) {
    assert.equal(lerLinkDeSenha(h), null, h)
  }
})

test('sem token, ou com token estragado, abre a tela mas sem token (ela oferece pedir outro link)', () => {
  for (const h of ['#/redefinir-senha', '#/redefinir-senha?', '#/redefinir-senha?token=', '#/redefinir-senha?token=curto',
    `#/redefinir-senha?token=${TOKEN}x`, `#/redefinir-senha?token=${TOKEN.slice(1)}`, '#/redefinir-senha?outro=1',
    `#/redefinir-senha?token=${'a'.repeat(43)}!`]) {
    assert.deepEqual(lerLinkDeSenha(h), { token: null }, h)
  }
})

test('parametros a mais e a ordem nao atrapalham', () => {
  assert.deepEqual(lerLinkDeSenha(`#/redefinir-senha?utm=x&token=${TOKEN}&y=2`), { token: TOKEN })
})

test('token com codificacao de URL e lido, e nada de fora vira token', () => {
  assert.deepEqual(lerLinkDeSenha(`#/redefinir-senha?token=${encodeURIComponent(TOKEN)}`), { token: TOKEN })
  assert.deepEqual(lerLinkDeSenha('#/redefinir-senha?token=%3Cscript%3E'), { token: null })
  assert.ok(!FORMATO_TOKEN.test('<script>'.padEnd(43, 'a')))
})
