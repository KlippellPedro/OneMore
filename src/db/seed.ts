import { db, getPerfil } from './index'
import { CHAVE_QUESTIONARIO, type MarcaQuestionario } from '../lib/onboarding/questionario'
import { migrarDeForja } from './migrar'

const VERSAO_SEED = 3
const VERSAO_ALIMENTOS = 1

/**
 * Instante em que o questionario montou treino e dieta neste aparelho, ANTES de
 * ele ter sincronizado alguma vez (so entra nesse caso - ver aplicarQuestionario).
 * A sincronizacao usa isto pra nao deixar o que ninguem mexeu passar por cima do
 * que ja esta na conta (semRestosDeFabrica). Some na 1a sincronizacao.
 */
export const CHAVE_SETUP = 'onemore:setup-em'

let emExecucao: Promise<void> | null = null

/**
 * Chamadas simultaneas compartilham a MESMA execucao. Sem isso o StrictMode
 * do React monta o app duas vezes, as duas passam pela checagem de banco
 * vazio ao mesmo tempo e o setup inicial e aplicado em dobro.
 */
export function rodarSeed(): Promise<void> {
  emExecucao ??= executarSeed()
  return emExecucao
}

/**
 * Solta o cache acima. Precisa ser chamado depois de apagar tudo, senao o
 * seed seguinte devolve a promessa velha (ja resolvida) e o banco fica vazio.
 */
export function resetarCacheSeed() {
  emExecucao = null
}

/**
 * Popula o catalogo na primeira execucao e atualiza os itens de catalogo
 * em versoes futuras SEM apagar o que o usuario personalizou
 * (video, imagem, favorito, anotacao) nem tocar nos itens criados por ele.
 */
async function executarSeed() {
  await migrarDeForja()
  await tirarCoresNeon()
  await acentuarNomesSalvos()

  // Os dois catalogos sao a maior parte do codigo do app e so servem aqui (e em
  // apagarTudoNaConta): vao num pedaco a parte, baixado uma vez e guardado pelo
  // service worker. O app abre sem esperar por eles.
  const [{ EXERCICIOS_SEED }, { ALIMENTOS_SEED }] = await Promise.all([
    import('./seedExercicios'),
    import('./seedAlimentos'),
  ])

  const marca = localStorage.getItem('onemore:seed')
  const jaRodou = marca === String(VERSAO_SEED)
  const alimentosAtualizados = localStorage.getItem('onemore:seed-alimentos') === String(VERSAO_ALIMENTOS)

  const exAtuais = await db.exercicios.toArray()
  const mapaEx = new Map(exAtuais.map(e => [e.id, e]))
  await db.exercicios.bulkPut(EXERCICIOS_SEED.map(s => {
    const atual = mapaEx.get(s.id)
    if (!atual) return s
    // preserva o que e do usuario - o carimbo inclusive: com o 0 do seed, o
    // favorito ou o video marcado aqui perdia a fusao pro outro aparelho, e o
    // Apagar tudo da conta (ver apagarTudoNaConta) nao sobrevivia a reabertura
    return {
      ...s, videoUrl: atual.videoUrl, videoPadraoOculto: atual.videoPadraoOculto,
      imagemUrl: atual.imagemUrl, favorito: atual.favorito,
      nota: atual.nota, notaEm: atual.notaEm,
      atualizadoEm: atual.atualizadoEm ?? s.atualizadoEm,
    }
  }))

  const alAtuais = await db.alimentos.toArray()
  const mapaAl = new Map(alAtuais.map(a => [a.id, a]))
  await db.alimentos.bulkPut(ALIMENTOS_SEED.map(s => {
    const atual = mapaAl.get(s.id)
    if (!atual) return s
    // Com a mesma versao de catalogo, preserva edicoes locais. Uma nova versao
    // aplica a revisao uma vez; depois disso o editor volta a ser persistente.
    if (alimentosAtualizados) return { ...atual, favorito: atual.favorito }
    return { ...s, favorito: atual.favorito, atualizadoEm: Date.now() }
  }))
  localStorage.setItem('onemore:seed-alimentos', String(VERSAO_ALIMENTOS))

  if (jaRodou) {
    // quem ja usava o app antes do questionario existir: nunca pergunta
    marcarQuestionario('existente')
    return
  }

  await getPerfil()
  /**
   * Antes o seed montava aqui um setup pronto (perfil, treino e dieta de uma
   * pessoa so) pra todo mundo. Agora quem decide e o questionario da primeira
   * abertura (ver lib/onboarding/questionario.ts): o seed so cuida do catalogo e nunca
   * cria treino nem dieta. Aparelho que ja tem dados nao e perguntado - a marca
   * "existente" garante isso mesmo depois de o aparelho ser apagado e refeito.
   */
  const virgem = (await db.rotinas.count()) === 0
    && (await db.planos.count()) === 0
    && (await db.sessoes.count()) === 0
  if (!virgem) marcarQuestionario('existente')
  localStorage.setItem('onemore:seed', String(VERSAO_SEED))
}

