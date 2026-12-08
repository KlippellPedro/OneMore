import type { Alimento, ItemRefeicao, Perfil, RefeicaoSalva } from '../../db/types'
// com .ts pra os testes (node) importarem este arquivo direto, sem passar pelo vite
import { tmb, sugerirMetas, macrosDosItens, LIMITE_SODIO_OMS, type SugestaoMetas } from './nutricao.ts'
import { melhorMedida } from './escalar.ts'

/**
 * Objetivo, ritmo e previsao: as contas do assistente de objetivo. Tudo estimativa -
 * o corpo nao e uma conta de somar, e o app diz isso na tela.
 */

/** 1 kg de gordura corporal ~ 7.700 kcal. */
export const KCAL_POR_KG = 7700

export type Objetivo = Perfil['objetivo']

export interface OpcaoRitmo { kg: number; rotulo: string }

/** Os ritmos que o assistente oferece. Perder rapido demais ou ganhar de mais nao e oferecido. */
export const RITMOS: Record<Exclude<Objetivo, 'manutencao'>, OpcaoRitmo[]> = {
  cutting: [
    { kg: 0.25, rotulo: 'Suave' }, { kg: 0.5, rotulo: 'Moderado' },
    { kg: 0.75, rotulo: 'Firme' }, { kg: 1, rotulo: 'Agressivo' },
  ],
  bulking: [
    { kg: 0.1, rotulo: 'Limpo' }, { kg: 0.25, rotulo: 'Moderado' }, { kg: 0.4, rotulo: 'Firme' },
  ],
}

const arredonda50 = (v: number) => Math.round(v / 50) * 50
const sobe50 = (v: number) => Math.ceil(v / 50) * 50

/* ------------------------------------------------------------------ */
/* Gasto                                                               */
/* ------------------------------------------------------------------ */

export type EntradaGasto =
  Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento' | 'idade' | 'atividade'>
  & { gastoMedido?: Perfil['gastoMedido'] }

export interface GastoEstimado {
  kcal: number
  /** Taxa metabolica basal (Mifflin-St Jeor), pra o piso e a explicacao. */
  tmb: number
  /** 'medido' = o gasto que o app mediu e a pessoa aceitou usar no lugar da formula. */
  fonte: 'formula' | 'medido'
}

export function gastoEstimado(p: EntradaGasto): GastoEstimado {
  const base = tmb(p)
  const medido = p.gastoMedido?.kcal
  if (typeof medido === 'number' && Number.isFinite(medido) && medido > 0) {
    return { kcal: Math.round(medido), tmb: base, fonte: 'medido' }
  }
  return { kcal: Math.round(base * p.atividade), tmb: base, fonte: 'formula' }
}

/* ------------------------------------------------------------------ */
/* Meta pelo ritmo                                                     */
/* ------------------------------------------------------------------ */

export interface Aviso {
  tipo: 'ritmo' | 'deficit' | 'piso' | 'superavit' | 'alvo'
  texto: string
}

export interface MetaPorRitmo {
  kcal: number
  /** kcal por dia a menos (negativo) ou a mais (positivo) que o gasto. */
  ajuste: number
  /** O ritmo que a meta realmente entrega, depois das travas (sempre positivo). */
  ritmoKgSemana: number
  /** O menor valor que o app sugere: o maior entre a TMB e 1.200 (mulher) / 1.500 (homem). */
  piso: number
  avisos: Aviso[]
}

export function pisoDeCalorias(sexo: Perfil['sexo'], tmbKcal: number): number {
  return Math.max(tmbKcal, sexo === 'M' ? 1500 : 1200)
}

/**
 * Calorias do dia pra um ritmo em kg por semana. Perder: gasto menos o deficit;
 * ganhar: gasto mais o superavit; manter: o gasto. Sempre multiplo de 50, e com
 * travas (cada uma vira um aviso na tela, com "como calculei"):
 *  - perda de no maximo 1% do peso por semana e deficit de no maximo 25% do gasto;
 *  - nunca abaixo do piso;
 *  - ganho com superavit de no maximo 500 kcal.
 */
