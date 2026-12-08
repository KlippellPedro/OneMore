import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KCAL_POR_KG, gastoEstimado, metaPorRitmo, macrosPorObjetivo, metasDoObjetivo, previsao,
  alvoCoerente, avisoDoAlvo, quandoAproximado, pisoDeCalorias, ajustarPlanoAoObjetivo, RITMOS,
} from './objetivo.ts'
import { gerarPlano } from './escalar.ts'
import { sugerirMetas, macrosDosItens, diaBatido, FAIXA_KCAL } from './nutricao.ts'
import { ALIMENTOS_SEED } from '../../db/seedAlimentos.ts'

const alimentos = new Map(ALIMENTOS_SEED.map(a => [a.id, a]))

// o exemplo trabalhado do plano da dieta (docs/planos/2026-12-08-dieta.md, 6.2): homem, 28 anos, 180 cm, 85 kg, moderado
const hoje = new Date()
const nascimento28 = `${hoje.getFullYear() - 28}-01-01`
const HOMEM = { sexo: 'M', pesoKg: 85, alturaCm: 180, nascimento: nascimento28, atividade: 1.55, objetivo: 'cutting' }

test('gasto: TMB de Mifflin vezes a atividade; o gasto medido vale no lugar da formula', () => {
  const g = gastoEstimado(HOMEM)
  assert.equal(g.tmb, 1840)
  assert.equal(g.kcal, 2852)
  assert.equal(g.fonte, 'formula')
  const m = gastoEstimado({ ...HOMEM, gastoMedido: { kcal: 2650, em: '2026-12-01' } })
  assert.equal(m.kcal, 2650)
  assert.equal(m.fonte, 'medido')
  assert.equal(m.tmb, 1840)
  // gasto medido absurdo (0, negativo) cai na formula
  assert.equal(gastoEstimado({ ...HOMEM, gastoMedido: { kcal: 0, em: 'x' } }).fonte, 'formula')
})

test('exemplo do plano: perder 0,5 kg/semana -> 2.300 kcal, 187 g de proteina, 68 g de gordura, 235 g de carbo', () => {
  const g = gastoEstimado(HOMEM)
  const m = metaPorRitmo({ gasto: g.kcal, tmb: g.tmb, sexo: 'M', pesoKg: 85, objetivo: 'cutting', ritmoKgSemana: 0.5 })
  assert.equal(m.kcal, 2300)
  assert.equal(m.avisos.length, 0)
  assert.ok(Math.abs(m.ritmoKgSemana - 0.5) < 0.02)
  const mac = macrosPorObjetivo({ pesoKg: 85, pesoAlvo: 78, objetivo: 'cutting', kcal: m.kcal })
  assert.equal(mac.prot, 187)
  assert.equal(mac.gord, 68)
  assert.equal(mac.carb, 235)
  assert.equal(mac.fibra, 32)
  assert.equal(mac.agua, 3000)
  // 7 kg / 0,5 = 14 semanas
  assert.equal(previsao({ pesoKg: 85, pesoAlvo: 78, ritmoKgSemana: 0.5 }).semanas, 14)
})

test('deficit: 1 kg = 7.700 kcal, entao 0,5 kg por semana sao 550 por dia', () => {
  assert.equal(KCAL_POR_KG, 7700)
  const m = metaPorRitmo({ gasto: 3000, tmb: 1800, sexo: 'M', pesoKg: 100, objetivo: 'cutting', ritmoKgSemana: 0.5 })
  assert.equal(m.kcal, 2450)
  assert.equal(m.ajuste, -550)
})

