import type { Alimento, ItemRefeicao, Perfil } from '../../db/types'
// com .ts: o node --test importa este arquivo direto, e sem extensao ele nao acha o vizinho
import { macrosDe, somaMacros, ZERO, type Macros } from './nutricao.ts'

/**
 * Escala comida pra bater uma meta: o miolo do gerador de plano alimentar, sem
 * nada de banco (os testes importam direto). Serve ao plano do dia inteiro
 * (`gerarPlano`) e a UMA refeicao (`escalarRefeicao`), que e o que as opcoes
 * de refeicao usam pra ficar do tamanho da refeicao que substituem.
 *
 * A ordem de calculo importa e nao e obvia:
 *
 * 1. FIXOS  - verdura, fruta e leite, em quantidade que nao negocia.
 * 2. PROT   - porcao minima realista por refeicao (um file de frango e 120 g,
 *             nao 47 g), subindo se ainda faltar proteina.
 * 3. GORD   - completa a meta de gordura descontando o que as outras comidas
 *             ja trouxeram.
 * 4. CARBO  - fecha as CALORIAS. E o macro elastico aqui, e cada refeicao
 *             recebe uma fatia parecida do que sobrou - carbo parecido em
 *             todas as refeicoes deixa a dose de insulina previsivel, que
 *             importa mais do que cravar um total exato de gramas.
 *
 * Calcular o carboidrato antes da proteina parece natural e da errado: arroz,
 * pao e aveia carregam proteina junto, e o total de calorias estoura.
 */

export type Papel = 'proteina' | 'carbo' | 'gordura' | 'fixo'

export interface Slot {
  alimento: string
  papel: Papel
  /** Peso relativo dentro do papel. Nao precisa somar 1. */
  peso?: number
  /** Gramas fixas, quando papel = 'fixo'. */
  gramas?: number
  /** Porcao minima, pra nao gerar "50 g de frango". */
  min?: number
  /**
   * Porcao maxima da proteina: sem isso, uma refeicao com uma fonte so de
   * proteina (so ovo) cresce ate comer as calorias todas e zera o carboidrato.
   * O que a proteina nao entrega fica faltando, e o filtro de quem sugere
   * ve isso. O plano do dia nao usa.
   */
  max?: number
}

export interface Modelo {
  nome: string
  horario: string
  nota?: string
  /** Fatia do carboidrato diario. A soma das refeicoes da 1. */
  carbo: number
  slots: Slot[]
}

/**
 * Cardapio base: comida de mercado, nada exotico.
 * As fatias de carboidrato sao propositalmente parecidas entre as refeicoes -
 * dose de insulina previsivel vale mais que otimizar timing de macro.
 */
