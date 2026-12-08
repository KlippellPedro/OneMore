import type { ItemRefeicao, MarcaDieta, ModoOpcoes, OpcaoRefeicao, RegistroDieta } from '../../db/types'
import { semAcento } from '../app/format.ts'
import { pendentesDoPlano } from './nutricao.ts'

/**
 * O diario alem do plano: o que foi comido fora dele, e o que a pessoa disse de
 * uma refeicao (pulei, comi outra coisa no lugar). Puro - os testes importam
 * direto, sem Dexie.
 */

/** Nome da "refeicao" dos lancamentos que nao entraram em refeicao nenhuma. */
export const REFEICAO_EXTRA = 'Fora do plano'

/** Alvo da marca do dia inteiro (ver MarcaDieta). */
export const ALVO_DIA = '_dia'

/**
 * Id da marca: o dia e a refeicao SEM acento e em minusculo. "Almoço" e "Almoco"
 * sao a mesma refeicao (mesma regra do mesmoTexto), entao tem que dar o mesmo id.
 */
export const idDaMarca = (data: string, alvo: string): string =>
  `${data}|${alvo === ALVO_DIA ? ALVO_DIA : semAcento(alvo)}`

/** A marca de uma refeicao do dia, se a pessoa disse algo sobre ela. */
export function marcaDaRefeicao(marcas: MarcaDieta[], nome: string): MarcaDieta | undefined {
  const chave = semAcento(nome)
  return marcas.find(m => m.alvo !== ALVO_DIA && m.estado !== 'fechado' && semAcento(m.alvo) === chave)
}

/**
 * Itens do plano que ainda faltam comer. Refeicao pulada ou trocada por outra
 * coisa nao tem mais nada pendente: o plano dela ja foi resolvido.
 */
export function pendentesDaRefeicao(
  itens: ItemRefeicao[], registros: RegistroDieta[], marca?: MarcaDieta,
): ItemRefeicao[] {
  if (marca && (marca.estado === 'pulada' || marca.estado === 'trocada')) return []
  return pendentesDoPlano(itens, registros)
}

/**
 * O que ja foi resolvido pra efeito de lembrete: comida de verdade lancada, ou
 * marca de pulada/trocada. Mesma regra do service worker (public/lembretes-sw.js).
 */
export function refeicaoResolvida(nome: string, registros: RegistroDieta[], marcas: MarcaDieta[]): boolean {
  const chave = semAcento(nome)
  return registros.some(r => semAcento(r.refeicao) === chave) || !!marcaDaRefeicao(marcas, nome)
}

/**
 * Lancamentos que nao aparecem em nenhum cartao de refeicao do dia: os de
 * "Fora do plano" e os orfaos - refeicao que foi renomeada, apagada ou que veio
 * de outra dieta. Sem este filtro o orfao somava no total do dia e nao
 * aparecia em lugar nenhum.
 */
export function foraDasRefeicoes(registros: RegistroDieta[], nomesDoPlano: string[]): RegistroDieta[] {
  const nomes = new Set(nomesDoPlano.map(semAcento))
  return registros.filter(r => r.extra === true || !nomes.has(semAcento(r.refeicao)))
}

export interface GrupoDeLancamentos {
  /** Estavel entre desenhos: o id do grupo, ou o id do unico registro. */
  chave: string
  nome: string
  /** "23:10", quando a pessoa disse. */
  hora?: string
  registros: RegistroDieta[]
}

/**
 * Junta o que entrou junto ("acai + granola + leite condensado") num so item da
 * lista. Registro sem grupo (os de antes desta versao) fica sozinho. Em ordem
 * de quando foi lancado.
 */
export function agruparLancamentos(registros: RegistroDieta[]): GrupoDeLancamentos[] {
  const porChave = new Map<string, GrupoDeLancamentos>()
  for (const r of [...registros].sort((a, b) => a.ts - b.ts)) {
    const chave = r.grupo ?? r.id
    const g = porChave.get(chave)
    if (g) { g.registros.push(r); continue }
    porChave.set(chave, {
      chave, nome: r.grupoNome ?? r.alimentoNome ?? 'Alimento', hora: r.hora, registros: [r],
    })
  }
  return [...porChave.values()]
}

