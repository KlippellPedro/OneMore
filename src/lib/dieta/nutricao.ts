import type { Alimento, Perfil, RegistroDieta, ItemRefeicao, NutrientesConsumidos } from '../../db/types'
// com .ts pra os testes (node) importarem este arquivo direto, sem passar pelo vite
import { mesmoTexto, medidaPlural } from '../app/format.ts'

export interface Macros {
  kcal: number; prot: number; carb: number; gord: number; fibra: number
  /** Miligramas. So aparece na tela pra quem ligou hipertensao no perfil. */
  sodio: number
}

export const ZERO: Macros = { kcal: 0, prot: 0, carb: 0, gord: 0, fibra: 0, sodio: 0 }

/** Macros de `gramas` de um alimento (a tabela e sempre por 100 g). */
export function macrosDe(a: Alimento, gramas: number): Macros {
  const f = gramas / 100
  return {
    kcal: a.kcal * f,
    prot: a.prot * f,
    carb: a.carb * f,
    gord: a.gord * f,
    fibra: (a.fibra ?? 0) * f,
    sodio: (a.sodio ?? 0) * f,
  }
}

function nutrientesValidos(v: unknown): v is NutrientesConsumidos {
  if (!v || typeof v !== 'object') return false
  const n = v as Record<string, unknown>
  return ['kcal', 'prot', 'carb', 'gord', 'fibra', 'sodio'].every(k =>
    typeof n[k] === 'number' && Number.isFinite(n[k]) && (n[k] as number) >= 0,
  )
}

function composicaoValida(a?: Alimento): a is Alimento {
  if (!a) return false
  const base = [a.kcal, a.prot, a.carb, a.gord]
  return base.every(n => Number.isFinite(n) && n >= 0)
    && (a.fibra == null || (Number.isFinite(a.fibra) && a.fibra >= 0))
    && (a.sodio == null || (Number.isFinite(a.sodio) && a.sodio >= 0))
}

/** Usa o snapshot do diario; so registros antigos sem snapshot consultam o catalogo atual. */
export function macrosDoRegistro(r: RegistroDieta, alimento?: Alimento): Macros {
  if (nutrientesValidos(r.nutrientes)) return { ...r.nutrientes }
  return composicaoValida(alimento) && Number.isFinite(r.gramas) && r.gramas >= 0
    ? macrosDe(alimento, r.gramas) : { ...ZERO }
}

/** Completa registros antigos importados sem trocar valores ja congelados. */
export function completarSnapshotRegistro(r: RegistroDieta, alimento?: Alimento): RegistroDieta {
  const gramasValidas = Number.isFinite(r.gramas) && r.gramas >= 0
  const nutrientes = nutrientesValidos(r.nutrientes)
    ? r.nutrientes
    : composicaoValida(alimento) && gramasValidas ? macrosDe(alimento, r.gramas) : undefined
  const alimentoNome = typeof r.alimentoNome === 'string' && r.alimentoNome.trim()
    ? r.alimentoNome.trim() : typeof alimento?.nome === 'string' ? alimento.nome : undefined
  const alimentoMarca = typeof r.alimentoMarca === 'string' && r.alimentoMarca.trim()
    ? r.alimentoMarca.trim() : typeof alimento?.marca === 'string' ? alimento.marca : undefined
  const sodioInformado = typeof r.sodioInformado === 'boolean'
    ? r.sodioInformado : typeof alimento?.sodio === 'number' && Number.isFinite(alimento.sodio) && alimento.sodio >= 0
  return {
    ...r,
    ...(alimentoNome ? { alimentoNome } : {}),
    ...(alimentoMarca ? { alimentoMarca } : {}),
    ...(nutrientes ? { nutrientes: { ...nutrientes } } : {}),
    sodioInformado,
  }
}