export const MODELO: Modelo[] = [
  {
    nome: 'Café da manhã', horario: '07:30', carbo: 0.17,
    slots: [
      { alimento: 'al_aveia-em-flocos', papel: 'carbo', peso: 2 },
      { alimento: 'al_banana-prata', papel: 'carbo', peso: 1 },
      { alimento: 'al_ovo-de-galinha-cozido', papel: 'proteina', peso: 1, min: 100 },
      { alimento: 'al_leite-integral', papel: 'fixo', gramas: 200 },
      { alimento: 'al_pasta-de-amendoim-integral', papel: 'gordura', peso: 1.2 },
    ],
  },
  {
    nome: 'Lanche da manhã', horario: '10:00', carbo: 0.16,
    slots: [
      { alimento: 'al_pao-de-forma-integral', papel: 'carbo', peso: 2.2 },
      { alimento: 'al_maca', papel: 'carbo', peso: 1 },
      { alimento: 'al_queijo-minas-frescal', papel: 'proteina', peso: 0.7, min: 30 },
    ],
  },
  {
    nome: 'Almoço', horario: '12:30', carbo: 0.18,
    slots: [
      { alimento: 'al_arroz-branco-cozido', papel: 'carbo', peso: 2.4 },
      { alimento: 'al_feijao-carioca-cozido', papel: 'carbo', peso: 1 },
      { alimento: 'al_peito-de-frango-grelhado', papel: 'proteina', peso: 1.6, min: 110 },
      { alimento: 'al_brocolis-cozido', papel: 'fixo', gramas: 80 },
      { alimento: 'al_cenoura-crua', papel: 'fixo', gramas: 60 },
      { alimento: 'al_azeite-de-oliva', papel: 'gordura', peso: 1 },
    ],
  },
  {
    nome: 'Lanche da tarde', horario: '16:00', carbo: 0.15,
    slots: [
      { alimento: 'al_granola', papel: 'carbo', peso: 1 },
      { alimento: 'al_mamao-papaia', papel: 'carbo', peso: 1.2 },
      { alimento: 'al_iogurte-natural-integral', papel: 'fixo', gramas: 170 },
      { alimento: 'al_whey-protein-concentrado', papel: 'proteina', peso: 1, min: 30 },
      { alimento: 'al_castanha-de-caju', papel: 'gordura', peso: 1 },
    ],
  },
  {
    nome: 'Pré-treino', horario: '18:00', carbo: 0.16,
    nota: 'Só carboidrato de proposito: proteína e gordura antes do treino atrapalham a digestao, e você já comeu whey as 16h.',
    slots: [
      { alimento: 'al_batata-doce-cozida', papel: 'carbo', peso: 2.5 },
      { alimento: 'al_pao-frances', papel: 'carbo', peso: 1 },
    ],
  },
  {
    nome: 'Jantar', horario: '21:00', carbo: 0.18,
    slots: [
      { alimento: 'al_arroz-integral-cozido', papel: 'carbo', peso: 2.2 },
      { alimento: 'al_feijao-preto-cozido', papel: 'carbo', peso: 1 },
      { alimento: 'al_patinho-grelhado', papel: 'proteina', peso: 1.5, min: 110 },
      { alimento: 'al_alface', papel: 'fixo', gramas: 40 },
      { alimento: 'al_tomate', papel: 'fixo', gramas: 90 },
      { alimento: 'al_azeite-de-oliva', papel: 'gordura', peso: 0.8 },
    ],
  },
]

/* ------------------------------------------------------------------ */

/** Quanto de um macro 1 g do alimento entrega. */
const porGrama = (a: Alimento, macro: 'prot' | 'carb' | 'gord' | 'kcal') => a[macro] / 100

/** Arredonda pra multiplo util, sem virar 137 g de arroz. `fino`: de 5 em 5 g sempre. */
function arredondar(g: number, papel: Papel, fino = false) {
  if (papel === 'gordura') return Math.round(g / 2.5) * 2.5
  if (fino || g < 40) return Math.round(g / 5) * 5
  return Math.round(g / 10) * 10
}

/**
 * Troca gramas por medida caseira quando o encaixe e limpo.
 * 150 g de arroz vira "6 colheres de sopa"; 137 g continua em gramas.
 */
export function melhorMedida(a: Alimento, gramas: number): { qtd: number; medida: string } {
  let melhor: { qtd: number; medida: string; erro: number } | null = null
  for (const [i, m] of a.medidas.entries()) {
    if (m.gramas <= 0) continue
    const arred = Math.round((gramas / m.gramas) * 2) / 2   // aceita meia unidade
    if (arred < 0.5 || arred > 12) continue                 // ninguem conta "23 colheres"
    const erro = Math.abs(arred * m.gramas - gramas) / gramas
    if (erro > 0.08) continue
    // a primeira medida e a porcao natural do alimento: se ela serve, e ela.
    // Sem isso o ovo saia em "9,5 gemas" - a gema fechava a conta mais exata
    // que "3 unidades", mas ninguem come 9 gemas e meia
    if (i === 0) return { qtd: arred, medida: m.nome }
    if (!melhor || erro < melhor.erro) melhor = { qtd: arred, medida: m.nome, erro }
  }
  return melhor
    ? { qtd: melhor.qtd, medida: melhor.medida }
    : { qtd: gramas, medida: a.unidadeBase }
}

