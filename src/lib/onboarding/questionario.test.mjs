import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deveMostrarQuestionario, dadosInvalidos, atividadeDe, aguaDe, programaPara, marcadoresDosPresets,
  planejar, DIAS_DE_TREINO, LIMITES,
} from './questionario.ts'
import { PROGRAMAS } from '../../db/programas.ts'

const vazio = { marca: null, rotinas: 0, planos: 0, sessoes: 0, perfilMexido: false }

const resp = (extra = {}) => ({
  nome: 'Ana', sexo: 'F', idade: 28, alturaCm: 165, pesoKg: 62, objetivo: 'cutting',
  dias: 4, local: 'academia', nivel: 'intermediario', diaADia: 'moderado', restricoes: [], ...extra,
})

/* ---- quando aparece ---- */

test('aparelho novo, sem nada, pergunta', () => {
  assert.equal(deveMostrarQuestionario(vazio), true)
})

test('quem ja tem treino, dieta, sessao ou perfil editado nunca e perguntado', () => {
  for (const mudanca of [{ rotinas: 1 }, { planos: 1 }, { sessoes: 1 }, { perfilMexido: true }]) {
    assert.equal(deveMostrarQuestionario({ ...vazio, ...mudanca }), false, JSON.stringify(mudanca))
  }
})

test('marca feito, pulado ou existente cala a pergunta, mesmo com o aparelho vazio', () => {
  for (const marca of ['feito', 'pulado', 'existente']) {
    assert.equal(deveMostrarQuestionario({ ...vazio, marca }), false, marca)
  }
})

test('refazer: pergunta mesmo com o perfil zerado, mas nunca por cima de treino ou dieta', () => {
  assert.equal(deveMostrarQuestionario({ ...vazio, marca: 'refazer', perfilMexido: true, sessoes: 3 }), true)
  assert.equal(deveMostrarQuestionario({ ...vazio, marca: 'refazer', rotinas: 2 }), false)
  assert.equal(deveMostrarQuestionario({ ...vazio, marca: 'refazer', planos: 1 }), false)
})

/* ---- validacao ---- */

test('dadosInvalidos aponta o primeiro campo fora da faixa', () => {
  assert.equal(dadosInvalidos({ idade: 28, alturaCm: 165, pesoKg: 62 }), null)
  assert.match(dadosInvalidos({ idade: 8, alturaCm: 165, pesoKg: 62 }), /idade/)
  assert.match(dadosInvalidos({ idade: 28, alturaCm: 16, pesoKg: 62 }), /altura/)
  assert.match(dadosInvalidos({ idade: 28, alturaCm: 165, pesoKg: 620 }), /peso/)
  assert.match(dadosInvalidos({ idade: NaN, alturaCm: 165, pesoKg: 62 }), /idade/)
  // as bordas valem
  assert.equal(dadosInvalidos({ idade: LIMITES.idade[0], alturaCm: LIMITES.alturaCm[1], pesoKg: LIMITES.pesoKg[0] }), null)
})

/* ---- atividade e agua ---- */

test('atividadeDe encaixa no fator mais perto e sobe com os dias de treino', () => {
  assert.equal(atividadeDe('parado', 3), 1.375)
  assert.equal(atividadeDe('moderado', 5), 1.55)
  assert.equal(atividadeDe('ativo', 6), 1.725)
  const fatores = [1.2, 1.375, 1.55, 1.725, 1.9]
  for (const d of ['parado', 'moderado', 'ativo']) {
    let anterior = 0
    for (const dias of DIAS_DE_TREINO) {
      const f = atividadeDe(d, dias)
      assert.ok(fatores.includes(f))
      assert.ok(f >= anterior, `${d}: ${dias} dias nao pode gastar menos que menos dias`)
      anterior = f
    }
  }
})

