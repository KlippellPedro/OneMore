import type { Sessao } from '../../db/types'

/**
 * O catalogo de conquistas e as contas em cima dele - a parte PURA (sem banco),
 * pra testar no node. O que le o banco (coletarStats, checarConquistas) fica em
 * `lib/xp/xp.ts`, que reexporta tudo daqui.
 *
 * Regras que NAO podem quebrar:
 * - `id` e eterno: e o que viaja no evento de XP e no `perfil.conquistas`.
 * - `nome` nao leva virgula (o motivo do evento junta os nomes com ", ") e e
 *   unico (e a chave do ID_POR_NOME pros eventos antigos, que so tem o nome).
 * - conquista nova pode ja nascer batida pra quem tem historico: a checagem
 *   paga o bonus uma vez e a fila de festa lida com varias de uma vez.
 */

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
  /** Dias com a meta de proteina batida. */
  diasProteina: number
  /** Dias com a meta de agua batida. */
  diasAgua: number
  /** Refeicoes anotadas (uma por refeicao do dia, nao por alimento). */
  refeicoes: number
  /** Dias que a pessoa fechou dizendo "registrei tudo" (marca `_dia` fechado). */
  diasFechados: number
  /** Treinos comecados entre 4h e 7h. */
  madrugadas: number
  /** Treinos comecados depois das 21h (ou antes das 4h). */
  noites: number
  /** Maior volume (kg) de um treino so. */
  maiorVolumeTreino: number
  /** Maior numero de series de trabalho num treino so. */
  maiorSeriesTreino: number
  /** Mais dias DIFERENTES treinados numa mesma semana (segunda a domingo). */
  maxDiasNaSemana: number
  /** 1 se ja treinou no Natal ou no Ano Novo. */
  treinouEmFeriado: number
}

export type GrupoConquista =
  | 'treino' | 'volume' | 'sequencia' | 'dieta' | 'recordes' | 'habito' | 'variedade' | 'nivel'

export interface InfoGrupo { id: GrupoConquista; nome: string; icone: string; dica: string }

/** Na ordem em que aparecem na tela. */
export const GRUPOS_CONQUISTA: InfoGrupo[] = [
  { id: 'treino', nome: 'Treinos e séries', icone: 'halter', dica: 'Cada treino fechado conta' },
  { id: 'volume', nome: 'Carga levantada', icone: 'anilha', dica: 'Série x repetições x kg, somado' },
  { id: 'sequencia', nome: 'Sequência', icone: 'chama', dica: 'Dias seguidos com qualquer atividade' },
  { id: 'recordes', nome: 'Recordes', icone: 'foguete', dica: 'Carga ou série melhor que a anterior' },
  { id: 'habito', nome: 'Hábitos', icone: 'relogio', dica: 'Jeito e hora de treinar' },
  { id: 'dieta', nome: 'Alimentação e água', icone: 'talheres', dica: 'Metas do dia batidas' },
  { id: 'variedade', nome: 'Variedade e corpo', icone: 'bussola', dica: 'Exercícios novos e medidas' },
  { id: 'nivel', nome: 'Níveis e ranks', icone: 'trofeu', dica: 'Vêm sozinhos com o XP' },
]

export interface Conquista {
  id: string
  grupo: GrupoConquista
  nome: string
  desc: string
  /** Nome do icone em components/Icone.tsx - nunca emoji. */
  icone: string
  xp: number
  alvo: number
  atual: (s: StatsConquista) => number
  /** Escondida ate ser conquistada: a tela mostra "Conquista secreta" no lugar. */
  secreta?: boolean
}

const c = (
  id: string, grupo: GrupoConquista, nome: string, desc: string, icone: string, xp: number,
  atual: (s: StatsConquista) => number, alvo: number, secreta?: boolean,
): Conquista => ({ id, grupo, nome, desc, icone, xp, atual, alvo, ...(secreta ? { secreta } : {}) })

