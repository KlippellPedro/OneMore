import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje } from '../db'
import type { MarcaDieta, RegistroCorpo, RegistroDieta } from '../db/types'
import { macrosDoRegistro, tmb } from '../lib/dieta/nutricao'
import { gastoEstimado } from '../lib/dieta/objetivo'
import { maisDias } from '../lib/social/cartao'
import { MINIMO_DO_DIA, marcaDoDia } from '../lib/dieta/semanaDieta'
import {
  tendenciaDoPeso, ritmoReal, gastoMedido, checkinSemanal, JANELA_GASTO,
  type Checkin, type DiaKcal, type GastoMedido, type Pesagem, type PontoTendencia, type RitmoReal,
} from '../lib/dieta/tendencia'
import { usePerfil, useMapaAlimentos } from './hooks'

/**
 * O acompanhamento do corpo pra telas: junta o peso (tabela corpo) e o diario das ultimas
 * semanas e entrega a tendencia, o ritmo real, o gasto medido e o check-in. As contas
 * ficam em lib/dieta/tendencia.ts; aqui so se le do banco e se monta a entrada.
 */

export interface Acompanhamento {
  pesagens: Pesagem[]
  serie: PontoTendencia[]
  ritmo: RitmoReal | null
  gasto: GastoMedido
  /** O gasto que o app usa hoje (formula, ou o medido que a pessoa aceitou). */
  gastoAtual: number
  checkin: Checkin | null
  /** Dias com registro nos ultimos 7. */
  diasRegistrados: number
}

const SEM_CORPO: RegistroCorpo[] = []
const SEM_DIETA: RegistroDieta[] = []
const SEM_MARCAS: MarcaDieta[] = []

export function useAcompanhamento(): Acompanhamento {
  const perfil = usePerfil()
  const mapa = useMapaAlimentos()
  const agora = hoje()
  const desde = maisDias(agora, -(JANELA_GASTO + 6))

  const corpo = useLiveQuery(() => db.corpo.orderBy('data').toArray(), [], SEM_CORPO) ?? SEM_CORPO
  const registros = useLiveQuery(
    () => db.dieta.where('data').aboveOrEqual(desde).toArray(), [desde], SEM_DIETA,
  ) ?? SEM_DIETA
  const marcas = useLiveQuery(
    () => db.marcasDieta.where('data').aboveOrEqual(desde).toArray(), [desde], SEM_MARCAS,
  ) ?? SEM_MARCAS

  const pesagens: Pesagem[] = corpo.filter(c => c.peso).map(c => ({ data: c.data, peso: c.peso! }))
  const serie = tendenciaDoPeso(pesagens)
  const ritmo = ritmoReal(serie)

  const kcalPorDia = new Map<string, number>()
  for (const r of registros) kcalPorDia.set(r.data, (kcalPorDia.get(r.data) ?? 0) + macrosDoRegistro(r, mapa.get(r.alimentoId)).kcal)

  // dia confiavel: fechado, ou que ja passou com o registro todo (nao o parcial de quem anotou so o almoco)
  const dias: DiaKcal[] = [...kcalPorDia.entries()].map(([data, kcal]) => ({
    data, kcal,
    confiavel: !!marcaDoDia(marcas, data) || (data < agora && kcal >= perfil.metaKcal * MINIMO_DO_DIA),
  }))

  const atual = gastoEstimado(perfil)
  const gasto = gastoMedido({ serie, dias, formula: atual.kcal })
  const diasRegistrados = [...kcalPorDia.keys()].filter(d => d > maisDias(agora, -7) && d <= agora).length

  // sem ritmo escolhido, o alvo e o que a meta de hoje ja entrega sobre o gasto atual
  const implicito = perfil.objetivo === 'cutting' ? atual.kcal - perfil.metaKcal
    : perfil.objetivo === 'bulking' ? perfil.metaKcal - atual.kcal : 0
  const ritmoKgSemana = perfil.ritmoKgSemana ?? Math.max(0, (implicito * 7) / 7700)

  // quem conta carbo (tipo 1) mexe na meta com a equipe, nao por sugestao do app
  const checkin = perfil.diabetesTipo1 ? null : checkinSemanal({
    hoje: agora, pesagens, serie, objetivo: perfil.objetivo, ritmoKgSemana, metaKcal: perfil.metaKcal,
    gasto, diasRegistrados, sexo: perfil.sexo, pesoKg: perfil.pesoKg, tmb: tmb(perfil), gastoFormula: atual.kcal,
  })

  return { pesagens, serie, ritmo, gasto, gastoAtual: atual.kcal, checkin, diasRegistrados }
}