test('aguaDe: 35 ml por kg em passos de 250, entre 1,5 e 5 litros', () => {
  assert.equal(aguaDe(70), 2500)
  assert.equal(aguaDe(90), 3250)
  assert.equal(aguaDe(30), 1500)
  assert.equal(aguaDe(300), 5000)
})

/* ---- programa ---- */

test('todo programa escolhido existe e a meta da semana e a dele', () => {
  for (const local of ['academia', 'casa'])
    for (const nivel of ['iniciante', 'intermediario', 'avancado'])
      for (const dias of DIAS_DE_TREINO) {
        const { programa } = programaPara({ local, nivel, dias })
        assert.ok(PROGRAMAS.includes(programa), `${local}/${nivel}/${dias}`)
        const plano = planejar(resp({ local, nivel, dias }), '2026-12-08')
        assert.equal(plano.perfil.metaTreinosSemana, programa.dias)
      }
})

test('quem treina em casa recebe o programa de casa, com aviso', () => {
  const r = programaPara({ local: 'casa', nivel: 'avancado', dias: 6 })
  assert.equal(r.programa.id, 'casa-cardio-core')
  assert.ok(r.aviso)
})

test('iniciante que pede 5 ou 6 dias recebe 4 e uma explicacao; quem ja treina recebe o que pediu', () => {
  for (const dias of [5, 6]) {
    const r = programaPara({ local: 'academia', nivel: 'iniciante', dias })
    assert.equal(r.programa.id, 'upper-lower-4')
    assert.ok(r.aviso)
  }
  assert.equal(programaPara({ local: 'academia', nivel: 'intermediario', dias: 5 }).programa.dias, 5)
  assert.equal(programaPara({ local: 'academia', nivel: 'avancado', dias: 6 }).programa.dias, 6)
  assert.equal(programaPara({ local: 'academia', nivel: 'iniciante', dias: 3 }).programa.id, 'fullbody-3')
  assert.equal(programaPara({ local: 'academia', nivel: 'iniciante', dias: 3 }).aviso, undefined)
})

/* ---- restricoes ---- */

test('presets viram marcadores sem repetir; id desconhecido e ignorado', () => {
  assert.deepEqual(marcadoresDosPresets(['sem-lactose']), ['lactose'])
  const veg = marcadoresDosPresets(['vegetariano', 'vegano', 'nao-existe'])
  assert.equal(new Set(veg).size, veg.length)
  assert.ok(veg.includes('carne') && veg.includes('ovo'))
  assert.deepEqual(marcadoresDosPresets([]), [])
})

/* ---- o plano inteiro ---- */

test('planejar: perfil com as metas calculadas, objetivo e ponto de partida', () => {
  const p = planejar(resp({ nome: '  Ana  ' }), '2026-12-08')
  assert.equal(p.perfil.nome, 'Ana')
  assert.equal(p.perfil.objetivo, 'cutting')
  assert.equal(p.perfil.metaKcal, p.metas.kcal)
  assert.equal(p.perfil.metaProt, Math.round(62 * 2.2))
  assert.equal(p.perfil.objetivoDesde, '2026-12-08')
  assert.equal(p.perfil.pesoInicial, 62)
  assert.equal(p.perfil.metaAgua, 2250)
  assert.equal(p.perfil.restricoes, undefined, 'sem restricao nao grava lista vazia')
})

test('planejar: bulking come mais que manter, que come mais que cortar', () => {
  const kcal = objetivo => planejar(resp({ objetivo }), '2026-12-08').metas.kcal
  assert.ok(kcal('bulking') > kcal('manutencao'))
  assert.ok(kcal('manutencao') > kcal('cutting'))
})

test('planejar: o nome fica em 40 letras e as restricoes vao pro perfil', () => {
  const p = planejar(resp({ nome: 'x'.repeat(80), restricoes: ['sem-gluten'] }), '2026-12-08')
  assert.equal(p.perfil.nome.length, 40)
  assert.deepEqual(p.perfil.restricoes, ['gluten'])
})
