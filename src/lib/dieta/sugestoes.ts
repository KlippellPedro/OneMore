import type { Alimento, ItemRefeicao } from '../../db/types'
// com .ts: o node --test importa este arquivo direto, e sem extensao ele nao acha o vizinho
import { macrosDe, somaMacros, ZERO, type Macros } from './nutricao.ts'
import { semAcento } from '../app/format.ts'
import { escalarRefeicao, type AlvoRefeicao, type Slot } from './escalar.ts'
import { equivalentes } from './substituicoes.ts'
import { MODELOS_REFEICAO, type ModeloRefeicao, type TipoRefeicao } from '../../db/refeicoesModelo.ts'

/**
 * Sugestoes de OPCAO pra uma refeicao do plano: "hoje nao quero pao com ovo, o
 * que como no lugar?". Puro - os testes importam direto, sem Dexie.
 *
 * Duas fontes: a biblioteca de refeicoes (db/refeicoesModelo.ts), escalada pro
 * tamanho da refeicao que a pessoa ja tem, e variacoes da propria refeicao dela
 * (a mesma, com outra proteina ou outro carboidrato). Tudo deterministico, sem
 * aleatorio: da pra testar, e dois aparelhos mostram a mesma lista.
 */

/* ------------------------------------------------------------------ */
/* Tipo da refeicao                                                    */
/* ------------------------------------------------------------------ */

