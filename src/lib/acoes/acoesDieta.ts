/** Dieta, plano alimentar, agua e medidas do corpo. Reexportado por ./acoes (o resto do app importa de la). */
import { db, uid, hoje, getPerfil, salvarPerfil, apagarLinha, apagarLinhas, restaurarLinhas } from '../../db'
import type {
  Alimento, RegistroDieta, DietaSalva, RefeicaoSalva, MarcaDieta, OpcaoRefeicao, ModoOpcoes, PlanoRefeicao,
} from '../../db/types'
import { automaticasDemais } from '../treino/semana'
import { retratoDoPlano, mesmoCardapio, extrasDaRefeicao } from '../dieta/dietas'
import { MAX_OPCOES } from '../social/pacotes'
import { darXP, XP, type GanhoXP } from '../xp/xp'
import { macrosDe, totalDoDia, diaBatido, paraGramas } from '../dieta/nutricao'
import {
  REFEICAO_EXTRA, ALIMENTO_RAPIDO, ALVO_DIA, OPCAO_PADRAO, idDaMarca, horaValida, formaDaRefeicao,
  pendentesDaRefeicao,
} from '../dieta/opcoes'
import { semAcento, mesmoTexto } from '../app/format'

/* ------------------------------------------------------------------ */
/* DIETA                                                               */
/* ------------------------------------------------------------------ */

export async function registrarAlimento(
  data: string, refeicao: string, alimento: Alimento, qtd: number, medida: string,
  /** Item do plano que esse lancamento veio substituir, se for uma troca. */
  noLugarDe?: string,
  /**
   * Gramas de verdade, quando quem chama ja sabe - item do plano, registro de
   * ontem. A medida caseira e aproximada ("3 unidades" de ovo = 150 g), mas o
   * plano foi calculado em cima de 160 g e mostra "(160 g)": recalcular pela
   * medida lancava outra quantidade e o diario nao batia com o plano.
   */
  gramasExatas?: number,
  /** Opcao da refeicao que gerou o lancamento (id OPCAO_PADRAO = o padrao, numa refeicao com opcoes). */
  opcao?: { id: string; nome?: string },
) {
  const gramas = gramasExatas != null && Number.isFinite(gramasExatas) && gramasExatas >= 0
    ? gramasExatas
    : paraGramas(alimento, qtd, medida)
  const agora = Date.now()
  const nutrientes = macrosDe(alimento, gramas)
  await db.dieta.put({
    id: uid(), data, refeicao, alimentoId: alimento.id,
    qtd, medida, gramas, noLugarDe,
    ...(opcao ? { opcaoId: opcao.id, ...(opcao.nome ? { opcaoNome: opcao.nome } : {}) } : {}),
    alimentoNome: alimento.nome,
    alimentoMarca: alimento.marca,
    nutrientes,
    sodioInformado: alimento.sodio != null,
    ts: agora, atualizadoEm: agora,
  })
  return nutrientes
}

/**
 * Repete refeicoes de outro dia (ontem, em geral): copia o que foi comido, grama por
 * grama e com a opcao que a refeicao tinha. So copia refeicao que o destino ainda nao
 * tem - quem ja comeu o cafe hoje nao ganha outro cafe. O que foi "fora do plano" nao
 * se repete sozinho. Devolve o que entrou (e o que o Desfazer tira).
 */
export async function copiarRefeicoes(
  origem: string, destino: string,
  /** So essas refeicoes; sem isto, todas as que faltam. */
  so?: string[],
  /** Refeicoes que a pessoa ja resolveu (pulada, trocada): nao voltam. */
  ignorar: string[] = [],
): Promise<RegistroDieta[]> {
  const doOrigem = (await db.dieta.where('data').equals(origem).toArray()).filter(r => !r.extra)
  const doDestino = await db.dieta.where('data').equals(destino).toArray()
  const nao = new Set([...doDestino.map(r => r.refeicao), ...ignorar].map(semAcento))
  const apenas = so ? new Set(so.map(semAcento)) : null
  const agora = Date.now()
  const novos: RegistroDieta[] = []
  for (const r of doOrigem.sort((a, b) => a.ts - b.ts)) {
    const chave = semAcento(r.refeicao)
    if (nao.has(chave) || (apenas && !apenas.has(chave))) continue
    const { hora: _h, grupo: _g, grupoNome: _n, ...resto } = r
    novos.push({ ...resto, id: uid(), data: destino, ts: agora + novos.length, atualizadoEm: agora })
  }
  if (novos.length) await db.dieta.bulkPut(novos)
  return novos
}

