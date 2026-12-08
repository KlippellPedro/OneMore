/** Rotinas e programas de treino, minha semana e semanas salvas. Reexportado por ./acoes (o resto do app importa de la). */
import { db, uid, hoje, apagarLinha, apagarLinhas } from '../../db'
import type { Rotina, SemanaSalva } from '../../db/types'
import type { Programa } from '../../db/programas'
import {
  retratoDaSemana, mesmaSemana, automaticasDemais, planoDeRestauracao, paraArquivo, lerArquivoSemana,
  type ConteudoSemana,
} from '../treino/semana'
import { baixarJSON } from '../app/arquivo'

/* ------------------------------------------------------------------ */
/* PROGRAMAS DE TREINO                                                 */
/* ------------------------------------------------------------------ */

/**
 * Transforma um programa da biblioteca em rotinas de verdade.
 * As rotinas antigas sao ARQUIVADAS, nunca apagadas - o historico de
 * treinos aponta pra elas e ficaria orfao.
 */
export async function aplicarPrograma(
  prog: Programa,
  opts: { substituir?: boolean; dias?: (number | null)[] } = {},
): Promise<Rotina[]> {
  if (opts.substituir) {
    // a semana montada a mao vai pros Arquivados - a copia deixa voltar ela inteira, com os dias
    await salvarSemana(`Antes de aplicar ${prog.nome}`, 'programa')
    const atuais = await db.rotinas.where('arquivada').equals(0).toArray()
    for (const r of atuais) {
      await db.rotinas.update(r.id, { arquivada: 1, atualizadoEm: Date.now() })
    }
  }

  const base = await db.rotinas.count()
  const dias = opts.dias ?? prog.sugestaoDias
  const rotinas: Rotina[] = prog.treinos.map((t, i) => {
    const d = dias[i]
    return {
      id: uid(),
      nome: t.nome,
      descricao: t.descricao,
      cor: t.cor,
      itens: t.itens,
      dias: d == null ? [] : [d],
      ordem: base + i,
      arquivada: 0,
      atualizadoEm: Date.now(),
    }
  })
  await db.rotinas.bulkPut(rotinas)
  return rotinas
}

/**
 * Traz de volta uma rotina arquivada (ver `aplicarPrograma`). Volta sem dia
 * fixo: o dia dela pode ter sido ocupado por outra rotina nesse meio tempo, e
 * cada dia so tem uma - quem escolhe e a pessoa, em "Semana".
 */
/**
 * "Apagar" uma rotina da lista: ela vai pros Arquivados, nao some. O historico
 * continua apontando pra ela e da pra voltar. Apagar de vez e outro passo, de
 * dentro dos Arquivados - quem ja perdeu treino uma vez nao precisa de mais
 * um botao que apaga sem volta logo do lado do "duplicar".
 */
export async function arquivarRotina(id: string): Promise<Rotina | null> {
  const r = await db.rotinas.get(id)
  if (!r) return null
  await db.rotinas.update(id, { arquivada: 1, atualizadoEm: Date.now() })
  return r
}

/** Desfaz o arquivarRotina: volta com os mesmos dias e no mesmo lugar da lista. */
export async function desarquivarRotina(r: Rotina) {
  await db.rotinas.update(r.id, { arquivada: 0, ordem: r.ordem, atualizadoEm: Date.now() })
  if (r.dias?.length) await definirDias(r.id, r.dias)
}

/**
 * Apaga de vez rotinas ARQUIVADAS - todas, ou so as de `ids`. Rotina ativa
 * nunca entra, mesmo que o id venha errado: o caminho pra apagar uma ativa
 * continua sendo arquivar primeiro.
 *
 * Leva lapide (apagarLinhas), entao some tambem da nuvem e dos outros
 * aparelhos. Devolve as linhas apagadas pra tela oferecer o Desfazer:
 * restaurarLinhas as grava de volta com carimbo novo, que vence a lapide
 * mesmo que ela ja tenha subido. O historico nao depende delas - cada treino
 * feito guarda o proprio nome e as proprias series.
 */
export async function apagarArquivadas(ids?: string[]): Promise<Rotina[]> {
  const arquivadas = await db.rotinas.where('arquivada').equals(1).toArray()
  const alvo = ids ? arquivadas.filter(r => ids.includes(r.id)) : arquivadas
  await apagarLinhas('rotinas', alvo.map(r => r.id))
  return alvo
}

export async function restaurarRotina(id: string) {
  const ativas = await db.rotinas.where('arquivada').equals(0).count()
  await db.rotinas.update(id, {
    arquivada: 0, dias: [], ordem: ativas, atualizadoEm: Date.now(),
  })
}

/**
 * Coloca uma rotina num dia da semana. Cada dia tem no maximo uma rotina,
 * entao atribuir tira esse dia de quem estava nele antes.
 * rotinaId null = dia de descanso.
 */
