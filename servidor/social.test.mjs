import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validarPulso, validarTreinoAoVivo, resumoDoTreino, Presenca, montarAmigos, versoesDosCartoes, aoVivoDe,
  ONLINE_MS, TREINANDO_MS, VISTO_GRAVA_MS, MAX_EXERCICIOS, MAX_SERIES,
} from './social.js'

const UUID_A = '11111111-1111-4111-8111-111111111111'
const UUID_B = '22222222-2222-4222-8222-222222222222'

const TREINO = {
  v: 1, nome: 'Peito e triceps', inicio: 1_700_000_000_000, feitas: 3, total: 6, atual: 1,
  exercicios: [
    { nome: 'Supino reto', series: [{ carga: 80, reps: 10, feita: true }, { carga: 80, reps: 9, feita: true }] },
    { nome: 'Crucifixo', series: [{ carga: 16, reps: 12, feita: true }, { carga: 16, reps: 12, feita: false }] },
  ],
}

/* ---------- validarTreinoAoVivo ---------- */

test('validarTreinoAoVivo: mantem o que e valido', () => {
  const t = validarTreinoAoVivo(TREINO)
  assert.equal(t.nome, 'Peito e triceps')
  assert.equal(t.feitas, 3)
  assert.equal(t.total, 6)
  assert.equal(t.atual, 1)
  assert.equal(t.exercicios.length, 2)
  assert.deepEqual(t.exercicios[0].series[0], { carga: 80, reps: 10, feita: true })
})

test('validarTreinoAoVivo: nao e objeto -> null', () => {
  for (const v of [null, undefined, 'x', 5, [], true]) assert.equal(validarTreinoAoVivo(v), null)
})

test('validarTreinoAoVivo: campo estranho some (nada de saude, e-mail ou foto vaza)', () => {
  const t = validarTreinoAoVivo({
    ...TREINO, email: 'a@b.com', glicemia: 120, peso: 80, foto: 'data:image/png;base64,AAAA',
    exercicios: [{ nome: 'Supino', series: [{ carga: 10, reps: 5, feita: true, rpe: 9, nota: 'dor no ombro' }], dieta: 'x' }],
  })
  const json = JSON.stringify(t)
  for (const proibido of ['a@b.com', 'glicemia', 'peso', 'data:image', 'dor no ombro', 'dieta', 'rpe']) {
    assert.ok(!json.includes(proibido), `${proibido} vazou`)
  }
})

test('validarTreinoAoVivo: corta listas e texto compridos e prende os numeros na faixa', () => {
  const t = validarTreinoAoVivo({
    nome: 'x'.repeat(500), inicio: -5, feitas: 99999, total: 99999, atual: 99,
    exercicios: Array.from({ length: 100 }, (_, i) => ({
      nome: `Ex ${i}`.padEnd(200, 'y'),
      series: Array.from({ length: 80 }, () => ({ carga: 1e9, reps: -4, feita: 'sim' })),
    })),
  })
  assert.equal(t.nome.length, 60)
  assert.equal(t.inicio, 0)
  assert.equal(t.exercicios.length, MAX_EXERCICIOS)
  assert.equal(t.exercicios[0].nome.length, 60)
  assert.equal(t.exercicios[0].series.length, MAX_SERIES)
  assert.deepEqual(t.exercicios[0].series[0], { carga: 2000, reps: 0, feita: false })
  assert.ok(t.feitas <= 1000 && t.total <= 1000)
  // o exercicio atual aponta pra um que existe, ou nao aponta pra nenhum
  assert.ok(t.atual === null || t.atual < t.exercicios.length)
})

test('validarTreinoAoVivo: nome vazio vira "Treino"; feita so e true se for true de verdade', () => {
  const t = validarTreinoAoVivo({ nome: '   ', exercicios: [{ nome: '', series: [{ carga: 1, reps: 1, feita: 1 }] }] })
  assert.equal(t.nome, 'Treino')
  assert.equal(t.exercicios[0].nome, 'Exercicio')
  assert.equal(t.exercicios[0].series[0].feita, false)
})

