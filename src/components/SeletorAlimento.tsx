import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useRedefinirQuando } from '../lib/app/useRedefinirQuando'
import { db } from '../db'
import { useAlimentos, usePerfil } from '../state/hooks'
import { CATEGORIAS_ALIMENTO } from '../db/categoriasAlimento'
import { casaBusca } from '../db/apelidos'
import { macrosDe, paraGramas } from '../lib/dieta/nutricao'
import { Sheet, Input, Chip, Btn, Campo, Stepper } from './ui'
import { useAutoFoco } from './useAutoFoco'
import { BotaoFavorito, Icone } from './Icone'
import { n0, n1, compararTexto, normalizar } from '../lib/app/format'
import type { Alimento, RegistroDieta } from '../db/types'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/dieta/restricoes'

/** Um `[]` novo a cada render fazia o useMemo de quem depende dele recalcular sempre. */
const SEM_REGISTROS: RegistroDieta[] = []

/** Passo 1: achar o alimento. */
export function SeletorAlimento({ aberto, fechar, onEscolher, titulo = 'Adicionar alimento' }: {
  aberto: boolean; fechar: () => void; onEscolher: (a: Alimento) => void; titulo?: string
}) {
  const todos = useAlimentos()
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState<string>('todos')
  const ref = useAutoFoco<HTMLInputElement>(aberto)
  const registrosRecentes = useLiveQuery(
    () => aberto ? db.dieta.orderBy('ts').reverse().limit(100).toArray() : Promise.resolve(SEM_REGISTROS),
    [aberto], SEM_REGISTROS,
  ) ?? SEM_REGISTROS
  const idsRecentes = useMemo(() => {
    const vistos = new Set<string>()
    const ids: string[] = []
    for (const r of registrosRecentes) {
      if (!vistos.has(r.alimentoId)) { vistos.add(r.alimentoId); ids.push(r.alimentoId) }
    }
    return ids
  }, [registrosRecentes])

  useRedefinirQuando([aberto], () => { if (!aberto) { setBusca(''); setCat('todos') } })

  const lista = useMemo(() => {
    const q = normalizar(busca.trim())
    const posRecentes = new Map<string, number>(idsRecentes.map((id, i) => [id, i] as const))
    return todos
      .filter(a => {
        if (cat === 'favoritos' && !a.favorito) return false
        if (cat === 'recentes' && !posRecentes.has(a.id)) return false
        if (cat !== 'todos' && cat !== 'favoritos' && cat !== 'recentes' && a.categoria !== cat) return false
        if (!q) return true
        return casaBusca(a, q)
      })
      .sort((a, b) => cat === 'recentes'
        ? (posRecentes.get(a.id) ?? Infinity) - (posRecentes.get(b.id) ?? Infinity)
        : compararTexto(a.nome, b.nome))
  }, [todos, busca, cat, idsRecentes])

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo={titulo} alto>
      <div className="sticky -top-4 -mx-5 px-5 pt-1 pb-3 bg-bg-soft z-10">
        <Input ref={ref} value={busca} onChange={e => setBusca(e.target.value)}
          placeholder="Buscar alimento ou marca..." className="mb-3" aria-label="Buscar alimento ou marca" />
        <div className="flex gap-1.5 overflow-x-auto -mx-5 px-5 pb-1">
          <Chip ativo={cat === 'todos'} onClick={() => setCat('todos')}>Todos</Chip>
          <Chip ativo={cat === 'favoritos'} onClick={() => setCat('favoritos')}>Favoritos</Chip>
          <Chip ativo={cat === 'recentes'} onClick={() => setCat('recentes')}>Recentes</Chip>
          {CATEGORIAS_ALIMENTO.map(c => (
            <Chip key={c} ativo={cat === c} onClick={() => setCat(c)}>{c}</Chip>
          ))}
        </div>
      </div>

      <p className="text-[11px] text-muted px-1 mb-2">
        {lista.length} {lista.length === 1 ? 'alimento' : 'alimentos'}
        {cat === 'recentes' ? ' usados recentemente' : ''}
      </p>

      {lista.length === 0 ? (
        <p className="text-center text-[13px] text-muted py-10">
          Nada encontrado. Cadastre em Dieta {'>'} Alimentos.
        </p>
      ) : (
        <div className="space-y-1.5">
          {lista.map(a => (
            <div key={a.id} className="flex items-center gap-2">
              <button onClick={() => onEscolher(a)}
                className="flex-1 min-w-0 flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60 text-left active:bg-surface-2">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-accent/10 text-accent flex items-center justify-center">
                  <Icone nome={iconeCategoria(a.categoria)} tamanho={18} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold truncate">{a.nome}</p>
                  <p className="text-[11px] text-muted truncate">
                    {a.marca ? `${a.marca} · ` : ''}{a.categoria}
                    {a.fonte?.startsWith('TACO') ? ' · TACO' : a.fonte?.startsWith('Média') ? ' · valor médio' : ''}
                  </p>
                  <p className="text-[11px] text-muted truncate">
                    {n0(a.kcal)} kcal - P {n1(a.prot)} - C {n1(a.carb)} - G {n1(a.gord)} / 100 {a.unidadeBase}
                  </p>
                </div>
              </button>
              <BotaoFavorito ativo={a.favorito} className="toque w-9 h-9 rounded-xl"
                onClick={() => db.alimentos.update(a.id, { favorito: !a.favorito, atualizadoEm: Date.now() })} />
            </div>
          ))}
        </div>
      )}
    </Sheet>
  )
}

