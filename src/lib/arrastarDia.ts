/**
 * Arrastar um treino pra um dia da semana (Treinos, no PC).
 *
 * So a regra, sem banco e sem tela - pra testar sem navegador. Cada dia tem no
 * maximo uma rotina (mesma regra do atribuirDia), entao soltar num dia ocupado
 * ou tira o outro treino de la ou troca os dois de lugar.
 *
 *   da lista pro dia   a rotina ganha o dia; quem estava nele perde esse dia
 *   de um dia pra outro  a rotina SAI do dia de origem e vai pro de destino; quem
 *                      estava no destino vai pro dia de origem (os dois trocam)
 */

/** O que a regra precisa saber de uma rotina. */
export interface RotinaDoDia {
  id: string
  nome: string
  dias?: number[]
}

/** Uma rotina que mudou de dias: o que tinha e o que passa a ter. */
export interface MudancaDeDias {
  id: string
  nome: string
  antes: number[]
  depois: number[]
}

export interface ResultadoDoArrasto {
  /** So as rotinas que mudaram. Vazio = soltou onde ja estava, nada a gravar. */
  mudancas: MudancaDeDias[]
  /** A rotina que perdeu o dia sem ganhar outro no lugar (so no arrasto da lista). */
  desalojada?: { nome: string; dia: number }
  /** Os dois treinos trocaram de dia (arrasto de um dia pra outro, com o destino ocupado). */
  troca?: { com: string }
}

const ordenados = (dias: number[]) => [...new Set(dias)].sort((a, b) => a - b)
const mesmos = (a: number[], b: number[]) => a.length === b.length && a.every((d, i) => d === b[i])

/**
 * @param rotinas as rotinas ativas (as arquivadas nao tem dia)
 * @param arrasto `deDia` null = veio da lista de rotinas; um numero = veio desse dia da Semana
 */
export function aplicarArrasto(
  rotinas: RotinaDoDia[],
  arrasto: { rotinaId: string; deDia: number | null; paraDia: number },
): ResultadoDoArrasto {
  const { rotinaId, deDia, paraDia } = arrasto
  const rotina = rotinas.find(r => r.id === rotinaId)
  if (!rotina) return { mudancas: [] }

  const novos = new Map<string, number[]>(rotinas.map(r => [r.id, ordenados(r.dias ?? [])]))
  const dono = rotinas.find(r => r.id !== rotinaId && r.dias?.includes(paraDia))
  const dela = novos.get(rotinaId)!

  // soltou no dia que ja e dele (ou no mesmo dia de onde saiu): nada muda
  if (dela.includes(paraDia) || deDia === paraDia) return { mudancas: [] }

  let desalojada: ResultadoDoArrasto['desalojada']
  let troca: ResultadoDoArrasto['troca']

  if (deDia != null && dela.includes(deDia)) {
    // mudou de dia: sai do de origem, entra no de destino
    novos.set(rotinaId, ordenados([...dela.filter(d => d !== deDia), paraDia]))
    if (dono) {
      // o dono do destino vai pro dia que ficou livre: os dois trocam
      novos.set(dono.id, ordenados([...novos.get(dono.id)!.filter(d => d !== paraDia), deDia]))
      troca = { com: dono.nome }
    }
  } else {
    // veio da lista: a rotina so ganha o dia, e quem estava nele perde
    novos.set(rotinaId, ordenados([...dela, paraDia]))
    if (dono) {
      novos.set(dono.id, novos.get(dono.id)!.filter(d => d !== paraDia))
      desalojada = { nome: dono.nome, dia: paraDia }
    }
  }

  const mudancas: MudancaDeDias[] = []
  for (const r of rotinas) {
    const antes = ordenados(r.dias ?? [])
    const depois = novos.get(r.id)!
    if (!mesmos(antes, depois)) mudancas.push({ id: r.id, nome: r.nome, antes, depois })
  }
  return { mudancas, desalojada, troca }
}
