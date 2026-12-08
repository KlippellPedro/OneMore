import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CONQUISTAS, ID_POR_NOME, GRUPOS_CONQUISTA, NOMES_ANTIGOS_CONQUISTA, estatisticasDeTreinos,
  fracaoDaConquista, proximasConquistas, resumoConquistas, conquistasPorGrupo,
} from './conquistas.ts'

/** Estatisticas zeradas, com o que o teste quiser por cima. */
const stats = (extra = {}) => ({
  treinos: 0, series: 0, volumeTotal: 0, streak: 0, melhorStreak: 0, diasDieta: 0, prs: 0, nivel: 1,
  exerciciosDistintos: 0, pesosRegistrados: 0, diasProteina: 0, diasAgua: 0, refeicoes: 0, diasFechados: 0,
  madrugadas: 0, noites: 0, maiorVolumeTreino: 0, maiorSeriesTreino: 0, maxDiasNaSemana: 0,
  treinouEmFeriado: 0, ...extra,
})

const serie = (exercicioId, reps, carga, extra = {}) => ({ exercicioId, reps, carga, feito: true, ...extra })
/** Treino na data/hora LOCAL dada - e assim que a conta le o horario. */
const treino = (ano, mes, dia, hora, series) => ({ inicio: new Date(ano, mes - 1, dia, hora, 0).getTime(), series })

test('catalogo: ids e nomes sao unicos, sem virgula, com alvo positivo', () => {
  assert.equal(new Set(CONQUISTAS.map(q => q.id)).size, CONQUISTAS.length)
  assert.equal(new Set(CONQUISTAS.map(q => q.nome)).size, CONQUISTAS.length)
  for (const q of CONQUISTAS) {
    assert.ok(!q.nome.includes(','), `${q.id} tem virgula no nome`)
    assert.ok(q.alvo > 0, `${q.id} sem alvo`)
    assert.ok(q.xp >= 0, `${q.id} com XP negativo`)
    assert.ok(q.desc.length > 5, `${q.id} sem descricao`)
  }
})

test('catalogo: toda conquista tem grupo conhecido e todo grupo tem conquista', () => {
  const grupos = new Set(GRUPOS_CONQUISTA.map(g => g.id))
  for (const q of CONQUISTAS) assert.ok(grupos.has(q.grupo), `${q.id}: grupo ${q.grupo}`)
  for (const g of GRUPOS_CONQUISTA) assert.ok(CONQUISTAS.some(q => q.grupo === g.id), `grupo ${g.id} vazio`)
})

test('catalogo: as conquistas de antes continuam com o mesmo id e o mesmo nome', () => {
  // o id viaja nos eventos de XP e no perfil de quem ja desbloqueou: mudar um aqui
  // pagaria o bonus de novo (e o nome e a unica pista dos eventos antigos)
  const antigas = {
    t1: 'Primeiro Ferro', t10: 'Constante', t50: 'Veterano', t100: 'Centurião', t250: 'Inabalável',
    s500: 'Meio Milhar', s2000: 'Máquina', v50: '50 Toneladas', v250: '250 Toneladas', v1m: 'Um Milhão',
    st7: 'Semana Cheia', st30: 'Mês Perfeito', st100: 'Disciplina', d7: 'Dieta na Régua', d30: 'Chef do Shape',
    pr10: 'Mais Forte', pr50: 'Evolução Constante', ex20: 'Explorador', p10: 'Sob Controle',
    n5: 'Aquecendo', n10: 'Prata', n20: 'Ouro', n35: 'Platina', n50: 'Elite',
  }
  for (const [id, nome] of Object.entries(antigas)) {
    const q = CONQUISTAS.find(x => x.id === id)
    assert.ok(q, `${id} sumiu`)
    assert.equal(q.nome, nome)
  }
})