test('travas da perda: 1% do peso por semana, deficit de 25% do gasto e o piso', () => {
  // 60 kg pedindo 1 kg/semana: o teto e 0,6 kg/semana
  const a = metaPorRitmo({ gasto: 2400, tmb: 1400, sexo: 'F', pesoKg: 60, objetivo: 'cutting', ritmoKgSemana: 1 })
  assert.ok(a.avisos.some(x => x.tipo === 'ritmo'))
  assert.ok(a.ritmoKgSemana <= 0.62, String(a.ritmoKgSemana))
  // 25% do gasto: gasto baixo com ritmo alto (peso alto pro 1% nao pegar antes)
  const b = metaPorRitmo({ gasto: 2000, tmb: 1000, sexo: 'F', pesoKg: 120, objetivo: 'cutting', ritmoKgSemana: 1 })
  assert.ok(b.avisos.some(x => x.tipo === 'deficit'))
  assert.ok(b.kcal >= 2000 * 0.75 - 50)
  // piso: nunca abaixo da TMB nem de 1.200 (mulher) / 1.500 (homem)
  const c = metaPorRitmo({ gasto: 1600, tmb: 1350, sexo: 'F', pesoKg: 70, objetivo: 'cutting', ritmoKgSemana: 0.7 })
  assert.ok(c.kcal >= 1350, String(c.kcal))
  assert.ok(c.avisos.some(x => x.tipo === 'piso'))
  assert.equal(pisoDeCalorias('M', 1300), 1500)
  assert.equal(pisoDeCalorias('F', 1300), 1300)
  assert.equal(pisoDeCalorias('F', 1000), 1200)
  // em todos os casos o resultado e multiplo de 50
  for (const x of [a, b, c]) assert.equal(x.kcal % 50, 0)
})

test('ganhar: superavit de no maximo 500 kcal, e o ritmo entregue acompanha', () => {
  const ok = metaPorRitmo({ gasto: 2800, tmb: 1800, sexo: 'M', pesoKg: 75, objetivo: 'bulking', ritmoKgSemana: 0.25 })
  assert.equal(ok.kcal, 3100)
  assert.equal(ok.avisos.length, 0)
  const alto = metaPorRitmo({ gasto: 2800, tmb: 1800, sexo: 'M', pesoKg: 75, objetivo: 'bulking', ritmoKgSemana: 1 })
  assert.equal(alto.kcal, 3300)
  assert.ok(alto.avisos.some(x => x.tipo === 'superavit'))
  assert.ok(alto.ritmoKgSemana < 0.5)
})

test('manter: o gasto arredondado, sem aviso', () => {
  const m = metaPorRitmo({ gasto: 2852, tmb: 1840, sexo: 'M', pesoKg: 85, objetivo: 'manutencao', ritmoKgSemana: 0 })
  assert.equal(m.kcal, 2850)
  assert.equal(m.ritmoKgSemana, 0)
})

test('proteina conta sobre o peso alvo quando o peso esta mais de 20% acima dele', () => {
  const muito = macrosPorObjetivo({ pesoKg: 120, pesoAlvo: 90, objetivo: 'cutting', kcal: 2400 })
  assert.equal(muito.prot, Math.round(90 * 2.2))
  const pouco = macrosPorObjetivo({ pesoKg: 100, pesoAlvo: 90, objetivo: 'cutting', kcal: 2400 })
  assert.equal(pouco.prot, 220)
  // ganhar e manter usam 2,0 g/kg, e gordura tem piso de 20% das calorias
  assert.equal(macrosPorObjetivo({ pesoKg: 80, objetivo: 'bulking', kcal: 3000 }).prot, 160)
  const baixa = macrosPorObjetivo({ pesoKg: 50, objetivo: 'manutencao', kcal: 3000 })
  assert.ok(baixa.gord >= Math.round(3000 * 0.2 / 9))
})

test('sem ritmo, as metas sao identicas as da conta antiga (quem nao abre o assistente nao ve nada mudar)', () => {
  for (const objetivo of ['cutting', 'manutencao', 'bulking']) {
    for (const base of [HOMEM, { sexo: 'F', pesoKg: 62, alturaCm: 165, idade: 31, atividade: 1.375 }]) {
      const p = { ...base, objetivo }
      const antiga = sugerirMetas(p)
      const nova = metasDoObjetivo(p)
      for (const k of ['kcal', 'prot', 'carb', 'gord', 'fibra', 'sodio', 'gasto', 'tmb']) assert.equal(nova[k], antiga[k], `${objetivo} ${k}`)
      assert.equal(nova.ritmoKgSemana, null)
      assert.deepEqual(nova.avisos, [])
    }
  }
})

