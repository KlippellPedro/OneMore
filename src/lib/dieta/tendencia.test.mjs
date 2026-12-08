import test from 'node:test'
import assert from 'node:assert/strict'
import {
  tendenciaDoPeso, ritmoReal, gastoMedido, checkinSemanal, proximoPasso, diasEntre, ALFA,
} from './tendencia.ts'
import { maisDias } from '../social/cartao.ts'

const INICIO = '2026-10-01'
const dia = n => maisDias(INICIO, n)

/** Serie sintetica: perde `kgSemana` por semana comendo `kcal`, pesando todo dia com um ruido de agua. */
function serie(dias, { inicio = 85, kgSemana = 0.5, ruido = 0.35 } = {}) {
  return Array.from({ length: dias }, (_, d) => ({
    data: dia(d),
    peso: inicio - (kgSemana / 7) * d + Math.sin(d * 2.1) * ruido,
  }))
}
const diasDeKcal = (n, kcal = 2300, confiavel = true) => Array.from({ length: n }, (_, d) => ({ data: dia(d), kcal, confiavel }))

test('tendencia: um ponto por dia, comeca no primeiro peso e interpola os dias sem pesagem', () => {
  const s = tendenciaDoPeso([{ data: '2026-12-01', peso: 80 }, { data: '2026-12-04', peso: 79 }])
  assert.equal(s.length, 4)
  assert.equal(s[0].tendencia, 80)
  assert.equal(s[0].peso, 80)
  assert.equal(s[1].peso, undefined)
  assert.equal(s[3].peso, 79)
  // anda na direcao do peso, mas devagar
  assert.ok(s[3].tendencia < 80 && s[3].tendencia > 79.5)
})

test('tendencia: um dia de balanca alta (agua) mexe pouco na curva', () => {
  const base = serie(30, { kgSemana: 0 })
  const com = base.map((p, i) => (i === 29 ? { ...p, peso: p.peso + 2 } : p))
  const a = tendenciaDoPeso(base).at(-1).tendencia
  const b = tendenciaDoPeso(com).at(-1).tendencia
  assert.ok(Math.abs(b - a) <= 2 * ALFA + 1e-9, `mexeu ${b - a}`)
})

test('tendencia: duas pesagens no dia viram a media; peso impossivel e ignorado', () => {
  const s = tendenciaDoPeso([
    { data: '2026-12-01', peso: 80 }, { data: '2026-12-01', peso: 82 }, { data: '2026-12-02', peso: 0 }, { data: '2026-12-03', peso: 81 },
  ])
  assert.equal(s[0].peso, 81)
  assert.equal(s.length, 3)
  assert.deepEqual(tendenciaDoPeso([]), [])
})

test('ritmo real: serie que perde 0,5 kg/sem da perto de -0,5', () => {
  const r = ritmoReal(tendenciaDoPeso(serie(60)))
  assert.ok(r)
  assert.ok(Math.abs(r.kgSemana + 0.5) < 0.1, `ritmo ${r.kgSemana}`)
})

test('ritmo real: pouco dado nao vira numero', () => {
  assert.equal(ritmoReal(tendenciaDoPeso(serie(6))), null)
  assert.equal(ritmoReal(tendenciaDoPeso([{ data: dia(0), peso: 80 }])), null)
  // 4 pesagens espalhadas num intervalo curto
  assert.equal(ritmoReal(tendenciaDoPeso(serie(9))), null)
})

test('gasto medido: perde 0,5 kg/sem comendo 2.300 -> 2.850 (aceite do plano)', () => {
  const t = tendenciaDoPeso(serie(70))
  const dias = diasDeKcal(70)
  const g = gastoMedido({ serie: t, dias, formula: 2850 })
  assert.equal(g.status, 'ok')
  assert.ok(Math.abs(g.kcal - 2850) <= 50, `gasto ${g.kcal}`)
  assert.equal(g.confianca, 1)
})

test('gasto medido: peso parado comendo 2.500 -> gasto ~2.500', () => {
  const g = gastoMedido({ serie: tendenciaDoPeso(serie(70, { kgSemana: 0 })), dias: diasDeKcal(70, 2500) })
  assert.equal(g.status, 'ok')
  assert.ok(Math.abs(g.kcal - 2500) <= 50, `gasto ${g.kcal}`)
})