export const CONQUISTAS: Conquista[] = [
  /* -------- treinos e series -------- */
  c('t1', 'treino', 'Primeiro Ferro', 'Conclua seu primeiro treino', 'chama', 50, s => s.treinos, 1),
  c('t10', 'treino', 'Constante', 'Conclua 10 treinos', 'halter', 120, s => s.treinos, 10),
  c('t25', 'treino', 'Pegando o Ritmo', 'Conclua 25 treinos', 'faisca', 220, s => s.treinos, 25),
  c('t50', 'treino', 'Veterano', 'Conclua 50 treinos', 'medalha', 400, s => s.treinos, 50),
  c('t100', 'treino', 'Centurião', 'Conclua 100 treinos', 'escudo', 900, s => s.treinos, 100),
  c('t250', 'treino', 'Inabalável', 'Conclua 250 treinos', 'montanha', 2500, s => s.treinos, 250),
  c('t500', 'treino', 'Lenda da Academia', 'Conclua 500 treinos', 'trofeu', 5000, s => s.treinos, 500),
  c('s100', 'treino', 'Cem na Conta', 'Complete 100 séries', 'alvo', 80, s => s.series, 100),
  c('s500', 'treino', 'Meio Milhar', 'Complete 500 séries', 'grafico-linha', 200, s => s.series, 500),
  c('s2000', 'treino', 'Máquina', 'Complete 2000 séries', 'chip', 700, s => s.series, 2000),
  c('s5000', 'treino', 'Motor Diesel', 'Complete 5000 séries', 'chip', 1800, s => s.series, 5000),

  /* -------- carga -------- */
  c('v10', 'volume', 'Dez Toneladas', 'Levante 10.000 kg no total', 'anilha', 100, s => s.volumeTotal, 10000),
  c('v50', 'volume', '50 Toneladas', 'Levante 50.000 kg no total', 'anilha', 250, s => s.volumeTotal, 50000),
  c('v100', 'volume', 'Cem Toneladas', 'Levante 100.000 kg no total', 'predio', 450, s => s.volumeTotal, 100000),
  c('v250', 'volume', '250 Toneladas', 'Levante 250.000 kg no total', 'predio', 800, s => s.volumeTotal, 250000),
  c('v500', 'volume', 'Meio Milhão', 'Levante 500.000 kg no total', 'montanha', 1600, s => s.volumeTotal, 500000),
  c('v1m', 'volume', 'Um Milhão', 'Levante 1.000.000 kg no total', 'planeta', 3000, s => s.volumeTotal, 1000000),

  /* -------- sequencia -------- */
  c('st3', 'sequencia', 'Pegou o Embalo', '3 dias seguidos de atividade', 'chama', 60, s => s.melhorStreak, 3),
  c('st7', 'sequencia', 'Semana Cheia', '7 dias seguidos de atividade', 'calendario', 150, s => s.melhorStreak, 7),
  c('st14', 'sequencia', 'Quinzena de Aço', '14 dias seguidos de atividade', 'calendario', 300, s => s.melhorStreak, 14),
  c('st30', 'sequencia', 'Mês Perfeito', '30 dias seguidos de atividade', 'lua', 600, s => s.melhorStreak, 30),
  c('st60', 'sequencia', 'Dois Meses de Foco', '60 dias seguidos de atividade', 'lua', 1200, s => s.melhorStreak, 60),
  c('st100', 'sequencia', 'Disciplina', '100 dias seguidos de atividade', 'diamante', 2000, s => s.melhorStreak, 100),
  c('st365', 'sequencia', 'Ano de Ferro', '365 dias seguidos de atividade', 'escudo', 6000, s => s.melhorStreak, 365),

  /* -------- recordes -------- */
  c('pr1', 'recordes', 'Quebrou o Teto', 'Bata seu primeiro recorde pessoal', 'foguete', 40, s => s.prs, 1),
  c('pr10', 'recordes', 'Mais Forte', 'Bata 10 recordes pessoais', 'foguete', 250, s => s.prs, 10),
  c('pr50', 'recordes', 'Evolução Constante', 'Bata 50 recordes pessoais', 'barras', 900, s => s.prs, 50),
  c('pr150', 'recordes', 'Sem Teto', 'Bata 150 recordes pessoais', 'estrela', 2200, s => s.prs, 150),

  /* -------- habitos (jeito e hora de treinar) -------- */
  c('mad5', 'habito', 'Madrugador', 'Comece 5 treinos entre 4h e 7h da manhã', 'sino', 200, s => s.madrugadas, 5),
  c('noite5', 'habito', 'Coruja', 'Comece 5 treinos depois das 21h', 'lua', 200, s => s.noites, 5),
  c('sem5', 'habito', 'Semana de Guerra', 'Treine em 5 dias diferentes da mesma semana', 'alvo', 300, s => s.maxDiasNaSemana, 5),
  c('vs10', 'habito', 'Treino Pesado', 'Levante 10.000 kg num treino só', 'anilha', 250, s => s.maiorVolumeTreino, 10000),
  c('mar30', 'habito', 'Maratona', 'Faça 30 séries de trabalho num treino só', 'relogio', 300, s => s.maiorSeriesTreino, 30),
  c('feriado', 'habito', 'Feriado de Ferro', 'Treine no Natal ou no Ano Novo', 'estrela', 400, s => s.treinouEmFeriado, 1, true),

  /* -------- alimentacao e agua -------- */
  c('d3', 'dieta', 'Três na Meta', '3 dias batendo a meta de calorias', 'prato', 60, s => s.diasDieta, 3),
  c('d7', 'dieta', 'Dieta na Régua', '7 dias batendo a meta de calorias', 'folha', 200, s => s.diasDieta, 7),
  c('d30', 'dieta', 'Chef do Shape', '30 dias batendo a meta de calorias', 'chapeu', 700, s => s.diasDieta, 30),
  c('d60', 'dieta', 'Nutrição Sólida', '60 dias batendo a meta de calorias', 'chapeu', 1400, s => s.diasDieta, 60),
  c('pt7', 'dieta', 'Proteína em Dia', '7 dias batendo a meta de proteína', 'talheres', 150, s => s.diasProteina, 7),
  c('pt30', 'dieta', 'Músculo Alimentado', '30 dias batendo a meta de proteína', 'talheres', 600, s => s.diasProteina, 30),
  c('a7', 'dieta', 'Hidratado', '7 dias batendo a meta de água', 'gota', 120, s => s.diasAgua, 7),
  c('a30', 'dieta', 'Oásis', '30 dias batendo a meta de água', 'gota', 450, s => s.diasAgua, 30),
  c('r50', 'dieta', 'Diário Fiel', 'Anote 50 refeições', 'prancheta', 150, s => s.refeicoes, 50),
  c('r300', 'dieta', 'Cronista da Dieta', 'Anote 300 refeições', 'prancheta', 700, s => s.refeicoes, 300),
  c('f7', 'dieta', 'Diário Honesto', 'Feche 7 dias registrando tudo, inclusive o que fugiu do plano', 'calendario', 150, s => s.diasFechados, 7),
  c('f30', 'dieta', 'Livro Aberto', 'Feche 30 dias registrando tudo, inclusive o que fugiu do plano', 'calendario', 600, s => s.diasFechados, 30),

  /* -------- variedade e corpo -------- */
  c('ex10', 'variedade', 'Curioso', 'Treine 10 exercícios diferentes', 'bussola', 80, s => s.exerciciosDistintos, 10),
  c('ex20', 'variedade', 'Explorador', 'Treine 20 exercícios diferentes', 'bussola', 150, s => s.exerciciosDistintos, 20),
  c('ex40', 'variedade', 'Enciclopédia de Ferro', 'Treine 40 exercícios diferentes', 'bussola', 400, s => s.exerciciosDistintos, 40),
  c('p1', 'variedade', 'Na Balança', 'Registre seu peso pela primeira vez', 'balanca', 30, s => s.pesosRegistrados, 1),
  c('p10', 'variedade', 'Sob Controle', 'Registre seu peso 10 vezes', 'balanca', 120, s => s.pesosRegistrados, 10),
  c('p30', 'variedade', 'Olho no Ponteiro', 'Registre seu peso 30 vezes', 'balanca', 350, s => s.pesosRegistrados, 30),

  /* -------- niveis e ranks (sem bonus de XP: vem do proprio XP) -------- */
  c('n5', 'nivel', 'Aquecendo', 'Alcance o nível 5 e o rank Bronze', 'raio', 0, s => s.nivel, 5),
  c('n10', 'nivel', 'Prata', 'Alcance o nível 10 e o rank Prata', 'estrela', 0, s => s.nivel, 10),
  c('n20', 'nivel', 'Ouro', 'Alcance o nível 20 e o rank Ouro', 'trofeu', 0, s => s.nivel, 20),
  c('n35', 'nivel', 'Platina', 'Alcance o nível 35 e o rank Platina', 'hexagono', 0, s => s.nivel, 35),
  c('n50', 'nivel', 'Elite', 'Alcance o nível 50', 'coroa', 0, s => s.nivel, 50),
  c('n55', 'nivel', 'Diamante', 'Alcance o nível 55 e o rank Diamante', 'diamante', 0, s => s.nivel, 55),
  c('n80', 'nivel', 'Mestre', 'Alcance o nível 80 e o rank Mestre', 'estrela', 0, s => s.nivel, 80),
  c('n100', 'nivel', 'Lenda', 'Alcance o nível 100 e o rank Lenda', 'coroa', 0, s => s.nivel, 100),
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

/* ------------------------------------------------------------------ */
/* LEITURA DOS TREINOS                                                 */
/* ------------------------------------------------------------------ */

type TreinoLido = Pick<Sessao, 'inicio' | 'series'>

export interface EstatisticasDeTreinos {
  treinos: number
  series: number
  volume: number
  exerciciosDistintos: number
  madrugadas: number
  noites: number
  maiorVolumeTreino: number
  maiorSeriesTreino: number
  maxDiasNaSemana: number
  treinouEmFeriado: number
}

const dois = (n: number) => String(n).padStart(2, '0')
const diaLocal = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`

/** A segunda-feira da semana de `d` (hora local), como "aaaa-mm-dd". */
function segundaDa(d: Date): string {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7))
  return diaLocal(s)
}

/**
 * Tudo que as conquistas tiram dos treinos, numa passada so. Treino sem
 * nenhuma serie de trabalho (aquecimento nao conta) nao e treino - mesma regra
 * de concluirSessao. Horario e dia sao os do aparelho, que e o que a pessoa
 * sente como "de madrugada" ou "no Natal".
 */
export function estatisticasDeTreinos(sessoes: TreinoLido[]): EstatisticasDeTreinos {
  let treinos = 0, series = 0, volume = 0
  let madrugadas = 0, noites = 0, maiorVolumeTreino = 0, maiorSeriesTreino = 0
  let treinouEmFeriado = 0
  const exercicios = new Set<string>()
  const diasPorSemana = new Map<string, Set<string>>()

  for (const s of sessoes) {
    let seriesDoTreino = 0, volumeDoTreino = 0
    for (const g of s.series) {
      if (!g.feito || g.aquecimento) continue
      seriesDoTreino++
      volumeDoTreino += g.reps * g.carga
      exercicios.add(g.exercicioId)
    }
    if (!seriesDoTreino) continue

    treinos++
    series += seriesDoTreino
    volume += volumeDoTreino
    maiorSeriesTreino = Math.max(maiorSeriesTreino, seriesDoTreino)
    maiorVolumeTreino = Math.max(maiorVolumeTreino, volumeDoTreino)

    const quando = new Date(s.inicio)
    const hora = quando.getHours()
    if (hora >= 4 && hora < 7) madrugadas++
    else if (hora >= 21 || hora < 4) noites++

    const mes = quando.getMonth(), dia = quando.getDate()
    if ((mes === 11 && dia === 25) || (mes === 0 && dia === 1)) treinouEmFeriado = 1

    const semana = segundaDa(quando)
    const dias = diasPorSemana.get(semana) ?? new Set<string>()
    dias.add(diaLocal(quando))
    diasPorSemana.set(semana, dias)
  }

  let maxDiasNaSemana = 0
  for (const dias of diasPorSemana.values()) maxDiasNaSemana = Math.max(maxDiasNaSemana, dias.size)

  return {
    treinos, series, volume, exerciciosDistintos: exercicios.size,
    madrugadas, noites, maiorVolumeTreino, maiorSeriesTreino, maxDiasNaSemana, treinouEmFeriado,
  }
}

/* ------------------------------------------------------------------ */
/* CONTAS PRA TELA                                                     */
/* ------------------------------------------------------------------ */

/**
 * Quanto da conquista ja foi, de 0 a 1. Nivel comeca em 1, nao em 0: sem isso
 * quem acabou de instalar o app ja aparecia com 20% de "Aquecendo" (nivel 5) e
 * essa seria a "proxima conquista" dele, antes mesmo do primeiro treino.
 */
export function fracaoDaConquista(q: Conquista, s: StatsConquista): number {
  const f = q.grupo === 'nivel'
    ? (q.atual(s) - 1) / (q.alvo - 1)
    : q.atual(s) / q.alvo
  return Math.max(0, Math.min(1, f))
}

/**
 * As que estao mais perto de sair. Empate fica na ordem do catalogo, que vai
 * do mais facil pro mais dificil dentro de cada grupo. Secreta nao entra: o
 * ponto dela e nao avisar.
 */
export function proximasConquistas(feitas: string[], s: StatsConquista, quantas = 3): Conquista[] {
  const ja = new Set(feitas)
  return CONQUISTAS
    .map((q, ordem) => ({ q, ordem, f: fracaoDaConquista(q, s) }))
    .filter(x => !ja.has(x.q.id) && !x.q.secreta && x.f < 1)
    .sort((a, b) => b.f - a.f || a.ordem - b.ordem)
    .slice(0, quantas)
    .map(x => x.q)
}

export interface ResumoConquistas {
  feitas: number
  total: number
  /** XP de bonus ja recebido. */
  xpGanho: number
  /** XP de bonus que ainda esta na mesa. */
  xpAFazer: number
}

export function resumoConquistas(feitas: string[]): ResumoConquistas {
  const ja = new Set(feitas)
  let xpGanho = 0, xpAFazer = 0, n = 0
  for (const q of CONQUISTAS) {
    if (ja.has(q.id)) { n++; xpGanho += q.xp } else xpAFazer += q.xp
  }
  return { feitas: n, total: CONQUISTAS.length, xpGanho, xpAFazer }
}

export interface GrupoComConquistas { grupo: InfoGrupo; itens: Conquista[]; feitas: number }

/** O catalogo repartido nos grupos, na ordem da tela. */
export function conquistasPorGrupo(feitas: string[]): GrupoComConquistas[] {
  const ja = new Set(feitas)
  return GRUPOS_CONQUISTA.map(grupo => {
    const itens = CONQUISTAS.filter(q => q.grupo === grupo.id)
    return { grupo, itens, feitas: itens.filter(q => ja.has(q.id)).length }
  }).filter(g => g.itens.length > 0)
}
