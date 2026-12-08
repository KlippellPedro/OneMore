import Dexie, { type Table } from 'dexie'
import type {
  Exercicio, Rotina, Sessao, Alimento, PlanoRefeicao, DietaSalva,
  RegistroDieta, RegistroCorpo, EventoXP, Perfil, Agua, RegistroGlicemia,
  Lembrete, Apagado, SemanaSalva, MarcaDieta,
} from './types'
import { calcularMelhores, type MelhorExercicio } from './melhores'
import { completarSnapshotRegistro } from '../lib/dieta/nutricao'

export class OneMoreDB extends Dexie {
  exercicios!: Table<Exercicio, string>
  rotinas!: Table<Rotina, string>
  sessoes!: Table<Sessao, string>
  alimentos!: Table<Alimento, string>
  planos!: Table<PlanoRefeicao, string>
  dieta!: Table<RegistroDieta, string>
  corpo!: Table<RegistroCorpo, string>
  xp!: Table<EventoXP, string>
  perfil!: Table<Perfil, string>
  agua!: Table<Agua, string>
  glicemia!: Table<RegistroGlicemia, string>
  dietas!: Table<DietaSalva, string>
  lembretes!: Table<Lembrete, string>
  melhores!: Table<MelhorExercicio, string>
  apagados!: Table<Apagado, string>
  semanas!: Table<SemanaSalva, string>
  marcasDieta!: Table<MarcaDieta, string>

  constructor() {
    super('onemore')
    this.version(1).stores({
      exercicios: 'id, nome, grupo, equipamento, favorito, custom',
      rotinas: 'id, nome, ordem, arquivada',
      sessoes: 'id, rotinaId, inicio, concluida',
      alimentos: 'id, nome, categoria, favorito, custom',
      planos: 'id, ordem',
      dieta: 'id, data, refeicao, alimentoId, [data+refeicao]',
      corpo: 'id, data',
      xp: 'id, ts, data, tipo',
      perfil: 'id',
      agua: 'id, data',
    })

    // v2: registros de glicemia e insulina
    this.version(2).stores({
      glicemia: 'id, data, ts, momento',
    })

    // v3: cardapios salvos com nome, pra ter mais de uma dieta e alternar
    this.version(3).stores({
      dietas: 'id, nome, atualizadoEm',
    })

    // v4: agenda de lembretes - o service worker le essa tabela direto
    this.version(4).stores({
      lembretes: 'id, ts, tipo',
    })

    // v5: resumo por exercicio (recorde e ultima carga). Dado derivado: existe
    // so pra nao varrer o historico inteiro a cada exercicio. Ver db/melhores.ts
    this.version(5).stores({
      melhores: 'exercicioId',
    }).upgrade(async tx => {
      const sessoes = await tx.table('sessoes').toArray()
      const linhas = calcularMelhores(sessoes)
      if (linhas.length) await tx.table('melhores').bulkPut(linhas)
    })

    /**
     * v6: flags indexadas viram 0/1.
     *
     * `concluída` e `arquivada` eram boolean, e o IndexedDB nao aceita boolean
     * como chave: o indice existia no schema mas nao indexava nada, entao toda
     * consulta caia em varredura da tabela inteira.
     *
     * `favorito` e `custom` saem do schema em vez de virar 0/1: as duas listas
     * sao carregadas inteiras pra montar os mapas, o filtro acontece em memoria
     * e nunca passou por indice nenhum.
     */
    this.version(6).stores({
      exercicios: 'id, nome, grupo, equipamento',
      alimentos: 'id, nome, categoria',
    }).upgrade(async tx => {
      await tx.table('sessoes').toCollection().modify(s => { s.concluida = s.concluida ? 1 : 0 })
      await tx.table('rotinas').toCollection().modify(r => { r.arquivada = r.arquivada ? 1 : 0 })
    })

    /**
     * v7: lapides. A sincronizacao passou a fundir os dois lados em vez de um
     * sobrescrever o outro, e fusao sem lapide nunca apaga nada - o registro
     * que voce removeu aqui volta do outro aparelho na proxima sincronizacao.
     */
    this.version(7).stores({
      apagados: 'id, ts, tabela',
    })

    /**
     * v8: `melhores` passa a guardar as series da ultima vez, uma a uma
     * (ultimaSeries). Quem ja tinha treino registrado so tem a melhor serie
     * nas linhas antigas, entao refaz a tabela a partir das sessoes.
     */
    this.version(8).stores({}).upgrade(async tx => {
      const linhas = calcularMelhores(await tx.table('sessoes').toArray())
      await tx.table('melhores').clear()
      if (linhas.length) await tx.table('melhores').bulkPut(linhas)
    })

    /**
     * v9: semanas de treino salvas com nome - o "save" das rotinas, pra voltar
     * a semana inteira se algo der errado. Ver SemanaSalva em db/types.ts.
     */
    this.version(9).stores({
      semanas: 'id, atualizadoEm',
    })

    /**
     * v10: cada lancamento da dieta passa a guardar nome, marca e nutrientes
     * da porcao no momento em que foi registrada. O preenchimento usa o
     * catalogo local atual como referencia para o historico antigo.
     */
    this.version(10).stores({}).upgrade(async tx => {
      const alimentos = new Map<string, Alimento>(
        (await tx.table('alimentos').toArray()).map((a: Alimento) => [a.id, a] as const),
      )
      const registros = await tx.table('dieta').toArray() as RegistroDieta[]
      if (registros.length) {
        await tx.table('dieta').bulkPut(registros.map(r =>
          completarSnapshotRegistro(r, alimentos.get(r.alimentoId)),
        ))
      }
    })

    // v11: indice para buscar os lancamentos mais recentes sem varrer todo o diario.
    this.version(11).stores({
      dieta: 'id, data, refeicao, alimentoId, ts, [data+refeicao]',
    })

    /**
     * v12: marcas do dia da dieta (refeicao pulada ou trocada, dia fechado).
     * Tabela nova e sincronizada, pelo mesmo caminho que `semanas` usou na v9.
     */
    this.version(12).stores({
      marcasDieta: 'id, data',
    })
  }
}

