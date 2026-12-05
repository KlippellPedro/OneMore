import { liveQuery } from 'dexie'
import { db } from '../db'
import type {
  Alimento, DietaSalva, Exercicio, Perfil, PlanoRefeicao, Rotina, SemanaSalva, Sessao,
} from '../db/types'

/**
 * Os dados que quase toda tela usa, mantidos em memoria durante a vida do app.
 *
 * Cada `useLiveQuery` do hooks.ts era uma consulta propria ao IndexedDB feita
 * NA HORA em que a tela abria: trocar de aba era reler o catalogo inteiro de
 * exercicios e de alimentos, refazer os mapas e redesenhar a tela uma vez por
 * resposta que chegava. `useSessaoAtiva` sozinho rodava em cinco lugares ao
 * mesmo tempo (Miolo, mini-player, barra lateral, Treinos, Inicio), e cada
 * serie marcada no treino disparava as cinco leituras.
 *
 * Aqui cada consulta existe UMA vez, assina o Dexie (`liveQuery`) e se mantem
 * sozinha em dia - o mesmo mecanismo do useLiveQuery, so que sem morrer quando
 * a tela fecha. A tela que abre le o valor que ja esta na memoria, na hora, sem
 * piscar vazio e sem tocar no banco.
 *
 * So entra o que e global e barato de manter (catalogos, plano, rotinas,
 * perfil). O que depende de data ou de filtro de tela continua consulta propria.
 */

interface Estado<T> { valor: T; carregado: boolean }

function criarFatia<T>(consulta: () => Promise<T>, inicial: T) {
  let atual: Estado<T> = { valor: inicial, carregado: false }
  const ouvintes = new Set<() => void>()
  let inscricao: { unsubscribe(): void } | null = null

  function iniciar() {
    if (inscricao) return
    inscricao = liveQuery(consulta).subscribe({
      next: valor => {
        atual = { valor, carregado: true }
        for (const avisar of ouvintes) avisar()
      },
      // erro solta a assinatura: o proximo uso tenta de novo em vez de ficar mudo pra sempre
      error: e => { console.error('[dados] consulta falhou', e); inscricao = null },
    })
  }

  return {
    iniciar,
    ler: () => atual,
    assinar: (avisar: () => void) => {
      iniciar()
      ouvintes.add(avisar)
      return () => { ouvintes.delete(avisar) }
    },
  }
}

export const fatiaPerfil = criarFatia<Perfil | undefined>(() => db.perfil.get('me'), undefined)
export const fatiaExercicios = criarFatia<Exercicio[]>(() => db.exercicios.toArray(), [])
export const fatiaAlimentos = criarFatia<Alimento[]>(() => db.alimentos.toArray(), [])
export const fatiaRotinas = criarFatia<Rotina[]>(
  () => db.rotinas.where('arquivada').equals(0).sortBy('ordem'), [],
)
export const fatiaRotinasArquivadas = criarFatia<Rotina[]>(
  () => db.rotinas.where('arquivada').equals(1).sortBy('ordem'), [],
)
export const fatiaSemanas = criarFatia<SemanaSalva[]>(
  () => db.semanas.orderBy('atualizadoEm').reverse().toArray(), [],
)
export const fatiaSessaoAtiva = criarFatia<Sessao | null>(
  async () => (await db.sessoes.where('concluida').equals(0).toArray())
    .sort((a, b) => b.inicio - a.inicio)[0] ?? null,
  null,
)
export const fatiaPlanos = criarFatia<PlanoRefeicao[]>(
  async () => (await db.planos.toArray())
    .sort((a, b) => a.horario.localeCompare(b.horario) || a.ordem - b.ordem),
  [],
)
export const fatiaDietasSalvas = criarFatia<DietaSalva[]>(
  async () => (await db.dietas.toArray()).sort((a, b) => b.atualizadoEm - a.atualizadoEm),
  [],
)

const TODAS = [
  fatiaPerfil, fatiaExercicios, fatiaAlimentos, fatiaRotinas, fatiaRotinasArquivadas,
  fatiaSemanas, fatiaSessaoAtiva, fatiaPlanos, fatiaDietasSalvas,
]

/**
 * Liga todas as assinaturas. O App chama assim que o banco abre: quando a
 * pessoa tocar na primeira aba, os dados ja estao na memoria.
 */
export function iniciarDados() {
  for (const f of TODAS) f.iniciar()
}

/**
 * Mapa id -> item de um catalogo, refeito so quando o catalogo muda. Antes cada
 * render de cada tela montava um Map novo (e quebrava todo useMemo que dependia dele).
 */
export function criarMapaEstavel<T extends { id: string }>(lista: () => T[]) {
  let ultimaLista: T[] | null = null
  let mapa = new Map<string, T>()
  return () => {
    const l = lista()
    if (l !== ultimaLista) { ultimaLista = l; mapa = new Map(l.map(x => [x.id, x])) }
    return mapa
  }
}
