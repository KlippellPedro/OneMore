import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { db, uid, restaurarLinhas } from '../db'
import { useRotinas, useRotinasArquivadas, useMapaExercicios, useSessaoAtiva } from '../state/hooks'
import {
  iniciarSessao, atribuirDia, restaurarRotina, arquivarRotina, desarquivarRotina, apagarArquivadas,
} from '../lib/acoes/acoes'
import { corGrupo, nomeGrupo } from '../db/catalogoExercicios'
import { Titulo } from '../components/Cabecalho'
import { Card, Btn, Vazio, Confirmar, Sheet, Campo, Input, Chip, Secao } from '../components/ui'
import { useTelaLarga } from '../lib/app/telaLarga'
import { useMouse, gestosDe } from '../lib/app/ponteiro'
import { aplicarArrasto } from '../lib/treino/arrastarDia'
import { useUI, vibrar } from '../state/ui'
import { diaCurto, diaLongo, pl } from '../lib/app/format'
import { Icone } from '../components/Icone'
import { SemanasSalvas } from '../components/SemanasSalvas'
import { Recebidos } from '../components/Recebidos'
import { CartaoTreinoEmAndamento } from '../components/CancelarTreino'
import { SheetEnviar } from '../components/SheetEnviar'
import { pacoteDaSemanaAtual } from '../lib/social/envios'
import { VolumeSemanal } from '../components/VolumeSemanal'
import { duracaoEstimada } from '../lib/treino/treino'
import type { GrupoMuscular, Rotina } from '../db/types'

const CORES = ['#8b6dd6', '#4f9aad', '#4caf87', '#c9a049', '#bd7095', '#c25f70', '#7b81be', '#a86eaf']

/** Semana comecando na segunda, que e como as pessoas pensam em treino. */
const SEMANA = [1, 2, 3, 4, 5, 6, 0]

/** Que dia da Semana esta sob o ponteiro? Cada card de dia leva `data-dia`. */
function diaSobOPonteiro(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-dia]')
  return el ? Number(el.dataset.dia) : null
}

