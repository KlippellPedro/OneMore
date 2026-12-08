import { db, salvarPerfil, hoje } from '../../db'
import { CHAVE_SETUP } from '../../db/seed'
import { aplicarPrograma } from '../acoes/acoes'
import { gerarPlano, paraPlanoRefeicao } from '../dieta/gerarPlano'
import { temConflito } from '../dieta/restricoes'
import { usuarioAtual, ultimoSync, ultimaFalhaSync, sincronizandoAgora, EVENTO_SYNC } from '../sync/sync'
import { CHAVE_QUESTIONARIO, deveMostrarQuestionario, planejar, type Respostas } from './questionario'

/**
 * O que o questionario faz no banco. A conta (qual meta, qual programa) fica em
 * questionario.ts, que nao toca em nada; aqui so se grava.
 */

/**
 * Espera a primeira sincronizacao terminar (dando certo ou falhando), no maximo
 * `ms`. Quem entra numa conta que ja existe ve o treino e a dieta dela chegarem
 * por aqui - e so depois disso da pra saber se o aparelho esta mesmo em branco.
 */
function esperarPrimeiroSync(ms: number): Promise<void> {
  return new Promise(resolver => {
    const terminou = () => !sincronizandoAgora() && (ultimoSync() != null || ultimaFalhaSync() != null)
    if (terminou()) return resolver()
    const fim = () => {
      window.removeEventListener(EVENTO_SYNC, aoMudar)
      clearTimeout(limite)
      resolver()
    }
    const aoMudar = () => { if (terminou()) fim() }
    const limite = setTimeout(fim, ms)
    window.addEventListener(EVENTO_SYNC, aoMudar)
  })
}

/**
 * A pergunta da abertura: mostra o questionario? Com conta e sem nenhuma
 * sincronizacao ainda neste aparelho, espera a conta trazer o que tem antes de
 * decidir - perguntar pra quem so entrou noutro celular seria o erro caro.
 */
export async function decidirQuestionario(): Promise<boolean> {
  const marca = localStorage.getItem(CHAVE_QUESTIONARIO)
  if (marca === 'feito' || marca === 'pulado' || marca === 'existente') return false
  if (navigator.onLine !== false) {
    const conta = await usuarioAtual().catch(() => null)
    if (conta && !ultimoSync()) await esperarPrimeiroSync(8000)
  }
  return precisaDoQuestionario()
}

/** Esta abertura deve perguntar? Quem ja tem dados vira "existente" de vez, pra nunca mais ser perguntado. */
export async function precisaDoQuestionario(): Promise<boolean> {
  const marca = localStorage.getItem(CHAVE_QUESTIONARIO)
  const perfil = await db.perfil.get('me')
  const deve = deveMostrarQuestionario({
    marca,
    rotinas: await db.rotinas.count(),
    planos: await db.planos.count(),
    sessoes: await db.sessoes.count(),
    perfilMexido: !!perfil?.camposEm && Object.keys(perfil.camposEm).length > 0,
  })
  // "refazer" que nao se aplica (a conta trouxe treino e dieta) nao fica de pe:
  // senao, um dia que a pessoa arquivasse tudo, o questionario voltaria sozinho
  if (!deve && (marca === null || marca === 'refazer')) localStorage.setItem(CHAVE_QUESTIONARIO, 'existente')
  return deve
}

/**
 * Grava as respostas: perfil e metas, o programa de treino e o cardapio.
 *
 * Pode rodar de novo se algo falhar no meio (internet nao entra aqui, mas o
 * disco cheio ou uma aba velha entram): so cria treino e dieta que ainda nao
 * existem, entao repetir nao duplica nada.
 */
export async function aplicarQuestionario(r: Respostas) {
  const plano = planejar(r, hoje())
  await salvarPerfil(plano.perfil)

  if ((await db.rotinas.count()) === 0) await aplicarPrograma(plano.programa)

  if ((await db.planos.count()) === 0) {
    const alimentos = new Map((await db.alimentos.toArray()).map(a => [a.id, a]))
    // o gerador descarta o alimento que nao esta no mapa e redistribui o resto: basta tirar o que a pessoa evita
    const disponivel = plano.restricoes.length
      ? new Map([...alimentos].filter(([id]) => !temConflito(id, plano.restricoes)))
      : alimentos
    const gerado = gerarPlano(
      { metaKcal: plano.metas.kcal, metaProt: plano.metas.prot, metaCarb: plano.metas.carb, metaGord: plano.metas.gord },
      disponivel,
    )
    await db.planos.bulkPut(paraPlanoRefeicao(gerado))
  }

  /**
   * So aparelho que nunca sincronizou: a primeira fusao com uma conta que ja
   * tem treino e dieta deixa a conta mandar (ver semRestosDeFabrica). Num
   * aparelho que ja sincronizou (conta nova, criada antes das respostas) isso
   * jogaria as respostas fora na proxima fusao - la o que vale e o carimbo.
   */
  if (!ultimoSync()) localStorage.setItem(CHAVE_SETUP, String(Date.now()))
  localStorage.setItem(CHAVE_QUESTIONARIO, 'feito')
}

/** "Pular": o app fica em branco, sem o padrao de ninguem. Dá pra montar depois (ver CartaoMontarPlano). */
export function pularQuestionario() {
  localStorage.setItem(CHAVE_QUESTIONARIO, 'pulado')
}

/** Voltar a perguntar (so oferecido a quem pulou e ainda esta sem treino e sem dieta). */
export function refazerQuestionario() {
  localStorage.setItem(CHAVE_QUESTIONARIO, 'refazer')
}