const emMinutos = (horario?: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(horario ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/**
 * Que tipo de refeicao e. Pelo nome primeiro (cafe, almoco, jantar, lanche,
 * pre/pos-treino, ceia); sem nome reconhecido, pelo horario.
 */
export function tipoRefeicao(nome: string, horario?: string): TipoRefeicao {
  const n = semAcento(nome)
  if (/\bpre\b|pre-?treino/.test(n)) return 'preTreino'
  if (/\bpos\b|pos-?treino/.test(n)) return 'posTreino'
  if (/ceia/.test(n)) return 'ceia'
  if (/cafe/.test(n)) return 'cafe'
  if (/lanche|colacao/.test(n)) return 'lanche'
  if (/almoco|jantar|janta|refeicao principal/.test(n)) return 'principal'

  const min = emMinutos(horario)
  if (min == null) return 'lanche'
  if (min >= 5 * 60 && min < 10 * 60) return 'cafe'
  if (min >= 10 * 60 && min < 11 * 60 + 30) return 'lanche'
  if (min >= 11 * 60 + 30 && min < 14 * 60 + 30) return 'principal'
  if (min >= 14 * 60 + 30 && min < 17 * 60 + 30) return 'lanche'
  if (min >= 17 * 60 + 30 && min < 22 * 60) return 'principal'
  return 'ceia'
}

/** Que modelos servem de opcao pra cada tipo (pos-treino aproveita os de lanche). */
const MODELOS_DO_TIPO: Record<TipoRefeicao, ModeloRefeicao['tipo']> = {
  cafe: 'cafe', lanche: 'lanche', principal: 'principal', preTreino: 'preTreino', posTreino: 'lanche', ceia: 'ceia',
}

/* ------------------------------------------------------------------ */
/* Alvo                                                                */
/* ------------------------------------------------------------------ */

const somaItens = (itens: ItemRefeicao[], alimentos: Map<string, Alimento>): Macros =>
  somaMacros(...itens.map(i => {
    const a = alimentos.get(i.alimentoId)
    return a ? macrosDe(a, i.gramas) : ZERO
  }))

/**
 * Do tamanho de quanto? Dos macros do padrao da refeicao. Refeicao sem padrao
 * (vazia ou sem alimento que exista) usa a fatia da meta do dia.
 */
export function alvoDaRefeicao(
  itens: ItemRefeicao[], alimentos: Map<string, Alimento>,
  fallback?: { metaDia: AlvoRefeicao; refeicoes: number },
): AlvoRefeicao | null {
  const m = somaItens(itens, alimentos)
  if (m.kcal > 0) return { kcal: m.kcal, prot: m.prot, carb: m.carb, gord: m.gord }
  if (!fallback || fallback.refeicoes <= 0) return null
  const f = 1 / fallback.refeicoes
  const d = fallback.metaDia
  return { kcal: d.kcal * f, prot: d.prot * f, carb: d.carb * f, gord: d.gord * f }
}

/* ------------------------------------------------------------------ */
/* Sugestoes                                                           */
/* ------------------------------------------------------------------ */

export type RotuloSugestao = 'MAIS PARECIDA' | 'MAIS LEVE' | 'MAIS PROTEÍNA' | 'RÁPIDA'

export interface Sugestao {
  /** 'mod:<id do modelo>' ou 'var:<posicao do item>:<id do alimento>'. */
  id: string
  nome: string
  origem: 'modelo' | 'variacao'
  itens: ItemRefeicao[]
  macros: Macros
  rotulos: RotuloSugestao[]
  /** Quanto menor, mais parecida com o padrao. */
  score: number
  /** Alimento que carrega a refeicao: so uma sugestao por ele aparece. */
  principal: string
}

export interface PedidoSugestoes {
  /** O padrao da refeicao: de onde sai o tamanho e as variacoes. */
  refeicao: { nome: string; horario?: string; itens: ItemRefeicao[] }
  alimentos: Map<string, Alimento>
  /** Tamanho da refeicao. Sem isso, vem dos macros do padrao. */
  alvo?: AlvoRefeicao
  /** true = o alimento conflita com uma restricao da pessoa e nao pode entrar. */
  conflita?: (alimentoId: string) => boolean
  /** Carbo travado no do alvo (+-5 g): pra quem conta carbo. */
  travaCarbo?: boolean
  /** Alimentos que a pessoa comeu nos ultimos 3 dias: a sugestao com eles perde um pouco. */
  recentes?: ReadonlySet<string>
  /** Nomes das opcoes que a pessoa ja tem: nao sugere de novo. */
  jaTem?: string[]
  /** Pagina da lista (comeca em 0); passou da ultima, volta pra primeira. */
  pagina?: number
  porPagina?: number
  /** So pra teste. */
  modelos?: ModeloRefeicao[]
}

export interface ResultadoSugestoes {
  sugestoes: Sugestao[]
  pagina: number
  paginas: number
  /** Quantas passaram nos filtros, no total. */
  total: number
}

/** Tolerancias do filtro: o que foge disso nao e "a mesma refeicao". */
export const FOLGA_KCAL = 0.15
export const MINIMO_PROTEINA = 0.8
/** Carbo abaixo de metade do padrao ja e outro tipo de refeicao (6 ovos mexidos no lugar do cuscuz). */
export const MINIMO_CARBO = 0.5
/** Com carbo travado, quanto o carbo da sugestao pode fugir do padrao (gramas). */
export const TOLERANCIA_CARBO = 5

const POR_PAGINA = 4

interface Candidato {
  id: string
  nome: string
  origem: Sugestao['origem']
  itens: ItemRefeicao[]
  macros: Macros
  principal: string
  rapida: boolean
}

function alimentoPrincipal(itens: ItemRefeicao[], alimentos: Map<string, Alimento>, papeis?: Map<string, Slot['papel']>): string {
  const gramasDe = (i: ItemRefeicao, macro: 'prot' | 'carb') => (alimentos.get(i.alimentoId)?.[macro] ?? 0) * i.gramas
  const dePapel = (p: Slot['papel']) => itens.filter(i => papeis?.get(i.alimentoId) === p)
  const maior = (lista: ItemRefeicao[], macro: 'prot' | 'carb') =>
    lista.reduce<ItemRefeicao | null>((m, i) => (!m || gramasDe(i, macro) > gramasDe(m, macro) ? i : m), null)
  return (maior(dePapel('proteina'), 'prot') ?? maior(dePapel('carbo'), 'carb') ?? itens[0])?.alimentoId ?? ''
}

function candidatosDosModelos(p: PedidoSugestoes, alvo: AlvoRefeicao): Candidato[] {
  const tipo = MODELOS_DO_TIPO[tipoRefeicao(p.refeicao.nome, p.refeicao.horario)]
  const saida: Candidato[] = []
  for (const m of p.modelos ?? MODELOS_REFEICAO) {
    if (m.tipo !== tipo) continue
    // receita com alimento que a pessoa nao tem (apagou) ou nao pode comer: nao serve
    if (m.slots.some(s => !p.alimentos.has(s.alimento) || p.conflita?.(s.alimento))) continue
    const { itens, macros } = escalarRefeicao(m.slots, alvo, p.alimentos, { travaCarbo: p.travaCarbo })
    // a porcao minima da proteina pode comer todas as calorias e zerar o arroz: "arroz, feijao e
    // omelete" sem arroz nem feijao nao e a receita - sai
    if (!m.slots.every(s => itens.some(i => i.alimentoId === s.alimento))) continue
    const papeis = new Map(m.slots.map(s => [s.alimento, s.papel] as const))
    saida.push({
      id: `mod:${m.id}`, nome: m.nome, origem: 'modelo', itens, macros,
      principal: alimentoPrincipal(itens, p.alimentos, papeis), rapida: !!m.rapida,
    })
  }
  return saida
}

/** O alimento da categoria `categoria` que mais pesa no `macro` do padrao. */
function maiorDaCategoria(
  itens: ItemRefeicao[], alimentos: Map<string, Alimento>, categoria: string, macro: 'prot' | 'carb',
): { indice: number; alimento: Alimento; gramas: number } | null {
  let melhor: { indice: number; alimento: Alimento; gramas: number; valor: number } | null = null
  itens.forEach((i, indice) => {
    const a = alimentos.get(i.alimentoId)
    if (!a || semAcento(a.categoria) !== semAcento(categoria)) return
    const valor = a[macro] * i.gramas
    if (valor > 0 && (!melhor || valor > melhor.valor)) melhor = { indice, alimento: a, gramas: i.gramas, valor }
  })
  return melhor
}

const ids = (...nomes: string[]) => new Set(nomes.map(n => `al_${n}`))

/*
 * "Outra proteina" e "outro carboidrato" so valem entre alimentos que alguem
 * serve no mesmo tipo de refeicao: salmao no cafe da manha ou farinha de
 * mandioca antes do treino fecham a conta e nao enganam ninguem. Por isso as
 * variacoes saem destas listas, nao de tudo que tem a mesma categoria.
 */
const PROTEINA_DE_PRATO = (id: string) => !ids(
  'bacon-frito', 'linguica-calabresa', 'presunto-magro', 'peito-de-peru-defumado',
  'ovo-de-codorna-cozido', 'clara-de-ovo', 'hamburguer-bovino', 'coracao-de-frango-grelhado', 'figado-bovino-grelhado',
).has(id)
const PROTEINA_LEVE = ids(
  'ovo-de-galinha-cozido', 'ovo-mexido-com-oleo', 'peito-de-peru-defumado',
  'presunto-magro', 'peito-de-frango-desfiado', 'atum-em-lata-na-agua',
)
const CARBO_DE_PRATO = ids(
  'arroz-branco-cozido', 'arroz-integral-cozido', 'macarrao-cozido', 'batata-inglesa-cozida', 'batata-doce-cozida',
  'mandioca-cozida', 'inhame-cozido', 'cuscuz-de-milho-cozido', 'quinoa-cozida',
)
const CARBO_DE_MANHA = ids(
  'pao-frances', 'pao-de-forma-integral', 'pao-de-forma-branco', 'torrada-integral', 'tapioca-goma-hidratada',
  'cuscuz-de-milho-cozido', 'aveia-em-flocos', 'pao-de-queijo', 'panqueca-de-aveia',
)
const CARBO_DE_TREINO = ids('batata-doce-cozida', 'mandioca-cozida', 'inhame-cozido', 'pao-frances', 'tapioca-goma-hidratada')

/** O que pode entrar no lugar da proteina / do carboidrato, por tipo de refeicao. null = nao troca. */
function permitidosDe(tipo: TipoRefeicao): { proteina: (id: string) => boolean; carbo: ((id: string) => boolean) | null } {
  switch (tipo) {
    case 'principal': return { proteina: PROTEINA_DE_PRATO, carbo: id => CARBO_DE_PRATO.has(id) }
    case 'preTreino': return { proteina: () => false, carbo: id => CARBO_DE_TREINO.has(id) }
    case 'ceia': return { proteina: id => PROTEINA_LEVE.has(id), carbo: null }
    default: return { proteina: id => PROTEINA_LEVE.has(id), carbo: id => CARBO_DE_MANHA.has(id) }
  }
}

/** "Peito de frango grelhado" e "Peito de frango desfiado" sao o mesmo alimento pra quem escolhe: 3 primeiras palavras iguais. */
const raizDoNome = (nome: string) => semAcento(nome).split(/[\s-]+/).slice(0, 3).join(' ')

/** A mesma refeicao do padrao com outra proteina ou outro carboidrato (os equivalentes de lib/dieta/substituicoes). */
function candidatosDeVariacao(p: PedidoSugestoes): Candidato[] {
  const { itens, nome, horario } = p.refeicao
  const permitidos = permitidosDe(tipoRefeicao(nome, horario))
  const pool = [...p.alimentos.values()].filter(a => !p.conflita?.(a.id))
  const jaNoPadrao = new Set(itens.map(i => i.alimentoId))
  const saida: Candidato[] = []

  const trocar = (
    base: { indice: number; alimento: Alimento; gramas: number }, categoria: string, carbo: boolean,
    pode: (id: string) => boolean, quantas: number,
  ) => {
    const eq = equivalentes(base.alimento, base.gramas, pool, { priorizarCarbo: carbo, limite: 12 })
    const outros = eq.lista
      .filter(s => semAcento(s.alimento.categoria) === semAcento(categoria))
      .filter(s => pode(s.alimento.id) && !jaNoPadrao.has(s.alimento.id))
      .filter(s => raizDoNome(s.alimento.nome) !== raizDoNome(base.alimento.nome))
      .slice(0, quantas)
    for (const s of outros) {
      const novos = itens.map((it, i) => (i === base.indice
        ? { alimentoId: s.alimento.id, qtd: s.qtd, medida: s.medida, gramas: s.gramas }
        : { ...it }))
      saida.push({
        id: `var:${base.indice}:${s.alimento.id}`,
        nome: `${nome} com ${s.alimento.nome.toLowerCase()}`,
        origem: 'variacao', itens: novos, macros: somaItens(novos, p.alimentos),
        // trocar so o carbo nao muda a proteina da refeicao: nao tira a vaga de um modelo com outra proteina
        principal: carbo ? `carbo:${s.alimento.id}` : s.alimento.id, rapida: false,
      })
    }
  }

  const proteina = maiorDaCategoria(itens, p.alimentos, 'Proteínas', 'prot')
  if (proteina) trocar(proteina, 'Proteínas', false, permitidos.proteina, 2)
  const carboidrato = maiorDaCategoria(itens, p.alimentos, 'Carboidratos', 'carb')
  if (carboidrato && permitidos.carbo) trocar(carboidrato, 'Carboidratos', true, permitidos.carbo, 1)
  return saida
}

/**
 * As opcoes que o app sugere pra uma refeicao, da mais parecida com o padrao
 * pra menos, paginadas.
 *
 * Fica de fora o que nao e "a mesma refeicao": alimento que nao existe ou
 * conflita com restricao, kcal a mais de 15% do alvo, proteina abaixo de 80%,
 * carbo abaixo de metade (e, com carbo travado, o que nao fecha o carbo). No resto, ganha quem erra
 * menos o alvo, com bonus de favorito e penalidade pra comida dos ultimos 3
 * dias, e so uma por alimento principal - tres receitas de frango nao sao tres
 * opcoes.
 */
export function sugerirOpcoes(p: PedidoSugestoes): ResultadoSugestoes {
  const alvo = p.alvo ?? alvoDaRefeicao(p.refeicao.itens, p.alimentos)
  if (!alvo || alvo.kcal <= 0) return { sugestoes: [], pagina: 0, paginas: 1, total: 0 }

  const jaTem = new Set((p.jaTem ?? []).map(semAcento))
  const todos = [...candidatosDosModelos(p, alvo), ...candidatosDeVariacao(p)]
    .filter(c => !jaTem.has(semAcento(c.nome)))
    // restricao vale pra refeicao inteira: a variacao herda os itens do padrao, e o padrao pode ter o que a pessoa evita
    .filter(c => !c.itens.some(i => p.conflita?.(i.alimentoId)))
    .filter(c => c.itens.length > 0 && Math.abs(c.macros.kcal - alvo.kcal) / alvo.kcal <= FOLGA_KCAL)
    .filter(c => alvo.prot < 5 || c.macros.prot >= alvo.prot * MINIMO_PROTEINA)
    .filter(c => alvo.carb < 15 || c.macros.carb >= alvo.carb * MINIMO_CARBO)
    .filter(c => !p.travaCarbo || Math.abs(c.macros.carb - alvo.carb) <= TOLERANCIA_CARBO)

  const pontuar = (c: Candidato) => {
    let s = Math.abs(c.macros.kcal - alvo.kcal) / Math.max(alvo.kcal, 1)
      + 0.8 * Math.abs(c.macros.prot - alvo.prot) / Math.max(alvo.prot, 10)
    if (p.travaCarbo) s += 2 * Math.abs(c.macros.carb - alvo.carb) / Math.max(alvo.carb, 10)
    if (c.itens.some(i => p.alimentos.get(i.alimentoId)?.favorito)) s -= 0.2
    if (p.recentes?.has(c.principal)) s += 0.3
    return s
  }

  const pontuados = todos.map(c => ({ c, score: pontuar(c) }))
    .sort((a, b) => a.score - b.score || a.c.id.localeCompare(b.c.id))

  // uma por alimento principal: a de menor score fica
  const vistos = new Set<string>()
  const diversas = pontuados.filter(({ c }) => {
    if (vistos.has(c.principal)) return false
    vistos.add(c.principal)
    return true
  })

  const sugestoes: Sugestao[] = diversas.map(({ c, score }) => ({
    id: c.id, nome: c.nome, origem: c.origem, itens: c.itens, macros: c.macros,
    rotulos: [], score, principal: c.principal,
  }))
  rotular(sugestoes, alvo, new Map(diversas.map(d => [d.c.id, d.c.rapida])))

  const porPagina = Math.max(1, p.porPagina ?? POR_PAGINA)
  const paginas = Math.max(1, Math.ceil(sugestoes.length / porPagina))
  const pagina = ((p.pagina ?? 0) % paginas + paginas) % paginas
  return { sugestoes: sugestoes.slice(pagina * porPagina, (pagina + 1) * porPagina), pagina, paginas, total: sugestoes.length }
}

/**
 * Rotulos da lista inteira (nao da pagina): o mesmo rotulo nao muda de dono
 * quando a pessoa vira a pagina. Cada um vai pra uma sugestao diferente.
 */
function rotular(lista: Sugestao[], alvo: AlvoRefeicao, rapidas: Map<string, boolean>) {
  if (!lista.length) return
  const livres = () => lista.filter(s => !s.rotulos.some(r => r !== 'RÁPIDA'))

  lista[0].rotulos.push('MAIS PARECIDA')

  const proteicas = livres().filter(s => s.macros.prot > alvo.prot * 1.05)
  if (proteicas.length) {
    proteicas.reduce((m, s) => (s.macros.prot > m.macros.prot ? s : m)).rotulos.push('MAIS PROTEÍNA')
  }
  const leves = livres().filter(s => s.macros.kcal < alvo.kcal * 0.95)
  if (leves.length) {
    leves.reduce((m, s) => (s.macros.kcal < m.macros.kcal ? s : m)).rotulos.push('MAIS LEVE')
  }
  for (const s of lista) if (rapidas.get(s.id)) s.rotulos.push('RÁPIDA')
}

/* ------------------------------------------------------------------ */
/* Igualar ao padrao                                                   */
/* ------------------------------------------------------------------ */

/** Papel de um alimento numa refeicao, pela categoria (e a regra de "Igualar ao padrao"). */
export function papelDaCategoria(categoria: string): Slot['papel'] {
  switch (semAcento(categoria)) {
    case 'proteinas': case 'suplementos': return 'proteina'
    case 'carboidratos': case 'frutas': case 'leguminosas': case 'doces e lanches': return 'carbo'
    case 'gorduras': return 'gordura'
    default: return 'fixo'
  }
}

/**
 * Refaz as porcoes de uma opcao pra ficar do tamanho do padrao: os itens dela
 * viram os slots do `escalarRefeicao`, com o papel deduzido da categoria e o
 * peso de cada um igual ao quanto ele pesa hoje em calorias (a proporcao entre
 * os de mesmo papel se mantem).
 */
export function igualarAoPadrao(
  itens: ItemRefeicao[], alvo: AlvoRefeicao, alimentos: Map<string, Alimento>, travaCarbo = false,
): ItemRefeicao[] {
  const slots: Slot[] = []
  for (const i of itens) {
    const a = alimentos.get(i.alimentoId)
    if (!a) continue
    const papel = papelDaCategoria(a.categoria)
    const kcal = Math.max(1, (a.kcal * i.gramas) / 100)
    slots.push(papel === 'fixo'
      ? { alimento: a.id, papel, gramas: i.gramas }
      : { alimento: a.id, papel, peso: kcal, ...(papel === 'proteina' ? { min: Math.round(i.gramas * 0.6) } : {}) })
  }
  if (!slots.length) return itens.map(i => ({ ...i }))
  return escalarRefeicao(slots, alvo, alimentos, { travaCarbo }).itens
}