export default function Treinos() {
  const nav = useNavigate()
  const { toast } = useUI()
  const rotinas = useRotinas()
  const arquivadas = useRotinasArquivadas()
  const mapaEx = useMapaExercicios()
  const sessaoAtiva = useSessaoAtiva()

  const [novo, setNovo] = useState(false)
  const [nome, setNome] = useState('')
  const [cor, setCor] = useState(CORES[0])
  const [apagar, setApagar] = useState<string | null>(null)
  /** Rotina arquivada que vai ser apagada de vez. */
  const [apagarDeVez, setApagarDeVez] = useState<Rotina | null>(null)
  /** Confirmacao do "Apagar todos" dos Arquivados. */
  const [limparArquivados, setLimparArquivados] = useState(false)

  /** Apaga de vez e oferece o Desfazer - nenhum dos dois caminhos fica sem volta. */
  async function apagarDosArquivados(ids?: string[]) {
    const linhas = await apagarArquivadas(ids)
    if (!linhas.length) return
    vibrar()
    toast(linhas.length === 1 ? `${linhas[0].nome} apagado` : `${pl(linhas.length, 'treino')} apagados`, 'ok', undefined, {
      rotulo: 'Desfazer', fazer: () => { restaurarLinhas('rotinas', linhas) },
    })
  }
  const [diaAberto, setDiaAberto] = useState<number | null>(null)
  const [vista, setVista] = useState<'semana' | 'rotinas'>('semana')
  // no PC Semana e Rotinas aparecem juntas; a escolha por chip e coisa do celular
  const larga = useTelaLarga()
  const mostrarSemana = larga || vista === 'semana'
  const mostrarRotinas = larga || vista === 'rotinas'
  const [enviar, setEnviar] = useState(false)
  /** 'semana' = todas as rotinas ativas; senao, o id de uma rotina. */
  const [oQue, setOQue] = useState<string>('semana')

  const hojeDia = new Date().getDay()
  const doDia = (d: number) => rotinas.find(r => r.dias?.includes(d))

  /* ---------------- arrastar uma rotina pra um dia da Semana (so no PC) ---------------- */

  // quem usa mouse le "clique", nao "toque"
  const mouse = useMouse()
  const g = gestosDe(mouse)
  const [arrasto, setArrasto] = useState<{
    rotinaId: string; deDia: number | null; x: number; y: number; sobre: number | null
  } | null>(null)
  const ponteiro = useRef({ x: 0, y: 0 })
  // as rotinas de AGORA: o arrasto comeca num render e termina em outro
  const rotinasRef = useRef(rotinas)
  useEffect(() => { rotinasRef.current = rotinas })
  // desliga os ouvintes do arrasto em andamento (sair da tela no meio nao pode deixar nenhum pra tras)
  const encerrar = useRef<() => void>(() => {})
  useEffect(() => () => encerrar.current(), [])

  const arrastando = arrasto != null
  useEffect(() => {
    if (!arrastando) return
    document.body.classList.add('arrastando')
    // perto da borda a pagina rola sozinha: a Semana fica no alto e a rotina pode estar la embaixo
    let quadro = 0
    const volta = () => {
      const { x, y } = ponteiro.current
      const borda = 90
      const dy = y < borda ? -Math.ceil((borda - y) / 6)
        : y > window.innerHeight - borda ? Math.ceil((y - (window.innerHeight - borda)) / 6) : 0
      if (dy) {
        window.scrollBy(0, dy)
        setArrasto(a => a && { ...a, sobre: diaSobOPonteiro(x, y) })
      }
      quadro = requestAnimationFrame(volta)
    }
    quadro = requestAnimationFrame(volta)
    return () => { cancelAnimationFrame(quadro); document.body.classList.remove('arrastando') }
  }, [arrastando])

  /**
   * Solta a rotina num dia. A regra (quem fica com o dia, quem troca) mora em
   * lib/treino/arrastarDia; aqui so grava e oferece o Desfazer - mexer na semana sem
   * volta e o tipo de erro que custa treino.
   */
  async function soltarNoDia(rotinaId: string, deDia: number | null, paraDia: number) {
    const ativas = rotinasRef.current
    const r = aplicarArrasto(ativas, { rotinaId, deDia, paraDia })
    if (!r.mudancas.length) return
    await db.transaction('rw', db.rotinas, async () => {
      const agora = Date.now()
      for (const m of r.mudancas) await db.rotinas.update(m.id, { dias: m.depois, atualizadoEm: agora })
    })
    vibrar()
    const nome = ativas.find(x => x.id === rotinaId)?.nome ?? 'Treino'
    const sub = r.troca ? `${r.troca.com} foi pra ${diaLongo(deDia!)}`
      : r.desalojada ? `${r.desalojada.nome} saiu de ${diaLongo(r.desalojada.dia)}` : undefined
    toast(`${nome} foi pra ${diaLongo(paraDia)}`, 'ok', sub, {
      rotulo: 'Desfazer',
      fazer: async () => {
        await db.transaction('rw', db.rotinas, async () => {
          const agora = Date.now()
          for (const m of r.mudancas) {
            if (await db.rotinas.get(m.id)) await db.rotinas.update(m.id, { dias: m.antes, atualizadoEm: agora })
          }
        })
      },
    })
  }

  /**
   * Comeca a esperar um arrasto. Na alca da rotina ele comeca na hora; no card de
   * um dia so depois de mexer 6px - senao todo clique pra escolher o treino
   * viraria um arrasto. Os eventos ficam no window: o card pode sair do lugar
   * no meio do arrasto (a lista muda) e o navegador soltaria o ponteiro dele.
   */
  function pressionar(e: RPointerEvent, rotinaId: string, deDia: number | null, naAlca: boolean) {
    if (e.button !== 0 || !larga) return
    // botao ou link dentro do card (o Treinar) e dele, nao do arrasto
    if (!naAlca && e.target instanceof Element && e.target.closest('button, a')) return
    if (naAlca) e.preventDefault()   // sem isso a alca vira selecao de texto e rolagem
    encerrar.current()
    const origem = { x: e.clientX, y: e.clientY }
    const id = e.pointerId
    let ativo = false

    const comecar = (x: number, y: number) => {
      ativo = true
      ponteiro.current = { x, y }
      setArrasto({ rotinaId, deDia, x, y, sobre: diaSobOPonteiro(x, y) })
    }
    const terminar = () => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', cancelar)
      window.removeEventListener('keydown', tecla)
      encerrar.current = () => {}
      setArrasto(null)
    }
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      if (!ativo) {
        if (Math.hypot(ev.clientX - origem.x, ev.clientY - origem.y) >= 6) comecar(ev.clientX, ev.clientY)
        return
      }
      ponteiro.current = { x: ev.clientX, y: ev.clientY }
      setArrasto(a => a && { ...a, x: ev.clientX, y: ev.clientY, sobre: diaSobOPonteiro(ev.clientX, ev.clientY) })
    }
    const soltar = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      terminar()
      if (!ativo) return   // nao chegou a arrastar: foi so um clique
      // o clique que vem logo depois do soltar nao pode abrir a escolha do dia
      const engolir = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault() }
      window.addEventListener('click', engolir, true)
      setTimeout(() => window.removeEventListener('click', engolir, true), 0)
      const dia = diaSobOPonteiro(ev.clientX, ev.clientY)
      if (dia != null) soltarNoDia(rotinaId, deDia, dia)
    }
    const cancelar = (ev: PointerEvent) => { if (ev.pointerId === id) terminar() }
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape') terminar() }

    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', cancelar)
    window.addEventListener('keydown', tecla)
    encerrar.current = terminar
    if (naAlca) comecar(e.clientX, e.clientY)
  }

  async function criar() {
    if (!nome.trim()) return toast('Da um nome pro treino', 'erro')
    const id = uid()
    await db.rotinas.put({
      id, nome: nome.trim(), cor, dias: [], itens: [],
      ordem: rotinas.length, arquivada: 0, atualizadoEm: Date.now(),
    })
    setNovo(false); setNome(''); setCor(CORES[0])
    nav(`/treinos/${id}`)
  }

  async function comecar(r: Rotina) {
    if (!r.itens.length) return toast('Esse treino está vazio', 'erro', 'Adicione exercícios primeiro')
    vibrar(20)
    nav(`/sessao/${await iniciarSessao(r)}`)
  }

  async function duplicar(r: Rotina) {
    await db.rotinas.put({
      ...r,
      id: uid(),
      nome: r.nome + ' (copia)',
      dias: [],
      itens: r.itens.map(i => ({ ...i })),
      ordem: rotinas.length,
      arquivada: 0,
      atualizadoEm: Date.now(),
    })
    vibrar()
    toast('Treino duplicado', 'ok')
  }

  return (
    <div>
      <Titulo titulo="Treino" sub={pl(rotinas.length, 'rotina')}
        acao={
          <div className="flex items-center gap-1.5">
            {rotinas.length > 0 && (
              <button onClick={() => { setOQue('semana'); setEnviar(true) }} aria-label="Mandar treino pra amigo"
                className="toque h-9 px-2.5 rounded-xl flex items-center gap-1.5 text-[12.5px] font-semibold text-muted active:bg-surface-2">
                <Icone nome="compartilhar" tamanho={16} /> Mandar
              </button>
            )}
            <Btn variant="primary" size="sm" onClick={() => setNovo(true)}>+ Novo</Btn>
          </div>
        } />

      <div className="px-4">
        <Recebidos tipo="treino" />

        {sessaoAtiva && <CartaoTreinoEmAndamento sessao={sessaoAtiva} className="mb-4 lg:max-w-[520px]" />}

        {/* -------- biblioteca de programas -------- */}
        <Card className="p-4 mb-3 border-accent/25 lg:max-w-[520px]" onClick={() => nav('/treinos/programas')}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl grad-accent flex items-center justify-center text-white">
              <Icone nome="prancheta" tamanho={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">Programas prontos</p>
              <p className="text-[11.5px] text-muted mt-0.5">
                PPL, Upper/Lower, Full Body, Arnold, 5x5 e mais
              </p>
            </div>
            <span className="text-accent shrink-0">›</span>
          </div>
        </Card>

        {/* o catalogo de exercicios saiu do Perfil: a porta dele agora e aqui (no PC tambem esta na barra lateral) */}
        <Card className="p-3.5 mb-6 lg:max-w-[520px] lg:hidden" onClick={() => nav('/exercicios')}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-surface-2 flex items-center justify-center text-muted">
              <Icone nome="halter" tamanho={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">Exercícios</p>
              <p className="text-[11.5px] text-muted mt-0.5">Ver, favoritar, adicionar vídeo e criar novos</p>
            </div>
            <span className="text-muted shrink-0">›</span>
          </div>
        </Card>

        {/* -------- semana / rotinas: no celular uma de cada vez, no PC as duas juntas -------- */}
        <div className="flex items-center justify-between mb-2.5 px-1 lg:hidden">
          <div className="flex gap-2">
            <Chip ativo={vista === 'semana'} onClick={() => setVista('semana')}>Semana</Chip>
            <Chip ativo={vista === 'rotinas'} onClick={() => setVista('rotinas')}>Rotinas</Chip>
          </div>
          {vista === 'semana' && <span className="text-[11px] text-muted">toque pra trocar</span>}
        </div>

        {larga ? (
          <Secao titulo="Sua semana"
            acao={<span className="text-[11px] text-muted">
              {g.toque} num dia pra escolher o treino{mouse && ', ou arraste uma rotina até ele'}
            </span>}>
            <div className="grid grid-cols-7 gap-2">
              {SEMANA.map(d => {
                const r = doDia(d)
                const ehHoje = d === hojeDia
                return (
                  <div key={d} role="button" tabIndex={0} onClick={() => setDiaAberto(d)}
                    data-dia={d}
                    onPointerDown={r ? e => pressionar(e, r.id, d, false) : undefined}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDiaAberto(d) } }}
                    aria-label={`${diaLongo(d)}: ${r ? r.nome : 'descanso'}. Escolher o treino do dia`}
                    className={`cartao rounded-2xl border p-3 min-h-[132px] flex flex-col text-left transition hover:brightness-110 select-none ${
                      ehHoje ? 'border-accent/60' : 'border-line/70'
                    } ${
                      !arrasto ? ''
                        : arrasto.sobre === d ? 'outline outline-2 -outline-offset-2 outline-accent'
                        : 'outline outline-1 -outline-offset-2 outline-dashed outline-accent/40'
                    } ${arrasto?.deDia === d ? 'opacity-50' : ''}`}>
                    <span className={`text-[12px] font-bold ${ehHoje ? 'text-accent' : 'text-muted'}`}>
                      {diaCurto(d)}{ehHoje && ' - hoje'}
                    </span>
                    {r ? (
                      <>
                        <span className="h-1 w-8 rounded-full mt-2 mb-2" style={{ background: r.cor }} />
                        <p className="text-[13.5px] font-semibold leading-tight line-clamp-3">{r.nome}</p>
                        <p className="text-[11px] text-muted mt-1">
                          {pl(r.itens.length, 'exercício')}
                          {r.itens.length > 0 && ` - ~${duracaoEstimada(r.itens)} min`}
                        </p>
                        {ehHoje && r.itens.length > 0 && (
                          <div className="mt-auto pt-2" onClick={e => e.stopPropagation()}>
                            <Btn size="sm" variant="primary" className="w-full" onClick={() => comecar(r)}>Treinar</Btn>
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-[13px] text-muted/80 mt-2">Descanso</span>
                    )}
                  </div>
                )
              })}
            </div>
          </Secao>
        ) : vista === 'semana' && (
          <Card className="overflow-hidden mb-6">
            {SEMANA.map(d => {
              const r = doDia(d)
              const ehHoje = d === hojeDia
              return (
                <div key={d} role="button" tabIndex={0} onClick={() => setDiaAberto(d)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setDiaAberto(d) }}
                  className={`w-full flex items-center gap-3 px-3.5 py-3 border-b border-line/40 last:border-0 text-left active:bg-surface-2 cursor-pointer ${
                    ehHoje ? 'bg-accent/8' : ''
                  }`}>
                  <span className={`w-10 shrink-0 text-[12px] font-bold ${ehHoje ? 'text-accent' : 'text-muted'}`}>
                    {diaCurto(d)}
                  </span>
                  {r ? (
                    <>
                      <span className="w-1 self-stretch rounded-full shrink-0 min-h-[32px]" style={{ background: r.cor }} />
                      <div className="flex-1 min-w-0 py-0.5">
                        <p className="text-[13.5px] font-semibold leading-tight line-clamp-2">{r.nome}</p>
                        <p className="text-[11px] text-muted mt-0.5">
                          {pl(r.itens.length, 'exercício')}
                          {r.itens.length > 0 && ` - ~${duracaoEstimada(r.itens)} min`}
                        </p>
                      </div>
                      {ehHoje && r.itens.length > 0 && (
                        <div onClick={e => e.stopPropagation()}>
                          <Btn size="sm" variant="primary" onClick={() => comecar(r)}>Treinar</Btn>
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="flex-1 text-[13px] text-muted/80">Descanso</span>
                  )}
                </div>
              )
            })}
          </Card>
        )}

        {/* No PC: rotinas a esquerda, o equilibrio e as semanas salvas a direita. No celular as
            duas colunas empilham, e so a que combina com a vista escolhida tem conteudo. */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-x-8 lg:items-start">
          <div className="min-w-0">
            {mostrarRotinas && (() => {
              const lista = rotinas.length === 0 ? (
                <Vazio icone="halter" titulo="Nenhum treino ainda"
                  texto="Pegue um programa pronto ou monte a sua rotina do zero."
                  acao={<Btn variant="primary" onClick={() => nav('/treinos/programas')}>Ver programas</Btn>} />
              ) : (
                <div className="space-y-3 mb-6">
                  {rotinas.map(r => {
                    const grupos = [...new Set(
                      r.itens.map(i => mapaEx.get(i.exercicioId)?.grupo).filter(Boolean) as GrupoMuscular[],
                    )].slice(0, 4)
                    const totalSeries = r.itens.reduce((t, i) => t + i.series, 0)
                    return (
                      <Card key={r.id} className="overflow-hidden">
                        <div className="flex">
                          <div className="w-1.5 shrink-0" style={{ background: r.cor }} />
                          <div className="flex-1 min-w-0 p-4">
                            <div className="flex items-start gap-2 mb-2">
                              <Link to={`/treinos/${r.id}`} className="flex-1 min-w-0">
                                <p className="font-bold text-[15px] leading-tight">{r.nome}</p>
                                <p className="text-[11.5px] text-muted mt-1">
                                  {pl(r.itens.length, 'exercício')} - {pl(totalSeries, 'série')}
                                  {r.itens.length > 0 && ` - ~${duracaoEstimada(r.itens)} min`}
                                  {r.dias?.length ? ' - ' + r.dias.map(diaCurto).join(', ') : ' - sem dia fixo'}
                                </p>
                              </Link>
                              <div className="flex items-center gap-1 shrink-0">
                                {/* so no PC: arrasta pra um dia da Semana. Quem nao usa mouse escolhe o dia tocando nele. */}
                                <button tabIndex={-1} onPointerDown={e => pressionar(e, r.id, null, true)}
                                  aria-label={`Arrastar ${r.nome} pra um dia da semana`}
                                  title="Arraste pra um dia da semana"
                                  style={{ touchAction: 'none' }}
                                  className="hidden lg:flex w-11 h-11 rounded-lg text-muted hover:bg-surface-2 hover:text-txt cursor-grab items-center justify-center">
                                  <Icone nome="arrastar" tamanho={17} preenchido />
                                </button>
                                <button onClick={() => duplicar(r)} aria-label="Duplicar treino"
                                  className="w-11 h-11 rounded-lg text-muted hover:bg-surface-2 active:bg-surface-2 flex items-center justify-center">
                                  <Icone nome="copiar" tamanho={17} />
                                </button>
                                <button onClick={() => setApagar(r.id)} aria-label="Apagar treino"
                                  className="w-11 h-11 rounded-lg text-muted hover:bg-surface-2 active:bg-surface-2 hover:text-bad active:text-bad flex items-center justify-center">
                                  <Icone nome="lixeira" tamanho={17} />
                                </button>
                              </div>
                            </div>

                            {grupos.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-3">
                                {grupos.map(g => (
                                  <span key={g} className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
                                    style={{ background: corGrupo(g) + '22', color: corGrupo(g) }}>
                                    {nomeGrupo(g)}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex gap-2 lg:justify-end">
                              <Btn size="sm" className="flex-1 lg:flex-none lg:px-6" onClick={() => nav(`/treinos/${r.id}`)}>Editar</Btn>
                              <Btn size="sm" variant="primary" className="flex-1 lg:flex-none lg:px-6" onClick={() => comecar(r)}>
                                Começar
                              </Btn>
                            </div>
                          </div>
                        </div>
                      </Card>
                    )
                  })}
                </div>
              )
              // no PC nao ha o chip "Rotinas" dizendo onde se esta: a lista leva titulo
              return larga
                ? <Secao titulo="Rotinas" acao={<span className="text-[11px] text-muted">{pl(rotinas.length, 'rotina')}</span>}>{lista}</Secao>
                : lista
            })()}

            {/* -------- rotinas que sairam da lista ao trocar de programa -------- */}
            {mostrarRotinas && arquivadas.length > 0 && (
              <div className="mb-6">
                <div className="flex items-center justify-between gap-3 mb-1 px-1">
                  <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted">
                    Arquivados
                  </h2>
                  {arquivadas.length > 1 && (
                    <button onClick={() => setLimparArquivados(true)}
                      className="h-8 -my-1 -mr-2 px-2 rounded-lg text-[12px] font-semibold text-muted hover:bg-surface-2 active:bg-surface-2 hover:text-bad active:text-bad flex items-center gap-1.5">
                      <Icone nome="lixeira" tamanho={14} />
                      Apagar todos
                    </button>
                  )}
                </div>
                <p className="text-[11.5px] text-muted leading-relaxed mb-2.5 px-1">
                  Treinos que você apagou ou que saíram quando você trocou de programa. O histórico deles continua intacto.
                </p>
                <Card className="overflow-hidden">
                  {arquivadas.map(r => (
                    <div key={r.id}
                      className="flex items-center gap-3 px-3.5 py-3 border-b border-line/40 last:border-0">
                      <span className="w-1 self-stretch rounded-full shrink-0 min-h-[32px]" style={{ background: r.cor }} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[13.5px] font-semibold leading-tight line-clamp-2">{r.nome}</p>
                        <p className="text-[11px] text-muted mt-0.5">{pl(r.itens.length, 'exercício')}</p>
                      </div>
                      <Btn size="sm" onClick={async () => {
                        await restaurarRotina(r.id)
                        vibrar()
                        toast(`${r.nome} voltou`, 'ok', 'Escolha o dia dela em Semana')
                      }}>Restaurar</Btn>
                      <button onClick={() => setApagarDeVez(r)} aria-label={`Apagar ${r.nome} de vez`}
                        className="w-10 h-10 -mr-1.5 shrink-0 rounded-lg text-muted hover:bg-surface-2 active:bg-surface-2 hover:text-bad active:text-bad flex items-center justify-center">
                        <Icone nome="lixeira" tamanho={16} />
                      </button>
                    </div>
                  ))}
                </Card>
              </div>
            )}
          </div>

          <div className="min-w-0">
            {/* -------- equilibrio da semana -------- */}
            {mostrarSemana && <VolumeSemanal rotinas={rotinas} mapaEx={mapaEx} />}

            {/* -------- o "save" da semana -------- */}
            {mostrarSemana && <SemanasSalvas rotinas={rotinas} />}
          </div>
        </div>

        <Card className="p-4 mt-3 lg:max-w-[520px]" onClick={async () => {
          nav(`/sessao/${await iniciarSessao(undefined, 'Treino livre')}`)
        }}>
          <p className="text-[14px] font-semibold">Treino livre</p>
          <p className="text-[12px] text-muted mt-0.5">Sem rotina. Vai adicionando os exercícios na hora.</p>
        </Card>
      </div>

      {/* -------- a rotina que esta sendo arrastada segue o ponteiro -------- */}
      {arrasto && (() => {
        const r = rotinas.find(x => x.id === arrasto.rotinaId)
        if (!r) return null
        return (
          <div className="fixed z-50 pointer-events-none" style={{ left: arrasto.x + 14, top: arrasto.y + 14 }}>
            <div className="cartao rounded-xl border border-accent/60 shadow-2xl px-3 py-2 flex items-center gap-2.5 max-w-[260px]">
              <span className="w-1 self-stretch rounded-full shrink-0 min-h-[28px]" style={{ background: r.cor }} />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold leading-tight truncate">{r.nome}</p>
                <p className="text-[11px] text-muted">
                  {arrasto.sobre != null ? `Soltar em ${diaLongo(arrasto.sobre)}` : 'Leve até um dia'}
                </p>
              </div>
            </div>
          </div>
        )
      })()}

      {/* -------- escolher o treino do dia -------- */}
      <Sheet aberto={diaAberto != null} fechar={() => setDiaAberto(null)}
        titulo={diaAberto != null ? diaLongo(diaAberto) : ''}>
        <div className="space-y-1.5">
          {rotinas.map(r => {
            const ativo = r.dias?.includes(diaAberto ?? -1)
            return (
              <button key={r.id}
                onClick={async () => {
                  await atribuirDia(diaAberto!, ativo ? null : r.id)
                  vibrar()
                  setDiaAberto(null)
                }}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${
                  ativo ? 'border-accent bg-accent/10' : 'border-line bg-surface'
                }`}>
                <span className="w-1 h-9 rounded-full shrink-0" style={{ background: r.cor }} />
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold truncate">{r.nome}</p>
                  <p className="text-[11.5px] text-muted">{pl(r.itens.length, 'exercício')}</p>
                </div>
                {ativo && <Icone nome="check" tamanho={17} traco={2.4} className="text-accent shrink-0" />}
              </button>
            )
          })}
          <button
            onClick={async () => { await atribuirDia(diaAberto!, null); setDiaAberto(null) }}
            className="w-full p-3 rounded-xl border border-line bg-surface text-left">
            <p className="text-[14px] font-semibold text-muted">Descanso</p>
            <p className="text-[11.5px] text-muted/80">Nenhum treino nesse dia</p>
          </button>
        </div>
      </Sheet>

      <Sheet aberto={novo} fechar={() => setNovo(false)} titulo="Novo treino">
        <Campo label="Nome">
          <Input value={nome} onChange={e => setNome(e.target.value)}
            placeholder="Treino A - Peito e Tríceps" autoFocus />
        </Campo>
        <Campo label="Cor">
          <div className="flex gap-2 flex-wrap">
            {CORES.map(c => (
              <button key={c} onClick={() => setCor(c)} aria-label={`Cor ${c}`} className="w-11 h-11 rounded-xl"
                style={{ background: c, boxShadow: cor === c ? `0 0 0 3px var(--color-bg-soft), 0 0 0 5px ${c}` : undefined }} />
            ))}
          </div>
        </Campo>
        <p className="text-[11.5px] text-muted mb-4 leading-relaxed">
          O dia da semana você escolhe depois, em "Minha semana".
        </p>
        <Btn variant="primary" size="lg" className="w-full" onClick={criar}>
          Criar e escolher exercícios
        </Btn>
      </Sheet>

      <Confirmar aberto={!!apagar} perigo titulo="Apagar treino?"
        texto="Ele sai da lista e vai pros Arquivados, no fim de Rotinas - dá pra restaurar de lá. Os treinos já registrados no histórico continuam."
        onSim={async () => {
          const antes = apagar ? await arquivarRotina(apagar) : null
          setApagar(null)
          if (antes) {
            toast(`${antes.nome} foi pros Arquivados`, 'ok', undefined, {
              rotulo: 'Desfazer', fazer: () => { desarquivarRotina(antes) },
            })
          }
        }}
        onNao={() => setApagar(null)} />

      <Confirmar aberto={!!apagarDeVez} perigo titulo="Apagar de vez?"
        texto={`${apagarDeVez?.nome ?? 'Esse treino'} some dos Arquivados, aqui e nos seus outros aparelhos. Logo depois dá pra desfazer. Os treinos já feitos com ele continuam no histórico.`}
        onSim={async () => {
          const r = apagarDeVez
          setApagarDeVez(null)
          if (r) await apagarDosArquivados([r.id])
        }}
        onNao={() => setApagarDeVez(null)} />

      <Confirmar aberto={limparArquivados} perigo titulo={`Apagar os ${arquivadas.length} arquivados?`}
        texto="Todos somem dos Arquivados, aqui e nos seus outros aparelhos. Logo depois dá pra desfazer. Os treinos já feitos com eles continuam no histórico, e as rotinas da sua semana não são tocadas."
        onSim={async () => {
          setLimparArquivados(false)
          await apagarDosArquivados()
        }}
        onNao={() => setLimparArquivados(false)} />

      <SheetEnviar aberto={enviar} fechar={() => setEnviar(false)} tipo="treino"
        titulo="Mandar treino pra amigo"
        nomeInicial={oQue === 'semana' ? 'Minha semana de treino' : rotinas.find(r => r.id === oQue)?.nome ?? 'Treino'}
        montar={nome => pacoteDaSemanaAtual(nome, oQue === 'semana' ? undefined : [oQue])}>
        <p className="text-[12px] font-medium text-muted mb-1.5">O que mandar</p>
        <div className="flex gap-2 flex-wrap mb-4">
          <Chip ativo={oQue === 'semana'} onClick={() => setOQue('semana')}>Semana inteira</Chip>
          {rotinas.map(r => (
            <Chip key={r.id} ativo={oQue === r.id} onClick={() => setOQue(r.id)}>{r.nome}</Chip>
          ))}
        </div>
      </SheetEnviar>
    </div>
  )
}
