import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ultimasSeries } from '../lib/acoes/acoes'
import { corGrupo, nomeGrupo } from '../db/catalogoExercicios'
import { Btn, Sheet, Campo, Input, Chip, Stepper } from './ui'
import { tempo } from '../lib/app/format'
import { useRedefinirQuando } from '../lib/app/useRedefinirQuando'
import { Icone } from './Icone'
import { ImagemExercicio } from './ImagemExercicio'
import type { InfoBloco } from '../lib/treino/superset'
import type { ItemRotina } from '../db/types'

const REPS_RAPIDAS = ['5', '6-8', '8-12', '10-12', '12-15', '15-20', '30s', '45s', '60s', 'até a falha']
const DESCANSOS = [30, 45, 60, 90, 120, 150, 180, 240]

/** O que o formulario guarda, sem campo vazio - pra comparar com o que esta gravado. */
const limpo = (i: ItemRotina) => JSON.stringify({
  ...i, cargaAlvo: i.cargaAlvo || undefined, obs: i.obs?.trim() || undefined,
})

/**
 * O formulario de UM exercicio da rotina (series, reps, carga, descanso, bi-set, observacao).
 * Serve a ficha em folha (celular) e ao painel ao lado da lista (tela larga) - ver `painel`.
 */
export function EditorItem({
  painel, indice, item, nomeEx, grupoEx, fechar, salvar, gravar, pendenteRef, remover, mover, trocar, podeSubir, podeDescer,
  bloco, podeJuntar, juntar, separar,
}: {
  /** No PC a ficha mora num painel ao lado da lista: nao fecha e grava sozinha. */
  painel: boolean
  indice: number | null
  item: ItemRotina | null
  nomeEx: string
  grupoEx?: string
  fechar: () => void
  salvar: (i: ItemRotina) => void
  /** Grava o exercicio (pelo id) sem fechar nada. So o painel usa. */
  gravar: (i: ItemRotina) => void
  /** Onde o painel deixa a funcao que grava o que ainda espera o autosave (pro teclado chamar antes de reordenar). */
  pendenteRef?: MutableRefObject<() => void>
  remover: () => void
  mover: (delta: number, emEdicao: ItemRotina) => void
  /** Abre a troca do exercicio, levando o que esta no formulario. */
  trocar: (emEdicao: ItemRotina) => void
  podeSubir: boolean
  podeDescer: boolean
  /** O bi-set/tri-set em que este exercicio esta, se estiver. */
  bloco?: InfoBloco
  /** Ha um exercicio seguinte que ainda nao esta no mesmo bloco. */
  podeJuntar: boolean
  juntar: (emEdicao: ItemRotina) => void
  separar: (emEdicao: ItemRotina) => void
}) {
  const [series, setSeries] = useState(3)
  const [reps, setReps] = useState('8-12')
  const [carga, setCarga] = useState(0)
  const [descanso, setDescanso] = useState(90)
  const [obs, setObs] = useState('')

  // a ficha e remontada pelo indice E pelo exercicio: trocar o exercicio mantem a posicao
  useRedefinirQuando([indice, item?.exercicioId], () => {
    if (!item) return
    setSeries(item.series); setReps(item.repsAlvo)
    setCarga(item.cargaAlvo ?? 0); setDescanso(item.descansoSeg); setObs(item.obs ?? '')
  })

  // o que foi feito da ultima vez: e com isso que se decide a carga alvo
  const anteriores = useLiveQuery(
    () => (item ? ultimasSeries(item.exercicioId) : Promise.resolve([])), [item?.exercicioId],
  ) ?? []

  const montar = (base: ItemRotina): ItemRotina => ({
    ...base, series, repsAlvo: reps.trim() || '8-12',
    cargaAlvo: carga || undefined, descansoSeg: descanso, obs: obs.trim() || undefined,
  })

  /*
   * PAINEL: sem botao Salvar, entao tudo que se digita tem que chegar ao banco.
   * Cada mudanca espera 600ms de calma e grava. E o que sobrou na espera e
   * gravado na hora quando a pessoa clica em OUTRO exercicio, sai da tela ou
   * fecha a aba - senao o gesto mais natural do PC (editar, clicar no proximo)
   * perderia o ultimo ajuste. O que vai pro banco e sempre o ItemRotina inteiro
   * do exercicio certo (`pendente` guarda o item, com o id dele), nunca "o que
   * esta no formulario agora" - que ja pode ser o do exercicio seguinte.
   */
  const pendente = useRef<ItemRotina | null>(null)
  const gravarRef = useRef(gravar)
  useEffect(() => { gravarRef.current = gravar })

  const descarregar = useCallback(() => {
    const p = pendente.current
    if (!p) return
    pendente.current = null
    gravarRef.current(p)
  }, [])

  useEffect(() => {
    if (!painel || !item) return
    const novo = montar(item)
    if (limpo(novo) === limpo(item)) { pendente.current = null; return }
    pendente.current = novo
    const t = setTimeout(descarregar, 600)
    return () => clearTimeout(t)
  }, [series, reps, carga, descanso, obs])   // eslint-disable-line react-hooks/exhaustive-deps

  // trocou de exercicio ou saiu da tela: grava o que ficou pendente (o cleanup roda antes do novo formulario carregar)
  useEffect(() => () => descarregar(), [item?.exercicioId, descarregar])
  useEffect(() => {
    window.addEventListener('pagehide', descarregar)
    return () => window.removeEventListener('pagehide', descarregar)
  }, [descarregar])
  useEffect(() => {
    if (!pendenteRef) return
    pendenteRef.current = descarregar
    return () => { pendenteRef.current = () => {} }
  }, [pendenteRef, descarregar])

  if (indice == null || !item) {
    return painel ? (
      <div className="cartao rounded-2xl border border-line/70 p-6 text-center text-[13px] text-muted leading-relaxed">
        Escolha um exercício da lista pra ajustar séries, repetições e carga.
      </div>
    ) : null
  }

  const doFormulario = (): ItemRotina => montar(item)
  // o formulario ja vai inteiro junto com a mudanca: nao deixa o autosave gravar de novo por cima
  const comFormulario = (fn: (i: ItemRotina) => void) => { pendente.current = null; fn(doFormulario()) }

  /**
   * Fechar (X, arrastar pra baixo, tocar fora) grava. Antes so o botao Salvar
   * gravava, e quem ajustava series e reps e fechava tocando fora perdia tudo
   * sem aviso - o mesmo gesto que fecha qualquer outra ficha do app.
   */
  const fecharGravando = () => {
    const atual = doFormulario()
    if (limpo(atual) !== limpo(item)) salvar(atual)
    else fechar()
  }

  const corpo = (
    <>
      <div className="flex items-center gap-2 mb-4 -mt-1">
        {grupoEx && (
          <p className="flex-1 min-w-0 text-[11.5px] font-semibold" style={{ color: corGrupo(grupoEx as never) }}>
            {nomeGrupo(grupoEx as never)}
          </p>
        )}
        <Btn size="sm" className="shrink-0 ml-auto" onClick={() => comFormulario(trocar)}>
          <Icone nome="trocar" tamanho={15} /> Trocar exercício
        </Btn>
      </div>

      {/* a ilustracao (inicio e fim do movimento) tira a duvida de "e esse mesmo?" sem sair da montagem; sem desenho, a caixa some */}
      <div className="mb-4 empty:hidden">
        <ImagemExercicio exercicioId={item.exercicioId} />
      </div>

      <Campo label="Séries">
        <Stepper valor={series} setValor={setSeries} min={1} max={20} largo />
      </Campo>

      <Campo label="Repetições alvo">
        <Input value={reps} onChange={e => setReps(e.target.value)} placeholder="8-12" />
        <div className="flex gap-1.5 flex-wrap mt-2">
          {REPS_RAPIDAS.map(r => (
            <Chip key={r} ativo={reps === r} onClick={() => setReps(r)}>{r}</Chip>
          ))}
        </div>
      </Campo>

      <Campo label="Carga alvo (kg)" hint="Opcional. Deixe 0 e o app usa a última carga que você fez.">
        <Stepper valor={carga} setValor={setCarga} passo={2.5} max={999} sufixo="kg" />
        {anteriores.length > 0 && anteriores.some(a => a.carga > 0) && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-[11.5px] text-muted">
            <span>Última vez: {anteriores.map(a => `${a.carga} x ${a.reps}`).join(' · ')}</span>
            {!carga && (
              <button type="button" onClick={() => setCarga(Math.max(...anteriores.map(a => a.carga)))}
                className="toque font-semibold text-accent">
                usar {Math.max(...anteriores.map(a => a.carga))} kg
              </button>
            )}
          </span>
        )}
      </Campo>

      <Campo label={`Descanso entre séries - ${tempo(descanso)}`}
        hint={bloco ? `No ${bloco.nome.toLowerCase()} o descanso vem depois de cada rodada, e vale o maior do bloco (${tempo(bloco.descansoSeg)}).` : undefined}>
        <div className="flex gap-1.5 flex-wrap mb-2">
          {DESCANSOS.map(d => (
            <Chip key={d} ativo={descanso === d} onClick={() => setDescanso(d)}>{tempo(d)}</Chip>
          ))}
        </div>
        <Stepper valor={descanso} setValor={setDescanso} passo={15} max={900} sufixo="seg" />
      </Campo>

      <Campo label="Posição no treino">
        <div className="flex gap-2">
          <Btn className="flex-1" disabled={!podeSubir} onClick={() => comFormulario(f => mover(-1, f))}>
            <Icone nome="chevron-cima" tamanho={16} traco={2.2} /> Subir
          </Btn>
          <Btn className="flex-1" disabled={!podeDescer} onClick={() => comFormulario(f => mover(1, f))}>
            <Icone nome="chevron-baixo" tamanho={16} traco={2.2} /> Descer
          </Btn>
        </div>
      </Campo>

      <Campo label="Bi-set e tri-set"
        hint="Exercícios feitos em sequência, sem descanso entre eles - o descanso vem depois da rodada toda.">
        {bloco && (
          <p className="text-[12.5px] mb-2">
            Está no <b>{bloco.nome} {bloco.letra}</b> ({bloco.posicao} de {bloco.total}).
          </p>
        )}
        <div className="flex gap-2">
          {/* no meio do bloco o seguinte ja faz parte: o botao so aparece onde ele tem o que fazer */}
          {(podeJuntar || !bloco) && (
            <Btn className="flex-1" disabled={!podeJuntar} onClick={() => comFormulario(juntar)}>
              {bloco ? 'Juntar o próximo' : 'Juntar com o próximo'}
            </Btn>
          )}
          {bloco &&<Btn className="flex-1" onClick={() => comFormulario(separar)}>Tirar do bloco</Btn>}
        </div>
      </Campo>

      <Campo label="Observação">
        <Input value={obs} onChange={e => setObs(e.target.value)} placeholder="Ex: pegada aberta, cadência 3-1-1" />
      </Campo>

      {painel ? (
        <p className="text-[11.5px] text-muted mt-1 mb-3 text-center">As mudanças são salvas sozinhas.</p>
      ) : (
        <Btn variant="primary" size="lg" className="w-full mt-2" onClick={() => salvar(doFormulario())}>
          Salvar
        </Btn>
      )}

      <Btn variant="danger" className="w-full mt-2" onClick={remover}>
        Tirar esse exercício do treino
      </Btn>
    </>
  )

  if (painel) {
    return (
      <div className="cartao rounded-2xl border border-line/70 p-5 max-h-[calc(100vh-96px)] overflow-y-auto">
        <h2 className="text-base font-bold mb-3 truncate">{nomeEx}</h2>
        {corpo}
      </div>
    )
  }
  return <Sheet aberto fechar={fecharGravando} titulo={nomeEx}>{corpo}</Sheet>
}
