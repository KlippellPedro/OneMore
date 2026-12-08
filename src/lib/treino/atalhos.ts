/**
 * Atalhos de teclado do editor de treino (so no PC).
 *
 * A decisao de "essa tecla e um atalho?" fica aqui, longe do React, pra ser
 * testada sem navegador. Quem escuta o teclado so traduz o resultado em acao.
 *
 *   seta cima/baixo        escolhe o exercicio anterior/seguinte
 *   Alt + seta cima/baixo  sobe/desce o exercicio escolhido na ordem do treino
 *   Delete                 tira o exercicio escolhido (com Desfazer)
 *   N                      abre "Adicionar exercicios"
 */
export type AtalhoEditor =
  | 'escolher-cima' | 'escolher-baixo'
  | 'mover-cima' | 'mover-baixo'
  | 'tirar' | 'adicionar'

/** O pedaco do KeyboardEvent que importa - assim o teste nao precisa de DOM. */
export interface Tecla {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  repeat: boolean
  isComposing?: boolean
}

export function atalhoDoEditor(e: Tecla): AtalhoEditor | null {
  // Ctrl/Cmd e do navegador (Ctrl+N abre janela, Ctrl+Delete apaga palavra); composicao e acento sendo digitado
  if (e.ctrlKey || e.metaKey || e.isComposing) return null
  switch (e.key) {
    case 'ArrowUp':
      return e.shiftKey ? null : e.altKey ? 'mover-cima' : 'escolher-cima'
    case 'ArrowDown':
      return e.shiftKey ? null : e.altKey ? 'mover-baixo' : 'escolher-baixo'
    // segurar a tecla nao repete: um Delete e um exercicio, nunca uma rajada
    case 'Delete':
      return e.altKey || e.shiftKey || e.repeat ? null : 'tirar'
    case 'n':
    case 'N':
      return e.altKey || e.repeat ? null : 'adicionar'
    default:
      return null
  }
}

/**
 * Onde o teclado pertence a outra coisa: campo de digitar (a tecla e do campo)
 * e janelas abertas (Sheet, confirmacao - o foco fica preso dentro delas).
 */
export const ONDE_O_TECLADO_NAO_E_ATALHO =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]'