export const db = new OneMoreDB()

/* ------------------------------------------------------------------ */
/* AVISO DE ESCRITA (sincronizacao continua)                           */
/* ------------------------------------------------------------------ */

/**
 * Derivadas: recalculadas a partir das outras, nunca sincronizadas. Gravar
 * nelas nao e "o usuario mudou algo", entao nao acorda o sync - senao
 * reconstruir os recordes depois de baixar ja agendaria outra publicacao.
 */
const DERIVADAS = new Set(['melhores', 'lembretes'])

type OuvinteEscrita = (tabela: string) => void
const ouvintes = new Set<OuvinteEscrita>()
let silencio = 0

/**
 * Avisa a cada gravacao em tabela sincronizada. Um ponto so, em vez de marcar
 * "sujo" nas dezenas de lugares que escrevem: o middleware do Dexie ve toda
 * mutacao que passa, inclusive as que vierem de codigo novo amanha.
 */
export function escutarEscrita(cb: OuvinteEscrita) {
  ouvintes.add(cb)
  return () => { ouvintes.delete(cb) }
}

/**
 * Roda sem avisar ninguem. A sincronizacao usa isto pra gravar o que baixou:
 * sem o silencio, receber dado do outro aparelho contaria como mudanca local
 * e agendaria nova publicacao - os dois aparelhos ficariam se cutucando em
 * looping, cada um reagindo ao eco do outro.
 */
export async function semAvisarEscrita<T>(fn: () => Promise<T>): Promise<T> {
  silencio++
  try { return await fn() } finally { silencio-- }
}

db.use({
  stack: 'dbcore',
  name: 'aviso-de-escrita',
  create: abaixo => ({
    ...abaixo,
    table: nome => {
      const tabela = abaixo.table(nome)
      if (DERIVADAS.has(nome)) return tabela
      return {
        ...tabela,
        mutate: req => tabela.mutate(req).then(r => {
          if (!silencio) for (const ouvinte of ouvintes) ouvinte(nome)
          return r
        }),
      }
    },
  }),
})

/** Converte pra 0/1 - o formato que o IndexedDB aceita indexar. */
export const flag = (v: unknown): 0 | 1 => (v ? 1 : 0)

/**
 * Poe as flags indexadas no formato certo. Alem da migracao v6, precisa rodar
 * depois de QUALQUER importacao: backup antigo chega com boolean/undefined, e
 * nesse formato a linha nao entra no indice - as rotinas sumiriam da lista e o
 * historico de treinos ficaria invisivel.
 */
export async function normalizarFlags() {
  await db.sessoes.toCollection().modify(s => { s.concluida = flag(s.concluida) })
  await db.rotinas.toCollection().modify(r => { r.arquivada = flag(r.arquivada) })
}

/** Tabelas que entram na sincronizacao e podem receber lapide. */
export type TabelaSync =
  | 'exercicios' | 'rotinas' | 'sessoes' | 'alimentos' | 'planos' | 'dietas'
  | 'dieta' | 'corpo' | 'xp' | 'agua' | 'glicemia' | 'semanas' | 'marcasDieta'

/**
 * Apaga uma linha E registra a lapide, na mesma operacao. Use SEMPRE isto em
 * vez de db.<tabela>.delete() no que for sincronizado: um delete solto some
 * daqui e volta do outro aparelho na proxima fusao.
 */
export async function apagarLinha(tabela: TabelaSync, chave: string) {
  await (db[tabela] as Table<{ id: string }, string>).delete(chave)
  await db.apagados.put({ id: `${tabela}:${chave}`, tabela, chave, ts: Date.now() })
}

