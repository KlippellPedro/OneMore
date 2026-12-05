import { db, uid, hoje, isoDia, diffDias, getPerfil, salvarPerfil, apagarLinhas } from '../db'
import type { Perfil, Sessao } from '../db/types'
import { conquistasDoLedger } from './fundir'

/* ------------------------------------------------------------------ */
/* CURVA DE NIVEL                                                      */
/* ------------------------------------------------------------------ */

/** XP necessario para sair do nivel n e ir pro n+1. */
export function xpDoNivel(n: number) {
  return Math.round(100 * Math.pow(n, 1.35))
}

/** XP acumulado total necessario para ESTAR no nivel n. */
export function xpAcumuladoAte(n: number) {
  let t = 0
  for (let i = 1; i < n; i++) t += xpDoNivel(i)
  return t
}

export interface EstadoNivel {
  nivel: number
  xpNoNivel: number
  xpParaProximo: number
  progresso: number // 0..1
  xpTotal: number
}

export function calcNivel(xpTotal: number): EstadoNivel {
  let nivel = 1
  let restante = Math.max(0, Math.floor(xpTotal))
  while (restante >= xpDoNivel(nivel) && nivel < 999) {
    restante -= xpDoNivel(nivel)
    nivel++
  }
  const need = xpDoNivel(nivel)
  return {
    nivel,
    xpNoNivel: restante,
    xpParaProximo: need,
    progresso: need ? restante / need : 0,
    xpTotal,
  }
}

export interface Rank { nome: string; letra: string; cor: string; min: number }

/** Letra ao estilo classificacao de cacadores - vai de E (Ferro) a SSS (Lenda). */
export const RANKS: Rank[] = [
  { nome: 'Ferro', letra: 'E', cor: '#8892a0', min: 1 },
  { nome: 'Bronze', letra: 'D', cor: '#a97544', min: 5 },
  { nome: 'Prata', letra: 'C', cor: '#b6bfc9', min: 10 },
  { nome: 'Ouro', letra: 'B', cor: '#c9a049', min: 20 },
  { nome: 'Platina', letra: 'A', cor: '#5cae9b', min: 35 },
  { nome: 'Diamante', letra: 'S', cor: '#6a9ec4', min: 55 },
  { nome: 'Mestre', letra: 'SS', cor: '#9b7fc7', min: 80 },
  { nome: 'Lenda', letra: 'SSS', cor: '#c96a4a', min: 100 },
]

export function rankDoNivel(nivel: number): Rank {
  let r = RANKS[0]
  for (const cand of RANKS) if (nivel >= cand.min) r = cand
  return r
}

/* ------------------------------------------------------------------ */
/* TABELA DE XP                                                        */
/* ------------------------------------------------------------------ */

export const XP = {
  SERIE: 6,
  TREINO: 60,
  PR_CARGA: 40,
  PR_REPS: 20,
  REFEICAO: 5,
  DIETA_OK: 50,
  PROTEINA_OK: 30,
  AGUA_OK: 15,
  PESO: 15,
  GLICEMIA: 10,
} as const

/** Streak multiplica tudo: 30 dias seguidos = 1.6x. */
export function multiplicadorStreak(streak: number) {
  return 1 + Math.min(streak, 30) * 0.02
}

/**
 * O streak que a pessoa REALMENTE tem agora.
 *
 * `perfil.streak` so e recalculado dentro do darXP, entao quem parou de usar o
 * app fica com o numero congelado - a tela mostrava "12 dias" pra quem sumiu
 * fazia uma semana, e prometia um multiplicador que o proximo darXP ia zerar.
 * Aqui vale a mesma regra do darXP: ativo hoje ou ontem, o streak esta vivo;
 * mais que isso, ja quebrou.
 */
export function streakVivo(
  p: Pick<Perfil, 'streak' | 'ultimoDiaAtivo'>, hj = hoje(),
): number {
  if (!p.ultimoDiaAtivo || p.streak <= 0) return 0
  return diffDias(p.ultimoDiaAtivo, hj) <= 1 ? p.streak : 0
}

