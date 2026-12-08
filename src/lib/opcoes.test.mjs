import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REFEICAO_EXTRA, ALVO_DIA, idDaMarca, marcaDaRefeicao, pendentesDaRefeicao, refeicaoResolvida,
  foraDasRefeicoes, agruparLancamentos, horaValida, deSempre,
  diasDesde2020, diaDaSemana, opcaoDoDia, comDiaDaOpcao, novaOpcao, formaDaRefeicao, OPCAO_PADRAO,
  pendentesDoDia, proximaRefeicao,
} from './opcoes.ts'
import { macrosDosItens, diferenca } from './nutricao.ts'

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

/* ---------- opcoes da refeicao: qual vale hoje ---------- */

const opc = (id, extra = {}) => ({ id, nome: 'Opção ' + id, itens: [item('x' + id)], origem: 'minha', criadoEm: 1, ...extra })

test('diasDesde2020 e diaDaSemana: datas conhecidas, em UTC', () => {
  assert.equal(diasDesde2020('2020-01-01'), 0)
  assert.equal(diasDesde2020('2020-03-01'), 60, '2020 e bissexto: jan 31 + fev 29')
  assert.equal(diasDesde2020('2021-01-01'), 366)
  assert.equal(diaDaSemana('2020-01-01'), 3, 'quarta')
  assert.equal(diaDaSemana('2026-12-06'), 0, 'domingo')
  assert.equal(diaDaSemana('2026-12-08'), 2, 'terca')
})

test('opcaoDoDia: sem opcoes ou no modo padrao, e sempre o padrao', () => {
  const padrao = [item('arroz')]
  assert.deepEqual(opcaoDoDia({ itens: padrao }, '2026-12-08'), { opcao: null, itens: padrao })
  assert.equal(opcaoDoDia({ itens: padrao, opcoes: [opc('a')], modo: 'padrao' }, '2026-12-08').opcao, null)
  assert.equal(opcaoDoDia({ itens: padrao, opcoes: [opc('a')] }, '2026-12-08').opcao, null, 'modo ausente = padrao')
  assert.equal(opcaoDoDia({ itens: padrao, opcoes: [], modo: 'alternar' }, '2026-12-08').opcao, null)
})

