import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { useMapaExercicios, useRotinas } from '../state/hooks'
import { iniciarSessao, definirDias, ultimasSeries } from '../lib/acoes'
import { corGrupo, nomeGrupo } from '../db/seedExercicios'
import { Cabecalho } from '../components/Cabecalho'
import { Seletor } from '../components/SeletorExercicio'
import { TrocarExercicio } from '../components/Variacoes'
import { Card, Btn, Vazio, Sheet, Campo, Input, Textarea, Chip, Stepper, Confirmar } from '../components/ui'
import { useUI, vibrar } from '../state/ui'
import { diaCurto, tempo, pl } from '../lib/format'
import { Icone } from '../components/Icone'
import { duracaoEstimada } from '../lib/treino'
import { useTelaLarga } from '../lib/telaLarga'
import { useMouse, gestosDe } from '../lib/ponteiro'
import { atalhoDoEditor, ONDE_O_TECLADO_NAO_E_ATALHO } from '../lib/atalhos'
import type { Exercicio, GrupoMuscular, ItemRotina } from '../db/types'

const CORES = ['#c96a4a', '#5a8cbf', '#4fa385', '#c9a049', '#9b7fc7', '#c25f70', '#4f9aad', '#8ba055']

/**
 * Configuracao de um exercicio recem-adicionado. Copia series, reps e descanso
 * do ultimo da rotina - quem monta um treino de 4x6-8 nao quer corrigir cada
 * exercicio novo de 3x8-12 pra 4x6-8. Cardio nao segue o padrao da musculacao
 * (nem serve de modelo pra ela).
 */
function itemNovo(ex: Exercicio, ultimo?: ItemRotina): ItemRotina {
  if (ex.grupo === 'cardio') return { exercicioId: ex.id, series: 1, repsAlvo: '20min', descansoSeg: 0 }
  const modelo = ultimo && !/min/i.test(ultimo.repsAlvo) && ultimo.descansoSeg > 0 ? ultimo : undefined
  return {
    exercicioId: ex.id,
    series: modelo?.series ?? 3,
    repsAlvo: modelo?.repsAlvo ?? '8-12',
    descansoSeg: modelo?.descansoSeg ?? 90,
  }
}

