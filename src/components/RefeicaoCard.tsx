import { macrosDe, macrosDoRegistro, somaMacros, ZERO, type Macros, nomeMedida } from '../lib/dieta/nutricao'
import { pendentesDaRefeicao, ALIMENTO_RAPIDO, type FormaDaRefeicao } from '../lib/dieta/opcoes'
import { Icone } from './Icone'
import { Card } from './ui'
import { n0, nq } from '../lib/app/format'
import type { Alimento, RegistroDieta, PlanoRefeicao, ItemRefeicao, MarcaDieta } from '../db/types'
import type { Marcador } from '../db/marcadores'
import { AvisoRestricao } from './PecasDaDieta'

/**
 * Uma refeicao, sempre mostrando a mesma lista de alimentos - a do plano antes
 * de comer, a do que foi de fato lancado depois. So muda o estado (comido ou
 * nao), nunca a "forma" do cartao - e o que estava confuso antes.
 *
 * Quando a refeicao e comida em pedacos (trocando um item por um equivalente,
 * por exemplo), as duas listas aparecem juntas: o que ja entrou no diario e,
 * apagado, o que do plano ainda falta.
 */
export function RefeicaoCard({ nome, plano, itens, mapa, forma, onOpcoes, marca, comido, destaque, registraGlicemia, ehHoje, evitar, onComer, onDesfazer, onAdicionar, onAbrirItem, onTrocarItem, onGlicemia, onMenu, onVoltarAoPlano }: {
  nome: string
  plano?: PlanoRefeicao
  itens: RegistroDieta[]
  mapa: Map<string, Alimento>
  /** A forma que vale hoje: o padrao, uma opcao do rodizio ou a que ela ja lancou. */
  forma: FormaDaRefeicao | null
  /** Abre as opcoes e sugestoes de troca da refeicao inteira. */
  onOpcoes: () => void
  /** O que a pessoa disse dessa refeicao hoje: pulada ou trocada por outra coisa. */
  marca?: MarcaDieta
  comido: boolean
  destaque: boolean
  registraGlicemia: boolean
  ehHoje: boolean
  /** O que a pessoa marcou pra evitar em Perfil > Saude. */
  evitar: Marcador[]
  onComer: () => void
  onDesfazer: () => void
  onAdicionar: () => void
  onAbrirItem: (r: RegistroDieta) => void
  onTrocarItem: (item: ItemRefeicao) => void
  onGlicemia: (carbo: number) => void
  onMenu: () => void
  onVoltarAoPlano: () => void
}) {
  const temPlano = !!plano?.itens.length
  // pulada ou trocada: o plano dela ja foi resolvido, nada fica pendente
  const pendentes = pendentesDaRefeicao(forma ? forma.itens : plano?.itens ?? [], itens, marca)
  // o nome da forma de hoje: a opcao do rodizio, ou a que ela lancou (mesmo sem guardar)
  const nomeDaForma = (() => {
    if (!plano?.opcoes?.length) return null
    if (forma?.opcao) return forma.opcao.nome
    const ultimo = itens.reduce<RegistroDieta | null>((m, r) => (r.opcaoNome && (!m || r.ts >= m.ts) ? r : m), null)
    return ultimo?.opcaoNome ?? null
  })()
  const pulada = marca?.estado === 'pulada'
  const trocada = marca?.estado === 'trocada'

  type Linha = {
    key: string; alimentoId: string; qtd: number; medida: string; gramas: number
    registro: RegistroDieta | null
    item: ItemRefeicao | null
  }
  const linhas: Linha[] = [
    ...itens.map(r => ({
      key: r.id, alimentoId: r.alimentoId, qtd: r.qtd, medida: r.medida,
      gramas: r.gramas, registro: r, item: null,
    })),
    ...pendentes.map((it, i) => ({
      key: `p${i}-${it.alimentoId}`, alimentoId: it.alimentoId, qtd: it.qtd,
      medida: it.medida, gramas: it.gramas, registro: null, item: it,
    })),
  ]

  const macros: Macros = somaMacros(...linhas.map(l => {
    const a = mapa.get(l.alimentoId)
    if (l.registro) return macrosDoRegistro(l.registro, a)
    return a ? macrosDe(a, l.gramas) : ZERO
  }))

  const faltaComer = temPlano && pendentes.length > 0

  // marcada mas sem nada lancado: o circulo vira o jeito de voltar ao plano
  const soMarcada = (pulada || trocada) && !comido

  return (
    <Card className={`overflow-hidden mb-3 ${
      soMarcada ? 'border-dashed opacity-80'
        : comido && !faltaComer ? 'border-good/35' : destaque ? 'border-accent/40' : ''
    }`}>
      <div className="flex items-center gap-3 px-3.5 py-3 border-b border-line/40">
        <button onClick={soMarcada ? onVoltarAoPlano : comido ? onDesfazer : (temPlano ? onComer : undefined)}
          disabled={!soMarcada && !comido && !temPlano}
          aria-label={soMarcada ? `Voltar ${nome} pro plano`
            : comido ? `Desfazer ${nome}` : `Marcar ${nome} como comida`}
          className={`toque w-9 h-9 shrink-0 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
            soMarcada ? 'border-muted/60 text-muted'
              : comido && !faltaComer ? 'bg-good border-good text-[#0a0714]'
              : comido ? 'border-good text-good'
              : temPlano ? 'border-accent text-accent/70 active:border-good active:text-good'
              : 'border-line text-muted/30'
          }`}>
          <Icone nome={soMarcada ? (pulada ? 'x' : 'trocar') : 'check'} tamanho={16} traco={2.6} />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[13.5px] font-bold truncate">
              {nome}{nomeDaForma && <span className="font-medium text-muted"> · {nomeDaForma}</span>}
            </h2>
            {destaque && faltaComer && (
              <span className="text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-accent/15 text-accent">
                AGORA
              </span>
            )}
            {(pulada || trocada) && (
              <span className="text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-surface-2 text-muted uppercase">
                {pulada ? 'Pulada' : 'Trocada'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted truncate">
            {plano?.horario}{plano?.horario && linhas.length > 0 ? ' · ' : ''}
            {linhas.length > 0 && `${n0(macros.carb)} g carbo · ${n0(macros.kcal)} kcal`}
            {pulada && linhas.length === 0 && ' · não conta no que falta hoje'}
          </p>
        </div>

        {registraGlicemia && ehHoje && comido && (
          <button onClick={() => onGlicemia(macros.carb)} aria-label="Registrar glicemia dessa refeição"
            className="toque shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-muted active:text-accent active:bg-surface-2">
            <Icone nome="sangue" tamanho={17} />
          </button>
        )}

        {temPlano && (
          <button onClick={onOpcoes} aria-label={`Trocar a refeição inteira: opções e sugestões de ${nome}`}
            className="toque shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-accent bg-accent/10 active:bg-accent/20">
            <Icone nome="trocar" tamanho={17} />
          </button>
        )}
      </div>

      {linhas.length === 0 ? (
        <p className="px-3.5 py-4 text-[12.5px] text-muted text-center">
          {pulada ? 'Você pulou essa refeição hoje.'
            : trocada ? 'Você comeu outra coisa no lugar.'
            : 'Nada planejado pra essa refeição ainda.'}
        </p>
      ) : (
        linhas.map(l => {
          const a = mapa.get(l.alimentoId)
          const mm = l.registro
            ? macrosDoRegistro(l.registro, a)
            : a ? macrosDe(a, l.gramas) : ZERO
          const planejado = !l.registro
          return (
            <button key={l.key}
              onClick={() => l.registro ? onAbrirItem(l.registro) : l.item && onTrocarItem(l.item)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 last:border-0 text-left active:bg-surface-2 ${
                planejado ? 'opacity-70' : ''
              }`}>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium truncate">
                  {l.registro?.alimentoNome ?? a?.nome ?? 'Alimento removido'}
                </p>
                <p className="text-[11px] text-muted">
                  {l.alimentoId === ALIMENTO_RAPIDO
                    ? 'só as calorias'
                    : <>
                        {nq(l.qtd)} {nomeMedida(a, l.medida, l.qtd)}
                        {l.medida !== 'g' && l.medida !== 'ml' && l.gramas > 0 ? ` (${n0(l.gramas)} g)` : ''}
                      </>}
                </p>
                <AvisoRestricao alimentoId={l.alimentoId} evitar={evitar} />
              </div>
              <div className="text-right shrink-0">
                <p className="text-[12.5px] font-bold text-accent tabular-nums">{n0(mm.carb)}g</p>
                <p className="text-[11px] text-muted tabular-nums">{n0(mm.kcal)} kcal</p>
              </div>
            </button>
          )
        })
      )}

      {faltaComer && (
        <button onClick={onComer}
          className="w-full h-11 text-[13.5px] font-bold text-good active:bg-good/10 border-t border-line/40">
          {comido ? 'Comi o resto da refeição' : 'Comi essa refeição'}
        </button>
      )}

      <div className="flex border-t border-line/40">
        <button onClick={onAdicionar}
          className="flex-1 h-10 text-[12.5px] font-semibold text-muted active:bg-surface-2">
          + Adicionar {comido || !temPlano ? '' : 'outra coisa'}
        </button>
        {comido && (
          <button onClick={onDesfazer}
            className="flex-1 h-10 text-[12.5px] font-semibold text-muted border-l border-line/40 active:bg-surface-2">
            Desfazer
          </button>
        )}
        <button onClick={onMenu} aria-label={`Mais opções de ${nome}: pular ou trocar`}
          className="toque w-12 h-10 shrink-0 text-[16px] font-bold leading-none text-muted border-l border-line/40 active:bg-surface-2">
          <span aria-hidden="true">⋯</span>
        </button>
      </div>
    </Card>
  )
}
