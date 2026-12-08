// com .ts: o node --test importa este arquivo direto, e sem extensao ele nao acha o vizinho
import type { Slot } from '../lib/dieta/escalar.ts'

/**
 * Biblioteca de refeicoes pra sugerir como OPCAO de uma refeicao do plano
 * ("nao quero pao com ovo hoje: o que como no lugar?"). Comida de mercado, nada
 * exotico, no mesmo formato de slots do gerador de plano: `escalarRefeicao`
 * acerta as porcoes pro tamanho da refeicao que a pessoa ja tem.
 *
 * So usa alimentos do catalogo padrao. Se a pessoa apagou um deles, o modelo
 * some da lista dela (quem sugere confere).
 */

/** Que tipo de refeicao e: decide quais modelos servem de opcao pra ela. */
export type TipoRefeicao = 'cafe' | 'lanche' | 'principal' | 'preTreino' | 'posTreino' | 'ceia'

export interface ModeloRefeicao {
  id: string
  nome: string
  /** Pos-treino nao tem modelo proprio: usa os de lanche. */
  tipo: Exclude<TipoRefeicao, 'posTreino'>
  slots: Slot[]
  /** Fica pronta em poucos minutos: ganha o selo RAPIDA. */
  rapida?: boolean
}

const id = (nome: string) => `al_${nome}`

/* atalhos pra deixar a lista legivel */
const carbo = (a: string, peso = 1): Slot => ({ alimento: id(a), papel: 'carbo', peso })
/** Proteina: porcao minima e, por padrao, no maximo 2,2x ela (6 ovos mexidos nao sao um cafe da manha). */
const prot = (a: string, min: number, peso = 1, max = Math.round((min * 2.2) / 10) * 10): Slot =>
  ({ alimento: id(a), papel: 'proteina', peso, min, max })
const gord = (a: string, peso = 1): Slot => ({ alimento: id(a), papel: 'gordura', peso })
const fixo = (a: string, gramas: number): Slot => ({ alimento: id(a), papel: 'fixo', gramas })

