import { useLiveQuery } from 'dexie-react-hooks'
import { useSyncExternalStore } from 'react'
import { db, PERFIL_PADRAO, hoje } from '../db'
import type { MarcaDieta, RegistroDieta, RegistroGlicemia } from '../db/types'
import { calcNivel, rankDoNivel } from '../lib/xp/xp'
import {
  criarMapaEstavel, fatiaAlimentos, fatiaDietasSalvas, fatiaExercicios, fatiaPerfil, fatiaPlanos,
  fatiaRotinas, fatiaRotinasArquivadas, fatiaSemanas, fatiaSessaoAtiva,
} from './dados'

/*
 * Os hooks abaixo leem de state/dados.ts: o valor ja esta na memoria quando a
 * tela abre, sem consulta nova ao banco. Veja la o porque.
 */
function useFatia<T>(f: { assinar: (avisar: () => void) => () => void; ler: () => { valor: T; carregado: boolean } }) {
  return useSyncExternalStore(f.assinar, f.ler)
}

export function usePerfil() {
  return useFatia(fatiaPerfil).valor ?? PERFIL_PADRAO
}

/**
 * Igual ao usePerfil, mas devolve `undefined` enquanto o perfil nao chegou do
 * banco. Quem precisa DECIDIR alguma coisa com o perfil - esconder uma rota,
 * por exemplo - tem que esperar: no primeiro render o usePerfil entrega o
 * padrao, e no padrao ninguem e diabetico. Bastava isso pra chutar o diabetico
 * pra fora do diario dele antes do banco responder.
 */
export function usePerfilCarregado() {
  const { valor, carregado } = useFatia(fatiaPerfil)
  return carregado ? (valor ?? PERFIL_PADRAO) : undefined
}

export function useNivel() {
  const p = usePerfil()
  const nivel = calcNivel(p.xp)
  return { ...nivel, rank: rankDoNivel(nivel.nivel), perfil: p }
}

export function useExercicios() {
  return useFatia(fatiaExercicios).valor
}

const mapaDeExercicios = criarMapaEstavel(() => fatiaExercicios.ler().valor)
/** O mesmo Map enquanto o catalogo nao mudar - da pra useFatia em dependencia de useMemo. */
export function useMapaExercicios() {
  useExercicios()
  return mapaDeExercicios()
}

export function useAlimentos() {
  return useFatia(fatiaAlimentos).valor
}

const mapaDeAlimentos = criarMapaEstavel(() => fatiaAlimentos.ler().valor)
export function useMapaAlimentos() {
  useAlimentos()
  return mapaDeAlimentos()
}

export function useRotinas() {
  return useFatia(fatiaRotinas).valor
}

/**
 * Rotinas que sairam da lista ao trocar de programa. Nunca sao apagadas: o
 * historico de treinos aponta pra elas. Aparecem em Treino > Rotinas pra
 * poder voltar.
 */
export function useRotinasArquivadas() {
  return useFatia(fatiaRotinasArquivadas).valor
}

/** Semanas de treino salvas, a mais recente primeiro. */
export function useSemanas() {
  return useFatia(fatiaSemanas).valor
}

/** A sessao de treino em andamento, se houver. So pode existir uma. */
export function useSessaoAtiva() {
  return useFatia(fatiaSessaoAtiva).valor
}

/**
 * Consulta por dia (ou outro filtro) lembrando o ultimo resultado. O
 * useLiveQuery comeca sempre vazio, entao toda vez que a tela abria (ou o dia
 * mudava) a dieta piscava "nada comido" por um quadro e depois enchia. Com o
 * ultimo resultado como ponto de partida a tela ja abre cheia; a consulta viva
 * confere em seguida e corrige o que mudou. So guarda leitura: nenhuma
 * gravacao parte do que esta na tela (ver `comer` em pages/Dieta.tsx, que le do banco).
 */
const ultimoResultado = new Map<string, unknown>()
function useConsultaLembrada<T>(chave: string, consulta: () => Promise<T>, deps: unknown[], vazio: T): T {
  const valor = useLiveQuery(consulta, deps, (ultimoResultado.get(chave) as T | undefined) ?? vazio) ?? vazio
  ultimoResultado.set(chave, valor)
  return valor
}

export function useRegistrosDoDia(data: string = hoje()) {
  return useConsultaLembrada(
    `dieta:${data}`, () => db.dieta.where('data').equals(data).toArray(), [data], [] as RegistroDieta[],
  )
}

/** O que a pessoa marcou nas refeicoes do dia: pulada, trocada (ver MarcaDieta). */
export function useMarcasDoDia(data: string = hoje()) {
  return useConsultaLembrada(
    `marcas:${data}`, () => db.marcasDieta.where('data').equals(data).toArray(), [data], [] as MarcaDieta[],
  )
}

export function useAguaDoDia(data: string = hoje()) {
  return useLiveQuery(() => db.agua.get(data), [data], undefined)
}

/**
 * Refeicoes em ordem de horario - e assim que o dia acontece, e deixa o usuario
 * reposicionar uma refeicao so mudando a hora dela.
 */
export function usePlanos() {
  return useFatia(fatiaPlanos).valor
}

export function useDietasSalvas() {
  return useFatia(fatiaDietasSalvas).valor
}

export function useGlicemiaDoDia(data: string = hoje()) {
  return useConsultaLembrada(
    `glicemia:${data}`,
    async () => (await db.glicemia.where('data').equals(data).toArray()).sort((a, b) => b.ts - a.ts),
    [data], [] as RegistroGlicemia[],
  )
}

/** Ultimas N medicoes, da mais recente pra mais antiga. */
export function useGlicemiaRecente(limite = 60) {
  return useLiveQuery(
    async () => (await db.glicemia.orderBy('ts').reverse().limit(limite).toArray()),
    [limite], [],
  ) ?? []
}
