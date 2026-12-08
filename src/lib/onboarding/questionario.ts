import type { Perfil } from '../../db/types'
// com .ts pra os testes (node) importarem este arquivo direto, sem passar pelo vite
import { sugerirMetas, type SugestaoMetas } from '../dieta/nutricao.ts'
import { PROGRAMAS, type Programa } from '../../db/programas.ts'
import { PRESETS, type Marcador } from '../../db/marcadores.ts'

/**
 * O questionario da primeira abertura: poucas perguntas que montam perfil,
 * metas, treino da semana e cardapio, no lugar de um padrao igual pra todo mundo.
 *
 * Aqui mora so a conta (sem banco, sem tela): o que vira meta, qual programa
 * serve e quando o questionario aparece. Gravar no banco e com
 * lib/onboarding/aplicarQuestionario.ts; a tela e pages/Questionario.tsx.
 */

/**
 * Marca do que aconteceu com o questionario NESTE aparelho (localStorage):
 *  - feito: a pessoa respondeu e o setup foi montado;
 *  - pulado: escolheu "Pular"; o app fica em branco ate ela montar o que quiser;
 *  - existente: ja tinha dados quando esta versao chegou (ou a conta trouxe
 *    treino e dieta de outro aparelho): nunca pergunta;
 *  - refazer: pediu pra montar de novo (apagou tudo, ou saiu do "Pular").
 */
export const CHAVE_QUESTIONARIO = 'onemore:questionario'
export type MarcaQuestionario = 'feito' | 'pulado' | 'existente' | 'refazer'

export interface EstadoDoAparelho {
  marca: string | null
  rotinas: number
  planos: number
  sessoes: number
  /** O perfil ja foi editado (tem carimbo por campo) - veio da conta ou de uma edicao. */
  perfilMexido: boolean
}

/**
 * O questionario so aparece pra quem esta de fato comecando. O erro que custa
 * caro aqui e perguntar pra quem ja tem treino e dieta: por isso, qualquer
 * sinal de uso (treino, plano, sessao, perfil editado) cala a pergunta.
 */
export function deveMostrarQuestionario(e: EstadoDoAparelho): boolean {
  if (e.marca === 'feito' || e.marca === 'pulado' || e.marca === 'existente') return false
  const semTreinoNemDieta = e.rotinas === 0 && e.planos === 0
  // "refazer" e pedido da pessoa (apagou tudo): o perfil zerado conta como vazio
  if (e.marca === 'refazer') return semTreinoNemDieta
  return semTreinoNemDieta && e.sessoes === 0 && !e.perfilMexido
}

/* ------------------------------------------------------------------ */
/* RESPOSTAS                                                           */
/* ------------------------------------------------------------------ */

export type Objetivo = Perfil['objetivo']
export type Nivel = Programa['nivel']
/** Como e o dia a dia FORA do treino. */
export type DiaADia = 'parado' | 'moderado' | 'ativo'
export type Local = 'academia' | 'casa'

export interface Respostas {
  nome: string
  sexo: Perfil['sexo']
  idade: number
  alturaCm: number
  pesoKg: number
  objetivo: Objetivo
  /** Quantos dias por semana quer treinar. */
  dias: number
  local: Local
  nivel: Nivel
  diaADia: DiaADia
  /** Presets de alimentacao marcados (ids de PRESETS em db/marcadores.ts). */
  restricoes: string[]
}

export const LIMITES = {
  idade: [14, 90],
  alturaCm: [120, 230],
  pesoKg: [30, 300],
} as const

export const DIAS_DE_TREINO = [3, 4, 5, 6] as const

/** Mensagem do primeiro numero fora da faixa, ou null se esta tudo certo. */
export function dadosInvalidos(d: Pick<Respostas, 'idade' | 'alturaCm' | 'pesoKg'>): string | null {
  const fora = (v: number, [min, max]: readonly [number, number]) => !Number.isFinite(v) || v < min || v > max
  if (fora(d.idade, LIMITES.idade)) return `A idade precisa estar entre ${LIMITES.idade[0]} e ${LIMITES.idade[1]} anos.`
  if (fora(d.alturaCm, LIMITES.alturaCm)) return `A altura precisa estar entre ${LIMITES.alturaCm[0]} e ${LIMITES.alturaCm[1]} cm.`
  if (fora(d.pesoKg, LIMITES.pesoKg)) return `O peso precisa estar entre ${LIMITES.pesoKg[0]} e ${LIMITES.pesoKg[1]} kg.`
  return null
}

/* ------------------------------------------------------------------ */
/* DA RESPOSTA PRO PLANO                                               */
/* ------------------------------------------------------------------ */

