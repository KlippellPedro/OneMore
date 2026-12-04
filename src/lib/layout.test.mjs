import test from 'node:test'
import assert from 'node:assert/strict'
import { larguraDe, temAbas, temBarraLateral, abaDe, paiDe, CLASSE_LARGURA } from './layout.ts'

test('as telas de treino usam a largura toda do PC', () => {
  for (const c of ['/treinos', '/treinos/', '/treinos/programas', '/treinos/abc123', '/exercicios', '/exercicios/ex_supino']) {
    assert.equal(larguraDe(c), 'larga', c)
  }
  assert.equal(larguraDe('/equipe/aluno/u1/treino'), 'larga')
})

test('perfil, social, amigos e a equipe (painel, ficha e montar treino/dieta do aluno) usam a largura toda', () => {
  for (const c of ['/perfil', '/social', '/amigos', '/equipe', '/equipe/aluno/u1', '/equipe/aluno/u1/treino', '/equipe/aluno/u1/dieta']) {
    assert.equal(larguraDe(c), 'larga', c)
  }
})

test('a conversa e larga no PC (lista e conversa lado a lado); o resto do social e estreito', () => {
  assert.equal(larguraDe('/social/conversa'), 'larga')
  for (const c of ['/social/adicionar', '/social/amigo', '/social/ao-vivo', '/notificacoes']) {
    assert.equal(larguraDe(c), 'estreita', c)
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
  for (const c of ['/diario', '/lembretes', '/privacidade', '/historico/h1', '/equipe/aluno', '/equipe/aluno/u1/outra',
    '/conta', '/configuracoes', '/configuracoes/dados', '/perfil/editar']) {
    assert.equal(larguraDe(c), 'estreita', c)
  }
})

test('"treinos" e "perfil" no meio de outra rota nao puxam a largura larga', () => {
  assert.equal(larguraDe('/privacidade/treinos'), 'estreita')
  assert.equal(larguraDe('/lembretes/perfil'), 'estreita')
})

test('sessao e impressao ficam sem barra nenhuma', () => {
  for (const c of ['/sessao/s1', '/dieta/imprimir', '/diario/imprimir', '/dieta/compras/imprimir']) {
    assert.equal(temAbas(c), false, c)
    assert.equal(temBarraLateral(c), false, c)
  }
  assert.equal(temAbas('/treinos'), true)
  assert.equal(temBarraLateral('/'), true)
})

test('a conversa fica sem as abas do celular, mas com a barra lateral do PC', () => {
  assert.equal(temAbas('/social/conversa'), false)
  assert.equal(temAbas('/social/conversa/'), false)
  assert.equal(temBarraLateral('/social/conversa'), true)
  // o resto do social tem as duas
  assert.equal(temAbas('/social'), true)
  assert.equal(temAbas('/social/amigo'), true)
})

test('toda largura tem classe, e abaixo do PC e sempre a coluna de 560px', () => {
  for (const l of ['celular', 'estreita', 'larga']) {
    assert.ok(CLASSE_LARGURA[l].startsWith('max-w-[560px]'), l)
  }
})

test('aba acesa: o diario acende a Dieta, exercicios e programas acendem o Treino, equipe e amigos o Social', () => {
  assert.equal(abaDe('/'), 'inicio')
  assert.equal(abaDe('/treinos'), 'treino')
  assert.equal(abaDe('/treinos/programas'), 'treino')
  assert.equal(abaDe('/exercicios/ex1'), 'treino')
  assert.equal(abaDe('/sessao/s1'), 'treino')
  assert.equal(abaDe('/historico/h1'), 'treino')
  assert.equal(abaDe('/dieta'), 'dieta')
  assert.equal(abaDe('/dieta/plano'), 'dieta')
  assert.equal(abaDe('/alimentos'), 'dieta')
  assert.equal(abaDe('/diario'), 'dieta')
  assert.equal(abaDe('/progresso'), 'progresso')
  assert.equal(abaDe('/social/conversa'), 'social')
  assert.equal(abaDe('/amigos'), 'social')
  assert.equal(abaDe('/equipe/aluno/u1'), 'social')
})

test('perfil, conta, configuracoes e afins nao acendem aba: a porta e o avatar', () => {
  for (const c of ['/perfil', '/perfil/editar', '/conta', '/configuracoes', '/configuracoes/dados', '/lembretes', '/privacidade', '/notificacoes']) {
    assert.equal(abaDe(c), null, c)
  }
})

test('voltar sem historico sobe pra tela certa', () => {
  assert.equal(paiDe('/social/amigo'), '/social')
  assert.equal(paiDe('/social/conversa'), '/social')
  assert.equal(paiDe('/social/adicionar'), '/social')
  assert.equal(paiDe('/amigos'), '/social')
  assert.equal(paiDe('/equipe'), '/social')
  assert.equal(paiDe('/equipe/aluno/u1'), '/equipe')
  assert.equal(paiDe('/equipe/aluno/u1/treino'), '/equipe/aluno/u1')
  assert.equal(paiDe('/lembretes'), '/configuracoes')
  assert.equal(paiDe('/privacidade'), '/configuracoes')
  assert.equal(paiDe('/configuracoes/dados'), '/configuracoes')
  assert.equal(paiDe('/configuracoes'), '/perfil')
  assert.equal(paiDe('/conta'), '/perfil')
  assert.equal(paiDe('/perfil/editar'), '/perfil')
  assert.equal(paiDe('/exercicios'), '/treinos')
  assert.equal(paiDe('/alimentos'), '/dieta')
  assert.equal(paiDe('/treinos/programas'), '/treinos')
  assert.equal(paiDe('/dieta/plano'), '/dieta')
  assert.equal(paiDe('/historico/h1'), '/progresso')
  assert.equal(paiDe('/notificacoes'), '/')
})
