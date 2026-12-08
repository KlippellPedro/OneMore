import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useRedefinirQuando } from '../lib/app/useRedefinirQuando'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, isoDia, diaMais, salvarPerfil } from '../db'
import { usePerfil, useNivel } from '../state/hooks'
import { coletarStats, CONQUISTAS } from '../lib/xp/xp'
import { registrarCorpo, volumeSessao } from '../lib/acoes/acoes'
import { Barras } from '../components/Grafico'
import { GraficoPeso } from '../components/GraficoPeso'
import { useAcompanhamento } from '../state/acompanhamento'
import { previsao } from '../lib/dieta/objetivo'
import { MIN_DIAS_CONFIAVEIS } from '../lib/dieta/tendencia'
import { Titulo } from '../components/Cabecalho'
import { Card, Btn, Sheet, Campo, Input, Barra, Chip, Vazio } from '../components/ui'
import { useUI } from '../state/ui'
import { n0, n1, pl, peso, dataCurta, duracao, dataNumerica } from '../lib/app/format'
import { calcularProgressao, ROTULO_TENDENCIA } from '../lib/xp/progressao'
import { lerMedidas } from '../lib/saude/medidas'
import { useMapaExercicios } from '../state/hooks'
import { ResumoSemana } from '../components/ResumoSemana'
import { AbaConquistas } from '../components/Conquistas'
import { ProximoRank, SheetRanks } from '../components/Ranks'
import { Esqueleto, EsqueletoCartao, EsqueletoNumeros } from '../components/Esqueleto'

type Aba = 'treino' | 'corpo' | 'conquistas'
const ABAS: Aba[] = ['treino', 'corpo', 'conquistas']