export interface GanhoXP {
  xp: number
  motivo: string
  subiuNivel: boolean
  /** Mudou de rank (Ferro -> Bronze etc), nao so de nivel - merece festa maior. */
  subiuRank: boolean
  nivel: number
  streak: number
  nivelAntes: number
  conquistas: Conquista[]
}

/**
 * Registra XP, atualiza streak, checa level-up e conquistas.
 * Toda concessao de XP do app passa por aqui.
 */
export async function darXP(
  tipo: string,
  motivo: string,
  base: number,
  /** Treino que gerou o XP - ver EventoXP.sessaoId. */
  sessaoId?: string,
): Promise<GanhoXP> {
  const hj = hoje()

  /**
   * Ler o perfil, gravar o evento e somar no total na MESMA transacao. Em
   * passos soltos, dois darXP quase juntos (refeicao e agua na mesma acao, ou
   * o bonus de conquista correndo do lado) liam o mesmo `perfil.xp` e o
   * segundo apagava a soma do primeiro: o ledger tinha 210 XP e a tela, 80.
   */
  const { novo, xp, antes, depois, streak } = await db.transaction('rw', db.perfil, db.xp, async () => {
    const perfil = await getPerfil()

    // streak: conta dias com QUALQUER atividade registrada
    let streak = perfil.streak
    if (perfil.ultimoDiaAtivo !== hj) {
      const d = perfil.ultimoDiaAtivo ? diffDias(perfil.ultimoDiaAtivo, hj) : 999
      streak = d === 1 ? perfil.streak + 1 : 1
    }

    const xp = Math.round(base * multiplicadorStreak(streak))
    await db.xp.put({ id: uid(), ts: Date.now(), tipo, motivo, xp, data: hj, ...(sessaoId ? { sessaoId } : {}) })
    const novo = await salvarPerfil({
      xp: perfil.xp + xp,
      streak,
      melhorStreak: Math.max(perfil.melhorStreak, streak),
      ultimoDiaAtivo: hj,
    })
    return { novo, xp, streak, antes: calcNivel(perfil.xp), depois: calcNivel(perfil.xp + xp) }
  })

  const conquistas = await checarConquistas(novo)

  return {
    xp,
    motivo,
    subiuNivel: depois.nivel > antes.nivel,
    subiuRank: rankDoNivel(antes.nivel).nome !== rankDoNivel(depois.nivel).nome,
    nivel: depois.nivel,
    nivelAntes: antes.nivel,
    streak,
    conquistas,
  }
}

/* ------------------------------------------------------------------ */
/* CONQUISTAS                                                          */
/* ------------------------------------------------------------------ */

export interface StatsConquista {
  treinos: number
  series: number
  volumeTotal: number
  streak: number
  melhorStreak: number
  diasDieta: number
  prs: number
  nivel: number
  exerciciosDistintos: number
  pesosRegistrados: number
}

export interface Conquista {
  id: string
  nome: string
  desc: string
  /** Nome do icone em components/Icone.tsx - nunca emoji. */
  icone: string
  xp: number
  alvo: number
  atual: (s: StatsConquista) => number
}

const c = (
  id: string, nome: string, desc: string, icone: string, xp: number,
  atual: (s: StatsConquista) => number, alvo: number,
): Conquista => ({ id, nome, desc, icone, xp, atual, alvo })