test('com ritmo, metasDoObjetivo junta gasto, meta, macros e avisos; peso alvo entra na proteina', () => {
  const m = metasDoObjetivo({ ...HOMEM, pesoAlvo: 78, ritmoKgSemana: 0.5 })
  assert.equal(m.kcal, 2300)
  assert.equal(m.prot, 187)
  assert.equal(m.carb, 235)
  assert.equal(m.fonteGasto, 'formula')
  assert.ok(m.ritmoKgSemana > 0.49 && m.ritmoKgSemana < 0.52)
  // gasto medido muda a conta sem ritmo tambem
  const medido = metasDoObjetivo({ ...HOMEM, gastoMedido: { kcal: 2650, em: '2026-12-01' } })
  assert.equal(medido.fonteGasto, 'medido')
  assert.equal(medido.gasto, 2650)
})

test('previsao: semanas cheias, texto aproximado e nada quando nao ha o que prever', () => {
  const p = previsao({ pesoKg: 85, pesoAlvo: 78, ritmoKgSemana: 0.5, hoje: new Date(2026, 11, 8) })
  assert.equal(p.semanas, 14)
  // 8/12 + 14 semanas = 16/3: meados de marco
  assert.equal(p.texto, '~14 semanas (em meados de março)')
  assert.equal(previsao({ pesoKg: 80, pesoAlvo: 80, ritmoKgSemana: 0.5 }), null)
  assert.equal(previsao({ pesoKg: 80, ritmoKgSemana: 0.5 }), null)
  assert.equal(previsao({ pesoKg: 80, pesoAlvo: 75, ritmoKgSemana: 0 }), null)
  // ganhar tambem
  assert.equal(previsao({ pesoKg: 70, pesoAlvo: 73, ritmoKgSemana: 0.25 }).semanas, 12)
  assert.equal(previsao({ pesoKg: 80, pesoAlvo: 79.5, ritmoKgSemana: 0.5, hoje: new Date(2026, 0, 1) }).texto, '~1 semana (no começo de janeiro)')
  assert.equal(quandoAproximado(new Date(2026, 2, 5)), 'no começo de março')
  assert.equal(quandoAproximado(new Date(2026, 2, 25)), 'no fim de março')
})

test('peso alvo: coerente com o objetivo, e aviso de IMC abaixo de 18,5 (sem proibir)', () => {
  assert.equal(alvoCoerente('cutting', 85, 78), true)
  assert.equal(alvoCoerente('cutting', 85, 90), false)
  assert.equal(alvoCoerente('bulking', 70, 75), true)
  assert.equal(alvoCoerente('bulking', 70, 65), false)
  assert.equal(alvoCoerente('manutencao', 70, 70), true)
  assert.equal(avisoDoAlvo(78, 180), null)
  const baixo = avisoDoAlvo(54, 180)
  assert.equal(baixo.tipo, 'alvo')
  assert.match(baixo.texto, /18,5/)
  assert.equal(avisoDoAlvo(0, 180), null)
})

test('ritmos oferecidos: perder ate 1 kg, ganhar ate 0,4 kg por semana', () => {
  assert.deepEqual(RITMOS.cutting.map(r => r.kg), [0.25, 0.5, 0.75, 1])
  assert.deepEqual(RITMOS.bulking.map(r => r.kg), [0.1, 0.25, 0.4])
})

