import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

/**
 * O "Continuar com o Google" navega a PAGINA INTEIRA pra /api/google/entrar, e o
 * Google volta em /api/google/retorno. Se o service worker do PWA responder essa
 * navegacao com o index.html, o login nunca chega ao servidor e a pessoa cai de
 * volta no app como se nada tivesse acontecido. So aparece no build: o servidor
 * de desenvolvimento nao tem service worker.
 */
test('o service worker nunca responde navegacao pra /api/ com o index.html', async () => {
  const cfg = await readFile(new URL('../../../vite.config.ts', import.meta.url), 'utf8')
  const m = cfg.match(/navigateFallbackDenylist:\s*\[([^\]]*)\]/)
  assert.ok(m, 'falta navigateFallbackDenylist no workbox do vite.config.ts')
  const negados = new Function(`return [${m[1]}]`)()
  assert.ok(negados.length > 0 && negados.every(r => r instanceof RegExp))
  for (const caminho of [
    '/api/google/entrar?intencao=entrar&voltar=%23%2F',
    '/api/google/retorno?code=x&state=y',
    '/api/saude',
  ]) {
    assert.ok(negados.some(r => r.test(caminho)), `${caminho} cairia no index.html`)
  }
  // e as rotas do app continuam com o fallback (abrir offline)
  assert.ok(!negados.some(r => r.test('/')) && !negados.some(r => r.test('/treinos')))
})
