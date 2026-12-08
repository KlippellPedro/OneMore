import { useEffect, useMemo } from 'react'
import { useExercicios, useSessaoAtiva } from './hooks'
import { montarTreinoAoVivo } from '../lib/social/aoVivo'
import { definirTreinoAoVivo } from '../lib/social/pulso'

/**
 * Liga o treino em andamento ao pulso: quando a sessao muda (serie feita,
 * exercicio trocado, treino terminado ou cancelado) a foto do momento vai pro
 * servidor com uma espera de 2 s (ver lib/social/pulso.ts), e a tela de Sessao nem
 * sabe que isso existe - quem observa e o banco. Montado uma vez, no App.
 */
export function useTreinoAoVivo() {
  const sessao = useSessaoAtiva()
  const exercicios = useExercicios()
  const nomes = useMemo(() => new Map(exercicios.map(e => [e.id, e.nome])), [exercicios])

  useEffect(() => {
    definirTreinoAoVivo(sessao ? montarTreinoAoVivo(sessao, id => nomes.get(id)) : null)
  }, [sessao, nomes])
}
