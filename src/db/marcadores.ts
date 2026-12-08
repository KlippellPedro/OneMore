/**
 * Marcadores do catálogo para ajudar a pessoa a evitar alimentos.
 *
 * Diabetes tipo 1 ja era tratado assim: o app nao da diagnostico nem receita,
 * ele so deixa visivel o que importa (carboidrato) e avisa. A mesma ideia vale
 * pra intolerancia, alergia e escolha alimentar - o app marca, avisa no plano,
 * some das sugestoes de substituicao e nao entra no cardapio gerado.
 *
 * Marcado por NOME e nao por id: o id e gerado por slug e um erro de digitacao
 * passaria despercebido. Aqui, nome que nao existe no catalogo e apontado na
 * hora pelo teste de integridade (npm test).
 */
export type Marcador =
  | 'lactose' | 'leite' | 'gluten' | 'trigo' | 'carne' | 'peixe'
  | 'crustaceos' | 'ovo' | 'amendoim' | 'castanhas' | 'gergelim' | 'soja'

export interface InfoMarcador {
  nome: string
  /** O que a pessoa marca no perfil pra ativar. */
  rotulo: string
  descricao: string
}

export const MARCADORES: Record<Marcador, InfoMarcador> = {
  /**
   * `lactose` e `leite` sao separados de proposito. Se fossem um so, leite e
   * iogurte SEM lactose ficariam escondidos de quem tem intolerancia - que e
   * exatamente quem precisa deles. Entao: lactose = tem lactose de verdade;
   * leite = veio de leite, com ou sem lactose (o que importa pra vegano ou
   * alergia a proteina do leite). Todo alimento com lactose tambem e leite.
   */
  lactose: {
    nome: 'Lactose',
    rotulo: 'Intolerância a lactose',
    descricao:
      'Marca itens do catálogo que costumam conter lactose. Versões identificadas '
      + 'como "sem lactose" continuam aparecendo; confira a composição e escolha '
      + 'conforme sua tolerância e orientação profissional.',
  },
  leite: {
    nome: 'Leite e derivados',
    rotulo: 'Não como derivados de leite',
    descricao:
      'Leite e derivados, inclusive versões sem lactose. Pode servir para alergia '
      + 'à proteína do leite ou escolha alimentar; os rótulos dos produtos variam.',
  },
  gluten: {
    nome: 'Glúten',
    rotulo: 'Doença celíaca ou sensibilidade ao glúten',
    descricao:
      'Marca alimentos do catálogo associados a trigo, cevada, centeio e aveia '
      + 'sem especificação de marca. O catálogo não verifica certificação nem '
      + 'contaminação cruzada; confira os rótulos.',
  },
  trigo: {
    nome: 'Trigo',
    rotulo: 'Alergia ou restrição a trigo',
    descricao: 'Filtro separado de glúten: use para trigo; produtos compostos e marcas exigem conferência do rótulo.',
  },
  carne: { nome: 'Carne', rotulo: 'Não como carne', descricao: 'Boi, porco e aves, incluindo embutidos.' },
  peixe: { nome: 'Peixe', rotulo: 'Alergia ou restrição a peixe', descricao: 'Peixes e produtos de peixe do catálogo; não inclui camarão.' },
  crustaceos: { nome: 'Crustáceos', rotulo: 'Alergia ou restrição a crustáceos', descricao: 'Crustáceos do catálogo, como camarão. Moluscos não estão cadastrados como categoria separada.' },
  ovo: { nome: 'Ovo', rotulo: 'Alergia ou restrição a ovo', descricao: 'Ovo e o que leva ovo, como maionese e albumina.' },
  amendoim: { nome: 'Amendoim', rotulo: 'Alergia a amendoim', descricao: 'Amendoim e derivados.' },
  castanhas: { nome: 'Castanhas e nozes', rotulo: 'Alergia ou restrição a castanhas', descricao: 'Itens do catálogo: castanha-do-pará, castanha-de-caju, amêndoas, nozes e creme de avelã. Outras espécies não estão cadastradas.' },
  gergelim: { nome: 'Gergelim', rotulo: 'Alergia ou restrição a gergelim', descricao: 'Gergelim do catálogo; produtos industrializados podem conter derivados ou traços não descritos aqui.' },
  soja: { nome: 'Soja', rotulo: 'Alergia ou restrição a soja', descricao: 'Soja e derivados, incluindo shoyu.' },
}