test('validarTreinoAoVivo: o treino no tamanho maximo cabe no corpo de 24 KB', () => {
  const cheio = {
    nome: 'x'.repeat(60), inicio: 1_700_000_000_000, feitas: 375, total: 375, atual: 24,
    exercicios: Array.from({ length: 25 }, () => ({
      nome: 'y'.repeat(60), series: Array.from({ length: 15 }, () => ({ carga: 187.5, reps: 12, feita: true })),
    })),
  }
  // o aparelho manda o JSON do pulso; o limite do corpo e 24 KB (api.js). Cheio de verdade e raro, mas nao pode estourar.
  const tam = JSON.stringify({ estado: 'treinando', treino: cheio }).length
  assert.ok(tam < 24 * 1024, `corpo de ${tam} bytes`)
})

/* ---------- validarPulso ---------- */

test('validarPulso: so aceita os quatro estados', () => {
  for (const estado of ['online', 'treinando', 'ausente', 'oculto']) {
    assert.equal(validarPulso({ estado }).estado, estado)
  }
  for (const estado of ['offline', 'dormindo', '', null, 5, undefined]) {
    assert.equal(validarPulso({ estado }), null)
  }
  assert.equal(validarPulso(null), null)
  assert.equal(validarPulso([]), null)
})

test('validarPulso: treino so existe treinando e com ao-vivo ligado', () => {
  assert.ok(validarPulso({ estado: 'treinando', treino: TREINO }).treino)
  assert.equal(validarPulso({ estado: 'online', treino: TREINO }).treino, null)
  assert.equal(validarPulso({ estado: 'oculto', treino: TREINO }).treino, null)
  assert.equal(validarPulso({ estado: 'ausente', treino: TREINO }).treino, null)
  const privado = validarPulso({ estado: 'treinando', treino: TREINO, aoVivo: false })
  assert.equal(privado.treino, null)
  assert.equal(privado.aoVivo, false)
  assert.equal(validarPulso({ estado: 'treinando' }).aoVivo, true)
})

test('validarPulso: conversa aberta precisa ser um uuid', () => {
  assert.equal(validarPulso({ estado: 'online', conversa: UUID_A }).conversa, UUID_A)
  assert.equal(validarPulso({ estado: 'online', conversa: "x'; drop table usuarios;--" }).conversa, null)
  assert.equal(validarPulso({ estado: 'online' }).conversa, null)
})

/* ---------- Presenca: prazos ---------- */

const pulso = (estado, extra = {}) => ({ estado, aoVivo: true, treino: null, conversa: null, ...extra })

test('Presenca: online vale 75 s depois do ultimo sinal', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online'), 1000)
  assert.equal(p.situacao(UUID_A, 1000 + ONLINE_MS).estado, 'online')
  const depois = p.situacao(UUID_A, 1000 + ONLINE_MS + 1)
  assert.equal(depois.estado, 'offline')
  assert.equal(depois.visto, 1000)
})

test('Presenca: treinando vale 20 min (o celular trava a tela no descanso)', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('treinando', { treino: validarTreinoAoVivo(TREINO) }), 5000)
  // bem depois dos 75 s de online, ainda esta treinando
  const s = p.situacao(UUID_A, 5000 + 10 * 60_000)
  assert.equal(s.estado, 'treinando')
  assert.equal(s.treino.nome, 'Peito e triceps')
  assert.equal(p.situacao(UUID_A, 5000 + TREINANDO_MS + 1).estado, 'offline')
})

test('Presenca: ausente derruba na hora, e guarda o visto', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online'), 1000)
  p.registrar(UUID_A, pulso('ausente'), 2000)
  const s = p.situacao(UUID_A, 2001)
  assert.equal(s.estado, 'offline')
  assert.equal(s.visto, 2000)
})

