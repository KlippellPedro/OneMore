import test from 'node:test'
import assert from 'node:assert/strict'
import {
  recorteQuadrado, ladoDeSaida, bytesDoDataUrl, ehFotoValida, problemaNoArquivo, MAX_BYTES_ARQUIVO,
} from './imagem.ts'

test('recorte: foto deitada corta dos lados, no centro', () => {
  assert.deepEqual(recorteQuadrado(4000, 3000), { sx: 500, sy: 0, lado: 3000 })
})

test('recorte: foto em pe corta em cima e embaixo', () => {
  assert.deepEqual(recorteQuadrado(3000, 4001), { sx: 0, sy: 500, lado: 3000 })
})

test('recorte: quadrada nao corta nada', () => {
  assert.deepEqual(recorteQuadrado(800, 800), { sx: 0, sy: 0, lado: 800 })
})

test('lado de saida nunca amplia a imagem', () => {
  assert.equal(ladoDeSaida(3000, 256), 256)
  assert.equal(ladoDeSaida(120, 256), 120)
  assert.equal(ladoDeSaida(0, 256), 1)
})

test('bytes do data URL descontam o preenchimento do base64', () => {
  // "abc" -> YWJj (3 bytes), "ab" -> YWI= (2 bytes), "a" -> YQ== (1 byte)
  assert.equal(bytesDoDataUrl('data:image/webp;base64,YWJj'), 3)
  assert.equal(bytesDoDataUrl('data:image/webp;base64,YWI='), 2)
  assert.equal(bytesDoDataUrl('data:image/webp;base64,YQ=='), 1)
  assert.equal(bytesDoDataUrl('sem-virgula'), 0)
})

test('so webp, jpeg e png em base64 viram foto', () => {
  assert.equal(ehFotoValida('data:image/webp;base64,AAAA'), true)
  assert.equal(ehFotoValida('data:image/jpeg;base64,AAAA'), true)
  assert.equal(ehFotoValida('data:image/png;base64,AAAA'), true)
})

test('SVG, link e lixo nunca sao foto', () => {
  assert.equal(ehFotoValida('data:image/svg+xml;base64,AAAA'), false)
  assert.equal(ehFotoValida('data:image/svg+xml;utf8,<svg onload=alert(1)>'), false)
  assert.equal(ehFotoValida('https://exemplo.com/foto.png'), false)
  assert.equal(ehFotoValida('data:text/html;base64,AAAA'), false)
  assert.equal(ehFotoValida('data:image/webp;base64,AA AA'), false)
  assert.equal(ehFotoValida(''), false)
  assert.equal(ehFotoValida(null), false)
  assert.equal(ehFotoValida(42), false)
})

test('foto absurdamente grande e recusada mesmo sendo base64 valido', () => {
  assert.equal(ehFotoValida('data:image/webp;base64,' + 'A'.repeat(250_000)), false)
})

test('arquivo: so imagem de verdade, e nao enorme', () => {
  assert.equal(problemaNoArquivo({ type: 'image/jpeg', size: 4_000_000 }), null)
  assert.equal(problemaNoArquivo({ type: 'image/heic', size: 4_000_000 }), null)
  assert.ok(problemaNoArquivo({ type: 'application/pdf', size: 1000 }))
  assert.ok(problemaNoArquivo({ type: 'image/svg+xml', size: 1000 }))
  assert.ok(problemaNoArquivo({ type: 'image/jpeg', size: MAX_BYTES_ARQUIVO + 1 }))
})
