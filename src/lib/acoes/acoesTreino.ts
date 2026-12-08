/** Treino: iniciar, concluir e corrigir sessao, melhores marcas, notas e exercicios. Reexportado por ./acoes (o resto do app importa de la). */
import { db, uid, hoje, apagarLinha, apagarLinhas, restaurarLinhas } from '../../db'
import { calcularMelhores, dobrarSessao, porExercicio, type SerieAnterior } from '../../db/melhores'
import type { Rotina, Sessao, SerieLog, EventoXP } from '../../db/types'
import { repsIniciais } from '../treino/treino'
import { darXP, reconstruirGamificacao, XP, type GanhoXP } from '../xp/xp'

/* ------------------------------------------------------------------ */
/* TREINO                                                              */
/* ------------------------------------------------------------------ */

/** Cria a sessao a partir de uma rotina, ja com as series planejadas. */
export async function iniciarSessao(rotina?: Rotina, nomeLivre?: string): Promise<string> {
  // so pode existir uma sessao aberta; a anterior vira lixo se estiver vazia
  const abertas = await db.sessoes.where('concluida').equals(0).toArray()
  for (const a of abertas) {
    if (a.series.every(s => !s.feito)) await apagarLinha('sessoes', a.id)
  }

  const series: SerieLog[] = []
  if (rotina) {
    for (const item of rotina.itens) {
      const anteriores = await ultimasSeries(item.exercicioId)
      for (let i = 1; i <= item.series; i++) {
        const ant = serieAnterior(anteriores, i - 1)
        series.push({
          exercicioId: item.exercicioId,
          serie: i,
          // primeira vez: o piso da faixa alvo, em vez de 0 e um "Preencha as repetições" por serie
          reps: ant?.reps ?? repsIniciais(item.repsAlvo),
          carga: ant?.carga ?? item.cargaAlvo ?? 0,
          feito: false,
        })
      }
    }
  }

  const id = uid()
  await db.sessoes.put({
    id,
    rotinaId: rotina?.id,
    nome: nomeLivre ?? rotina?.nome ?? 'Treino livre',
    inicio: Date.now(),
    series,
    concluida: 0,
    atualizadoEm: Date.now(),
  })
  return id
}

/**
 * Ultima carga usada num exercicio (pra ja vir preenchido na proxima).
 * Leitura por chave na tabela `melhores` - antes isso varria todo o historico.
 */
export async function ultimaCarga(exercicioId: string): Promise<{ carga: number; reps: number } | null> {
  const m = await db.melhores.get(exercicioId)
  return m ? { carga: m.ultimaCarga, reps: m.ultimaReps } : null
}

/**
 * As series da ultima vez que o exercicio foi treinado, na ordem. Vazio se
 * nunca foi. Linha antiga (sem `ultimaSeries`) cai na melhor serie, que e o
 * que existia antes - a v8 do banco refaz a tabela, isso e so rede de seguranca.
 */
export async function ultimasSeries(exercicioId: string): Promise<SerieAnterior[]> {
  const m = await db.melhores.get(exercicioId)
  if (!m) return []
  if (m.ultimaSeries?.length) return m.ultimaSeries
  return [{ carga: m.ultimaCarga, reps: m.ultimaReps }]
}

/**
 * O que pre-preencher na serie `indice` (base 0). Se hoje tem mais series do
 * que da ultima vez, as que sobram repetem a ultima serie feita.
 */
export function serieAnterior(anteriores: SerieAnterior[], indice: number): SerieAnterior | null {
  if (!anteriores.length) return null
  return anteriores[Math.min(indice, anteriores.length - 1)]
}

export interface Recorde { carga: number; reps: number; volume: number }

/**
 * Melhor marca historica de um exercicio.
 *
 * O treino em andamento nunca esta aqui: `melhores` so recebe sessao concluida.
 * Por isso quem esta no meio do treino (ou fechando ele) le a marca ANTERIOR,
 * que e exatamente o que a deteccao de recorde precisa.
 */