/** Alimentos de cada marcador, pelo NOME exato do catalogo. */
const POR_MARCADOR: Record<Marcador, string[]> = {
  lactose: [
    'Leite integral', 'Leite desnatado', 'Iogurte natural integral',
    'Iogurte natural desnatado', 'Iogurte grego', 'Queijo minas frescal',
    'Queijo mussarela', 'Queijo prato', 'Requeijão cremoso', 'Queijo cottage',
    'Ricota', 'Creme de leite', 'Manteiga', 'Pão de queijo', 'Queijo coalho',
    'Kefir de leite', 'Whey protein concentrado', 'Whey protein isolado',
    'Caseína', 'Barra de proteína', 'Hipercalórico', 'Chocolate ao leite',
    'Sorvete de creme', 'Pizza de mussarela',
    // fora do plano
    'Leite condensado', 'Leite em pó integral', 'Creme de avelã', 'Farinha láctea',
    'Misto quente', 'Pizza calabresa', 'Pizza portuguesa', 'Pizza de frango com catupiry',
    'Pizza de pepperoni', 'X-burguer', 'X-salada', 'X-tudo', 'Hambúrguer artesanal (sanduíche)',
    'Pastel frito (carne ou queijo)', 'Tapioca recheada (queijo e presunto)',
    'Folhado de presunto e queijo', 'Lasanha à bolonhesa', 'Strogonoff de frango',
    'Escondidinho de carne seca', 'Frango à parmegiana', 'Hot roll', 'Pão de alho',
    'Brigadeiro', 'Bolo simples', 'Bolo de chocolate com cobertura',
    'Bolo de cenoura com cobertura', 'Pudim de leite', 'Milk-shake', 'Donut com cobertura',
    'Churros de doce de leite', 'Cookie com gotas de chocolate', 'Bombom', 'Picolé cremoso',
    'Brownie', 'Doce de leite', 'Cappuccino', 'Café com leite e açúcar',
    'Vitamina de fruta com leite',
  ],
  // tudo que tem lactose entra aqui tambem (somado abaixo), mais o que veio de
  // leite mas teve a lactose quebrada
  leite: ['Leite sem lactose integral', 'Iogurte sem lactose'],
  gluten: [
    'Macarrão cozido', 'Pão francês', 'Pão de forma integral', 'Pão de forma branco',
    'Aveia em flocos', 'Granola', 'Macarrão instantâneo', 'Panqueca de aveia',
    'Torrada integral', 'Biscoito recheado', 'Bolacha água e sal',
    'Pizza de mussarela', 'Coxinha', 'Shoyu', 'Barra de proteína', 'Cerveja',
    // fora do plano (sushi nao entra: o gluten ali vem do shoyu, que ja e marcado)
    'Farinha láctea', 'Misto quente', 'Pizza calabresa', 'Pizza portuguesa',
    'Pizza de frango com catupiry', 'Pizza de pepperoni', 'X-burguer', 'X-salada', 'X-tudo',
    'Hambúrguer artesanal (sanduíche)', 'Cachorro-quente completo',
    'Pastel frito (carne ou queijo)', 'Esfiha de carne', 'Kibe frito', 'Empada de frango',
    'Nuggets de frango', 'Enroladinho de salsicha', 'Folhado de presunto e queijo',
    'Sanduíche natural de frango', 'Lasanha à bolonhesa', 'Yakisoba', 'Frango à parmegiana',
    'Hot roll', 'Macarrão à bolonhesa', 'Pão de alho', 'Bolo simples',
    'Bolo de chocolate com cobertura', 'Bolo de cenoura com cobertura', 'Donut com cobertura',
    'Churros de doce de leite', 'Cookie com gotas de chocolate', 'Brownie', 'Barra de cereal',
    'Cerveja long neck e garrafa',
  ],
  trigo: [
    'Macarrão cozido', 'Pão francês', 'Pão de forma integral', 'Pão de forma branco',
    'Macarrão instantâneo', 'Torrada integral', 'Biscoito recheado',
    'Bolacha água e sal', 'Pizza de mussarela', 'Coxinha', 'Shoyu',
    // fora do plano
    'Farinha láctea', 'Misto quente', 'Pizza calabresa', 'Pizza portuguesa',
    'Pizza de frango com catupiry', 'Pizza de pepperoni', 'X-burguer', 'X-salada', 'X-tudo',
    'Hambúrguer artesanal (sanduíche)', 'Cachorro-quente completo',
    'Pastel frito (carne ou queijo)', 'Esfiha de carne', 'Kibe frito', 'Empada de frango',
    'Nuggets de frango', 'Enroladinho de salsicha', 'Folhado de presunto e queijo',
    'Sanduíche natural de frango', 'Lasanha à bolonhesa', 'Yakisoba', 'Frango à parmegiana',
    'Hot roll', 'Macarrão à bolonhesa', 'Pão de alho', 'Bolo simples',
    'Bolo de chocolate com cobertura', 'Bolo de cenoura com cobertura', 'Donut com cobertura',
    'Churros de doce de leite', 'Cookie com gotas de chocolate', 'Brownie',
  ],
  carne: [
    'Peito de frango desfiado', 'Coração de frango grelhado',
    'Fígado bovino grelhado', 'Músculo bovino cozido',
    'Carne seca dessalgada cozida',
    'Peito de frango grelhado', 'Coxa de frango sem pele cozida',
    'Sobrecoxa assada sem pele', 'Peito de frango sem pele cozido', 'Patinho grelhado', 'Alcatra grelhada',
    'Coxão mole cozido', 'Contrafilé grelhado', 'Carne moida (acém) refogada',
    'Lombo suíno assado', 'Bisteca suina grelhada', 'Peito de peru defumado',
    'Presunto magro', 'Linguiça calabresa', 'Bacon frito', 'Hambúrguer bovino',
    // fora do plano (pastel e recheios mistos entram: na duvida, avisa)
    'Cachorro-quente completo', 'X-burguer', 'X-salada', 'X-tudo',
    'Hambúrguer artesanal (sanduíche)', 'Pastel frito (carne ou queijo)', 'Esfiha de carne',
    'Kibe frito', 'Empada de frango', 'Misto quente', 'Pizza calabresa', 'Pizza portuguesa',
    'Pizza de frango com catupiry', 'Pizza de pepperoni', 'Nuggets de frango',
    'Tapioca recheada (queijo e presunto)', 'Enroladinho de salsicha',
    'Folhado de presunto e queijo', 'Sanduíche natural de frango', 'Lasanha à bolonhesa',
    'Strogonoff de frango', 'Feijoada (com carnes)', 'Escondidinho de carne seca', 'Yakisoba',
    'Frango à parmegiana', 'Prato feito (arroz, feijão, bife e salada)',
    'Macarrão à bolonhesa', 'Picanha grelhada', 'Linguiça toscana grelhada',
    'Espetinho de carne', 'Costela bovina assada',
    'Coxinha',
  ],
  peixe: [
    'File de merluza grelhado', 'Tilápia grelhada', 'Salmão grelhado', 'Sardinha em lata (drenada)',
    'Atum em lata na água', 'Sushi (combinado)', 'Temaki de salmão', 'Hot roll',
  ],
  crustaceos: ['Camarão cozido'],
  ovo: [
    'Ovo de codorna cozido', 'Ovo de galinha cozido', 'Ovo mexido (com oleo)', 'Clara de ovo',
    'Albumina', 'Maionese', 'Panqueca de aveia',
    'X-tudo', 'Pizza portuguesa', 'Lasanha à bolonhesa', 'Frango à parmegiana',
    'Sanduíche natural de frango', 'Bolo simples', 'Bolo de chocolate com cobertura',
    'Bolo de cenoura com cobertura', 'Pudim de leite', 'Donut com cobertura',
    'Cookie com gotas de chocolate', 'Brownie',
  ],
  amendoim: ['Amendoim', 'Pasta de amendoim integral', 'Paçoca'],
  castanhas: [
    'Castanha do Para', 'Castanha de caju', 'Amêndoas', 'Nozes',
    'Leite de amendoas sem açúcar', 'Pasta de castanha de caju', 'Creme de avelã',
  ],
  gergelim: ['Gergelim'],
  soja: [
    'Soja cozida', 'Tofu', 'Oleo de soja', 'Shoyu', 'Proteína de soja texturizada (hidratada)',
    // fora do plano: vai shoyu no prato
    'Yakisoba', 'Sushi (combinado)', 'Temaki de salmão', 'Hot roll',
  ],
}

