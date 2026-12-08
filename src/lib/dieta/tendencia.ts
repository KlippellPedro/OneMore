import { maisDias } from '../social/cartao.ts'
import { KCAL_POR_KG, metaPorRitmo, type Objetivo } from './objetivo.ts'

/**
 * Acompanhamento do peso: tendencia, ritmo real, gasto medido, check-in semanal e o
 * "proximo passo" do dia. Puro - testado sem banco.
 *
 * A balanca oscila 1 a 2 kg so de agua, sal e o que foi comido ontem. Por isso nada aqui
 * olha o peso de um dia: tudo parte da TENDENCIA (media movel exponencial), que e a curva
 * que sobra quando a oscilacao e filtrada. E tudo e estimativa: os numeros saem com
 * confianca, e o app nunca ajusta a meta sozinho.
 */

/** Peso dado a cada dia novo na media: 0,1 = a media olha uns 10 dias pra tras. */
export const ALFA = 0.1
/** Janela do ritmo real, em dias. */
export const JANELA_RITMO = 21
/** Janela do gasto medido, em dias. */
export const JANELA_GASTO = 28
/** Dias confiaveis minimos pra o app dizer qual e o gasto da pessoa. */
export const MIN_DIAS_CONFIAVEIS = 14
/** Pesagens minimas dentro da janela do gasto. */
export const MIN_PESAGENS = 6
/** O check-in nunca muda a meta em mais que isso de uma vez. */
export const MAX_MUDANCA_CHECKIN = 150

export interface Pesagem { data: string; peso: number }

export interface PontoTendencia {
  data: string
  /** Peso filtrado do dia. */
  tendencia: number
  /** O peso da balanca nesse dia; ausente nos dias sem pesagem. */
  peso?: number
}

const msDe = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
export const diasEntre = (de: string, ate: string) => Math.round((msDe(ate) - msDe(de)) / 86400000)

/** Uma pesagem por dia (a media, se houver duas), em ordem, sem valores impossiveis. */
function pesagensLimpas(pesagens: Pesagem[]): Pesagem[] {
  const porDia = new Map<string, number[]>()
  for (const p of pesagens) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.data) || !Number.isFinite(p.peso) || p.peso < 20 || p.peso > 400) continue
    const l = porDia.get(p.data) ?? []
    l.push(p.peso)
    porDia.set(p.data, l)
  }
  return [...porDia.entries()]
    .map(([data, l]) => ({ data, peso: l.reduce((a, b) => a + b, 0) / l.length }))
    .sort((a, b) => a.data.localeCompare(b.data))
}

/**
 * A curva de tendencia, um ponto por dia do primeiro ao ultimo peso. Dia sem pesagem usa o
 * peso interpolado entre as duas pesagens vizinhas, e a media (`t = t + ALFA * (peso - t)`)
 * anda em cima disso. Comeca no primeiro peso.
 */
export function tendenciaDoPeso(pesagens: Pesagem[]): PontoTendencia[] {
  const l = pesagensLimpas(pesagens)
  if (!l.length) return []
  const saida: PontoTendencia[] = []
  let t = l[0].peso
  for (let i = 0; i < l.length; i++) {
    const a = l[i]
    const b = l[i + 1]
    const trecho = b ? diasEntre(a.data, b.data) : 1
    for (let k = 0; k < trecho; k++) {
      const data = maisDias(a.data, k)
      const peso = k === 0 ? a.peso : a.peso + ((b!.peso - a.peso) * k) / trecho
      if (!(i === 0 && k === 0)) t = t + ALFA * (peso - t)
      saida.push({ data, tendencia: t, peso: k === 0 ? a.peso : undefined })
    }
    if (!b) break
  }
  return saida
}

export interface RitmoReal {
  /** kg por semana, com sinal: negativo = perdendo. */
  kgSemana: number
  /** Pesagens dentro da janela. */
  pesagens: number
  dias: number
}

/**
 * A inclinacao da tendencia nos ultimos 21 dias (regressao linear), em kg por semana.
 * null enquanto ha pouco pra dizer: menos de 4 pesagens ou menos de 10 dias de serie.
 */