export async function recordeDe(exercicioId: string): Promise<Recorde> {
  const m = await db.melhores.get(exercicioId)
  if (!m) return { carga: 0, reps: 0, volume: 0 }
  return { carga: m.recordeCarga, reps: m.recordeReps, volume: m.recordeVolume }
}

/** Dobra uma sessao concluida no resumo por exercicio. */
async function registrarMelhores(s: Sessao) {
  for (const [exId, series] of porExercicio(s.series)) {
    const novo = dobrarSessao(await db.melhores.get(exId), exId, series, s.inicio)
    if (novo) await db.melhores.put(novo)
  }
}

/**
 * Refaz a tabela `melhores` do zero. Precisa rodar sempre que as sessoes forem
 * trocadas por fora do fluxo normal - importar backup, baixar da nuvem.
 */
export async function reconstruirMelhores(): Promise<number> {
  const sessoes = await db.sessoes.toArray()
  const linhas = calcularMelhores(sessoes)
  await db.melhores.clear()
  if (linhas.length) await db.melhores.bulkPut(linhas)
  return linhas.length
}

/**
 * `carga` = subiu o peso. `série` = mesma carga (ou menos) mas a melhor serie
 * rendeu mais trabalho que qualquer outra - na pratica, mais repeticoes no
 * mesmo peso. Sem esse segundo tipo, sair de 100x5 pra 100x12 nao era recorde
 * nenhum pro app.
 */
export type TipoPR = 'carga' | 'serie'

export interface PR {
  exercicioId: string
  tipo: TipoPR
  /** kg no tipo 'carga'; carga x reps da melhor serie no tipo 'serie'. */
  valor: number
  anterior: number
  /** So no tipo 'serie': o peso e as reps que formaram o numero. */
  carga?: number
  reps?: number
}

export interface ResumoSessao {
  series: number
  volume: number
  duracaoMs: number
  prs: PR[]
  ganho: GanhoXP
}

/** Fecha o treino: conta volume, detecta recordes e distribui XP. */
export async function concluirSessao(id: string): Promise<ResumoSessao | null> {
  const fim = Date.now()
  /**
   * Confere E marca como concluida na MESMA transacao. Ler, decidir e gravar em
   * passos soltos deixava duas chamadas quase juntas (dois toques no Confirmar
   * antes de o dialogo sumir) passarem ambas pela checagem `concluida` - e o
   * treino era pago duas vezes, com dois eventos de XP e recordes em dobro.
   * Transacoes rw na mesma tabela rodam uma depois da outra: a segunda ja ve
   * a sessao fechada e volta null.
   *
   * Marcar antes de detectar recorde nao muda nada: `recordeDe` le `melhores`,
   * que so recebe esta sessao em registrarMelhores, mais abaixo.
   */
  const s = await db.transaction('rw', db.sessoes, async () => {
    const atual = await db.sessoes.get(id)
    if (!atual || atual.concluida) return null
    // sem nenhuma serie de trabalho nao ha treino: fechar assim dava os 60 XP de
    // treino, contava pra conquista e cumpria a missao do dia sem nada feito -
    // abrir e finalizar em seguida virava fabrica de XP. A tela oferece descartar.
    if (!atual.series.some(g => g.feito && !g.aquecimento)) return null
    await db.sessoes.update(id, { concluida: 1, fim, atualizadoEm: fim })
    return atual
  })
  if (!s) return null

  const feitas = s.series.filter(g => g.feito && !g.aquecimento)
  const volume = feitas.reduce((t, g) => t + g.reps * g.carga, 0)

  // recordes: compara com o historico ANTES de marcar essa sessao como concluida
  const prs: PR[] = []
  for (const [exId, series] of porExercicio(feitas)) {
    const rec = await recordeDe(exId)
    // primeira vez no exercicio nunca e "recorde" - nao ha com o que comparar
    if (rec.carga <= 0) continue

    const melhorCarga = series.reduce((m, g) => Math.max(m, g.carga), 0)
    const melhorSerie = series.reduce((a, b) => (b.carga * b.reps > a.carga * a.reps ? b : a))
    const volume = melhorSerie.carga * melhorSerie.reps

    if (melhorCarga > rec.carga) {
      prs.push({ exercicioId: exId, tipo: 'carga', valor: melhorCarga, anterior: rec.carga })
    } else if (volume > rec.volume) {
      // um so por exercicio: quem subiu a carga quase sempre sobe o volume
      // junto, e contar os dois seria premiar a mesma coisa duas vezes
      prs.push({
        exercicioId: exId, tipo: 'serie', valor: volume, anterior: rec.volume,
        carga: melhorSerie.carga, reps: melhorSerie.reps,
      })
    }
  }

  const baseXP = XP.TREINO + feitas.length * XP.SERIE
    + prs.reduce((t, p) => t + (p.tipo === 'carga' ? XP.PR_CARGA : XP.PR_REPS), 0)

  await registrarMelhores({ ...s, concluida: 1, fim })

  for (const pr of prs) {
    await db.xp.put({
      id: uid(), ts: fim, tipo: 'pr', xp: 0, data: hoje(), sessaoId: id,
      motivo: pr.tipo === 'carga'
        ? `Recorde: ${pr.valor} kg`
        : `Melhor série: ${pr.carga} kg x ${pr.reps}`,
    })
  }

  const motivo = prs.length
    ? `${feitas.length} séries - ${prs.length} recorde${prs.length > 1 ? 's' : ''}!`
    : `${feitas.length} séries concluídas`
  const ganho = await darXP('treino', motivo, baseXP, id)
  await db.sessoes.update(id, { xpGanho: ganho.xp, atualizadoEm: Date.now() })

  return { series: feitas.length, volume, duracaoMs: fim - s.inicio, prs, ganho }
}

