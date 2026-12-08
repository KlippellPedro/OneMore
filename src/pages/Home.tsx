import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, isoDia, apagarLinhas } from '../db'
import type { PlanoRefeicao } from '../db/types'
import {
  useNivel, useRotinas, useSessaoAtiva, useRegistrosDoDia,
  useAguaDoDia, useMapaAlimentos, useMapaExercicios, useGlicemiaDoDia, usePlanos, useMarcasDoDia,
} from '../state/hooks'
import { totalDoDia, macrosDosItens } from '../lib/dieta/nutricao'
import { pendentesDoDia, proximaRefeicao } from '../lib/dieta/opcoes'
import { iniciarSessao, addAgua, volumeSessao, comerRefeicao, checarMetasDoDia } from '../lib/acoes/acoes'
import { multiplicadorStreak, streakVivo, infoRank, textoProximoRank, XP } from '../lib/xp/xp'
import { useUI, vibrar } from '../state/ui'
import { Card, Btn, Barra, Anel, Secao } from '../components/ui'
import { SECOES } from '../lib/app/secoes'
import { SheetGlicemia, LinhaGlicemia } from '../components/Glicemia'
import { Icone } from '../components/Icone'
import { SheetRanks } from '../components/Ranks'
import { temDiarioGlicemia } from '../lib/saude/saude'
import { BarraTopo } from '../components/BarraTopo'
import { useTelaLarga } from '../lib/app/telaLarga'
import { CartaoTreinoEmAndamento } from '../components/CancelarTreino'
import { AvisosDaHome } from '../components/AvisosDaHome'
import { CartaoCheckin } from '../components/CartaoCheckin'
import { n0, n1, pl, peso, dataCurta, duracao, clamp, horaDe } from '../lib/app/format'

interface Missao {
  id: string
  icone: string
  nome: string
  ok: boolean
  xp: number
  prog?: number
  /** O ganho real e MAIOR que esse numero (series, recordes). Mostra "+". */
  aPartirDe?: boolean
}

