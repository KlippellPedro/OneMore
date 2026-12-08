import type { Alimento } from './types'

/**
 * [nome, categoria, kcal, prot, carb, gord, fibra, sodio, medidas, unidade?, fonte?]
 *
 * `sodio` e em MILIGRAMAS por 100 g e vale pro alimento COMO ESTA - sem sal
 * adicionado. Arroz e feijao cozidos aparecem com ~2 mg porque e isso que o
 * grao tem: o sal da panela nao esta aqui, ele e lancado separado como "Sal de
 * cozinha". Fingir um valor medio de sal caseiro daria um numero errado pra
 * todo mundo.
 *
 * Todo item declara a `fonte` dos numeros:
 *  - FONTE_TACO: kcal, proteina, carboidrato, gordura, fibra e sodio sao os da
 *    TACO 4a ed., conferidos item a item. "Tr" (traco) da TACO virou 0 e, onde a
 *    TACO nao traz o dado (NA), ficou o valor que ja estava. A TACO publica o
 *    alimento como foi analisado: o cuscuz de milho vem COM sal (248 mg) e a
 *    castanha de caju e a amendoa vem torradas e salgadas. Onde o nome cobre mais
 *    de um item dela, valeu o mais comum: pastel de carne frito (o de queijo tem
 *    422 kcal e 48,1 g de carboidrato), goiabada em pasta (nao a cascao), picanha
 *    com gordura. A TACO calcula a kcal sem a fibra: e por isso que a feijoada
 *    (117 kcal, 11,6 g de carboidrato, 5,1 g de fibra) fecha.
 *  - FONTE_MEDIA: a TACO nao tem o equivalente (produto de marca, prato,
 *    suplemento, ou so existe cru/em outro preparo): referencia tipica, que
 *    varia com a receita e a marca.
 */
type Linha = [string, string, number, number, number, number, number | null, number | null, string, ('g' | 'ml')?, string?]

const FONTE_TACO = 'TACO 4ª ed. (NEPA/UNICAMP, 2011)'
/** Sem equivalente na TACO (lanchonete, restaurante, festa, marca, suplemento): media de referencia, varia com receita e marca. */
export const FONTE_MEDIA = 'Média de referência (varia com a receita, a marca e a porção)'