/** Grava a marca do questionario so se ainda nao ha uma: quem decidiu antes nao e desdecidido. */
function marcarQuestionario(marca: MarcaQuestionario) {
  if (!localStorage.getItem(CHAVE_QUESTIONARIO)) localStorage.setItem(CHAVE_QUESTIONARIO, marca)
}

/** Paleta neon antiga -> equivalente solida. So o que era neon esta aqui. */
const CORES_ANTIGAS: Record<string, string> = {
  '#a855f7': '#8b6dd6', '#c084fc': '#9b7fc7', '#c026d3': '#a86eaf', '#7c3aed': '#6d51b8',
  '#22d3ee': '#4f9aad', '#34d399': '#4caf87', '#3ddc97': '#4fa385', '#a3e635': '#8ba055',
  '#fbbf24': '#c9a049', '#ffc857': '#c9a049', '#fcd34d': '#d9b654', '#fb923c': '#c2854e',
  '#fb7185': '#c25f70', '#ff5470': '#c25f70', '#f87171': '#c06a6a', '#ff6b35': '#c96a4a',
  '#f472b6': '#bd7095', '#e879f9': '#a86eaf', '#818cf8': '#7b81be', '#4dabf7': '#5a8cbf',
}

/**
 * As rotinas guardam a cor escolhida no banco, entao trocar a paleta no codigo
 * nao muda quem ja existe. Isso reescreve uma vez so as cores neon antigas pelas
 * novas - se o usuario tinha escolhido outra cor qualquer, nao mexe.
 */
async function tirarCoresNeon() {
  if (localStorage.getItem('onemore:cores-solidas') === '1') return
  const rotinas = await db.rotinas.toArray()
  for (const r of rotinas) {
    const nova = CORES_ANTIGAS[r.cor?.toLowerCase()]
    if (nova) await db.rotinas.update(r.id, { cor: nova, atualizadoEm: Date.now() })
  }
  localStorage.setItem('onemore:cores-solidas', '1')
}

/**
 * O catalogo passou a ter acento, mas o plano alimentar e o diario de quem ja
 * usava o app guardam o texto antigo ("Cafe da manha", "Almoco"). O app nao
 * quebra por causa disso - a comparacao e feita por `mesmoTexto`, sem acento -
 * mas a tela ficaria metade acentuada e metade nao.
 *
 * Isto renomeia uma vez so, e so o que bate exatamente com a forma antiga.
 * Nome que a pessoa escreveu ("Lanche da tarde do trabalho") nao e tocado.
 */
const NOMES_ANTIGOS: Record<string, string> = {
  'Cafe da manha': 'Café da manhã',
  'Lanche da manha': 'Lanche da manhã',
  'Almoco': 'Almoço',
  'Pre-treino': 'Pré-treino',
  'Pos-treino': 'Pós-treino',
  'Ceia': 'Ceia',
}

async function acentuarNomesSalvos() {
  if (localStorage.getItem('onemore:acentos') === '1') return

  for (const [antigo, novo] of Object.entries(NOMES_ANTIGOS)) {
    if (antigo === novo) continue
    await db.planos.toCollection().modify(p => {
      if (p.nome === antigo) p.nome = novo
    })
    // o diario referencia a refeicao pelo nome: precisa acompanhar
    await db.dieta.toCollection().modify(r => {
      if (r.refeicao === antigo) r.refeicao = novo
    })
    await db.dietas.toCollection().modify(d => {
      for (const r of d.refeicoes) if (r.nome === antigo) r.nome = novo
    })
  }

  localStorage.setItem('onemore:acentos', '1')
}