const FATORES: readonly Perfil['atividade'][] = [1.2, 1.375, 1.55, 1.725, 1.9]
const BASE_DO_DIA: Record<DiaADia, number> = { parado: 1.2, moderado: 1.3, ativo: 1.4 }

/**
 * Fator de atividade: o dia a dia fora do treino mais um pouco por dia de
 * treino na semana, encaixado no fator mais perto dos que o app usa. E um
 * ponto de partida - quem acompanha o peso ajusta depois (Configuracoes).
 */
export function atividadeDe(diaADia: DiaADia, dias: number): Perfil['atividade'] {
  const alvo = BASE_DO_DIA[diaADia] + 0.05 * dias
  return FATORES.reduce((melhor, f) => Math.abs(f - alvo) < Math.abs(melhor - alvo) ? f : melhor)
}

/** Meta de agua: 35 ml por kg, arredondada pra 250 ml, entre 1,5 e 5 L. */
export function aguaDe(pesoKg: number): number {
  const ml = Math.round((pesoKg * 35) / 250) * 250
  return Math.min(5000, Math.max(1500, ml))
}

/** O programa de treino que serve pra quem respondeu isto, e o aviso se a pessoa pediu mais do que rende. */
export function programaPara(e: Pick<Respostas, 'local' | 'nivel' | 'dias'>): { programa: Programa; aviso?: string } {
  const pegar = (id: string) => {
    const p = PROGRAMAS.find(x => x.id === id)
    if (!p) throw new Error(`programa ${id} nao existe`)
    return p
  }
  if (e.local === 'casa') {
    return {
      programa: pegar('casa-cardio-core'),
      aviso: 'Em casa, sem aparelhos, o OneMore monta cardio e core. Quando for treinar com carga, troque em Treino > Programas.',
    }
  }
  const { nivel, dias } = e
  if (dias <= 3) return { programa: pegar(nivel === 'iniciante' ? 'fullbody-3' : 'ppl-3') }
  if (dias === 4) return { programa: pegar(nivel === 'avancado' ? 'phul-4' : 'upper-lower-4') }
  if (dias === 5) {
    if (nivel === 'iniciante') {
      return {
        programa: pegar('upper-lower-4'),
        aviso: 'Pra quem está começando, 4 dias com descanso rendem mais que 5. Dá pra subir depois, em Treino > Programas.',
      }
    }
    return { programa: pegar(nivel === 'avancado' ? 'hibrido-5' : 'ppl-ul-5') }
  }
  if (nivel === 'iniciante') {
    return {
      programa: pegar('upper-lower-4'),
      aviso: 'Pra quem está começando, 6 dias seguidos pedem mais recuperação do que o corpo costuma dar. Comece com 4 e suba depois, em Treino > Programas.',
    }
  }
  return { programa: pegar('ppl-6') }
}

/** Os marcadores de comida que cada preset marcado manda evitar, sem repetir. */
export function marcadoresDosPresets(ids: readonly string[]): Marcador[] {
  const todos = ids.flatMap(id => PRESETS.find(p => p.id === id)?.marcadores ?? [])
  return [...new Set(todos)]
}

export interface Plano {
  /** O que vai pro perfil (metas incluidas). */
  perfil: Partial<Perfil>
  metas: SugestaoMetas
  programa: Programa
  aviso?: string
  restricoes: Marcador[]
}

/** Tudo o que as respostas viram. Sem gravar nada: a tela mostra isto no resumo antes de confirmar. */
export function planejar(r: Respostas, hoje: string): Plano {
  const atividade = atividadeDe(r.diaADia, r.dias)
  const metas = sugerirMetas({
    sexo: r.sexo, pesoKg: r.pesoKg, alturaCm: r.alturaCm, idade: r.idade, atividade, objetivo: r.objetivo,
  })
  const { programa, aviso } = programaPara(r)
  const restricoes = marcadoresDosPresets(r.restricoes)
  const perfil: Partial<Perfil> = {
    nome: r.nome.trim().slice(0, 40),
    sexo: r.sexo,
    idade: r.idade,
    alturaCm: r.alturaCm,
    pesoKg: r.pesoKg,
    atividade,
    objetivo: r.objetivo,
    metaKcal: metas.kcal,
    metaProt: metas.prot,
    metaCarb: metas.carb,
    metaGord: metas.gord,
    metaAgua: aguaDe(r.pesoKg),
    // a meta da semana e a do programa montado, nao o que a pessoa pediu: o
    // aviso acima explica a diferenca quando existe
    metaTreinosSemana: programa.dias,
    // de onde o objetivo comeca: base da previsao e do grafico em Progresso
    objetivoDesde: hoje,
    pesoInicial: r.pesoKg,
    ...(restricoes.length ? { restricoes } : {}),
  }
  return { perfil, metas, programa, aviso, restricoes }
}