export const CONQUISTAS: Conquista[] = [
  c('t1', 'Primeiro Ferro', 'Conclua seu primeiro treino', 'chama', 50, s => s.treinos, 1),
  c('t10', 'Constante', 'Conclua 10 treinos', 'halter', 120, s => s.treinos, 10),
  c('t50', 'Veterano', 'Conclua 50 treinos', 'medalha', 400, s => s.treinos, 50),
  c('t100', 'Centurião', 'Conclua 100 treinos', 'escudo', 900, s => s.treinos, 100),
  c('t250', 'Inabalável', 'Conclua 250 treinos', 'montanha', 2500, s => s.treinos, 250),

  c('s500', 'Meio Milhar', 'Complete 500 séries', 'grafico-linha', 200, s => s.series, 500),
  c('s2000', 'Máquina', 'Complete 2000 séries', 'chip', 700, s => s.series, 2000),

  c('v50', '50 Toneladas', 'Levante 50.000 kg no total', 'anilha', 250, s => s.volumeTotal, 50000),
  c('v250', '250 Toneladas', 'Levante 250.000 kg no total', 'predio', 800, s => s.volumeTotal, 250000),
  c('v1m', 'Um Milhão', 'Levante 1.000.000 kg no total', 'planeta', 3000, s => s.volumeTotal, 1000000),

  c('st7', 'Semana Cheia', '7 dias seguidos de atividade', 'calendario', 150, s => s.melhorStreak, 7),
  c('st30', 'Mês Perfeito', '30 dias seguidos de atividade', 'lua', 600, s => s.melhorStreak, 30),
  c('st100', 'Disciplina', '100 dias seguidos de atividade', 'diamante', 2000, s => s.melhorStreak, 100),

  c('d7', 'Dieta na Régua', '7 dias batendo a meta de calorias', 'folha', 200, s => s.diasDieta, 7),
  c('d30', 'Chef do Shape', '30 dias batendo a meta de calorias', 'chapeu', 700, s => s.diasDieta, 30),

  c('pr10', 'Mais Forte', 'Bata 10 recordes pessoais', 'foguete', 250, s => s.prs, 10),
  c('pr50', 'Evolução Constante', 'Bata 50 recordes pessoais', 'barras', 900, s => s.prs, 50),

  c('ex20', 'Explorador', 'Treine 20 exercícios diferentes', 'bussola', 150, s => s.exerciciosDistintos, 20),
  c('p10', 'Sob Controle', 'Registre seu peso 10 vezes', 'balanca', 120, s => s.pesosRegistrados, 10),

  c('n5', 'Aquecendo', 'Alcance o nível 5', 'raio', 0, s => s.nivel, 5),
  c('n10', 'Prata', 'Alcance o nível 10', 'estrela', 0, s => s.nivel, 10),
  c('n20', 'Ouro', 'Alcance o nível 20', 'trofeu', 0, s => s.nivel, 20),
  c('n35', 'Platina', 'Alcance o nível 35', 'hexagono', 0, s => s.nivel, 35),
  c('n50', 'Elite', 'Alcance o nível 50', 'coroa', 0, s => s.nivel, 50),
]

/**
 * Nome -> id, pra ler os eventos de conquista de antes de o id ir junto. Os
 * nomes que ganharam acento continuam aqui na forma antiga: um evento velho
 * diz "Centuriao" no motivo, e sem o apelido a conquista pareceria nunca paga
 * - e seria paga de novo.
 */
export const NOMES_ANTIGOS_CONQUISTA: Record<string, string> = {
  Centuriao: 't100', Inabalavel: 't250', 'Um Milhao': 'v1m', 'Dieta na Regua': 'd7',
}
export const ID_POR_NOME = new Map<string, string>([
  ...CONQUISTAS.map(q => [q.nome, q.id] as [string, string]),
  ...Object.entries(NOMES_ANTIGOS_CONQUISTA),
])

/**
 * `sessoesConcluidas` e opcional: quem ja leu os treinos (a tela de Progresso
 * le uma vez e reparte) passa aqui e poupa reler e clonar o historico inteiro.
 *
 * As contagens vao pelo indice `tipo` do ledger. Antes eram `filter().count()`,
 * que e uma varredura linha a linha da tabela inteira em JS - com um ano de
 * uso (milhares de eventos) isso sozinho segurava o celular por centenas de
 * milissegundos a cada abertura de Progresso, Perfil ou Social.
 */
