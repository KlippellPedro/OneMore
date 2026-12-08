import test from 'node:test'
import assert from 'node:assert/strict'
import {
  fundirTabela, fundirPerfil, fundirLapides, lapidesDe, assinatura, mudouTabela,
  linhaValida, sanitizarDados, conquistasDoLedger, semRestosDeFabrica,
} from './fundir.ts'

const ids = a => a.map(x => x.id).sort()

test('linha que so existe de um lado entra', () => {
  const r = fundirTabela([{ id: 'a', atualizadoEm: 1 }], [{ id: 'b', atualizadoEm: 1 }])
  assert.deepEqual(ids(r), ['a', 'b'])
})

test('em conflito vence o carimbo mais novo', () => {
  const r = fundirTabela(
    [{ id: 'a', atualizadoEm: 100, v: 'local' }],
    [{ id: 'a', atualizadoEm: 200, v: 'nuvem' }])
  assert.equal(r.length, 1)
  assert.equal(r[0].v, 'nuvem')
})

test('o treino registrado no celular NAO some ao enviar do PC', () => {
  // celular registrou a sessao s2 e mandou pra nuvem; o PC so tem a s1 antiga
  const pc = [{ id: 's1', atualizadoEm: 10 }]
  const nuvem = [{ id: 's1', atualizadoEm: 10 }, { id: 's2', atualizadoEm: 50 }]
  assert.deepEqual(ids(fundirTabela(pc, nuvem)), ['s1', 's2'])
})

test('empate de carimbo fica com o deste aparelho', () => {
  const r = fundirTabela(
    [{ id: 'a', atualizadoEm: 100, v: 'local' }],
    [{ id: 'a', atualizadoEm: 100, v: 'nuvem' }])
  assert.equal(r[0].v, 'local')
})

test('o que foi apagado nao volta', () => {
  const lap = new Map([['a', 300]])
  const r = fundirTabela([], [{ id: 'a', atualizadoEm: 100 }], lap)
  assert.deepEqual(ids(r), [])
})

test('mas o que foi recriado DEPOIS de apagado fica', () => {
  const lap = new Map([['a', 300]])
  const r = fundirTabela([{ id: 'a', atualizadoEm: 400 }], [], lap)
  assert.deepEqual(ids(r), ['a'])
})

test('EventoXP usa ts, que nao tem atualizadoEm', () => {
  const r = fundirTabela([{ id: 'x', ts: 500 }], [{ id: 'x', ts: 100 }])
  assert.equal(r[0].ts, 500)
})

test('linha sem carimbo nenhum nao quebra', () => {
  const r = fundirTabela([{ id: 'a' }], [{ id: 'a' }])
  assert.equal(r.length, 1)
})

test('lapides se unem ficando com a mais recente', () => {
  const r = fundirLapides(
    [{ id: 'sessoes:a', tabela: 'sessoes', chave: 'a', ts: 10 }],
    [{ id: 'sessoes:a', tabela: 'sessoes', chave: 'a', ts: 90 }])
  assert.equal(r.length, 1)
  assert.equal(r[0].ts, 90)
})

test('lapidesDe filtra por tabela', () => {
  const todas = [
    { id: 'sessoes:a', tabela: 'sessoes', chave: 'a', ts: 10 },
    { id: 'rotinas:a', tabela: 'rotinas', chave: 'a', ts: 20 },
  ]
  assert.deepEqual([...lapidesDe(todas, 'sessoes')], [['a', 10]])
})

test('assinatura muda quando o conteudo muda', () => {
  const a = assinatura({ sessoes: [{ id: '1', atualizadoEm: 5 }] })
  const b = assinatura({ sessoes: [{ id: '1', atualizadoEm: 6 }] })
  const c = assinatura({ sessoes: [{ id: '1', atualizadoEm: 5 }] })
  assert.notEqual(a, b)
  assert.equal(a, c)
})

test('fusao e idempotente: rodar de novo nao muda nada', () => {
  const local = [{ id: 'a', atualizadoEm: 1 }, { id: 'b', atualizadoEm: 9 }]
  const nuvem = [{ id: 'b', atualizadoEm: 2 }, { id: 'c', atualizadoEm: 3 }]
  const um = fundirTabela(local, nuvem)
  const dois = fundirTabela(um, um)
  assert.deepEqual(ids(um), ids(dois))
  assert.equal(um.find(x => x.id === 'b').atualizadoEm, 9)
})

