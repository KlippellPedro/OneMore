import test from 'node:test'
import assert from 'node:assert/strict'
import {
  calcNivel, xpAcumuladoAte, RANKS, rankDoNivel, indiceDoRank, proximoRank, infoRank,
} from './nivel.ts'

test('a escada de ranks esta em ordem, comeca no nivel 1 e nao repete letra nem cor', () => {
  assert.equal(RANKS[0].min, 1)
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i].min > RANKS[i - 1].min)
  assert.equal(new Set(RANKS.map(r => r.letra)).size, RANKS.length)
  assert.equal(new Set(RANKS.map(r => r.cor)).size, RANKS.length)
  assert.ok(RANKS.every(r => r.frase.length > 10))
})

test('rankDoNivel: a fronteira de cada rank cai no lado certo', () => {
  assert.equal(rankDoNivel(1).nome, 'Ferro')
  assert.equal(rankDoNivel(4).nome, 'Ferro')
  assert.equal(rankDoNivel(5).nome, 'Bronze')
  assert.equal(rankDoNivel(19).nome, 'Prata')
  assert.equal(rankDoNivel(20).nome, 'Ouro')
  assert.equal(rankDoNivel(99).nome, 'Mestre')
  assert.equal(rankDoNivel(100).nome, 'Lenda')
  assert.equal(rankDoNivel(999).nome, 'Lenda')
})

test('indiceDoRank e proximoRank andam juntos', () => {
  assert.equal(indiceDoRank(1), 0)
  assert.equal(indiceDoRank(100), RANKS.length - 1)
  assert.equal(proximoRank(1)?.nome, 'Bronze')
  assert.equal(proximoRank(54)?.nome, 'Diamante')
  assert.equal(proximoRank(55)?.nome, 'Mestre')
  assert.equal(proximoRank(100), null)
})

test('infoRank: quem acabou de comecar esta no Ferro, a 4 niveis do Bronze', () => {
  const r = infoRank(0)
  assert.equal(r.atual.nome, 'Ferro')
  assert.equal(r.proximo?.nome, 'Bronze')
  assert.equal(r.niveisParaProximo, 4)
  assert.equal(r.xpParaProximo, xpAcumuladoAte(5))
  assert.equal(r.progresso, 0)
})

test('infoRank: entrar no rank zera a barra, e 1 XP antes de entrar no seguinte quase enche', () => {
  const entrou = infoRank(xpAcumuladoAte(5))
  assert.equal(entrou.atual.nome, 'Bronze')
  assert.equal(entrou.progresso, 0)
  assert.equal(entrou.niveisParaProximo, 5)

  const quase = infoRank(xpAcumuladoAte(10) - 1)
  assert.equal(quase.atual.nome, 'Bronze')
  assert.equal(quase.xpParaProximo, 1)
  assert.ok(quase.progresso > 0.99 && quase.progresso < 1)
})

test('infoRank: o progresso e por XP - metade dos niveis nao e metade do caminho', () => {
  // niveis 5..9 sao o Bronze: o nivel 7 e "metade" dos niveis, mas o XP e mais caro depois
  const meioDosNiveis = infoRank(xpAcumuladoAte(7))
  assert.ok(meioDosNiveis.progresso < 0.5)
})

test('infoRank: no topo nao ha proximo e a barra fica cheia', () => {
  const r = infoRank(xpAcumuladoAte(100) + 5)
  assert.equal(r.atual.nome, 'Lenda')
  assert.equal(r.proximo, null)
  assert.equal(r.niveisParaProximo, 0)
  assert.equal(r.xpParaProximo, 0)
  assert.equal(r.progresso, 1)
})

test('infoRank concorda com calcNivel em todas as fronteiras de rank', () => {
  for (const rank of RANKS) {
    const xp = xpAcumuladoAte(rank.min)
    assert.equal(calcNivel(xp).nivel, rank.min)
    assert.equal(infoRank(xp).atual.nome, rank.nome)
    // 1 XP antes ainda e o rank de baixo (menos no primeiro)
    if (rank.min > 1) assert.notEqual(infoRank(xp - 1).atual.nome, rank.nome)
  }
})

test('infoRank: dentro de um rank o progresso so cresce com o XP', () => {
  let anterior = infoRank(0)
  for (let xp = 1; xp < 6000; xp += 13) {
    const r = infoRank(xp)
    // ao trocar de rank a barra recomeca; no mesmo rank nunca anda pra tras
    if (r.indice === anterior.indice) assert.ok(r.progresso >= anterior.progresso)
    else assert.ok(r.progresso < anterior.progresso || anterior.progresso === 0)
    anterior = r
  }
})