export const MODELOS_REFEICAO: ModeloRefeicao[] = [
  /* ---- cafe da manha ------------------------------------------------ */
  {
    id: 'cafe-pao-ovos', nome: 'Pão francês com ovos e café com leite', tipo: 'cafe',
    slots: [carbo('pao-frances', 1), prot('ovo-mexido-com-oleo', 100, 1, 180), fixo('cafe-com-leite-e-acucar', 200)],
  },
  {
    id: 'cafe-tapioca-ovo-queijo', nome: 'Tapioca com ovo e queijo', tipo: 'cafe',
    slots: [carbo('tapioca-goma-hidratada', 1), prot('ovo-de-galinha-cozido', 100), prot('queijo-mussarela', 30, 0.6)],
  },
  {
    id: 'cafe-cuscuz-ovo', nome: 'Cuscuz com ovo', tipo: 'cafe',
    slots: [carbo('cuscuz-de-milho-cozido', 2), carbo('banana-prata', 1), prot('ovo-mexido-com-oleo', 100, 1, 180)],
  },
  {
    id: 'cafe-iogurte-granola', nome: 'Iogurte grego com granola e banana', tipo: 'cafe', rapida: true,
    slots: [prot('iogurte-grego', 150), carbo('granola', 1), carbo('banana-prata', 1.5)],
  },
  {
    id: 'cafe-vitamina-banana', nome: 'Vitamina de banana com aveia e whey', tipo: 'cafe', rapida: true,
    slots: [fixo('leite-integral', 250), carbo('banana-prata', 1.5), carbo('aveia-em-flocos', 1), prot('whey-protein-concentrado', 30)],
  },
  {
    id: 'cafe-pao-queijo-peru', nome: 'Pão integral com queijo branco e peito de peru', tipo: 'cafe',
    slots: [carbo('pao-de-forma-integral', 1), prot('queijo-minas-frescal', 40), prot('peito-de-peru-defumado', 30), carbo('laranja', 0.7)],
  },
  {
    id: 'cafe-omelete-torrada', nome: 'Omelete com torrada e mamão', tipo: 'cafe',
    slots: [prot('ovo-de-galinha-cozido', 150), carbo('torrada-integral', 1), carbo('mamao-papaia', 1.2)],
  },
  {
    id: 'cafe-panqueca-aveia', nome: 'Panqueca de aveia com banana e mel', tipo: 'cafe',
    slots: [carbo('panqueca-de-aveia', 2), carbo('banana-prata', 1), carbo('mel', 0.25), prot('iogurte-grego', 100, 0.8)],
  },

  /* ---- lanche -------------------------------------------------------- */
  {
    id: 'lanche-fruta-castanhas', nome: 'Fruta com castanhas', tipo: 'lanche',
    slots: [carbo('maca', 1), gord('castanha-de-caju', 1), gord('amendoas', 1), prot('iogurte-grego', 100, 0.6)],
  },
  {
    id: 'lanche-iogurte-whey', nome: 'Iogurte com whey e banana', tipo: 'lanche', rapida: true,
    slots: [fixo('iogurte-natural-desnatado', 170), prot('whey-protein-concentrado', 30), carbo('banana-prata', 1)],
  },
  {
    id: 'lanche-sanduiche-frango', nome: 'Sanduíche natural de frango', tipo: 'lanche',
    slots: [carbo('pao-de-forma-integral', 1), prot('peito-de-frango-desfiado', 60), fixo('alface', 20), fixo('tomate', 40)],
  },
  {
    id: 'lanche-crepioca', nome: 'Crepioca com queijo', tipo: 'lanche',
    slots: [carbo('tapioca-goma-hidratada', 1), prot('ovo-de-galinha-cozido', 100), prot('queijo-mussarela', 30, 0.6)],
  },
  {
    id: 'lanche-pao-queijo-iogurte', nome: 'Pão de queijo com iogurte', tipo: 'lanche',
    slots: [carbo('pao-de-queijo', 1), prot('iogurte-grego', 120)],
  },
  {
    id: 'lanche-banana-pasta', nome: 'Banana com pasta de amendoim e leite', tipo: 'lanche', rapida: true,
    slots: [carbo('banana-prata', 1), gord('pasta-de-amendoim-integral', 1), fixo('leite-integral', 200)],
  },
  {
    id: 'lanche-torrada-queijo', nome: 'Torrada com queijo e fruta', tipo: 'lanche',
    slots: [carbo('torrada-integral', 1), prot('queijo-minas-frescal', 40), carbo('pera', 1)],
  },
  {
    id: 'lanche-shake-whey', nome: 'Shake de whey com banana e aveia', tipo: 'lanche', rapida: true,
    slots: [fixo('leite-desnatado', 250), prot('whey-protein-concentrado', 30), carbo('banana-prata', 1.2), carbo('aveia-em-flocos', 0.8)],
  },

  /* ---- refeicao principal (almoco e jantar) -------------------------- */
  {
    id: 'principal-arroz-feijao-frango', nome: 'Arroz, feijão, frango e salada', tipo: 'principal',
    slots: [
      carbo('arroz-branco-cozido', 2.4), carbo('feijao-carioca-cozido', 1), prot('peito-de-frango-grelhado', 110, 1.6),
      fixo('alface', 40), fixo('tomate', 60), gord('azeite-de-oliva', 1),
    ],
  },
  {
    id: 'principal-arroz-feijao-carne-moida', nome: 'Arroz, feijão e carne moída', tipo: 'principal',
    slots: [carbo('arroz-branco-cozido', 2.4), carbo('feijao-preto-cozido', 1), prot('carne-moida-acem-refogada', 100, 1.5), fixo('abobrinha-cozida', 80)],
  },
  {
    id: 'principal-macarrao-carne', nome: 'Macarrão com carne moída e molho', tipo: 'principal',
    slots: [carbo('macarrao-cozido', 1), prot('carne-moida-acem-refogada', 100), fixo('molho-de-tomate', 80), fixo('alface', 30)],
  },
  {
    id: 'principal-batata-doce-tilapia', nome: 'Batata-doce, tilápia e legumes', tipo: 'principal',
    slots: [
      carbo('batata-doce-cozida', 1), prot('tilapia-grelhada', 120), fixo('brocolis-cozido', 80),
      fixo('cenoura-crua', 50), gord('azeite-de-oliva', 1),
    ],
  },
  {
    id: 'principal-arroz-ovo-legumes', nome: 'Arroz, ovo mexido e legumes', tipo: 'principal', rapida: true,
    slots: [carbo('arroz-branco-cozido', 1), prot('ovo-mexido-com-oleo', 100, 1, 180), fixo('abobrinha-cozida', 80), fixo('tomate', 60)],
  },
  {
    id: 'principal-cuscuz-frango', nome: 'Cuscuz com frango desfiado', tipo: 'principal',
    slots: [
      carbo('cuscuz-de-milho-cozido', 1), prot('peito-de-frango-desfiado', 110), fixo('tomate', 60),
      fixo('alface', 30), gord('azeite-de-oliva', 1),
    ],
  },
  {
    id: 'principal-mandioca-carne', nome: 'Mandioca com carne e salada', tipo: 'principal',
    slots: [carbo('mandioca-cozida', 1), prot('coxao-mole-cozido', 110), fixo('alface', 40), fixo('tomate', 60), gord('azeite-de-oliva', 1)],
  },
  {
    id: 'principal-macarrao-atum', nome: 'Macarrão com atum', tipo: 'principal', rapida: true,
    slots: [carbo('macarrao-cozido', 1), prot('atum-em-lata-na-agua', 80), fixo('molho-de-tomate', 70), gord('azeite-de-oliva', 1)],
  },
  {
    id: 'principal-arroz-lentilha-ovo', nome: 'Arroz, lentilha e ovo', tipo: 'principal',
    slots: [carbo('arroz-branco-cozido', 2), carbo('lentilha-cozida', 1.4), prot('ovo-de-galinha-cozido', 100), fixo('couve-refogada', 40)],
  },
  {
    id: 'principal-batata-patinho', nome: 'Batata com patinho e brócolis', tipo: 'principal',
    slots: [carbo('batata-inglesa-cozida', 1), prot('patinho-grelhado', 110), fixo('brocolis-cozido', 80), gord('azeite-de-oliva', 1)],
  },
  {
    id: 'principal-arroz-feijao-omelete', nome: 'Arroz, feijão e omelete', tipo: 'principal', rapida: true,
    slots: [carbo('arroz-branco-cozido', 2.4), carbo('feijao-carioca-cozido', 1), prot('ovo-de-galinha-cozido', 150, 1, 240), fixo('tomate', 60)],
  },
  {
    id: 'principal-arroz-feijao-sobrecoxa', nome: 'Arroz, feijão e sobrecoxa', tipo: 'principal',
    slots: [
      carbo('arroz-branco-cozido', 2.4), carbo('feijao-carioca-cozido', 1), prot('sobrecoxa-assada-sem-pele', 120),
      fixo('alface', 40), fixo('cenoura-crua', 50),
    ],
  },

  /* ---- pre-treino: so carboidrato de proposito ----------------------- */
  { id: 'pre-banana-mel', nome: 'Banana com mel', tipo: 'preTreino', rapida: true, slots: [carbo('banana-prata', 3), carbo('mel', 0.4)] },
  { id: 'pre-pao-mel', nome: 'Pão com mel', tipo: 'preTreino', rapida: true, slots: [carbo('pao-frances', 3), carbo('mel', 0.5)] },
  { id: 'pre-tapioca-mel', nome: 'Tapioca com mel', tipo: 'preTreino', rapida: true, slots: [carbo('tapioca-goma-hidratada', 3), carbo('mel', 0.4)] },
  { id: 'pre-batata-doce', nome: 'Batata-doce', tipo: 'preTreino', slots: [carbo('batata-doce-cozida', 1)] },

  /* ---- ceia ---------------------------------------------------------- */
  {
    id: 'ceia-iogurte-castanha', nome: 'Iogurte grego com mel e castanha', tipo: 'ceia', rapida: true,
    slots: [prot('iogurte-grego', 120, 1, 260), carbo('mel', 0.3), gord('castanha-de-caju', 1)],
  },
  { id: 'ceia-leite-whey', nome: 'Leite com whey', tipo: 'ceia', rapida: true, slots: [fixo('leite-desnatado', 250), prot('whey-protein-concentrado', 20)] },
  { id: 'ceia-ovos-mexidos', nome: 'Ovos mexidos', tipo: 'ceia', rapida: true, slots: [prot('ovo-mexido-com-oleo', 100)] },
  { id: 'ceia-queijo-fruta', nome: 'Queijo minas com fruta', tipo: 'ceia', rapida: true, slots: [prot('queijo-minas-frescal', 40), carbo('mamao-papaia', 1)] },
]