/**
 * "Comi essa refeicao": lanca o que ainda falta dela, na forma que vale hoje - a opcao do
 * rodizio, ou a que ja foi lancada. O que ja estava lancado (uma troca de item, por
 * exemplo) nao entra de novo. Le do banco, nao da tela: a lista da tela pode estar um
 * toque atrasada. Devolve o que entrou (o Desfazer tira so isso); vazio = nao havia o que lancar.
 */
export async function comerRefeicao(
  plano: PlanoRefeicao, data: string, mapa: Map<string, Alimento>,
): Promise<{ ids: string[] }> {
  const doDia = await db.dieta.where('data').equals(data).toArray()
  const marca = await db.marcasDieta.get(idDaMarca(data, plano.nome))
  const regsDaRefeicao = doDia.filter(r => mesmoTexto(r.refeicao, plano.nome))
  const forma = formaDaRefeicao(plano, regsDaRefeicao, data)
  const faltam = pendentesDaRefeicao(forma.itens, regsDaRefeicao, marca)
  if (!faltam.length) return { ids: [] }
  // numa refeicao com opcoes, o lancamento leva o id da forma: o padrao tambem
  const opcao = plano.opcoes?.length ? { id: forma.opcao?.id ?? OPCAO_PADRAO, nome: forma.opcao?.nome } : undefined
  for (const item of faltam) {
    const a = mapa.get(item.alimentoId)
    // as gramas do plano, nao as da medida aproximada - ver registrarAlimento
    if (a) await registrarAlimento(data, plano.nome, a, item.qtd, item.medida, undefined, item.gramas, opcao)
  }
  const antes = new Set(doDia.map(r => r.id))
  const depois = await db.dieta.where('data').equals(data).toArray()
  return { ids: depois.filter(r => !antes.has(r.id)).map(r => r.id) }
}

/* ---------------- fora do plano ---------------- */

/** Um item do que foi comido: do catalogo, ou so as calorias ("festa, uns 900"). */
export type LinhaLancamento =
  | { tipo: 'alimento'; alimento: Alimento; qtd: number; medida: string }
  | { tipo: 'rapido'; nome: string; kcal: number; prot?: number; carb?: number; gord?: number }

/** Onde o lancamento cai: a mais, fora das refeicoes, ou no lugar de uma refeicao do plano. */
export type DestinoLancamento = { tipo: 'extra' } | { tipo: 'lugar'; refeicao: string }

export interface ResultadoLancamento {
  registros: RegistroDieta[]
  /** A marca que a refeicao tinha antes de virar "trocada" - o Desfazer volta pra ela. */
  marcaAntes?: MarcaDieta
  marcou: boolean
}

/** Teto de uma linha so de "so sei as calorias": acima disso e erro de digitacao. */
export const MAX_KCAL_RAPIDO = 20000

const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/**
 * Lanca o que foi comido fora do plano. Varios itens entram juntos (mesmo
 * `grupo`), pra "acai + granola + leite condensado" aparecer como um item so.
 *
 * - destino 'extra': vai pra REFEICAO_EXTRA, a mais que o plano.
 * - destino 'lugar': vai pra refeicao do plano, e ela fica marcada como "trocada"
 *   (os itens do plano deixam de aparecer pendentes). Nada do plano e apagado.
 */