/* --- acentuacao: dado antigo tem que continuar resolvendo --- */
import { mesmoTexto, semAcento } from '../app/format.ts'

test('refeicao salva sem acento casa com a do plano', () => {
  assert.ok(mesmoTexto('Cafe da manha', 'Café da manhã'))
  assert.ok(mesmoTexto('Pre-treino', 'Pré-treino'))
  assert.ok(!mesmoTexto('Almoco', 'Jantar'))
})

test('semAcento ignora caixa e espaco nas pontas', () => {
  assert.equal(semAcento('  Café Da Manhã '), 'cafe da manha')
})

/* ---------- mudouTabela: decide o que o importar reescreve ---------- */

test('mudouTabela: nada novo do outro lado = false', () => {
  const a = { id: 'a', atualizadoEm: 10 }
  const b = { id: 'b', atualizadoEm: 20 }
  const local = [a, b]
  assert.equal(mudouTabela(local, fundirTabela(local, [])), false)
})

test('mudouTabela: linha que veio da nuvem = true', () => {
  const local = [{ id: 'a', atualizadoEm: 10 }]
  const nuvem = [{ id: 'b', atualizadoEm: 20 }]
  assert.equal(mudouTabela(local, fundirTabela(local, nuvem)), true)
})

test('mudouTabela: versao mais nova da nuvem sobrepondo a local = true', () => {
  const local = [{ id: 'a', atualizadoEm: 10 }]
  const nuvem = [{ id: 'a', atualizadoEm: 99 }]
  const fundido = fundirTabela(local, nuvem)
  assert.equal(fundido.length, 1)
  assert.equal(mudouTabela(local, fundido), true)
})

/**
 * O caso que a assinatura por contagem + carimbo nao pegaria: apagou uma linha
 * e criou outra no mesmo instante. Contagem igual, carimbo igual, tabela
 * diferente.
 */
test('mudouTabela: troca de linha com mesma contagem e mesmo carimbo = true', () => {
  const local = [{ id: 'a', atualizadoEm: 50 }]
  const fundido = [{ id: 'b', atualizadoEm: 50 }]
  assert.equal(mudouTabela(local, fundido), true)
})

/* ---------- fundirPerfil: fusao campo a campo do perfil (linha unica) ---------- */

test('fundirPerfil: campos editados em aparelhos diferentes sobrevivem os dois', () => {
  // exatamente o cenario que a fusao por linha inteira perderia: ligar
  // diabetes num aparelho e marcar restricao no outro, entre duas sincronizacoes
  const local = [{
    id: 'me', diabetesTipo1: true, restricoes: [], atualizadoEm: 100,
    camposEm: { diabetesTipo1: 100 },
  }]
  const nuvem = [{
    id: 'me', diabetesTipo1: false, restricoes: ['lactose'], atualizadoEm: 300,
    camposEm: { restricoes: 300 },
  }]
  const [r] = fundirPerfil(local, nuvem)
  assert.equal(r.diabetesTipo1, true, 'diabetes ligado no aparelho local nao pode sumir')
  assert.deepEqual(r.restricoes, ['lactose'], 'restricao marcada na nuvem tem que entrar')
})

