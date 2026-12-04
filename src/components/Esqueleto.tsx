/**
 * Blocos cinza com brilho que passa, no formato do que vai chegar. Tela vazia
 * girando diz "espere"; o esqueleto diz "isto vai ficar aqui" - a pagina nao
 * pula quando o conteudo chega.
 */
export function Esqueleto({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`esqueleto rounded-lg ${className}`} />
}

/** Uma linha de lista: bolinha de avatar e duas linhas de texto. */
export function EsqueletoLinha() {
  return (
    <div className="flex items-center gap-3 px-4 py-3" aria-hidden="true">
      <Esqueleto className="w-10 h-10 rounded-full shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <Esqueleto className="h-3.5 w-2/5" />
        <Esqueleto className="h-3 w-3/5" />
      </div>
    </div>
  )
}

/** N linhas de lista dentro de um card, com o texto de carregando pro leitor de tela. */
export function EsqueletoLista({ linhas = 4 }: { linhas?: number }) {
  return (
    <div role="status" aria-label="Carregando"
      className="rounded-2xl border border-line/70 cartao overflow-hidden divide-y divide-line/40">
      {Array.from({ length: linhas }, (_, i) => <EsqueletoLinha key={i} />)}
    </div>
  )
}
