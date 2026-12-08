import { useMemo, useState } from 'react'
import { useTelaLarga } from '../lib/app/telaLarga'
import { db, uid, apagarLinha, restaurarLinhas } from '../db'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/dieta/restricoes'
import { useAlimentos, usePerfil } from '../state/hooks'
import { CATEGORIAS_ALIMENTO } from '../db/categoriasAlimento'
import { casaBusca } from '../db/apelidos'
import { Cabecalho } from '../components/Cabecalho'
import { SheetPrato } from '../components/SheetPrato'
import { Btn, Input, Chip, Sheet, Campo, Select, Confirmar, Card } from '../components/ui'
import { BotaoFavorito, Icone } from '../components/Icone'
import { useUI } from '../state/ui'
import { n0, n1, mesmoTexto, compararTexto, normalizar } from '../lib/app/format'
import type { Alimento, Medida } from '../db/types'
import { useGestos } from '../lib/app/ponteiro'

export default function Alimentos() {
  const g = useGestos()
  const todos = useAlimentos()
  const evitar = restricoesDoPerfil(usePerfil())
  const { toast } = useUI()
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState('todos')
  const [editar, setEditar] = useState<Alimento | 'novo' | null>(null)
  const [apagar, setApagar] = useState<string | null>(null)
  /** Prato: 'novo' monta um, ou o prato (alimento com composicao) que esta sendo editado. */
  const [prato, setPrato] = useState<Alimento | 'novo' | null>(null)
  const larga = useTelaLarga()

  const abrir = (a: Alimento) => (a.composicao ? setPrato(a) : setEditar(a))

  const lista = useMemo(() => {
    const q = normalizar(busca.trim())
    return todos
      .filter(a => {
        if (cat === 'favoritos' && !a.favorito) return false
        if (cat === 'meus' && !a.custom) return false
        // mesmoTexto: alimento que VOCE criou antes do catalogo ganhar acento
        // ficou gravado como "Laticinios" e nao casaria com a aba "Laticínios"
        if (cat !== 'todos' && cat !== 'favoritos' && cat !== 'meus'
          && !mesmoTexto(a.categoria, cat)) return false
        if (!q) return true
        return casaBusca(a, q)
      })
      .sort((a, b) => compararTexto(a.nome, b.nome))
  }, [todos, busca, cat])

  return (
    <div>
      <Cabecalho titulo="Alimentos" sub={`${todos.length} cadastrados`} voltarPara="/dieta"
        acao={
          <div className="flex gap-1.5">
            <Btn size="sm" onClick={() => setPrato('novo')}>+ Prato</Btn>
            <Btn size="sm" variant="primary" onClick={() => setEditar('novo')}>+ Criar</Btn>
          </div>
        } />

      <div className="px-4 pt-3">
        <Input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nome ou marca..." aria-label="Buscar alimento ou marca" type="search" className="mb-3 lg:max-w-[420px]" />
        <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-3 lg:flex-wrap lg:overflow-visible lg:mx-0 lg:px-0">
          <Chip ativo={cat === 'todos'} onClick={() => setCat('todos')}>Todos</Chip>
          <Chip ativo={cat === 'favoritos'} onClick={() => setCat('favoritos')}>Favoritos</Chip>
          <Chip ativo={cat === 'meus'} onClick={() => setCat('meus')}>Meus</Chip>
          {CATEGORIAS_ALIMENTO.map(c => (
            <Chip key={c} ativo={cat === c} onClick={() => setCat(c)}>{c}</Chip>
          ))}
        </div>

        <p className="text-[11.5px] text-muted mb-3 px-1">
          Valores por 100 g (ou 100 ml). {g.Toque} para editar ou ver as medidas caseiras.
        </p>

        {/* No PC e uma tabela: da pra comparar as calorias e os macros de varios alimentos de
            uma vez, o que numa fila de cartoes estreitos nao dava. */}
        {larga ? (
          <div className="cartao rounded-2xl border border-line/60 overflow-hidden mb-4">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-muted text-left border-b border-line/50">
                  <th className="font-bold px-4 py-2.5">Alimento</th>
                  <th className="font-bold px-3 py-2.5">Categoria</th>
                  <th className="font-bold px-3 py-2.5 text-right">kcal</th>
                  <th className="font-bold px-3 py-2.5 text-right">Prot</th>
                  <th className="font-bold px-3 py-2.5 text-right">Carb</th>
                  <th className="font-bold px-3 py-2.5 text-right">Gord</th>
                  <th className="w-12"><span className="sr-only">Favorito</span></th>
                </tr>
              </thead>
              <tbody>
                {lista.map(a => {
                  const bate = conflitos(a.id, evitar)
                  return (
                    <tr key={a.id} onClick={() => abrir(a)}
                      className="border-b border-line/30 last:border-0 cursor-pointer hover:bg-surface-2 transition-colors">
                      <td className="px-4 py-2 max-w-[340px]">
                        <button onClick={e => { e.stopPropagation(); abrir(a) }}
                          className="block max-w-full text-left font-semibold truncate">
                          {a.nome}
                          {a.custom && <span className="text-[11px] text-accent font-bold ml-1.5">MEU</span>}
                        </button>
                        {a.marca && <p className="text-[11px] text-muted mt-0.5 truncate">{a.marca}</p>}
                        {bate.length > 0 && (
                          <p className="text-[11px] font-semibold text-warn mt-0.5 truncate">{textoConflito(bate)}</p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-muted whitespace-nowrap">{a.categoria}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{n0(a.kcal)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{n1(a.prot)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{n1(a.carb)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted">{n1(a.gord)}</td>
                      <td className="px-1 py-0.5 text-center" onClick={e => e.stopPropagation()}>
                        <BotaoFavorito ativo={a.favorito} className="toque w-10 h-10 rounded-xl"
                          onClick={() => db.alimentos.update(a.id, { favorito: !a.favorito, atualizadoEm: Date.now() })} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {lista.length === 0 && (
              <p className="text-center text-[13px] text-muted py-10">Nada encontrado.</p>
            )}
          </div>
        ) : (
        <div className="space-y-1.5 pb-4">
          {lista.map(a => (
            <div key={a.id} className="flex items-center gap-2">
              <button onClick={() => abrir(a)}
                className="flex-1 min-w-0 flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60 text-left active:bg-surface-2">
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold truncate">
                    {a.nome}
                    {a.custom && <span className="text-[11px] text-accent font-bold ml-1.5">MEU</span>}
                  </p>
                  {a.marca && <p className="text-[11px] text-muted truncate">{a.marca}</p>}
                  <p className="text-[11px] text-muted truncate">
                    {n0(a.kcal)} kcal - P {n1(a.prot)} C {n1(a.carb)} G {n1(a.gord)}
                  </p>
                  {(() => {
                    const bate = conflitos(a.id, evitar)
                    if (!bate.length) return null
                    return (
                      <p className="text-[11px] font-semibold text-warn mt-0.5 truncate">
                        {textoConflito(bate)}
                      </p>
                    )
                  })()}
                </div>
              </button>
              <BotaoFavorito ativo={a.favorito} className="toque w-10 h-10 rounded-xl"
                onClick={() => db.alimentos.update(a.id, { favorito: !a.favorito, atualizadoEm: Date.now() })} />
            </div>
          ))}
          {lista.length === 0 && (
            <p className="text-center text-[13px] text-muted py-10">Nada encontrado.</p>
          )}
        </div>
        )}
      </div>

      <SheetPrato aberto={!!prato} fechar={() => setPrato(null)} base={prato === 'novo' ? null : prato}
        onSalvo={n => toast(`${n} salvo`, 'ok')} />

      <EditorAlimento alvo={editar} fechar={() => setEditar(null)}
        onApagar={id => { setEditar(null); setApagar(id) }}
        onSalvo={n => toast(`${n} salvo`, 'ok')} />

      <Confirmar aberto={!!apagar} perigo titulo="Apagar alimento?"
        texto="O nome e os nutrientes dos registros já feitos ficam guardados no histórico."
        onNao={() => setApagar(null)}
        onSim={async () => {
          const antes = await db.alimentos.get(apagar!)
          await apagarLinha('alimentos', apagar!)
          setApagar(null)
          if (antes) toast(`${antes.nome} apagado`, 'ok', undefined, {
            rotulo: 'Desfazer', fazer: () => { restaurarLinhas('alimentos', [antes]) },
          })
        }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function EditorAlimento({ alvo, fechar, onSalvo, onApagar }: {
  alvo: Alimento | 'novo' | null
  fechar: () => void
  onSalvo: (nome: string) => void
  onApagar: (id: string) => void
}) {
  const { toast } = useUI()
  const novo = alvo === 'novo'
  const base = novo || !alvo ? null : alvo

  const [f, setF] = useState({
    nome: '', marca: '', categoria: 'Proteínas', kcal: 0, prot: 0, carb: 0, gord: 0, fibra: 0,
    sodio: null as number | null,
    unidadeBase: 'g' as 'g' | 'ml',
  })
  const [medidas, setMedidas] = useState<Medida[]>([])
  const [chaveAberta, setChaveAberta] = useState<string | null>(null)

  // recarrega o formulario quando muda o alvo
  const chave = novo ? 'novo' : base?.id ?? ''
  if (chave !== chaveAberta) {
    setChaveAberta(chave)
    if (base) {
      setF({
        nome: base.nome, marca: base.marca ?? '', categoria: base.categoria,
        kcal: base.kcal, prot: base.prot, carb: base.carb, gord: base.gord,
        fibra: base.fibra ?? 0, sodio: base.sodio ?? null, unidadeBase: base.unidadeBase,
      })
      setMedidas(base.medidas)
    } else {
      setF({ nome: '', marca: '', categoria: 'Proteínas', kcal: 0, prot: 0, carb: 0, gord: 0, fibra: 0, sodio: null, unidadeBase: 'g' })
      setMedidas([])
    }
  }

  if (!alvo) return null

  const kcalCalculada = f.prot * 4 + f.carb * 4 + f.gord * 9
  const divergencia = f.kcal > 0 && Math.abs(kcalCalculada - f.kcal) > Math.max(25, f.kcal * 0.15)

  async function salvar() {
    if (!f.nome.trim()) return toast('Da um nome pro alimento', 'erro')
    const nutrientes = [f.kcal, f.prot, f.carb, f.gord, f.fibra]
    if (nutrientes.some(n => !Number.isFinite(n) || n < 0 || n > 1000)) {
      return toast('Use valores de 0 a 1000 por 100 g/ml', 'erro')
    }
    if (f.sodio != null && (!Number.isFinite(f.sodio) || f.sodio < 0 || f.sodio > 100000)) {
      return toast('Confira o valor de sódio por 100 g/ml', 'erro')
    }
    const id = base?.id ?? 'usr_' + uid()
    const kcalSalva = f.kcal || Math.round(kcalCalculada)
    const mesmaReferencia = !!base && base.nome === f.nome.trim()
      && (base.marca ?? '') === f.marca.trim()
      && base.unidadeBase === f.unidadeBase
      && base.kcal === kcalSalva && base.prot === f.prot && base.carb === f.carb
      && base.gord === f.gord && (base.fibra ?? 0) === f.fibra
      && (base.sodio ?? null) === f.sodio
    const sodio = typeof f.sodio === 'number' && Number.isFinite(f.sodio) && f.sodio >= 0
      ? f.sodio : undefined
    await db.alimentos.put({
      id,
      nome: f.nome.trim(),
      marca: f.marca.trim() || undefined,
      categoria: f.categoria,
      kcal: kcalSalva,
      prot: f.prot, carb: f.carb, gord: f.gord, fibra: f.fibra || undefined,
      sodio,
      fonte: mesmaReferencia ? base?.fonte : undefined,
      unidadeBase: f.unidadeBase,
      medidas: medidas.filter(m => m.nome.trim() && m.gramas > 0),
      custom: base?.custom ?? true,
      favorito: base?.favorito,
      atualizadoEm: Date.now(),
    })
    onSalvo(f.nome.trim())
    fechar()
  }

  const num = (k: keyof typeof f) => ({
    type: 'number' as const, inputMode: 'decimal' as const, min: 0, max: 1000, step: 'any',
    value: (f[k] as number) === 0 ? '' : String(f[k]),
    placeholder: '0',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setF(v => ({ ...v, [k]: Number(e.target.value || 0) })),
  })

  return (
    <Sheet aberto fechar={fechar} titulo={novo ? 'Novo alimento' : f.nome} alto>
      <Campo label="Nome">
        <Input value={f.nome} onChange={e => setF(v => ({ ...v, nome: e.target.value }))} autoFocus={novo} />
      </Campo>

      <Campo label="Marca (opcional)" hint="Útil para encontrar alimentos embalados e conferir o rótulo.">
        <Input value={f.marca} onChange={e => setF(v => ({ ...v, marca: e.target.value }))} maxLength={80} />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        <Campo label="Categoria">
          <Select value={f.categoria} onChange={e => setF(v => ({ ...v, categoria: e.target.value }))}>
            {CATEGORIAS_ALIMENTO.map(c => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Campo>
        <Campo label="Base">
          <Select value={f.unidadeBase}
            onChange={e => setF(v => ({ ...v, unidadeBase: e.target.value as 'g' | 'ml' }))}>
            <option value="g">por 100 g</option>
            <option value="ml">por 100 ml</option>
          </Select>
        </Campo>
      </div>

      <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 mt-1">
        Por 100 {f.unidadeBase}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Calorias (kcal)"><Input {...num('kcal')} /></Campo>
        <Campo label="Proteína (g)"><Input {...num('prot')} /></Campo>
        <Campo label="Carboidrato total (g)"><Input {...num('carb')} /></Campo>
        <Campo label="Gordura (g)"><Input {...num('gord')} /></Campo>
        <Campo label="Fibra (g)"><Input {...num('fibra')} /></Campo>
        <Campo label="Sódio (mg)"><Input type="number" inputMode="decimal" min="0" max="100000" step="0.1"
          value={f.sodio == null ? '' : String(f.sodio)} placeholder="Não informado"
          onChange={e => setF(v => ({ ...v, sodio: e.target.value === '' ? null : Number(e.target.value) }))} /></Campo>
      </div>
      <p className="text-[11px] text-muted -mt-1 mb-3">
        Sódio opcional por 100 {f.unidadeBase}. Para produto embalado, prefira o rótulo da marca.
      </p>

      {base?.fonte?.startsWith('TACO') ? (
        <a href="https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf"
          target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] text-accent mb-3">
          Fonte dos valores: {base.fonte} <Icone nome="link-externo" tamanho={12} />
        </a>
      ) : base?.fonte ? (
        // valor médio (ou fonte escrita por quem compartilhou o alimento): sem link, que
        // levaria à TACO, e os números não vêm dela
        <p className="text-[11px] text-muted mb-3">Fonte dos valores: {base.fonte}</p>
      ) : base && (
        <p className="text-[11px] text-muted mb-3">
          A fonte específica desta composição não está registrada. Para alimentos embalados, confira os valores da marca.
        </p>
      )}

      {divergencia && (
        <Card className="p-3 mb-4 border-warn/30">
          <p className="text-[12px] text-warn leading-relaxed">
            Pelos macros, deveria dar ~{n0(kcalCalculada)} kcal. Confira o rotulo.
          </p>
        </Card>
      )}
      {f.kcal === 0 && kcalCalculada > 0 && (
        <p className="text-[11.5px] text-muted mb-4">
          Deixe as calorias em 0 e eu calculo pelos macros ({n0(kcalCalculada)} kcal).
        </p>
      )}

      {/* -------- medidas caseiras -------- */}
      <div className="flex items-center justify-between mb-2 mt-2">
        <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Medidas caseiras</p>
        <button onClick={() => setMedidas(m => [...m, { nome: '', gramas: 0 }])}
          className="toque text-[12px] font-semibold text-accent">+ Adicionar</button>
      </div>
      <p className="text-[11px] text-muted mb-3 leading-relaxed">
        Ex: "colher de sopa" = 25 g. Assim você registra sem pesar tudo.
      </p>

      <div className="space-y-2 mb-4">
        {medidas.map((m, i) => (
          <div key={i} className="flex gap-2">
            <Input className="flex-1" value={m.nome} placeholder="colher de sopa"
              onChange={e => setMedidas(v => v.map((x, k) => k === i ? { ...x, nome: e.target.value } : x))} />
            <Input className="w-24" type="number" inputMode="decimal"
              value={m.gramas === 0 ? '' : m.gramas} placeholder={f.unidadeBase}
              onChange={e => setMedidas(v => v.map((x, k) => k === i ? { ...x, gramas: Number(e.target.value || 0) } : x))} />
            <button onClick={() => setMedidas(v => v.filter((_, k) => k !== i))}
              aria-label="Remover medida"
              className="w-11 h-11 shrink-0 flex items-center justify-center text-muted active:text-bad">
              <Icone nome="lixeira" tamanho={16} />
            </button>
          </div>
        ))}
        {medidas.length === 0 && (
          <p className="text-[12px] text-muted/80 text-center py-3">Nenhuma medida cadastrada.</p>
        )}
      </div>

      <Btn variant="primary" size="lg" className="w-full mb-2" onClick={salvar}>Salvar</Btn>
      {base?.custom && (
        <Btn variant="danger" className="w-full" onClick={() => onApagar(base.id)}>Apagar alimento</Btn>
      )}
      {base && !base.custom && (
        <p className="text-[11.5px] text-muted text-center leading-relaxed">
          Esse é um alimento do catálogo. Suas edições valem, mas ele volta ao original se o catálogo for atualizado.
        </p>
      )}
    </Sheet>
  )
}
