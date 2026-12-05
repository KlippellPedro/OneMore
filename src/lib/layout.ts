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
  /^\/social$/,
  // lista de conversas e a conversa, lado a lado
  /^\/social\/conversa$/,
  /^\/amigos$/,
  /^\/equipe$/,
  /^\/equipe\/aluno\/[^/]+(\/(treino|dieta))?$/,
]

const limpo = (caminho: string) => caminho.replace(/\/+$/, '') || '/'

export function larguraDe(caminho: string): Largura {
  const p = limpo(caminho)
  if (p.startsWith('/sessao/')) return 'celular'
  return LARGAS.some(r => r.test(p)) ? 'larga' : 'estreita'
}

/**
 * Tem a barra de abas de baixo (celular)? A Sessao e as paginas de impressao
 * ficam sem: a primeira e foco total, as outras viram PDF. A conversa tambem:
 * e tela cheia, com a caixa de texto no lugar das abas.
 */
export function temAbas(caminho: string): boolean {
  const p = limpo(caminho)
  return temBarraLateral(p) && p !== '/social/conversa'
}

/**
 * Tem a barra lateral (PC)? So a Sessao e a impressao ficam sem. A conversa
 * tem: no PC ela e uma tela de duas colunas ao lado da barra.
 */
export function temBarraLateral(caminho: string): boolean {
  return !caminho.startsWith('/sessao/') && !caminho.includes('/imprimir')
}

export type Aba = 'inicio' | 'treino' | 'dieta' | 'progresso' | 'social'

/**
 * Qual aba fica acesa em cada rota. E por rota e nao por NavLink porque varias
 * telas moram "dentro" de uma aba sem estarem embaixo do caminho dela: o Diario
 * (glicemia) e da Dieta, Exercicios e Programas sao do Treino, a Equipe e do
 * Social. Perfil, Conta e Configuracoes nao acendem nenhuma: a porta pra elas e
 * o avatar do topo, nao uma aba.
 */
export function abaDe(caminho: string): Aba | null {
  const raiz = limpo(caminho).split('/')[1] ?? ''
  if (raiz === '') return 'inicio'
  if (['treinos', 'exercicios', 'sessao', 'historico'].includes(raiz)) return 'treino'
  if (['dieta', 'alimentos', 'diario'].includes(raiz)) return 'dieta'
  if (raiz === 'progresso') return 'progresso'
  if (['social', 'amigos', 'equipe'].includes(raiz)) return 'social'
  return null
}

/**
 * Tela de cima, pra quando nao ha tela do app pra onde voltar - a pagina foi
 * aberta direto por link de convite, notificacao, atalho do icone ou recarga.
 */
export function paiDe(caminho: string): string {
  const p = limpo(caminho)
  if (/^\/historico\//.test(p)) return '/progresso'
  if (/^\/equipe\/aluno\/[^/]+$/.test(p)) return '/equipe'
  if (/^\/(equipe|amigos)$/.test(p)) return '/social'
  if (p === '/exercicios') return '/treinos'
  if (p === '/alimentos') return '/dieta'
  if (/^\/(lembretes|privacidade)$/.test(p)) return '/configuracoes'
  if (/^\/(conta|configuracoes)$/.test(p)) return '/perfil'
  if (p === '/notificacoes') return '/'
  return p.slice(0, p.lastIndexOf('/')) || '/'
}

/** Formato do esqueleto de carregamento de cada tela (components/Esqueleto.tsx). */
export type VarianteEsqueleto = 'inicio' | 'lista' | 'painel' | 'detalhe'

/** Qual esqueleto combina com a tela do caminho: o formato aproximado do que vai chegar. */
export function varianteDe(caminho: string): VarianteEsqueleto {
  const p = caminho.replace(/\/+$/, '') || '/'
  if (p === '/') return 'inicio'
  if (/^\/(treinos|exercicios|alimentos|social|equipe|notificacoes|treinos\/programas)$/.test(p)) return 'lista'
  if (/^\/(dieta|progresso|perfil)$/.test(p)) return 'painel'
  return 'detalhe'
}