test('opcaoDoDia alternar: rodizio com o padrao contando como uma das formas, e dois dias seguidos nunca repetem', () => {
  const r = { itens: [item('padrao')], opcoes: [opc('a'), opc('b')], modo: 'alternar' }
  const dias = Array.from({ length: 9 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
  const ids = dias.map(d => opcaoDoDia(r, d).opcao?.id ?? 'padrao')
  for (let i = 1; i < ids.length; i++) assert.notEqual(ids[i], ids[i - 1], `${dias[i]} repetiu o dia anterior`)
  assert.deepEqual(ids.slice(0, 3), ids.slice(3, 6), 'periodo de 3 (padrao + 2 opcoes)')
  assert.deepEqual([...new Set(ids)].sort(), ['a', 'b', 'padrao'])
  // a mesma data da sempre a mesma resposta
  assert.deepEqual(opcaoDoDia(r, '2026-12-05'), opcaoDoDia(r, '2026-12-05'))
})

test('opcaoDoDia dias: a opcao marcada pro dia da semana, e o resto do padrao', () => {
  const r = { itens: [item('padrao')], opcoes: [opc('ter', { dias: [2] }), opc('fim', { dias: [0, 6] })], modo: 'dias' }
  assert.equal(opcaoDoDia(r, '2026-12-08').opcao.id, 'ter')     // terca
  assert.equal(opcaoDoDia(r, '2026-12-06').opcao.id, 'fim')     // domingo
  assert.equal(opcaoDoDia(r, '2026-12-12').opcao.id, 'fim')     // sabado
  assert.equal(opcaoDoDia(r, '2026-12-09').opcao, null)          // quarta: padrao
  assert.deepEqual(opcaoDoDia(r, '2026-12-09').itens, r.itens)
  assert.deepEqual(opcaoDoDia(r, '2026-12-08').itens, r.opcoes[0].itens)
})

test('comDiaDaOpcao: o mesmo dia nao fica em duas opcoes e dia vazio some do objeto', () => {
  const base = [opc('a', { dias: [1, 2] }), opc('b'), opc('c', { dias: [2] })]
  const r = comDiaDaOpcao(base, 'b', 2, true)
  assert.deepEqual(r.map(o => o.dias), [[1], [2], undefined], 'terca saiu de a e c, e foi pra b')
  assert.ok(!('dias' in r[2]), 'sem dias nao deixa campo vazio')
  const sem = comDiaDaOpcao(r, 'b', 2, false)
  assert.ok(!('dias' in sem[1]))
  assert.deepEqual(comDiaDaOpcao(base, 'b', 5, true)[1].dias, [5])
  assert.deepEqual(comDiaDaOpcao(base, 'a', 4, true)[0].dias, [1, 2, 4], 'fica em ordem')
  assert.deepEqual(base[0].dias, [1, 2], 'nao mexe no original')
})

test('novaOpcao: copia os itens, apara o nome e nao fica sem nome', () => {
  const itens = [item('arroz')]
  const o = novaOpcao('  Macarrão com carne  ', itens, 'sugestao', 'o1', 99)
  assert.equal(o.nome, 'Macarrão com carne')
  assert.equal(o.origem, 'sugestao')
  assert.equal(o.criadoEm, 99)
  o.itens[0].gramas = 1
  assert.equal(itens[0].gramas, 100)
  assert.equal(novaOpcao('   ', itens, 'minha', 'o2', 1).nome, 'Opção')
  assert.equal(novaOpcao('x'.repeat(100), itens, 'minha', 'o3', 1).nome.length, 60)
})

test('formaDaRefeicao: o que ja foi lancado hoje manda sobre o rodizio', () => {
  const r = { itens: [item('padrao')], opcoes: [opc('a'), opc('b')], modo: 'alternar' }
  const dia = '2026-12-08'
  const doRodizio = opcaoDoDia(r, dia).opcao?.id ?? 'padrao'
  // sem lancamento: vale o rodizio
  const sem = formaDaRefeicao(r, [], dia)
  assert.equal(sem.escolhida, false)
  assert.equal(sem.opcao?.id ?? 'padrao', doRodizio)
  // lancou a opcao b: vale b, seja qual for o rodizio
  const comB = formaDaRefeicao(r, [{ opcaoId: 'b', ts: 5 }], dia)
  assert.equal(comB.opcao.id, 'b')
  assert.equal(comB.escolhida, true)
  assert.deepEqual(comB.itens, r.opcoes[1].itens)
  // lancou o padrao (refeicao com opcoes): vale o padrao, mesmo que o rodizio dissesse outra coisa
  const comPadrao = formaDaRefeicao(r, [{ opcaoId: OPCAO_PADRAO, ts: 5 }], dia)
  assert.equal(comPadrao.opcao, null)
  assert.equal(comPadrao.escolhida, true)
  assert.deepEqual(comPadrao.itens, r.itens)
})

test('formaDaRefeicao: o ultimo lancamento manda, e lancamento avulso (sem opcaoId) nao decide nada', () => {
  const r = { itens: [item('padrao')], opcoes: [opc('a'), opc('b')], modo: 'padrao' }
  const regs = [{ opcaoId: 'a', ts: 1 }, { ts: 2 }, { opcaoId: 'b', ts: 3 }, { ts: 4 }]
  assert.equal(formaDaRefeicao(r, regs, '2026-12-08').opcao.id, 'b')
  assert.equal(formaDaRefeicao(r, [{ ts: 9 }], '2026-12-08').escolhida, false)
})

test('formaDaRefeicao: opcao que nao esta mais no plano nao deixa nada pendente; refeicao sem opcoes ignora o opcaoId', () => {
  const r = { itens: [item('padrao')], opcoes: [opc('a')], modo: 'padrao' }
  const sumida = formaDaRefeicao(r, [{ opcaoId: 'apagada', ts: 1 }], '2026-12-08')
  assert.deepEqual(sumida, { opcao: null, itens: [], escolhida: true })
  const semOpcoes = formaDaRefeicao({ itens: r.itens }, [{ opcaoId: 'a', ts: 1 }], '2026-12-08')
  assert.deepEqual(semOpcoes, { opcao: null, itens: r.itens, escolhida: false })
})

test('macrosDosItens soma por grama e conta zero o alimento que saiu do catalogo', () => {
  const mapa = new Map([['a', { id: 'a', kcal: 200, prot: 10, carb: 20, gord: 5, fibra: 2 }]])
  const m = macrosDosItens([item('a', 50), item('a', 150), item('sumiu', 80)], mapa)
  assert.equal(m.kcal, 400)
  assert.equal(m.prot, 20)
  assert.equal(m.carb, 40)
  assert.equal(macrosDosItens([], mapa).kcal, 0)
})

test('diferenca: sinal e arredondamento, e "igual" quando nao muda', () => {
  assert.equal(diferenca(520, 500), '+20')
  assert.equal(diferenca(465, 500), '−35')
  assert.equal(diferenca(500.4, 500), 'igual')
  assert.equal(diferenca(499.6, 500), 'igual')
})

const plano = (nome, horario, itens, extra = {}) => ({ nome, horario, itens, ...extra })

test('pendentesDoDia: so o que nao foi comido, pulado nem trocado', () => {
  const planos = [
    plano('Café da manhã', '07:00', [item('a')]),
    plano('Almoço', '12:30', [item('b')]),
    plano('Lanche', '16:00', [item('c')]),
    plano('Janta', '20:00', [item('d')]),
    plano('Vazia', '22:00', []),
  ]
  const registros = [reg('1', 'Cafe da manha', 'a')]
  const marcas = [marca('Almoço', 'pulada'), marca('Lanche', 'trocada')]
  const p = pendentesDoDia(planos, registros, marcas, '2026-12-08')
  assert.deepEqual(p.map(x => x.plano.nome), ['Janta'])
  assert.deepEqual(p[0].faltam.map(i => i.alimentoId), ['d'])
})

test('pendentesDoDia: refeicao comida so em parte continua pendente, com o que falta', () => {
  const planos = [plano('Almoço', '12:30', [item('b'), item('c')])]
  const p = pendentesDoDia(planos, [reg('1', 'Almoço', 'b')], [], '2026-12-08')
  assert.deepEqual(p[0].faltam.map(i => i.alimentoId), ['c'])
})

test('pendentesDoDia: usa a forma do dia (rodizio) e nao so o padrao', () => {
  const opcao = { id: 'o1', nome: 'Macarrão', itens: [item('m')], origem: 'minha', criadoEm: 1 }
  const planos = [plano('Almoço', '12:30', [item('b')], { opcoes: [opcao], modo: 'dias' })]
  // 2026-12-08 e terca (2): a opcao e a de terca
  const com = [{ ...planos[0], opcoes: [{ ...opcao, dias: [2] }] }]
  const p = pendentesDoDia(com, [], [], '2026-12-08')
  assert.deepEqual(p[0].faltam.map(i => i.alimentoId), ['m'])
  assert.equal(p[0].forma.opcao?.id, 'o1')
})

test('proximaRefeicao: a mais perto do horario, preferindo as que ainda vem', () => {
  const pend = [{ horario: '07:00' }, { horario: '12:30' }, { horario: '20:00' }]
  const as = (h, m) => new Date(2026, 11, 8, h, m)
  assert.equal(proximaRefeicao(pend, as(11, 50)).horario, '12:30')
  assert.equal(proximaRefeicao(pend, as(6, 0)).horario, '07:00')
  // 20:30: a janta comecou ha 30 min e ainda vale; a do almoco ja passou
  assert.equal(proximaRefeicao(pend, as(20, 30)).horario, '20:00')
  // so sobraram as que ja passaram ha muito: a mais recente
  assert.equal(proximaRefeicao([{ horario: '07:00' }, { horario: '12:30' }], as(22, 0)).horario, '12:30')
  assert.equal(proximaRefeicao([], as(12, 0)), null)
})
