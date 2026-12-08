import { db, uid, hoje, isoDia, diffDias, getPerfil, salvarPerfil, apagarLinhas } from '../../db'
import type { Perfil, Sessao } from '../../db/types'
import { conquistasDoLedger } from '../sync/fundir'
import { calcNivel, rankDoNivel } from './nivel'
import {
  CONQUISTAS, ID_POR_NOME, estatisticasDeTreinos,
  type Conquista, type StatsConquista,
} from './conquistas'

/* ------------------------------------------------------------------ */
/* CURVA DE NIVEL E RANKS                                              */
/*                                                                     */
/* A conta pura mora em lib/xp/nivel.ts (testavel sem banco). Reexportada  */
/* aqui pra quem ja importava daqui nao precisar mudar nada.            */
/* ------------------------------------------------------------------ */

export {
  xpDoNivel, xpAcumuladoAte, calcNivel, RANKS, rankDoNivel, indiceDoRank, proximoRank, infoRank, textoProximoRank,
} from './nivel'
export type { EstadoNivel, Rank, InfoRank } from './nivel'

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
  /** Fechar o dia dizendo que registrou tudo. Vale mesmo acima da meta: o que premia e anotar. */
  DIA_REGISTRADO: 25,
  AGUA_OK: 15,
  PESO: 15,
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

  /**
   * O bonus de conquista entra no XP DEPOIS da conta acima, e ele sozinho pode
   * passar de nivel (ou de rank): "Veterano" paga 400 XP. Medir o nivel antes
   * do bonus fazia essa subida acontecer calada - sem a tela de level up, e a
   * pessoa so notava o numero diferente. O nivel de agora e o que vale.
   */
  const fim = conquistas.some(q => q.xp > 0) ? calcNivel((await getPerfil()).xp) : depois

  return {
    xp,
    motivo,
    subiuNivel: fim.nivel > antes.nivel,
    subiuRank: rankDoNivel(antes.nivel).nome !== rankDoNivel(fim.nivel).nome,
    nivel: fim.nivel,
    nivelAntes: antes.nivel,
    streak,
    conquistas,
  }
}

/* ------------------------------------------------------------------ */
/* CONQUISTAS                                                          */
/* ------------------------------------------------------------------ */

export {
  CONQUISTAS, NOMES_ANTIGOS_CONQUISTA, ID_POR_NOME, GRUPOS_CONQUISTA,
  estatisticasDeTreinos, fracaoDaConquista, proximasConquistas, resumoConquistas, conquistasPorGrupo,
} from './conquistas'
export type {
  Conquista, StatsConquista, GrupoConquista, InfoGrupo, ResumoConquistas, GrupoComConquistas,
} from './conquistas'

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
  const [sessoes, prs, diasDieta, diasProteina, diasAgua, refeicoes, corpo, diasFechados] = await Promise.all([
    sessoesConcluidas ?? db.sessoes.where('concluida').equals(1).toArray(),
    db.xp.where('tipo').equals('pr').count(),
    db.xp.where('tipo').equals('dieta').count(),
    db.xp.where('tipo').equals('proteina').count(),
    db.xp.where('tipo').equals('agua').count(),
    db.xp.where('tipo').equals('refeicao').count(),
    db.corpo.toArray(),
    // a tabela de marcas e pequena (uma linha por refeicao resolvida), sem indice por alvo
    db.marcasDieta.filter(m => m.alvo === '_dia' && m.estado === 'fechado').count(),
  ])

  // treino fechado sem nenhuma serie de trabalho (de antes de concluirSessao
  // barrar isso) nao conta pra "Conclua N treinos" - ver estatisticasDeTreinos
  const t = estatisticasDeTreinos(sessoes)
  const pesos = corpo.filter(r => r.peso != null).length

  return {
    treinos: t.treinos,
    series: t.series,
    volumeTotal: t.volume,
    streak: p.streak,
    melhorStreak: p.melhorStreak,
    diasDieta,
    prs,
    nivel: calcNivel(p.xp).nivel,
    exerciciosDistintos: t.exerciciosDistintos,
    pesosRegistrados: pesos,
    diasProteina,
    diasAgua,
    refeicoes,
    diasFechados,
    madrugadas: t.madrugadas,
    noites: t.noites,
    maiorVolumeTreino: t.maiorVolumeTreino,
    maiorSeriesTreino: t.maiorSeriesTreino,
    maxDiasNaSemana: t.maxDiasNaSemana,
    treinouEmFeriado: t.treinouEmFeriado,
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
     * NOVO, com outro evento de bonus. Ver conquistasDoLedger em lib/sync/fundir.ts.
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