test('ID_POR_NOME: todo nome atual e todo apelido antigo apontam pra uma conquista que existe', () => {
  assert.equal(ID_POR_NOME.size, CONQUISTAS.length + Object.keys(NOMES_ANTIGOS_CONQUISTA).length)
  for (const id of ID_POR_NOME.values()) assert.ok(CONQUISTAS.some(q => q.id === id))
  assert.equal(ID_POR_NOME.get('Centuriao'), 't100')
  assert.equal(ID_POR_NOME.get('Lenda'), 'n100')
})

test('conquista de nivel nao paga bonus (o XP ja e o proprio nivel)', () => {
  for (const q of CONQUISTAS.filter(q => q.grupo === 'nivel')) assert.equal(q.xp, 0)
})

test('cada rank tem a sua conquista de nivel', () => {
  for (const nivel of [5, 10, 20, 35, 55, 80, 100]) {
    assert.ok(CONQUISTAS.some(q => q.grupo === 'nivel' && q.alvo === nivel), `falta a do nivel ${nivel}`)
  }
})

test('estatisticasDeTreinos: so conta serie de trabalho feita', () => {
  const r = estatisticasDeTreinos([
    treino(2026, 3, 10, 18, [
      serie('supino', 10, 60), serie('supino', 8, 70),
      serie('supino', 12, 20, { aquecimento: true }),
      serie('crucifixo', 12, 15, { feito: false }),
      serie('remada', 10, 50),
    ]),
  ])
  assert.equal(r.treinos, 1)
  assert.equal(r.series, 3)
  assert.equal(r.volume, 10 * 60 + 8 * 70 + 10 * 50)
  assert.equal(r.exerciciosDistintos, 2)
  assert.equal(r.maiorSeriesTreino, 3)
})

test('estatisticasDeTreinos: treino so com aquecimento nao e treino', () => {
  const r = estatisticasDeTreinos([
    treino(2026, 3, 10, 7, [serie('supino', 10, 20, { aquecimento: true })]),
    treino(2026, 3, 11, 7, []),
  ])
  assert.equal(r.treinos, 0)
  assert.equal(r.madrugadas, 0)
  assert.equal(r.maxDiasNaSemana, 0)
})

test('estatisticasDeTreinos: madrugada (4h-7h) e noite (21h-4h) nas fronteiras', () => {
  const conta = h => estatisticasDeTreinos([treino(2026, 3, 10, h, [serie('supino', 10, 40)])])
  assert.equal(conta(3).noites, 1)
  assert.equal(conta(3).madrugadas, 0)
  assert.equal(conta(4).madrugadas, 1)
  assert.equal(conta(6).madrugadas, 1)
  assert.equal(conta(7).madrugadas, 0)
  assert.equal(conta(7).noites, 0)
  assert.equal(conta(20).noites, 0)
  assert.equal(conta(21).noites, 1)
  assert.equal(conta(23).noites, 1)
  assert.equal(conta(0).noites, 1)
})

test('estatisticasDeTreinos: maior treino leva o volume e as series do melhor treino', () => {
  const r = estatisticasDeTreinos([
    treino(2026, 3, 10, 18, [serie('a', 10, 100), serie('a', 10, 100)]),
    treino(2026, 3, 12, 18, [serie('b', 10, 30), serie('b', 10, 30), serie('b', 10, 30), serie('b', 10, 30)]),
  ])
  assert.equal(r.maiorVolumeTreino, 2000)
  assert.equal(r.maiorSeriesTreino, 4)
})

test('estatisticasDeTreinos: a semana vai de segunda a domingo e o mesmo dia conta uma vez', () => {
  // 5/1/2026 e segunda
  const s = [serie('a', 10, 50)]
  const r = estatisticasDeTreinos([
    treino(2026, 1, 5, 9, s), treino(2026, 1, 5, 19, s), // dois no mesmo dia: 1
    treino(2026, 1, 7, 9, s),
    treino(2026, 1, 11, 9, s), // domingo, ainda a mesma semana
    treino(2026, 1, 12, 9, s), // segunda seguinte: outra semana
  ])
  assert.equal(r.maxDiasNaSemana, 3)
})

