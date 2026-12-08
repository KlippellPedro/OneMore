import { useState } from 'react'
import { useMapaAlimentos, usePerfil } from '../state/hooks'
import { macrosDe, macrosDosItens, diferenca, paraGramas, ZERO, nomeMedida } from '../lib/dieta/nutricao'
import { igualarAoPadrao } from '../lib/dieta/sugestoes'
import type { AlvoRefeicao } from '../lib/dieta/escalar'
import { MAX_ITENS_OPCAO } from '../lib/social/pacotes'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/dieta/restricoes'
import { n0, nq } from '../lib/app/format'
import { Sheet, Btn, Campo, Input } from './ui'
import { Icone } from './Icone'
import { SeletorAlimento, SheetQuantidade } from './SeletorAlimento'
import { useUI } from '../state/ui'
import type { Alimento, ItemRefeicao, OpcaoRefeicao, PlanoRefeicao } from '../db/types'

interface Props {
  fechar: () => void
  plano: PlanoRefeicao
  /** A opcao que esta sendo editada; null = montar uma nova. */
  opcao: OpcaoRefeicao | null
  /** Itens iniciais de uma opcao nova (o que a pessoa comeu, por exemplo). */
  rascunho?: ItemRefeicao[]
  /** O tamanho do padrao da refeicao: o "Igualar ao padrao" e as diferencas usam ele. */
  alvo: AlvoRefeicao | null
  travaCarbo: boolean
  aoSalvar: (nome: string, itens: ItemRefeicao[]) => void | Promise<void>
}

/**
 * Monta ou edita uma opcao da refeicao: o nome, os alimentos e as porcoes, com a
 * conta contra o padrao ao vivo e o "Igualar ao padrao" (refaz as porcoes pro
 * tamanho do padrao, com Desfazer). Nada e gravado ate o Salvar.
 */
