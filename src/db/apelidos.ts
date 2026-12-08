/**
 * Como a pessoa CHAMA a comida nem sempre e como o catalogo escreve: "chope",
 * "xtudo", "pf", "ninho", "esfirra". Aqui ficam os apelidos do catalogo de
 * fabrica, por NOME (o id e gerado do nome, igual em marcadores.ts).
 *
 * Fica fora do banco de proposito: o catalogo ja instalado nao e reescrito em
 * toda atualizacao (isso apagaria edicoes da pessoa), entao um apelido guardado
 * so no banco nunca chegaria nos alimentos antigos. Alimento criado pela pessoa
 * pode ter `apelidos` proprios - os dois somam.
 */
const POR_NOME: Record<string, string[]> = {
  'Açaí na tigela (com xarope)': ['açaí', 'acai', 'tigela de açaí', 'bowl de açaí'],
  'Açaí polpa (sem açúcar)': ['açaí', 'acai'],
  'Leite condensado': ['condensado', 'leitinho'],
  'Leite em pó integral': ['ninho', 'leite ninho', 'leite em po'],
  'Paçoca': ['pacoca', 'paçoquinha'],
  'Creme de avelã': ['nutella', 'avelã', 'avela'],
  'Farinha láctea': ['farinha lactea'],
  'Granulado de chocolate': ['confeito', 'chocolate granulado'],
  'Calda de chocolate': ['cobertura', 'calda'],

  'X-burguer': ['xburguer', 'x burguer', 'x-bacon', 'cheeseburger', 'lanche'],
  'X-salada': ['x salada', 'xsalada', 'lanche'],
  'X-tudo': ['x tudo', 'xtudo', 'lanche'],
  'Hambúrguer artesanal (sanduíche)': ['hamburguer', 'burger', 'smash', 'lanche'],
  'Cachorro-quente completo': ['hot dog', 'hotdog', 'cachorro quente', 'lanche'],
  'Pastel frito (carne ou queijo)': ['pastel', 'pastel de feira'],
  'Esfiha de carne': ['esfirra', 'esfiha'],
  'Kibe frito': ['quibe', 'kibe'],
  'Empada de frango': ['empadinha', 'empada'],
  'Misto quente': ['misto', 'queijo quente', 'sanduiche de presunto e queijo'],
  'Pizza calabresa': ['pizza'],
  'Pizza portuguesa': ['pizza'],
  'Pizza de frango com catupiry': ['pizza', 'frango com catupiry'],
  'Pizza de pepperoni': ['pizza', 'peperoni'],
  'Pizza de mussarela': ['pizza', 'muçarela', 'mucarela', 'queijo'],
  'Nuggets de frango': ['nugget', 'nuggets', 'empanado de frango'],
  'Tapioca recheada (queijo e presunto)': ['tapioca de queijo', 'beiju', 'tapioca'],
  'Batata frita de lanchonete': ['fritas', 'batata frita'],
  'Batata frita': ['fritas'],
  'Enroladinho de salsicha': ['enroladinho', 'salsicha', 'salgado'],
  'Folhado de presunto e queijo': ['folhado', 'salgado de festa', 'salgado'],
  'Sanduíche natural de frango': ['lanche natural', 'sanduiche natural'],
  'Coxinha': ['coxinha de frango', 'salgado'],

  'Lasanha à bolonhesa': ['lasanha', 'lasagna'],
  'Strogonoff de frango': ['estrogonofe', 'strogonof', 'estrogonoff'],
  'Feijoada (com carnes)': ['feijoada'],
  'Escondidinho de carne seca': ['escondidinho'],
  'Yakisoba': ['yakissoba', 'macarrao oriental'],
  'Frango à parmegiana': ['parmegiana', 'file a parmegiana', 'parmê'],
  'Prato feito (arroz, feijão, bife e salada)': ['pf', 'marmita', 'marmitex', 'almoço fora', 'comercial'],
  'Sushi (combinado)': ['sushi', 'japa', 'comida japonesa', 'niguiri', 'uramaki'],
  'Temaki de salmão': ['temaki', 'japa'],
  'Hot roll': ['hot', 'hot philadelphia', 'japa'],
  'Macarrão à bolonhesa': ['espaguete', 'massa', 'macarronada'],
  'Picanha grelhada': ['picanha', 'churrasco'],
  'Linguiça toscana grelhada': ['linguica', 'churrasco'],
  'Pão de alho': ['pao de alho', 'churrasco'],
  'Espetinho de carne': ['churrasquinho', 'espeto', 'churrasco'],
  'Costela bovina assada': ['costela', 'churrasco'],

  'Brigadeiro': ['brigadeiros', 'docinho'],
  'Bolo simples': ['bolo', 'bolo de fubá', 'bolo de laranja'],
  'Bolo de chocolate com cobertura': ['bolo', 'bolo de chocolate'],
  'Bolo de cenoura com cobertura': ['bolo', 'bolo de cenoura'],
  'Pudim de leite': ['pudim', 'pudim de leite condensado'],
  'Donut com cobertura': ['donut', 'rosquinha', 'sonho'],
  'Churros de doce de leite': ['churros', 'churro'],
  'Cookie com gotas de chocolate': ['cookie', 'cookies', 'biscoito americano'],
  'Bombom': ['chocolate', 'bombons'],
  'Picolé de fruta': ['picole', 'sorvete', 'sacolé', 'geladinho', 'gelinho'],
  'Picolé cremoso': ['picole', 'sorvete', 'picolé de chocolate'],
  'Sorvete de creme': ['sorvete', 'sorvete de massa'],
  'Brownie': ['brownie'],
  'Doce de leite': ['doce de leite', 'doce'],
  'Goiabada': ['doce de goiaba', 'romeu e julieta'],
  'Barra de cereal': ['barrinha', 'barra de cereais'],
  'Salgadinho de pacote': ['chips', 'snack', 'salgadinho'],
  'Pipoca de micro-ondas': ['pipoca', 'pipoca de cinema'],
  'Chocolate ao leite': ['chocolate', 'barra de chocolate'],
  'Biscoito recheado': ['bolacha recheada', 'bolacha', 'biscoito'],

  'Milk-shake': ['milkshake', 'shake'],
  'Vinho tinto': ['vinho', 'taça de vinho'],
  'Caipirinha': ['caipira', 'caipirinha de limão', 'batida'],
  'Cerveja': ['chope', 'chopp', 'breja', 'long neck'],
  'Cerveja long neck e garrafa': ['chope', 'chopp', 'breja', 'cerveja', 'long neck', 'garrafa'],
  'Destilado (whisky, vodka, cachaça)': ['whisky', 'vodka', 'cachaça', 'cachaca', 'pinga', 'gin', 'rum', 'tequila', 'dose', 'bebida'],
  'Refrigerante cola': ['coca', 'coca-cola', 'refri', 'refrigerante'],
  'Refrigerante zero': ['coca zero', 'refri zero', 'refrigerante diet', 'diet'],
  'Refrigerante guaraná': ['guarana', 'refri', 'refrigerante'],
  'Suco de caixinha': ['suco', 'suco de caixa', 'néctar', 'nectar'],
  'Chá gelado industrializado': ['cha gelado', 'ice tea', 'matte', 'chá mate'],
  'Cappuccino': ['capuccino', 'cafe com chocolate'],
  'Café com leite e açúcar': ['cafe com leite', 'pingado', 'galão', 'meio a meio'],
  'Vitamina de fruta com leite': ['vitamina', 'smoothie', 'batida de fruta'],
  'Isotônico': ['isotonico', 'repositor'],
  'Caldo de cana': ['garapa'],

  'Pão francês': ['pãozinho', 'pao de sal', 'pão de sal', 'pão'],
  'Pão de forma branco': ['pão de forma', 'pao'],
  'Pão de forma integral': ['pão de forma', 'pao'],
  'Macarrão cozido': ['massa', 'espaguete', 'macarronada'],
  'Macarrão instantâneo': ['miojo', 'lamen'],
  'Peito de frango grelhado': ['frango', 'filé de frango', 'file de frango'],
  'Hambúrguer bovino': ['hamburguer', 'carne de hambúrguer'],
  'Ovo mexido (com oleo)': ['ovo', 'ovos'],
  'Whey protein concentrado': ['whey', 'suplemento', 'proteína em pó'],
  'Whey protein isolado': ['whey', 'suplemento', 'proteína em pó'],
}