const idDe = (nome: string) =>
  'al_' + nome.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** id do alimento -> marcadores que ele carrega. */
export const MARCADORES_POR_ALIMENTO: Record<string, Marcador[]> = (() => {
  const m: Record<string, Marcador[]> = {}
  const por = { ...POR_MARCADOR, leite: [...POR_MARCADOR.leite, ...POR_MARCADOR.lactose] }
  for (const [marcador, nomes] of Object.entries(por)) {
    for (const nome of nomes) {
      const id = idDe(nome)
      ;(m[id] ??= []).push(marcador as Marcador)
    }
  }
  return m
})()

/** Exportado so pro teste de integridade conferir que todo nome existe. */
export const NOMES_MARCADOS = POR_MARCADOR

export const marcadoresDe = (alimentoId: string): Marcador[] =>
  MARCADORES_POR_ALIMENTO[alimentoId] ?? []

/** Atalhos: marcar "vegetariano" liga os marcadores certos de uma vez. */
export const PRESETS: { id: string; nome: string; marcadores: Marcador[] }[] = [
  { id: 'vegetariano', nome: 'Vegetariano', marcadores: ['carne', 'peixe', 'crustaceos'] },
  { id: 'vegano', nome: 'Vegano', marcadores: ['carne', 'peixe', 'crustaceos', 'ovo', 'leite'] },
  { id: 'sem-lactose', nome: 'Sem lactose', marcadores: ['lactose'] },
  { id: 'sem-gluten', nome: 'Sem glúten', marcadores: ['gluten'] },
]
