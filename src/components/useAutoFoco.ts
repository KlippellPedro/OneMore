import { useEffect, useRef } from 'react'

/** Foca o input assim que monta - útil em sheets de busca. */
export function useAutoFoco<T extends HTMLElement>(ativo: boolean) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (ativo) setTimeout(() => ref.current?.focus(), 120)
  }, [ativo])
  return ref
}
