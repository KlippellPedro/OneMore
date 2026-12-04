import test from 'node:test'
import assert from 'node:assert/strict'
import { larguraDe, temNavegacao, CLASSE_LARGURA } from './layout.ts'

test('as telas de treino usam a largura toda do PC', () => {
  for (const c of ['/treinos', '/treinos/', '/treinos/programas', '/treinos/abc123', '/exercicios', '/exercicios/ex_supino']) {
    assert.equal(larguraDe(c), 'larga', c)
  }
  assert.equal(larguraDe('/equipe/aluno/u1/treino'), 'larga')
})

test('perfil, amigos e a equipe (painel, ficha e montar treino/dieta do aluno) usam a largura toda', () => {
  for (const c of ['/perfil', '/amigos', '/equipe', '/equipe/aluno/u1', '/equipe/aluno/u1/treino', '/equipe/aluno/u1/dieta']) {
    assert.equal(larguraDe(c), 'larga', c)
  }
})

test('inicio, dieta, plano alimentar, alimentos e progresso tambem usam a largura toda', () => {
  for (const c of ['/', '/dieta', '/dieta/', '/dieta/plano', '/alimentos', '/progresso']) {
    assert.equal(larguraDe(c), 'larga', c)
  }
})

test('a sessao continua na coluna do celular, mesmo no PC', () => {
  assert.equal(larguraDe('/sessao/s1'), 'celular')
})

test('tela que ninguem desenhou pro PC fica estreita, nao esticada', () => {
  for (const c of ['/diario', '/lembretes', '/privacidade', '/historico/h1', '/equipe/aluno', '/equipe/aluno/u1/outra']) {
    assert.equal(larguraDe(c), 'estreita', c)
  }
})

test('"treinos" e "perfil" no meio de outra rota nao puxam a largura larga', () => {
  assert.equal(larguraDe('/privacidade/treinos'), 'estreita')
  assert.equal(larguraDe('/lembretes/perfil'), 'estreita')
})

test('sessao e impressao ficam sem barra de navegacao', () => {
  assert.equal(temNavegacao('/sessao/s1'), false)
  assert.equal(temNavegacao('/dieta/imprimir'), false)
  assert.equal(temNavegacao('/diario/imprimir'), false)
  assert.equal(temNavegacao('/treinos'), true)
  assert.equal(temNavegacao('/'), true)
})

test('toda largura tem classe, e abaixo do PC e sempre a coluna de 560px', () => {
  for (const l of ['celular', 'estreita', 'larga']) {
    assert.ok(CLASSE_LARGURA[l].startsWith('max-w-[560px]'), l)
  }
})