test('gasto medido: com 9 dias, "juntando dados" e diz quanto falta', () => {
  const g = gastoMedido({ serie: tendenciaDoPeso(serie(9)), dias: diasDeKcal(9) })
  assert.equal(g.status, 'juntando')
  assert.equal(g.confiaveis, 9)
  assert.equal(g.faltamDias, 5)
})

test('gasto medido: dia nao confiavel nao entra, e poucos confiaveis seguram o resultado', () => {
  const dias = diasDeKcal(40).map((d, i) => ({ ...d, confiavel: i % 2 === 0 })) // 14 dentro da janela de 28
  const g = gastoMedido({ serie: tendenciaDoPeso(serie(40)), dias })
  assert.equal(g.status, 'ok')
  assert.equal(g.confiaveis, 14)
  assert.equal(g.confianca, 0.5)
  const g2 = gastoMedido({ serie: tendenciaDoPeso(serie(40)), dias: diasDeKcal(40).map((d, i) => ({ ...d, confiavel: i % 3 === 0 })) })
  assert.equal(g2.status, 'juntando')
})

test('gasto medido: a confianca mistura com a formula (peso = dias / 28)', () => {
  const dias = diasDeKcal(40).map((d, i) => ({ ...d, confiavel: i % 2 === 0 }))
  const g = gastoMedido({ serie: tendenciaDoPeso(serie(40)), dias, formula: 3000 })
  assert.equal(g.status, 'ok')
  assert.equal(g.mistura, Math.round(3000 * 0.5 + g.kcal * 0.5))
})

test('gasto medido: poucas pesagens na janela seguram o resultado', () => {
  const poucas = serie(70).filter((_, i) => i % 7 === 0 || i < 40)
  const g = gastoMedido({ serie: tendenciaDoPeso(poucas), dias: diasDeKcal(70) })
  // 6 pesagens na janela de 28 dias: o minimo, entao passa; com 4 nao passa
  assert.ok(['ok', 'juntando'].includes(g.status))
  const duas = serie(70).filter((_, i) => i === 0 || i === 69 || i === 50)
  assert.equal(gastoMedido({ serie: tendenciaDoPeso(duas), dias: diasDeKcal(70) }).status, 'juntando')
})

test('gasto medido: resultado fora do que um corpo gasta nao e aceito', () => {
  // diario com 9.000 kcal/dia e peso parado: o diario esta errado
  assert.equal(gastoMedido({ serie: tendenciaDoPeso(serie(70, { kgSemana: 0 })), dias: diasDeKcal(70, 9000) }).status, 'juntando')
})

const BASE = {
  hoje: dia(69), objetivo: 'cutting', ritmoKgSemana: 0.5, metaKcal: 2300, diasRegistrados: 6,
  sexo: 'M', pesoKg: 80, tmb: 1800, gastoFormula: 2850,
}
function entradaCheckin(sobre = {}) {
  const pesagens = serie(70)
  const s = tendenciaDoPeso(pesagens)
  return { ...BASE, pesagens, serie: s, gasto: gastoMedido({ serie: s, dias: diasDeKcal(70, 2300), formula: 2850 }), ...sobre }
}

test('check-in: sem pesagem na semana nao ha o que mostrar', () => {
  const e = entradaCheckin()
  assert.equal(checkinSemanal({ ...e, pesagens: e.pesagens.filter(p => diasEntre(p.data, BASE.hoje) > 6) }), null)
})

test('check-in: peso medio contra o da semana anterior e ritmo real', () => {
  const c = checkinSemanal(entradaCheckin())
  assert.ok(c)
  assert.ok(c.anterior > c.pesoMedio)
  assert.ok(Math.abs(c.delta + 0.5) < 0.3, `delta ${c.delta}`)
  assert.ok(Math.abs(c.ritmoReal + 0.5) < 0.1)
  assert.equal(c.ritmoAlvo, -0.5)
})

test('check-in: no caminho -> manter', () => {
  // come 2.300 e o gasto medido e 2.850: a meta ideal pra 0,5 kg/sem e 2.300
  const c = checkinSemanal(entradaCheckin())
  assert.equal(c.sugestao.tipo, 'manter')
})