const L: Linha[] = [
  /* ------------------------- CARBOIDRATOS ------------------------- */
  ['Arroz branco cozido', 'Carboidratos', 128, 2.5, 28.1, 0.2, 1.6, 1.2, 'colher de sopa:25|escumadeira:80|prato (porção):150', undefined, FONTE_TACO],
  ['Arroz integral cozido', 'Carboidratos', 124, 2.6, 25.8, 1.0, 2.7, 1.2, 'colher de sopa:25|escumadeira:80|prato (porção):150', undefined, FONTE_TACO],
  ['Macarrão cozido', 'Carboidratos', 158, 5.8, 30.9, 1.1, 1.8, 1, 'pegador:80|prato (porção):200', undefined, FONTE_MEDIA],
  ['Batata inglesa cozida', 'Carboidratos', 52, 1.2, 11.9, 0.0, 1.3, 2, 'unidade média:135|colher de sopa:30', undefined, FONTE_TACO],
  ['Batata doce cozida', 'Carboidratos', 77, 0.6, 18.4, 0.1, 2.2, 3, 'unidade média:150|fatia:40', undefined, FONTE_TACO],
  ['Mandioca cozida', 'Carboidratos', 125, 0.6, 30.1, 0.3, 1.6, 0.9, 'pedaco medio:80', undefined, FONTE_TACO],
  ['Pão francês', 'Carboidratos', 300, 8.0, 58.6, 3.1, 2.3, 648, 'unidade:50|metade:25', undefined, FONTE_TACO],
  ['Pão de forma integral', 'Carboidratos', 253, 9.4, 49.9, 3.7, 6.9, 506, 'fatia:25|2 fatias:50', undefined, FONTE_TACO],
  ['Pão de forma branco', 'Carboidratos', 269, 8.0, 51.0, 3.5, 2.3, 500, 'fatia:25|2 fatias:50', undefined, FONTE_MEDIA],
  ['Tapioca (goma hidratada)', 'Carboidratos', 240, 0.0, 60.0, 0.0, 0.5, 1, 'colher de sopa:20|beiju medio:60', undefined, FONTE_MEDIA],
  ['Aveia em flocos', 'Carboidratos', 394, 13.9, 66.6, 8.5, 9.1, 5, 'colher de sopa:15|xicara:80', undefined, FONTE_TACO],
  ['Granola', 'Carboidratos', 471, 8.9, 63.0, 20.0, 6.0, 30, 'colher de sopa:15|xicara:60', undefined, FONTE_MEDIA],
  ['Cuscuz de milho cozido', 'Carboidratos', 113, 2.2, 25.3, 0.7, 2.1, 248, 'fatia:80|prato:150', undefined, FONTE_TACO],
  ['Pão de queijo', 'Carboidratos', 363, 5.1, 34.2, 24.6, 0.6, 773, 'unidade pequena:20|unidade grande:50', undefined, FONTE_TACO],
  ['Farofa pronta', 'Carboidratos', 406, 2.1, 80.3, 9.1, 7.8, 575, 'colher de sopa:15', undefined, FONTE_TACO],
  ['Macarrão instantâneo', 'Carboidratos', 436, 8.8, 62.4, 17.2, 5.6, 1515.5, 'pacote:80', undefined, FONTE_TACO],
  ['Panqueca de aveia', 'Carboidratos', 190, 9.0, 22.0, 6.0, 3.0, 120, 'unidade:70', undefined, FONTE_MEDIA],
  ['Torrada integral', 'Carboidratos', 380, 11.0, 70.0, 6.0, 6.0, 600, 'unidade:8', undefined, FONTE_MEDIA],

  ['Polvilho doce', 'Carboidratos', 351, 0.4, 86.8, 0.0, 0.2, 2, 'colher de sopa:12', undefined, FONTE_TACO],
  ['Farinha de mandioca', 'Carboidratos', 361, 1.6, 87.9, 0.3, 6.4, 1, 'colher de sopa:15', undefined, FONTE_TACO],
  ['Inhame cozido', 'Carboidratos', 97, 2.1, 23.2, 0.1, 1.7, 8, 'pedaco medio:80', undefined, FONTE_MEDIA],
  ['Quinoa cozida', 'Carboidratos', 120, 4.4, 21.3, 1.9, 2.8, 7, 'colher de sopa:25|escumadeira:80', undefined, FONTE_MEDIA],
  ['Milho de pipoca (estourada)', 'Carboidratos', 387, 12.9, 77.9, 4.5, 14.5, 4, 'xicara:8', undefined, FONTE_MEDIA],
  ['Batata baroa cozida', 'Carboidratos', 80, 0.9, 18.9, 0.2, 1.8, 2, 'pedaco medio:70', undefined, FONTE_TACO],
  ['Cará cozido', 'Carboidratos', 78, 1.5, 18.9, 0.1, 2.6, 1, 'pedaco medio:80', undefined, FONTE_TACO],

  /* ------------------------- PROTEINAS ------------------------- */
  ['Peito de frango grelhado', 'Proteínas', 159, 32.0, 0.0, 2.5, 0, 50, 'file medio:120|file grande:180', undefined, FONTE_TACO],
  ['Peito de frango sem pele cozido', 'Proteínas', 162.9, 31.5, 0, 3.2, null, 36.2, '', undefined, FONTE_TACO],
  ['Coxa de frango sem pele cozida', 'Proteínas', 167, 26.9, 0.0, 5.8, 0, 64, 'unidade:70', undefined, FONTE_TACO],
  ['Sobrecoxa assada sem pele', 'Proteínas', 233, 29.2, 0.0, 12.0, 0, 106, 'unidade:90', undefined, FONTE_TACO],
  ['Ovo de galinha cozido', 'Proteínas', 146, 13.3, 0.6, 9.5, 0, 146, 'unidade:50|gema:17|clara:33', undefined, FONTE_TACO],
  ['Ovo mexido (com oleo)', 'Proteínas', 196, 13.0, 1.0, 15.0, 0, 150, 'unidade:55', undefined, FONTE_MEDIA],
  ['Clara de ovo', 'Proteínas', 52, 10.9, 0.7, 0.2, 0, 166, 'unidade:33|copo:240', undefined, FONTE_MEDIA],
  ['Patinho grelhado', 'Proteínas', 219, 35.9, 0.0, 7.3, null, 60.3, 'bife medio:100', undefined, FONTE_TACO],
  ['Alcatra grelhada', 'Proteínas', 241, 31.9, 0.0, 11.6, 0, 52, 'bife medio:120', undefined, FONTE_TACO],
  ['Coxão mole cozido', 'Proteínas', 219, 32.4, 0.0, 8.9, 0, 44, 'porcao:100', undefined, FONTE_TACO],
  ['Contrafilé grelhado', 'Proteínas', 278, 32.4, 0.0, 15.5, 0, 57, 'bife medio:130', undefined, FONTE_TACO],
  ['Carne moida (acém) refogada', 'Proteínas', 212, 26.7, 0.0, 10.9, 0, 52, 'colher de sopa:25|concha:90', undefined, FONTE_TACO],
  ['Lombo suíno assado', 'Proteínas', 210, 35.7, 0.0, 6.4, 0, 39, 'fatia:80', undefined, FONTE_TACO],
  ['Bisteca suina grelhada', 'Proteínas', 280, 28.9, 0.0, 17.4, 0, 51, 'unidade:110', undefined, FONTE_TACO],
  ['Tilápia grelhada', 'Proteínas', 128, 26.2, 0.0, 2.0, 0, 52, 'file medio:120', undefined, FONTE_MEDIA],
  ['Salmão grelhado', 'Proteínas', 243, 26.1, 0.0, 14.5, 0, 96, 'posta:130', undefined, FONTE_TACO],
  ['Sardinha em lata (drenada)', 'Proteínas', 208, 24.6, 0.0, 11.5, 0, 400, 'lata drenada:85|unidade:25', undefined, FONTE_MEDIA],
  ['Atum em lata na água', 'Proteínas', 116, 26.0, 0.0, 1.0, 0, 320, 'lata drenada:120|colher de sopa:20', undefined, FONTE_MEDIA],
  ['Camarão cozido', 'Proteínas', 90, 19.0, 0.0, 1.0, 0, 367, 'porcao:100', undefined, FONTE_TACO],
  ['Peito de peru defumado', 'Proteínas', 110, 18.0, 3.0, 3.0, 0, 1100, 'fatia:15', undefined, FONTE_MEDIA],
  ['Presunto magro', 'Proteínas', 94, 14.3, 2.1, 2.7, 0, 1039, 'fatia:15', undefined, FONTE_TACO],
  ['Linguiça calabresa', 'Proteínas', 296, 20.0, 2.0, 23.0, 0, 1300, 'gomo:50|rodela:10', undefined, FONTE_MEDIA],
  ['Bacon frito', 'Proteínas', 541, 37.0, 0.0, 43.0, 0, 1800, 'fatia:10', undefined, FONTE_MEDIA],
  ['Hambúrguer bovino', 'Proteínas', 258, 20.0, 6.3, 17.0, 0, 1252, 'unidade:80', undefined, FONTE_TACO],

  ['File de merluza grelhado', 'Proteínas', 122, 26.6, 0.0, 0.9, 0, 120, 'file medio:120', undefined, FONTE_TACO],
  ['Peito de frango desfiado', 'Proteínas', 163, 31.5, 0.0, 3.2, 0, 36, 'colher de sopa:25|xicara:120', undefined, FONTE_TACO],
  ['Coração de frango grelhado', 'Proteínas', 207, 22.4, 0.6, 12.1, 0, 128, 'unidade:12', undefined, FONTE_TACO],
  ['Fígado bovino grelhado', 'Proteínas', 225, 29.9, 4.2, 9.0, 0, 82, 'bife medio:100', undefined, FONTE_TACO],
  ['Músculo bovino cozido', 'Proteínas', 194, 31.2, 0.0, 6.7, 0, 62, 'pedaco medio:100', undefined, FONTE_TACO],
  ['Ovo de codorna cozido', 'Proteínas', 158, 13.1, 0.4, 11.1, 0, 141, 'unidade:10', undefined, FONTE_MEDIA],
  ['Carne seca dessalgada cozida', 'Proteínas', 211, 31.0, 0.0, 9.0, 0, 1200, 'pedaco medio:80', undefined, FONTE_MEDIA],

  /* ------------------------- LEGUMINOSAS ------------------------- */
  ['Feijão carioca cozido', 'Leguminosas', 76, 4.8, 13.6, 0.5, 8.5, 1.8, 'concha média:80|colher de sopa:25', undefined, FONTE_TACO],
  ['Feijão preto cozido', 'Leguminosas', 77, 4.5, 14.0, 0.5, 8.4, 1.9, 'concha média:80|colher de sopa:25', undefined, FONTE_TACO],
  ['Lentilha cozida', 'Leguminosas', 93, 6.3, 16.3, 0.5, 7.9, 1, 'concha média:80|colher de sopa:25', undefined, FONTE_TACO],
  ['Grão de bico cozido', 'Leguminosas', 164, 8.9, 27.4, 2.6, 7.6, 6, 'concha média:80|colher de sopa:25', undefined, FONTE_MEDIA],
  ['Soja cozida', 'Leguminosas', 172, 18.2, 8.4, 9.0, 6.0, 2, 'colher de sopa:25', undefined, FONTE_MEDIA],
  ['Tofu', 'Leguminosas', 64, 6.6, 2.1, 4.0, 0.8, 1, 'fatia:40|porcao:100', undefined, FONTE_TACO],
  ['Ervilha cozida', 'Leguminosas', 81, 5.4, 14.5, 0.4, 5.1, 3, 'colher de sopa:20', undefined, FONTE_MEDIA],

  ['Feijão fradinho cozido', 'Leguminosas', 78, 5.1, 13.5, 0.6, 7.5, 1.0, 'concha média:80', undefined, FONTE_TACO],
  ['Feijão jalo cozido', 'Leguminosas', 92.7, 6.1, 16.5, 0.5, 13.9, 0.5, '', undefined, FONTE_TACO],
  ['Proteína de soja texturizada (hidratada)', 'Leguminosas', 96, 15.0, 6.0, 1.0, 4.0, 10, 'colher de sopa:20|xicara:90', undefined, FONTE_MEDIA],

  /* ------------------------- LATICINIOS ------------------------- */
  ['Leite integral', 'Laticínios', 61, 3.2, 4.7, 3.3, 0, 50, 'copo (200 ml):200|xicara:240', 'ml', FONTE_MEDIA],
  ['Leite desnatado', 'Laticínios', 35, 3.4, 4.9, 0.2, 0, 52, 'copo (200 ml):200|xicara:240', 'ml', FONTE_MEDIA],
  ['Iogurte natural integral', 'Laticínios', 51, 4.1, 1.9, 3.0, 0, 52, 'pote:170|copo:200', undefined, FONTE_TACO],
  ['Iogurte natural desnatado', 'Laticínios', 41, 3.8, 5.8, 0.3, 0, 60, 'pote:170', undefined, FONTE_TACO],
  ['Iogurte grego', 'Laticínios', 97, 9.0, 4.0, 5.0, 0, 40, 'pote:130', undefined, FONTE_MEDIA],
  ['Queijo minas frescal', 'Laticínios', 264, 17.4, 3.2, 20.2, 0, 31, 'fatia:30', undefined, FONTE_TACO],
  ['Queijo mussarela', 'Laticínios', 330, 22.6, 3.0, 25.2, 0, 581, 'fatia:20', undefined, FONTE_TACO],
  ['Queijo prato', 'Laticínios', 360, 22.7, 1.9, 29.1, 0, 580, 'fatia:20', undefined, FONTE_TACO],
  ['Requeijão cremoso', 'Laticínios', 257, 9.6, 2.4, 23.4, 0, 558, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Queijo cottage', 'Laticínios', 98, 11.0, 3.4, 4.3, 0, 380, 'colher de sopa:30|pote:200', undefined, FONTE_MEDIA],
  ['Ricota', 'Laticínios', 140, 12.6, 3.8, 8.1, 0, 283, 'fatia:30', undefined, FONTE_TACO],
  ['Creme de leite', 'Laticínios', 221, 1.5, 4.5, 22.5, 0, 52, 'colher de sopa:15|caixinha:200', undefined, FONTE_TACO],
  ['Manteiga', 'Laticínios', 726, 0.4, 0.1, 82.4, 0, 579, 'colher de cha:5|ponta de faca:3', undefined, FONTE_TACO],

  ['Leite sem lactose integral', 'Laticínios', 61, 3.2, 4.7, 3.3, 0, 50, 'copo (200 ml):200', 'ml', FONTE_MEDIA],
  ['Iogurte sem lactose', 'Laticínios', 51, 4.1, 5.5, 1.5, 0, 50, 'pote:170', undefined, FONTE_MEDIA],
  ['Queijo coalho', 'Laticínios', 300, 24.0, 2.0, 22.0, 0, 700, 'espeto:60|fatia:30', undefined, FONTE_MEDIA],
  ['Kefir de leite', 'Laticínios', 55, 3.3, 4.5, 2.5, 0, 50, 'copo (200 ml):200', 'ml', FONTE_MEDIA],

  /* ------------------------- FRUTAS ------------------------- */
  ['Banana prata', 'Frutas', 98, 1.3, 26.0, 0.1, 2.0, 0, 'unidade média:70|unidade grande:100', undefined, FONTE_TACO],
  ['Banana nanica', 'Frutas', 92, 1.4, 23.8, 0.1, 1.9, 0, 'unidade média:85', undefined, FONTE_TACO],
  ['Banana-da-terra crua', 'Frutas', 128, 1.4, 33.7, 0.2, 1.5, null, '', undefined, FONTE_TACO],
  ['Maçã', 'Frutas', 56, 0.3, 15.2, 0.0, 1.3, 0, 'unidade média:130', undefined, FONTE_TACO],
  ['Laranja', 'Frutas', 45, 1.0, 11.5, 0.1, 1.1, 0, 'unidade média:180', undefined, FONTE_TACO],
  ['Mamão papaia', 'Frutas', 40, 0.5, 10.4, 0.1, 1.0, 2, 'metade:170|fatia:100', undefined, FONTE_TACO],
  ['Melancia', 'Frutas', 33, 0.9, 8.1, 0.0, 0.1, 0, 'fatia:200', undefined, FONTE_TACO],
  ['Abacaxi', 'Frutas', 48, 0.9, 12.3, 0.1, 1.0, 0, 'fatia:75', undefined, FONTE_TACO],
  ['Manga', 'Frutas', 64, 0.4, 16.7, 0.3, 1.6, 1, 'unidade média:200', undefined, FONTE_TACO],
  ['Uva', 'Frutas', 53, 0.7, 13.6, 0.2, 0.9, 0, 'cacho pequeno:100|unidade:6', undefined, FONTE_TACO],
  ['Morango', 'Frutas', 30, 0.9, 6.8, 0.3, 1.7, 0, 'unidade:12|xicara:150', undefined, FONTE_TACO],
  ['Abacate', 'Frutas', 96, 1.2, 6.0, 8.4, 6.3, 0, 'colher de sopa:25|metade:100', undefined, FONTE_TACO],
  ['Pera', 'Frutas', 53, 0.6, 14.0, 0.1, 3.0, 0, 'unidade média:130', undefined, FONTE_TACO],
  ['Melão', 'Frutas', 29, 0.7, 7.5, 0.0, 0.3, 11, 'fatia:150', undefined, FONTE_TACO],
  ['Kiwi', 'Frutas', 51, 1.3, 11.5, 0.6, 2.7, 0, 'unidade:75', undefined, FONTE_TACO],
  ['Açaí polpa (sem açúcar)', 'Frutas', 58, 0.8, 6.2, 3.9, 2.6, 5, 'polpa:100', undefined, FONTE_TACO],

  ['Goiaba', 'Frutas', 54, 1.1, 13.0, 0.4, 6.2, 0, 'unidade média:130', undefined, FONTE_TACO],
  ['Tangerina', 'Frutas', 38, 0.8, 9.6, 0.1, 0.9, 0, 'unidade média:130', undefined, FONTE_TACO],
  ['Maracujá (polpa)', 'Frutas', 68, 2.0, 12.3, 2.1, 1.1, 2, 'unidade média:60', undefined, FONTE_TACO],
  ['Ameixa fresca', 'Frutas', 53, 0.8, 13.9, 0.0, 2.4, 0, 'unidade média:65', undefined, FONTE_TACO],
  ['Tâmara seca', 'Frutas', 282, 2.5, 75.0, 0.4, 8.0, 2, 'unidade:8', undefined, FONTE_MEDIA],
  ['Banana passa', 'Frutas', 318, 3.0, 80.0, 0.6, 7.0, 3, 'unidade:20', undefined, FONTE_MEDIA],

  /* ------------------------- VERDURAS E LEGUMES ------------------------- */
  ['Alface', 'Verduras e legumes', 14, 1.7, 2.4, 0.1, 2.3, 4, 'folha:10|prato:60', undefined, FONTE_TACO],
  ['Tomate', 'Verduras e legumes', 15, 1.1, 3.1, 0.2, 1.2, 1, 'unidade média:90|fatia:15', undefined, FONTE_TACO],
  ['Cenoura crua', 'Verduras e legumes', 34, 1.3, 7.7, 0.2, 3.2, 3, 'unidade média:70|colher de sopa:20', undefined, FONTE_TACO],
  ['Brócolis cozido', 'Verduras e legumes', 25, 2.1, 4.4, 0.5, 3.4, 2, 'colher de sopa:20|prato:80', undefined, FONTE_TACO],
  ['Couve refogada', 'Verduras e legumes', 90, 1.7, 8.7, 6.6, 5.7, 11, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Abobrinha cozida', 'Verduras e legumes', 15, 1.1, 3.0, 0.2, 1.6, 1, 'colher de sopa:25', undefined, FONTE_TACO],
  ['Chuchu cozido', 'Verduras e legumes', 19, 0.4, 4.8, 0.0, 1.0, 2, 'colher de sopa:25', undefined, FONTE_TACO],
  ['Beterraba cozida', 'Verduras e legumes', 32, 1.3, 7.2, 0.1, 1.9, 23, 'colher de sopa:25', undefined, FONTE_TACO],
  ['Pepino', 'Verduras e legumes', 10, 0.9, 2.0, 0.0, 1.1, 0, 'unidade:120|fatia:8', undefined, FONTE_TACO],
  ['Cebola', 'Verduras e legumes', 39, 1.7, 8.9, 0.1, 2.2, 1, 'unidade média:80|colher de sopa:15', undefined, FONTE_TACO],
  ['Espinafre refogado', 'Verduras e legumes', 67, 2.7, 4.2, 5.4, 2.5, 47, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Repolho', 'Verduras e legumes', 17, 0.9, 3.9, 0.1, 1.9, 4, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Vagem cozida', 'Verduras e legumes', 25, 1.8, 5.3, 0.2, 2.4, 4, 'colher de sopa:20', undefined, FONTE_MEDIA],
  ['Berinjela cozida', 'Verduras e legumes', 19, 0.7, 4.5, 0.1, 2.5, 1, 'colher de sopa:25', undefined, FONTE_TACO],
  ['Milho verde cozido', 'Verduras e legumes', 98, 3.2, 18.8, 1.0, 3.9, 15, 'colher de sopa:20|espiga:90', undefined, FONTE_MEDIA],

  ['Abóbora cozida', 'Verduras e legumes', 48, 1.4, 10.8, 0.7, 2.5, 1, 'colher de sopa:30|prato:120', undefined, FONTE_TACO],
  ['Quiabo cozido', 'Verduras e legumes', 30, 1.9, 6.4, 0.3, 3.2, 5, 'colher de sopa:25', undefined, FONTE_MEDIA],
  ['Rúcula', 'Verduras e legumes', 13, 1.8, 2.2, 0.1, 1.7, 9, 'prato:40', undefined, FONTE_TACO],
  ['Couve-flor cozida', 'Verduras e legumes', 19, 1.2, 3.9, 0.3, 2.1, 2, 'prato:80', undefined, FONTE_TACO],
  ['Pimentão', 'Verduras e legumes', 21, 1.1, 4.9, 0.2, 2.6, 0, 'unidade média:100', undefined, FONTE_TACO],
  ['Cogumelo (champignon)', 'Verduras e legumes', 22, 3.1, 3.3, 0.3, 1.0, 5, 'colher de sopa:20', undefined, FONTE_MEDIA],

  /* ------------------------- GORDURAS E OLEAGINOSAS ------------------------- */
  ['Azeite de oliva', 'Gorduras', 884, 0.0, 0.0, 100.0, 0, 1, 'colher de sopa:13|fio:5', 'ml', FONTE_TACO],
  ['Oleo de soja', 'Gorduras', 884, 0.0, 0.0, 100.0, 0, 0, 'colher de sopa:13', 'ml', FONTE_TACO],
  ['Castanha do Para', 'Gorduras', 643, 14.5, 15.1, 63.5, 7.9, 1, 'unidade:5', undefined, FONTE_TACO],
  ['Castanha de caju', 'Gorduras', 570, 18.5, 29.1, 46.3, 3.7, 125, 'unidade:2|punhado:30', undefined, FONTE_TACO],
  ['Amendoim', 'Gorduras', 544, 27.2, 20.3, 43.9, 8.0, 0, 'punhado:30|colher de sopa:12', undefined, FONTE_TACO],
  ['Amêndoas', 'Gorduras', 581, 18.6, 29.5, 47.3, 11.6, 279, 'unidade:1.2|punhado:28', undefined, FONTE_TACO],
  ['Nozes', 'Gorduras', 620, 14.0, 18.4, 59.4, 7.2, 5, 'unidade:5', undefined, FONTE_TACO],
  ['Pasta de amendoim integral', 'Gorduras', 588, 25.0, 20.0, 50.0, 6.0, 17, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Chia', 'Gorduras', 486, 16.5, 42.1, 30.7, 34.4, 16, 'colher de sopa:12', undefined, FONTE_MEDIA],
  ['Linhaça', 'Gorduras', 495, 14.1, 43.3, 32.3, 33.5, 9, 'colher de sopa:12', undefined, FONTE_TACO],
  ['Coco ralado', 'Gorduras', 406, 3.7, 10.4, 42.0, 5.4, 15, 'colher de sopa:8', undefined, FONTE_TACO],

  ['Oleo de coco', 'Gorduras', 892, 0.0, 0.0, 99.9, 0, 0, 'colher de sopa:13', undefined, FONTE_MEDIA],
  ['Semente de girassol', 'Gorduras', 584, 20.8, 20.0, 51.5, 8.6, 9, 'punhado:30', undefined, FONTE_MEDIA],
  ['Gergelim', 'Gorduras', 584, 21.2, 21.6, 50.4, 11.9, 3, 'colher de sopa:9', undefined, FONTE_TACO],
  ['Pasta de castanha de caju', 'Gorduras', 587, 18.0, 27.0, 46.0, 3.3, 15, 'colher de sopa:15', undefined, FONTE_MEDIA],

  /* ------------------------- SUPLEMENTOS ------------------------- */
  ['Whey protein concentrado', 'Suplementos', 400, 80.0, 8.0, 6.0, 0, 250, 'scoop (30 g):30|dose (2 scoops):60', undefined, FONTE_MEDIA],
  ['Whey protein isolado', 'Suplementos', 373, 90.0, 2.0, 1.0, 0, 200, 'scoop (30 g):30', undefined, FONTE_MEDIA],
  ['Albumina', 'Suplementos', 375, 82.0, 5.0, 0.5, 0, 800, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Caseína', 'Suplementos', 370, 78.0, 8.0, 3.0, 0, 200, 'scoop (30 g):30', undefined, FONTE_MEDIA],
  ['Maltodextrina', 'Suplementos', 380, 0.0, 95.0, 0.0, 0, 10, 'scoop (30 g):30', undefined, FONTE_MEDIA],
  ['Creatina', 'Suplementos', 0, 0.0, 0.0, 0.0, 0, 5, 'dose (5 g):5', undefined, FONTE_MEDIA],
  ['Barra de proteína', 'Suplementos', 350, 30.0, 35.0, 10.0, 5.0, 200, 'unidade:50', undefined, FONTE_MEDIA],
  ['Hipercalórico', 'Suplementos', 380, 15.0, 75.0, 3.0, 2.0, 300, 'dose (100 g):100', undefined, FONTE_MEDIA],

  /* ------------------------- BEBIDAS ------------------------- */
  ['Água', 'Bebidas', 0, 0, 0, 0, 0, 2, 'copo (200 ml):200|garrafa (500 ml):500', 'ml', FONTE_MEDIA],
  ['Café sem açúcar', 'Bebidas', 9, 0.7, 1.5, 0.1, 0, 1, 'xicara:50|copo:200', 'ml', FONTE_TACO],
  ['Suco de laranja natural', 'Bebidas', 36, 0.5, 8.6, 0.1, 0.4, 0, 'copo (200 ml):200', 'ml', FONTE_TACO],
  ['Água de coco', 'Bebidas', 22, 0.0, 5.3, 0.0, 0.1, 2, 'copo (200 ml):200', 'ml', FONTE_TACO],
  ['Refrigerante cola', 'Bebidas', 42, 0.0, 10.6, 0.0, 0, 10, 'lata (350 ml):350|copo:200', 'ml', FONTE_MEDIA],
  ['Refrigerante zero', 'Bebidas', 0.3, 0.0, 0.0, 0.0, 0, 12, 'lata (350 ml):350', 'ml', FONTE_MEDIA],
  ['Cerveja', 'Bebidas', 41, 0.6, 3.3, 0.0, 0, 4, 'lata (350 ml):350|copo:300', 'ml', FONTE_TACO],
  ['Leite de amendoas sem açúcar', 'Bebidas', 15, 0.5, 0.6, 1.2, 0.3, 60, 'copo (200 ml):200', 'ml', FONTE_MEDIA],
  ['Energético', 'Bebidas', 45, 0.0, 11.0, 0.0, 0, 100, 'lata (250 ml):250', 'ml', FONTE_MEDIA],

  /* ------------------------- DOCES E LANCHES ------------------------- */
  ['Chocolate ao leite', 'Doces e lanches', 540, 7.2, 59.6, 30.3, 2.2, 77, 'quadradinho:6|barra (90 g):90', undefined, FONTE_TACO],
  ['Chocolate 70% cacau', 'Doces e lanches', 550, 7.8, 45.9, 38.0, 10.9, 20, 'quadradinho:6|barra (90 g):90', undefined, FONTE_MEDIA],
  ['Biscoito recheado', 'Doces e lanches', 472, 6.4, 70.5, 19.6, 3, 239, 'unidade:12|pacote:130', undefined, FONTE_TACO],
  ['Bolacha água e sal', 'Doces e lanches', 432, 10.0, 70.0, 12.0, 2.5, 700, 'unidade:7', undefined, FONTE_MEDIA],
  ['Açúcar refinado', 'Doces e lanches', 387, 0.3, 99.5, 0.0, 0, 12, 'colher de cha:5|colher de sopa:12', undefined, FONTE_TACO],
  ['Mel', 'Doces e lanches', 309, 0.0, 84.0, 0.0, 0, 6, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Sorvete de creme', 'Doces e lanches', 207, 3.5, 23.0, 11.0, 0.7, 80, 'bola:60|pote:200', undefined, FONTE_MEDIA],
  ['Pizza de mussarela', 'Doces e lanches', 266, 11.0, 33.0, 10.0, 2.0, 600, 'fatia:110', undefined, FONTE_MEDIA],
  ['Coxinha', 'Doces e lanches', 283, 9.6, 34.5, 11.8, 5, 532, 'unidade:80', undefined, FONTE_TACO],
  ['Batata frita', 'Doces e lanches', 267, 5.0, 35.6, 13.1, 8.1, 2, 'porção pequena:100', undefined, FONTE_TACO],

  /* ------------------------- MOLHOS E TEMPEROS ------------------------- */
  ['Maionese', 'Molhos', 302, 0.6, 7.9, 30.5, 0, 787, 'colher de sopa:15', undefined, FONTE_TACO],
  ['Ketchup', 'Molhos', 112, 1.7, 26.0, 0.2, 0.3, 1100, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Molho de tomate', 'Molhos', 38, 1.4, 7.7, 0.9, 3.1, 418, 'colher de sopa:20|concha:80', undefined, FONTE_TACO],
  ['Mostarda', 'Molhos', 66, 4.0, 6.0, 3.0, 3.0, 1100, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Shoyu', 'Molhos', 61, 3.3, 11.6, 0.3, 0.8, 5024, 'colher de sopa:15', 'ml', FONTE_TACO],
  ['Sal de cozinha', 'Molhos', 0, 0, 0, 0, 0, 38758, 'pitada:0.4|colher de cha rasa:5|colher de sopa:15', undefined, FONTE_MEDIA],
  ['Vinagre', 'Molhos', 18, 0.0, 0.6, 0.0, 0, 2, 'colher de sopa:15', 'ml', FONTE_MEDIA],

  /* ------------------------- FORA DO PLANO -------------------------
   * O que as pessoas realmente comem fora de casa. Valores MEDIOS de referencia:
   * lanchonete, restaurante e receita de casa variam muito, entao a conta e uma
   * estimativa honesta, nao um laudo. Quem sabe o numero exato usa "so sei as
   * calorias" ou cria o proprio alimento. */

  /* acai e complementos */
  ['Açaí na tigela (com xarope)', 'Doces e lanches', 125, 1.2, 20.0, 4.5, 2.0, 12, 'tigela 300 ml:300|tigela 500 ml:500|tigela 700 ml:700', undefined, FONTE_MEDIA],
  ['Leite condensado', 'Doces e lanches', 313, 7.7, 57.0, 6.7, 0, 94, 'colher de sopa:20|fio (bisnaga):30', undefined, FONTE_TACO],
  ['Leite em pó integral', 'Doces e lanches', 497, 25.4, 39.2, 26.9, 0, 323, 'colher de sopa:15', undefined, FONTE_TACO],
  ['Paçoca', 'Doces e lanches', 487, 16.0, 52.4, 26.1, 7.3, 167, 'unidade:20', undefined, FONTE_TACO],
  ['Creme de avelã', 'Doces e lanches', 535, 6.3, 57.5, 30.9, 3.4, 40, 'colher de sopa:20|colher de cha:7', undefined, FONTE_MEDIA],
  ['Farinha láctea', 'Doces e lanches', 380, 6.0, 82.0, 3.0, 1.0, 60, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Granulado de chocolate', 'Doces e lanches', 445, 3.0, 72.0, 16.0, 2.0, 20, 'colher de sopa:15', undefined, FONTE_MEDIA],
  ['Calda de chocolate', 'Doces e lanches', 270, 1.5, 62.0, 1.5, 1.0, 80, 'colher de sopa:20', undefined, FONTE_MEDIA],

  /* lanchonete, pastelaria e pizzaria */
  ['X-burguer', 'Fast food e salgados', 256, 13.0, 24.0, 12.0, 1.2, 520, 'unidade:180', undefined, FONTE_MEDIA],
  ['X-salada', 'Fast food e salgados', 227, 11.0, 21.0, 11.0, 1.5, 450, 'unidade:230', undefined, FONTE_MEDIA],
  ['X-tudo', 'Fast food e salgados', 251, 12.5, 21.0, 13.0, 1.4, 600, 'unidade:350', undefined, FONTE_MEDIA],
  ['Hambúrguer artesanal (sanduíche)', 'Fast food e salgados', 266, 15.0, 20.0, 14.0, 1.3, 480, 'unidade:250', undefined, FONTE_MEDIA],
  ['Cachorro-quente completo', 'Fast food e salgados', 228, 9.0, 22.0, 11.5, 1.5, 620, 'unidade:180|simples:130', undefined, FONTE_MEDIA],
  ['Pastel frito (carne ou queijo)', 'Fast food e salgados', 388, 10.1, 43.8, 20.1, 1.0, 1040, 'unidade:100|grande:150', undefined, FONTE_TACO],
  ['Esfiha de carne', 'Fast food e salgados', 258, 11.0, 30.0, 10.5, 1.8, 480, 'unidade:90', undefined, FONTE_MEDIA],
  ['Kibe frito', 'Fast food e salgados', 254, 14.9, 12.3, 15.8, 2.0, 836, 'unidade:80', undefined, FONTE_TACO],
  ['Empada de frango', 'Fast food e salgados', 358, 6.9, 47.5, 15.6, 2.2, 525, 'unidade:60', undefined, FONTE_TACO],
  ['Misto quente', 'Fast food e salgados', 276, 13.0, 28.0, 12.5, 1.4, 700, 'unidade:130', undefined, FONTE_MEDIA],
  ['Pizza calabresa', 'Fast food e salgados', 282, 11.5, 31.0, 12.5, 1.8, 640, 'fatia:120', undefined, FONTE_MEDIA],
  ['Pizza portuguesa', 'Fast food e salgados', 259, 11.0, 29.0, 11.0, 1.8, 620, 'fatia:120', undefined, FONTE_MEDIA],
  ['Pizza de frango com catupiry', 'Fast food e salgados', 270, 11.5, 29.0, 12.0, 1.6, 600, 'fatia:120', undefined, FONTE_MEDIA],
  ['Pizza de pepperoni', 'Fast food e salgados', 299, 12.0, 29.0, 15.0, 1.7, 680, 'fatia:110', undefined, FONTE_MEDIA],
  ['Nuggets de frango', 'Fast food e salgados', 277, 14.0, 17.0, 17.0, 1.0, 600, 'unidade:20|porção (6):120|porção (10):200', undefined, FONTE_MEDIA],
  ['Tapioca recheada (queijo e presunto)', 'Fast food e salgados', 203, 8.5, 30.0, 5.5, 0.5, 480, 'unidade:120|grande:180', undefined, FONTE_MEDIA],
  ['Batata frita de lanchonete', 'Fast food e salgados', 301, 3.8, 40.0, 14.0, 3.5, 380, 'pequena:75|média:115|grande:150', undefined, FONTE_MEDIA],
  ['Enroladinho de salsicha', 'Fast food e salgados', 303, 9.0, 33.0, 15.0, 1.4, 600, 'unidade:70', undefined, FONTE_MEDIA],
  ['Folhado de presunto e queijo', 'Fast food e salgados', 329, 11.0, 33.0, 17.0, 1.2, 640, 'unidade:110', undefined, FONTE_MEDIA],
  ['Sanduíche natural de frango', 'Fast food e salgados', 182, 10.0, 22.0, 6.0, 1.8, 400, 'unidade:160', undefined, FONTE_MEDIA],

  /* restaurante, churrasco e japones */
  ['Lasanha à bolonhesa', 'Pratos prontos', 168, 9.0, 16.0, 7.5, 1.2, 380, 'porção:300|fatia:250', undefined, FONTE_MEDIA],
  ['Strogonoff de frango', 'Pratos prontos', 157, 17.6, 2.6, 8.0, 0.5, 99, 'concha:100|porção:200', undefined, FONTE_TACO],
  ['Feijoada (com carnes)', 'Pratos prontos', 117, 8.7, 11.6, 6.5, 5.1, 278, 'concha:120|prato:300', undefined, FONTE_TACO],
  ['Escondidinho de carne seca', 'Pratos prontos', 152, 8.5, 16.0, 6.0, 1.5, 450, 'porção:250', undefined, FONTE_MEDIA],
  ['Yakisoba', 'Pratos prontos', 113, 7.5, 18.3, 2.6, 1.1, 794, 'porção:300|prato:400', undefined, FONTE_TACO],
  ['Frango à parmegiana', 'Pratos prontos', 220, 17.0, 11.0, 12.0, 0.8, 480, 'filé:150|porção:200', undefined, FONTE_MEDIA],
  ['Prato feito (arroz, feijão, bife e salada)', 'Pratos prontos', 168, 8.5, 20.0, 6.0, 3.0, 350, 'prato médio:450|prato grande:600', undefined, FONTE_MEDIA],
  ['Sushi (combinado)', 'Pratos prontos', 149, 6.0, 28.0, 1.5, 0.8, 420, 'peça:30|combinado (10 peças):300', undefined, FONTE_MEDIA],
  ['Temaki de salmão', 'Pratos prontos', 177, 8.0, 25.0, 5.0, 0.8, 380, 'unidade:140', undefined, FONTE_MEDIA],
  ['Hot roll', 'Pratos prontos', 230, 7.0, 28.0, 10.0, 0.8, 480, 'peça:35|8 peças:280', undefined, FONTE_MEDIA],
  ['Macarrão à bolonhesa', 'Pratos prontos', 120, 4.9, 22.5, 0.9, 0.8, 9, 'prato:300|pegador:100', undefined, FONTE_TACO],
  ['Picanha grelhada', 'Pratos prontos', 289, 26.4, 0.0, 19.5, 0, 60, 'fatia:100|porção:150', undefined, FONTE_TACO],
  ['Linguiça toscana grelhada', 'Pratos prontos', 296, 23.2, 0.0, 21.9, 0, 1456, 'unidade:90', undefined, FONTE_TACO],
  ['Pão de alho', 'Pratos prontos', 323, 7.0, 40.0, 15.0, 1.8, 600, 'unidade:60', undefined, FONTE_MEDIA],
  ['Espetinho de carne', 'Pratos prontos', 216, 22.0, 0.5, 14.0, 0, 450, 'espeto:100', undefined, FONTE_MEDIA],
  ['Costela bovina assada', 'Pratos prontos', 373, 28.8, 0.0, 27.7, 0, 92, 'porção:150', undefined, FONTE_TACO],

  /* doces e petiscos */
  ['Brigadeiro', 'Doces e lanches', 408, 4.0, 62.0, 16.0, 1.0, 70, 'unidade:18|colher de sopa:30', undefined, FONTE_MEDIA],
  ['Bolo simples', 'Doces e lanches', 363, 5.5, 56.0, 13.0, 1.0, 300, 'fatia:80', undefined, FONTE_MEDIA],
  ['Bolo de chocolate com cobertura', 'Doces e lanches', 387, 5.0, 58.0, 15.0, 1.8, 280, 'fatia:100', undefined, FONTE_MEDIA],
  ['Bolo de cenoura com cobertura', 'Doces e lanches', 370, 5.0, 56.0, 14.0, 1.2, 250, 'fatia:100', undefined, FONTE_MEDIA],
  ['Pudim de leite', 'Doces e lanches', 179, 4.5, 30.0, 4.5, 0, 90, 'fatia:120', undefined, FONTE_MEDIA],
  ['Donut com cobertura', 'Doces e lanches', 400, 5.0, 50.0, 20.0, 1.5, 300, 'unidade:70', undefined, FONTE_MEDIA],
  ['Churros de doce de leite', 'Doces e lanches', 347, 5.0, 48.0, 15.0, 1.2, 220, 'unidade:70|grande:100', undefined, FONTE_MEDIA],
  ['Cookie com gotas de chocolate', 'Doces e lanches', 478, 5.0, 65.0, 22.0, 2.0, 350, 'unidade:40|grande:80', undefined, FONTE_MEDIA],
  ['Bombom', 'Doces e lanches', 508, 6.0, 58.0, 28.0, 1.5, 60, 'unidade:20', undefined, FONTE_MEDIA],
  ['Picolé de fruta', 'Doces e lanches', 83, 0.2, 20.0, 0.2, 0, 8, 'unidade:60', undefined, FONTE_MEDIA],
  ['Picolé cremoso', 'Doces e lanches', 182, 2.5, 25.0, 8.0, 0.3, 50, 'unidade:70', undefined, FONTE_MEDIA],
  ['Brownie', 'Doces e lanches', 456, 5.0, 55.0, 24.0, 2.0, 280, 'unidade:60', undefined, FONTE_MEDIA],
  ['Doce de leite', 'Doces e lanches', 306, 5.5, 59.5, 6.0, 0, 120, 'colher de sopa:20', undefined, FONTE_TACO],
  ['Goiabada', 'Doces e lanches', 269, 0.6, 74.1, 0.0, 3.7, 4, 'fatia:30', undefined, FONTE_TACO],
  ['Barra de cereal', 'Doces e lanches', 390, 5.0, 70.0, 10.0, 4.0, 150, 'unidade:22', undefined, FONTE_MEDIA],
  ['Salgadinho de pacote', 'Doces e lanches', 508, 6.0, 58.0, 28.0, 2.0, 700, 'pacote pequeno:50|pacote grande:100', undefined, FONTE_MEDIA],
  ['Pipoca de micro-ondas', 'Doces e lanches', 468, 8.0, 55.0, 24.0, 8.0, 800, 'saquinho (micro-ondas):100|balde de cinema médio:70', undefined, FONTE_MEDIA],

  /* bebidas fora de casa - as de teor alcoolico levam o alcool nas kcal (7 kcal/g) */
  ['Milk-shake', 'Bebidas', 121, 3.5, 20.0, 3.0, 0, 70, 'copo 300 ml:300|copo 400 ml:400|copo 500 ml:500', 'ml', FONTE_MEDIA],
  ['Vinho tinto', 'Bebidas', 81, 0.1, 2.6, 0.0, 0, 4, 'taça (150 ml):150|copo (200 ml):200', 'ml', FONTE_MEDIA],
  ['Caipirinha', 'Bebidas', 96, 0.1, 10.0, 0.0, 0, 3, 'copo (250 ml):250|copo (300 ml):300', 'ml', FONTE_MEDIA],
  ['Cerveja long neck e garrafa', 'Bebidas', 41, 0.6, 3.3, 0.0, 0, 4, 'long neck (355 ml):355|garrafa (600 ml):600|chope (300 ml):300', 'ml', FONTE_TACO],
  ['Destilado (whisky, vodka, cachaça)', 'Bebidas', 231, 0.0, 0.0, 0.0, 0, 1, 'dose (50 ml):50|dose (30 ml):30', 'ml', FONTE_MEDIA],
  ['Refrigerante guaraná', 'Bebidas', 39, 0.0, 10.0, 0.0, 0, 9, 'lata (350 ml):350|copo:200|garrafa (600 ml):600', 'ml', FONTE_TACO],
  ['Suco de caixinha', 'Bebidas', 51, 0.2, 12.5, 0.0, 0, 15, 'caixinha (200 ml):200|copo:200', 'ml', FONTE_MEDIA],
  ['Chá gelado industrializado', 'Bebidas', 32, 0.0, 8.0, 0.0, 0, 10, 'copo:200|lata (300 ml):300|garrafa (450 ml):450', 'ml', FONTE_MEDIA],
  ['Cappuccino', 'Bebidas', 58, 2.0, 8.0, 2.0, 0, 60, 'xícara (150 ml):150|copo (200 ml):200', 'ml', FONTE_MEDIA],
  ['Café com leite e açúcar', 'Bebidas', 55, 1.7, 7.5, 2.0, 0, 30, 'xícara (150 ml):150|copo (200 ml):200', 'ml', FONTE_MEDIA],
  ['Vitamina de fruta com leite', 'Bebidas', 80, 2.5, 13.0, 2.0, 0.5, 30, 'copo (300 ml):300', 'ml', FONTE_MEDIA],
  ['Isotônico', 'Bebidas', 26, 0.0, 6.4, 0.0, 0, 44, 'garrafa (500 ml):500|copo:200', 'ml', FONTE_TACO],
  ['Caldo de cana', 'Bebidas', 65, 0.0, 18.2, 0.0, 0.1, 0, 'copo (300 ml):300|copo (500 ml):500', 'ml', FONTE_TACO],
]

export const ALIMENTOS_SEED: Alimento[] = L.map(
  ([nome, categoria, kcal, prot, carb, gord, fibra, sodio, medidas, unidade, fonte]) => ({
    id: 'al_' + nome.toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    nome,
    categoria,
    kcal, prot, carb, gord,
    ...(fibra != null ? { fibra } : {}),
    ...(sodio != null ? { sodio } : {}),
    ...(fonte ? { fonte } : {}),
    unidadeBase: unidade ?? 'g',
    medidas: medidas.split('|').filter(Boolean).map(m => {
      const [n, g] = m.split(':')
      return { nome: n, gramas: Number(g) }
    }),
    custom: false,
    atualizadoEm: 0,
  }),
)

export const REFEICOES_PADRAO = [
  { nome: 'Café da manhã', horario: '07:30' },
  { nome: 'Lanche da manhã', horario: '10:00' },
  { nome: 'Almoço', horario: '12:30' },
  { nome: 'Lanche da tarde', horario: '16:00' },
  { nome: 'Pré-treino', horario: '18:00' },
  { nome: 'Jantar', horario: '21:00' },
]
