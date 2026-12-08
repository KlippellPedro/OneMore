import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REFEICAO_EXTRA, ALVO_DIA, idDaMarca, marcaDaRefeicao, pendentesDaRefeicao, refeicaoResolvida,
  foraDasRefeicoes, agruparLancamentos, horaValida, deSempre,
} from './opcoes.ts'

const item = (alimentoId, gramas = 100) => ({ alimentoId, qtd: 1, medida: 'g', gramas })
const reg = (id, refeicao, alimentoId, extra = {}) => ({
  id, data: '2026-12-08', refeicao, alimentoId, qtd: 1, medida: 'g', gramas: 100, ts: Number(id.replace(/\D/g, '')) || 1,
  atualizadoEm: 1, ...extra,
})
const marca = (alvo, estado) => ({ id: idDaMarca('2026-12-08', alvo), data: '2026-12-08', alvo, estado, atualizadoEm: 1 })

test('idDaMarca: acento e caixa nao mudam a marca, e o dia tem id proprio', () => {
  assert.equal(idDaMarca('2026-12-08', 'Almoço'), idDaMarca('2026-12-08', 'almoco'))
  assert.equal(idDaMarca('2026-12-08', 'Almoço'), '2026-12-08|almoco')
  assert.equal(idDaMarca('2026-12-08', ALVO_DIA), '2026-12-08|_dia')
})

test('marcaDaRefeicao: acha por nome sem acento e ignora a marca do dia fechado', () => {
  const marcas = [marca('Almoço', 'pulada'), marca(ALVO_DIA, 'fechado')]
  assert.equal(marcaDaRefeicao(marcas, 'almoco')?.estado, 'pulada')
  assert.equal(marcaDaRefeicao(marcas, 'Jantar'), undefined)
  assert.equal(marcaDaRefeicao(marcas, ALVO_DIA), undefined)
})

test('pendentesDaRefeicao: pulada ou trocada nao deixa nada pendente', () => {
  const itens = [item('arroz'), item('frango')]
  assert.equal(pendentesDaRefeicao(itens, [], marca('Almoço', 'pulada')).length, 0)
  assert.equal(pendentesDaRefeicao(itens, [reg('1', 'Almoço', 'pizza')], marca('Almoço', 'trocada')).length, 0)
})

test('pendentesDaRefeicao: sem marca segue a regra do plano (o que ja foi lancado sai)', () => {
  const itens = [item('arroz'), item('frango')]
  const p = pendentesDaRefeicao(itens, [reg('1', 'Almoço', 'arroz')])
  assert.deepEqual(p.map(i => i.alimentoId), ['frango'])
  // trocado por equivalente tambem tira o item do plano
  const t = pendentesDaRefeicao(itens, [reg('2', 'Almoço', 'macarrao', { noLugarDe: 'arroz' })])
  assert.deepEqual(t.map(i => i.alimentoId), ['frango'])
})

test('refeicaoResolvida: lancamento ou marca resolvem, o resto nao', () => {
  assert.equal(refeicaoResolvida('Almoço', [reg('1', 'almoco', 'arroz')], []), true)
  assert.equal(refeicaoResolvida('Almoço', [], [marca('Almoço', 'pulada')]), true)
  assert.equal(refeicaoResolvida('Almoço', [], [marca('Jantar', 'pulada')]), false)
  assert.equal(refeicaoResolvida('Almoço', [], [marca(ALVO_DIA, 'fechado')]), false)
})

test('foraDasRefeicoes: extras e orfaos aparecem, o que tem refeicao no plano nao', () => {
  const regs = [
    reg('1', 'Almoço', 'arroz'),
    reg('2', REFEICAO_EXTRA, 'acai', { extra: true }),
    reg('3', 'Lanche antigo', 'bolacha'),
    reg('4', 'jantar', 'frango'),
  ]
  const fora = foraDasRefeicoes(regs, ['Almoço', 'Jantar'])
  assert.deepEqual(fora.map(r => r.id).sort(), ['2', '3'])
})

test('foraDasRefeicoes: extra continua fora mesmo se o plano tiver refeicao com o mesmo nome', () => {
  const fora = foraDasRefeicoes([reg('1', 'Fora do plano', 'acai', { extra: true })], ['Fora do plano'])
  assert.equal(fora.length, 1)
})

test('agruparLancamentos: o que entrou junto vira um item, em ordem de lancamento', () => {
  const regs = [
    reg('5', REFEICAO_EXTRA, 'coca', { extra: true, alimentoNome: 'Coca-Cola' }),
    reg('2', REFEICAO_EXTRA, 'acai', { extra: true, grupo: 'g1', grupoNome: 'Açaí + 2', hora: '23:10' }),
    reg('3', REFEICAO_EXTRA, 'granola', { extra: true, grupo: 'g1', grupoNome: 'Açaí + 2', hora: '23:10' }),
    reg('4', REFEICAO_EXTRA, 'leite', { extra: true, grupo: 'g1', grupoNome: 'Açaí + 2', hora: '23:10' }),
  ]
  const g = agruparLancamentos(regs)
  assert.equal(g.length, 2)
  assert.equal(g[0].nome, 'Açaí + 2')
  assert.equal(g[0].registros.length, 3)
  assert.equal(g[0].hora, '23:10')
  assert.equal(g[1].nome, 'Coca-Cola')
  assert.equal(g[1].chave, '5')
})