/** Id do registro rapido ("so sei as calorias"): nao existe alimento nenhum por tras. */
export const ALIMENTO_RAPIDO = 'rapido'

/** "23:10" valido (00:00 a 23:59); qualquer outra coisa vira undefined. */
export function horaValida(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim())
  if (!m) return undefined
  const h = Number(m[1])
  const min = Number(m[2])
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, '0')}:${m[2]}` : undefined
}

/** Um item de um combo "de sempre": o que a tela precisa pra lancar de novo com um toque. */
export interface ItemDoCombo {
  /** ALIMENTO_RAPIDO quando foi "so sei as calorias". */
  alimentoId: string
  nome: string
  qtd: number
  medida: string
  /** Do que foi gravado na epoca: serve de plano B se o alimento saiu do catalogo. */
  kcal: number
  prot: number
  carb: number
  gord: number
}

export interface ComboFrequente {
  /** Identifica o combo (mesmos itens e quantidades), igual entre dias diferentes. */
  chave: string
  nome: string
  /** Quantas vezes apareceu na janela. */
  vezes: number
  /** Dia (YYYY-MM-DD) da ultima vez. */
  ultima: string
  kcal: number
  itens: ItemDoCombo[]
}

const arredonda = (n: number) => Math.round(n * 100) / 100

/**
 * "De sempre": o que a pessoa costuma comer fora do plano, pra repetir com um
 * toque ("acai com granola e leite condensado", de novo). Olha so os lancamentos
 * fora do plano a partir de `desde` e junta os que sao IGUAIS - mesmos itens, mesmas
 * quantidades. Quem mais repete vem primeiro; empate fica com o mais recente.
 *
 * Entra tambem o que so apareceu uma vez: no comeco a lista seria vazia, e "o que
 * eu comi ontem a noite" ja ajuda. A tela mostra o "3x" so quando repetiu.
 */
export function deSempre(registros: RegistroDieta[], desde: string, limite = 6): ComboFrequente[] {
  const extras = registros.filter(r => r.extra === true && r.data >= desde)
  const porData = new Map<string, RegistroDieta[]>()
  for (const r of extras) porData.set(r.data, [...(porData.get(r.data) ?? []), r])

  const combos = new Map<string, ComboFrequente>()
  for (const [data, doDia] of porData) {
    for (const g of agruparLancamentos(doDia)) {
      const itens: ItemDoCombo[] = g.registros.map(r => ({
        alimentoId: r.alimentoId,
        nome: r.alimentoNome ?? 'Alimento',
        qtd: r.qtd,
        medida: r.medida,
        kcal: r.nutrientes?.kcal ?? 0,
        prot: r.nutrientes?.prot ?? 0,
        carb: r.nutrientes?.carb ?? 0,
        gord: r.nutrientes?.gord ?? 0,
      }))
      const chave = itens
        .map(i => i.alimentoId === ALIMENTO_RAPIDO
          ? `rapido:${semAcento(i.nome)}:${Math.round(i.kcal)}`
          : `${i.alimentoId}:${arredonda(i.qtd)}:${semAcento(i.medida)}`)
        .sort().join('|')
      const kcal = itens.reduce((t, i) => t + i.kcal, 0)
      const atual = combos.get(chave)
      if (!atual) {
        combos.set(chave, { chave, nome: g.nome, vezes: 1, ultima: data, kcal, itens })
      } else {
        atual.vezes += 1
        // a ultima vez manda: nome e itens refletem como a pessoa lancou por ultimo
        if (data >= atual.ultima) { atual.ultima = data; atual.nome = g.nome; atual.kcal = kcal; atual.itens = itens }
      }
    }
  }

  return [...combos.values()]
    .sort((a, b) => b.vezes - a.vezes || (a.ultima < b.ultima ? 1 : a.ultima > b.ultima ? -1 : 0))
    .slice(0, Math.max(0, limite))
}

/* ------------------------------------------------------------------ */
/* Opcoes da refeicao: qual vale hoje                                  */
/* ------------------------------------------------------------------ */

const MS_DIA = 86400000
const partes = (data: string) => data.split('-').map(Number) as [number, number, number]

/** Dias corridos de 2020-01-01 ate a data (YYYY-MM-DD). Em UTC, pra nao mudar com fuso nem horario de verao. */
export function diasDesde2020(data: string): number {
  const [a, m, d] = partes(data)
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(2020, 0, 1)) / MS_DIA)
}

/** 0 = domingo ... 6 = sabado, da data YYYY-MM-DD. */
export function diaDaSemana(data: string): number {
  const [a, m, d] = partes(data)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

export interface OpcaoDoDia {
  /** null = o padrao da refeicao. */
  opcao: OpcaoRefeicao | null
  itens: ItemRefeicao[]
}

/**
 * Qual forma da refeicao vale numa data, conforme o modo dela:
 * - padrao (ou sem opcoes): sempre o padrao;
 * - alternar: rodizio, com o padrao contando como uma das formas
 *   (`opcoes[dias desde 2020 % (n + 1)]`). Deterministico: os dois aparelhos
 *   mostram a mesma coisa no mesmo dia, e dois dias seguidos nunca repetem;
 * - dias: a opcao marcada pro dia da semana; dia sem opcao fica com o padrao.
 */
export function opcaoDoDia(
  refeicao: { itens: ItemRefeicao[]; opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes },
  data: string,
): OpcaoDoDia {
  const opcoes = refeicao.opcoes ?? []
  const padrao: OpcaoDoDia = { opcao: null, itens: refeicao.itens }
  if (!opcoes.length || !refeicao.modo || refeicao.modo === 'padrao') return padrao
  if (refeicao.modo === 'alternar') {
    const i = diasDesde2020(data) % (opcoes.length + 1)
    return i === 0 ? padrao : { opcao: opcoes[i - 1], itens: opcoes[i - 1].itens }
  }
  const dia = diaDaSemana(data)
  const hoje = opcoes.find(o => o.dias?.includes(dia))
  return hoje ? { opcao: hoje, itens: hoje.itens } : padrao
}

/**
 * `opcaoId` gravado no lancamento de quem comeu o padrao de uma refeicao que
 * tem opcoes. Sem isso nao daria pra diferenciar "comi o padrao" de "ainda nao
 * escolhi", e o rodizio mostraria outra forma como pendente.
 */
export const OPCAO_PADRAO = 'padrao'

export interface FormaDaRefeicao extends OpcaoDoDia {
  /** true = a forma vem do que a pessoa ja lancou hoje; false = do rodizio (ou do padrao). */
  escolhida: boolean
}

/**
 * Qual forma da refeicao vale HOJE, pra mostrar o que falta comer. Se a pessoa ja
 * lancou a refeicao como uma opcao (ou como o padrao, numa refeicao com opcoes),
 * vale essa - o ultimo lancamento manda. Se a opcao que ela comeu nao existe mais
 * no plano, nao sobra nada pendente. Sem lancamento, o que o rodizio indica.
 */
export function formaDaRefeicao(
  refeicao: { itens: ItemRefeicao[]; opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes },
  registros: { opcaoId?: string; ts: number }[],
  data: string,
): FormaDaRefeicao {
  const opcoes = refeicao.opcoes ?? []
  if (opcoes.length) {
    const ultimo = registros.reduce<{ opcaoId?: string; ts: number } | null>(
      (m, r) => (r.opcaoId && (!m || r.ts >= m.ts) ? r : m), null)
    if (ultimo?.opcaoId === OPCAO_PADRAO) return { opcao: null, itens: refeicao.itens, escolhida: true }
    const o = opcoes.find(x => x.id === ultimo?.opcaoId)
    if (o) return { opcao: o, itens: o.itens, escolhida: true }
    // comeu uma forma que nao esta no plano (sugestao que nao foi guardada, opcao apagada depois):
    // o que foi lancado e o que ela comeu, e nada fica pendente
    if (ultimo) return { opcao: null, itens: [], escolhida: true }
  }
  return { ...opcaoDoDia(refeicao, data), escolhida: false }
}

export interface PendenteDoDia<P> {
  plano: P
  /** O que ainda falta comer, na forma que vale hoje. */
  faltam: ItemRefeicao[]
  forma: FormaDaRefeicao
}

/**
 * As refeicoes do plano que ainda nao tem resposta numa data: nao foram comidas (ou so em
 * parte) e nao foram puladas nem trocadas. Usa a forma que vale no dia - a opcao do
 * rodizio, ou a que a pessoa ja lancou. Mesma regra do cartao da Dieta, do "Fechar o
 * dia" e do aviso na Inicio: uma conta so pra todos.
 */
export function pendentesDoDia<P extends { nome: string; itens: ItemRefeicao[]; opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes }>(
  planos: P[], registros: RegistroDieta[], marcas: MarcaDieta[], data: string,
): PendenteDoDia<P>[] {
  return planos.flatMap(plano => {
    const chave = semAcento(plano.nome)
    const regs = registros.filter(r => semAcento(r.refeicao) === chave)
    const forma = formaDaRefeicao(plano, regs, data)
    if (!forma.itens.length) return []
    const faltam = pendentesDaRefeicao(forma.itens, regs, marcaDaRefeicao(marcas, plano.nome))
    return faltam.length ? [{ plano, faltam, forma }] : []
  })
}

/**
 * A refeicao pendente mais perto do horario de agora, pra destacar e pro aviso da Inicio.
 * Prefere as que ainda vem (ou comecaram ha ate uma hora); se so sobraram as que ja
 * passaram, pega a mais recente delas.
 */
export function proximaRefeicao<P extends { horario: string }>(pendentes: P[], agora: Date): P | null {
  if (!pendentes.length) return null
  const minAgora = agora.getHours() * 60 + agora.getMinutes()
  const comDif = pendentes.map(p => {
    const [h, m] = p.horario.split(':').map(Number)
    return { p, diff: h * 60 + (m || 0) - minAgora }
  })
  const futuras = comDif.filter(x => x.diff >= -60)
  const lista = futuras.length ? futuras : comDif
  lista.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
  return lista[0].p
}

/**
 * Liga ou desliga um dia da semana numa opcao. O mesmo dia nao fica em duas
 * opcoes: ao ligar, ele sai das outras (a que ganha o dia e a escolhida agora).
 */
export function comDiaDaOpcao(opcoes: OpcaoRefeicao[], opcaoId: string, dia: number, ligado: boolean): OpcaoRefeicao[] {
  const comDias = (o: OpcaoRefeicao, dias: number[]): OpcaoRefeicao => {
    const { dias: _antigos, ...resto } = o
    return dias.length ? { ...resto, dias } : resto
  }
  return opcoes.map(o => {
    const atuais = o.dias ?? []
    if (o.id === opcaoId) {
      const sem = atuais.filter(d => d !== dia)
      return comDias(o, ligado ? [...sem, dia].sort((a, b) => a - b) : sem)
    }
    return ligado && atuais.includes(dia) ? comDias(o, atuais.filter(d => d !== dia)) : o
  })
}

/** Uma opcao nova, copiando os itens. O nome e aparado e cortado em 60 letras. */
export function novaOpcao(
  nome: string, itens: ItemRefeicao[], origem: OpcaoRefeicao['origem'], id: string, agora: number,
): OpcaoRefeicao {
  return { id, nome: nome.trim().slice(0, 60) || 'Opção', itens: itens.map(i => ({ ...i })), origem, criadoEm: agora }
}