/** O que sobra de um dia ou de uma refeicao pra escalar. `carb` so conta com `travaCarbo`. */
export interface AlvoEscala { kcal: number; prot: number; gord: number; carb?: number }

/**
 * O miolo: as 4 passadas, sobre uma ou mais refeicoes de uma vez. A meta e
 * dividida entre elas na proporcao do peso de cada slot (e, no carbo, da fatia
 * `carbo` de cada refeicao). Com UMA refeicao e `carbo: 1`, e a meta dela.
 *
 * `travaCarbo`: o carbo fica no do alvo (em vez de fechar as kcal). As kcal
 * ficam livres. E o modo de quem conta carbo pra dose de insulina.
 */
function escalarModelo(
  modelo: Modelo[], alvo: AlvoEscala, alimentos: Map<string, Alimento>, travaCarbo = false,
): Map<Slot, number> {
  const gramas = new Map<Slot, number>()
  const acc = { prot: 0, carb: 0, gord: 0, kcal: 0 }

  const registrar = (slot: Slot, g: number) => {
    const a = alimentos.get(slot.alimento)!
    const final = Math.max(0, g)
    gramas.set(slot, final)
    acc.prot += porGrama(a, 'prot') * final
    acc.carb += porGrama(a, 'carb') * final
    acc.gord += porGrama(a, 'gord') * final
    acc.kcal += porGrama(a, 'kcal') * final
  }

  /* 1. fixos ------------------------------------------------------- */
  for (const m of modelo) {
    for (const s of m.slots) if (s.papel === 'fixo') registrar(s, s.gramas ?? 100)
  }

  /* 2. proteina: porcao minima realista, subindo se faltar ---------- */
  const slotsProt = modelo.flatMap(m => m.slots.filter(s => s.papel === 'proteina'))
  const faltaProt = Math.max(0, alvo.prot - acc.prot)
  const pesosProt = slotsProt.reduce((t, s) => t + (s.peso ?? 1), 0) || 1
  for (const s of slotsProt) {
    const d = porGrama(alimentos.get(s.alimento)!, 'prot')
    if (d <= 0) continue
    const proporcional = (faltaProt * ((s.peso ?? 1) / pesosProt)) / d
    registrar(s, arredondar(Math.min(s.max ?? Infinity, Math.max(s.min ?? 0, proporcional)), 'proteina'))
  }

  /* 3. gordura: completa a meta descontando o que ja veio ------------ */
  const slotsGord = modelo.flatMap(m => m.slots.filter(s => s.papel === 'gordura'))
  const faltaGord = Math.max(slotsGord.length * 2.5, alvo.gord - acc.gord)
  const pesosGord = slotsGord.reduce((t, s) => t + (s.peso ?? 1), 0) || 1
  for (const s of slotsGord) {
    registrar(s, arredondar(faltaGord * ((s.peso ?? 1) / pesosGord), 'gordura'))
  }

  /* 4. carboidrato: fecha as calorias (ou o carbo), dividido por refeicao */
  const somaFatias = modelo.reduce((t, m) => t + m.carbo, 0) || 1
  // usa a densidade CALORICA, nao a de carboidrato: aveia e granola trazem
  // gordura junto, e dividir por 4 subestimaria o quanto elas pesam no total
  const kcalRestante = Math.max(0, alvo.kcal - acc.kcal)
  const carbRestante = Math.max(0, (alvo.carb ?? 0) - acc.carb)
  for (const m of modelo) {
    const slots = m.slots.filter(s => s.papel === 'carbo')
    if (!slots.length) continue
    const fatia = m.carbo / somaFatias
    const pesos = slots.reduce((t, s) => t + (s.peso ?? 1), 0)
    for (const s of slots) {
      const a = alimentos.get(s.alimento)!
      const parte = (s.peso ?? 1) / pesos
      if (travaCarbo) {
        const d = porGrama(a, 'carb')
        if (d <= 0) continue
        registrar(s, arredondar((carbRestante * fatia * parte) / d, 'carbo', true))
      } else {
        const d = porGrama(a, 'kcal')
        if (d <= 0) continue
        registrar(s, arredondar((kcalRestante * fatia * parte) / d, 'carbo'))
      }
    }
  }

  return gramas
}