export function metaPorRitmo(e: {
  gasto: number; tmb: number; sexo: Perfil['sexo']; pesoKg: number
  objetivo: Objetivo; ritmoKgSemana: number
}): MetaPorRitmo {
  const piso = Math.round(pisoDeCalorias(e.sexo, e.tmb))
  const avisos: Aviso[] = []
  const ritmo = Math.max(0, e.ritmoKgSemana)

  if (e.objetivo === 'manutencao' || ritmo === 0) {
    const kcal = arredonda50(e.gasto)
    return { kcal, ajuste: kcal - e.gasto, ritmoKgSemana: 0, piso, avisos }
  }

  if (e.objetivo === 'cutting') {
    let r = ritmo
    const teto = e.pesoKg * 0.01
    if (r > teto) {
      r = teto
      avisos.push({ tipo: 'ritmo', texto: `Perder mais de 1% do peso por semana (${(teto).toFixed(2).replace('.', ',')} kg pra você) costuma custar músculo. Limitei o ritmo.` })
    }
    let deficit = Math.round((r * KCAL_POR_KG) / 7)
    const tetoDeficit = Math.round(e.gasto * 0.25)
    if (deficit > tetoDeficit) {
      deficit = tetoDeficit
      avisos.push({ tipo: 'deficit', texto: 'O déficit passaria de 25% do seu gasto. Limitei em 25%.' })
    }
    let kcal = arredonda50(e.gasto - deficit)
    if (kcal < piso) {
      kcal = sobe50(piso)
      avisos.push({ tipo: 'piso', texto: `Abaixo de ${kcal.toLocaleString('pt-BR')} kcal fica difícil comer o que o corpo precisa. Parei no piso.` })
    }
    return { kcal, ajuste: kcal - e.gasto, ritmoKgSemana: ((e.gasto - kcal) * 7) / KCAL_POR_KG, piso, avisos }
  }

  // bulking
  let sup = Math.round((ritmo * KCAL_POR_KG) / 7)
  if (sup > 500) {
    sup = 500
    avisos.push({ tipo: 'superavit', texto: 'Sobrar mais de 500 kcal por dia vira, em boa parte, gordura. Limitei o superávit em 500.' })
  }
  const kcal = arredonda50(e.gasto + sup)
  return { kcal, ajuste: kcal - e.gasto, ritmoKgSemana: ((kcal - e.gasto) * 7) / KCAL_POR_KG, piso, avisos }
}

/* ------------------------------------------------------------------ */
/* Macros                                                              */
/* ------------------------------------------------------------------ */

export interface MacrosDoObjetivo {
  kcal: number; prot: number; carb: number; gord: number; fibra: number; sodio: number
  /** ml de agua por dia: 35 ml por kg, de 50 em 50. */
  agua: number
}

/**
 * Proteina e gordura por kg, e o carboidrato fecha as calorias. Proteina:
 * 2,2 g/kg pra perder e 2,0 nos outros; quem esta mais de 20% acima do peso alvo
 * conta sobre o peso alvo (senao a proteina fica exagerada). Gordura: 0,8 / 1,0 /
 * 1,1 g/kg, com piso de 20% das calorias.
 */
export function macrosPorObjetivo(e: {
  pesoKg: number; pesoAlvo?: number; objetivo: Objetivo; kcal: number
}): MacrosDoObjetivo {
  const base = e.objetivo === 'cutting' && e.pesoAlvo && e.pesoKg > e.pesoAlvo * 1.2 ? e.pesoAlvo : e.pesoKg
  const prot = Math.round(base * (e.objetivo === 'cutting' ? 2.2 : 2.0))
  const gordPorKg = e.objetivo === 'cutting' ? 0.8 : e.objetivo === 'bulking' ? 1.1 : 1.0
  const gord = Math.max(Math.round(e.pesoKg * gordPorKg), Math.round((e.kcal * 0.2) / 9))
  const carb = Math.max(0, Math.round((e.kcal - prot * 4 - gord * 9) / 4))
  return {
    kcal: e.kcal, prot, carb, gord,
    fibra: Math.round((e.kcal / 1000) * 14),
    sodio: LIMITE_SODIO_OMS,
    agua: Math.round((e.pesoKg * 35) / 50) * 50,
  }
}