test('Presenca: oculto parece offline sem visto - nao da pra distinguir de quem nunca abriu', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('oculto', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  assert.deepEqual(p.situacao(UUID_A, 1001), { estado: 'offline', visto: null, treino: null, conhecida: true })
  // quem a memoria nao conhece: offline, e o banco responde pelo visto
  assert.equal(p.situacao(UUID_B, 1001).conhecida, false)
})

test('Presenca: ao-vivo desligado mostra "treinando" mas sem a foto do treino', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('treinando', { aoVivo: false, treino: validarTreinoAoVivo(TREINO) }), 1000)
  const s = p.situacao(UUID_A, 1001)
  assert.equal(s.estado, 'treinando')
  assert.equal(s.treino, null)
  assert.equal(p.aoVivoLigado(UUID_A), false)
  assert.equal(p.aoVivoLigado(UUID_B), true)
})

test('Presenca: a foto do treino acompanha cada sinal novo', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('treinando', { treino: validarTreinoAoVivo({ ...TREINO, feitas: 1 }) }), 1000)
  p.registrar(UUID_A, pulso('treinando', { treino: validarTreinoAoVivo({ ...TREINO, feitas: 4 }) }), 6000)
  assert.equal(p.situacao(UUID_A, 6001).treino.feitas, 4)
  assert.equal(p.treinoEm(UUID_A), 6000)
})

test('Presenca: terminar o treino (sinal online) tira o "treinando"', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('treinando', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  p.registrar(UUID_A, pulso('online'), 2000)
  const s = p.situacao(UUID_A, 2001)
  assert.equal(s.estado, 'online')
  assert.equal(s.treino, null)
})

/* ---------- Presenca: escrita no banco ---------- */

test('Presenca: o visto vai pro banco no maximo uma vez a cada 5 min', () => {
  const p = new Presenca()
  assert.equal(p.registrar(UUID_A, pulso('online'), 1_000_000).gravarVisto, true)
  for (let t = 1_020_000; t < 1_000_000 + VISTO_GRAVA_MS; t += 20_000) {
    assert.equal(p.registrar(UUID_A, pulso('online'), t).gravarVisto, false, `em ${t}`)
  }
  assert.equal(p.registrar(UUID_A, pulso('online'), 1_000_000 + VISTO_GRAVA_MS).gravarVisto, true)
})

test('Presenca: ausente sempre grava o visto (e a hora exata que saiu)', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online'), 1_000_000)
  assert.equal(p.registrar(UUID_A, pulso('ausente'), 1_010_000).gravarVisto, true)
})

test('Presenca: oculto apaga o visto uma vez e nunca grava', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online'), 1_000_000)
  const a = p.registrar(UUID_A, pulso('oculto'), 1_020_000)
  assert.deepEqual(a, { gravarVisto: false, apagarVisto: true })
  // continua oculto: nao fica apagando a cada 20 s
  assert.deepEqual(p.registrar(UUID_A, pulso('oculto'), 1_040_000), { gravarVisto: false, apagarVisto: false })
  // depois de um restart a memoria esta vazia: o primeiro sinal oculto limpa o que o banco tinha
  assert.equal(new Presenca().registrar(UUID_B, pulso('oculto'), 5).apagarVisto, true)
})

test('Presenca: podar esquece quem sumiu ha mais de uma hora', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online'), 0)
  p.registrar(UUID_B, pulso('online'), 50 * 60_000)
  p.podar(61 * 60_000)
  assert.equal(p.situacao(UUID_A, 61 * 60_000).conhecida, false)
  assert.equal(p.situacao(UUID_B, 61 * 60_000).conhecida, true)
})

test('Presenca: conversaAberta so vale com o sinal recente', () => {
  const p = new Presenca()
  p.registrar(UUID_A, pulso('online', { conversa: UUID_B }), 1000)
  assert.equal(p.conversaAberta(UUID_A, 1000 + ONLINE_MS), UUID_B)
  assert.equal(p.conversaAberta(UUID_A, 1000 + ONLINE_MS + 1), null)
  assert.equal(p.conversaAberta(UUID_B, 1000), null)
})