/**
 * Joga fora um treino que nao foi finalizado - o "Cancelar treino" de quem
 * tocou em Comecar sem querer. Treino concluido nao passa por aqui (e o
 * apagarSessao, que leva o XP junto).
 *
 * Devolve o que apagou, pro "Desfazer" do aviso pôr de volta (restaurarSessao):
 * com series ja marcadas, um toque errado custaria o treino do dia.
 */
export async function descartarSessao(id: string): Promise<Sessao | null> {
  return db.transaction('rw', db.sessoes, db.apagados, async () => {
    const s = await db.sessoes.get(id)
    if (!s || s.concluida) return null
    await apagarLinha('sessoes', id)
    return s
  })
}

/** Desfaz o descartarSessao: o treino volta em andamento, como estava. */
export async function restaurarSessao(s: Sessao) {
  await restaurarLinhas('sessoes', [{ ...s, concluida: 0 as const }])
}

/** Tamanho maximo da anotacao de um exercicio - e lembrete, nao diario. */
export const NOTA_MAX = 500

/**
 * Grava (ou apaga, com texto vazio) a anotacao pessoal de um exercicio. Vale
 * dali pra frente, em todo treino em que ele aparecer - ver Exercicio.nota.
 */
export async function anotarExercicio(exercicioId: string, texto: string) {
  const nota = texto.trim().slice(0, NOTA_MAX)
  const agora = Date.now()
  // undefined apaga o campo no Dexie - exercicio sem nota fica como era antes
  await db.exercicios.update(exercicioId, {
    nota: nota || undefined, notaEm: nota ? agora : undefined, atualizadoEm: agora,
  })
}

/**
 * O evento de XP saiu deste treino? Desde que os eventos guardam `sessaoId`,
 * pela referencia. Os de antes so tem o instante: os de recorde sao gravados
 * com ts = fim do treino, e o de treino logo em seguida, no darXP - nenhum
 * outro evento 'treino'/'pr' cai a segundos do fim de um treino.
 */
function eventoDoTreino(e: EventoXP, s: Sessao) {
  if (e.sessaoId) return e.sessaoId === s.id
  if (e.tipo !== 'treino' && e.tipo !== 'pr') return false
  return s.fim != null && e.ts >= s.fim && e.ts - s.fim < 10_000
}