export function ritmoReal(serie: PontoTendencia[], janela = JANELA_RITMO): RitmoReal | null {
  if (serie.length < 2) return null
  const fim = serie[serie.length - 1].data
  const pts = serie.filter(p => diasEntre(p.data, fim) < janela)
  const pesagens = pts.filter(p => p.peso !== undefined).length
  const dias = diasEntre(pts[0].data, fim) + 1
  if (pesagens < 4 || dias < 10) return null
  const xs = pts.map(p => diasEntre(pts[0].data, p.data))
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length
  const my = pts.reduce((a, p) => a + p.tendencia, 0) / pts.length
  let num = 0
  let den = 0
  pts.forEach((p, i) => { num += (xs[i] - mx) * (p.tendencia - my); den += (xs[i] - mx) ** 2 })
  return { kgSemana: (num / den) * 7, pesagens, dias }
}

export interface DiaKcal {
  data: string
  kcal: number
  /** Fechado, ou ja passou com o registro todo: entra na conta do gasto. */
  confiavel: boolean
}

export type GastoMedido =
  | {
    status: 'juntando'
    confiaveis: number
    pesagens: number
    /** Quantos dias confiaveis ainda faltam (0 se so faltam pesagens). */
    faltamDias: number
    faltamPesagens: number
  }
  | {
    status: 'ok'
    /** O gasto que o peso e o diario mostram. */
    kcal: number
    /** 0 a 1: dias confiaveis / 28. */
    confianca: number
    /** Media de kcal dos dias confiaveis. */
    kcalMedia: number
    /** Quanto a tendencia andou na janela (kg, com sinal) e em quantos dias. */
    deltaKg: number
    dias: number
    confiaveis: number
    pesagens: number
    /** A mistura com a formula, pelo peso da confianca. So quando a formula e informada. */
    mistura?: number
  }

/**
 * O gasto diario que o corpo mostrou nos ultimos 28 dias:
 *   gasto = media de kcal dos dias confiaveis - (variacao da tendencia em kg x 7.700 / dias)
 * Comeu 2.300 e perdeu meio quilo na semana: o corpo gastou 2.300 + 550 = 2.850.
 * Pede 14 dias confiaveis e 6 pesagens; antes disso devolve "juntando", com o que falta.
 * `mistura` pesa o medido pela confianca (dias / 28) contra a formula, pra um mes de dados
 * ruins nao derrubar a conta de uma vez.
 */
export function gastoMedido(e: { serie: PontoTendencia[]; dias: DiaKcal[]; formula?: number }): GastoMedido {
  const { serie } = e
  const fim = serie.length ? serie[serie.length - 1].data : null
  const naJanela = (d: string) => fim !== null && diasEntre(d, fim) >= 0 && diasEntre(d, fim) < JANELA_GASTO
  const confiaveis = e.dias.filter(d => d.confiavel && naJanela(d.data) && Number.isFinite(d.kcal) && d.kcal > 0)
  const pts = serie.filter(p => naJanela(p.data))
  const pesagens = pts.filter(p => p.peso !== undefined).length
  const juntando: GastoMedido = {
    status: 'juntando', confiaveis: confiaveis.length, pesagens,
    faltamDias: Math.max(0, MIN_DIAS_CONFIAVEIS - confiaveis.length),
    faltamPesagens: Math.max(0, MIN_PESAGENS - pesagens),
  }
  if (fim === null || confiaveis.length < MIN_DIAS_CONFIAVEIS || pesagens < MIN_PESAGENS) return juntando
  const dias = diasEntre(pts[0].data, fim)
  // pesagens todas coladas num canto da janela: a variacao nao diz nada
  if (dias < 14) return { ...juntando, faltamPesagens: Math.max(1, juntando.faltamPesagens) }
  const deltaKg = pts[pts.length - 1].tendencia - pts[0].tendencia
  const kcalMedia = confiaveis.reduce((a, d) => a + d.kcal, 0) / confiaveis.length
  const kcal = kcalMedia - (deltaKg * KCAL_POR_KG) / dias
  // fora do que um corpo gasta: o diario ou a balanca estao errados, nao o metabolismo
  if (!(kcal >= 1000 && kcal <= 6000)) return juntando
  const confianca = Math.min(1, confiaveis.length / JANELA_GASTO)
  const saida: Extract<GastoMedido, { status: 'ok' }> = {
    status: 'ok', kcal: Math.round(kcal), confianca, kcalMedia: Math.round(kcalMedia),
    deltaKg, dias, confiaveis: confiaveis.length, pesagens,
  }
  if (e.formula) saida.mistura = Math.round(e.formula * (1 - confianca) + kcal * confianca)
  return saida
}

/* ------------------------------------------------------------------ */
/* Check-in semanal                                                    */
/* ------------------------------------------------------------------ */

export interface Sugestao {
  tipo: 'manter' | 'ajustar' | 'juntando'
  /** A meta nova, so quando for 'ajustar'. */
  novaMeta?: number
  /** novaMeta - meta de hoje (kcal por dia). */
  mudanca?: number
  motivo: string
}