/**
 * Desfaz um apagarLinha/apagarLinhas: grava as linhas de volta com carimbo
 * novo e tira a lapide daqui. O carimbo novo e o que vence a lapide que ja
 * tiver ido pra nuvem - a fusao so apaga linha editada ANTES da lapide.
 */
export async function restaurarLinhas<T extends { id: string }>(tabela: TabelaSync, linhas: T[]) {
  if (!linhas.length) return
  const agora = Date.now()
  await (db[tabela] as unknown as Table<T, string>).bulkPut(linhas.map(l => ({ ...l, atualizadoEm: agora })))
  await db.apagados.bulkDelete(linhas.map(l => `${tabela}:${l.id}`))
}

/** Igual a apagarLinha, pra varias chaves da mesma tabela. */
export async function apagarLinhas(tabela: TabelaSync, chaves: string[]) {
  if (!chaves.length) return
  await (db[tabela] as Table<{ id: string }, string>).bulkDelete(chaves)
  const ts = Date.now()
  await db.apagados.bulkPut(chaves.map(chave => ({ id: `${tabela}:${chave}`, tabela, chave, ts })))
}

/**
 * Lapide velha nao serve pra nada: se o outro aparelho passou meses sem
 * sincronizar, o registro dele ja e historia antiga de qualquer jeito.
 */
const DIAS_LAPIDE = 180

export async function limparLapidesVelhas() {
  const corte = Date.now() - DIAS_LAPIDE * 24 * 60 * 60 * 1000
  /**
   * semAvisarEscrita e obrigatorio aqui, nao zelo. Isto roda no fim de TODA
   * sincronizacao, e um delete conta como escrita mesmo quando nao ha lapide
   * velha nenhuma pra apagar - avisando, cada sincronizacao agendaria a
   * proxima e o app baixaria o estado inteiro de tres em tres segundos, para
   * sempre, sem ninguem ter mexido em nada.
   */
  await semAvisarEscrita(() => db.apagados.where('ts').below(corte).delete())
}

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

export const hoje = () => isoDia(new Date())

export function isoDia(d: Date) {
  // Data LOCAL, nao UTC. toISOString() joga o dia pra tras no Brasil.
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function diaMais(iso: string, delta: number) {
  const [a, m, d] = iso.split('-').map(Number)
  const dt = new Date(a, m - 1, d)
  dt.setDate(dt.getDate() + delta)
  return isoDia(dt)
}

export function diffDias(a: string, b: string) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  const da = Date.UTC(ay, am - 1, ad)
  const dbb = Date.UTC(by, bm - 1, bd)
  return Math.round((dbb - da) / 86400000)
}

export const PERFIL_PADRAO: Perfil = {
  id: 'me',
  nome: 'Jogador',
  sexo: 'M',
  alturaCm: 175,
  pesoKg: 75,
  atividade: 1.55,
  objetivo: 'manutencao',
  metaKcal: 2400,
  metaProt: 150,
  metaCarb: 260,
  metaGord: 75,
  metaAgua: 3000,
  metaTreinosSemana: 4,
  xp: 0,
  streak: 0,
  melhorStreak: 0,
  conquistas: [],
  atualizadoEm: Date.now(),
}

/**
 * Le-e-cria (se faltar) numa unica transacao. Sem isso, ler e gravar sao DUAS
 * operacoes separadas: uma sincronizacao rodando `importar()` no meio - que
 * limpa a tabela e repoe em seguida - podia ser pega bem no intervalo entre as
 * duas, ver a tabela vazia e recriar o perfil padrao por cima do que estava
 * prestes a chegar da nuvem.
 */
export async function getPerfil(): Promise<Perfil> {
  return db.transaction('rw', db.perfil, async () => {
    const p = await db.perfil.get('me')
    if (p) return p
    await db.perfil.put(PERFIL_PADRAO)
    return PERFIL_PADRAO
  })
}

/**
 * Le, aplica o patch e grava numa unica transacao. Sem isso, duas chamadas
 * concorrentes (ou uma delas correndo contra a importacao da sincronizacao)
 * podiam ler o mesmo "atual" e a segunda escrita apagar o que a primeira
 * acabou de gravar - perda silenciosa de campo, nao so no perfil vindo de
 * outro aparelho como dentro do proprio aparelho (dois `salvarPerfil` quase
 * juntos, ex.: ganhar XP de refeicao e de agua na mesma acao).
 */
export async function salvarPerfil(patch: Partial<Perfil>) {
  return db.transaction('rw', db.perfil, async () => {
    const atual = await getPerfil()
    const agora = Date.now()
    // carimba so os campos que este patch de fato tocou - e o que permite a
    // fusao decidir campo a campo em vez de por linha inteira. Ver fundirPerfil.
    const camposEm = { ...atual.camposEm }
    for (const chave of Object.keys(patch)) camposEm[chave] = agora
    const novo = { ...atual, ...patch, id: 'me' as const, atualizadoEm: agora, camposEm }
    await db.perfil.put(novo)
    return novo
  })
}
