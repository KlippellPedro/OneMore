import test from 'node:test'
import assert from 'node:assert/strict'
import { lerRetornoDoGoogle, avisoDeErroGoogle } from './googleRetorno.ts'

test('retorno: entrou pelo Google, com e sem os avisos', () => {
  assert.deepEqual(lerRetornoDoGoogle('?entrou=google'), { tipo: 'entrou', nova: false, senhaRemovida: false })
  assert.deepEqual(lerRetornoDoGoogle('?entrou=google&conta=nova'), { tipo: 'entrou', nova: true, senhaRemovida: false })
  assert.deepEqual(lerRetornoDoGoogle('?entrou=google&senha=removida'), { tipo: 'entrou', nova: false, senhaRemovida: true })
})

test('retorno: conectou o Google numa conta que ja estava logada', () => {
  assert.deepEqual(lerRetornoDoGoogle('?conectou=google'), { tipo: 'conectou' })
})

test('retorno: erros conhecidos passam; o resto vira erro generico', () => {
  for (const m of ['erro', 'cancelado', 'em-uso', 'ja-tem-google', 'sem-sessao']) {
    assert.deepEqual(lerRetornoDoGoogle(`?google=${m}`), { tipo: 'erro', motivo: m })
  }
  assert.deepEqual(lerRetornoDoGoogle('?google=<script>'), { tipo: 'erro', motivo: 'erro' })
  assert.deepEqual(lerRetornoDoGoogle('?google=qualquer-coisa'), { tipo: 'erro', motivo: 'erro' })
})

test('retorno: pagina que nao e volta do Google devolve null', () => {
  for (const s of ['', '?', '?r=1', '?entrou=outro', '?conectou=x', '?google=', '?entrou=Google']) {
    assert.equal(lerRetornoDoGoogle(s), null, s)
  }
})

test('retorno: entrou tem prioridade sobre o resto, e a query solta nao atrapalha', () => {
  assert.equal(lerRetornoDoGoogle('?utm=1&entrou=google&x=2').tipo, 'entrou')
  assert.equal(lerRetornoDoGoogle('?entrou=google&google=erro').tipo, 'entrou')
})

test('avisos: cancelar nao diz nada; os outros dizem o que fazer', () => {
  assert.equal(avisoDeErroGoogle('cancelado'), null)
  for (const m of ['erro', 'em-uso', 'ja-tem-google', 'sem-sessao']) {
    const a = avisoDeErroGoogle(m)
    assert.ok(a.titulo.length > 5 && a.sub.length > 5, m)
  }
  assert.match(avisoDeErroGoogle('erro').sub, /e-mail e senha/)
})

test('preenchimento: so completa o que a pessoa ainda nao tem', async () => {
  const { decidirPreenchimento } = await import('./googleRetorno.ts')
  const g = { nome: '  Ana Souza  ', foto: 'data:image/png;base64,AAAA' }
  assert.deepEqual(decidirPreenchimento({ nome: 'Jogador' }, g, 'Jogador'), { nome: 'Ana Souza', usarFoto: true })
  assert.deepEqual(decidirPreenchimento({ nome: '' }, g, 'Jogador'), { nome: 'Ana Souza', usarFoto: true })
  // ja escolheu nome e foto: nada muda
  assert.deepEqual(decidirPreenchimento({ nome: 'Pedro', foto: 'data:image/png;base64,BBBB' }, g, 'Jogador'), { usarFoto: false })
  // Google sem foto, ou sem nome
  assert.deepEqual(decidirPreenchimento({ nome: 'Jogador' }, { nome: 'Ana', foto: null }, 'Jogador'), { nome: 'Ana', usarFoto: false })
  assert.deepEqual(decidirPreenchimento({ nome: 'Jogador' }, { nome: '   ', foto: null }, 'Jogador'), { usarFoto: false })
  // nome gigante e cortado
  assert.equal(decidirPreenchimento({ nome: 'Jogador' }, { nome: 'x'.repeat(100), foto: null }, 'Jogador').nome.length, 40)
})

test('data URL vira Blob so se for imagem png, jpeg ou webp em base64', async () => {
  const { blobDeDataUrl } = await import('./googleRetorno.ts')
  const b = blobDeDataUrl('data:image/png;base64,iVBORw0KGgo=')
  assert.equal(b.type, 'image/png')
  assert.equal(b.size, 8)
  for (const ruim of ['', 'texto', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', 'data:image/png;base64,@@@', 'https://x/a.png', 'data:image/png,aaa']) {
    assert.equal(blobDeDataUrl(ruim), null, ruim)
  }
})