test('horaValida: aceita HH:MM, completa o zero e recusa o resto', () => {
  assert.equal(horaValida('23:10'), '23:10')
  assert.equal(horaValida('7:05'), '07:05')
  assert.equal(horaValida('24:00'), undefined)
  assert.equal(horaValida('12:60'), undefined)
  assert.equal(horaValida('abc'), undefined)
  assert.equal(horaValida(undefined), undefined)
})

/* ---------------- de sempre ---------------- */

const nut = (kcal) => ({ kcal, prot: 0, carb: 0, gord: 0, fibra: 0, sodio: 0 })
const extra = (id, data, alimentoId, kcal, resto = {}) => ({
  id, data, refeicao: REFEICAO_EXTRA, extra: true, alimentoId, qtd: 1, medida: 'g', gramas: 100,
  alimentoNome: alimentoId, nutrientes: nut(kcal), ts: Number(id.replace(/\D/g, '')) || 1, atualizadoEm: 1, ...resto,
})

test('deSempre: junta os lancamentos iguais de dias diferentes e conta as vezes', () => {
  const regs = [
    extra('r1', '2026-12-01', 'acai', 500, { grupo: 'g1', grupoNome: 'acai + 1' }),
    extra('r2', '2026-12-01', 'granola', 120, { grupo: 'g1' }),
    extra('r3', '2026-12-05', 'acai', 500, { grupo: 'g2', grupoNome: 'acai + 1' }),
    extra('r4', '2026-12-05', 'granola', 120, { grupo: 'g2' }),
    extra('r5', '2026-12-06', 'pizza', 280),
  ]
  const r = deSempre(regs, '2026-11-01')
  assert.equal(r.length, 2)
  assert.equal(r[0].vezes, 2)
  assert.equal(r[0].ultima, '2026-12-05')
  assert.equal(r[0].kcal, 620)
  assert.deepEqual(r[0].itens.map(i => i.alimentoId), ['acai', 'granola'])
  assert.equal(r[1].vezes, 1)
  assert.equal(r[1].nome, 'pizza')
})

test('deSempre: quantidade diferente nao e o mesmo combo, e a ordem dos itens nao importa', () => {
  const regs = [
    extra('r1', '2026-12-01', 'acai', 500, { qtd: 1, medida: 'tigela 500 ml', grupo: 'a', grupoNome: 'x' }),
    extra('r2', '2026-12-01', 'leite', 60, { grupo: 'a' }),
    extra('r3', '2026-12-02', 'acai', 700, { qtd: 1, medida: 'tigela 700 ml', grupo: 'b', grupoNome: 'x' }),
    extra('r4', '2026-12-02', 'leite', 60, { grupo: 'b' }),
    // mesma coisa do dia 1, so que lancada na ordem inversa
    extra('r6', '2026-12-03', 'leite', 60, { grupo: 'c', grupoNome: 'x' }),
    extra('r7', '2026-12-03', 'acai', 500, { qtd: 1, medida: 'tigela 500 ml', grupo: 'c' }),
  ]
  const r = deSempre(regs, '2026-12-01')
  assert.equal(r.length, 2)
  assert.equal(r.find(c => c.itens.some(i => i.medida === 'tigela 500 ml')).vezes, 2)
})

test('deSempre: so olha o fora do plano e so dentro da janela', () => {
  const regs = [
    extra('r1', '2026-09-01', 'velho', 300),
    { ...extra('r2', '2026-12-02', 'arroz', 130), extra: undefined, refeicao: 'Almoço' },
    extra('r3', '2026-12-03', 'sorvete', 200),
  ]
  assert.deepEqual(deSempre(regs, '2026-11-01').map(c => c.itens[0].alimentoId), ['sorvete'])
  assert.deepEqual(deSempre([], '2026-11-01'), [])
})

test('deSempre: desempata pelo mais recente, respeita o limite e trata "so sei as calorias"', () => {
  const regs = [
    extra('r1', '2026-12-01', 'a', 100),
    extra('r2', '2026-12-04', 'b', 100),
    extra('r3', '2026-12-03', 'c', 100),
    extra('r4', '2026-12-02', 'rapido', 900, { alimentoNome: 'Festa da firma' }),
    extra('r5', '2026-12-06', 'rapido', 900, { alimentoNome: 'festa da firma' }),
  ]
  const r = deSempre(regs, '2026-12-01', 3)
  assert.equal(r.length, 3)
  assert.equal(r[0].itens[0].alimentoId, 'rapido', 'repetiu, vem primeiro')
  assert.equal(r[0].vezes, 2)
  assert.deepEqual(r.slice(1).map(c => c.itens[0].alimentoId), ['b', 'c'])
  assert.deepEqual(deSempre(regs, '2026-12-01', 0), [])
})
