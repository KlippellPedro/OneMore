import { useEffect, useRef, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { useMapaExercicios } from '../state/hooks'
import {
  concluirSessao, ultimasSeries, serieAnterior, recordeDe, volumeSessao,
  renumerarSeries, type ResumoSessao, type Recorde,
} from '../lib/acoes/acoes'
import type { SerieAnterior } from '../db/melhores'
import { corGrupo } from '../db/catalogoExercicios'
import { Seletor } from '../components/SeletorExercicio'
import { TrocarExercicio } from '../components/Variacoes'
import { Btn, Sheet, Confirmar, Textarea, Card } from '../components/ui'
import { Icone } from '../components/Icone'
import { ImagemExercicio } from '../components/ImagemExercicio'
import { CalculadoraAnilhas } from '../components/Anilhas'
import { NotaExercicio } from '../components/NotaExercicio'
import { useCancelarTreino } from '../components/useCancelarTreino'
import { useUI, vibrar } from '../state/ui'
import { tempo, duracao, peso, n0, nq, dataCurta, clamp } from '../lib/app/format'
import { sugerirCarga, faixaDeReps, textoDoTreino } from '../lib/treino/treino'
import { infoDosBlocos, proximoNoBloco, type InfoBloco } from '../lib/treino/superset'
import { compartilharTexto } from '../lib/app/arquivo'
import { isoDia } from '../db'
import type { Sessao as TSessao, SerieLog } from '../db/types'

const SEM_RECORDE: Recorde = { carga: 0, reps: 0, volume: 0 }
/** Os mesmos tetos da correcao no historico (DetalheSessao): leg press passa de 600 kg, 1000 nao. */
const CARGA_MAX = 1000
const REPS_MAX = 999

/* ------------------------------------------------------------------ */
/* CRONOMETRO DE DESCANSO                                              */
/* ------------------------------------------------------------------ */

function useDescanso() {
  const [alvo, setAlvo] = useState<number | null>(null)
  const [restante, setRestante] = useState(0)
  const tocou = useRef(false)

  useEffect(() => {
    if (alvo == null) return
    const tick = () => {
      const r = Math.max(0, Math.round((alvo - Date.now()) / 1000))
      setRestante(r)
      if (r === 0 && !tocou.current) {
        tocou.current = true
        vibrar([120, 80, 120])
        bipe()
      }
    }
    tick()
    const i = setInterval(tick, 250)
    return () => clearInterval(i)
  }, [alvo])

  return {
    restante,
    ativo: alvo != null,
    iniciar: (seg: number) => { tocou.current = false; setAlvo(Date.now() + seg * 1000) },
    somar: (seg: number) => setAlvo(a => (a ? a + seg * 1000 : Date.now() + seg * 1000)),
    parar: () => { setAlvo(null); setRestante(0) },
  }
}

/** Bipe curto via WebAudio - nao precisa de arquivo de som. */
function bipe() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain); gain.connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45)
    osc.start(); osc.stop(ctx.currentTime + 0.5)
    setTimeout(() => ctx.close(), 900)
  } catch { /* som bloqueado pelo navegador, tudo bem */ }
}

/**
 * Segura a tela ligada durante o treino. Sem isso o celular apagava no meio do
 * descanso: o cronometro parava de aparecer, o bipe do fim do descanso tocava
 * com a tela bloqueada (ou nem tocava) e cada serie comecava com desbloquear.
 *
 * O navegador solta a trava sozinho quando o app sai da tela, entao ela e
 * pedida de novo ao voltar. Sem suporte (iPhone antigo), simplesmente nao faz.
 */
function useTelaLigada() {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | null = null
    let vivo = true
    const pedir = async () => {
      if (!vivo || document.visibilityState !== 'visible' || (trava && !trava.released)) return
      try { trava = await navigator.wakeLock.request('screen') } catch { /* bateria fraca, recusado */ }
    }
    pedir()
    document.addEventListener('visibilitychange', pedir)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', pedir)
      trava?.release().catch(() => {})
    }
  }, [])
}

/** O que a troca faz com as series do exercicio - mesma regra de trocarExercicio. */
function notaTroca(doEx: SerieLog[]) {
  const feitas = doEx.filter(s => s.feito).length
  if (!feitas) return undefined
  if (feitas === doEx.length) return 'Todas as séries já foram feitas: a troca corrige o exercício delas.'
  return `${feitas === 1 ? 'A série já feita fica registrada' : `As ${feitas} séries já feitas ficam registradas`} nele; só as que faltam mudam.`
}

/* ------------------------------------------------------------------ */

