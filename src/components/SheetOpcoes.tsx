import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, diaMais, uid } from '../db'
import { useMapaAlimentos, usePerfil, usePlanos } from '../state/hooks'
import { gravarOpcoes, type OpcoesDaRefeicao } from '../lib/acoes/acoes'
import { comDiaDaOpcao, novaOpcao, type FormaDaRefeicao } from '../lib/dieta/opcoes'
import { alvoDaRefeicao, sugerirOpcoes, type RotuloSugestao, type Sugestao } from '../lib/dieta/sugestoes'
import { MAX_OPCOES } from '../lib/social/pacotes'
import { macrosDe, macrosDosItens, diferenca, ZERO, nomeMedida, type Macros } from '../lib/dieta/nutricao'
import { restricoesDoPerfil, temConflito } from '../lib/dieta/restricoes'
import { n0, nq } from '../lib/app/format'
import { Sheet, Btn, Chip } from './ui'
import { Icone } from './Icone'
import { EditorOpcao } from './EditorOpcao'
import { useUI, vibrar } from '../state/ui'
import type { Alimento, ItemRefeicao, ModoOpcoes, OpcaoRefeicao, PlanoRefeicao } from '../db/types'

/**
 * As formas de fazer uma refeicao: o padrao do plano, as opcoes que a pessoa
 * guardou e as sugestoes do app (do mesmo tamanho do padrao). Dali ela come uma
 * delas hoje, guarda uma sugestao, marca em que dias cada uma vale e escolhe o
 * rodizio da refeicao.
 *
 * Nada aqui apaga o padrao, e tudo que muda o plano oferece Desfazer.
 */

interface Props {
  aberto: boolean
  fechar: () => void
  data: string
  plano: PlanoRefeicao | null
  /** A forma que vale hoje (do rodizio, ou do que ja foi lancado). */
  forma: FormaDaRefeicao | null
  /**
   * Lanca os itens: `opcao` e null quando e o padrao. Sem ele (o Plano alimentar so
   * edita) os botoes de comer somem.
   */
  onComer?: (itens: ItemRefeicao[], opcao: OpcaoRefeicao | null) => void | Promise<void>
  /** Abre ja montando uma opcao nova com esses itens ("Salvar o que comi como opcao"). */
  rascunho?: ItemRefeicao[]
}

export function SheetOpcoes(props: Props) {
  // monta so quando aberto: a prévia e a pagina da lista comecam limpas a cada abertura
  if (!props.aberto || !props.plano) return null
  return <Conteudo {...props} plano={props.plano} />
}

/** O que esta aberto na previa: o padrao, uma opcao guardada ou uma sugestao ainda nao guardada. */
type Previa =
  | { tipo: 'padrao' }
  | { tipo: 'opcao'; id: string }
  | { tipo: 'sugestao'; sugestao: Sugestao }

const NOMES_DIA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const INICIAL_DIA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

const MODOS: { id: ModoOpcoes; rotulo: string; texto: string }[] = [
  { id: 'padrao', rotulo: 'Sempre o padrão', texto: 'O cartão mostra sempre o padrão. As opções ficam à mão aqui, pra quando quiser trocar.' },
  { id: 'alternar', rotulo: 'Alternar', texto: 'Cada dia mostra uma forma diferente, em rodízio. O padrão entra na roda.' },
  { id: 'dias', rotulo: 'Por dia da semana', texto: 'Cada dia da semana mostra a opção marcada nela. Dia sem opção marcada fica no padrão.' },
]

const COR_ROTULO: Record<RotuloSugestao, string> = {
  'MAIS PARECIDA': 'bg-accent/15 text-accent',
  'MAIS LEVE': 'bg-good/15 text-good',
  'MAIS PROTEÍNA': 'bg-accent-2/15 text-accent-2',
  'RÁPIDA': 'bg-warn/15 text-warn',
}