/* ---------- montarAmigos ---------- */

test('montarAmigos: junta memoria e banco; resumo sem exercicios; oculto sem visto', () => {
  const p = new Presenca()
  p.registrar('a', pulso('treinando', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  p.registrar('b', pulso('online'), 1000)
  p.registrar('c', pulso('oculto'), 1000)
  const banco = new Date('2026-12-01T10:00:00Z')
  const linhas = [
    { id: 'a', visto_em: null }, { id: 'b', visto_em: null }, { id: 'c', visto_em: banco },
    { id: 'd', visto_em: banco }, { id: 'e', visto_em: null },
  ]
  const r = montarAmigos(linhas, 2000, p)
  const por = id => r.find(x => x.id === id)
  assert.equal(por('a').estado, 'treinando')
  assert.deepEqual(por('a').treino, { nome: 'Peito e triceps', inicio: 1_700_000_000_000, feitas: 3, total: 6 })
  assert.ok(!('exercicios' in por('a').treino), 'o resumo nao leva os exercicios')
  assert.equal(por('b').estado, 'online')
  // c escondeu: mesmo com visto no banco, nada aparece
  assert.deepEqual(por('c'), { id: 'c', estado: 'offline', visto: null })
  // d a memoria nao conhece: vale o banco
  assert.deepEqual(por('d'), { id: 'd', estado: 'offline', visto: banco.toISOString() })
  assert.deepEqual(por('e'), { id: 'e', estado: 'offline', visto: null })
})

test('resumoDoTreino e versoesDosCartoes', () => {
  assert.equal(resumoDoTreino(null), null)
  const d = new Date('2026-12-01T10:00:00Z')
  assert.deepEqual(versoesDosCartoes([{ id: 'a', atualizado_em: d }, { id: 'b', atualizado_em: null }]), { a: d.toISOString() })
})

/* ---------- aoVivoDe ---------- */

test('aoVivoDe: quem nao e amigo recebe negado (e nem sabe se a conta existe)', async () => {
  const p = new Presenca()
  p.registrar(UUID_B, pulso('treinando', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  const nao = async () => false
  assert.deepEqual(await aoVivoDe(UUID_A, UUID_B, 1001, p, nao), { negado: 'amigo' })
  assert.deepEqual(await aoVivoDe(UUID_A, 'lixo', 1001, p, async () => true), { negado: 'amigo' })
})

test('aoVivoDe: amigo treinando entrega a foto; fora do ar, offline; sem ao-vivo, negado', async () => {
  const sim = async () => true
  const p = new Presenca()
  p.registrar(UUID_B, pulso('treinando', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  const vivo = await aoVivoDe(UUID_A, UUID_B, 1500, p, sim)
  assert.equal(vivo.estado, 'treinando')
  assert.equal(vivo.treino.exercicios.length, 2)
  assert.equal(vivo.atualizadoEm, new Date(1000).toISOString())

  assert.deepEqual(await aoVivoDe(UUID_A, UUID_B, 1000 + TREINANDO_MS + 1, p, sim), { estado: 'offline', treino: null, atualizadoEm: null })
  assert.deepEqual(await aoVivoDe(UUID_A, '33333333-3333-4333-8333-333333333333', 1, p, sim), { estado: 'offline', treino: null, atualizadoEm: null })

  const q = new Presenca()
  q.registrar(UUID_B, pulso('treinando', { aoVivo: false, treino: validarTreinoAoVivo(TREINO) }), 1000)
  assert.deepEqual(await aoVivoDe(UUID_A, UUID_B, 1001, q, sim), { negado: 'privado' })

  // escondido: igual a offline, nao vaza nem o treino
  const h = new Presenca()
  h.registrar(UUID_B, pulso('oculto', { treino: validarTreinoAoVivo(TREINO) }), 1000)
  assert.deepEqual(await aoVivoDe(UUID_A, UUID_B, 1001, h, sim), { estado: 'offline', treino: null, atualizadoEm: null })
})