export async function coletarStats(
  perfil?: Perfil, sessoesConcluidas?: Sessao[],
): Promise<StatsConquista> {
  const p = perfil ?? await getPerfil()
  const [lidas, prs, diasDieta, corpo] = await Promise.all([
    sessoesConcluidas ?? db.sessoes.where('concluida').equals(1).toArray(),
    db.xp.where('tipo').equals('pr').count(),
    db.xp.where('tipo').equals('dieta').count(),
    db.corpo.toArray(),
  ])
  const sessoes = lidas

  let treinos = 0
  let series = 0
  let volume = 0
  const exSet = new Set<string>()
  for (const s of sessoes) {
    let valeu = false
    for (const g of s.series) {
      if (!g.feito || g.aquecimento) continue
      valeu = true
      series++
      volume += g.reps * g.carga
      exSet.add(g.exercicioId)
    }
    // treino fechado sem nenhuma serie de trabalho (de antes de concluirSessao
    // barrar isso) nao conta pra "Conclua N treinos"
    if (valeu) treinos++
  }

  const pesos = corpo.filter(r => r.peso != null).length

  return {
    treinos,
    series,
    volumeTotal: volume,
    streak: p.streak,
    melhorStreak: p.melhorStreak,
    diasDieta,
    prs,
    nivel: calcNivel(p.xp).nivel,
    exerciciosDistintos: exSet.size,
    pesosRegistrados: pesos,
  }
}

/** Desbloqueia o que estiver batido e devolve SOMENTE as novas. */
export async function checarConquistas(perfil?: Perfil): Promise<Conquista[]> {
  const stats = await coletarStats(perfil ?? await getPerfil())

  /**
   * Decidir e pagar na MESMA transacao, lendo o perfil e o ledger de agora -
   * nao o `perfil` que veio por parametro, que pode ja estar velho. Duas
   * checagens quase juntas (dois darXP seguidos) viam a mesma conquista como
   * nova e pagavam o bonus duas vezes; e somar no `xp` de um perfil velho
   * apagava o XP que outro darXP tinha acabado de gravar.
   */
  return db.transaction('rw', db.perfil, db.xp, async () => {
    const p = await getPerfil()
    /**
     * O que o ledger diz que ja foi pago. `perfil.conquistas` funde por campo
     * inteiro, e uma conquista paga no outro aparelho pode ter sumido do array
     * na fusao - continua batida nas estatisticas, entao sem isto seria paga DE
     * NOVO, com outro evento de bonus. Ver conquistasDoLedger em lib/fundir.ts.
     */
    const pagas = new Set(conquistasDoLedger(
      await db.xp.where('tipo').equals('conquista').toArray(), ID_POR_NOME,
    ))
    const novas: Conquista[] = []
    const devolvidas: string[] = []
    let bonus = 0

    for (const q of CONQUISTAS) {
      if (p.conquistas.includes(q.id)) continue
      // ja paga: volta pra lista sem bonus e sem festa
      if (pagas.has(q.id)) { devolvidas.push(q.id); continue }
      if (q.atual(stats) >= q.alvo) {
        novas.push(q)
        bonus += q.xp
      }
    }

    if (novas.length || devolvidas.length) {
      // XP de conquista entra direto, sem multiplicador e sem recursao.
      const ids = [...p.conquistas, ...devolvidas, ...novas.map(n => n.id)]
      if (bonus > 0) {
        await db.xp.put({
          id: uid(), ts: Date.now(), tipo: 'conquista',
          motivo: novas.map(n => n.nome).join(', '), xp: bonus, data: isoDia(new Date()),
          // os ids viajam no evento: e o que o `pagas` ali em cima le
          conquistas: novas.map(n => n.id),
        })
      }
      await salvarPerfil({ conquistas: ids, xp: p.xp + bonus })
    }

    return novas
  })
}

/* ------------------------------------------------------------------ */
/* RECONSTRUCAO A PARTIR DO LEDGER                                     */
/* ------------------------------------------------------------------ */

/** Tamanho da sequencia de dias consecutivos que termina no ULTIMO dia da lista (ja ordenada). */
function sequenciaFinal(dias: string[]): number {
  if (!dias.length) return 0
  let n = 1
  for (let i = dias.length - 1; i > 0; i--) {
    if (diffDias(dias[i - 1], dias[i]) === 1) n++
    else break
  }
  return n
}

