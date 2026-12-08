/** Glicemia: registro, faixa alvo e estatisticas. Reexportado por ./acoes (o resto do app importa de la). */
import { db, uid, hoje, apagarLinha } from '../../db'
import type { MomentoGlicemia, RegistroGlicemia } from '../../db/types'
import { problemaNaGlicemia } from '../saude/glicemia'

/* ------------------------------------------------------------------ */
/* GLICEMIA                                                            */
/* ------------------------------------------------------------------ */

/**
 * Anota uma medicao de glicemia (e, se houver, a insulina aplicada).
 * O app registra e mostra - nao calcula dose, razao nem correcao.
 */
export async function registrarGlicemia(dados: {
  valor: number
  momento: MomentoGlicemia
  insulinaUnidades?: number
  insulinaTipo?: 'rapida' | 'basal'
  carboG?: number
  obs?: string
}): Promise<void> {
  // a tela ja confere; isto e a ultima barreira pra nenhum caminho gravar lixo no historico
  const problema = problemaNaGlicemia(dados.valor,
    dados.insulinaUnidades != null ? String(dados.insulinaUnidades) : '',
    dados.carboG != null ? String(dados.carboG) : '')
  if (problema) throw new Error(`${problema.titulo}. ${problema.texto}`)
  const agora = Date.now()
  const data = hoje()
  await db.glicemia.put({
    id: uid(), data, ts: agora, atualizadoEm: agora, ...dados,
  })
}

export async function removerGlicemia(id: string): Promise<RegistroGlicemia | undefined> {
  const antes = await db.glicemia.get(id)
  await apagarLinha('glicemia', id)
  return antes
}

/** Referência geral exibida no app; não representa a meta individual. */
export const FAIXA_ALVO = { min: 70, max: 180 }

export function classificarGlicemia(v: number) {
  if (v < 54) return { rotulo: 'Muito baixa', cor: 'var(--color-bad)' }
  if (v < FAIXA_ALVO.min) return { rotulo: 'Baixa', cor: 'var(--color-bad)' }
  if (v <= FAIXA_ALVO.max) return { rotulo: 'Na faixa', cor: 'var(--color-good)' }
  if (v <= 250) return { rotulo: 'Alta', cor: 'var(--color-warn)' }
  return { rotulo: 'Muito alta', cor: 'var(--color-bad)' }
}

/** Faixas usadas apenas para classificar as leituras avulsas registradas. */
export const BANDAS_GLICEMIA = [
  { id: 'muito-baixa', teste: (v: number) => v < 54, rotulo: 'Muito baixa', legenda: '<54', cor: '#7f1d1d' },
  { id: 'baixa', teste: (v: number) => v >= 54 && v < FAIXA_ALVO.min, rotulo: 'Baixa', legenda: '54-69', cor: 'var(--color-bad)' },
  { id: 'alvo', teste: (v: number) => v >= FAIXA_ALVO.min && v <= FAIXA_ALVO.max, rotulo: 'Na faixa', legenda: `${FAIXA_ALVO.min}-${FAIXA_ALVO.max}`, cor: 'var(--color-good)' },
  { id: 'alta', teste: (v: number) => v > FAIXA_ALVO.max && v <= 250, rotulo: 'Alta', legenda: '181-250', cor: 'var(--color-warn)' },
  { id: 'muito-alta', teste: (v: number) => v > 250, rotulo: 'Muito alta', legenda: '>250', cor: '#f97316' },
] as const

export interface EstatisticaGlicemia {
  total: number
  media: number
  desvio: number
  /** Coeficiente de variação calculado sobre as leituras avulsas. */
  cv: number
  minimo: number
  maximo: number
  bandas: { id: string; rotulo: string; legenda: string; cor: string; count: number; pct: number }[]
  pctAlvo: number
  porMomento: { momento: MomentoGlicemia; media: number; count: number }[]
}

/** Estatísticas descritivas do período selecionado. */
export function estatisticasGlicemia(registros: { valor: number; momento: MomentoGlicemia }[]): EstatisticaGlicemia {
  const total = registros.length
  if (!total) {
    return {
      total: 0, media: 0, desvio: 0, cv: 0, minimo: 0, maximo: 0, pctAlvo: 0,
      bandas: BANDAS_GLICEMIA.map(b => ({ id: b.id, rotulo: b.rotulo, legenda: b.legenda, cor: b.cor, count: 0, pct: 0 })),
      porMomento: [],
    }
  }

  const valores = registros.map(r => r.valor)
  const media = valores.reduce((t, v) => t + v, 0) / total
  const variancia = valores.reduce((t, v) => t + (v - media) ** 2, 0) / total
  const desvio = Math.sqrt(variancia)

  const bandas = BANDAS_GLICEMIA.map(b => {
    const count = valores.filter(b.teste).length
    return { id: b.id, rotulo: b.rotulo, legenda: b.legenda, cor: b.cor, count, pct: count / total }
  })

  const porMomentoMapa = new Map<MomentoGlicemia, number[]>()
  for (const r of registros) {
    if (!porMomentoMapa.has(r.momento)) porMomentoMapa.set(r.momento, [])
    porMomentoMapa.get(r.momento)!.push(r.valor)
  }
  const porMomento = [...porMomentoMapa.entries()]
    .map(([momento, vs]) => ({ momento, media: vs.reduce((t, v) => t + v, 0) / vs.length, count: vs.length }))
    .sort((a, b) => b.count - a.count)

  return {
    total, media, desvio, cv: media ? (desvio / media) * 100 : 0,
    minimo: Math.min(...valores), maximo: Math.max(...valores),
    pctAlvo: bandas.find(b => b.id === 'alvo')!.pct,
    bandas, porMomento,
  }
}
