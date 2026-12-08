import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { devoAquecer, ordenarParaAquecer, NOME_CACHE_ILUSTRACOES, CONCORRENCIA } from './ilustracoes.ts'

const bom = { online: true, temControle: true, economizaDados: false }

test('devoAquecer: rede boa, service worker no controle e sem economia de dados', () => {
  assert.equal(devoAquecer(bom), true)
  assert.equal(devoAquecer({ ...bom, tipoRede: '4g' }), true)
  assert.equal(devoAquecer({ ...bom, tipoRede: '3g' }), true)
})

test('devoAquecer: offline, sem controle ou com economia de dados nao baixa nada', () => {
  assert.equal(devoAquecer({ ...bom, online: false }), false)
  assert.equal(devoAquecer({ ...bom, temControle: false }), false, 'sem o SW ninguem guardaria o que fosse baixado')
  assert.equal(devoAquecer({ ...bom, economizaDados: true }), false)
})

test('devoAquecer: rede 2g (inclusive slow-2g) espera uma rede melhor', () => {
  assert.equal(devoAquecer({ ...bom, tipoRede: '2g' }), false)
  assert.equal(devoAquecer({ ...bom, tipoRede: 'slow-2g' }), false)
})

test('ordenarParaAquecer: os do usuario primeiro, sem repetir nenhum', () => {
  const r = ordenarParaAquecer(['c', 'a'], ['a', 'b', 'c', 'd'])
  assert.deepEqual(r, ['c', 'a', 'b', 'd'])
})

test('ordenarParaAquecer: lista vazia de prioridades devolve o catalogo todo', () => {
  assert.deepEqual(ordenarParaAquecer([], ['x', 'y']), ['x', 'y'])
})

test('o nome do cache bate com o do vite.config.ts e as ilustracoes saem do pre-cache', async () => {
  const cfg = await readFile(new URL('../../../vite.config.ts', import.meta.url), 'utf8')
  assert.ok(cfg.includes(`cacheName: '${NOME_CACHE_ILUSTRACOES}'`), 'cacheName diferente do de ilustracoes.ts')
  assert.ok(cfg.includes("'exercicios/**'"), 'as ilustracoes tem que ficar fora do pre-cache')
  assert.ok(cfg.includes("'StaleWhileRevalidate'"), 'desenho revisado tem que chegar sozinho')
  assert.ok(CONCORRENCIA >= 1 && CONCORRENCIA <= 6)
})
