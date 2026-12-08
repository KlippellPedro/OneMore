import { CORES_TEMA } from '../app/tema'

/** Duas iniciais: primeira e ultima palavra. "Ana Souza" = AS, "Leo" = L. */
export function iniciaisDe(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean)
  if (!p.length) return '?'
  const a = [...p[0]][0] ?? ''
  const b = p.length > 1 ? [...p[p.length - 1]][0] ?? '' : ''
  return (a + b).toUpperCase()
}

/**
 * Sempre a mesma cor pra mesma pessoa, em qualquer aparelho: sai do texto, nao
 * de sorteio. Usa a paleta do app, entao nao entra cor que briga com o tema.
 */
export function corDaPessoa(semente: string): string {
  let h = 0
  for (const c of semente) h = (h * 31 + c.codePointAt(0)!) >>> 0
  return CORES_TEMA[h % CORES_TEMA.length]
}