export type EntradaMetas =
  Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento' | 'idade' | 'atividade' | 'objetivo'>
  & Partial<Pick<Perfil, 'pesoAlvo' | 'ritmoKgSemana' | 'gastoMedido'>>

export interface MetasDoObjetivo extends SugestaoMetas {
  /** O ritmo que as metas entregam, depois das travas. null quando nao ha ritmo (conta antiga). */
  ritmoKgSemana: number | null
  ajuste: number
  piso: number
  fonteGasto: GastoEstimado['fonte']
  avisos: Aviso[]
}

/**
 * As metas do dia pro objetivo. Sem ritmo (e sem gasto medido) o resultado e o da conta
 * antiga, `sugerirMetas`, igualzinho: quem nao abre o assistente nao ve nada mudar.
 */
export function metasDoObjetivo(p: EntradaMetas): MetasDoObjetivo {
  const antiga = sugerirMetas(p)
  if (p.ritmoKgSemana == null && !p.gastoMedido) {
    return {
      ...antiga, ritmoKgSemana: null, ajuste: antiga.kcal - antiga.gasto,
      piso: Math.round(pisoDeCalorias(p.sexo, antiga.tmb)), fonteGasto: 'formula', avisos: [],
    }
  }
  const g = gastoEstimado(p)
  const ritmoPedido = p.ritmoKgSemana ?? 0
  // so o gasto foi medido: o objetivo segue na conta antiga (percentual), mas sobre o gasto medido
  const m = p.ritmoKgSemana == null
    ? ((): MetaPorRitmo => {
        const kcal = arredonda50(g.kcal * (p.objetivo === 'cutting' ? 0.8 : p.objetivo === 'bulking' ? 1.12 : 1))
        return { kcal, ajuste: kcal - g.kcal, ritmoKgSemana: Math.abs(((kcal - g.kcal) * 7) / KCAL_POR_KG), piso: Math.round(pisoDeCalorias(p.sexo, g.tmb)), avisos: [] }
      })()
    : metaPorRitmo({ gasto: g.kcal, tmb: g.tmb, sexo: p.sexo, pesoKg: p.pesoKg, objetivo: p.objetivo, ritmoKgSemana: ritmoPedido })
  const mac = macrosPorObjetivo({ pesoKg: p.pesoKg, pesoAlvo: p.pesoAlvo, objetivo: p.objetivo, kcal: m.kcal })
  return {
    kcal: mac.kcal, prot: mac.prot, carb: mac.carb, gord: mac.gord, fibra: mac.fibra, sodio: mac.sodio,
    gasto: g.kcal, tmb: g.tmb,
    ritmoKgSemana: m.ritmoKgSemana, ajuste: m.ajuste, piso: m.piso, fonteGasto: g.fonte, avisos: m.avisos,
  }
}

/* ------------------------------------------------------------------ */
/* Peso alvo e previsao                                                */
/* ------------------------------------------------------------------ */

/** O peso alvo combina com o objetivo? Perder pede alvo menor que o peso, ganhar pede maior. */
export function alvoCoerente(objetivo: Objetivo, pesoKg: number, pesoAlvo: number): boolean {
  if (objetivo === 'cutting') return pesoAlvo < pesoKg
  if (objetivo === 'bulking') return pesoAlvo > pesoKg
  return true
}