export default function Progresso() {
  const nav = useNavigate()
  const { celebrar, toast } = useUI()
  const perfil = usePerfil()
  const { nivel, rank, progresso, xpNoNivel, xpParaProximo } = useNivel()
  // o Perfil aponta pra cá com ?aba=conquistas
  const [params] = useSearchParams()
  const [aba, setAba] = useState<Aba>(() => ABAS.find(a => a === params.get('aba')) ?? 'treino')
  const [registrarPeso, setRegistrarPeso] = useState(false)
  const [verRanks, setVerRanks] = useState(false)

  const mapaEx = useMapaExercicios()
  /**
   * UMA leitura do historico pra a tela toda. Eram tres (estatisticas,
   * progressao e a lista), cada uma trazendo e clonando todos os treinos do
   * IndexedDB - e a tela so aparecia depois da ultima. `undefined` = ainda
   * lendo: o esqueleto fica no lugar em vez de "nenhum treino" por um instante.
   */
  const concluidas = useLiveQuery(() => db.sessoes.where('concluida').equals(1).toArray(), [])
  const carregando = concluidas === undefined
  const sessoes = useMemo(
    () => (concluidas ? [...concluidas].sort((a, b) => b.inicio - a.inicio) : []),
    [concluidas],
  )
  const progressao = useMemo(() => (concluidas ? calcularProgressao(concluidas) : []), [concluidas])
  const stats = useLiveQuery(
    () => (concluidas ? coletarStats(perfil, concluidas) : undefined),
    [concluidas, perfil.xp, perfil.conquistas.length],
  )
  const corpo = useLiveQuery(() => db.corpo.orderBy('data').toArray(), [], []) ?? []
  const { serie, ritmo, gasto, gastoAtual } = useAcompanhamento()
  const tendencia = serie.length ? serie[serie.length - 1].tendencia : null
  // metas batidas das duas ultimas semanas - o resumo semanal conta dia a dia
  const eventos = useLiveQuery(
    () => db.xp.where('data').aboveOrEqual(diaMais(hoje(), -14)).toArray(), [], [],
  ) ?? []

  /* -------- volume por semana (ultimas 8) e frequencia dos ultimos 28 dias --------
   * useMemo: com um ano de treinos isto e centenas de new Date() + isoDia, e
   * rodava de novo a cada toque numa aba ou chip da tela. */
  const { semanas, calendario } = useMemo(() => {
    const out: { rotulo: string; valor: number }[] = []
    const hj = new Date()
    const dias = sessoes.map(x => ({ dia: isoDia(new Date(x.inicio)), x }))
    for (let s = 7; s >= 0; s--) {
      const fim = new Date(hj); fim.setDate(hj.getDate() - s * 7)
      const ini = new Date(fim); ini.setDate(fim.getDate() - 6)
      const a = isoDia(ini), b = isoDia(fim)
      const v = dias
        .filter(({ dia }) => dia >= a && dia <= b)
        .reduce((t, { x }) => t + volumeSessao(x), 0)
      out.push({ rotulo: s === 0 ? 'agora' : `${s}sem`, valor: v })
    }
    const treinados = new Set(dias.map(d => d.dia))
    const cal = Array.from({ length: 28 }, (_, i) => {
      const d = diaMais(hoje(), -(27 - i))
      return { dia: d, treinou: treinados.has(d) }
    })
    return { semanas: out, calendario: cal }
  }, [sessoes])

  const pesoPontos = corpo.filter(c => c.peso).map(c => ({ x: c.data, y: c.peso! }))
  const variacaoPeso = pesoPontos.length > 1
    ? pesoPontos[pesoPontos.length - 1].y - pesoPontos[0].y
    : 0

  return (
    <div>
      <Titulo titulo="Progresso" sub={`Nível ${nivel} - Rank ${rank.nome} [${rank.letra}]`} />

      <div className="px-4">
        {/* -------- cartao de nivel e numeros (no PC, lado a lado) -------- */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-4 lg:mb-4">
        <Card className="p-4 mb-4 lg:mb-0">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <p className="text-[11px] uppercase tracking-widest font-bold flex items-center gap-1.5" style={{ color: rank.cor }}>
                Rank {rank.nome}
                <span className="font-mono px-1.5 rounded border" style={{ borderColor: rank.cor }}>{rank.letra}</span>
              </p>
              <p className="text-[22px] font-black leading-tight">Nível {nivel}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-muted uppercase tracking-wide">XP total</p>
              <p className="text-[18px] font-black text-xp tabular-nums">{n0(perfil.xp)}</p>
            </div>
          </div>
          <Barra valor={progresso} cor={rank.cor} altura={9} brilho />
          <p className="text-[11px] text-muted mt-2">
            {n0(xpParaProximo - xpNoNivel)} XP para o nível {nivel + 1}
          </p>
          <div className="mt-3 pt-3 border-t border-line/50">
            <ProximoRank xp={perfil.xp} aoAbrir={() => setVerRanks(true)} />
          </div>
        </Card>

        {/* -------- numeros -------- */}
        {!stats && <EsqueletoNumeros />}
        {stats && (
          <div className="grid grid-cols-2 gap-2.5 mb-4 lg:mb-0 lg:gap-4 anim-fade">
            <Numero rotulo="Treinos" valor={n0(stats.treinos)} />
            <Numero rotulo="Séries" valor={n0(stats.series)} />
            <Numero rotulo="Volume total" valor={peso(stats.volumeTotal)} />
            <Numero rotulo="Melhor sequência" valor={pl(stats.melhorStreak, 'dia')} destaque={perfil.streak > 2} />
          </div>
        )}
        </div>

        {/* -------- a semana contra a passada -------- */}
        <ResumoSemana sessoes={sessoes} eventos={eventos} hoje={hoje()}
          nivel={{ nivel, rank: rank.nome }} />

        {/* -------- abas -------- */}
        <div className="flex gap-1.5 mb-4 overflow-x-auto">
          <Chip ativo={aba === 'treino'} onClick={() => setAba('treino')}>Treino</Chip>
          <Chip ativo={aba === 'corpo'} onClick={() => setAba('corpo')}>Corpo</Chip>
          <Chip ativo={aba === 'conquistas'} onClick={() => setAba('conquistas')}>
            Conquistas {perfil.conquistas.length}/{CONQUISTAS.length}
          </Chip>
        </div>

        {/* ---------------- TREINO ---------------- */}
        {aba === 'treino' && carregando && (
          <div role="status" aria-label="Carregando" className="space-y-3">
            <EsqueletoCartao className="h-[170px]"><Esqueleto className="h-3 w-1/3 mb-3" /><Esqueleto className="h-[104px] w-full" /></EsqueletoCartao>
            <EsqueletoCartao className="h-[120px]"><Esqueleto className="h-3 w-1/3 mb-3" /><Esqueleto className="h-[64px] w-full" /></EsqueletoCartao>
          </div>
        )}
        {aba === 'treino' && !carregando && (
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-4 anim-fade">
            <Card className="p-4 mb-3 lg:order-1">
              <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-3">
                Volume por semana
              </h2>
              <Barras dados={semanas} altura={110} sufixo="kg levantados por semana" />
            </Card>

            {progressao.length > 0 && (
              <Card className="p-4 mb-3 lg:order-3 lg:self-start lg:sticky lg:top-6">
                <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-1">
                  Seus exercícios
                </h2>
                <p className="text-[11.5px] text-muted leading-relaxed mb-3">
                  Compara a média das últimas 3 sessões com a das 3 anteriores. Média
                  e não último peso: um dia ruim não e estagnacao.
                </p>
                <div className="space-y-1">
                  {progressao.slice(0, 8).map(p => {
                    const t = ROTULO_TENDENCIA[p.tendencia]
                    return (
                      <button key={p.exercicioId} onClick={() => nav(`/exercicios/${p.exercicioId}`)}
                        className="w-full flex items-center gap-3 py-2 text-left active:bg-surface-2 rounded-lg px-1">
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-medium truncate">
                            {mapaEx.get(p.exercicioId)?.nome ?? p.exercicioId}
                          </p>
                          <p className="text-[11px] text-muted">
                            {pl(p.sessoes, 'sessão', 'sessões')} - recorde {n0(p.recorde)} kg
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[12px] font-bold tabular-nums" style={{ color: t.cor }}>
                            {p.tendencia === 'novo' ? '-' : `${p.delta > 0 ? '+' : ''}${n1(p.delta)} kg`}
                          </p>
                          <p className="text-[11px] font-semibold" style={{ color: t.cor }}>{t.texto}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </Card>
            )}

            <Card className="p-4 mb-3 lg:order-2">
              <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-3">
                Últimos 28 dias
              </h2>
              <div className="grid grid-cols-7 gap-1.5">
                {calendario.map(d => (
                  <div key={d.dia}
                    className={`aspect-square lg:aspect-[3/2] rounded-md ${d.treinou ? 'bg-accent' : 'bg-surface-2'} ${
                      d.dia === hoje() ? 'ring-2 ring-txt/40' : ''
                    }`}
                    title={dataNumerica(d.dia)} />
                ))}
              </div>
              <p className="text-[11.5px] text-muted mt-3">
                {pl(calendario.filter(d => d.treinou).length, 'treino')} nas últimas 4 semanas
                {' - '}meta {perfil.metaTreinosSemana * 4}
              </p>
            </Card>

            <div className="lg:order-4 min-w-0">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1 mt-5 lg:mt-0">
              Histórico
            </h2>
            {sessoes.length === 0 ? (
              <Vazio icone="prancheta" titulo="Nenhum treino registrado" texto="Faca o primeiro treino e ele aparece aqui." />
            ) : (
              <div className="space-y-2 pb-4">
                {sessoes.slice(0, 40).map(s => (
                  <Card key={s.id} className="p-3.5" onClick={() => nav(`/historico/${s.id}`)}>
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-[13.5px] font-semibold truncate">{s.nome}</p>
                        <p className="text-[11.5px] text-muted">
                          {dataCurta(isoDia(new Date(s.inicio)))}
                          {s.fim ? ` - ${duracao(s.fim - s.inicio)}` : ''}
                          {' - '}{s.series.filter(g => g.feito).length} séries
                        </p>
                        {s.notas && <p className="text-[11.5px] text-muted/80 mt-1 italic">{s.notas}</p>}
                      </div>
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div>
                          <p className="text-[13px] font-bold">{peso(volumeSessao(s))}</p>
                          <p className="text-[11px] text-xp font-semibold">+{s.xpGanho ?? 0} XP</p>
                        </div>
                        <span className="text-muted">›</span>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
            </div>
          </div>
        )}

        {/* ---------------- CORPO ---------------- */}
        {aba === 'corpo' && (
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-4 lg:items-start">
            <Card className="p-4 mb-3">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted">Peso corporal</h2>
                  <p className="text-[24px] font-black leading-tight mt-1">
                    {n1(perfil.pesoKg)}<span className="text-[13px] text-muted font-medium ml-1">kg</span>
                  </p>
                  {pesoPontos.length > 1 && (
                    <p className={`text-[12px] font-semibold ${
                      variacaoPeso > 0 ? 'text-warn' : variacaoPeso < 0 ? 'text-good' : 'text-muted'
                    }`}>
                      {variacaoPeso > 0 ? '+' : ''}{n1(variacaoPeso)} kg desde o início
                    </p>
                  )}
                </div>
                <Btn size="sm" variant="primary" onClick={() => setRegistrarPeso(true)}>Registrar</Btn>
              </div>
              {pesoPontos.length > 1
                ? <GraficoPeso serie={serie.slice(-120)} pesoAlvo={perfil.objetivo === 'manutencao' ? undefined : perfil.pesoAlvo} altura={160} />
                : <p className="text-[12.5px] text-muted py-6 text-center">
                    Registre seu peso alguns dias para ver a curva.
                  </p>}
              {tendencia !== null && pesoPontos.length > 1 && (
                <ResumoTendencia tendencia={tendencia} ritmo={ritmo?.kgSemana ?? null} perfil={perfil} />
              )}
            </Card>

            <Card className="p-4 mb-3">
              <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">Seu gasto medido</h2>
              {gasto.status === 'juntando' ? (
                <>
                  <p className="text-[13px] font-semibold">Juntando dados</p>
                  <p className="text-[12px] text-muted leading-relaxed mt-1 mb-2">
                    O app mede quantas calorias você gasta de verdade comparando o que comeu com o que o peso fez.
                    Já tem {gasto.confiaveis} de {MIN_DIAS_CONFIAVEIS} dias fechados e {gasto.pesagens} de 6 pesagens nas últimas 4 semanas.
                    Feche o dia na Dieta e pese-se de vez em quando.
                  </p>
                  <Barra valor={Math.min(1, gasto.confiaveis / MIN_DIAS_CONFIAVEIS)} cor="var(--color-accent)" altura={5} />
                </>
              ) : (
                <>
                  <p className="text-[22px] font-black leading-tight tabular-nums">
                    {n0(gasto.mistura ?? gasto.kcal)}<span className="text-[13px] text-muted font-medium ml-1">kcal por dia</span>
                  </p>
                  <p className="text-[12px] text-muted leading-relaxed mt-1">
                    Comendo em média {n0(gasto.kcalMedia)} kcal e com o peso {gasto.deltaKg < -0.05 ? 'caindo' : gasto.deltaKg > 0.05 ? 'subindo' : 'estável'}
                    {' '}({n1(Math.abs(gasto.deltaKg))} kg em {gasto.dias} dias), o corpo mostrou gastar cerca de {n0(gasto.kcal)}.
                    {gasto.confianca < 1 && ` Mistura com a fórmula (${n0(gastoAtual)}) até ter 28 dias confiáveis.`}
                    {' '}É estimativa: dias sem anotar tudo puxam o número pra baixo.
                  </p>
                  <div className="flex gap-2 mt-3">
                    {perfil.gastoMedido
                      ? <Btn size="sm" onClick={() => { void salvarPerfil({ gastoMedido: undefined }) }}>Voltar pra fórmula</Btn>
                      : <Btn size="sm" variant="primary" onClick={() => { void salvarPerfil({ gastoMedido: { kcal: gasto.mistura ?? gasto.kcal, em: hoje() } }) }}>Usar nas contas do objetivo</Btn>}
                  </div>
                  {perfil.gastoMedido && (
                    <p className="text-[11px] text-muted mt-2">Em uso: {n0(perfil.gastoMedido.kcal)} kcal (de {dataCurta(perfil.gastoMedido.em)}). Vale na próxima vez que você aplicar o objetivo.</p>
                  )}
                </>
              )}
            </Card>

            {corpo.length > 0 && (
              <Card className="overflow-hidden mb-4">
                {[...corpo].reverse().slice(0, 20).map(c => (
                  <div key={c.id} className="flex items-center gap-3 px-4 py-3 border-b border-line/40 last:border-0">
                    <span className="text-[12.5px] text-muted w-20 shrink-0">{dataNumerica(c.data)}</span>
                    <div className="flex-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px]">
                      {c.peso && <span className="font-semibold">{n1(c.peso)} kg</span>}
                      {c.gorduraPct && <span className="text-muted">{n1(c.gorduraPct)}% gord</span>}
                      {c.cintura && <span className="text-muted">cintura {n0(c.cintura)}</span>}
                      {c.braco && <span className="text-muted">braço {n0(c.braco)}</span>}
                      {c.peito && <span className="text-muted">peito {n0(c.peito)}</span>}
                      {c.coxa && <span className="text-muted">coxa {n0(c.coxa)}</span>}
                    </div>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}

        {/* ---------------- CONQUISTAS ---------------- */}
        {aba === 'conquistas' && !stats && (
          <div role="status" aria-label="Carregando" className="space-y-3">
            <EsqueletoCartao className="h-[110px]"><Esqueleto className="h-3 w-1/3 mb-3" /><Esqueleto className="h-[40px] w-full" /></EsqueletoCartao>
            <EsqueletoCartao className="h-[170px]"><Esqueleto className="h-3 w-1/3 mb-3" /><Esqueleto className="h-[104px] w-full" /></EsqueletoCartao>
          </div>
        )}
        {aba === 'conquistas' && stats && <AbaConquistas feitas={perfil.conquistas} stats={stats} />}
      </div>

      <SheetRanks aberto={verRanks} fechar={() => setVerRanks(false)} />
      <SheetPeso aberto={registrarPeso} fechar={() => setRegistrarPeso(false)}
        pesoAtual={perfil.pesoKg}
        onSalvo={g => { if (g) celebrar(g); else toast('Registro atualizado', 'ok') }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <Card className="p-3.5">
      <p className="text-[11px] uppercase tracking-wider text-muted font-semibold mb-1">{rotulo}</p>
      <p className={`text-[19px] font-black tabular-nums ${destaque ? 'text-accent' : ''}`}>{valor}</p>
    </Card>
  )
}

/* ------------------------------------------------------------------ */

/** Tendencia, ritmo real contra o pedido e a previsao com o ritmo REAL (a do objetivo usa o pedido). */
function ResumoTendencia({ tendencia, ritmo, perfil }: {
  tendencia: number; ritmo: number | null; perfil: ReturnType<typeof usePerfil>
}) {
  const sinal = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const pedido = perfil.objetivo === 'manutencao' ? null : perfil.ritmoKgSemana ?? null
  const certaDirecao = ritmo !== null && ((perfil.objetivo === 'cutting' && ritmo < -0.05) || (perfil.objetivo === 'bulking' && ritmo > 0.05))
  const p = ritmo !== null && perfil.pesoAlvo && perfil.objetivo !== 'manutencao' && certaDirecao
    ? previsao({ pesoKg: tendencia, pesoAlvo: perfil.pesoAlvo, ritmoKgSemana: Math.abs(ritmo) })
    : null
  return (
    <div className="mt-3 pt-3 border-t border-line/40 grid grid-cols-2 gap-3">
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Tendência</p>
        <p className="text-[15px] font-black tabular-nums">{n1(tendencia)} kg</p>
        <p className="text-[11px] text-muted leading-snug">O peso sem a oscilação de água</p>
      </div>
      <div>
        <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Ritmo real</p>
        <p className="text-[15px] font-black tabular-nums">{ritmo === null ? '—' : `${sinal(ritmo)} kg/sem`}</p>
        <p className="text-[11px] text-muted leading-snug">
          {ritmo === null ? 'Precisa de umas 3 semanas de pesagens' : pedido ? `Pedido: ${String(pedido).replace('.', ',')} kg/sem` : 'Últimas 3 semanas'}
        </p>
      </div>
      {p && <p className="col-span-2 text-[11.5px] text-muted leading-relaxed">Nesse ritmo: {p.texto}.</p>}
      {ritmo !== null && perfil.pesoAlvo && perfil.objetivo !== 'manutencao' && !certaDirecao && (
        <p className="col-span-2 text-[11.5px] text-warn leading-relaxed">
          O peso não está indo na direção do objetivo ainda. Olhe o check-in da semana na Dieta.
        </p>
      )}
    </div>
  )
}

function SheetPeso({ aberto, fechar, pesoAtual, onSalvo }: {
  aberto: boolean; fechar: () => void; pesoAtual: number
  onSalvo: (g: Awaited<ReturnType<typeof registrarCorpo>>) => void
}) {
  const { toast } = useUI()
  const [data, setData] = useState(hoje())
  const [f, setF] = useState({
    peso: String(pesoAtual), gorduraPct: '', cintura: '', braco: '', peito: '', coxa: '', quadril: '',
  })

  /**
   * Reseta ao ABRIR, nao so na primeira montagem: esta sheet fica montada o
   * tempo todo (o pai renderiza <SheetPeso aberto={...}> incondicional), entao
   * sem isto o campo digitado e nao salvo numa visita ficava esperando na
   * proxima vez que a pessoa abrisse a tela - risco real de reenviar uma
   * medida velha (cintura, por exemplo) pra uma data errada sem perceber.
   */
  useRedefinirQuando([aberto, pesoAtual], () => {
    if (!aberto) return
    setData(hoje())
    setF({ peso: String(pesoAtual), gorduraPct: '', cintura: '', braco: '', peito: '', coxa: '', quadril: '' })
  })

  const campo = (k: keyof typeof f, label: string, ph: string) => (
    <Campo label={label}>
      <Input type="number" inputMode="decimal" value={f[k]} placeholder={ph}
        onChange={e => setF(v => ({ ...v, [k]: e.target.value }))} />
    </Campo>
  )

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Registrar medidas" alto>
      <Campo label="Data">
        <Input type="date" value={data} max={hoje()} onChange={e => setData(e.target.value)} />
      </Campo>
      {campo('peso', 'Peso (kg)', '75')}
      {campo('gorduraPct', 'Gordura corporal (%)', 'opcional')}

      <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 mt-2">
        Medidas em cm (opcional)
      </p>
      <div className="grid grid-cols-2 gap-3">
        {campo('peito', 'Peito', '')}
        {campo('cintura', 'Cintura', '')}
        {campo('braco', 'Braço', '')}
        {campo('coxa', 'Coxa', '')}
        {campo('quadril', 'Quadril', '')}
      </div>

      <Btn variant="primary" size="lg" className="w-full mt-2" onClick={async () => {
        // sem isto entrava peso 0, negativo ou 5000, e data vazia - ver lib/saude/medidas.ts
        const lido = lerMedidas(f, data, hoje())
        if (!lido.ok) return toast('Confira as medidas', 'erro', lido.erro)
        const g = await registrarCorpo(data, lido.dados)
        onSalvo(g)
        fechar()
      }}>Salvar</Btn>
    </Sheet>
  )
}
