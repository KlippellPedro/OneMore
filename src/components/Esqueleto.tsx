import type { VarianteEsqueleto } from '../lib/app/layout'

/**
 * Blocos cinza com brilho que passa, no formato do que vai chegar. Tela vazia
 * girando diz "espere"; o esqueleto diz "isto vai ficar aqui" - a pagina nao
 * pula quando o conteudo chega.
 *
 * O brilho anda por `transform` num pseudo-elemento (ver .esqueleto no
 * index.css): roda no compositor da GPU, entao continua suave mesmo com a
 * thread principal ocupada montando a tela de verdade.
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

/* ------------------------------------------------------------------ */
/* PEDACOS DE TELA                                                     */
/* ------------------------------------------------------------------ */

/** Um card com a mesma casca dos de verdade (borda, gradiente e sombra de .cartao). */
export function EsqueletoCartao({ className = '', children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div aria-hidden="true" className={`rounded-2xl border border-line/70 cartao p-4 ${className}`}>
      {children}
    </div>
  )
}

/** Os quatro numeros em grade 2x2 (Progresso e Perfil). */
export function EsqueletoNumeros() {
  return (
    <div role="status" aria-label="Carregando" className="grid grid-cols-2 gap-2.5 mb-4 lg:mb-0 lg:gap-4">
      {[0, 1, 2, 3].map(i => (
        <EsqueletoCartao key={i} className="!p-3.5">
          <Esqueleto className="h-3 w-1/2 mb-2.5" />
          <Esqueleto className="h-6 w-2/3" />
        </EsqueletoCartao>
      ))}
    </div>
  )
}

/** Titulo grande das telas de aba (BarraTopo): mesma altura, entao nada desce quando o titulo real chega. */
function EsqueletoTopo() {
  return (
    <div aria-hidden="true" className="px-4 safe-pt-6 pb-3">
      <Esqueleto className="h-[30px] w-40 rounded-xl" />
      <div className="h-[3px] w-12 rounded-full mt-3 bg-line/70" />
    </div>
  )
}

/** Cabecalho de tela interna (voltar + titulo), com a altura do real. */
function EsqueletoCabecalho() {
  return (
    <div aria-hidden="true" className="h-14 px-3 flex items-center gap-3 border-b border-line/60 safe-t">
      <Esqueleto className="w-9 h-9 rounded-xl shrink-0" />
      <Esqueleto className="h-4 w-36" />
    </div>
  )
}

/**
 * Esqueleto da tela inteira: aparece no lugar da pagina enquanto o pedaco de
 * codigo dela chega (so na primeira visita, e quase sempre por um instante).
 * `role="status"` avisa o leitor de tela; os blocos em si ficam escondidos.
 */
export function EsqueletoPagina({ variante }: { variante: VarianteEsqueleto }) {
  return (
    <div role="status" aria-label="Carregando" className="anim-fade">
      {variante === 'detalhe' ? <EsqueletoCabecalho /> : <EsqueletoTopo />}
      <div className={`px-4 space-y-3 ${variante === 'detalhe' ? 'pt-3' : 'pt-1'}`}>
        {variante === 'inicio' && (
          <>
            <EsqueletoCartao className="h-[148px]"><Esqueleto className="h-4 w-1/3 mb-3" /><Esqueleto className="h-8 w-2/3 mb-4" /><Esqueleto className="h-2.5 w-full" /></EsqueletoCartao>
            <div className="grid grid-cols-2 gap-3">
              <EsqueletoCartao className="h-[104px]"><Esqueleto className="h-3 w-1/2 mb-3" /><Esqueleto className="h-7 w-3/4" /></EsqueletoCartao>
              <EsqueletoCartao className="h-[104px]"><Esqueleto className="h-3 w-1/2 mb-3" /><Esqueleto className="h-7 w-3/4" /></EsqueletoCartao>
            </div>
            <EsqueletoLista linhas={3} />
          </>
        )}
        {variante === 'lista' && (
          <>
            <div className="flex gap-2 pb-1">
              <Esqueleto className="h-9 w-20 rounded-full" /><Esqueleto className="h-9 w-24 rounded-full" /><Esqueleto className="h-9 w-16 rounded-full" />
            </div>
            {[0, 1, 2, 3].map(i => (
              <EsqueletoCartao key={i} className="h-[84px]"><Esqueleto className="h-4 w-1/2 mb-2.5" /><Esqueleto className="h-3 w-3/4" /></EsqueletoCartao>
            ))}
          </>
        )}
        {variante === 'painel' && (
          <>
            <EsqueletoCartao className="h-[132px]"><Esqueleto className="h-3 w-1/4 mb-3" /><Esqueleto className="h-9 w-1/2 mb-4" /><Esqueleto className="h-2.5 w-full" /></EsqueletoCartao>
            <EsqueletoNumeros />
            <EsqueletoCartao className="h-[160px]"><Esqueleto className="h-3 w-1/3 mb-3" /><Esqueleto className="h-[96px] w-full" /></EsqueletoCartao>
          </>
        )}
        {variante === 'detalhe' && (
          <>
            <EsqueletoCartao className="h-[110px]"><Esqueleto className="h-4 w-1/2 mb-3" /><Esqueleto className="h-3 w-4/5 mb-2" /><Esqueleto className="h-3 w-2/3" /></EsqueletoCartao>
            <EsqueletoLista linhas={4} />
          </>
        )}
      </div>
    </div>
  )
}
