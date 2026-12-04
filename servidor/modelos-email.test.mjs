import test from 'node:test'
import assert from 'node:assert/strict'
import { emailRedefinirSenha, emailSenhaAlterada, esc, descreverValidade } from './modelos-email.js'

const BASE = 'https://onemore.app'
const LINK = `${BASE}/#/redefinir-senha?token=${'a'.repeat(43)}`

const redefinir = (extra = {}) =>
  emailRedefinirSenha({ email: 'pedro@gmail.com', link: LINK, validadeMin: 60, urlBase: BASE, ...extra })
const alterada = (extra = {}) =>
  emailSenhaAlterada({ email: 'pedro@gmail.com', quando: '4 de dezembro de 2026 às 19:03 (horário de Brasília)', urlBase: BASE, ...extra })

test('esc: nada que venha de fora vira HTML', () => {
  assert.equal(esc('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;')
  assert.equal(esc(`a & b ' c`), 'a &amp; b &#39; c')
  assert.equal(esc(undefined), '')
})

test('descreverValidade: hora quando for hora cheia, minuto no resto', () => {
  assert.equal(descreverValidade(60), '1 hora')
  assert.equal(descreverValidade(120), '2 horas')
  assert.equal(descreverValidade(30), '30 minutos')
  assert.equal(descreverValidade(1), '1 minuto')
})

test('redefinir: assunto, link nas duas versoes e a validade dita por extenso', () => {
  const m = redefinir()
  assert.equal(m.assunto, 'Redefina sua senha do OneMore')
  assert.ok(m.html.includes(`href="${LINK}"`), 'o botao precisa apontar pro link')
  assert.ok(m.texto.split('\n').includes(LINK), 'no texto puro o link fica sozinho numa linha (nao quebra ao copiar)')
  for (const v of [m.html, m.texto]) assert.match(v, /1 hora/)
  assert.match(m.html, /Criar nova senha/)
  assert.match(m.html, /pedro@gmail\.com/)
  assert.match(m.texto, /pedro@gmail\.com/)
})

test('redefinir: avisa que da pra ignorar se nao foi a pessoa', () => {
  const m = redefinir()
  assert.match(m.html, /Não foi você\?/)
  assert.match(m.texto, /Não foi você\?/)
})

test('redefinir: a validade muda o texto', () => {
  const m = redefinir({ validadeMin: 30 })
  assert.match(m.html, /30 minutos/)
  assert.ok(!/1 hora/.test(m.html))
})

test('HTML valido pra e-mail: pt-BR, preheader, logo da marca, texto alternativo e botao de largura total no celular', () => {
  const { html } = redefinir()
  assert.match(html, /^<!DOCTYPE html>\s*<html lang="pt-BR">/)
  assert.match(html, /<meta name="viewport"/)
  assert.match(html, /color-scheme/)
  assert.match(html, /prefers-color-scheme: dark/)
  assert.ok(html.includes(`src="${BASE}/icon-192.png"`), 'logo vem do endereco publico do app')
  assert.match(html, /alt="OneMore"/)
  assert.match(html, /O link vale por 1 hora/, 'o preheader (resumo da lista) esta la')
  assert.match(html, /#6d51b8/i, 'a cor da marca')
  assert.ok(html.includes(`${BASE}/#/privacidade`), 'rodape com a politica de privacidade')
  assert.match(html, /@media only screen and \(max-width:620px\)/)
})

test('XSS: e-mail e link malucos nao quebram o HTML nem injetam script', () => {
  const m = redefinir({
    email: '"><script>alert(1)</script>@x.com',
    link: `${BASE}/#/x?a="><img src=x onerror=alert(1)>&b=2`,
  })
  assert.ok(!/<script/i.test(m.html), 'script vazou')
  assert.ok(!/<img src=x/i.test(m.html), 'tag injetada pelo link')
  // o & do link vira &amp; dentro do href (HTML valido), mas o texto puro fica cru
  assert.ok(m.html.includes('&amp;b=2'))
  assert.ok(m.texto.includes('&b=2'))
})

test('nenhum campo fica vazio nem vira "undefined" ou "${...}"', () => {
  for (const m of [redefinir(), alterada()]) {
    for (const campo of ['assunto', 'texto', 'html']) {
      assert.ok(m[campo].length > (campo === 'assunto' ? 10 : 40), campo)
      assert.ok(!/undefined|\$\{|\[object|NaN/.test(m[campo]), `${campo} tem lixo de template`)
    }
  }
})

test('senha alterada: diz quando, avisa os outros aparelhos e leva pra pedir um link novo', () => {
  const m = alterada()
  assert.equal(m.assunto, 'Sua senha do OneMore foi alterada')
  assert.match(m.html, /4 de dezembro de 2026/)
  assert.match(m.texto, /4 de dezembro de 2026/)
  assert.match(m.html, /outros aparelhos/)
  assert.ok(m.html.includes(`href="${BASE}/#/redefinir-senha"`), 'o botao abre a tela de redefinir')
  assert.ok(m.texto.split('\n').includes(`${BASE}/#/redefinir-senha`))
  assert.match(m.html, /Não foi você\?/)
})

test('o texto puro nao tem tag HTML nem entidade', () => {
  for (const m of [redefinir(), alterada()]) {
    assert.ok(!/<[a-z!/][^>]*>/i.test(m.texto), 'tag no texto puro')
    assert.ok(!/&(amp|nbsp|lt|gt|quot);/.test(m.texto), 'entidade no texto puro')
  }
})