export function EditorOpcao({ fechar, plano, opcao, rascunho, alvo, travaCarbo, aoSalvar }: Props) {
  const { toast } = useUI()
  const mapa = useMapaAlimentos()
  const perfil = usePerfil()
  const evitar = restricoesDoPerfil(perfil)

  const [nome, setNome] = useState(opcao?.nome ?? '')
  const [itens, setItens] = useState<ItemRefeicao[]>(opcao?.itens ?? rascunho ?? [])
  const [adicionando, setAdicionando] = useState(false)
  const [escolhido, setEscolhido] = useState<Alimento | null>(null)
  const [editando, setEditando] = useState<number | null>(null)
  const [antesDeIgualar, setAntesDeIgualar] = useState<ItemRefeicao[] | null>(null)
  const [salvando, setSalvando] = useState(false)

  const m = macrosDosItens(itens, mapa)
  const padrao = macrosDosItens(plano.itens, mapa)
  const podeSalvar = nome.trim().length > 0 && itens.length > 0 && !salvando

  function adicionar(a: Alimento, qtd: number, medida: string) {
    if (itens.length >= MAX_ITENS_OPCAO) return toast(`O máximo é ${MAX_ITENS_OPCAO} alimentos`, 'erro')
    setItens(l => [...l, { alimentoId: a.id, qtd, medida, gramas: paraGramas(a, qtd, medida) }])
    setAntesDeIgualar(null)
    setAdicionando(false); setEscolhido(null)
  }

  function igualar() {
    if (!alvo) return
    const novos = igualarAoPadrao(itens, alvo, mapa, travaCarbo)
    // nada mudou (so ha alimentos de porcao fixa, como laticinios): avisa em vez de
    // oferecer um "Desfazer" que nao desfaz nada
    if (novos.every((n, i) => Math.round(n.gramas) === Math.round(itens[i]?.gramas ?? -1))) {
      return toast('Nenhuma porção mudou: só proteína, carbo e gordura se ajustam. Junte um deles.', 'info')
    }
    setAntesDeIgualar(itens)
    setItens(novos)
  }

  async function salvar() {
    if (!podeSalvar) return
    setSalvando(true)
    try { await aoSalvar(nome, itens) } finally { setSalvando(false) }
  }

  const item = editando !== null ? itens[editando] : null
  const alimentoEditado = item ? mapa.get(item.alimentoId) ?? null : null

  return (
    <>
      <Sheet aberto fechar={fechar} titulo={opcao ? `${plano.nome} · editar opção` : `${plano.nome} · nova opção`} alto>
        <Campo label="Nome da opção" hint="Aparece no cartão da refeição quando você come ela.">
          <Input value={nome} maxLength={60} onChange={e => setNome(e.target.value)}
            placeholder={`Ex.: ${plano.nome} com ovos`} />
        </Campo>

        <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">Alimentos</p>
        <div className="rounded-2xl border border-line/70 cartao overflow-hidden mb-2">
          {itens.length === 0 && (
            <p className="px-3.5 py-4 text-[12.5px] text-muted text-center">Nenhum alimento ainda.</p>
          )}
          {itens.map((it, i) => {
            const a = mapa.get(it.alimentoId)
            const mi = a ? macrosDe(a, it.gramas) : ZERO
            const bate = conflitos(it.alimentoId, evitar)
            return (
              <button key={`${it.alimentoId}-${i}`} onClick={() => setEditando(i)}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 last:border-0 text-left active:bg-surface-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium truncate">{a?.nome ?? 'Alimento removido'}</p>
                  <p className="text-[11px] text-muted">
                    {nq(it.qtd)} {nomeMedida(a, it.medida, it.qtd)}
                    {it.medida !== 'g' && it.medida !== 'ml' && it.gramas > 0 ? ` (${n0(it.gramas)} g)` : ''}
                  </p>
                  {bate.length > 0 && (
                    <p className="text-[11px] font-semibold text-warn mt-0.5 flex items-center gap-1">
                      <Icone nome="alerta" tamanho={10} />{textoConflito(bate)}
                    </p>
                  )}
                </div>
                <p className="text-[11px] text-muted tabular-nums shrink-0">{n0(mi.kcal)} kcal</p>
              </button>
            )
          })}
          <button onClick={() => setAdicionando(true)}
            className="w-full h-11 text-[13px] font-semibold text-accent active:bg-surface-2 border-t border-line/40">
            + Adicionar alimento
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 my-4 text-center">
          {([['kcal', m.kcal, padrao.kcal, 'kcal'], ['carbo', m.carb, padrao.carb, 'g'], ['proteína', m.prot, padrao.prot, 'g']] as const)
            .map(([rotulo, v, base, un]) => (
              <div key={rotulo} className="rounded-xl bg-surface border border-line/60 py-2">
                <p className="text-[15px] font-bold tabular-nums">{n0(v)}<span className="text-[11px] text-muted font-medium"> {un}</span></p>
                <p className="text-[11px] text-muted uppercase tracking-wide">{rotulo}</p>
                {itens.length > 0 && <p className="text-[11px] text-muted tabular-nums">{diferenca(v, base)} vs padrão</p>}
              </div>
            ))}
        </div>

        {alvo && itens.length > 0 && (
          <div className="mb-4">
            <Btn className="w-full" onClick={igualar}>Igualar ao padrão</Btn>
            <p className="text-[11px] text-muted leading-relaxed mt-1.5 px-1">
              Refaz as porções pra chegar o mais perto possível das calorias e da proteína do padrão
              {travaCarbo ? ', com o carbo a até 5 g dele' : ''}. Quanto mais variada a opção (proteína, carbo, gordura), mais perto fica.
            </p>
            {antesDeIgualar && (
              <button onClick={() => { setItens(antesDeIgualar); setAntesDeIgualar(null) }}
                className="toque mt-1 h-9 px-1 text-[12.5px] font-semibold text-accent active:opacity-70">
                Desfazer o igualar
              </button>
            )}
          </div>
        )}

        <Btn variant="primary" size="lg" className="w-full" disabled={!podeSalvar} onClick={salvar}>
          {opcao ? 'Salvar alterações' : 'Guardar opção'}
        </Btn>
      </Sheet>

      <SeletorAlimento aberto={adicionando && !escolhido} fechar={() => setAdicionando(false)}
        titulo={plano.nome} onEscolher={setEscolhido} />
      <SheetQuantidade alimento={escolhido} fechar={() => setEscolhido(null)} textoBotao="Adicionar"
        onConfirmar={(q, md) => { if (escolhido) adicionar(escolhido, q, md) }} />

      {item && alimentoEditado && (
        <SheetQuantidade alimento={alimentoEditado} qtdInicial={item.qtd} medidaInicial={item.medida}
          textoBotao="Salvar" textoRemover="Tirar da opção"
          fechar={() => setEditando(null)}
          onRemover={() => {
            setItens(l => l.filter((_, i) => i !== editando)); setAntesDeIgualar(null); setEditando(null)
          }}
          onConfirmar={(q, md) => {
            setItens(l => l.map((x, i) => i === editando
              ? { alimentoId: x.alimentoId, qtd: q, medida: md, gramas: paraGramas(alimentoEditado, q, md) } : x))
            setAntesDeIgualar(null); setEditando(null)
          }} />
      )}
    </>
  )
}