export async function lancarLinhas(
  data: string, linhas: LinhaLancamento[], destino: DestinoLancamento, hora?: string,
): Promise<ResultadoLancamento> {
  const validas = linhas.filter(l => l.tipo === 'alimento'
    ? l.qtd > 0 && Number.isFinite(l.qtd)
    : numero(l.kcal) > 0 && l.nome.trim().length > 0)
  if (!validas.length) return { registros: [], marcou: false }

  const refeicao = destino.tipo === 'lugar' ? destino.refeicao : REFEICAO_EXTRA
  const extra = destino.tipo === 'extra'
  const grupo = validas.length > 1 ? uid() : undefined
  const primeiro = validas[0]
  const nomePrimeiro = primeiro.tipo === 'alimento' ? primeiro.alimento.nome : primeiro.nome.trim()
  const grupoNome = validas.length > 1 ? `${nomePrimeiro} + ${validas.length - 1}` : undefined
  const horaOk = horaValida(hora)
  const agora = Date.now()

  const registros: RegistroDieta[] = validas.map((l, i) => {
    const base = {
      id: uid(), data, refeicao, ...(extra ? { extra: true } : {}),
      ...(grupo ? { grupo, grupoNome } : {}), ...(horaOk ? { hora: horaOk } : {}),
      // +i mantem a ordem em que entraram, mesmo lancados no mesmo milissegundo
      ts: agora + i, atualizadoEm: agora,
    }
    if (l.tipo === 'alimento') {
      const gramas = paraGramas(l.alimento, l.qtd, l.medida)
      return {
        ...base, alimentoId: l.alimento.id, qtd: l.qtd, medida: l.medida, gramas,
        alimentoNome: l.alimento.nome, alimentoMarca: l.alimento.marca,
        nutrientes: macrosDe(l.alimento, gramas), sodioInformado: l.alimento.sodio != null,
      }
    }
    const kcal = Math.min(numero(l.kcal), MAX_KCAL_RAPIDO)
    return {
      ...base, alimentoId: ALIMENTO_RAPIDO, qtd: 1, medida: 'porção', gramas: 0,
      alimentoNome: l.nome.trim().slice(0, 60),
      nutrientes: {
        kcal, prot: numero(l.prot), carb: numero(l.carb), gord: numero(l.gord), fibra: 0, sodio: 0,
      },
      sodioInformado: false,
    }
  })
  await db.dieta.bulkPut(registros)

  let marcaAntes: MarcaDieta | undefined
  if (destino.tipo === 'lugar') marcaAntes = await marcarRefeicao(data, destino.refeicao, 'trocada')
  return { registros, marcaAntes, marcou: destino.tipo === 'lugar' }
}

/** Desfaz um lancarLinhas inteiro: tira os registros e volta a marca que a refeicao tinha. */
export async function desfazerLancamento(r: ResultadoLancamento, data: string, refeicao?: string) {
  await apagarLinhas('dieta', r.registros.map(x => x.id))
  if (!r.marcou || !refeicao) return
  if (r.marcaAntes) await restaurarLinhas('marcasDieta', [r.marcaAntes])
  else await apagarLinha('marcasDieta', idDaMarca(data, refeicao))
}

/**
 * Marca uma refeicao do dia como pulada ou trocada. Devolve a marca de antes
 * (se havia), que e o que o Desfazer precisa pra voltar ao estado anterior.
 */
export async function marcarRefeicao(
  data: string, refeicao: string, estado: 'pulada' | 'trocada',
): Promise<MarcaDieta | undefined> {
  const id = idDaMarca(data, refeicao)
  const antes = await db.marcasDieta.get(id)
  // restaurarLinhas, e nao put: tambem tira a lapide de uma marca desfeita antes
  await restaurarLinhas('marcasDieta', [{ id, data, alvo: refeicao, estado, atualizadoEm: Date.now() }])
  return antes
}

/**
 * "Fechei o dia": a pessoa diz que registrou tudo. Grava a marca do dia com a meta
 * de agora (a semana usa a da epoca) e paga o XP "Dia registrado" - uma vez por dia,
 * so pro dia de hoje, e mesmo acima da meta: o que premia e anotar, nao comer pouco.
 * Devolve a marca de antes (pro Desfazer) e o XP, se pagou.
 */
export async function fecharDia(
  data: string, metaKcal: number,
): Promise<{ antes?: MarcaDieta; ganho: GanhoXP | null }> {
  const id = idDaMarca(data, ALVO_DIA)
  const antes = await db.marcasDieta.get(id)
  await restaurarLinhas('marcasDieta', [{
    id, data, alvo: ALVO_DIA, estado: 'fechado', metaKcal: Math.round(metaKcal), atualizadoEm: Date.now(),
  }])
  if (data !== hoje()) return { antes, ganho: null }
  const jaDados = await db.xp.where('data').equals(data).toArray()
  if (jaDados.some(e => e.tipo === 'dia')) return { antes, ganho: null }
  return { antes, ganho: await darXP('dia', 'Dia registrado', XP.DIA_REGISTRADO) }
}

