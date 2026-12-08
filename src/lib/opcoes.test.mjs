import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REFEICAO_EXTRA, ALVO_DIA, idDaMarca, marcaDaRefeicao, pendentesDaRefeicao, refeicaoResolvida,
  foraDasRefeicoes, agruparLancamentos, horaValida,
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
