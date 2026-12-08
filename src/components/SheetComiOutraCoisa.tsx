import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, diaMais } from '../db'
import { useAlimentos, useMapaAlimentos, usePerfil } from '../state/hooks'
import { casaBusca } from '../db/apelidos'
import { deSempre, ALIMENTO_RAPIDO, type ComboFrequente } from '../lib/dieta/opcoes'
import {
  lancarLinhas, MAX_KCAL_RAPIDO,
  type LinhaLancamento, type DestinoLancamento, type ResultadoLancamento,
} from '../lib/acoes/acoes'
import { macrosDe, paraGramas, somaMacros, ZERO, nomeMedida, type Macros } from '../lib/dieta/nutricao'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/dieta/restricoes'
import { n0, n1, compararTexto, normalizar } from '../lib/app/format'
import { Sheet, Input, Chip, Btn, Stepper, Select } from './ui'
import { useAutoFoco } from './useAutoFoco'
import { Icone } from './Icone'
import { vibrar } from '../state/ui'
import type { Alimento } from '../db/types'

/**
 * "Comi outra coisa": o jeito rapido de lancar o que nao estava no plano - o
 * acai das 23h, o lanche da firma, a festa. Pensado pra quem hoje deixa sem
 * marcar porque dar entrada em tudo e chato: busca por apelido, "de sempre" em
 * um toque, varios itens juntos e, no pior caso, so as calorias.
 *
 * Nada aqui apaga o plano. "No lugar de" so marca a refeicao como trocada.
 */

export interface TotalLancado { kcal: number; prot: number; carb: number; gord: number }

interface Props {
  aberto: boolean
  fechar: () => void
  data: string
  /** Refeicoes do plano, pro "no lugar de". */
  refeicoes: string[]
  /** Quando abre pelo menu de uma refeicao, ja vem em "no lugar dela". */
  noLugarInicial?: string | null
  /** Chamado depois de lancar, com o que foi gravado (pro Desfazer e pro cartao de impacto). */
  onLancado: (r: ResultadoLancamento, destino: DestinoLancamento, total: TotalLancado, nome: string) => void
}

export function SheetComiOutraCoisa(props: Props) {
  // monta so quando aberto: o estado (cesta, busca) comeca limpo a cada abertura
  if (!props.aberto) return null
  return <Conteudo {...props} />
}

type Item = { key: string; linha: LinhaLancamento }

let sequencia = 0
const novaChave = () => `i${++sequencia}`

/** Categorias de comida de fora: um toque e a lista inteira, sem digitar. */
const CATEGORIAS_FORA = ['Fast food e salgados', 'Doces e lanches', 'Pratos prontos', 'Bebidas']
const SUGESTOES = ['Açaí', 'Pizza', 'Lanche', 'Salgado', 'Sorvete', 'Cerveja', 'Doce']

const passoDe = (medida: string) => (medida === 'g' || medida === 'ml' ? 10 : 0.5)

function linhaPadrao(a: Alimento): LinhaLancamento {
  const primeira = a.medidas[0]
  return primeira
    ? { tipo: 'alimento', alimento: a, qtd: 1, medida: primeira.nome }
    : { tipo: 'alimento', alimento: a, qtd: 100, medida: a.unidadeBase }
}

function macrosDaLinha(l: LinhaLancamento): Macros {
  if (l.tipo === 'alimento') return macrosDe(l.alimento, paraGramas(l.alimento, l.qtd, l.medida))
  return { ...ZERO, kcal: l.kcal, prot: l.prot ?? 0, carb: l.carb ?? 0, gord: l.gord ?? 0 }
}

const numero = (s: string) => {
  const v = parseFloat(s.replace(',', '.'))
  return Number.isFinite(v) && v > 0 ? v : 0
}