/** Reabre o dia (tira a marca de fechado) e devolve a que existia. O XP ja pago fica. */
export async function reabrirDia(data: string): Promise<MarcaDieta | undefined> {
  return desmarcarRefeicao(data, ALVO_DIA)
}

/** Tira a marca (volta a refeicao a ser pendente) e devolve a que existia. */
export async function desmarcarRefeicao(data: string, refeicao: string): Promise<MarcaDieta | undefined> {
  const id = idDaMarca(data, refeicao)
  const antes = await db.marcasDieta.get(id)
  if (antes) await apagarLinha('marcasDieta', id)
  return antes
}

/** Tira um lancamento do diario e devolve ele - e o que o "Desfazer" grava de volta. */
export async function removerRegistro(id: string): Promise<RegistroDieta | undefined> {
  const antes = await db.dieta.get(id)
  await apagarLinha('dieta', id)
  return antes
}

/** Desfaz uma refeicao inteira - tira do diario tudo que foi lancado nela naquele dia. */
export async function removerRefeicaoDoDia(data: string, refeicao: string): Promise<RegistroDieta[]> {
  const linhas = await db.dieta.where('[data+refeicao]').equals([data, refeicao]).toArray()
  await apagarLinhas('dieta', linhas.map(l => l.id))
  return linhas
}

/* ------------------------------------------------------------------ */
/* PLANO ALIMENTAR                                                     */
/* ------------------------------------------------------------------ */

/**
 * Guarda o cardapio em uso como dieta salva automatica - o mesmo "save" das
 * semanas de treino, antes de algo que troca o plano inteiro. Plano vazio nao
 * gera copia; plano igual a uma dieta ja guardada devolve ESSA dieta (nao
 * precisa de outra copia, e o Desfazer volta pra ela do mesmo jeito).
 */
export async function guardarPlanoAtual(nome: string, auto: NonNullable<DietaSalva['auto']>): Promise<DietaSalva | null> {
  const refeicoes = retratoDoPlano(await db.planos.toArray())
  if (!refeicoes.some(r => r.itens.length)) return null
  const dietas = await db.dietas.toArray()
  const igual = dietas.find(d => mesmoCardapio(d.refeicoes, refeicoes))
  if (igual) return igual
  const agora = Date.now()
  const copia: DietaSalva = { id: uid(), nome, refeicoes, auto, criadoEm: agora, atualizadoEm: agora }
  await db.dietas.put(copia)
  await apagarLinhas('dietas', automaticasDemais([...dietas, copia]))
  return copia
}

/**
 * Troca o cardapio inteiro. Com `copiaAntes`, guarda o atual antes (ver
 * guardarPlanoAtual) e devolve a copia - pra quem chamou oferecer o Desfazer.
 * Esvazia com lapide, nunca com clear(): `planos` e sincronizada, e sem lapide
 * as refeicoes antigas voltavam do outro aparelho do lado das novas.
 */
export async function trocarPlano(
  refeicoes: (Omit<RefeicaoSalva, 'ordem'> & { ordem?: number })[],
  copiaAntes?: { nome: string; auto: NonNullable<DietaSalva['auto']> },
): Promise<DietaSalva | null> {
  const copia = copiaAntes ? await guardarPlanoAtual(copiaAntes.nome, copiaAntes.auto) : null
  await apagarLinhas('planos', (await db.planos.toCollection().primaryKeys()) as string[])
  const agora = Date.now()
  await db.planos.bulkPut(refeicoes.map((r, i) => ({
    id: uid(), nome: r.nome, horario: r.horario, itens: r.itens.map(it => ({ ...it })),
    ordem: r.ordem ?? i, atualizadoEm: agora,
    ...extrasDaRefeicao(r),   // as opcoes viajam junto: sem isso o Desfazer perdia o que a pessoa montou
  })))
  return copia
}

/** As opcoes de uma refeicao do plano e o modo do rodizio, do jeito que o Desfazer precisa devolver. */
export interface OpcoesDaRefeicao { opcoes?: OpcaoRefeicao[]; modo?: ModoOpcoes }

/**
 * Grava as opcoes e o modo de uma refeicao do plano (campo ausente = apaga o
 * campo) e devolve o que havia antes: quem chama oferece o Desfazer com isso.
 * Le e grava na mesma transacao, pra uma sincronizacao no meio nao se perder.
 */