/** Mesmo recorte da busca: minuscula e sem acento. */
const limpar = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Mesma regra de id do catalogo (seedAlimentos). */
const idDe = (nome: string) =>
  'al_' + nome.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** id do alimento -> apelidos de fabrica. */
export const APELIDOS_POR_ID: Record<string, string[]> = Object.fromEntries(
  Object.entries(POR_NOME).map(([nome, ap]) => [idDe(nome), ap]),
)

/** Exportado so pro teste conferir que todo nome existe no catalogo. */
export const NOMES_COM_APELIDO = Object.keys(POR_NOME)

export interface ComApelidos {
  id: string
  nome: string
  marca?: string
  apelidos?: string[]
}

/** Apelidos de fabrica + os que a pessoa cadastrou no proprio alimento. */
export const apelidosDe = (a: Pick<ComApelidos, 'id' | 'apelidos'>): string[] =>
  [...(APELIDOS_POR_ID[a.id] ?? []), ...(a.apelidos ?? [])]

/**
 * A busca casa pelo nome, pela marca ou por um apelido. `q` e o texto digitado
 * ja limpo (minusculo e sem acento) - quem chama limpa uma vez so e reusa em
 * todos os alimentos da lista.
 */
export function casaBusca(a: ComApelidos, q: string): boolean {
  if (!q) return true
  if (limpar(a.nome).includes(q) || limpar(a.marca ?? '').includes(q)) return true
  return apelidosDe(a).some(ap => limpar(ap).includes(q))
}
