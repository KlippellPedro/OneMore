import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { injetarUrlPublica, MARCA_URL } from './pagina.js'

test('injetarUrlPublica: troca todas as marcas pelo endereco do app', () => {
  const html = `<meta property="og:url" content="${MARCA_URL}/"><meta property="og:image" content="${MARCA_URL}/og-image.png">`
  const r = injetarUrlPublica(html, 'https://onemore.exemplo.com')
  assert.ok(!r.includes(MARCA_URL))
  assert.ok(r.includes('content="https://onemore.exemplo.com/og-image.png"'))
  assert.ok(r.includes('content="https://onemore.exemplo.com/"'))
})

test('injetarUrlPublica: sem endereco configurado a marca some (caminho relativo)', () => {
  assert.equal(injetarUrlPublica(`a ${MARCA_URL}/x`, null), 'a /x')
})

test('o index.html tem as tags de pre-visualizacao e a imagem existe com o tamanho declarado', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  for (const tag of ['og:image', 'og:url', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card']) {
    assert.ok(html.includes(`"${tag}"`), tag)
  }
  assert.ok(html.includes(`${MARCA_URL}/og-image.png`), 'a imagem tem que ser absoluta via a marca')
  const png = await readFile(new URL('../public/og-image.png', import.meta.url))
  assert.equal(png.readUInt32BE(16), 1200, 'largura declarada no PNG')
  assert.equal(png.readUInt32BE(20), 630, 'altura declarada no PNG')
  assert.ok(png.length < 300 * 1024, 'prévia grande demais: o WhatsApp ignora acima de ~300 KB')
})