/**
 * Apaga um treino ja concluido - um treino registrado por engano, ou com tanto
 * numero errado que nao vale corrigir. O XP dele sai junto: senao apagar e
 * refazer o mesmo treino viraria fabrica de XP. Conquista ja desbloqueada fica.
 */
export async function apagarSessao(id: string) {
  const s = await db.sessoes.get(id)
  if (!s) return
  const eventos = (await db.xp.toArray()).filter(e => eventoDoTreino(e, s)).map(e => e.id)
  await apagarLinha('sessoes', id)
  await apagarLinhas('xp', eventos)
  // recorde, ultima carga, XP total e streak sao derivados: refaz a partir do
  // que sobrou, senao o recorde de um treino que nao existe mais continuava valendo
  await reconstruirMelhores()
  await reconstruirGamificacao()
}

/**
 * Grava as series corrigidas de um treino ja concluido. Sem isto, um 1000 kg
 * digitado no lugar de 100 virava recorde pra sempre - e o recorde e a
 * referencia de todo PR seguinte daquele exercicio. O XP fica como foi
 * ganho: ele paga as series feitas, e corrigir o numero nao muda quantas foram.
 */
export async function corrigirSessao(id: string, series: SerieLog[]) {
  await db.sessoes.update(id, { series, atualizadoEm: Date.now() })
  await reconstruirMelhores()
}

export interface RefsExercicio { rotinas: number; sessoesAbertas: number }

/** Onde um exercicio esta sendo usado agora (nao conta treino ja finalizado). */
export async function ondeUsam(exercicioId: string): Promise<RefsExercicio> {
  const rotinas = await db.rotinas.filter(
    r => r.itens.some(i => i.exercicioId === exercicioId),
  ).count()
  const sessoesAbertas = await db.sessoes.where('concluida').equals(0)
    .filter(s => s.series.some(g => g.exercicioId === exercicioId)).count()
  return { rotinas, sessoesAbertas }
}

/**
 * Apaga o exercicio do catalogo E de tudo que aponta pra ele agora: rotinas e
 * treino em andamento. Sem isso o item continuava nas rotinas como "Exercicio
 * removido" e so dava pra tirar um por um.
 *
 * Treino ja finalizado NAO e tocado de proposito - e o historico, e mexer nele
 * mudaria volume, recorde e XP que ja foram dados.
 */
export async function apagarExercicio(exercicioId: string) {
  const rotinas = await db.rotinas
    .filter(r => r.itens.some(i => i.exercicioId === exercicioId)).toArray()
  for (const r of rotinas) {
    await db.rotinas.update(r.id, {
      itens: r.itens.filter(i => i.exercicioId !== exercicioId),
      atualizadoEm: Date.now(),
    })
  }

  const abertas = await db.sessoes.where('concluida').equals(0)
    .filter(s => s.series.some(g => g.exercicioId === exercicioId)).toArray()
  for (const s of abertas) {
    await db.sessoes.update(s.id, {
      series: renumerarSeries(s.series.filter(g => g.exercicioId !== exercicioId)),
      atualizadoEm: Date.now(),
    })
  }

  await apagarLinha('exercicios', exercicioId)
  // melhores e derivado: nao sincroniza, nao leva lapide
  await db.melhores.delete(exercicioId)
  return { rotinas: rotinas.length, sessoesAbertas: abertas.length }
}

/** Renumera as series de cada exercicio a partir de 1. */
export function renumerarSeries(series: SerieLog[]): SerieLog[] {
  const cont: Record<string, number> = {}
  return series.map(g => {
    cont[g.exercicioId] = (cont[g.exercicioId] ?? 0) + 1
    return { ...g, serie: cont[g.exercicioId] }
  })
}

/** Volume total de uma sessao (usado em varios lugares). */
export function volumeSessao(s: Sessao) {
  return s.series
    .filter(g => g.feito && !g.aquecimento)
    .reduce((t, g) => t + g.reps * g.carga, 0)
}