test('estatisticasDeTreinos: Natal e Ano Novo acendem o feriado; um dia comum nao', () => {
  const s = [serie('a', 10, 50)]
  assert.equal(estatisticasDeTreinos([treino(2026, 3, 10, 9, s)]).treinouEmFeriado, 0)
  assert.equal(estatisticasDeTreinos([treino(2025, 12, 25, 9, s)]).treinouEmFeriado, 1)
  assert.equal(estatisticasDeTreinos([treino(2026, 1, 1, 9, s)]).treinouEmFeriado, 1)
  assert.equal(estatisticasDeTreinos([treino(2026, 12, 24, 9, s)]).treinouEmFeriado, 0)
})

test('estatisticasDeTreinos: sem treino nenhum, tudo zero', () => {
  const r = estatisticasDeTreinos([])
  assert.deepEqual(Object.values(r), Array(Object.keys(r).length).fill(0))
})

test('fracaoDaConquista fica entre 0 e 1', () => {
  const t10 = CONQUISTAS.find(q => q.id === 't10')
  assert.equal(fracaoDaConquista(t10, stats({ treinos: 5 })), 0.5)
  assert.equal(fracaoDaConquista(t10, stats({ treinos: 50 })), 1)
  assert.equal(fracaoDaConquista(t10, stats()), 0)
})

test('fracaoDaConquista: nivel conta a partir do 1 - o nivel 1 nao e 20% do nivel 5', () => {
  const n5 = CONQUISTAS.find(q => q.id === 'n5')
  assert.equal(fracaoDaConquista(n5, stats({ nivel: 1 })), 0)
  assert.equal(fracaoDaConquista(n5, stats({ nivel: 3 })), 0.5)
  assert.equal(fracaoDaConquista(n5, stats({ nivel: 5 })), 1)
})

test('proximasConquistas: as mais perto de sair primeiro, sem as feitas e sem as secretas', () => {
  const s = stats({ treinos: 9, series: 90, treinouEmFeriado: 0 })
  const prox = proximasConquistas(['t1'], s, 3)
  assert.equal(prox[0].id, 't10') // 9/10
  assert.ok(prox.every(q => q.id !== 't1'))
  assert.ok(prox.every(q => !q.secreta))
  assert.equal(prox.length, 3)
  // 90/100 tambem esta perto
  assert.ok(proximasConquistas(['t1'], s, 5).some(q => q.id === 's100'))
})

test('proximasConquistas: quem nao fez nada ainda recebe as primeiras do catalogo', () => {
  const prox = proximasConquistas([], stats(), 2)
  assert.equal(prox.length, 2)
  assert.equal(prox[0].id, 't1')
})

test('proximasConquistas: nao devolve conquista ja batida mesmo fora da lista de feitas', () => {
  // feita nas estatisticas mas ainda nao paga: a checagem paga na proxima vez, a tela nao a oferece como "proxima"
  const prox = proximasConquistas([], stats({ treinos: 1 }), 50)
  assert.ok(!prox.some(q => q.id === 't1'))
})

test('resumoConquistas: soma o bonus ja pago e o que falta', () => {
  const r = resumoConquistas(['t1', 't10', 'n5'])
  assert.equal(r.feitas, 3)
  assert.equal(r.total, CONQUISTAS.length)
  assert.equal(r.xpGanho, 50 + 120 + 0)
  const total = CONQUISTAS.reduce((t, q) => t + q.xp, 0)
  assert.equal(r.xpGanho + r.xpAFazer, total)
})

test('resumoConquistas: id que nao existe mais nao infla a conta', () => {
  assert.equal(resumoConquistas(['nao-existe']).feitas, 0)
})

test('conquistasPorGrupo: reparte o catalogo inteiro e conta as feitas', () => {
  const g = conquistasPorGrupo(['t1', 't10', 'n5'])
  assert.equal(g.reduce((t, x) => t + x.itens.length, 0), CONQUISTAS.length)
  assert.equal(g.find(x => x.grupo.id === 'treino').feitas, 2)
  assert.equal(g.find(x => x.grupo.id === 'nivel').feitas, 1)
  assert.equal(g[0].grupo.id, GRUPOS_CONQUISTA[0].id)
})
