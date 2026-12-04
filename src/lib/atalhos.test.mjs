import test from 'node:test'
import assert from 'node:assert/strict'
import { atalhoDoEditor } from './atalhos.ts'

const tecla = (key, extra = {}) => ({
  key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, ...extra,
})

test('setas escolhem o exercicio; com Alt movem ele na ordem', () => {
  assert.equal(atalhoDoEditor(tecla('ArrowUp')), 'escolher-cima')
  assert.equal(atalhoDoEditor(tecla('ArrowDown')), 'escolher-baixo')
  assert.equal(atalhoDoEditor(tecla('ArrowUp', { altKey: true })), 'mover-cima')
  assert.equal(atalhoDoEditor(tecla('ArrowDown', { altKey: true })), 'mover-baixo')
})

test('segurar a seta repete (andar pela lista); segurar Delete ou N nao', () => {
  assert.equal(atalhoDoEditor(tecla('ArrowDown', { repeat: true })), 'escolher-baixo')
  assert.equal(atalhoDoEditor(tecla('ArrowDown', { repeat: true, altKey: true })), 'mover-baixo')
  assert.equal(atalhoDoEditor(tecla('Delete')), 'tirar')
  assert.equal(atalhoDoEditor(tecla('Delete', { repeat: true })), null)
  assert.equal(atalhoDoEditor(tecla('n')), 'adicionar')
  assert.equal(atalhoDoEditor(tecla('n', { repeat: true })), null)
})

test('N maiusculo (Caps Lock ou Shift) tambem adiciona', () => {
  assert.equal(atalhoDoEditor(tecla('N')), 'adicionar')
  assert.equal(atalhoDoEditor(tecla('N', { shiftKey: true })), 'adicionar')
})

test('Ctrl e Cmd sao do navegador: nenhum atalho dispara', () => {
  for (const key of ['ArrowUp', 'ArrowDown', 'Delete', 'n']) {
    assert.equal(atalhoDoEditor(tecla(key, { ctrlKey: true })), null, `ctrl+${key}`)
    assert.equal(atalhoDoEditor(tecla(key, { metaKey: true })), null, `cmd+${key}`)
  }
})

test('Shift+seta e Alt+Delete/Alt+N ficam pro navegador (selecao, atalhos do sistema)', () => {
  assert.equal(atalhoDoEditor(tecla('ArrowUp', { shiftKey: true })), null)
  assert.equal(atalhoDoEditor(tecla('ArrowDown', { shiftKey: true, altKey: true })), null)
  assert.equal(atalhoDoEditor(tecla('Delete', { altKey: true })), null)
  assert.equal(atalhoDoEditor(tecla('n', { altKey: true })), null)
})

test('acento sendo digitado (composicao) nunca e atalho', () => {
  assert.equal(atalhoDoEditor(tecla('n', { isComposing: true })), null)
  assert.equal(atalhoDoEditor(tecla('ArrowDown', { isComposing: true })), null)
})

test('outras teclas nao fazem nada', () => {
  for (const key of ['Enter', ' ', 'Backspace', 'Escape', 'a', 'Tab', 'ArrowLeft', 'ArrowRight']) {
    assert.equal(atalhoDoEditor(tecla(key)), null, key)
  }
})
