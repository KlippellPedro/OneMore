import type { PlanoRefeicao } from '../../db/types'
import { uid } from '../../db'
import type { PlanoGerado } from './escalar'

/**
 * O gerador em si mora em ./escalar (puro, sem banco, testavel). Aqui fica so
 * o que precisa de id novo, que vem do banco.
 */
export { gerarPlano, type PlanoGerado, type RefeicaoGerada } from './escalar'

/** Converte o plano gerado em registros prontos pro banco. */
export function paraPlanoRefeicao(p: PlanoGerado): PlanoRefeicao[] {
  return p.refeicoes.map((r, i) => ({
    id: uid(),
    nome: r.nome,
    horario: r.horario,
    itens: r.itens,
    ordem: i,
    atualizadoEm: Date.now(),
  }))
}