export default function Sessao() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const { celebrar, toast } = useUI()
  // `?? null` separa "carregando" de "não existe" - ver DetalheSessao
  const sessao = useLiveQuery(() => db.sessoes.get(id).then(s => s ?? null), [id])
  const mapaEx = useMapaExercicios()
  const rotina = useLiveQuery(
    () => (sessao?.rotinaId ? db.rotinas.get(sessao.rotinaId) : undefined),
    [sessao?.rotinaId],
  )

  const descanso = useDescanso()
  useTelaLigada()
  const [agora, setAgora] = useState(() => Date.now())
  const [seletor, setSeletor] = useState(false)
  /** id do exercicio que vai ser trocado por outro, mantendo o lugar na lista. */
  const [trocando, setTrocando] = useState<string | null>(null)
  /** Na troca, o catalogo inteiro em vez das variacoes - quando nenhuma serve. */
  const [trocaPeloCatalogo, setTrocaPeloCatalogo] = useState(false)
  const fecharTroca = () => { setTrocando(null); setTrocaPeloCatalogo(false) }
  const [removerEx, setRemoverEx] = useState<string | null>(null)
  const [confirmarFim, setConfirmarFim] = useState(false)
  /** Folha do X: sair e continuar depois, ou cancelar o treino. */
  const [sair, setSair] = useState(false)
  const [resumo, setResumo] = useState<ResumoSessao | null>(null)
  const [notas, setNotas] = useState(false)
  const [recordes, setRecordes] = useState<Record<string, Recorde>>({})
  /** Series da ultima vez de cada exercicio, uma a uma - o que da pra comparar com hoje. */
  const [anteriores, setAnteriores] = useState<Record<string, SerieAnterior[]>>({})
  /** Exercicio com a calculadora de anilhas aberta. */
  const [anilhas, setAnilhas] = useState<string | null>(null)
  /** Sugestoes de carga que a pessoa dispensou nesse treino. */
  const [dispensadas, setDispensadas] = useState<string[]>([])
  /** Trava do Finalizar: um treino fecha uma vez so, por mais rapido que seja o dedo. */
  const finalizando = useRef(false)
  /**
   * Fechando agora: a sessao ja esta marcada como concluida no banco, mas o
   * resumo ainda esta sendo montado (recordes, XP). Sem isto a tela mostrava
   * "Esse treino já foi finalizado - Voltar ao início" por um instante, como
   * se fosse um treino antigo aberto por engano.
   */
  const [fechando, setFechando] = useState(false)

  useEffect(() => {
    const i = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(i)
  }, [])

  // cancelado: volta pro inicio. Desfazer reabre o treino aqui, como estava.
  const cancelar = useCancelarTreino({
    aoCancelar: () => { descanso.parar(); nav('/') },
    aoDesfazer: sid => nav(`/sessao/${sid}`),
  })

  // carrega recordes e ultima carga de cada exercicio da sessao. E uma string, entao o
  // efeito abaixo so roda de novo quando o CONJUNTO de exercicios muda - nao a cada serie marcada
  const idsEx = [...new Set(sessao?.series.map(s => s.exercicioId) ?? [])].join(',')
  useEffect(() => {
    if (!idsEx) return
    let vivo = true
    ;(async () => {
      const exIds = idsEx.split(',')
      // em paralelo, entre exercicios E dentro de cada um: recorde e ultima
      // carga de um exercicio nao dependem um do outro nem do exercicio
      // seguinte - buscar em serie so somava tempo de ida-e-volta a toa
      const pares = await Promise.all(
        exIds.map(exId => Promise.all([recordeDe(exId), ultimasSeries(exId)])),
      )
      if (!vivo) return
      const recs: Record<string, Recorde> = {}
      const ants: Record<string, SerieAnterior[]> = {}
      exIds.forEach((exId, i) => { recs[exId] = pares[i][0]; ants[exId] = pares[i][1] })
      setRecordes(recs); setAnteriores(ants)
    })()
    return () => { vivo = false }
  }, [idsEx, id])

  if (sessao === undefined) {
    return <div className="p-10 text-center text-muted text-sm">Carregando treino...</div>
  }
  if (sessao === null) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-muted mb-4">Esse treino não existe mais.</p>
        <Btn variant="primary" onClick={() => nav('/')}>Voltar ao início</Btn>
      </div>
    )
  }
  if (sessao.concluida && !resumo && fechando) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3" role="status">
        <div className="w-9 h-9 rounded-full border-2 border-line border-t-accent animate-spin" />
        <p className="text-sm text-muted">Fechando o treino...</p>
      </div>
    )
  }
  if (sessao.concluida && !resumo) {
    return (
      <div className="p-10 text-center">
        <p className="text-sm text-muted mb-4">Esse treino já foi finalizado.</p>
        <Btn variant="primary" onClick={() => nav('/')}>Voltar ao início</Btn>
      </div>
    )
  }

  /* ------------- agrupa por exercício, mantendo a ordem ------------- */
  const blocos = rotina ? infoDosBlocos(rotina.itens) : new Map<string, InfoBloco>()
  const grupos: { exercicioId: string; series: { s: SerieLog; i: number }[] }[] = []
  sessao.series.forEach((s, i) => {
    let g = grupos.find(x => x.exercicioId === s.exercicioId)
    if (!g) { g = { exercicioId: s.exercicioId, series: [] }; grupos.push(g) }
    g.series.push({ s, i })
  })

  const feitas = sessao.series.filter(s => s.feito).length
  // o que concluirSessao aceita como treino: aquecimento sozinho nao fecha nada
  const deTrabalho = sessao.series.filter(s => s.feito && !s.aquecimento).length
  const totalSeries = sessao.series.length
  const volume = volumeSessao(sessao)

  /**
   * Toda mudanca nas series le a sessao DO BANCO, dentro da transacao - nao a
   * copia da ultima renderizacao. Com a copia, duas acoes antes de a tela
   * redesenhar (marcar duas series em seguida, digitar a carga e ja tocar no
   * check) gravavam cada uma o array inteiro de quando a tela foi desenhada, e
   * a segunda apagava a primeira: a serie marcada voltava a ficar por fazer.
   */
  const mudarSeries = (fn: (series: SerieLog[]) => SerieLog[]) =>
    db.transaction('rw', db.sessoes, async () => {
      const atual = await db.sessoes.get(id)
      if (!atual || atual.concluida) return
      await db.sessoes.update(id, { series: fn(atual.series), atualizadoEm: Date.now() })
    })

  async function alterar(i: number, patch: Partial<SerieLog>) {
    await mudarSeries(series => series.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  }

  async function marcar(i: number) {
    const s = sessao!.series[i]
    if (s.feito) return alterar(i, { feito: false, ts: undefined })

    if (s.reps <= 0) {
      toast('Preencha as repetições', 'erro')
      return
    }
    vibrar([15, 40, 15])
    // oxlint-disable-next-line react/purity -- roda no toque da pessoa, nao na renderizacao
    await alterar(i, { feito: true, ts: Date.now() })

    // recorde novo? avisa na hora - e o momento de maior dopamina do treino
    const rec = recordes[s.exercicioId] ?? SEM_RECORDE
    const volume = s.carga * s.reps
    if (!s.aquecimento && rec.carga > 0) {
      if (s.carga > rec.carga) {
        setRecordes(r => ({ ...r, [s.exercicioId]: { ...rec, carga: s.carga, reps: s.reps, volume: Math.max(rec.volume, volume) } }))
        toast('RECORDE PESSOAL!', 'xp', `${s.carga} kg - antes era ${rec.carga} kg`)
        vibrar([40, 60, 40, 60, 120])
      } else if (volume > rec.volume) {
        // mesma carga, mais repeticoes: antes isso passava batido
        setRecordes(r => ({ ...r, [s.exercicioId]: { ...rec, volume } }))
        toast('MELHOR SÉRIE!', 'xp', `${s.carga} kg x ${s.reps} - mais que qualquer outra`)
        vibrar([30, 50, 30, 80])
      }
    }

    if (s.aquecimento) return
    const item = rotina?.itens.find(it => it.exercicioId === s.exercicioId)
    const bloco = rotina ? infoDosBlocos(rotina.itens).get(s.exercicioId) : undefined
    if (bloco) {
      // bi-set/tri-set: a serie que acabou de ser marcada ainda nao esta na copia da tela, entao entra na conta
      const progresso = bloco.membros.map(exId => {
        const doEx = sessao!.series.filter(x => x.exercicioId === exId && !x.aquecimento)
        const eEsta = exId === s.exercicioId ? 1 : 0
        return {
          exercicioId: exId,
          feitas: doEx.filter(x => x.feito).length + eEsta,
          pendentes: doEx.filter(x => !x.feito).length - eEsta,
        }
      })
      const proximo = proximoNoBloco(progresso, s.exercicioId)
      if (proximo) {
        // sem descanso: o proximo exercicio do bloco e o proximo passo
        descanso.parar()
        toast(`Agora: ${mapaEx.get(proximo)?.nome ?? 'próximo exercício'}`, 'info', `${bloco.nome} ${bloco.letra} - sem descanso`)
        document.getElementById(`ex-${proximo}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
      // fechou a rodada: descansa o maior tempo do bloco
      descanso.iniciar(bloco.descansoSeg)
      return
    }
    // descanso automatico com o tempo da rotina
    descanso.iniciar(item?.descansoSeg ?? 90)
  }

  async function addSerie(exercicioId: string) {
    await mudarSeries(atuais => {
      const doEx = atuais.filter(s => s.exercicioId === exercicioId)
      const ultima = doEx[doEx.length - 1]
      const idx = atuais.lastIndexOf(ultima)
      const series = [...atuais]
      series.splice(idx + 1, 0, {
        exercicioId, serie: doEx.length + 1,
        reps: ultima?.reps ?? 0, carga: ultima?.carga ?? 0, feito: false,
      })
      return renumerarSeries(series)
    })
  }

  async function removerSerie(i: number) {
    await mudarSeries(atuais => renumerarSeries(atuais.filter((_, k) => k !== i)))
  }

  /** Tira o exercicio inteiro - todas as series dele - de dentro da sessao. */
  async function removerExercicio(exercicioId: string) {
    await mudarSeries(atuais => renumerarSeries(atuais.filter(s => s.exercicioId !== exercicioId)))
  }

  /**
   * Troca um exercicio por outro sem sair do lugar. O caso e banal na academia:
   * a maquina esta ocupada e voce faz outra coisa no lugar. Tirar e adicionar
   * resolveria, mas jogaria o exercicio pro fim da lista e perderia as series
   * ja marcadas como feitas.
   *
   * So as series PENDENTES mudam de exercicio. A ja feita fica onde foi feita:
   * 1 serie no supino com barra e o resto na maquina porque o banco ocupou
   * e exatamente o caso da troca por variacao - e levar os 60 kg da barra pra
   * maquina inventaria um recorde de maquina que nunca aconteceu. Se TODAS ja
   * estao feitas, nao ha o que fazer daqui pra frente: e correcao de lancamento,
   * e a troca leva tudo.
   *
   * A carga das que mudam vira a ultima daquele exercicio novo, se houver - o
   * peso do supino nao serve de palpite pro crucifixo.
   */
  async function trocarExercicio(de: string, para: string) {
    const ant = await ultimasSeries(para)
    await mudarSeries(atuais => {
      const corrigindo = atuais.filter(s => s.exercicioId === de).every(s => s.feito)
      return renumerarSeries(atuais.map(s => {
        if (s.exercicioId !== de) return s
        if (corrigindo) return { ...s, exercicioId: para }
        if (s.feito) return s
        const a = serieAnterior(ant, s.serie - 1)
        // reps sem historico ficam: o alvo da posicao no treino continua o mesmo
        return { ...s, exercicioId: para, carga: a?.carga ?? 0, reps: a?.reps ?? s.reps }
      }))
    })
    setAnteriores(a => ({ ...a, [para]: ant }))
    recordeDe(para).then(rec => setRecordes(r => ({ ...r, [para]: rec })))
    fecharTroca()
  }

  /**
   * Grava uma carga nas series que faltam do exercicio (aquecimento fica como
   * esta). Com `reps`, volta as repeticoes pro piso da faixa - subiu o peso,
   * recomeca embaixo: e assim que a progressao dupla anda.
   */
  async function aplicarCarga(exercicioId: string, carga: number, reps?: number) {
    await mudarSeries(atuais => atuais.map(s =>
      s.exercicioId === exercicioId && !s.feito && !s.aquecimento
        ? { ...s, carga, ...(reps ? { reps } : {}) }
        : s))
    vibrar(15)
  }

  async function finalizar() {
    setConfirmarFim(false)
    // dois toques no Confirmar antes de o dialogo sumir: o segundo nao faz nada.
    // (concluirSessao tambem se protege - ver lib/acoes/acoes.ts)
    if (finalizando.current) return
    finalizando.current = true
    setFechando(true)
    try {
      const r = await concluirSessao(id)
      if (!r) return
      descanso.parar()
      setResumo(r)
      celebrar(r.ganho)
    } finally {
      finalizando.current = false
      setFechando(false)
    }
  }

  return (
    <div className="pb-40">
      {/* -------- cabecalho fixo -------- */}
      <header className="sticky top-0 z-30 bg-bg/97 border-b border-line safe-t">
        <div className="flex items-center gap-2 px-3 h-14">
          <button onClick={() => setSair(true)} aria-label="Sair do treino"
            className="toque w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-muted active:bg-surface-2 text-lg">
            <span aria-hidden="true">×</span>
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold truncate leading-tight">{sessao.nome}</p>
            <p className="text-[11.5px] text-muted tabular-nums">
              {duracao(agora - sessao.inicio)} - {feitas}/{totalSeries} séries - {peso(volume)}
            </p>
          </div>
          <Btn size="sm" variant="primary" onClick={() => setConfirmarFim(true)}>Finalizar</Btn>
        </div>
        <div className="h-0.5 bg-surface-2">
          <div className="h-full bg-accent transition-[width] duration-300"
            style={{ width: `${totalSeries ? (feitas / totalSeries) * 100 : 0}%` }} />
        </div>
      </header>

      <div className="px-3 pt-3 space-y-3">
        {grupos.length === 0 && (
          <div className="text-center py-14 px-6">
            <div className="flex justify-center mb-3 text-muted/50"><Icone nome="halter" tamanho={36} traco={1.5} /></div>
            <p className="font-semibold mb-1">Treino livre</p>
            <p className="text-[13px] text-muted mb-4">Adicione o primeiro exercício.</p>
            <Btn variant="primary" onClick={() => setSeletor(true)}>Adicionar exercício</Btn>
          </div>
        )}

        {grupos.map(g => {
          const ex = mapaEx.get(g.exercicioId)
          const item = rotina?.itens.find(it => it.exercicioId === g.exercicioId)
          const ant = anteriores[g.exercicioId]
          const rec = recordes[g.exercicioId] ?? SEM_RECORDE
          const bloco = blocos.get(g.exercicioId)
          return (
            <div key={g.exercicioId} id={`ex-${g.exercicioId}`} className="scroll-mt-20">
            <Card className={`p-3 ${bloco ? 'ring-1 ring-accent/40' : ''}`}>
              {bloco && (
                <p className="flex flex-wrap items-center gap-x-2 mb-2 text-[11px] font-bold uppercase tracking-wider text-accent">
                  <span className="px-1.5 py-0.5 rounded bg-accent/15">{bloco.nome} {bloco.letra} - {bloco.posicao}/{bloco.total}</span>
                  <span className="font-semibold normal-case tracking-normal text-muted">
                    {bloco.posicao < bloco.total ? 'depois vai direto pro próximo' : 'descanso depois deste'}
                  </span>
                </p>
              )}
              <div className="flex items-start gap-2.5 mb-3">
                <span className="w-1 self-stretch rounded-full shrink-0"
                  style={{ background: ex ? corGrupo(ex.grupo) : 'var(--color-muted)' }} />
                <Link to={`/exercicios/${g.exercicioId}`} className="shrink-0" tabIndex={-1} aria-hidden="true">
                  <ImagemExercicio exercicioId={g.exercicioId} tamanho="mini" />
                </Link>
                <div className="flex-1 min-w-0">
                  <Link to={`/exercicios/${g.exercicioId}`} className="text-[14.5px] font-bold leading-tight block">
                    {ex?.nome ?? 'Exercício'}
                    <span className="text-muted font-normal text-[11px] ml-1.5 whitespace-nowrap">ver execução ›</span>
                  </Link>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11px] text-muted">
                    {item && <span>alvo {item.series}x{item.repsAlvo}</span>}
                    {ant && ant.length > 0 && (
                      <span>última vez {ant.every(a => a.carga === ant[0].carga)
                        ? `${nq(ant[0].carga)} kg x ${ant.map(a => a.reps).join(', ')}`
                        : ant.map(a => `${nq(a.carga)} kg x ${a.reps}`).join(' · ')}</span>
                    )}
                    {rec.carga > 0 && <span className="text-xp">recorde {rec.carga} kg</span>}
                  </div>
                  {item?.obs && <p className="text-[11.5px] text-accent/90 mt-1">{item.obs}</p>}
                  <div className="flex flex-wrap items-center gap-x-4">
                    {ex?.equipamento === 'barra' && (
                      <button onClick={() => setAnilhas(g.exercicioId)}
                        className="toque mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent">
                        <Icone nome="anilha" tamanho={13} /> Anilhas na barra
                      </button>
                    )}
                    {/* sem nota, so o botao "Anotar" aqui; a nota escrita vai pra largura toda, abaixo */}
                    {ex && !ex.nota && <NotaExercicio ex={ex} variante="treino" />}
                  </div>
                </div>
                <button onClick={() => setTrocando(g.exercicioId)}
                  aria-label={`Trocar ${ex?.nome ?? 'exercicio'} por uma variação`}
                  className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-muted active:bg-accent/15 active:text-accent">
                  <Icone nome="trocar" tamanho={18} />
                </button>
                <button onClick={() => setRemoverEx(g.exercicioId)}
                  aria-label={`Tirar ${ex?.nome ?? 'exercicio'} do treino`}
                  className="w-11 h-11 shrink-0 flex items-center justify-center rounded-lg text-muted active:bg-bad/15 active:text-bad">
                  <Icone nome="lixeira" tamanho={16} />
                </button>
              </div>

              {ex?.nota && <NotaExercicio ex={ex} variante="treino" />}

              {(() => {
                const sug = sugerirCarga(ant, item?.repsAlvo, ex?.equipamento)
                const pendentes = g.series.filter(({ s }) => !s.feito && !s.aquecimento)
                if (!sug || dispensadas.includes(g.exercicioId)) return null
                if (!pendentes.some(({ s }) => s.carga < sug.carga)) return null
                const piso = faixaDeReps(item?.repsAlvo)?.min
                return (
                  <div className="flex items-center gap-2.5 mb-3 p-2.5 pl-3 rounded-xl bg-good/10 border border-good/30 anim-pop">
                    <Icone nome="foguete" tamanho={18} className="text-good shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[12.5px] font-bold text-good leading-tight">Hora de subir: {nq(sug.carga)} kg</p>
                      <p className="text-[11px] text-muted leading-snug mt-0.5">
                        Da última vez você fez {sug.topo}+ reps em todas as séries com {nq(sug.anterior)} kg.
                      </p>
                    </div>
                    <Btn size="sm" variant="primary" className="shrink-0"
                      onClick={() => aplicarCarga(g.exercicioId, sug.carga, piso)}>Usar</Btn>
                    <button onClick={() => setDispensadas(d => [...d, g.exercicioId])}
                      aria-label="Dispensar sugestão" className="w-7 h-9 -mr-1 shrink-0 text-muted flex items-center justify-center">
                      <Icone nome="x" tamanho={14} />
                    </button>
                  </div>
                )
              })()}

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 max-[359px]:gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  <span className="w-8 text-center shrink-0">Set</span>
                  <span className="flex-[1.3] text-center">Carga (kg)</span>
                  <span className="flex-1 text-center">Reps</span>
                  <span className="w-10 shrink-0" />
                </div>
                {g.series.map(({ s, i }) => (
                  <LinhaSerie
                    key={i} serie={s}
                    ehRecorde={!s.aquecimento && rec.carga > 0
                      && (s.carga > rec.carga || s.carga * s.reps > rec.volume)}
                    onCarga={v => alterar(i, { carga: v })}
                    onReps={v => alterar(i, { reps: v })}
                    onMarcar={() => marcar(i)}
                    onAquecimento={() => alterar(i, { aquecimento: !s.aquecimento })}
                    onRemover={() => removerSerie(i)}
                  />
                ))}
              </div>

              <button onClick={() => addSerie(g.exercicioId)}
                className="w-full mt-2 h-11 rounded-xl text-[12.5px] font-semibold text-muted bg-surface-2/60 active:bg-surface-2">
                + Adicionar série
              </button>
            </Card>
            </div>
          )
        })}

        {grupos.length > 0 && (
          <Btn className="w-full" onClick={() => setSeletor(true)}>+ Adicionar exercício</Btn>
        )}
        <Btn variant="ghost" className="w-full" onClick={() => setNotas(true)}>
          {sessao.notas ? 'Editar anotação do treino' : 'Anotação do treino'}
        </Btn>
        <button onClick={() => cancelar.pedir(sessao)}
          className="w-full h-11 rounded-xl text-[13px] font-semibold text-bad/85 active:bg-bad/10">
          Cancelar treino
        </button>
      </div>

      {/* -------- descanso -------- */}
      {descanso.ativo && (
        <div className="fixed left-3 right-3 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] z-40 max-w-[534px] mx-auto anim-up">
          <div className={`rounded-2xl border shadow-2xl overflow-hidden ${
            descanso.restante === 0 ? 'bg-good/20 border-good/50' : 'bg-surface border-line'
          }`}>
            <div className="flex items-center gap-3 px-4 py-3">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-muted font-semibold">Descanso</p>
                <p className={`text-2xl font-black tabular-nums leading-tight ${
                  descanso.restante === 0 ? 'text-good' : 'text-txt'
                }`}>
                  {descanso.restante === 0 ? 'Bora!' : tempo(descanso.restante)}
                </p>
              </div>
              <div className="flex-1" />
              <Btn size="sm" onClick={() => descanso.somar(15)}>+15s</Btn>
              <Btn size="sm" variant="primary" onClick={descanso.parar}>Pular</Btn>
            </div>
          </div>
        </div>
      )}

      {/* -------- sheets -------- */}
      <Seletor aberto={seletor} fechar={() => setSeletor(false)}
        jaEscolhidos={grupos.map(g => g.exercicioId)}
        onEscolher={async ex => {
          const ant = await ultimasSeries(ex.id)
          const novas: SerieLog[] = [1, 2, 3].map(n => {
            const a = serieAnterior(ant, n - 1)
            return { exercicioId: ex.id, serie: n, reps: a?.reps ?? 0, carga: a?.carga ?? 0, feito: false }
          })
          await mudarSeries(atuais => [...atuais, ...novas])
          setAnteriores(a => ({ ...a, [ex.id]: ant }))
          setRecordes(r => ({ ...r, [ex.id]: SEM_RECORDE }))
          recordeDe(ex.id).then(rec => setRecordes(r => ({ ...r, [ex.id]: rec })))
          setSeletor(false)
        }} />

      <TrocarExercicio exercicioId={trocaPeloCatalogo ? null : trocando} fechar={fecharTroca}
        noTreino={grupos.map(g => g.exercicioId).filter(x => x !== trocando)}
        nota={notaTroca(sessao.series.filter(s => s.exercicioId === trocando))}
        verTodos={() => setTrocaPeloCatalogo(true)}
        onEscolher={ex => { if (trocando) trocarExercicio(trocando, ex.id) }} />
      <Seletor aberto={!!trocando && trocaPeloCatalogo} fechar={fecharTroca} titulo="Trocar por outro exercício"
        jaEscolhidos={grupos.map(g => g.exercicioId).filter(x => x !== trocando)}
        onEscolher={ex => { if (trocando) trocarExercicio(trocando, ex.id) }} />

      <CalculadoraAnilhas aberto={!!anilhas} fechar={() => setAnilhas(null)}
        carga={(() => {
          const doEx = sessao.series.filter(s => s.exercicioId === anilhas)
          return (doEx.find(s => !s.feito && !s.aquecimento) ?? doEx[doEx.length - 1])?.carga ?? 0
        })()}
        // so oferece gravar se ainda tem serie pra fazer - com tudo feito, o botao nao mudaria nada
        onUsar={sessao.series.some(s => s.exercicioId === anilhas && !s.feito && !s.aquecimento)
          ? c => { if (anilhas) aplicarCarga(anilhas, c) }
          : undefined} />

      <Sheet aberto={notas} fechar={() => setNotas(false)} titulo="Anotações do treino">
        <Textarea rows={6} defaultValue={sessao.notas ?? ''}
          placeholder="Como foi? Dor, energia, o que mudar na próxima..."
          onBlur={e => db.sessoes.update(id, { notas: e.target.value, atualizadoEm: Date.now() })} />
        <Btn variant="primary" className="w-full mt-3" onClick={() => setNotas(false)}>Pronto</Btn>
      </Sheet>

      <Confirmar aberto={!!removerEx} perigo titulo="Tirar do treino?"
        texto={(() => {
          if (!removerEx) return undefined
          const nome = mapaEx.get(removerEx)?.nome ?? 'Esse exercício'
          const feitasEx = sessao.series.filter(s => s.exercicioId === removerEx && s.feito).length
          return feitasEx > 0
            ? `${nome} sai do treino de hoje e ${feitasEx === 1
                ? 'a série já marcada não vai contar'
                : `as ${feitasEx} séries já marcadas não vão contar`}.`
            : `${nome} sai do treino de hoje. Dá pra adicionar de novo depois.`
        })()}
        onNao={() => setRemoverEx(null)}
        onSim={async () => {
          const nome = mapaEx.get(removerEx!)?.nome
          await removerExercicio(removerEx!)
          setRemoverEx(null)
          toast(nome ? `${nome} saiu do treino` : 'Exercício removido', 'ok')
        }} />

      {deTrabalho > 0 ? (
        <Confirmar aberto={confirmarFim} titulo="Finalizar treino?"
          texto={feitas < totalSeries
            ? `Você fez ${feitas} de ${totalSeries} séries. As não marcadas não contam.`
            : `${feitas} séries concluídas. Mandou bem.`}
          onSim={finalizar} onNao={() => setConfirmarFim(false)} />
      ) : (
        <Confirmar aberto={confirmarFim} perigo titulo="Descartar treino?"
          texto={feitas > 0
            ? 'Só séries de aquecimento foram marcadas, e elas não contam como treino. Nada vai ser salvo.'
            : 'Nenhuma série foi marcada, então não há treino pra salvar.'}
          onNao={() => setConfirmarFim(false)}
          onSim={async () => {
            setConfirmarFim(false)
            await cancelar.executar(sessao)
          }} />
      )}

      {/*
        O X tinha uma pergunta so ("Sair do treino?") que descartava ou nao
        conforme houvesse serie marcada - quem entrou sem querer nao sabia que
        sair ja cancelava, e quem marcou uma serie nao tinha como cancelar.
        Agora as duas saidas estao escritas.
      */}
      <Sheet aberto={sair} fechar={() => setSair(false)} titulo="Sair do treino">
        <p className="text-[12.5px] text-muted mb-4 px-1">
          {feitas > 0
            ? `${feitas} de ${totalSeries} séries marcadas até agora.`
            : 'Nenhuma série marcada ainda.'}
        </p>
        <Btn className="w-full" onClick={() => nav('/')}>Continuar depois</Btn>
        <p className="text-[11.5px] text-muted mt-1.5 mb-4 px-1 leading-relaxed">
          O treino fica em andamento. Volte por ele na tela inicial.
        </p>
        <Btn variant="danger" className="w-full" onClick={() => { setSair(false); cancelar.pedir(sessao) }}>
          Cancelar treino
        </Btn>
        <p className="text-[11.5px] text-muted mt-1.5 px-1 leading-relaxed">
          Descarta o treino: nada fica salvo nem conta XP. Dá pra desfazer logo em seguida.
        </p>
      </Sheet>
      {cancelar.dialogo}

      {resumo && <TelaResumo resumo={resumo} sessao={sessao} onFechar={() => nav('/')} mapaEx={mapaEx} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function LinhaSerie({ serie, ehRecorde, onCarga, onReps, onMarcar, onAquecimento, onRemover }: {
  serie: SerieLog; ehRecorde: boolean
  onCarga: (v: number) => void; onReps: (v: number) => void
  onMarcar: () => void; onAquecimento: () => void; onRemover: () => void
}) {
  const [menu, setMenu] = useState(false)
  return (
    <>
      <div className={`flex items-center gap-2 max-[359px]:gap-1.5 rounded-xl transition-colors ${
        serie.feito ? 'bg-good/10' : ''
      }`}>
        <button onClick={() => setMenu(true)} aria-label={`Opções da série ${serie.serie}`}
          className={`w-9 max-[359px]:w-7 h-11 shrink-0 rounded-lg text-[12px] font-bold ${
            serie.aquecimento ? 'text-warn' : serie.feito ? 'text-good' : 'text-muted'
          }`}>
          {serie.aquecimento ? 'A' : serie.serie}
        </button>

        <NumInput valor={serie.carga} onChange={onCarga} passo={2.5} feito={serie.feito} destaque={ehRecorde}
          rotulo={`carga da série ${serie.serie}, em kg`} max={CARGA_MAX} largo />
        <NumInput valor={serie.reps} onChange={onReps} passo={1} feito={serie.feito} inteiro
          rotulo={`repetições da série ${serie.serie}`} max={REPS_MAX} />

        <button onClick={onMarcar} aria-pressed={serie.feito}
          aria-label={`Série ${serie.serie}${serie.aquecimento ? ' (aquecimento)' : ''} feita`}
          className={`w-11 h-11 shrink-0 rounded-xl border-2 flex items-center justify-center transition-all active:scale-90 ${
            serie.feito
              ? 'bg-good border-good text-[#0a0714]'
              : 'border-line text-muted active:border-accent'
          }`}>
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 6L9 17l-5-5" />
          </svg>
        </button>
      </div>

      <Sheet aberto={menu} fechar={() => setMenu(false)} titulo={`Série ${serie.serie}`}>
        <Btn className="w-full mb-2" onClick={() => { onAquecimento(); setMenu(false) }}>
          {serie.aquecimento ? 'Marcar como série normal' : 'Marcar como aquecimento'}
        </Btn>
        <p className="text-[11.5px] text-muted mb-4 px-1 leading-relaxed">
          Séries de aquecimento não contam volume, nem XP, nem recorde.
        </p>
        <Btn variant="danger" className="w-full" onClick={() => { onRemover(); setMenu(false) }}>
          Remover essa série
        </Btn>
      </Sheet>
    </>
  )
}

function NumInput({ valor, onChange, passo, feito, inteiro, destaque, rotulo, max, largo }: {
  valor: number; onChange: (v: number) => void; passo: number
  feito?: boolean; inteiro?: boolean; destaque?: boolean
  /** O que o campo e, pra leitor de tela: "carga da série 2, em kg". */
  rotulo: string
  /**
   * Mais espaco que o vizinho. A carga tem ate 5 caracteres ("102,5") e as
   * repeticoes quase sempre 1 ou 2: dividindo meio a meio, num celular de
   * 360 px sobravam 29 px pro numero e a carga aparecia cortada - justo o
   * numero que a pessoa confere antes de marcar a serie.
   */
  largo?: boolean
  /**
   * Teto do que se digita. Sem ele, "10000" no lugar de "100" virava recorde,
   * inflava o volume e podia liberar a conquista de 1 milhao de kg - e um "-5"
   * digitado (o botao de menos para no zero, o teclado nao) dava volume negativo.
   */
  max: number
}) {
  const limitar = (v: number) => clamp(Number.isFinite(v) ? v : 0, 0, max)
  return (
    <div className={`${largo ? 'flex-[1.3]' : 'flex-1'} min-w-0 flex items-center rounded-xl bg-bg-soft border border-line overflow-hidden h-11`}>
      <button onClick={() => onChange(limitar(Number((valor - passo).toFixed(2))))}
        aria-label={`Diminuir ${rotulo}`}
        className="w-8 max-[359px]:w-6 h-full shrink-0 text-muted text-base active:bg-surface-2">-</button>
      <input
        type="number" inputMode="decimal" aria-label={rotulo[0].toUpperCase() + rotulo.slice(1)}
        value={valor === 0 ? '' : valor} placeholder="0"
        min={0} max={max}
        onChange={e => {
          const v = limitar(Number(e.target.value || 0))
          onChange(inteiro ? Math.round(v) : v)
        }}
        // 16px: com 15 o iPhone dava zoom na tela a cada carga digitada (ver inputBase em ui.tsx)
        className={`flex-1 min-w-0 h-full text-center bg-transparent font-bold text-base outline-none tabular-nums ${
          destaque ? 'text-xp' : feito ? 'text-good' : 'text-txt'
        }`} />
      <button onClick={() => onChange(limitar(Number((valor + passo).toFixed(2))))}
        aria-label={`Aumentar ${rotulo}`}
        className="w-8 max-[359px]:w-6 h-full shrink-0 text-muted text-base active:bg-surface-2">+</button>
    </div>
  )
}

/* ------------------------------------------------------------------ */

function TelaResumo({ resumo, sessao, onFechar, mapaEx }: {
  resumo: ResumoSessao
  sessao: TSessao
  onFechar: () => void
  mapaEx: Map<string, { nome: string }>
}) {
  const { toast } = useUI()
  const nomeDe = (id: string) => mapaEx.get(id)?.nome ?? 'Exercício'

  async function compartilhar() {
    const texto = textoDoTreino({
      nome: sessao.nome,
      data: dataCurta(isoDia(new Date(sessao.inicio))),
      duracao: duracao(resumo.duracaoMs),
      series: sessao.series,
      nomeDe,
      recordes: resumo.prs.map(pr => `${nomeDe(pr.exercicioId)} ${pr.tipo === 'carga'
        ? `${nq(pr.valor)} kg` : `${nq(pr.carga ?? 0)} kg x ${pr.reps}`}`),
    })
    const r = await compartilharTexto(sessao.nome, texto)
    if (r === 'copiado') toast('Treino copiado', 'ok', 'Cole no WhatsApp ou onde quiser')
    else if (r === 'falhou') toast('Não deu pra compartilhar daqui', 'erro')
  }

  return (
    <div className="fixed inset-0 z-[65] bg-bg overflow-y-auto">
      <div className="max-w-[560px] mx-auto px-6 safe-pt-10 safe-pb-10">
        <div className="text-center mb-8 anim-pop">
          <div className="flex justify-center mb-4 text-accent"><Icone nome="chama" tamanho={60} traco={1.5} /></div>
          <h1 className="text-3xl font-black mb-1.5">Treino concluído</h1>
          <p className="text-sm text-muted">{sessao.nome}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <Estatistica rotulo="Duração" valor={duracao(resumo.duracaoMs)} />
          <Estatistica rotulo="Séries" valor={String(resumo.series)} />
          <Estatistica rotulo="Volume" valor={peso(resumo.volume)} />
          <Estatistica rotulo="XP ganho" valor={`+${n0(resumo.ganho.xp)}`} destaque />
        </div>

        {resumo.prs.length > 0 && (
          <div className="rounded-2xl border border-xp/40 bg-xp/8 p-4 mb-4">
            <p className="text-[11px] font-bold uppercase tracking-widest text-xp mb-3">
              {resumo.prs.length} recorde{resumo.prs.length > 1 ? 's' : ''} pessoal{resumo.prs.length > 1 ? 'is' : ''}
            </p>
            <div className="space-y-2.5">
              {resumo.prs.map(pr => (
                <div key={pr.exercicioId} className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold truncate">
                      {mapaEx.get(pr.exercicioId)?.nome ?? 'Exercício'}
                    </p>
                    <p className="text-[11px] uppercase tracking-wider text-muted">
                      {pr.tipo === 'carga' ? 'carga' : 'melhor série'}
                    </p>
                  </div>
                  <span className="text-[13px] font-bold text-xp shrink-0 tabular-nums text-right">
                    {pr.tipo === 'carga'
                      ? `${pr.anterior} → ${pr.valor} kg`
                      : `${pr.carga} kg x ${pr.reps}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <Btn size="lg" className="w-full mb-2.5" onClick={compartilhar}>
          <Icone nome="compartilhar" tamanho={17} /> Compartilhar treino
        </Btn>
        <Btn variant="primary" size="lg" className="w-full" onClick={onFechar}>Voltar ao início</Btn>
      </div>
    </div>
  )
}

function Estatistica({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="rounded-2xl bg-surface border border-line/70 p-4">
      <p className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">{rotulo}</p>
      <p className={`text-xl font-black tabular-nums ${destaque ? 'text-xp' : 'text-txt'}`}>{valor}</p>
    </div>
  )
}