export default function Home() {
  const nav = useNavigate()
  const { toast, celebrar } = useUI()
  const { nivel, rank, progresso, xpNoNivel, xpParaProximo, perfil } = useNivel()
  const rotinas = useRotinas()
  const sessaoAtiva = useSessaoAtiva()
  const registros = useRegistrosDoDia()
  const agua = useAguaDoDia()
  const mapaAl = useMapaAlimentos()
  const mapaEx = useMapaExercicios()
  const glicemias = useGlicemiaDoDia()
  const planos = usePlanos()
  const marcas = useMarcasDoDia()
  const [medir, setMedir] = useState(false)
  const [verRanks, setVerRanks] = useState(false)
  const hj = hoje()
  // o streak do perfil so e recalculado quando cai XP: pra mostrar, vale o vivo
  const streak = streakVivo(perfil, hj)

  // pelo indice de `início`, de tras pra frente: o cursor para nas 3 primeiras
  // em vez de carregar o historico inteiro so pra jogar quase tudo fora
  const recentes = useLiveQuery(
    () => db.sessoes.orderBy('inicio').reverse().filter(x => x.concluida === 1).limit(3).toArray(),
    [], [],
  ) ?? []

  const pesoHoje = useLiveQuery(() => db.corpo.get(hj), [hj], undefined)

  const total = totalDoDia(registros, mapaAl)
  const restante = perfil.metaKcal - total.kcal
  const mlAgua = agua?.ml ?? 0

  const diaSemana = new Date().getDay()
  const sugerida =
    rotinas.find(r => r.dias?.includes(diaSemana)) ??
    rotinas[0]

  // idem: olha so o que comecou depois da meia-noite de hoje
  const treinouHoje = useLiveQuery(async () => {
    const meiaNoite = new Date(); meiaNoite.setHours(0, 0, 0, 0)
    const n = await db.sessoes.where('inicio').aboveOrEqual(meiaNoite.getTime())
      .filter(x => x.concluida === 1).count()
    return n > 0
  }, [hj], false)

  /* ---------------- missoes do dia ----------------
   * O XP vem da tabela em lib/xp/xp.ts, nunca escrito na mao aqui: numero copiado
   * vira mentira no primeiro ajuste do balanceamento. O treino leva "+" porque
   * o valor cresce com as series e os recordes, e tudo ainda passa pelo
   * multiplicador de streak. */
  const missoes: Missao[] = [
    { id: 'treino', icone: 'halter', nome: 'Fazer o treino de hoje', ok: !!treinouHoje, xp: XP.TREINO, aPartirDe: true },
    { id: 'prot', icone: 'talheres', nome: `Bater ${perfil.metaProt} g de proteína`, ok: total.prot >= perfil.metaProt * 0.9, xp: XP.PROTEINA_OK, prog: total.prot / perfil.metaProt },
    { id: 'agua', icone: 'gota', nome: `Beber ${n1(perfil.metaAgua / 1000)} L de água`, ok: mlAgua >= perfil.metaAgua, xp: XP.AGUA_OK, prog: mlAgua / perfil.metaAgua },
    { id: 'peso', icone: 'balanca', nome: 'Registrar o peso', ok: !!pesoHoje?.peso, xp: XP.PESO },
  ]
  const feitas = missoes.filter(m => m.ok).length

  const hora = new Date().getHours()
  const saudacao = hora < 6 ? 'Boa madrugada' : hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'

  async function comecar() {
    if (sessaoAtiva) return nav(`/sessao/${sessaoAtiva.id}`)
    if (!sugerida) return nav('/treinos')
    vibrar(20)
    const id = await iniciarSessao(sugerida)
    nav(`/sessao/${id}`)
  }

  /**
   * A proxima refeicao do plano que ainda nao tem resposta hoje, com o que vale no dia (a
   * opcao do rodizio). O check lanca ela - o mesmo que "Comi" do aviso de refeicao.
   */
  const pendentes = pendentesDoDia(planos, registros, marcas, hj)
  const proximaPlano = proximaRefeicao(pendentes.map(p => ({ ...p, horario: p.plano.horario })), new Date())

  async function comerProxima(plano: PlanoRefeicao) {
    vibrar([20, 40, 20])
    const { ids } = await comerRefeicao(plano, hj, mapaAl)
    if (!ids.length) return
    const ganhos = await checarMetasDoDia(hj)
    ganhos.forEach(celebrar)
    toast(`${plano.nome} marcada como comida`, 'ok', undefined, {
      rotulo: 'Desfazer', fazer: () => { void apagarLinhas('dieta', ids) },
    })
  }

  async function beber(ml: number) {
    vibrar()
    const g = await addAgua(ml)
    if (g) celebrar(g)
    // tocou no botao errado (500 em vez de 200)? um toque volta
    else toast(`+${ml} ml de água`, 'ok', undefined, { rotulo: 'Desfazer', fazer: () => { addAgua(-ml) } })
  }

  /**
   * O "+250 ml" da notificacao de agua (e o atalho do icone do app) abre aqui
   * com ?beber=250. Registra uma vez e limpa o parametro - senao voltar pra
   * Home registraria de novo. O ref segura o StrictMode, que roda efeito duas
   * vezes em desenvolvimento.
   */
  const [params, setParams] = useSearchParams()
  const pedido = Number(params.get('beber')) || 0
  const atendido = useRef(false)
  const atenderPedido = useEffectEvent((ml: number) => {
    setParams({}, { replace: true })
    if (ml > 0 && ml <= 1000) beber(ml)
  })
  useEffect(() => {
    if (!pedido) { atendido.current = false; return }
    if (atendido.current) return
    atendido.current = true
    atenderPedido(pedido)
  }, [pedido])

  /* ---------------- secoes ----------------
   * Montadas aqui e so depois colocadas: no celular seguem numa fila so, no PC
   * se espalham em duas colunas. A ordem delas muda entre os dois, entao nao
   * da pra ser so CSS sem deixar buraco entre colunas de alturas diferentes. */
  const secTreino = (
    <Secao titulo="Treino de hoje" cor={SECOES.treino.cor} acao={
      <Link to="/treinos" className="toque text-[12px] font-semibold text-accent">Ver todos</Link>
    }>
      {sessaoAtiva ? (
        <CartaoTreinoEmAndamento sessao={sessaoAtiva} />
      ) : sugerida ? (
        <Card className="p-4">
          <div className="flex items-start gap-3 mb-4">
            <span className="w-1.5 h-12 rounded-full shrink-0" style={{ background: sugerida.cor }} />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-[15px] leading-tight">{sugerida.nome}</p>
              <p className="text-[12px] text-muted mt-1">
                {pl(sugerida.itens.length, 'exercício')} - {pl(sugerida.itens.reduce((t, i) => t + i.series, 0), 'série')}
              </p>
            </div>
            {treinouHoje && (
              <span className="shrink-0 text-[11px] font-bold px-2 py-1 rounded-full bg-good/15 text-good">
                JÁ TREINOU
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 mb-4">
            {sugerida.itens.slice(0, 4).map((it, i) => (
              <span key={i} className="text-[11px] px-2 py-1 rounded-lg bg-surface-2 text-muted truncate max-w-[46%]">
                {mapaEx.get(it.exercicioId)?.nome ?? 'Exercício'}
              </span>
            ))}
            {sugerida.itens.length > 4 && (
              <span className="text-[11px] px-2 py-1 rounded-lg bg-surface-2 text-muted">
                +{sugerida.itens.length - 4}
              </span>
            )}
          </div>
          <Btn variant="primary" size="lg" className="w-full" onClick={comecar}>
            Começar treino
          </Btn>
        </Card>
      ) : (
        <Card className="p-5 text-center">
          <p className="text-[13px] text-muted mb-3">Você ainda não tem nenhuma rotina.</p>
          <Btn variant="primary" onClick={() => nav('/treinos')}>Criar meu primeiro treino</Btn>
        </Card>
      )}
    </Secao>
  )

  const secDieta = (
    <Secao titulo="Dieta de hoje" cor={SECOES.dieta.cor} acao={
      <Link to="/dieta" className="toque text-[12px] font-semibold text-accent">Abrir</Link>
    }>
      <CartaoCheckin />
      <Card className="p-4" onClick={() => nav('/dieta')}>
        <div className="flex items-center gap-4 mb-4">
          <Anel valor={total.kcal / perfil.metaKcal} cor="var(--color-accent)" tamanho={76} espessura={7}>
            <span className="text-[17px] font-black leading-none">{n0(total.kcal)}</span>
            <span className="text-[11px] text-muted mt-0.5">de {n0(perfil.metaKcal)}</span>
          </Anel>
          <div className="flex-1 min-w-0">
            <p className={`text-[13px] font-bold ${restante < -100 ? 'text-bad' : 'text-txt'}`}>
              {restante >= 0
                ? `Faltam ${n0(restante)} kcal`
                : `${n0(-restante)} kcal acima da meta`}
            </p>
            <p className="text-[11.5px] text-muted mt-0.5">{dataCurta(hj)}</p>
            {registros.length === 0 && (
              <p className="text-[11.5px] text-accent mt-1.5 font-semibold">Nada registrado ainda hoje</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <MacroMini nome="Proteína" atual={total.prot} meta={perfil.metaProt} cor="var(--color-good)" />
          <MacroMini nome="Carbo" atual={total.carb} meta={perfil.metaCarb} cor="var(--color-warn)" />
          <MacroMini nome="Gordura" atual={total.gord} meta={perfil.metaGord} cor="#9b7fc7" />
        </div>
      </Card>
      {proximaPlano && (
        <div className="mt-2 flex items-center gap-3 p-3 rounded-2xl bg-surface border border-line/60">
          <button onClick={() => comerProxima(proximaPlano.plano)} aria-label={`Comi ${proximaPlano.plano.nome}`}
            className="toque w-10 h-10 shrink-0 rounded-full border-2 border-accent/50 text-accent flex items-center justify-center active:bg-accent/15">
            <Icone nome="check" tamanho={18} traco={2.4} />
          </button>
          <Link to="/dieta" className="flex-1 min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Próxima refeição</p>
            <p className="text-[13.5px] font-bold truncate">{proximaPlano.plano.nome} · {proximaPlano.plano.horario}</p>
            <p className="text-[11.5px] text-muted truncate">
              {proximaPlano.forma.opcao
                ? `hoje: ${proximaPlano.forma.opcao.nome}`
                : `${proximaPlano.faltam.length} ${proximaPlano.faltam.length === 1 ? 'item' : 'itens'}`}
              {' · '}{n0(macrosDosItens(proximaPlano.faltam, mapaAl).kcal)} kcal
            </p>
          </Link>
        </div>
      )}
      {/* comer fora do plano acontece: um toque da Inicio ate o lancamento */}
      <Link to="/dieta?outra=1"
        className="mt-2 flex items-center justify-center gap-2 min-h-11 rounded-xl border border-dashed border-line text-[12.5px] font-semibold text-muted active:bg-surface-2">
        <Icone nome="mais" tamanho={14} />Comi outra coisa
      </Link>
    </Secao>
  )

  const secGlicemia = temDiarioGlicemia(perfil) && (
    <Secao titulo="Glicemia de hoje" cor={SECOES.diario.cor} acao={<Link to="/diario" className="toque text-[12.5px] font-semibold text-accent">Ver diário</Link>}>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="flex-1 min-w-0">
            {glicemias.length ? (
              <>
                <p className="text-[15px] font-black tabular-nums">
                  {n0(glicemias[0].valor)}
                  <span className="text-[11px] text-muted font-medium ml-1">mg/dL · última leitura</span>
                </p>
                <p className="text-[11.5px] text-muted">
                  {horaDe(glicemias[0].ts)} · {glicemias.length} medic{glicemias.length === 1 ? 'ao' : 'oes'} - média{' '}
                  {n0(glicemias.reduce((t, g) => t + g.valor, 0) / glicemias.length)}
                </p>
              </>
            ) : (
              <p className="text-[13px] text-muted">Nenhuma medição registrada hoje</p>
            )}
          </div>
          <Btn size="sm" variant="primary" onClick={() => setMedir(true)}>+ Medir</Btn>
        </div>
        {glicemias.slice(0, 3).map(g => <LinhaGlicemia key={g.id} r={g} />)}
      </Card>
    </Secao>
  )

  const secAgua = (
    <Secao titulo="Água" cor="var(--color-accent-2)">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[15px] font-bold">
            {n1(mlAgua / 1000)} <span className="text-muted text-[13px] font-medium">/ {n1(perfil.metaAgua / 1000)} L</span>
          </p>
          <div className="flex gap-1.5">
            {[200, 500].map(v => (
              <Btn key={v} size="sm" onClick={() => beber(v)}>+{v}ml</Btn>
            ))}
            {mlAgua > 0 && (
              <Btn size="sm" variant="ghost" onClick={() => beber(-200)}>-</Btn>
            )}
          </div>
        </div>
        <Barra valor={mlAgua / perfil.metaAgua} cor="var(--color-accent-2)" altura={9} />
      </Card>
    </Secao>
  )

  const secMissoes = (
    <Secao titulo={`Missões de hoje - ${feitas}/${missoes.length}`} cor={SECOES.progresso.cor}>
      {feitas === missoes.length && (
        <div className="flex items-center gap-2.5 mb-2.5 px-3.5 py-2.5 rounded-2xl bg-xp/12 border border-xp/30 anim-pop">
          <Icone nome="trofeu" tamanho={18} className="text-xp shrink-0" />
          <p className="text-[12.5px] font-bold text-xp">Dia perfeito! Todas as missões concluídas.</p>
        </div>
      )}
      <Card className={`p-2 ${feitas === missoes.length ? 'border-xp/30' : ''}`}>
        {missoes.map(m => (
          <div key={m.id} className="flex items-center gap-3 px-2.5 py-2.5">
            <div className={`w-8 h-8 shrink-0 rounded-xl flex items-center justify-center ${
              m.ok ? 'bg-good/15 text-good' : 'bg-surface-2 text-muted'
            }`}>
              <Icone nome={m.ok ? 'check' : m.icone} tamanho={16} traco={m.ok ? 2.4 : 1.8} />
            </div>
            <div className="flex-1 min-w-0">
              <p className={`text-[13.5px] font-medium truncate ${m.ok ? 'text-muted line-through' : 'text-txt'}`}>
                {m.nome}
              </p>
              {m.prog != null && !m.ok && (
                <div className="mt-1.5"><Barra valor={m.prog} altura={4} cor="var(--color-muted)" /></div>
              )}
            </div>
            <span className={`text-[12px] font-bold shrink-0 ${m.ok ? 'text-good' : 'text-muted'}`}>
              +{m.xp}{m.aPartirDe ? '+' : ''} XP
            </span>
          </div>
        ))}
      </Card>
    </Secao>
  )

  const secHistorico = recentes.length > 0 && (
    <Secao titulo="Últimos treinos" cor={SECOES.treino.cor} acao={
      <Link to="/progresso" className="toque text-[12px] font-semibold text-accent">Histórico</Link>
    }>
      <div className="space-y-2 lg:space-y-0 lg:grid lg:grid-cols-3 lg:gap-3">
        {recentes.map(s => (
          <Card key={s.id} className="p-3.5 flex items-center gap-3"
            onClick={() => nav(`/historico/${s.id}`)}>
            <div className="flex-1 min-w-0">
              <p className="text-[13.5px] font-semibold truncate">{s.nome}</p>
              <p className="text-[11.5px] text-muted">
                {dataCurta(isoDia(new Date(s.inicio)))}
                {s.fim ? ` - ${duracao(s.fim - s.inicio)}` : ''}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[13px] font-bold">{peso(volumeSessao(s))}</p>
              <p className="text-[11px] text-xp font-semibold">+{s.xpGanho ?? 0} XP</p>
            </div>
            <span className="text-muted shrink-0">›</span>
          </Card>
        ))}
      </div>
    </Secao>
  )

  const larga = useTelaLarga()

  return (
    <div>
      {/* -------- cabecalho: saudacao, sequencia, sino e avatar -------- */}
      <BarraTopo conta fio={false}
        esquerda={
          <>
            <p className="texto-apoio text-muted">{saudacao},</p>
            <h1 className="texto-display truncate">{perfil.nome}</h1>
          </>
        }
        acoes={streak > 0 && (
          <div className="flex items-center gap-1.5 h-9 px-3 mr-1 rounded-full bg-accent/12 border border-accent/25"
            title="Dias seguidos treinando">
            <Icone nome="chama" tamanho={15} className="text-accent" />
            <span className="text-sm font-black text-accent">{streak}</span>
            <span className="text-[11px] text-accent/70 font-semibold">{streak === 1 ? 'dia' : 'dias'}</span>
          </div>
        )} />

      <div className="px-4 pt-1">
      {/* -------- nivel -------- */}
      {/*
        destaque: o rank comeca em Ferro, que e cinza de proposito. Sem um fundo
        proprio, o primeiro card que a pessoa ve no app inteiro nascia sem cor
        nenhuma. O roxo da marca segura a tela; a cor do rank fica nos detalhes.
      */}
      <Card destaque className="p-4 mb-4 relative overflow-hidden" onClick={() => setVerRanks(true)}>
        <div
          className="absolute -right-12 -top-12 w-44 h-44 rounded-full opacity-[0.16] pointer-events-none"
          style={{ background: `radial-gradient(circle, ${rank.cor}, transparent 68%)` }}
        />
        <div className="flex items-center gap-4 mb-3.5">
          <div className="relative w-14 h-14 shrink-0 rounded-2xl flex items-center justify-center border-2"
            style={{ borderColor: rank.cor, background: `${rank.cor}14` }}>
            <span className="text-2xl font-black" style={{ color: rank.cor }}>{nivel}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1.5" style={{ color: rank.cor }}>
              Rank {rank.nome}
              <span className="font-mono px-1.5 rounded border" style={{ borderColor: rank.cor }}>{rank.letra}</span>
            </p>
            <p className="text-[15px] font-bold">Nível {nivel}</p>
            <p className="text-[11.5px] text-muted">
              {n0(xpNoNivel)} / {n0(xpParaProximo)} XP para o nível {nivel + 1}
            </p>
          </div>
          {streak > 1 && (
            <div className="text-right shrink-0">
              <p className="text-[11px] text-muted uppercase tracking-wide">Bônus</p>
              <p className="text-sm font-black text-xp">{multiplicadorStreak(streak).toFixed(2)}x</p>
            </div>
          )}
        </div>
        <Barra valor={progresso} cor={rank.cor} altura={10} brilho />
        {/* o card todo abre a escada de ranks - a linha avisa que ha o que ver ali */}
        <p className="text-[11.5px] text-muted mt-2.5 flex items-center justify-between gap-2">
          <span className="min-w-0">{textoProximoRank(infoRank(perfil.xp))}</span>
          <Icone nome="chevron-direita" tamanho={14} className="shrink-0" />
        </p>
      </Card>
      <SheetRanks aberto={verRanks} fechar={() => setVerRanks(false)} />

      {/* celular: uma fila. PC: treino e missoes de um lado, dieta e agua do outro,
          e os ultimos treinos embaixo, de ponta a ponta. */}
      <AvisosDaHome />

      {larga ? (
        <>
          <div className="grid grid-cols-2 gap-x-8 items-start">
            <div className="min-w-0">{secTreino}{secMissoes}</div>
            <div className="min-w-0">{secDieta}{secGlicemia}{secAgua}</div>
          </div>
          {secHistorico}
        </>
      ) : (
        <>{secTreino}{secDieta}{secGlicemia}{secAgua}{secMissoes}{secHistorico}</>
      )}

      <SheetGlicemia aberto={medir} fechar={() => setMedir(false)} />
      </div>
    </div>
  )
}

function MacroMini({ nome, atual, meta, cor }: { nome: string; atual: number; meta: number; cor: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[11px] text-muted font-medium">{nome}</span>
        <span className="text-[11px] text-muted">{n0(meta)}g</span>
      </div>
      <p className="text-[15px] font-bold leading-none mb-1.5">{n0(atual)}<span className="text-[11px] text-muted font-medium">g</span></p>
      <Barra valor={clamp(atual / meta, 0, 1.2)} cor={cor} altura={5} />
    </div>
  )
}