test('ajustar o plano: o dia fecha nas metas novas, cada refeicao mantem a fatia e as opcoes vao junto', () => {
  const antes = { metaKcal: 3000, metaProt: 150, metaCarb: 400, metaGord: 80 }
  const gerado = gerarPlano(antes, alimentos)
  const refeicoes = gerado.refeicoes.map(r => ({ nome: r.nome, horario: r.horario, itens: r.itens }))
  // uma opcao igual ao padrao do almoco, pra ver que ela e escalada tambem
  const almoco = refeicoes.find(r => /almo/i.test(r.nome))
  almoco.opcoes = [{ id: 'o1', nome: 'Outra', itens: almoco.itens.map(i => ({ ...i })), origem: 'minha', criadoEm: 1 }]
  almoco.modo = 'alternar'

  const metas = { kcal: 2300, prot: 187 }
  const depois = ajustarPlanoAoObjetivo(refeicoes, metas, alimentos)
  const soma = (rs) => rs.reduce((t, r) => t + macrosDosItens(r.itens, alimentos).kcal, 0)
  const totalAntes = soma(refeicoes)
  const totalDepois = soma(depois)
  assert.ok(Math.abs(totalDepois - 2300) / 2300 < 0.06, `depois: ${Math.round(totalDepois)}`)
  assert.ok(totalDepois < totalAntes)
  // a proteina fica perto da meta (o cardapio tem proteina no pao e no arroz tambem, entao e aproximado)
  const protDe = (rs) => rs.reduce((tt, r) => tt + macrosDosItens(r.itens, alimentos).prot, 0)
  assert.ok(Math.abs(protDe(depois) - 187) / 187 < 0.2, `proteina: ${Math.round(protDe(depois))}`)
  // a fatia de cada refeicao se mantem (dentro de 8 pontos percentuais)
  refeicoes.forEach((r, i) => {
    const fa = macrosDosItens(r.itens, alimentos).kcal / totalAntes
    const fd = macrosDosItens(depois[i].itens, alimentos).kcal / totalDepois
    assert.ok(Math.abs(fa - fd) < 0.08, `${r.nome}: ${fa.toFixed(2)} -> ${fd.toFixed(2)}`)
  })
  // as opcoes e o modo seguem, com o mesmo id, e do tamanho do novo padrao
  const novoAlmoco = depois.find(r => /almo/i.test(r.nome))
  assert.equal(novoAlmoco.modo, 'alternar')
  assert.equal(novoAlmoco.opcoes.length, 1)
  assert.equal(novoAlmoco.opcoes[0].id, 'o1')
  const kPadrao = macrosDosItens(novoAlmoco.itens, alimentos).kcal
  const kOpcao = macrosDosItens(novoAlmoco.opcoes[0].itens, alimentos).kcal
  assert.ok(Math.abs(kPadrao - kOpcao) / kPadrao < 0.05)
  // alimentos e horarios nao mudam
  depois.forEach((r, i) => {
    assert.equal(r.horario, refeicoes[i].horario)
    assert.deepEqual(r.itens.map(x => x.alimentoId), refeicoes[i].itens.map(x => x.alimentoId))
  })
  // sem nada no plano, nada muda
  assert.deepEqual(ajustarPlanoAoObjetivo([], metas, alimentos), [])
  const vazio = [{ nome: 'Ceia', horario: '22:00', itens: [] }]
  assert.deepEqual(ajustarPlanoAoObjetivo(vazio, metas, alimentos), vazio)
})

test('dia na regua por objetivo: perder aceita menos, ganhar aceita mais, manter fica em 10%; proteina >= 90%', () => {
  const dia = (kcal, prot = 140) => ({ kcal, prot, carb: 0, gord: 0, fibra: 0, sodio: 0 })
  const meta = { metaKcal: 2000, metaProt: 140 }
  // 1.750 kcal (87,5%): perder e manter-ish... perder bate, manter nao, ganhar nao
  assert.equal(diaBatido(dia(1750), { ...meta, objetivo: 'cutting' }).kcalOk, true)
  assert.equal(diaBatido(dia(1750), { ...meta, objetivo: 'manutencao' }).kcalOk, false)
  assert.equal(diaBatido(dia(1750), { ...meta, objetivo: 'bulking' }).kcalOk, false)
  // 2.250 kcal (112,5%): so ganhar bate
  assert.equal(diaBatido(dia(2250), { ...meta, objetivo: 'bulking' }).kcalOk, true)
  assert.equal(diaBatido(dia(2250), { ...meta, objetivo: 'cutting' }).kcalOk, false)
  assert.equal(diaBatido(dia(2250), { ...meta, objetivo: 'manutencao' }).kcalOk, false)
  // sem objetivo no perfil: como sempre foi (+-10%)
  assert.equal(diaBatido(dia(2150), meta).kcalOk, true)
  assert.equal(diaBatido(dia(2250), meta).kcalOk, false)
  // proteina abaixo de 90% nao bate em objetivo nenhum
  assert.equal(diaBatido(dia(2000, 100), { ...meta, objetivo: 'cutting' }).protOk, false)
  assert.deepEqual(Object.keys(FAIXA_KCAL).sort(), ['bulking', 'cutting', 'manutencao'])
})