function Conteudo({ fechar, data, refeicoes, noLugarInicial, onLancado }: Props) {
  const todos = useAlimentos()
  const mapa = useMapaAlimentos()
  const evitar = restricoesDoPerfil(usePerfil())
  const refBusca = useAutoFoco<HTMLInputElement>(true)

  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState<string | null>(null)
  const [cesta, setCesta] = useState<Item[]>([])
  const [rapido, setRapido] = useState<{ nome: string; kcal: string; prot: string; carb: string; gord: string } | null>(null)
  const [noLugar, setNoLugar] = useState<string | null>(noLugarInicial ?? null)
  const [hora, setHora] = useState('')
  const [lancando, setLancando] = useState(false)
  const travado = useRef(false)

  const [corte] = useState(() => diaMais(hoje(), -60))
  const extras = useLiveQuery(
    () => db.dieta.where('data').aboveOrEqual(corte).filter(r => r.extra === true).toArray(),
    [corte], [],
  )
  const combos = useMemo(() => deSempre(extras ?? [], corte, 6), [extras, corte])

  const q = normalizar(busca.trim())
  const lista = useMemo(() => {
    if (!q && !cat) return []
    const nota = (a: Alimento) => {
      const n = normalizar(a.nome)
      return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2
    }
    return todos
      .filter(a => (!cat || a.categoria === cat) && casaBusca(a, q))
      .sort((a, b) => nota(a) - nota(b) || compararTexto(a.nome, b.nome))
      .slice(0, 60)
  }, [todos, q, cat])

  const total = somaMacros(...cesta.map(i => macrosDaLinha(i.linha)))
  const lancaveis = cesta.filter(i => i.linha.tipo === 'rapido' || i.linha.qtd > 0)

  function adicionar(a: Alimento) {
    vibrar()
    setCesta(c => {
      const i = c.findIndex(x => x.linha.tipo === 'alimento' && x.linha.alimento.id === a.id)
      if (i < 0) return [...c, { key: novaChave(), linha: linhaPadrao(a) }]
      // o mesmo alimento de novo soma na linha que ja existe, em vez de repetir
      return c.map((x, j) => j === i && x.linha.tipo === 'alimento'
        ? { ...x, linha: { ...x.linha, qtd: x.linha.qtd + (x.linha.medida === 'g' || x.linha.medida === 'ml' ? 50 : 1) } }
        : x)
    })
  }

  function trocarLinha(key: string, f: (l: Extract<LinhaLancamento, { tipo: 'alimento' }>) => LinhaLancamento) {
    setCesta(c => c.map(x => x.key === key && x.linha.tipo === 'alimento' ? { ...x, linha: f(x.linha) } : x))
  }

  function usarCombo(c: ComboFrequente) {
    vibrar()
    const novos: Item[] = c.itens.map(it => {
      const al = it.alimentoId === ALIMENTO_RAPIDO ? undefined : mapa.get(it.alimentoId)
      const linha: LinhaLancamento = al
        ? { tipo: 'alimento', alimento: al, qtd: it.qtd, medida: it.medida }
        // o alimento saiu do catalogo: vale o que foi gravado na epoca
        : { tipo: 'rapido', nome: it.nome, kcal: Math.max(1, Math.round(it.kcal)), prot: it.prot, carb: it.carb, gord: it.gord }
      return { key: novaChave(), linha }
    })
    setCesta(c0 => [...c0, ...novos])
  }

  function adicionarRapido() {
    if (!rapido) return
    const kcal = Math.min(numero(rapido.kcal), MAX_KCAL_RAPIDO)
    if (kcal <= 0) return
    const linha: LinhaLancamento = {
      tipo: 'rapido', nome: rapido.nome.trim() || 'Só as calorias', kcal,
      prot: numero(rapido.prot), carb: numero(rapido.carb), gord: numero(rapido.gord),
    }
    vibrar()
    setCesta(c => [...c, { key: novaChave(), linha }])
    setRapido(null)
  }

  async function lancar() {
    if (travado.current || !lancaveis.length) return
    travado.current = true
    setLancando(true)
    try {
      const destino: DestinoLancamento = noLugar ? { tipo: 'lugar', refeicao: noLugar } : { tipo: 'extra' }
      const linhas = lancaveis.map(i => i.linha)
      const r = await lancarLinhas(data, linhas, destino, hora || undefined)
      if (!r.registros.length) return
      const primeira = linhas[0]
      const nome = (primeira.tipo === 'alimento' ? primeira.alimento.nome : primeira.nome)
        + (linhas.length > 1 ? ` + ${linhas.length - 1}` : '')
      const soma = somaMacros(...linhas.map(macrosDaLinha))
      onLancado(r, destino, { kcal: soma.kcal, prot: soma.prot, carb: soma.carb, gord: soma.gord }, nome)
      fechar()
    } finally {
      travado.current = false
      setLancando(false)
    }
  }

  const mostraLista = !!q || !!cat

  return (
    <Sheet aberto fechar={fechar} titulo="Comi outra coisa" alto>
      <div className="sticky -top-4 -mx-5 px-5 pt-1 pb-3 bg-bg-soft z-10">
        <Input ref={refBusca} value={busca} onChange={e => setBusca(e.target.value)} type="search"
          placeholder="O que você comeu? açaí, pizza, chope..." aria-label="Buscar o que você comeu" />
        <div className="flex gap-1.5 overflow-x-auto -mx-5 px-5 pt-2.5 pb-0.5">
          {CATEGORIAS_FORA.map(c => (
            <Chip key={c} ativo={cat === c} onClick={() => setCat(cat === c ? null : c)}>{c}</Chip>
          ))}
        </div>
      </div>

      {cesta.length > 0 && (
        <section aria-label="O que vai ser lançado" className="mb-4">
          <div className="space-y-2">
            {cesta.map(({ key, linha }) => {
              const m = macrosDaLinha(linha)
              const bate = linha.tipo === 'alimento' ? conflitos(linha.alimento.id, evitar) : []
              return (
                <div key={key} className="rounded-xl bg-surface border border-line/60 p-3">
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-[13.5px] font-semibold truncate">
                        {linha.tipo === 'alimento' ? linha.alimento.nome : linha.nome}
                      </p>
                      {linha.tipo === 'rapido' && (
                        <p className="text-[11px] text-muted">só as calorias</p>
                      )}
                      {bate.length > 0 && (
                        <p className="text-[11px] font-semibold text-warn mt-0.5 flex items-center gap-1">
                          <Icone nome="alerta" tamanho={10} />{textoConflito(bate)}
                        </p>
                      )}
                    </div>
                    <p className="text-[13px] font-bold tabular-nums text-accent shrink-0 pt-0.5">
                      {n0(m.kcal)} <span className="text-[11px] font-medium text-muted">kcal</span>
                    </p>
                    <button onClick={() => setCesta(c => c.filter(x => x.key !== key))}
                      aria-label={`Tirar ${linha.tipo === 'alimento' ? linha.alimento.nome : linha.nome}`}
                      className="toque w-8 h-8 -mr-1.5 -mt-1 shrink-0 rounded-lg flex items-center justify-center text-muted active:bg-surface-2">
                      <Icone nome="x" tamanho={15} />
                    </button>
                  </div>
                  {linha.tipo === 'alimento' && (
                    <div className="flex items-center gap-2 mt-2">
                      <div className="w-[132px] shrink-0">
                        <Stepper valor={linha.qtd} passo={passoDe(linha.medida)} max={5000}
                          setValor={v => trocarLinha(key, l => ({ ...l, qtd: v }))} />
                      </div>
                      <Select aria-label="Medida" value={linha.medida} className="flex-1 min-w-0 !h-11 !text-[13px]"
                        onChange={e => {
                          const md = e.target.value
                          trocarLinha(key, l => ({ ...l, medida: md, qtd: md === 'g' || md === 'ml' ? 100 : 1 }))
                        }}>
                        <option value={linha.alimento.unidadeBase}>{linha.alimento.unidadeBase}</option>
                        {linha.alimento.medidas.map(md => (
                          <option key={md.nome} value={md.nome}>
                            {nomeMedida(linha.alimento, md.nome)}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <p className="text-[11.5px] text-muted px-1 mt-2 tabular-nums">
            {n0(total.kcal)} kcal · P {n1(total.prot)} · C {n1(total.carb)} · G {n1(total.gord)}
          </p>
        </section>
      )}

      {!mostraLista && combos.length > 0 && (
        <section className="mb-4" aria-label="De sempre">
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">De sempre</h4>
          <div className="space-y-1.5">
            {combos.map(c => (
              <button key={c.chave} onClick={() => usarCombo(c)}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60 text-left active:bg-surface-2">
                <span className="w-9 h-9 shrink-0 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
                  <Icone nome="mais" tamanho={16} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] font-semibold truncate">{c.nome}</span>
                  <span className="block text-[11px] text-muted">
                    {n0(c.kcal)} kcal{c.vezes > 1 ? ` · ${c.vezes}x nos últimos 60 dias` : ''}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!mostraLista && (
        <section className="mb-4" aria-label="Sugestões de busca">
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">Comece por aqui</h4>
          <div className="flex flex-wrap gap-1.5">
            {SUGESTOES.map(s => <Chip key={s} onClick={() => setBusca(s)}>{s}</Chip>)}
          </div>
        </section>
      )}

      {mostraLista && (
        lista.length === 0 ? (
          <p className="text-center text-[13px] text-muted py-6">
            Nada com esse nome. Se você sabe quanto foi, use <b>Só sei as calorias</b> abaixo.
          </p>
        ) : (
          <div className="space-y-1.5 mb-4">
            {lista.map(a => {
              const p = a.medidas[0]
              const gramas = p ? p.gramas : 100
              const kcal = macrosDe(a, gramas).kcal
              return (
                <button key={a.id} onClick={() => adicionar(a)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60 text-left active:bg-surface-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13.5px] font-semibold truncate">{a.nome}</span>
                    <span className="block text-[11px] text-muted truncate">
                      {p ? `${p.nome} (${n0(p.gramas)} ${a.unidadeBase})` : `100 ${a.unidadeBase}`}
                      {' · '}{n0(kcal)} kcal
                    </span>
                  </span>
                  <span className="shrink-0 w-8 h-8 rounded-lg bg-accent/10 text-accent flex items-center justify-center">
                    <Icone nome="mais" tamanho={15} />
                  </span>
                </button>
              )
            })}
          </div>
        )
      )}

      {/* so as calorias: o atalho de quem nao quer procurar nada */}
      <section className="mb-4" aria-label="Só sei as calorias">
        {rapido ? (
          <div className="rounded-xl bg-surface border border-line/60 p-3">
            <p className="text-[13px] font-bold mb-2">Só sei as calorias</p>
            <Input value={rapido.nome} onChange={e => setRapido({ ...rapido, nome: e.target.value })}
              placeholder="O que foi? (opcional)" aria-label="Nome" maxLength={60} className="mb-2" />
            <Input value={rapido.kcal} onChange={e => setRapido({ ...rapido, kcal: e.target.value })}
              placeholder="Quantas kcal, mais ou menos?" inputMode="decimal" aria-label="Calorias" className="mb-2" />
            <div className="grid grid-cols-3 gap-2 mb-3">
              <Input value={rapido.prot} onChange={e => setRapido({ ...rapido, prot: e.target.value })}
                placeholder="Prot g" inputMode="decimal" aria-label="Proteína em gramas" />
              <Input value={rapido.carb} onChange={e => setRapido({ ...rapido, carb: e.target.value })}
                placeholder="Carbo g" inputMode="decimal" aria-label="Carboidrato em gramas" />
              <Input value={rapido.gord} onChange={e => setRapido({ ...rapido, gord: e.target.value })}
                placeholder="Gord g" inputMode="decimal" aria-label="Gordura em gramas" />
            </div>
            <div className="flex gap-2">
              <Btn className="flex-1" onClick={() => setRapido(null)}>Cancelar</Btn>
              <Btn variant="primary" className="flex-1" onClick={adicionarRapido}
                disabled={numero(rapido.kcal) <= 0}>Adicionar</Btn>
            </div>
          </div>
        ) : (
          <button onClick={() => setRapido({ nome: '', kcal: '', prot: '', carb: '', gord: '' })}
            className="w-full h-11 rounded-xl border border-dashed border-line text-[13px] font-semibold text-muted active:bg-surface-2">
            Só sei as calorias
          </button>
        )}
      </section>

      <section className="mb-4" aria-label="Onde lançar">
        <h4 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">Isso foi</h4>
        <div className="flex gap-1.5 flex-wrap">
          <Chip ativo={!noLugar} onClick={() => setNoLugar(null)}>A mais, fora do plano</Chip>
          {refeicoes.length > 0 && (
            <Chip ativo={!!noLugar} onClick={() => setNoLugar(noLugar ?? refeicoes[0])}>No lugar de uma refeição</Chip>
          )}
        </div>
        {noLugar && (
          <div className="mt-2.5">
            <Select aria-label="Refeição que foi trocada" value={noLugar} onChange={e => setNoLugar(e.target.value)}>
              {refeicoes.map(r => <option key={r} value={r}>{r}</option>)}
            </Select>
            <p className="text-[11px] text-muted leading-relaxed mt-1.5 px-1">
              O que estava planejado pra {noLugar} fica de lado hoje. Nada do plano é apagado.
            </p>
          </div>
        )}
        <div className="flex items-center gap-2.5 mt-3">
          <span className="text-muted shrink-0"><Icone nome="relogio" tamanho={16} /></span>
          <label htmlFor="hora-outra-coisa" className="text-[12px] text-muted shrink-0">Que horas? (opcional)</label>
          <Input id="hora-outra-coisa" type="time" value={hora} onChange={e => setHora(e.target.value)}
            className="!w-32 ml-auto" />
        </div>
      </section>

      <div className="sticky -bottom-4 -mx-5 px-5 pt-3 pb-4 bg-bg-soft border-t border-line/50">
        <Btn variant="primary" size="lg" className="w-full" onClick={lancar}
          disabled={!lancaveis.length || lancando}>
          {lancaveis.length
            ? `Lançar ${lancaveis.length === 1 ? '1 item' : `${lancaveis.length} itens`} · ${n0(total.kcal)} kcal`
            : 'Escolha o que você comeu'}
        </Btn>
      </div>
    </Sheet>
  )
}