test('check-in: gasto menor que a formula -> propoe ajuste de no maximo 150 kcal', () => {
  // come 2.100 e perde 0,5 kg/sem: o gasto e 2.650, a meta ideal 2.100, e hoje a meta e 2.300
  const e = entradaCheckin()
  const gasto = gastoMedido({ serie: e.serie, dias: diasDeKcal(70, 2100), formula: 2850 })
  const c = checkinSemanal({ ...e, gasto })
  assert.equal(c.sugestao.tipo, 'ajustar')
  assert.equal(c.sugestao.mudanca, -150)
  assert.equal(c.sugestao.novaMeta, 2150)
  assert.match(c.sugestao.motivo, /2\.650/)
})

test('check-in: nunca propoe meta abaixo do piso', () => {
  const e = entradaCheckin({ metaKcal: 1550, tmb: 1500, pesoKg: 60 })
  const gasto = gastoMedido({ serie: e.serie, dias: diasDeKcal(70, 1500), formula: 1900 })
  const c = checkinSemanal({ ...e, gasto, gastoFormula: 1900, tmb: 1500, sexo: 'M' })
  // piso de homem = 1.500: a meta ideal nao desce de la, e a proposta nao passa dele
  if (c.sugestao.tipo === 'ajustar') assert.ok(c.sugestao.novaMeta >= 1500)
})

test('check-in: pouco registro -> nao ajusta; gasto juntando -> mantem e diz por que', () => {
  const e = entradaCheckin()
  const pouco = checkinSemanal({ ...e, diasRegistrados: 3 })
  assert.equal(pouco.sugestao.tipo, 'manter')
  assert.match(pouco.sugestao.motivo, /3 de 7/)
  const curto = serie(12)
  const s = tendenciaDoPeso(curto)
  const j = checkinSemanal({ ...e, hoje: dia(11), pesagens: curto, serie: s, gasto: gastoMedido({ serie: s, dias: diasDeKcal(12) }) })
  assert.equal(j.sugestao.tipo, 'juntando')
  assert.match(j.sugestao.motivo, /Juntando dados/)
})

const DICA = {
  hora: 10, objetivo: 'cutting', kcal: 800, prot: 60, metaKcal: 2000, metaProt: 150, aguaMl: 1500, metaAguaMl: 2500,
  pendentes: [{ nome: 'Jantar', kcal: 600, proteina: { alimento: 'Frango', protPor100g: 30 } }],
}

test('proximo passo: de manha, tudo em ordem -> nenhuma dica', () => {
  assert.equal(proximoPasso(DICA), null)
})

test('proximo passo: proteina abaixo de 60% depois das 16h diz quantos gramas fecham', () => {
  const d = proximoPasso({ ...DICA, hora: 17 })
  assert.equal(d.id, 'proteina')
  // faltam 90 g de proteina; frango 30 g por 100 g: 300 g
  assert.match(d.texto, /90 g de proteína/)
  assert.match(d.texto, /300 g de frango/)
})

test('proximo passo: acima da meta e com refeicao leve guardada oferece trocar', () => {
  const d = proximoPasso({
    ...DICA, kcal: 2100,
    pendentes: [{ nome: 'Jantar', kcal: 700, maisLeve: { opcao: 'Omelete com salada', economiaKcal: 220 } }],
  })
  assert.equal(d.id, 'leve')
  assert.deepEqual(d.acao, { tipo: 'trocar', refeicao: 'Jantar', rotulo: 'Trocar' })
  assert.match(d.texto, /−220 kcal/)
})

test('proximo passo: ganhando massa e faltando muito a noite sugere o reforco; quem corta nao', () => {
  const base = { ...DICA, hora: 19, prot: 140, kcal: 2000, metaKcal: 3000, pendentes: [] }
  assert.equal(proximoPasso({ ...base, objetivo: 'bulking' }).id, 'reforco')
  assert.equal(proximoPasso({ ...base, objetivo: 'cutting' }), null)
})

test('proximo passo: agua abaixo de 50% depois das 15h', () => {
  const d = proximoPasso({ ...DICA, hora: 16, prot: 150, aguaMl: 900 })
  assert.equal(d.id, 'agua')
  assert.deepEqual(d.acao, { tipo: 'agua', ml: 250, rotulo: '+250 ml' })
  assert.equal(proximoPasso({ ...DICA, hora: 14, prot: 150, aguaMl: 900 }), null)
})

test('proximo passo: so uma dica por vez, na ordem das regras', () => {
  const d = proximoPasso({ ...DICA, hora: 17, aguaMl: 200 })
  assert.equal(d.id, 'proteina')
})