/** IMC abaixo de 18,5 e baixo peso: o app avisa, sem proibir. */
export function avisoDoAlvo(pesoAlvo: number, alturaCm: number): Aviso | null {
  if (!(alturaCm > 0) || !(pesoAlvo > 0)) return null
  const imc = pesoAlvo / ((alturaCm / 100) ** 2)
  if (imc >= 18.5) return null
  return {
    tipo: 'alvo',
    texto: `Esse peso alvo dá um IMC de ${imc.toFixed(1).replace('.', ',')}, abaixo do que se considera saudável (18,5). Vale conversar com um profissional de saúde antes.`,
  }
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "no começo de março", "por volta de meados de março" ou "no fim de março": nunca um dia exato. */
export function quandoAproximado(data: Date): string {
  const d = data.getDate()
  const parte = d <= 10 ? 'no começo de' : d <= 20 ? 'em meados de' : 'no fim de'
  return `${parte} ${MESES[data.getMonth()]}`
}

export interface Previsao {
  semanas: number
  /** "~14 semanas (em meados de março)". */
  texto: string
  /** O dia estimado, so pra ordenar e desenhar: nunca mostrado como data exata. */
  data: Date
}

/**
 * Quanto falta: |peso - alvo| / ritmo, em semanas cheias. Texto aproximado de proposito.
 * null quando nao ha o que prever (sem alvo, sem ritmo, ou ja chegou).
 */
export function previsao(e: { pesoKg: number; pesoAlvo?: number; ritmoKgSemana?: number | null; hoje?: Date }): Previsao | null {
  const { pesoKg, pesoAlvo } = e
  const ritmo = e.ritmoKgSemana ?? 0
  if (!pesoAlvo || !(ritmo > 0)) return null
  const falta = Math.abs(pesoKg - pesoAlvo)
  if (falta < 0.2) return null
  const semanas = Math.max(1, Math.ceil(falta / ritmo))
  const hoje = e.hoje ?? new Date()
  const data = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + semanas * 7)
  return { semanas, data, texto: `~${semanas} ${semanas === 1 ? 'semana' : 'semanas'} (${quandoAproximado(data)})` }
}

/* ------------------------------------------------------------------ */
/* Ajustar o plano alimentar ao objetivo                               */
/* ------------------------------------------------------------------ */

const limita = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * O papel de um alimento ao refazer porcoes: proteina (sobe ou desce pra a proteina da meta),
 * "fixo" (verdura e tempero: volume sem calorias, nao muda) e o resto, que cresce ou encolhe
 * pra fechar as calorias (arroz, pao, queijo, fruta, azeite...).
 */
function papelNoAjuste(categoria: string): 'proteina' | 'movel' | 'fixo' {
  const c = categoria.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (c === 'proteinas' || c === 'suplementos') return 'proteina'
  if (c === 'verduras e legumes') return 'fixo'
  return 'movel'
}

/** Gramas redondas: de 5 em 5 acima de 20 g, de 1 em 1 abaixo. */
function gramasRedondas(g: number): number {
  return g >= 20 ? Math.max(5, Math.round(g / 5) * 5) : Math.max(1, Math.round(g))
}

/**
 * Refaz as porcoes de uma lista de itens pra um alvo, **sem trocar nenhum alimento**:
 * 1) a proteina dos itens de proteina sobe ou desce pra aproximar a proteina do alvo
 *    (entre 70% e 160% do que era);
 * 2) o resto (o resto: carbo, gordura, laticinio, fruta) cresce ou encolhe junto, na mesma proporcao, pra
 *    fechar as calorias (entre 30% e 250%). Os dois ajustes se olham algumas vezes,
 *    porque o pao e o arroz tambem tem proteina. Item "fixo" (verdura, tempero) nao muda.
 * A composicao do cardapio da pessoa fica: arroz continua arroz, so muda quanto.
 */