export async function gravarOpcoes(planoId: string, novo: OpcoesDaRefeicao): Promise<OpcoesDaRefeicao | null> {
  return db.transaction('rw', db.planos, async () => {
    const plano = await db.planos.get(planoId)
    if (!plano) return null
    const antes: OpcoesDaRefeicao = {}
    if (plano.opcoes) antes.opcoes = plano.opcoes
    if (plano.modo) antes.modo = plano.modo
    const { opcoes: _o, modo: _m, ...resto } = plano
    const opcoes = novo.opcoes?.length ? novo.opcoes.slice(0, MAX_OPCOES) : undefined
    await db.planos.put({
      ...resto,
      ...(opcoes ? { opcoes } : {}),
      // modo sem opcao nao significa nada, e 'padrao' e o mesmo que nao ter
      ...(opcoes && novo.modo && novo.modo !== 'padrao' ? { modo: novo.modo } : {}),
      atualizadoEm: Date.now(),
    })
    return antes
  })
}

/**
 * Checa se o dia bateu as metas e concede o XP diario (uma vez por dia).
 * Chamado depois de qualquer alteracao no diario.
 */
export async function checarMetasDoDia(data: string): Promise<GanhoXP[]> {
  if (data !== hoje()) return []   // so premia o dia corrente
  const perfil = await getPerfil()
  const registros = await db.dieta.where('data').equals(data).toArray()
  if (!registros.length) return []

  const alimentos = await db.alimentos.toArray()
  const mapa = new Map(alimentos.map(a => [a.id, a]))
  const total = totalDoDia(registros, mapa)
  const { kcalOk, protOk } = diaBatido(total, perfil)

  const jaDados = await db.xp.where('data').equals(data).toArray()
  const tem = (t: string) => jaDados.some(e => e.tipo === t)

  const ganhos: GanhoXP[] = []

  // uma vez por refeicao lancada, nao por alimento: premia o habito de anotar
  // sem virar caca-niquel de quem lanca item por item
  const jaPremiadas = new Set(
    jaDados.filter(e => e.tipo === 'refeicao').map(e => e.motivo),
  )
  for (const nome of new Set(registros.map(r => r.refeicao))) {
    const motivo = `${nome} anotada`
    if (jaPremiadas.has(motivo)) continue
    ganhos.push(await darXP('refeicao', motivo, XP.REFEICAO))
  }

  if (protOk && !tem('proteina')) {
    ganhos.push(await darXP('proteina', 'Meta de proteína batida', XP.PROTEINA_OK))
  }
  if (kcalOk && protOk && !tem('dieta')) {
    ganhos.push(await darXP('dieta', 'Dia de dieta na régua', XP.DIETA_OK))
  }
  return ganhos
}

/* ------------------------------------------------------------------ */
/* AGUA E CORPO                                                        */
/* ------------------------------------------------------------------ */

export async function addAgua(ml: number, data = hoje()): Promise<GanhoXP | null> {
  const atual = await db.agua.get(data)
  const novo = Math.max(0, (atual?.ml ?? 0) + ml)
  await db.agua.put({ id: data, data, ml: novo, atualizadoEm: Date.now() })

  if (data !== hoje()) return null
  const perfil = await getPerfil()
  const jaDados = await db.xp.where('data').equals(data).toArray()
  if (novo >= perfil.metaAgua && !jaDados.some(e => e.tipo === 'agua')) {
    return darXP('agua', 'Meta de água batida', XP.AGUA_OK)
  }
  return null
}

export async function registrarCorpo(
  data: string, dados: { peso?: number; gorduraPct?: number; cintura?: number; braco?: number; peito?: number; coxa?: number; quadril?: number },
): Promise<GanhoXP | null> {
  const existente = await db.corpo.get(data)
  await db.corpo.put({ id: data, data, ...existente, ...dados, atualizadoEm: Date.now() })

  // o peso do perfil acompanha o ultimo registro (as metas dependem dele)
  if (dados.peso) {
    const perfil = await getPerfil()
    const ultimos = await db.corpo.orderBy('data').toArray()
    const maisRecente = ultimos.filter(r => r.peso).pop()
    if (maisRecente?.data === data && perfil.pesoKg !== dados.peso) {
      await salvarPerfil({ pesoKg: dados.peso })
    }
  }

  if (!existente && data === hoje()) {
    return darXP('peso', 'Medidas registradas', XP.PESO)
  }
  return null
}
