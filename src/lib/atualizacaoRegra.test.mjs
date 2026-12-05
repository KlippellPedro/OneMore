import test from 'node:test'
import assert from 'node:assert/strict'
import { decidir, ROTAS_SENSIVEIS, JANELA_ABERTURA_MS, INTERVALO_MINIMO_ENTRE_RECARGAS_MS } from './atualizacaoRegra.ts'

const livre = {
  idadeMs: 3_000, hash: '#/', dialogoAberto: false, digitando: false, oculto: false, desdeUltimaRecargaMs: Infinity,
}
const com = extra => ({ ...livre, ...extra })

test('acabou de abrir e nao ha nada em andamento: recarrega pra pegar a versao nova', () => {
  assert.equal(decidir(livre), 'recarregar')
  assert.equal(decidir(com({ idadeMs: JANELA_ABERTURA_MS })), 'recarregar')
})

test('ja esta usando ha um tempo: so avisa, nao puxa o tapete', () => {
  assert.equal(decidir(com({ idadeMs: JANELA_ABERTURA_MS + 1 })), 'avisar')
  assert.equal(decidir(com({ idadeMs: 20 * 60_000 })), 'avisar')
})

test('com o app escondido recarrega a qualquer hora (ninguem ve)', () => {
  assert.equal(decidir(com({ idadeMs: 3 * 3600_000, oculto: true })), 'recarregar')
})

test('treino, editor, perfil e ao vivo nunca recarregam sozinhos, nem escondidos nem recem-abertos', () => {
  for (const hash of ['#/sessao/abc123', '#/treinos/xyz', '#/perfil/editar', '#/social/ao-vivo']) {
    assert.ok(ROTAS_SENSIVEIS.test(hash), hash)
    assert.equal(decidir(com({ hash })), 'avisar', hash)
    assert.equal(decidir(com({ hash, oculto: true })), 'avisar', `${hash} escondido`)
  }
})

test('as listas e telas de leitura nao sao sensiveis', () => {
  for (const hash of ['#/', '#/treinos', '#/treinos/programas', '#/dieta', '#/progresso', '#/social', '#/conta', '#/configuracoes', '']) {
    assert.ok(!ROTAS_SENSIVEIS.test(hash), hash)
  }
})

test('janela aberta ou campo em foco seguram a recarga, mesmo escondido', () => {
  assert.equal(decidir(com({ dialogoAberto: true })), 'avisar')
  assert.equal(decidir(com({ dialogoAberto: true, oculto: true })), 'avisar')
  assert.equal(decidir(com({ digitando: true })), 'avisar')
  assert.equal(decidir(com({ digitando: true, oculto: true })), 'avisar')
})

test('nunca encadeia recargas: logo depois de uma automatica so avisa', () => {
  assert.equal(decidir(com({ desdeUltimaRecargaMs: 0 })), 'avisar')
  assert.equal(decidir(com({ desdeUltimaRecargaMs: INTERVALO_MINIMO_ENTRE_RECARGAS_MS - 1, oculto: true })), 'avisar')
  assert.equal(decidir(com({ desdeUltimaRecargaMs: INTERVALO_MINIMO_ENTRE_RECARGAS_MS })), 'recarregar')
})