/** Itens e macros de uma refeicao a partir das gramas calculadas (zero fica de fora). */
function montarRefeicao(
  m: Pick<Modelo, 'slots'>, gramas: Map<Slot, number>, alimentos: Map<string, Alimento>,
): { itens: ItemRefeicao[]; macros: Macros } {
  const itens: ItemRefeicao[] = m.slots
    .map(s => {
      const a = alimentos.get(s.alimento)!
      const g = gramas.get(s) ?? 0
      const { qtd, medida } = melhorMedida(a, g)
      return { alimentoId: a.id, qtd, medida, gramas: g }
    })
    .filter(i => i.gramas > 0)

  const macros = somaMacros(...itens.map(i => {
    const a = alimentos.get(i.alimentoId)
    return a ? macrosDe(a, i.gramas) : ZERO
  }))
  return { itens, macros }
}

export interface AlvoRefeicao { kcal: number; prot: number; carb: number; gord: number }

/**
 * Escala os slots de UMA refeicao pra bater o alvo dela. Mesmas passadas do
 * plano inteiro, so que com a meta da refeicao no lugar da meta do dia.
 *
 * `travaCarbo`: o carbo da refeicao fica em volta do `alvo.carb` (uns 5 g) e as
 * kcal sobram ou faltam um pouco - pra quem conta carbo.
 */
export function escalarRefeicao(
  slots: Slot[], alvo: AlvoRefeicao, alimentos: Map<string, Alimento>, opcoes: { travaCarbo?: boolean } = {},
): { itens: ItemRefeicao[]; macros: Macros } {
  const m: Modelo = { nome: '', horario: '', carbo: 1, slots: slots.filter(s => alimentos.has(s.alimento)) }
  const gramas = escalarModelo([m], alvo, alimentos, !!opcoes.travaCarbo)
  return montarRefeicao(m, gramas, alimentos)
}

/* ------------------------------------------------------------------ */

export interface RefeicaoGerada {
  nome: string
  horario: string
  nota?: string
  itens: ItemRefeicao[]
  macros: Macros
}

export interface PlanoGerado {
  refeicoes: RefeicaoGerada[]
  total: Macros
  metas: Pick<Perfil, 'metaKcal' | 'metaProt' | 'metaCarb' | 'metaGord'>
}

export function gerarPlano(
  perfil: Pick<Perfil, 'metaKcal' | 'metaProt' | 'metaCarb' | 'metaGord'>,
  alimentos: Map<string, Alimento>,
): PlanoGerado {
  // trabalha so com o que existe no catalogo
  const modelo = MODELO
    .map(m => ({ ...m, slots: m.slots.filter(s => alimentos.has(s.alimento)) }))
    .filter(m => m.slots.length > 0)

  const gramas = escalarModelo(
    modelo, { kcal: perfil.metaKcal, prot: perfil.metaProt, gord: perfil.metaGord }, alimentos,
  )

  const refeicoes: RefeicaoGerada[] = modelo.map(m => {
    const { itens, macros } = montarRefeicao(m, gramas, alimentos)
    return { nome: m.nome, horario: m.horario, nota: m.nota, itens, macros }
  })

  return {
    refeicoes,
    total: somaMacros(...refeicoes.map(r => r.macros)),
    metas: {
      metaKcal: perfil.metaKcal, metaProt: perfil.metaProt,
      metaCarb: perfil.metaCarb, metaGord: perfil.metaGord,
    },
  }
}