export default function EditorRotina() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { toast } = useUI()
  // `?? null` separa "carregando" de "não existe" - ver DetalheSessao
  const rotina = useLiveQuery(() => db.rotinas.get(id).then(r => r ?? null), [id])
  const mapaEx = useMapaExercicios()
  const ativas = useRotinas()
  // no PC a ficha do exercicio e um painel fixo ao lado da lista; no celular, uma janela
  const larga = useTelaLarga()
  // quem usa mouse tem atalhos de teclado no editor (e a legenda deles) e le "clique", nao "toque"
  const mouse = useMouse()
  const g = gestosDe(mouse)

  const [seletor, setSeletor] = useState(false)
  const [editando, setEditando] = useState<number | null>(null)
  // troca do exercicio de uma posicao, guardando o que estava no formulario
  const [troca, setTroca] = useState<{ indice: number; item: ItemRotina; catalogo: boolean } | null>(null)
  const [config, setConfig] = useState(false)
  const [apagarIdx, setApagarIdx] = useState<number | null>(null)

  // ordem local dos exercicios: espelha rotina.itens, exceto durante um arrasto em andamento
  const [ordem, setOrdem] = useState<ItemRotina[]>([])
  const [arrastoId, setArrastoId] = useState<string | null>(null)
  const [arrastoTop, setArrastoTop] = useState(0)
  const [arrastoRect, setArrastoRect] = useState<{ left: number; width: number } | null>(null)
  const cardRefs = useRef<Record<string, HTMLElement | null>>({})
  const dragInfo = useRef<{ pointerId: number; grabOffsetY: number; height: number } | null>(null)
  const handlersRef = useRef<{
    mover: (e: { pointerId: number; clientY: number }) => void
    soltar: () => void
    cancelar: () => void
  }>({ mover: () => {}, soltar: () => {}, cancelar: () => {} })

  // O painel entrega aqui o que sabe gravar: o que foi mexido e ainda espera os 600ms do autosave.
  const gravarPendente = useRef<() => void>(() => {})
  // O teclado e escutado uma vez; quem decide o que a tecla faz le o render de agora por esta ref.
  const aoTeclar = useRef<(e: KeyboardEvent) => void>(() => {})
  // Subiu/desceu pelo teclado: a selecao so acompanha o exercicio quando a lista gravada ja mostra a ordem nova.
  const seguir = useRef<{ id: string; indice: number } | null>(null)
  // Escolheu pelo teclado: a lista rola ate o exercicio escolhido aparecer inteiro.
  const rolarPara = useRef<string | null>(null)

  // rascunho do cabecalho (nome/cor/dias)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [cor, setCor] = useState(CORES[0])
  const [dias, setDias] = useState<number[]>([])

  useEffect(() => {
    if (!rotina) return
    setNome(rotina.nome); setCor(rotina.cor)
    setDias(rotina.dias ?? []); setDescricao(rotina.descricao ?? '')
  }, [rotina?.id])

  useEffect(() => {
    if (!dragInfo.current) setOrdem(rotina?.itens ?? [])
  }, [rotina?.itens])

  /**
   * Enquanto arrasta, os eventos ficam no window - nao no botao. Reordenar a
   * lista move o no do botao no DOM, o navegador solta o pointer capture e o
   * pointerup nunca chegaria nele: o arrasto travava com a copia flutuante presa
   * na tela. No window isso nao acontece, e o cleanup garante que sempre solta.
   */
  useEffect(() => {
    if (!arrastoId) return
    const mover = (e: PointerEvent) => handlersRef.current.mover(e)
    const soltar = () => handlersRef.current.soltar()
    const cancelar = () => handlersRef.current.cancelar()
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', cancelar)
    return () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', cancelar)
    }
  }, [arrastoId])

  useEffect(() => {
    if (!larga) return
    const ouvir = (e: KeyboardEvent) => aoTeclar.current(e)
    window.addEventListener('keydown', ouvir)
    return () => window.removeEventListener('keydown', ouvir)
  }, [larga])

  // Layout effect: entre a lista nova chegar e a selecao acompanhar nao pode caber um render, senao
  // uma tecla repetida (Alt+seta segurada) moveria o vizinho em vez do exercicio escolhido.
  useLayoutEffect(() => {
    const alvo = seguir.current
    if (!alvo || !rotina) return
    const k = rotina.itens.findIndex(i => i.exercicioId === alvo.id)
    if (k === -1) seguir.current = null
    else if (k === alvo.indice) { seguir.current = null; setEditando(k) }
  }, [rotina?.itens])   // eslint-disable-line react-hooks/exhaustive-deps

  // o treino e comprido: o exercicio escolhido pelo teclado tem que estar na tela
  useEffect(() => {
    const alvo = rolarPara.current
    if (!alvo) return
    const k = ordem.findIndex(i => i.exercicioId === alvo)
    if (k === -1) { rolarPara.current = null; return }
    if (k !== editando) return   // a lista ainda esta na ordem velha: roda de novo quando chegar a nova
    rolarPara.current = null
    cardRefs.current[alvo]?.scrollIntoView({ block: 'nearest' })
  }, [editando, ordem])

  // sem isso o painel abriria vazio. Fora do PC a ficha so abre por toque.
  const qtdItens = rotina?.itens.length ?? 0
  useEffect(() => { if (!larga) setEditando(null) }, [larga])
  useEffect(() => {
    if (!larga) return
    // a lista encolheu por baixo (sincronizou de outro aparelho): nao fica apontando pro nada
    if (editando != null && editando >= qtdItens) setEditando(null)
    else if (editando == null && !troca && qtdItens > 0) setEditando(0)
  }, [larga, editando, troca, qtdItens])

  if (rotina === undefined) {
    return <div className="p-10 text-center text-muted text-sm">Carregando...</div>
  }
  if (rotina === null) {
    return (
      <div>
        <Cabecalho titulo="Treino" voltarPara="/treinos" />
        <Vazio icone="prancheta" titulo="Treino não encontrado"
          texto="Ele pode ter sido apagado."
          acao={<Btn variant="primary" onClick={() => nav('/treinos')}>Ver meus treinos</Btn>} />
      </div>
    )
  }

  const salvarItens = (itens: ItemRotina[]) =>
    db.rotinas.update(id, { itens, atualizadoEm: Date.now() })

  /**
   * Grava UM exercicio, achado pelo id (nao pela posicao) em cima do que esta
   * gravado agora. E o que o painel usa: ele grava sozinho, e uma gravacao
   * atrasada com a posicao velha cairia no exercicio errado - ou apagaria uma
   * troca de ordem feita no meio. Na transacao, nenhuma das duas se atropela.
   */
  const gravarItem = (novo: ItemRotina) => db.transaction('rw', db.rotinas, async () => {
    const atual = await db.rotinas.get(id)
    const k = atual?.itens.findIndex(i => i.exercicioId === novo.exercicioId) ?? -1
    if (!atual || k === -1) return
    const itens = [...atual.itens]
    itens[k] = novo
    await db.rotinas.update(id, { itens, atualizadoEm: Date.now() })
  })

  /** Nova ordem por id, sobre o que esta gravado - assim nao pisa numa edicao que acabou de chegar. */
  const gravarOrdem = (ids: string[]) => db.transaction('rw', db.rotinas, async () => {
    const atual = await db.rotinas.get(id)
    if (!atual) return
    const porId = new Map(atual.itens.map(i => [i.exercicioId, i]))
    const itens = ids.flatMap(x => { const it = porId.get(x); porId.delete(x); return it ? [it] : [] })
    // o que nao estava na lista do arrasto (chegou depois) vai pro fim, nunca some
    itens.push(...porId.values())
    await db.rotinas.update(id, { itens, atualizadoEm: Date.now() })
  })

  async function salvarConfig() {
    if (!nome.trim()) return toast('O treino precisa de um nome', 'erro')
    await db.rotinas.update(id, {
      nome: nome.trim(), cor, descricao: descricao.trim() || undefined,
      atualizadoEm: Date.now(),
    })
    // os dias passam pelo definirDias: o dia que esta rotina ganha sai da outra
    await definirDias(id, dias)
    setConfig(false)
  }

  /* ---------------- arrastar pra reordenar (mouse e touch, via Pointer Events) --------------- */

  function iniciarArrasto(e: RPointerEvent, id: string) {
    const el = cardRefs.current[id]
    if (!el) return
    e.preventDefault()
    const rect = el.getBoundingClientRect()
    dragInfo.current = { pointerId: e.pointerId, grabOffsetY: e.clientY - rect.top, height: rect.height }
    setArrastoId(id)
    setArrastoTop(rect.top)
    setArrastoRect({ left: rect.left, width: rect.width })
    vibrar(10)
  }

  function moverArrasto(e: { pointerId: number; clientY: number }) {
    const info = dragInfo.current
    if (!info || e.pointerId !== info.pointerId || !arrastoId) return
    const novoTop = e.clientY - info.grabOffsetY
    setArrastoTop(novoTop)
    const centro = novoTop + info.height / 2

    let alvo = 0
    for (const it of ordem) {
      if (it.exercicioId === arrastoId) continue
      const el = cardRefs.current[it.exercicioId]
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.top + r.height / 2 < centro) alvo++
    }

    const atual = ordem.findIndex(it => it.exercicioId === arrastoId)
    if (atual !== -1 && alvo !== atual) {
      setOrdem(prev => {
        const novo = [...prev]
        const [item] = novo.splice(atual, 1)
        novo.splice(alvo, 0, item)
        return novo
      })
    }
  }

  function finalizarArrasto() {
    if (!dragInfo.current) return
    dragInfo.current = null
    setArrastoId(null)
    setArrastoRect(null)
    if (JSON.stringify(ordem.map(i => i.exercicioId)) !== JSON.stringify(rotina!.itens.map(i => i.exercicioId))) {
      // a ficha aberta e do exercicio, nao da posicao: acompanha ele pro lugar novo
      const aberto = editando != null ? rotina!.itens[editando]?.exercicioId : undefined
      gravarOrdem(ordem.map(i => i.exercicioId))
      if (aberto) setEditando(ordem.findIndex(i => i.exercicioId === aberto))
    }
  }

  function cancelarArrasto() {
    if (!dragInfo.current) return
    dragInfo.current = null
    setArrastoId(null)
    setArrastoRect(null)
    setOrdem(rotina!.itens)
  }

  // os handlers vivem em refs porque os listeners de window sao registrados uma
  // vez por arrasto, mas precisam enxergar a ordem do render atual
  handlersRef.current = { mover: moverArrasto, soltar: finalizarArrasto, cancelar: cancelarArrasto }

  /**
   * Troca o exercicio mantendo series, reps, descanso, observacao e a posicao -
   * antes era tirar e adicionar de novo, e o substituto ia pro fim da lista
   * com 3x8-12. A carga alvo nao vem junto: o peso do supino com barra nao
   * serve de alvo pra maquina, e sem alvo o treino usa a ultima carga dele.
   */
  async function trocarPor(ex: Exercicio) {
    if (!troca) return
    const { indice, item } = troca
    if (ex.id !== item.exercicioId && rotina!.itens.some((it, j) => j !== indice && it.exercicioId === ex.id)) {
      return toast(`${ex.nome} já está nesse treino`, 'erro')
    }
    const antigo = mapaEx.get(item.exercicioId)?.nome
    const itens = [...rotina!.itens]
    itens[indice] = { ...item, exercicioId: ex.id, cargaAlvo: ex.id === item.exercicioId ? item.cargaAlvo : undefined }
    await salvarItens(itens)
    setTroca(null)
    setEditando(indice)
    vibrar()
    if (ex.id !== item.exercicioId) toast(antigo ? `${antigo} trocado por ${ex.nome}` : `${ex.nome} no treino`, 'ok')
  }

  /** Fechou a troca sem escolher: grava o que estava no formulario e volta pra ficha. */
  async function desistirDaTroca() {
    if (!troca) return
    const { indice, item } = troca
    setTroca(null)
    if (JSON.stringify(rotina!.itens[indice]) !== JSON.stringify(item)) {
      const itens = [...rotina!.itens]
      itens[indice] = item
      await salvarItens(itens)
    }
    setEditando(indice)
  }

  /**
   * Tira o exercicio e oferece o Desfazer. Serve ao botao (depois de confirmar) e
   * ao Delete (direto: o Desfazer e a rede de seguranca). Tira por id, em cima do
   * que esta gravado agora - nao do retrato do render.
   */
  async function tirarDoTreino(idx: number) {
    const removido = rotina!.itens[idx]
    if (!removido) return
    const qtd = rotina!.itens.length
    const fora = mapaEx.get(removido.exercicioId)?.nome
    await db.transaction('rw', db.rotinas, async () => {
      const atual = await db.rotinas.get(id)
      if (!atual) return
      await db.rotinas.update(id, {
        itens: atual.itens.filter(i => i.exercicioId !== removido.exercicioId), atualizadoEm: Date.now(),
      })
    })
    // o painel segue o exercicio aberto: se foi ele que saiu, fica no que ocupou o lugar dele; se era um antes, desce um
    setEditando(e => {
      if (e == null) return null
      if (e === idx) return larga && qtd > 1 ? Math.min(idx, qtd - 2) : null
      return e > idx ? e - 1 : e
    })
    toast(fora ? `${fora} saiu do treino` : 'Exercício removido', 'ok', undefined, {
      rotulo: 'Desfazer',
      // volta pro mesmo lugar, em cima do que estiver gravado agora - nao do retrato antigo
      fazer: async () => {
        const atual = await db.rotinas.get(id)
        if (!atual || atual.itens.some(i => i.exercicioId === removido.exercicioId)) return
        const itens = [...atual.itens]
        itens.splice(Math.min(idx, itens.length), 0, removido)
        await db.rotinas.update(id, { itens, atualizadoEm: Date.now() })
      },
    })
  }

  /** Alt+seta: troca o exercicio aberto de lugar com o vizinho, achado por id sobre o que esta gravado. */
  async function moverPeloTeclado(delta: -1 | 1) {
    const aberto = editando != null ? rotina!.itens[editando]?.exercicioId : undefined
    if (!aberto) return
    gravarPendente.current()   // o ajuste que ainda espera o autosave entra antes da troca de lugar
    const novo = await db.transaction('rw', db.rotinas, async () => {
      const atual = await db.rotinas.get(id)
      const i = atual?.itens.findIndex(x => x.exercicioId === aberto) ?? -1
      const j = i + delta
      if (!atual || i === -1 || j < 0 || j >= atual.itens.length) return -1
      const itens = [...atual.itens]
      ;[itens[i], itens[j]] = [itens[j], itens[i]]
      await db.rotinas.update(id, { itens, atualizadoEm: Date.now() })
      return j
    })
    if (novo === -1) return
    seguir.current = { id: aberto, indice: novo }
    rolarPara.current = aberto
    // se a lista gravada nunca chegar a mostrar essa ordem (mudou por baixo), larga de esperar
    setTimeout(() => { if (seguir.current?.id === aberto) seguir.current = null }, 1500)
  }

  aoTeclar.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return
    const acao = atalhoDoEditor(e)
    if (!acao) return
    // janela aberta ou campo de digitar: o teclado e deles
    if (seletor || troca || config || apagarIdx != null) return
    if (e.target instanceof Element && e.target.closest(ONDE_O_TECLADO_NAO_E_ATALHO)) return
    const n = rotina.itens.length
    if (acao === 'adicionar') { e.preventDefault(); setSeletor(true); return }
    if (n === 0) return
    e.preventDefault()
    if (acao === 'escolher-cima' || acao === 'escolher-baixo') {
      const cima = acao === 'escolher-cima'
      const novo = editando == null ? (cima ? n - 1 : 0) : Math.min(n - 1, Math.max(0, editando + (cima ? -1 : 1)))
      if (novo === editando) return
      rolarPara.current = rotina.itens[novo].exercicioId
      setEditando(novo)
    } else if (acao === 'mover-cima' || acao === 'mover-baixo') {
      moverPeloTeclado(acao === 'mover-cima' ? -1 : 1)
    } else if (acao === 'tirar') {
      if (editando != null) tirarDoTreino(editando)
    }
  }

  // dias que esta rotina vai tomar de outra - avisa antes, em vez de sumir com o treino do outro dia
  const tomados = dias.flatMap(d => {
    const dono = ativas.find(r => r.id !== id && r.dias?.includes(d))
    return dono ? [{ d, dono }] : []
  })

  // `?? null`: o indice pode ter passado do fim se a lista encolheu por baixo
  const itemAberto = editando != null ? rotina.itens[editando] ?? null : null
  const totalSeries = rotina.itens.reduce((t, i) => t + i.series, 0)
  const minutos = duracaoEstimada(rotina.itens)
  // series de cada musculo nesse treino - o que ele trabalha de fato, na ordem do que mais pesa
  const porGrupo = [...rotina.itens.reduce((m, it) => {
    const g = mapaEx.get(it.exercicioId)?.grupo
    if (g && g !== 'cardio') m.set(g, (m.get(g) ?? 0) + it.series)
    return m
  }, new Map<GrupoMuscular, number>())].sort((a, b) => b[1] - a[1])

  /** A ficha do exercicio aberto. Mesma ficha nos dois jeitos; so muda onde ela mora. */
  const ficha = (painel: boolean) => (
    <EditorItem
      painel={painel}
      indice={editando}
      item={itemAberto}
      nomeEx={itemAberto ? (mapaEx.get(itemAberto.exercicioId)?.nome ?? '') : ''}
      grupoEx={itemAberto ? mapaEx.get(itemAberto.exercicioId)?.grupo : undefined}
      fechar={() => setEditando(null)}
      // no painel nada fecha: o exercicio fica selecionado e a ficha segue ao lado
      remover={() => { const i = editando!; if (!painel) setEditando(null); setApagarIdx(i) }}
      mover={async (delta, emEdicao) => {
        // grava o que estava no formulario junto com a troca de lugar: a ficha
        // e remontada no indice novo e perderia o que ainda nao foi salvo
        const i = editando!
        const j = i + delta
        const itens = [...rotina.itens]
        itens[i] = emEdicao
        ;[itens[i], itens[j]] = [itens[j], itens[i]]
        vibrar()
        await salvarItens(itens)
        setEditando(j)   // a ficha acompanha o exercicio que mudou de lugar
      }}
      podeSubir={editando != null && editando > 0}
      podeDescer={editando != null && editando < rotina.itens.length - 1}
      trocar={emEdicao => {
        const i = editando!
        setEditando(null)
        setTroca({ indice: i, item: emEdicao, catalogo: false })
      }}
      gravar={gravarItem}
      pendenteRef={gravarPendente}
      salvar={async novo => {
        const itens = [...rotina.itens]
        itens[editando!] = novo
        await salvarItens(itens)
        setEditando(null)
      }} />
  )

  return (
    <div>
      <Cabecalho titulo={rotina.nome} voltarPara="/treinos"
        sub={`${pl(rotina.itens.length, 'exercício')} - ${pl(totalSeries, 'série')}`}
        acao={<Btn size="sm" onClick={() => setConfig(true)}>Ajustes</Btn>} />

      <div className="px-4 pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 xl:gap-8 lg:items-start">
      <div className="min-w-0">
        {rotina.descricao && (
          <p className="text-[13px] text-muted leading-relaxed mb-4 px-1">{rotina.descricao}</p>
        )}

        {rotina.itens.length === 0 ? (
          <Vazio icone="mais" titulo="Treino vazio"
            texto="Marque os exercícios na ordem em que você vai executar - dá pra escolher vários de uma vez."
            acao={<Btn variant="primary" onClick={() => setSeletor(true)}>Adicionar exercícios</Btn>} />
        ) : (
          <>
            <div className="flex items-center gap-4 mb-2 px-1 text-[12px] text-muted">
              <span>{pl(totalSeries, 'série')}</span>
              <span className="flex items-center gap-1">
                <Icone nome="relogio" tamanho={13} /> ~{minutos} min
              </span>
            </div>
            {porGrupo.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-4 px-1">
                {porGrupo.map(([g, n]) => (
                  <span key={g} className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md tabular-nums"
                    style={{ background: corGrupo(g) + '22', color: corGrupo(g) }}>
                    {nomeGrupo(g)} {n}
                  </span>
                ))}
              </div>
            )}

            {mouse && larga && (
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-3 px-1 text-[11.5px] text-muted">
                <span className="flex items-center gap-1"><Tecla><Icone nome="chevron-cima" tamanho={11} traco={2.6} /></Tecla><Tecla><Icone nome="chevron-baixo" tamanho={11} traco={2.6} /></Tecla><span className="ml-0.5">escolhe</span></span>
                <span className="flex items-center gap-1"><Tecla>Alt</Tecla>+<Tecla><Icone nome="chevron-cima" tamanho={11} traco={2.6} /></Tecla><Tecla><Icone nome="chevron-baixo" tamanho={11} traco={2.6} /></Tecla><span className="ml-0.5">muda a ordem</span></span>
                <span className="flex items-center gap-1"><Tecla>Del</Tecla><span className="ml-0.5">tira</span></span>
                <span className="flex items-center gap-1"><Tecla>N</Tecla><span className="ml-0.5">adiciona</span></span>
              </p>
            )}

            <div className="space-y-2">
              {ordem.map((item, i) => {
                const ex = mapaEx.get(item.exercicioId)
                const arrastando = arrastoId === item.exercicioId
                return (
                  <div key={item.exercicioId}
                    ref={el => { cardRefs.current[item.exercicioId] = el }}
                    className={arrastando ? 'invisible' : ''}>
                    <Card className={`p-3 lg:hover:brightness-110 ${
                      larga && editando === i ? 'outline outline-2 -outline-offset-2 outline-accent/80' : ''
                    }`}>
                      <div className="flex items-start gap-3">
                        <span className="w-1 self-stretch rounded-full shrink-0 min-h-[44px]"
                          style={{ background: ex ? corGrupo(ex.grupo) : 'var(--color-muted)' }} />

                        <button className="flex-1 min-w-0 text-left" onClick={() => setEditando(i)}
                          aria-current={larga && editando === i ? 'true' : undefined}>
                          <p className="text-[14px] font-semibold leading-tight">
                            {ex?.nome ?? 'Exercício removido'}
                          </p>
                          <p className="text-[11.5px] text-muted mt-1">
                            {item.series} x {item.repsAlvo}
                            {item.cargaAlvo ? ` - ${item.cargaAlvo} kg` : ''}
                            {' - '}descanso {tempo(item.descansoSeg)}
                          </p>
                          {item.obs && <p className="text-[11.5px] text-accent/90 mt-1">{item.obs}</p>}
                        </button>

                        {/* Duas acoes de 44px em vez de quatro apertadas. Subir/descer
                            foram pra ficha do exercicio (um toque no nome), onde cabem
                            inteiras - na linha elas eram alvos de 28x24. */}
                        <button aria-label="Arrastar para reordenar"
                          onPointerDown={e => iniciarArrasto(e, item.exercicioId)}
                          style={{ touchAction: 'none' }}
                          className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-muted active:bg-surface-2 active:text-txt cursor-grab active:cursor-grabbing">
                          <Icone nome="arrastar" tamanho={17} preenchido />
                        </button>
                        <button onClick={() => setApagarIdx(i)} aria-label={`Tirar ${ex?.nome ?? 'exercicio'} do treino`}
                          className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-muted active:bg-bad/15 active:text-bad">
                          <Icone nome="lixeira" tamanho={17} />
                        </button>
                      </div>
                    </Card>
                  </div>
                )
              })}
            </div>
          </>
        )}

        {/* -------- copia flutuante do item sendo arrastado -------- */}
        {arrastoId && arrastoRect && (() => {
          const item = ordem.find(it => it.exercicioId === arrastoId)
          const ex = item && mapaEx.get(item.exercicioId)
          if (!item) return null
          return (
            <div className="fixed z-50 pointer-events-none"
              style={{ top: arrastoTop, left: arrastoRect.left, width: arrastoRect.width }}>
              <Card className="p-3 shadow-2xl ring-2 ring-accent/70">
                <div className="flex items-start gap-3">
                  <span className="w-1 self-stretch rounded-full shrink-0 min-h-[44px]"
                    style={{ background: ex ? corGrupo(ex.grupo) : 'var(--color-muted)' }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold leading-tight">{ex?.nome ?? 'Exercício removido'}</p>
                    <p className="text-[11.5px] text-muted mt-1">
                      {item.series} x {item.repsAlvo}
                      {item.cargaAlvo ? ` - ${item.cargaAlvo} kg` : ''}
                      {' - '}descanso {tempo(item.descansoSeg)}
                    </p>
                  </div>
                </div>
              </Card>
            </div>
          )
        })()}

        {rotina.itens.length > 0 && (
          <Btn className="w-full mt-3" onClick={() => setSeletor(true)}>+ Adicionar exercícios</Btn>
        )}

        {rotina.itens.length > 0 && (
          <Btn variant="primary" size="lg" className="w-full mt-3" onClick={async () => {
            const sid = await iniciarSessao(rotina)
            nav(`/sessao/${sid}`)
          }}>
            Começar esse treino agora
          </Btn>
        )}
      </div>

      {larga && <aside className="lg:sticky lg:top-[72px]" aria-label="Ajustes do exercício">{ficha(true)}</aside>}
      </div>

      {/* -------- adicionar exercicios (varios de uma vez) -------- */}
      <Seletor aberto={seletor} fechar={() => setSeletor(false)} titulo="Adicionar exercícios"
        jaEscolhidos={rotina.itens.map(i => i.exercicioId)}
        onEscolherVarios={async exs => {
          const itens = [...rotina.itens]
          for (const ex of exs) itens.push(itemNovo(ex, itens[itens.length - 1]))
          await salvarItens(itens)
          setSeletor(false)
          vibrar()
          toast(exs.length === 1 ? `${exs[0].nome} adicionado` : `${pl(exs.length, 'exercício')} adicionados`,
            'ok', `${g.Toque} em um pra ajustar séries, reps e carga`)
        }} />

      {/* -------- editar item (celular: janela; PC: painel ao lado da lista) -------- */}
      {!larga && ficha(false)}

      {/* -------- trocar o exercicio de uma posicao: variacoes primeiro, catalogo se nada servir -------- */}
      <TrocarExercicio exercicioId={troca && !troca.catalogo ? troca.item.exercicioId : null}
        fechar={desistirDaTroca}
        noTreino={rotina.itens.map(i => i.exercicioId).filter(x => x !== troca?.item.exercicioId)}
        nota="Séries, repetições, descanso e a posição no treino continuam."
        verTodos={() => setTroca(t => t && { ...t, catalogo: true })}
        onEscolher={ex => trocarPor(ex)} />
      <Seletor aberto={!!troca?.catalogo} titulo="Trocar por outro exercício"
        fechar={desistirDaTroca}
        jaEscolhidos={rotina.itens.map(i => i.exercicioId).filter(x => x !== troca?.item.exercicioId)}
        onEscolher={ex => trocarPor(ex)} />

      {/* -------- ajustes da rotina -------- */}
      <Sheet aberto={config} fechar={() => setConfig(false)} titulo="Ajustes do treino">
        <Campo label="Nome"><Input value={nome} onChange={e => setNome(e.target.value)} /></Campo>
        <Campo label="Observacoes" hint="Aparece no topo do treino. Bom pra lembrete de técnica.">
          <Textarea rows={3} value={descricao} onChange={e => setDescricao(e.target.value)}
            placeholder="Ex: aquecer 2 séries leves antes do supino" />
        </Campo>
        <Campo label="Cor">
          <div className="flex gap-2 flex-wrap">
            {CORES.map(c => (
              <button key={c} onClick={() => setCor(c)} aria-label={`Cor ${c}`} className="w-11 h-11 rounded-xl"
                style={{ background: c, boxShadow: cor === c ? `0 0 0 3px var(--color-bg-soft), 0 0 0 5px ${c}` : undefined }} />
            ))}
          </div>
        </Campo>
        <Campo label="Dias da semana">
          <div className="flex gap-1.5 overflow-x-auto -mx-5 px-5 pb-1">
            {[1, 2, 3, 4, 5, 6, 0].map(d => (
              <Chip key={d} ativo={dias.includes(d)} cor={cor}
                onClick={() => setDias(v => v.includes(d) ? v.filter(x => x !== d) : [...v, d].sort())}>
                {diaCurto(d)}
              </Chip>
            ))}
          </div>
          {tomados.length > 0 && (
            <span className="block text-[11.5px] text-warn mt-1.5 leading-relaxed">
              {tomados.map(t => `${diaCurto(t.d)} sai de ${t.dono.nome}`).join(' - ')}. Cada dia tem um treino só.
            </span>
          )}
        </Campo>
        <Btn variant="primary" size="lg" className="w-full mt-2" onClick={salvarConfig}>Salvar</Btn>
      </Sheet>

      <Confirmar aberto={apagarIdx != null} perigo titulo="Tirar do treino?"
        texto={apagarIdx != null
          ? `${mapaEx.get(rotina.itens[apagarIdx]?.exercicioId ?? '')?.nome ?? 'O exercício'} sai dessa rotina. Os treinos já registrados no histórico continuam lá.`
          : undefined}
        onNao={() => setApagarIdx(null)}
        onSim={async () => {
          const idx = apagarIdx!
          await tirarDoTreino(idx)
          setApagarIdx(null)
        }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

const REPS_RAPIDAS = ['5', '6-8', '8-12', '10-12', '12-15', '15-20', '30s', '45s', '60s', 'até a falha']
const DESCANSOS = [30, 45, 60, 90, 120, 150, 180, 240]

/** O que o formulario guarda, sem campo vazio - pra comparar com o que esta gravado. */
const limpo = (i: ItemRotina) => JSON.stringify({
  ...i, cargaAlvo: i.cargaAlvo || undefined, obs: i.obs?.trim() || undefined,
})

function EditorItem({
  painel, indice, item, nomeEx, grupoEx, fechar, salvar, gravar, pendenteRef, remover, mover, trocar, podeSubir, podeDescer,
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
}) {
  const [series, setSeries] = useState(3)
  const [reps, setReps] = useState('8-12')
  const [carga, setCarga] = useState(0)
  const [descanso, setDescanso] = useState(90)
  const [obs, setObs] = useState('')

  // a ficha e remontada pelo indice E pelo exercicio: trocar o exercicio mantem a posicao
  useEffect(() => {
    if (!item) return
    setSeries(item.series); setReps(item.repsAlvo)
    setCarga(item.cargaAlvo ?? 0); setDescanso(item.descansoSeg); setObs(item.obs ?? '')
  }, [indice, item?.exercicioId])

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

  const descarregar = useRef(() => {
    const p = pendente.current
    if (!p) return
    pendente.current = null
    gravarRef.current(p)
  }).current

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

      <Campo label={`Descanso entre séries - ${tempo(descanso)}`}>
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

/** Uma tecla na legenda dos atalhos. */
function Tecla({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md border border-line/70 bg-surface-2 text-[10.5px] font-semibold text-txt/80 font-sans">
      {children}
    </kbd>
  )
}