function Conteudo({ fechar, data, plano, forma, onComer, rascunho }: Props & { plano: PlanoRefeicao }) {
  const { toast } = useUI()
  const mapa = useMapaAlimentos()
  const perfil = usePerfil()
  const planos = usePlanos()
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [pagina, setPagina] = useState(0)
  const [ocupado, setOcupado] = useState(false)
  /** O editor de opcao: montar uma nova (opcao null) ou mexer numa guardada. */
  const [editor, setEditor] = useState<{ opcao: OpcaoRefeicao | null; rascunho?: ItemRefeicao[] } | null>(
    rascunho?.length ? { opcao: null, rascunho } : null)

  const opcoes = plano.opcoes ?? []
  const modo: ModoOpcoes = plano.modo ?? 'padrao'
  const evitar = restricoesDoPerfil(perfil)
  const travaCarbo = perfil.diabetesTipo1 === true

  // o que ela comeu nos ultimos 3 dias: a sugestao com o mesmo alimento principal desce na lista
  const recentesRegs = useLiveQuery(
    () => db.dieta.where('data').between(diaMais(data, -3), data, true, true).toArray(), [data], [],
  )
  const recentes = useMemo(() => new Set((recentesRegs ?? []).map(r => r.alimentoId)), [recentesRegs])

  const alvo = useMemo(() => alvoDaRefeicao(plano.itens, mapa, {
    metaDia: { kcal: perfil.metaKcal, prot: perfil.metaProt, carb: perfil.metaCarb, gord: perfil.metaGord },
    refeicoes: Math.max(planos.length, 1),
  }), [plano.itens, mapa, perfil.metaKcal, perfil.metaProt, perfil.metaCarb, perfil.metaGord, planos.length])

  const sugestoes = useMemo(() => alvo ? sugerirOpcoes({
    refeicao: { nome: plano.nome, horario: plano.horario, itens: plano.itens },
    alimentos: mapa, alvo, travaCarbo, recentes, pagina,
    conflita: id => temConflito(id, evitar),
    jaTem: opcoes.map(o => o.nome),
  }) : null,
  // evitar muda de identidade a cada render; o texto dele nao
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [alvo, plano.nome, plano.horario, plano.itens, mapa, travaCarbo, recentes, pagina, evitar.join(','), opcoes.map(o => o.nome).join('|')])

  const macrosPadrao = macrosDosItens(plano.itens, mapa)

  /** Grava e oferece o Desfazer: o plano e do usuario, e perder uma opcao montada com carinho e chato. */
  async function gravar(novo: OpcoesDaRefeicao, aviso: string) {
    const antes = await gravarOpcoes(plano.id, novo)
    toast(aviso, 'ok', undefined, antes ? {
      rotulo: 'Desfazer', fazer: () => { void gravarOpcoes(plano.id, antes) },
    } : undefined)
  }

  async function comer(itens: ItemRefeicao[], opcao: OpcaoRefeicao | null) {
    if (ocupado) return
    setOcupado(true)
    try {
      await onComer?.(itens, opcao)
      fechar()
    } finally { setOcupado(false) }
  }

  function montarNova() {
    if (opcoes.length >= MAX_OPCOES) return toast(`O máximo é ${MAX_OPCOES} opções por refeição`, 'erro')
    setEditor({ opcao: null })
  }

  /** Salva o que veio do editor: opcao nova (origem "minha") ou as alteracoes numa guardada. */
  async function salvarDoEditor(nome: string, itens: ItemRefeicao[]) {
    if (!editor) return
    const antes = editor.opcao
    if (antes) {
      const editada: OpcaoRefeicao = { ...novaOpcao(nome, itens, antes.origem, antes.id, antes.criadoEm), ...(antes.dias ? { dias: antes.dias } : {}) }
      await gravar({ opcoes: opcoes.map(o => o.id === antes.id ? editada : o), modo: plano.modo }, 'Opção atualizada')
      setPrevia({ tipo: 'opcao', id: antes.id })
    } else {
      if (opcoes.length >= MAX_OPCOES) return toast(`O máximo é ${MAX_OPCOES} opções por refeição`, 'erro')
      const nova = novaOpcao(nome, itens, 'minha', uid(), Date.now())
      await gravar({ opcoes: [...opcoes, nova], modo: plano.modo }, 'Opção guardada')
      setPrevia({ tipo: 'opcao', id: nova.id })
    }
    vibrar()
    setEditor(null)
  }

  async function guardar(s: Sugestao) {
    if (opcoes.length >= MAX_OPCOES) return toast(`O máximo é ${MAX_OPCOES} opções por refeição`, 'erro')
    vibrar()
    const nova = novaOpcao(s.nome, s.itens, 'sugestao', uid(), Date.now())
    await gravar({ opcoes: [...opcoes, nova], modo: plano.modo }, 'Guardada nas suas opções')
    setPrevia({ tipo: 'opcao', id: nova.id })
  }

  async function remover(o: OpcaoRefeicao) {
    await gravar({ opcoes: opcoes.filter(x => x.id !== o.id), modo: plano.modo }, `${o.nome} saiu das opções`)
    setPrevia(null)
  }

  async function mudarModo(m: ModoOpcoes) {
    if (m === modo) return
    await gravar({ opcoes, modo: m }, `Rodízio: ${MODOS.find(x => x.id === m)?.rotulo.toLowerCase()}`)
  }

  async function alternarDia(o: OpcaoRefeicao, dia: number) {
    const ligado = !o.dias?.includes(dia)
    const novas = comDiaDaOpcao(opcoes, o.id, dia, ligado)
    // marcar um dia so faz sentido no rodizio por dia da semana: liga ele
    const novoModo: ModoOpcoes = ligado ? 'dias' : modo
    await gravar({ opcoes: novas, modo: novoModo },
      ligado ? `${o.nome} vale na ${NOMES_DIA[dia].toLowerCase()}${modo === 'dias' ? '' : ' (rodízio por dia ligado)'}`
        : `${NOMES_DIA[dia]} sem opção`)
  }

  const opcaoAberta = previa?.tipo === 'opcao' ? opcoes.find(o => o.id === previa.id) ?? null : null

  /* ---------- editor: montar ou mexer numa opcao ---------- */
  if (editor) {
    return (
      <EditorOpcao fechar={() => setEditor(null)} plano={plano} opcao={editor.opcao}
        rascunho={editor.rascunho} alvo={alvo} travaCarbo={travaCarbo} aoSalvar={salvarDoEditor} />
    )
  }

  /* ---------- previa ---------- */
  if (previa && (previa.tipo !== 'opcao' || opcaoAberta)) {
    const nome = previa.tipo === 'padrao' ? 'Padrão'
      : previa.tipo === 'opcao' ? opcaoAberta!.nome : previa.sugestao.nome
    const itens = previa.tipo === 'padrao' ? plano.itens
      : previa.tipo === 'opcao' ? opcaoAberta!.itens : previa.sugestao.itens
    const m = macrosDosItens(itens, mapa)
    const opcaoDaPrevia = previa.tipo === 'opcao' ? opcaoAberta! : null
    const ehPadrao = previa.tipo === 'padrao'
    // o que vai no lancamento: o padrao nao leva opcao; a sugestao que ainda nao foi guardada leva uma avulsa so com o nome
    const opcaoDeHoje: OpcaoRefeicao | null = opcaoDaPrevia ?? (previa.tipo === 'sugestao' ? opcaoParaComer(previa.sugestao) : null)

    return (
      <Sheet aberto fechar={fechar} titulo={`${plano.nome} · ${nome}`} alto>
        <button onClick={() => setPrevia(null)}
          className="toque -mt-1 mb-3 h-9 px-1 flex items-center gap-1 text-[12.5px] font-semibold text-muted active:text-txt">
          <span aria-hidden="true">‹</span> Voltar às opções
        </button>

        {previa.tipo === 'sugestao' && previa.sugestao.rotulos.length > 0 && (
          <div className="flex gap-1.5 mb-2">
            {previa.sugestao.rotulos.map(r => (
              <span key={r} className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${COR_ROTULO[r]}`}>{r}</span>
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-line/70 cartao overflow-hidden mb-3">
          {itens.map((it, i) => {
            const a = mapa.get(it.alimentoId)
            const mi = a ? macrosDe(a, it.gramas) : ZERO
            return (
              <div key={`${it.alimentoId}-${i}`} className="flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 last:border-0">
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium truncate">{a?.nome ?? 'Alimento removido'}</p>
                  <p className="text-[11px] text-muted">
                    {nq(it.qtd)} {nomeMedida(a, it.medida, it.qtd)}
                    {it.medida !== 'g' && it.medida !== 'ml' && it.gramas > 0 ? ` (${n0(it.gramas)} g)` : ''}
                  </p>
                </div>
                <p className="text-[11px] text-muted tabular-nums shrink-0">{n0(mi.kcal)} kcal</p>
              </div>
            )
          })}
        </div>

        <div className="grid grid-cols-3 gap-2 mb-4 text-center">
          {([['kcal', m.kcal, macrosPadrao.kcal, 'kcal'], ['carbo', m.carb, macrosPadrao.carb, 'g'], ['proteína', m.prot, macrosPadrao.prot, 'g']] as const)
            .map(([rotulo, v, base, un]) => (
              <div key={rotulo} className="rounded-xl bg-surface border border-line/60 py-2">
                <p className="text-[15px] font-bold tabular-nums">{n0(v)}<span className="text-[11px] text-muted font-medium"> {un}</span></p>
                <p className="text-[11px] text-muted uppercase tracking-wide">{rotulo}</p>
                {!ehPadrao && <p className="text-[11px] text-muted tabular-nums">{diferenca(v, base)} vs padrão</p>}
              </div>
            ))}
        </div>

        <div className="space-y-2">
          {onComer && (
            <Btn variant="primary" className="w-full" disabled={ocupado}
              onClick={() => comer(itens, opcaoDeHoje)}>
              {ehPadrao ? 'Comi o padrão hoje' : 'Comi essa hoje'}
            </Btn>
          )}

          {previa.tipo === 'sugestao' && (
            <Btn variant={onComer ? undefined : 'primary'} className="w-full" onClick={() => guardar(previa.sugestao)}>
              Guardar nas minhas opções
            </Btn>
          )}

          {opcaoDaPrevia && (
            <Btn className="w-full" onClick={() => setEditor({ opcao: opcaoDaPrevia })}>
              Editar alimentos e porções
            </Btn>
          )}
        </div>

        {opcaoDaPrevia && (
          <>
            <div className="mt-5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">Usar nos dias</p>
              <div className="flex gap-1.5" role="group" aria-label="Dias da semana em que essa opção vale">
                {NOMES_DIA.map((nomeDia, d) => {
                  const ativo = !!opcaoDaPrevia.dias?.includes(d)
                  return (
                    <button key={d} onClick={() => alternarDia(opcaoDaPrevia, d)}
                      aria-pressed={ativo} aria-label={nomeDia}
                      className={`toque flex-1 h-10 rounded-xl text-[12.5px] font-semibold border transition-colors ${
                        ativo ? 'grad-accent text-white border-transparent' : 'bg-surface-2 border-line text-muted'
                      }`}>
                      {INICIAL_DIA[d]}
                    </button>
                  )
                })}
              </div>
              <p className="text-[11px] text-muted leading-relaxed mt-2">
                {modo === 'dias'
                  ? 'No rodízio por dia da semana, nos dias marcados o cartão já abre com essa opção.'
                  : 'Marcar um dia liga o rodízio por dia da semana nessa refeição.'}
              </p>
            </div>
            <Btn variant="danger" className="w-full mt-5" onClick={() => remover(opcaoDaPrevia)}>
              Remover essa opção
            </Btn>
          </>
        )}
      </Sheet>
    )
  }

  /* ---------- lista ---------- */
  const hojeNome = forma?.opcao ? forma.opcao.nome : 'o padrão'
  return (
    <Sheet aberto fechar={fechar} titulo={plano.nome} alto>
      <p className="text-[12.5px] text-muted mb-4 leading-relaxed">
        {forma && <>Hoje: <b className="text-txt font-semibold">{hojeNome}</b>
          {!forma.escolhida && forma.opcao ? ' (do rodízio)' : ''}
          {' · '}</>}
        {n0(macrosPadrao.kcal)} kcal · {n0(macrosPadrao.carb)} g de carbo no padrão
      </p>

      {/* o padrao */}
      <Titulo>Padrão</Titulo>
      <Bloco>
        <LinhaForma nome="Padrão da dieta" itens={plano.itens} mapa={mapa} macros={macrosPadrao}
          hoje={!!forma && !forma.opcao} onClick={() => setPrevia({ tipo: 'padrao' })} />
      </Bloco>

      {/* minhas opcoes */}
      <div className="flex items-center justify-between mb-2 px-1">
        <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted">
          Minhas opções{opcoes.length > 0 ? ` (${opcoes.length})` : ''}
        </h3>
        <button onClick={montarNova}
          className="toque h-8 px-2 text-[12px] font-semibold text-accent active:opacity-70">
          + Montar a minha
        </button>
      </div>
      {opcoes.length === 0 ? (
        <p className="text-[12px] text-muted leading-relaxed mb-4 px-1">
          Você ainda não guardou nenhuma. Monte a sua, ou toque numa sugestão abaixo e guarde
          as que gostar: elas ficam aqui pra qualquer dia.
        </p>
      ) : (
        <Bloco>
          {opcoes.map(o => (
            <LinhaForma key={o.id} nome={o.nome} itens={o.itens} mapa={mapa}
              macros={macrosDosItens(o.itens, mapa)} hoje={forma?.opcao?.id === o.id}
              dias={o.dias} doTreinador={o.origem === 'treinador'}
              onClick={() => setPrevia({ tipo: 'opcao', id: o.id })} />
          ))}
        </Bloco>
      )}

      {/* sugestoes */}
      <div className="flex items-center justify-between mt-5 mb-2 px-1">
        <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted">Sugestões do mesmo tamanho</h3>
        {sugestoes && sugestoes.paginas > 1 && (
          <button onClick={() => setPagina(p => p + 1)}
            className="toque h-8 px-2 text-[12px] font-semibold text-accent active:opacity-70">
            Outras ↻
          </button>
        )}
      </div>
      {!alvo ? (
        <p className="text-[12px] text-muted leading-relaxed px-1">
          Coloque alguns alimentos no padrão dessa refeição pra eu saber o tamanho dela.
        </p>
      ) : sugestoes && sugestoes.sugestoes.length > 0 ? (
        <Bloco>
          {sugestoes.sugestoes.map(s => (
            <LinhaForma key={s.id} nome={s.nome} itens={s.itens} mapa={mapa} macros={s.macros}
              rotulos={s.rotulos} onClick={() => setPrevia({ tipo: 'sugestao', sugestao: s })} />
          ))}
        </Bloco>
      ) : (
        <p className="text-[12px] text-muted leading-relaxed px-1">
          Não achei sugestão do tamanho dessa refeição{evitar.length || travaCarbo ? ' dentro das suas restrições e do seu carbo' : ''}.
          Dá pra montar a sua em Plano alimentar.
        </p>
      )}
      {travaCarbo && alvo && (
        <p className="text-[11px] text-muted leading-relaxed mt-2 px-1">
          Todas as sugestões ficam a até 5 g de carbo do padrão ({n0(alvo.carb)} g).
        </p>
      )}

      {/* rodizio */}
      {opcoes.length > 0 && (
        <div className="mt-6">
          <Titulo>Rodízio dessa refeição</Titulo>
          <div className="flex flex-wrap gap-2 mb-2">
            {MODOS.map(m => (
              <Chip key={m.id} ativo={modo === m.id} onClick={() => mudarModo(m.id)}>{m.rotulo}</Chip>
            ))}
          </div>
          <p className="text-[11.5px] text-muted leading-relaxed px-1">{MODOS.find(m => m.id === modo)?.texto}</p>
        </div>
      )}
    </Sheet>
  )
}

/**
 * A sugestao que a pessoa come sem guardar: vira uma opcao "avulsa" so pra levar o
 * nome no lancamento. Nao entra no plano; quem quiser guardar usa o botao.
 */
function opcaoParaComer(s: Sugestao): OpcaoRefeicao {
  return { id: `sug:${s.id}`, nome: s.nome, itens: s.itens, origem: 'sugestao', criadoEm: Date.now() }
}

function Titulo({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">{children}</h3>
}

function Bloco({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-line/70 cartao overflow-hidden mb-3">{children}</div>
}

function LinhaForma({ nome, itens, mapa, macros, hoje, rotulos, dias, doTreinador, onClick }: {
  nome: string
  itens: ItemRefeicao[]
  mapa: Map<string, Alimento>
  macros: Macros
  hoje?: boolean
  rotulos?: RotuloSugestao[]
  dias?: number[]
  /** A opcao foi montada pelo treinador (origem 'treinador'): ganha um selo. */
  doTreinador?: boolean
  onClick: () => void
}) {
  const resumo = itens.map(i => mapa.get(i.alimentoId)?.nome).filter(Boolean).slice(0, 4).join(' · ')
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-3 px-3.5 py-3 border-b border-line/40 last:border-0 text-left active:bg-surface-2">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <p className="text-[13.5px] font-semibold">{nome}</p>
          {hoje && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-good/15 text-good">HOJE</span>}
          {doTreinador && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-accent/15 text-accent">DO TREINADOR</span>}
          {rotulos?.map(r => (
            <span key={r} className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${COR_ROTULO[r]}`}>{r}</span>
          ))}
        </div>
        <p className="text-[11px] text-muted truncate">{resumo}</p>
        {dias && dias.length > 0 && (
          <p className="text-[11px] text-accent">{dias.map(d => NOMES_DIA[d].slice(0, 3)).join(', ')}</p>
        )}
      </div>
      <div className="text-right shrink-0">
        <p className="text-[12.5px] font-bold text-accent tabular-nums">{n0(macros.kcal)} kcal</p>
        <p className="text-[11px] text-muted tabular-nums">{n0(macros.carb)} g carbo</p>
      </div>
      <span className="text-muted"><Icone nome="chevron-direita" tamanho={14} /></span>
    </button>
  )
}
