import { Icone } from './Icone'
import { Barra } from './ui'
import { n0, clamp } from '../lib/app/format'
import { conflitos, textoConflito } from '../lib/dieta/restricoes'
import type { Marcador } from '../db/marcadores'

export function Macro({ nome, atual, meta, cor }: { nome: string; atual: number; meta: number; cor: string }) {
  const falta = meta - atual
  return (
    <div>
      <span className="block text-[11px] text-muted font-semibold uppercase tracking-wide mb-1">
        {nome}
      </span>
      <p className="text-[16px] font-black leading-none tabular-nums">
        {n0(atual)}<span className="text-[11px] text-muted font-medium">/{n0(meta)}g</span>
      </p>
      <div className="my-1.5"><Barra valor={clamp(atual / meta, 0, 1.15)} cor={cor} altura={5} /></div>
      <p className={`text-[11px] font-medium ${falta < 0 ? 'text-bad' : 'text-muted'}`}>
        {falta >= 0 ? `faltam ${n0(falta)}g` : `${n0(-falta)}g acima`}
      </p>
    </div>
  )
}

/**
 * Selo de restricao numa linha do diario. Mesmo texto e mesma cor do plano
 * alimentar e do catalogo - o aviso tem que ser reconhecivel em qualquer tela.
 */
export function AvisoRestricao({ alimentoId, evitar }: { alimentoId: string; evitar: Marcador[] }) {
  const bate = conflitos(alimentoId, evitar)
  if (!bate.length) return null
  return (
    <p className="text-[11px] font-semibold text-warn mt-0.5 flex items-center gap-1">
      <Icone nome="alerta" tamanho={10} />
      {textoConflito(bate)}
    </p>
  )
}

/**
 * Sodio do dia. So aparece pra quem ligou hipertensao em Perfil > Saude - pra
 * quem nao ligou, e mais um numero competindo com os tres que importam.
 *
 * O texto lembra do sal da panela de proposito: os valores do catalogo sao do
 * alimento sem sal adicionado, entao o total aqui e um piso, nao um retrato.
 */
export function LinhaSodio({ atual, meta, itensSemDado }: { atual: number; meta: number; itensSemDado: number }) {
  const p = meta > 0 ? atual / meta : 0
  const passou = atual > meta
  return (
    <div className="mt-3 pt-3 border-t border-line/50">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Sódio</span>
        <span className={`text-[12px] font-bold tabular-nums ${passou ? 'text-bad' : 'text-txt'}`}>
          {n0(atual)}<span className="text-muted font-medium">/{n0(meta)} mg</span>
        </span>
      </div>
      <Barra valor={p} cor={passou ? 'var(--color-bad)' : 'var(--color-accent-2)'} altura={6} />
      <p className="text-[11px] text-muted leading-relaxed mt-1.5">
        {itensSemDado > 0 && (
          <>Total parcial: sódio não informado para {itensSemDado} {itensSemDado === 1 ? 'item' : 'itens'}. Confira o rótulo quando houver marca. </>
        )}
        Conta só o sódio dos alimentos. O sal que você poe na panela entra
        lancando "Sal de cozinha" - uma colher de cha rasa já passa de 1.900 mg.
      </p>
    </div>
  )
}