export interface Checkin {
  /** Media das pesagens dos ultimos 7 dias. */
  pesoMedio: number
  /** Media dos 7 dias antes desses; null se nao pesou. */
  anterior: number | null
  delta: number | null
  /** kg por semana, com sinal; null sem dados. */
  ritmoReal: number | null
  /** O ritmo pedido no objetivo, com sinal (perder = negativo); 0 pra manter. */
  ritmoAlvo: number
  diasRegistrados: number
  sugestao: Sugestao
}

const media = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const r10 = (v: number) => Math.round(v / 10) * 10
const fmt = (v: number) => v.toLocaleString('pt-BR')

/**
 * O check-in da semana: peso medio contra o da semana anterior, ritmo real contra o
 * pedido, aderencia e uma sugestao. A sugestao so aparece quando a conta se sustenta:
 *  - menos de 4 dos 7 dias registrados: nao ha o que ajustar, falta anotar;
 *  - gasto ainda "juntando": mantem a meta e diz quanto falta de dados;
 *  - com o gasto (medido, misturado com a formula), a meta que entrega o ritmo pedido e
 *    comparada com a de hoje; diferenca menor que 100 kcal = manter, senao ajusta, no
 *    maximo 150 kcal por vez.
 * Nunca ajusta sozinho: devolve a proposta.
 * null quando nao houve nenhuma pesagem nos ultimos 7 dias (nada pra comparar).
 */
export function checkinSemanal(e: {
  hoje: string
  pesagens: Pesagem[]
  serie: PontoTendencia[]
  objetivo: Objetivo
  /** kg por semana pedidos no objetivo, sempre positivo. */
  ritmoKgSemana: number
  metaKcal: number
  gasto: GastoMedido
  /** Dias com registro nos ultimos 7. */
  diasRegistrados: number
  sexo: 'M' | 'F'
  pesoKg: number
  tmb: number
  /** O gasto da formula, a base quando ainda ha pouca medida. */
  gastoFormula: number
}): Checkin | null {
  const l = pesagensLimpas(e.pesagens)
  const dessa = l.filter(p => diasEntre(p.data, e.hoje) >= 0 && diasEntre(p.data, e.hoje) < 7).map(p => p.peso)
  const dantes = l.filter(p => diasEntre(p.data, e.hoje) >= 7 && diasEntre(p.data, e.hoje) < 14).map(p => p.peso)
  const pesoMedio = media(dessa)
  if (pesoMedio === null) return null
  const anterior = media(dantes)
  const real = ritmoReal(e.serie)
  const ritmoAlvo = e.objetivo === 'cutting' ? -e.ritmoKgSemana : e.objetivo === 'bulking' ? e.ritmoKgSemana : 0

  let sugestao: Sugestao
  if (e.diasRegistrados < 4) {
    sugestao = {
      tipo: 'manter',
      motivo: `Só ${e.diasRegistrados} de 7 dias registrados: com o diário em branco não dá pra ajustar a meta com segurança.`,
    }
  } else if (e.gasto.status === 'juntando') {
    const falta = e.gasto.faltamDias > 0
      ? `faltam ${e.gasto.faltamDias} ${e.gasto.faltamDias === 1 ? 'dia' : 'dias'} fechados`
      : `faltam ${e.gasto.faltamPesagens} ${e.gasto.faltamPesagens === 1 ? 'pesagem' : 'pesagens'}`
    sugestao = {
      tipo: 'juntando',
      motivo: `Juntando dados pra medir o seu gasto (${e.gasto.confiaveis} de ${MIN_DIAS_CONFIAVEIS} dias, ${falta}). Até lá, mantenha a meta.`,
    }
  } else {
    const gastoRef = e.gasto.mistura ?? e.gastoFormula
    const ideal = metaPorRitmo({
      gasto: gastoRef, tmb: e.tmb, sexo: e.sexo, pesoKg: e.pesoKg, objetivo: e.objetivo, ritmoKgSemana: e.ritmoKgSemana,
    }).kcal
    const dif = ideal - e.metaKcal
    if (Math.abs(dif) < 100) {
      sugestao = { tipo: 'manter', motivo: 'Tá no caminho: a meta de hoje entrega o ritmo que você pediu. Manter.' }
    } else {
      const passo = Math.max(-MAX_MUDANCA_CHECKIN, Math.min(MAX_MUDANCA_CHECKIN, dif))
      const novaMeta = r10(e.metaKcal + passo)
      const mudanca = novaMeta - e.metaKcal
      sugestao = {
        tipo: 'ajustar', novaMeta, mudanca,
        motivo: `Seu gasto parece ser ${fmt(r10(gastoRef))} kcal, não ${fmt(r10(e.gastoFormula))}. Ajustar a meta pra ${fmt(novaMeta)} (${mudanca > 0 ? '+' : '−'}${Math.abs(mudanca)}).`,
      }
    }
  }
  return {
    pesoMedio, anterior, delta: anterior === null ? null : pesoMedio - anterior,
    ritmoReal: real ? real.kgSemana : null, ritmoAlvo, diasRegistrados: e.diasRegistrados, sugestao,
  }
}

