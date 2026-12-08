import type { GrupoMuscular, Equipamento } from './types'

/**
 * Nomes, cores e equipamentos do catalogo de exercicios. Mora separado do seed
 * (seedExercicios.ts) de proposito: as telas usam isto o tempo todo, e o seed
 * carrega as ~180 fichas de exercicio - se ficasse junto, o app inteiro
 * baixaria o catalogo so pra pintar uma etiqueta.
 */

/** Cores solidas e dessaturadas - separam os grupos sem virar neon. */
export const GRUPOS: { id: GrupoMuscular; nome: string; cor: string }[] = [
  { id: 'peito', nome: 'Peito', cor: '#c96a4a' },
  { id: 'costas', nome: 'Costas', cor: '#5a8cbf' },
  { id: 'ombro', nome: 'Ombro', cor: '#c9a049' },
  { id: 'biceps', nome: 'Bíceps', cor: '#4fa385' },
  { id: 'triceps', nome: 'Tríceps', cor: '#9b7fc7' },
  { id: 'antebraco', nome: 'Antebraço', cor: '#8592a5' },
  { id: 'quadriceps', nome: 'Quadríceps', cor: '#c25f70' },
  { id: 'posterior', nome: 'Posterior', cor: '#bd7095' },
  { id: 'gluteo', nome: 'Glúteo', cor: '#c2854e' },
  { id: 'adutores', nome: 'Adutores', cor: '#a3946b' },
  { id: 'panturrilha', nome: 'Panturrilha', cor: '#8ba055' },
  { id: 'abdomen', nome: 'Abdômen', cor: '#4f9aad' },
  { id: 'lombar', nome: 'Lombar', cor: '#7b81be' },
  { id: 'cardio', nome: 'Cardio', cor: '#c06a6a' },
  { id: 'corpo-inteiro', nome: 'Corpo inteiro', cor: '#a86eaf' },
]

/** Cardio e corpo inteiro nao sao musculos: nao recebem serie secundaria nem entram em "Tambem trabalha". */
export const NAO_E_MUSCULO: readonly GrupoMuscular[] = ['cardio', 'corpo-inteiro']

/** Os grupos que podem ser musculo secundario de um exercicio. */
export const GRUPOS_MUSCULARES = GRUPOS.filter(g => !NAO_E_MUSCULO.includes(g.id))

export const EQUIPAMENTOS: { id: Equipamento; nome: string }[] = [
  { id: 'barra', nome: 'Barra' },
  { id: 'halter', nome: 'Halter' },
  { id: 'maquina', nome: 'Máquina' },
  { id: 'cabo', nome: 'Cabo/Polia' },
  { id: 'peso-corporal', nome: 'Peso corporal' },
  { id: 'kettlebell', nome: 'Kettlebell' },
  { id: 'elastico', nome: 'Elastico' },
  { id: 'anilha', nome: 'Anilha' },
  { id: 'cardio', nome: 'Cardio' },
  { id: 'outro', nome: 'Outro' },
]

export const nomeGrupo = (g: GrupoMuscular) => GRUPOS.find(x => x.id === g)?.nome ?? g
export const corGrupo = (g: GrupoMuscular) => GRUPOS.find(x => x.id === g)?.cor ?? '#8b98a9'
export const nomeEquip = (e: Equipamento) => EQUIPAMENTOS.find(x => x.id === e)?.nome ?? e