test('fundirPerfil: campo mais recente vence quando os dois tem carimbo', () => {
  const local = [{ id: 'me', nome: 'Antigo', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const nuvem = [{ id: 'me', nome: 'Novo', atualizadoEm: 300, camposEm: { nome: 300 } }]
  const [r] = fundirPerfil(local, nuvem)
  assert.equal(r.nome, 'Novo')
})

test('fundirPerfil: empate de carimbo do campo fica com o deste aparelho', () => {
  const local = [{ id: 'me', nome: 'Local', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const nuvem = [{ id: 'me', nome: 'Nuvem', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const [r] = fundirPerfil(local, nuvem)
  assert.equal(r.nome, 'Local')
})

test('fundirPerfil: campo sem carimbo dos dois lados cai pro atualizadoEm da linha inteira', () => {
  // registro de antes desta mudanca, sem camposEm nenhum - tem que continuar
  // funcionando do jeito antigo, nao quebrar
  const local = [{ id: 'me', nome: 'Local', xp: 10, atualizadoEm: 100 }]
  const nuvem = [{ id: 'me', nome: 'Nuvem', xp: 20, atualizadoEm: 300 }]
  const [r] = fundirPerfil(local, nuvem)
  assert.equal(r.nome, 'Nuvem')
  assert.equal(r.xp, 20)
})

test('fundirPerfil: so existe de um lado - entra como esta, sem quebrar', () => {
  const local = [{ id: 'me', nome: 'Só aqui', atualizadoEm: 100 }]
  assert.deepEqual(fundirPerfil(local, []), local)
  assert.deepEqual(fundirPerfil([], local), local)
  assert.deepEqual(fundirPerfil([], []), [])
})

test('fundirPerfil: nada mudou -> devolve a MESMA referencia local (mudouTabela ve como sem novidade)', () => {
  const local = [{ id: 'me', nome: 'Igual', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const nuvem = [{ id: 'me', nome: 'Igual', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const fundido = fundirPerfil(local, nuvem)
  assert.equal(fundido[0], local[0], 'deveria ser o mesmo objeto, nao uma copia')
  assert.equal(mudouTabela(local, fundido), false)
})

test('fundirPerfil: campo vindo da nuvem conta como mudanca local (mudouTabela)', () => {
  const local = [{ id: 'me', nome: 'A', atualizadoEm: 100, camposEm: { nome: 100 } }]
  const nuvem = [{ id: 'me', nome: 'B', atualizadoEm: 300, camposEm: { nome: 300 } }]
  const fundido = fundirPerfil(local, nuvem)
  assert.equal(mudouTabela(local, fundido), true)
})

/* ---------- linhaValida / sanitizarDados: backup de fora nao e confiavel ---------- */

test('linhaValida: aceita objeto com id de texto nao vazio', () => {
  assert.ok(linhaValida({ id: 'a' }))
  assert.ok(linhaValida({ id: 'a', qualquerCoisa: 123, aninhado: { x: 1 } }))
})

test('linhaValida: rejeita o que um backup estranho poderia trazer', () => {
  assert.ok(!linhaValida(null))
  assert.ok(!linhaValida(undefined))
  assert.ok(!linhaValida('string solta'))
  assert.ok(!linhaValida(42))
  assert.ok(!linhaValida([1, 2, 3]))
  assert.ok(!linhaValida({}))
  assert.ok(!linhaValida({ id: '' }))
  assert.ok(!linhaValida({ id: 123 }))
  assert.ok(!linhaValida({ id: null }))
  assert.ok(!linhaValida({ nome: 'sem id nenhum' }))
})

test('sanitizarDados: filtra linha invalida sem tocar na valida', () => {
  const saida = sanitizarDados({
    sessoes: [{ id: 's1', nome: 'ok' }, { id: '' }, null, 'lixo', { semId: true }],
  })
  assert.deepEqual(saida.sessoes, [{ id: 's1', nome: 'ok' }])
})

test('sanitizarDados: tabela que nao e array sai do resultado, sem quebrar', () => {
  // sai em vez de virar []: o importar limpa toda tabela que recebe, e um
  // arquivo com `rotinas: "lixo"` apagava todas as rotinas na restauracao
  const saida = sanitizarDados({ rotinas: 'nao deveria ser string', dieta: null, perfil: undefined, agua: [] })
  assert.deepEqual(saida, { agua: [] })
})

test('sanitizarDados: tabela vazia ou ja limpa continua igual', () => {
  const entrada = { xp: [{ id: 'e1' }, { id: 'e2' }], agua: [] }
  assert.deepEqual(sanitizarDados(entrada), entrada)
})

const NOMES = new Map([['Primeiro Ferro', 't1'], ['Semana Cheia', 'st7'], ['Constante', 't10']])

test('conquistasDoLedger: le os ids gravados no evento', () => {
  const r = conquistasDoLedger([
    { tipo: 'conquista', motivo: 'Primeiro Ferro, Semana Cheia', conquistas: ['t1', 'st7'] },
  ], NOMES)
  assert.deepEqual(r.sort(), ['st7', 't1'])
})

test('conquistasDoLedger: evento antigo, sem ids, cai pros nomes do motivo', () => {
  const r = conquistasDoLedger([
    { tipo: 'conquista', motivo: 'Primeiro Ferro, Constante' },
    // nome que nao existe mais nao vira id inventado
    { tipo: 'conquista', motivo: 'Conquista Que Saiu' },
  ], NOMES)
  assert.deepEqual(r.sort(), ['t1', 't10'])
})

test('conquistasDoLedger: ignora evento que nao e de conquista', () => {
  const r = conquistasDoLedger([
    { tipo: 'treino', motivo: 'Primeiro Ferro' },
    { tipo: 'pr', motivo: 'Recorde: 100 kg' },
  ], NOMES)
  assert.deepEqual(r, [])
})

test('conquistasDoLedger: cada aparelho pagou uma - a fusao do ledger guarda as duas', () => {
  // o cenario do bug: o array `conquistas` do perfil funde por campo inteiro e
  // fica com so uma delas, mas o ledger fundido tem o evento dos dois lados
  const ledger = fundirTabela(
    [{ id: 'a', ts: 1, tipo: 'conquista', motivo: 'Primeiro Ferro', conquistas: ['t1'] }],
    [{ id: 'b', ts: 2, tipo: 'conquista', motivo: 'Semana Cheia', conquistas: ['st7'] }],
  )
  assert.deepEqual(conquistasDoLedger(ledger, NOMES).sort(), ['st7', 't1'])
})

/* ---- aparelho novo: o setup de fabrica nao pode ganhar da conta ---- */

test('a fusao sozinha nao protege a conta do setup de fabrica (por isso a sincronizacao o descarta antes)', () => {
  const conta = [{ id: 'me', nome: 'Pedro', diabetesTipo1: true, atualizadoEm: 100, camposEm: { nome: 100, diabetesTipo1: 100 } }]
  const fabrica = [{ id: 'me', nome: 'Jogador', diabetesTipo1: false, atualizadoEm: 500, camposEm: { nome: 500, diabetesTipo1: 500 } }]
  const [r] = fundirPerfil(fabrica, conta)
  // e o bug: sem tratamento, "Jogador" apaga "Pedro"
  assert.equal(r.nome, 'Jogador')
})

test('semRestosDeFabrica: setup intocado sai inteiro, catalogo fica', () => {
  const dados = {
    sessoes: [], agua: [], exercicios: [{ id: 'e', atualizadoEm: 0 }],
    rotinas: [{ id: 'r', atualizadoEm: 400 }],
    planos: [{ id: 'p', atualizadoEm: 400 }],
    perfil: [{ id: 'me', atualizadoEm: 450, nome: 'Jogador', camposEm: { nome: 450 } }],
  }
  const r = semRestosDeFabrica(dados, 500)
  assert.deepEqual([r.rotinas, r.planos, r.perfil], [[], [], []])
  assert.deepEqual(r.exercicios, [{ id: 'e', atualizadoEm: 0 }])
  // sem a marca do setup (aparelho antigo, ou ja sincronizou): nunca mexe
  assert.equal(semRestosDeFabrica(dados, null), dados)
})

test('semRestosDeFabrica: anotar algo antes de entrar nao leva o setup inteiro junto', () => {
  // o bug: um copo d'agua antes de entrar na conta e o setup de fabrica inteiro
  // entrava na fusao - rotinas e planos em dobro, perfil da conta trocado pelo padrao
  const dados = {
    agua: [{ id: '2026-11-27', ml: 300, atualizadoEm: 900 }],
    sessoes: [{ id: 's', rotinaId: 'r-usada', atualizadoEm: 950 }],
    rotinas: [
      { id: 'r-fabrica', atualizadoEm: 400 },
      { id: 'r-usada', atualizadoEm: 400 },
      { id: 'r-editada', atualizadoEm: 800 },
    ],
    planos: [{ id: 'p-fabrica', atualizadoEm: 400 }, { id: 'p-editado', atualizadoEm: 700 }],
    perfil: [{
      id: 'me', nome: 'Jogador', metaKcal: 3036, pesoKg: 81, atualizadoEm: 900,
      camposEm: { nome: 450, metaKcal: 450, pesoKg: 900 },
    }],
  }
  const r = semRestosDeFabrica(dados, 500)
  assert.deepEqual(r.agua, dados.agua)
  assert.deepEqual(r.sessoes, dados.sessoes)
  // a usada num treino fica (o treino aponta pra ela); a editada e trabalho da pessoa
  assert.deepEqual(r.rotinas.map(l => l.id), ['r-usada', 'r-editada'])
  assert.deepEqual(r.planos.map(l => l.id), ['p-editado'])
  // do perfil, so o campo mexido depois do setup
  assert.deepEqual(r.perfil, [{ id: 'me', atualizadoEm: -1, pesoKg: 81, camposEm: { pesoKg: 900 } }])

  // e fundido com a conta: o nome e as metas da conta ficam, o peso novo entra
  const conta = [{
    id: 'me', nome: 'Pedro', metaKcal: 2100, pesoKg: 80, xp: 130, atualizadoEm: 300,
    camposEm: { nome: 300, metaKcal: 300, pesoKg: 300 },
  }]
  const [p] = fundirPerfil(r.perfil, conta)
  assert.equal(p.nome, 'Pedro')
  assert.equal(p.metaKcal, 2100)
  assert.equal(p.pesoKg, 81)
  // campo sem carimbo dos dois lados: o da conta, nao undefined
  assert.equal(p.xp, 130)
})

test('semRestosDeFabrica: nuvem sem perfil mantem o perfil local inteiro', () => {
  const perfil = [{ id: 'me', nome: 'Jogador', atualizadoEm: 450, camposEm: { nome: 450 } }]
  const r = semRestosDeFabrica({ perfil, rotinas: [], planos: [] }, 500, false)
  assert.equal(r.perfil, perfil)
})

/* ---------- foto de perfil: campos novos no perfil ---------- */

test('fundirPerfil: foto trocada no celular chega no PC, sem apagar o que o PC editou', () => {
  const pc = [{ id: 'me', nome: 'Novo nome', foto: 'data:image/webp;base64,AAAA', atualizadoEm: 500,
    camposEm: { nome: 500, foto: 100 } }]
  const celular = [{ id: 'me', nome: 'Velho', foto: 'data:image/webp;base64,BBBB', fotoMini: 'data:image/webp;base64,bb',
    atualizadoEm: 400, camposEm: { nome: 50, foto: 400, fotoMini: 400 } }]
  const [r] = fundirPerfil(pc, celular)
  assert.equal(r.foto, 'data:image/webp;base64,BBBB', 'a foto mais nova vence')
  assert.equal(r.fotoMini, 'data:image/webp;base64,bb', 'a mini vem junto')
  assert.equal(r.nome, 'Novo nome', 'o nome editado no PC nao pode voltar atras')
})

test('fundirPerfil: foto removida (mais nova) apaga a foto velha do outro aparelho', () => {
  // o JSON do backup nao leva chave com undefined, entao o lado que removeu chega SEM o campo
  const celular = [{ id: 'me', nome: 'A', atualizadoEm: 600, camposEm: { nome: 10, foto: 600, fotoMini: 600 } }]
  const pc = [{ id: 'me', nome: 'A', foto: 'data:image/webp;base64,AAAA', fotoMini: 'data:image/webp;base64,aa',
    atualizadoEm: 100, camposEm: { nome: 10, foto: 100, fotoMini: 100 } }]
  const [r] = fundirPerfil(pc, celular)
  assert.equal(r.foto, undefined)
  assert.equal(r.fotoMini, undefined)
})

test('fundirPerfil: foto velha da nuvem nao desfaz a que acabou de ser escolhida aqui', () => {
  const local = [{ id: 'me', foto: 'data:image/webp;base64,NOVA', atualizadoEm: 900, camposEm: { foto: 900 } }]
  const nuvem = [{ id: 'me', foto: 'data:image/webp;base64,VELHA', atualizadoEm: 100, camposEm: { foto: 100 } }]
  const [r] = fundirPerfil(local, nuvem)
  assert.equal(r.foto, 'data:image/webp;base64,NOVA')
})