/* ------------------------------------------------------------------ */
/* Proximo passo                                                       */
/* ------------------------------------------------------------------ */

export interface PendenteDica {
  nome: string
  kcal: number
  /** O alimento de proteina do plano nessa refeicao, pra dizer quantos gramas fecham a conta. */
  proteina?: { alimento: string; protPor100g: number }
  /** A opcao mais leve guardada pra essa refeicao, quando ha. */
  maisLeve?: { opcao: string; economiaKcal: number }
}

export interface Dica {
  id: 'leve' | 'proteina' | 'reforco' | 'agua'
  texto: string
  /** O botao da dica: abrir as opcoes da refeicao, ou lancar um copo d'agua. */
  acao?: { tipo: 'trocar'; refeicao: string; rotulo: string } | { tipo: 'agua'; ml: number; rotulo: string }
}

/**
 * Uma dica por vez, por regras simples: a primeira que vale. Some sozinha quando resolvida,
 * porque e recalculada a cada mudanca do dia. So pra hoje.
 */
export function proximoPasso(e: {
  /** Hora de agora, 0 a 23,99. */
  hora: number
  objetivo: Objetivo
  kcal: number
  prot: number
  metaKcal: number
  metaProt: number
  aguaMl: number
  metaAguaMl: number
  pendentes: PendenteDica[]
}): Dica | null {
  const [primeira] = e.pendentes

  // 1) ja passou da meta e ainda tem refeicao: a mais leve
  if (e.kcal > e.metaKcal && e.objetivo !== 'bulking') {
    const leve = e.pendentes.filter(p => p.maisLeve && p.maisLeve.economiaKcal >= 50)
      .sort((a, b) => b.maisLeve!.economiaKcal - a.maisLeve!.economiaKcal)[0]
    if (leve) {
      return {
        id: 'leve',
        texto: `Você já passou da meta. A opção mais leve do ${leve.nome} é ${leve.maisLeve!.opcao} (−${fmt(Math.round(leve.maisLeve!.economiaKcal))} kcal).`,
        acao: { tipo: 'trocar', refeicao: leve.nome, rotulo: 'Trocar' },
      }
    }
  }

  // 2) proteina abaixo de 60% depois das 16h
  if (e.hora >= 16 && e.metaProt > 0 && e.prot < e.metaProt * 0.6 && primeira) {
    const falta = Math.round(e.metaProt - e.prot)
    const p = e.pendentes.find(x => x.proteina && x.proteina.protPor100g > 0)
    if (p) {
      const g = Math.max(5, Math.round(((falta / p.proteina!.protPor100g) * 100) / 5) * 5)
      return { id: 'proteina', texto: `Faltam ${falta} g de proteína. No ${p.nome}, uns ${g} g de ${p.proteina!.alimento.toLowerCase()} fecham a conta.` }
    }
    return { id: 'proteina', texto: `Faltam ${falta} g de proteína. Capriche nela no ${primeira.nome}.` }
  }

  // 3) ganhando massa e falta muita caloria a noite
  if (e.objetivo === 'bulking' && e.hora >= 18 && e.metaKcal - e.kcal >= 400) {
    return { id: 'reforco', texto: `Faltam ${fmt(Math.round(e.metaKcal - e.kcal))} kcal pra meta. Um lanche reforçado, com carboidrato e proteína, fecha o dia.` }
  }

  // 4) agua abaixo de 50% depois das 15h
  if (e.hora >= 15 && e.metaAguaMl > 0 && e.aguaMl < e.metaAguaMl * 0.5) {
    const falta = Math.round(e.metaAguaMl - e.aguaMl)
    return {
      id: 'agua', texto: `Faltam ${fmt(falta)} ml de água pra meta de hoje.`,
      acao: { tipo: 'agua', ml: 250, rotulo: '+250 ml' },
    }
  }
  return null
}