function escalarItens(itens: ItemRefeicao[], alvo: { kcal: number; prot: number }, alimentos: Map<string, Alimento>): ItemRefeicao[] {
  const info = itens.map(i => {
    const a = alimentos.get(i.alimentoId)
    return { i, a, papel: a ? papelNoAjuste(a.categoria) : ('fixo' as const) }
  })
  const movel = (p: string) => p === 'movel'
  const gramasCom = (kp: number, k: number) =>
    info.map(x => (x.papel === 'proteina' ? x.i.gramas * kp : movel(x.papel) ? x.i.gramas * k : x.i.gramas))
  const soma = (g: number[], f: (a: Alimento) => number, filtro: (p: string) => boolean = () => true) =>
    info.reduce((t, x, n) => t + (x.a && filtro(x.papel) ? (f(x.a) * g[n]) / 100 : 0), 0)

  // comer carbo e gordura muda a proteina tambem (o pao tem proteina): ajusta uma coisa, olha de novo
  let kp = 1
  let k = 1
  for (let volta = 0; volta < 6; volta++) {
    const g = gramasCom(kp, k)
    const protDeProteina = soma(g, a => a.prot, p => p === 'proteina')
    const kcalMovel = soma(g, a => a.kcal, movel)
    if (protDeProteina > 0) {
      kp = limita(kp * (protDeProteina + (alvo.prot - soma(g, a => a.prot))) / protDeProteina, 0.7, 1.6)
    }
    const g2 = gramasCom(kp, k)
    if (kcalMovel > 0) {
      k = limita(k * (kcalMovel + (alvo.kcal - soma(g2, a => a.kcal))) / kcalMovel, 0.3, 2.5)
    }
  }
  // as calorias mandam: se a proteina puxou o total pra cima e o resto ja esta no minimo, a proteina cede
  let g = gramasCom(kp, k)
  const kcalAgora = soma(g, a => a.kcal)
  const kcalProteina = soma(g, a => a.kcal, p => p === 'proteina')
  if (kcalAgora > alvo.kcal * 1.02 && kcalProteina > 0) {
    kp = limita((kp * (kcalProteina - (kcalAgora - alvo.kcal))) / kcalProteina, 0.7, 1.6)
    g = gramasCom(kp, k)
  }

  return info.map((x, n) => {
    if (!x.a || x.papel === 'fixo') return { ...x.i }
    const gr = gramasRedondas(g[n])
    const { qtd, medida } = melhorMedida(x.a, gr)
    return { alimentoId: x.i.alimentoId, qtd, medida, gramas: gr }
  })
}

/**
 * Refaz as porcoes de cada refeicao do plano pra o dia fechar nas metas novas,
 * mantendo a fatia de cada refeicao (o almoco continua sendo o mesmo tanto do dia) e
 * os mesmos alimentos. As opcoes da refeicao saem do tamanho do novo padrao. So muda
 * quantidade: nao mexe em alimento, horario nem modo. Refeicao sem itens fica como esta.
 *
 * Quem tem diabetes tipo 1 nao deve usar isso sozinho: mexe no carbo de cada refeicao.
 */
export function ajustarPlanoAoObjetivo(
  refeicoes: Omit<RefeicaoSalva, 'ordem'>[],
  metas: { kcal: number; prot: number },
  alimentos: Map<string, Alimento>,
): Omit<RefeicaoSalva, 'ordem'>[] {
  const kcalDe = (itens: ItemRefeicao[]) => macrosDosItens(itens, alimentos).kcal
  const total = refeicoes.reduce((t, r) => t + kcalDe(r.itens), 0)
  if (total <= 0) return refeicoes
  return refeicoes.map(r => {
    const kcal = kcalDe(r.itens)
    if (kcal <= 0) return r
    const f = kcal / total
    const alvo = { kcal: metas.kcal * f, prot: metas.prot * f }
    return {
      ...r,
      itens: escalarItens(r.itens, alvo, alimentos),
      ...(r.opcoes?.length
        ? { opcoes: r.opcoes.map(o => ({ ...o, itens: escalarItens(o.itens, alvo, alimentos) })) }
        : {}),
    }
  })
}
