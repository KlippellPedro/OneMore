import type { MomentoGlicemia } from '../../db/types'

/**
 * Faixas plausiveis do registro de glicemia. Nao e julgamento clinico - o app
 * nao diz se um valor e bom ou ruim. E so barrar o que nenhum aparelho mede:
 * um zero a mais digitado no celular entrava no historico e alterava as
 * estatisticas e o grafico do diario.
 */

/** Glicosimetros medem de ~20 a ~600 mg/dL; fora disso mostram LO/HI. */
export const GLICEMIA_MIN = 20
export const GLICEMIA_MAX = 600
/** Uma aplicacao de insulina acima disso e quase certamente erro de digitacao. */
export const INSULINA_MAX = 150
export const CARBO_MAX = 1000

export interface ProblemaGlicemia { titulo: string; texto: string }

/** Devolve o problema, ou null se da pra salvar. Insulina e carbo vazios = nao informados. */
export function problemaNaGlicemia(valor: number, insulina = '', carbo = ''): ProblemaGlicemia | null {
  if (!Number.isFinite(valor) || valor < GLICEMIA_MIN || valor > GLICEMIA_MAX) {
    return {
      titulo: 'Confira o valor da glicemia',
      texto: `Glicosímetros medem de ${GLICEMIA_MIN} a ${GLICEMIA_MAX} mg/dL. Se o aparelho mostrou LO ou HI, anote ${GLICEMIA_MIN} ou ${GLICEMIA_MAX} e escreva na observação.`,
    }
  }
  if (insulina.trim()) {
    const u = Number(insulina.replace(',', '.'))
    if (!Number.isFinite(u) || u <= 0 || u > INSULINA_MAX) {
      return { titulo: 'Confira a insulina', texto: `Use um número entre 0,5 e ${INSULINA_MAX} unidades, ou deixe em branco.` }
    }
  }
  if (carbo.trim()) {
    const c = Number(carbo.replace(',', '.'))
    if (!Number.isFinite(c) || c < 0 || c > CARBO_MAX) {
      return { titulo: 'Confira o carboidrato', texto: `Use um número entre 0 e ${CARBO_MAX} g, ou deixe em branco.` }
    }
  }
  return null
}

/** Os momentos do dia em que dá pra anotar uma glicemia, na ordem em que aparecem no formulário. */
export const MOMENTOS: { id: MomentoGlicemia; nome: string }[] = [
  { id: 'jejum', nome: 'Jejum' },
  { id: 'antes-refeicao', nome: 'Antes de comer' },
  { id: 'depois-refeicao', nome: 'Depois de comer' },
  { id: 'pre-treino', nome: 'Pré-treino' },
  { id: 'durante-treino', nome: 'Durante o treino' },
  { id: 'pos-treino', nome: 'Pós-treino' },
  { id: 'antes-dormir', nome: 'Antes de dormir' },
  { id: 'madrugada', nome: 'Madrugada' },
  { id: 'hipo', nome: 'Hipo' },
  { id: 'outro', nome: 'Outro' },
]

export const nomeMomento = (m: MomentoGlicemia) =>
  MOMENTOS.find(x => x.id === m)?.nome ?? m