export function somaMacros(...ms: Macros[]): Macros {
  return ms.reduce((acc, m) => ({
    kcal: acc.kcal + m.kcal,
    prot: acc.prot + m.prot,
    carb: acc.carb + m.carb,
    gord: acc.gord + m.gord,
    fibra: acc.fibra + m.fibra,
    sodio: acc.sodio + m.sodio,
  }), { ...ZERO })
}

/** Soma dos macros de uma lista de itens do plano (alimento que saiu do catalogo conta zero). */
export function macrosDosItens(itens: ItemRefeicao[], mapa: Map<string, Alimento>): Macros {
  return somaMacros(...itens.map(i => {
    const a = mapa.get(i.alimentoId)
    return a ? macrosDe(a, i.gramas) : ZERO
  }))
}

/** "+20" / "−35" / "igual": a diferenca pra um valor de referencia, ja arredondada. */
export function diferenca(v: number, base: number): string {
  const d = Math.round(v - base)
  return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`
}

export function totalDoDia(
  registros: RegistroDieta[],
  mapa: Map<string, Alimento>,
): Macros {
  return somaMacros(...registros.map(r => {
    const a = mapa.get(r.alimentoId)
    return macrosDoRegistro(r, a)
  }))
}

export function totalDoPlano(
  itens: ItemRefeicao[],
  mapa: Map<string, Alimento>,
): Macros {
  return somaMacros(...itens.map(i => {
    const a = mapa.get(i.alimentoId)
    return a ? macrosDe(a, i.gramas) : ZERO
  }))
}

/**
 * Itens do plano que ainda nao foram lancados no diario. Deixa a refeicao ser
 * comida em pedacos (trocando um item, comendo o resto depois) sem sumir com o
 * que falta nem duplicar o que ja entrou.
 */
export function pendentesDoPlano(
  itens: ItemRefeicao[],
  registros: RegistroDieta[],
): ItemRefeicao[] {
  const jaLancados = new Map<string, number>()
  for (const r of registros) {
    // um item trocado por equivalente aponta pro alimento que ele substituiu
    const chave = r.noLugarDe ?? r.alimentoId
    jaLancados.set(chave, (jaLancados.get(chave) ?? 0) + 1)
  }
  return itens.filter(i => {
    const n = jaLancados.get(i.alimentoId) ?? 0
    if (n > 0) { jaLancados.set(i.alimentoId, n - 1); return false }
    return true
  })
}

/** Converte uma quantidade numa medida caseira para gramas. */
export function paraGramas(a: Alimento, qtd: number, medida: string): number {
  if (medida === 'g' || medida === 'ml') return qtd
  // mesmoTexto e nao ===: o plano salvo antes do catalogo ganhar acento guarda
  // "unidade média" sem acento, e a medida precisa resolver do mesmo jeito
  const m = a.medidas.find(x => mesmoTexto(x.nome, medida))
  return m ? qtd * m.gramas : qtd
}

/* ------------------------------------------------------------------ */
/* METAS                                                               */
/* ------------------------------------------------------------------ */

export function idadeDe(nascimento?: string, fallback = 25): number {
  if (!nascimento) return fallback
  const [a, m, d] = nascimento.split('-').map(Number)
  const hoje = new Date()
  let idade = hoje.getFullYear() - a
  const passou = hoje.getMonth() + 1 > m || (hoje.getMonth() + 1 === m && hoje.getDate() >= d)
  if (!passou) idade--
  return Math.max(10, Math.min(100, idade))
}

/** Taxa metabolica basal - Mifflin-St Jeor. */
export function tmb(p: Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento' | 'idade'>): number {
  const idade = idadeDe(p.nascimento, p.idade)
  const base = 10 * p.pesoKg + 6.25 * p.alturaCm - 5 * idade
  return Math.round(p.sexo === 'M' ? base + 5 : base - 161)
}

export function gastoDiario(p: Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento' | 'idade' | 'atividade'>): number {
  return Math.round(tmb(p) * p.atividade)
}

export const AJUSTE_OBJETIVO = {
  cutting: -0.20,
  manutencao: 0,
  bulking: 0.12,
} as const

export interface SugestaoMetas extends Macros { gasto: number; tmb: number }

/**
 * Sugere kcal + macros a partir do perfil.
 * Proteina e gordura por kg de peso; carboidrato leva o que sobra.
 */
/** Teto diario de sodio recomendado pela OMS, em mg. */
export const LIMITE_SODIO_OMS = 2000

export function sugerirMetas(
  p: Pick<Perfil, 'sexo' | 'pesoKg' | 'alturaCm' | 'nascimento' | 'idade' | 'atividade' | 'objetivo'>,
): SugestaoMetas {
  const base = tmb(p)
  const gasto = Math.round(base * p.atividade)
  const kcal = Math.round(gasto * (1 + AJUSTE_OBJETIVO[p.objetivo]))

  const protPorKg = p.objetivo === 'cutting' ? 2.2 : 2.0
  const prot = Math.round(p.pesoKg * protPorKg)

  const gordPorKg = p.objetivo === 'cutting' ? 0.8 : p.objetivo === 'bulking' ? 1.1 : 1.0
  let gord = Math.round(p.pesoKg * gordPorKg)
  // piso de seguranca: nunca abaixo de 20% das calorias
  gord = Math.max(gord, Math.round((kcal * 0.20) / 9))

  const carb = Math.max(0, Math.round((kcal - prot * 4 - gord * 9) / 4))

  return {
    kcal, prot, carb, gord,
    fibra: Math.round(kcal / 1000 * 14),
    // 2000 mg e o teto diario da OMS pra adulto. Nao muda com peso nem objetivo,
    // entao e constante mesmo - nao ha conta a fazer aqui.
    sodio: LIMITE_SODIO_OMS,
    gasto, tmb: base,
  }
}

/** Percentual da meta atingido, limitado pra barra nao estourar visualmente. */
export function pct(atual: number, meta: number) {
  if (!meta) return 0
  return Math.max(0, atual / meta)
}

/**
 * Faixa de calorias que conta como "na regua" pra cada objetivo (percentual da meta):
 * perder aceita ficar um pouco abaixo e pouco acima; ganhar aceita passar mais do que
 * faltar; manter fica em +-10%.
 */
export const FAIXA_KCAL: Record<Perfil['objetivo'], readonly [number, number]> = {
  cutting: [0.85, 1.05],
  manutencao: [0.9, 1.1],
  bulking: [0.95, 1.15],
}

/** Dia "batido": calorias na faixa do objetivo e proteina >= 90% da meta. */
export function diaBatido(t: Macros, p: Pick<Perfil, 'metaKcal' | 'metaProt'> & { objetivo?: Perfil['objetivo'] }) {
  const k = pct(t.kcal, p.metaKcal)
  const pr = pct(t.prot, p.metaProt)
  const [min, max] = FAIXA_KCAL[p.objetivo ?? 'manutencao'] ?? FAIXA_KCAL.manutencao
  return { kcalOk: k >= min && k <= max, protOk: pr >= 0.9 }
}

/**
 * Nome da medida do jeito que o catalogo escreve hoje.
 *
 * O item do plano guarda o texto de quando foi criado - quem montou o cardapio
 * antes do catalogo ganhar acento tem "unidade média" salvo. Mostrar a grafia
 * do catalogo deixa a tela inteira acentuada sem precisar reescrever o dado da
 * pessoa, e se o alimento sumiu, devolve o que estava salvo mesmo.
 */
export function nomeMedida(a: Alimento | undefined, medida: string, qtd?: number): string {
  const nome = a?.medidas.find(x => mesmoTexto(x.nome, medida))?.nome ?? medida
  // com a quantidade, concorda: "3 unidades", nao "3 unidade"
  return qtd == null ? nome : medidaPlural(nome, qtd)
}
