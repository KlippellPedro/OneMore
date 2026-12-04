/**
 * Contador de aviso (1 a 99+) ou so um ponto. Texto escuro sobre o vermelho do
 * app: o branco ficava em 3,4:1 de contraste, o escuro passa de 5:1.
 */
export function Badge({ valor, ponto, className = '' }: {
  valor?: number; ponto?: boolean; className?: string
}) {
  if (ponto) {
    return <span aria-hidden="true" className={`inline-block w-2.5 h-2.5 rounded-full bg-bad ${className}`} />
  }
  if (!valor || valor < 1) return null
  return (
    <span className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-bad text-[#0a0714] text-[11px] font-extrabold leading-none tabular-nums ${className}`}>
      {valor > 99 ? '99+' : valor}
    </span>
  )
}