export async function atribuirDia(dia: number, rotinaId: string | null) {
  const rotinas = await db.rotinas.where('arquivada').equals(0).toArray()
  for (const r of rotinas) {
    const tinha = r.dias?.includes(dia) ?? false
    const deveTer = r.id === rotinaId
    if (tinha === deveTer) continue
    const dias = deveTer
      ? [...(r.dias ?? []), dia].sort()
      : (r.dias ?? []).filter(d => d !== dia)
    await db.rotinas.update(r.id, { dias, atualizadoEm: Date.now() })
  }
}

/**
 * Os dias de uma rotina de uma vez (Ajustes do treino). Mesma regra do
 * atribuirDia: o dia que ela ganha sai de quem tinha. Gravar so os dias dela
 * deixava duas rotinas no mesmo dia, e a Semana mostrava uma e escondia a outra.
 */
export async function definirDias(rotinaId: string, dias: number[]) {
  const rotinas = await db.rotinas.where('arquivada').equals(0).toArray()
  const agora = Date.now()
  for (const r of rotinas) {
    if (r.id === rotinaId) continue
    const sobra = (r.dias ?? []).filter(d => !dias.includes(d))
    if (sobra.length !== (r.dias ?? []).length) {
      await db.rotinas.update(r.id, { dias: sobra, atualizadoEm: agora })
    }
  }
  await db.rotinas.update(rotinaId, { dias: [...new Set(dias)].sort(), atualizadoEm: agora })
}

/* ------------------------------------------------------------------ */
/* SEMANAS SALVAS                                                      */
/* ------------------------------------------------------------------ */

async function retratoAtual() {
  return retratoDaSemana(await db.rotinas.toArray(), await db.exercicios.toArray())
}

/**
 * Guarda a semana como ela esta agora. Com `auto`, e a copia de seguranca
 * tirada antes de trocar a semana inteira: nao sai se nao ha treino nenhum ou
 * se alguma semana guardada ja e igual a esta, e so as MAX_AUTOMATICAS mais
 * novas ficam. Devolve null quando nao salvou nada.
 */
export async function salvarSemana(nome: string, auto?: SemanaSalva['auto']): Promise<SemanaSalva | null> {
  const retrato = await retratoAtual()
  if (!retrato.rotinas.length) return null
  // copia automatica de uma semana que ja esta guardada nao protege nada a mais - so enche a lista
  if (auto && (await db.semanas.toArray()).some(s => mesmaSemana(s, retrato))) return null
  const agora = Date.now()
  const semana: SemanaSalva = { id: uid(), nome: nome.trim(), ...retrato, auto, criadoEm: agora, atualizadoEm: agora }
  await db.semanas.put(semana)
  if (auto) await apagarLinhas('semanas', automaticasDemais(await db.semanas.toArray()))
  return semana
}

/** Troca o conteudo de uma semana salva pela semana de agora. Copia automatica vira salva pela pessoa. */
export async function atualizarSemana(id: string) {
  await db.semanas.update(id, { ...(await retratoAtual()), auto: undefined, atualizadoEm: Date.now() })
}

/**
 * Volta a semana salva: as rotinas dela voltam como estavam (mesmos ids,
 * mesmos dias), as outras ativas vao pros Arquivados e o exercicio criado
 * pela pessoa que tiver sumido e recriado. Antes de mexer, guarda a semana
 * atual como copia automatica - restaurar a semana errada tem volta.
 */
export async function restaurarSemana(s: ConteudoSemana & { nome: string }) {
  await salvarSemana(`Antes de restaurar "${s.nome}"`, 'restaurar')
  const atuais = await db.rotinas.toArray()
  const existentes = new Set((await db.exercicios.toCollection().primaryKeys()) as string[])
  const agora = Date.now()
  const plano = planoDeRestauracao(atuais, s, existentes, agora)
  await db.transaction('rw', db.rotinas, db.exercicios, async () => {
    if (plano.exercicios.length) await db.exercicios.bulkPut(plano.exercicios)
    for (const id of plano.arquivar) {
      await db.rotinas.update(id, { arquivada: 1, atualizadoEm: agora })
    }
    await db.rotinas.bulkPut(plano.gravar)
  })
  return plano
}

export async function apagarSemana(id: string) {
  await apagarLinha('semanas', id)
}

/** Nome do arquivo, sem caractere que o sistema de arquivos recusa. */
function nomeDeArquivo(nome: string) {
  const limpo = nome.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40)
  return `onemore-semana-${limpo || hoje()}.json`
}

/** Baixa a semana salva (ou, sem argumento, a de agora) como arquivo pra guardar fora do app. */
export async function baixarSemana(s?: ConteudoSemana & { nome: string }) {
  const semana = s ?? { nome: `Semana de ${hoje().split('-').reverse().join('/')}`, ...(await retratoAtual()) }
  baixarJSON(nomeDeArquivo(s ? s.nome : hoje()), paraArquivo(semana.nome, semana))
}

/** Le um arquivo de semana (ou um backup completo) e guarda como semana salva. */
export async function importarSemana(arquivo: File): Promise<SemanaSalva> {
  const lida = lerArquivoSemana(JSON.parse(await arquivo.text()))
  const agora = Date.now()
  const semana: SemanaSalva = { id: uid(), ...lida, criadoEm: agora, atualizadoEm: agora }
  await db.semanas.put(semana)
  return semana
}
