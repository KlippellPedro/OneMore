/**
 * Largura de cada tela no PC.
 *
 * O app nasceu pro celular, entao ate aqui tudo ficava preso numa coluna de
 * 560px. No PC (1024px pra cima, o `lg:` do Tailwind) cada tela escolhe quanto
 * espaco quer:
 *
 *   celular   a coluna de sempre, mesmo no PC. E a Sessao: tela de academia,
 *             feita pra uma mao so, sem nada ao lado.
 *   estreita  uma coluna mais folgada, centralizada. E o padrao: tela que
 *             ainda nao foi desenhada pro PC fica assim em vez de esticar.
 *   larga     a area toda (ate 1200px), pra telas que usam colunas.
 *
 * Abaixo de 1024px nada disso muda: as tres sao os mesmos 560px de antes.
 * As classes estao escritas inteiras de proposito - o Tailwind so gera o que
 * consegue ler no codigo.
 */
export type Largura = 'celular' | 'estreita' | 'larga'

export const CLASSE_LARGURA: Record<Largura, string> = {
  celular: 'max-w-[560px]',
  estreita: 'max-w-[560px] lg:max-w-[680px]',
  larga: 'max-w-[560px] lg:max-w-[1200px]',
}

/** Telas desenhadas pra usar a largura do PC. */
const LARGAS = [
  /^\/$/,
  /^\/treinos(\/|$)/,
  /^\/exercicios(\/|$)/,
  /^\/dieta(\/plano)?$/,
  /^\/alimentos$/,
  /^\/progresso$/,
  /^\/perfil$/,
  /^\/amigos$/,
  /^\/equipe$/,
  /^\/equipe\/aluno\/[^/]+(\/(treino|dieta))?$/,
]

export function larguraDe(caminho: string): Largura {
  const p = caminho.replace(/\/+$/, '') || '/'
  if (p.startsWith('/sessao/')) return 'celular'
  return LARGAS.some(r => r.test(p)) ? 'larga' : 'estreita'
}

/**
 * Tem barra de navegacao (as abas no celular, a barra lateral no PC)? A
 * Sessao e as paginas de impressao ficam sem: a primeira e foco total, as
 * outras viram PDF.
 */
export function temNavegacao(caminho: string): boolean {
  return !caminho.startsWith('/sessao/') && !caminho.includes('/imprimir')
}