/** Maior sequencia de dias consecutivos em QUALQUER ponto da lista (ja ordenada). */
function maiorSequenciaDeDias(dias: string[]): number {
  if (!dias.length) return 0
  let maior = 1
  let atual = 1
  for (let i = 1; i < dias.length; i++) {
    atual = diffDias(dias[i - 1], dias[i]) === 1 ? atual + 1 : 1
    maior = Math.max(maior, atual)
  }
  return maior
}

/**
 * Recalcula xp, streak, melhorStreak e conquistas a partir do que REALMENTE
 * aconteceu - o ledger `db.xp` - em vez de confiar no snapshot guardado em
 * `perfil`.
 *
 * `db.xp` funde certo, registro por registro: dois aparelhos que deram XP em
 * paralelo terminam com os eventos dos dois (ver fundirTabela). Mas o TOTAL
 * que a tela mostra e um contador incremental gravado direto em `perfil.xp` -
 * e `perfil` e uma linha unica, fundida CAMPO A CAMPO (ver fundirPerfil): o
 * valor de `xp` que sobrevive e o de UM dos aparelhos, nunca a soma dos dois.
 * Sem isto, o nivel exibido fica preso no que um dos aparelhos tinha no
 * momento da fusao, mesmo com o ledger completo do lado - e uma conquista
 * desbloqueada so num deles pode sumir do array (mesmo motivo).
 *
 * Precisa rodar depois de qualquer importacao que toque `xp`, `sessoes` ou
 * `corpo` - as sessoes e o peso registrado tambem entram nas estatisticas de
 * conquista (coletarStats). Ver reconstruirMelhores em db/melhores.ts, que
 * resolve o mesmo tipo de problema pros recordes por exercicio.
 */
/**
 * Conserta, uma vez por abertura, o estrago que duas falhas antigas deixaram
 * no XP de quem ja usava o app:
 *
 * - treino pago duas vezes (dois toques no Confirmar antes de concluirSessao
 *   ser atomica): sobram dois eventos 'treino' com o mesmo `sessaoId`. Um
 *   treino paga uma vez so, entao o mais novo sai - com lapide, pra sair dos
 *   outros aparelhos tambem. Eventos de recorde ficam: dois recordes do mesmo
 *   treino podem ter o mesmo texto ("Recorde: 60 kg" em dois exercicios), e
 *   nao da pra separar duplicata de recorde legitimo;
 * - total da tela diferente do ledger (darXP sem transacao perdia somas): o
 *   ledger e a verdade, e reconstruirGamificacao refaz o total a partir dele.
 *
 * So escreve se achou algo - no caso comum e uma leitura da tabela `xp` e mais
 * nada. Devolve quantos eventos duplicados saíram.
 */
export async function sanearXP(): Promise<number> {
  const eventos = (await db.xp.toArray()).sort((a, b) => a.ts - b.ts)
  const pagos = new Set<string>()
  const duplicados: string[] = []
  for (const e of eventos) {
    if (e.tipo !== 'treino' || !e.sessaoId) continue
    if (pagos.has(e.sessaoId)) duplicados.push(e.id)
    else pagos.add(e.sessaoId)
  }
  if (duplicados.length) await apagarLinhas('xp', duplicados)

  const fora = new Set(duplicados)
  const total = eventos.filter(e => !fora.has(e.id)).reduce((t, e) => t + e.xp, 0)
  if (duplicados.length || total !== (await getPerfil()).xp) await reconstruirGamificacao()
  return duplicados.length
}

export async function reconstruirGamificacao(): Promise<void> {
  const eventos = await db.xp.toArray()
  const xp = eventos.reduce((t, e) => t + e.xp, 0)

  const dias = [...new Set(eventos.map(e => e.data))].sort()
  await salvarPerfil({
    xp,
    streak: sequenciaFinal(dias),
    melhorStreak: maiorSequenciaDeDias(dias),
    ultimoDiaAtivo: dias.length ? dias[dias.length - 1] : undefined,
  })

  // conquista que ficou de fora do array na fusao (o campo `conquistas` e por
  // campo inteiro): checarConquistas devolve as ja pagas sem pagar de novo e
  // desbloqueia o que bateu a meta agora. So ADICIONA e nunca remove, entao
  // rodar de novo aqui e seguro
  await checarConquistas()
}