function iconeCategoria(categoria: string) {
  if (categoria === 'Proteínas' || categoria === 'Molhos') return 'talheres'
  if (categoria === 'Carboidratos' || categoria === 'Pratos prontos' || categoria === 'Fast food e salgados') return 'prato'
  if (categoria === 'Suplementos') return 'faisca'
  if (categoria === 'Laticínios' || categoria === 'Bebidas' || categoria === 'Gorduras') return 'gota'
  if (categoria === 'Verduras e legumes' || categoria === 'Frutas' || categoria === 'Leguminosas') return 'folha'
  return 'prato'
}

/** Passo 2: dizer quanto. */
export function SheetQuantidade({ alimento, fechar, onConfirmar, qtdInicial, medidaInicial, textoBotao = 'Adicionar', onRemover, textoRemover = 'Remover', extra }: {
  alimento: Alimento | null
  fechar: () => void
  onConfirmar: (qtd: number, medida: string) => void
  qtdInicial?: number
  medidaInicial?: string
  textoBotao?: string
  /** Quando existe, a sheet ganha a acao de tirar o item de onde ele esta. */
  onRemover?: () => void
  textoRemover?: string
  /** Acao extra acima dos botoes - usada pra abrir os equivalentes. */
  extra?: ReactNode
}) {
  const [qtd, setQtd] = useState(100)
  const [medida, setMedida] = useState('g')

  useRedefinirQuando([alimento?.id], () => {
    if (!alimento) return
    if (medidaInicial) { setMedida(medidaInicial); setQtd(qtdInicial ?? 1); return }
    // abre ja na medida caseira mais util, se existir
    const primeira = alimento.medidas[0]
    if (primeira) { setMedida(primeira.nome); setQtd(1) }
    else { setMedida(alimento.unidadeBase); setQtd(100) }
  })

  if (!alimento) return null

  const gramas = paraGramas(alimento, qtd, medida)
  const m = macrosDe(alimento, gramas)
  const emGramas = medida === 'g' || medida === 'ml'

  return (
    <Sheet aberto fechar={fechar} titulo={alimento.nome}>
      <AvisoRestricaoAlimento alimentoId={alimento.id} />

      <Campo label="Medida">
        <div className="flex gap-1.5 flex-wrap">
          <Chip ativo={emGramas} onClick={() => { setMedida(alimento.unidadeBase); setQtd(100) }}>
            {alimento.unidadeBase}
          </Chip>
          {alimento.medidas.map(md => (
            <Chip key={md.nome} ativo={medida === md.nome}
              onClick={() => { setMedida(md.nome); setQtd(1) }}>
              {md.nome}
            </Chip>
          ))}
        </div>
      </Campo>

      <Campo label="Quantidade" hint={emGramas ? undefined : `${n0(gramas)} ${alimento.unidadeBase} no total`}>
        <Stepper valor={qtd} setValor={setQtd} largo
          passo={emGramas ? 10 : 0.5} max={5000}
          sufixo={emGramas ? alimento.unidadeBase : undefined} />
        {emGramas && (
          <div className="flex gap-1.5 flex-wrap mt-2">
            {[30, 50, 100, 150, 200, 250].map(v => (
              <Chip key={v} ativo={qtd === v} onClick={() => setQtd(v)}>{v}{alimento.unidadeBase}</Chip>
            ))}
          </div>
        )}
      </Campo>

      <div className="grid grid-cols-4 gap-2 my-4">
        <Bloco rotulo="kcal" valor={n0(m.kcal)} destaque />
        <Bloco rotulo="Prot" valor={n1(m.prot) + 'g'} />
        <Bloco rotulo="Carb" valor={n1(m.carb) + 'g'} />
        <Bloco rotulo="Gord" valor={n1(m.gord) + 'g'} />
      </div>

      {extra}

      <div className="flex gap-2">
        {onRemover && (
          <Btn variant="danger" size="lg" className="shrink-0 px-4"
            onClick={() => { onRemover(); fechar() }}>
            {textoRemover}
          </Btn>
        )}
        <Btn variant="primary" size="lg" className="flex-1"
          onClick={() => { onConfirmar(qtd, medida); fechar() }} disabled={qtd <= 0}>
          {textoBotao}
        </Btn>
      </div>
    </Sheet>
  )
}

function Bloco({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="rounded-xl bg-surface border border-line/60 p-2.5 text-center">
      <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">{rotulo}</p>
      <p className={`text-[15px] font-black tabular-nums mt-0.5 ${destaque ? 'text-accent' : ''}`}>{valor}</p>
    </div>
  )
}

/**
 * Aviso de restricao na hora de lancar o alimento - antes de confirmar, nao
 * depois. Fica aqui dentro de proposito: esta sheet e a porta por onde comida
 * entra no diario e no plano, entao uma implementacao so cobre as duas telas.
 *
 * Avisa, nao impede: quem marcou a restricao decide, e "comi assim mesmo"
 * continua sendo uma resposta valida.
 */
function AvisoRestricaoAlimento({ alimentoId }: { alimentoId: string }) {
  const evitar = restricoesDoPerfil(usePerfil())
  const bate = conflitos(alimentoId, evitar)
  if (!bate.length) return null
  return (
    <div className="flex items-start gap-2.5 mb-4 p-3 rounded-xl bg-warn/10 border border-warn/30">
      <span className="text-warn shrink-0 mt-0.5"><Icone nome="alerta" tamanho={16} /></span>
      <p className="text-[12px] leading-relaxed text-txt/85">
        <b className="text-warn">Este {textoConflito(bate)}</b> - você marcou pra evitar
        em Configurações {'>'} Saúde. Dá pra lançar assim mesmo, ou voltar e escolher outro.
      </p>
    </div>
  )
}
