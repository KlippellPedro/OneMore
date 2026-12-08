/**
 * Cada tela (fora o Inicio e a Entrada) e um pedaco separado do JS. Num pacote
 * so eram ~880 KB pra o celular ler e compilar antes do primeiro quadro, mesmo
 * que a pessoa so fosse olhar o Inicio. O service worker guarda todos, entao
 * trocar de tela continua instantaneo - e offline, na academia.
 */
export const PAGINAS = {
  Treinos: () => import('../../pages/Treinos'),
  Programas: () => import('../../pages/Programas'),
  EditorRotina: () => import('../../pages/EditorRotina'),
  Sessao: () => import('../../pages/Sessao'),
  DetalheSessao: () => import('../../pages/DetalheSessao'),
  Exercicios: () => import('../../pages/Exercicios'),
  DetalheExercicio: () => import('../../pages/DetalheExercicio'),
  Dieta: () => import('../../pages/Dieta'),
  PlanoAlimentar: () => import('../../pages/PlanoAlimentar'),
  ObjetivoDieta: () => import('../../pages/ObjetivoDieta'),
  Alimentos: () => import('../../pages/Alimentos'),
  Diario: () => import('../../pages/Diario'),
  ImprimirDiario: () => import('../../pages/ImprimirDiario'),
  ImprimirDieta: () => import('../../pages/ImprimirDieta'),
  ListaCompras: () => import('../../pages/ListaCompras'),
  Progresso: () => import('../../pages/Progresso'),
  Perfil: () => import('../../pages/Perfil'),
  EditarPerfil: () => import('../../pages/EditarPerfil'),
  Conta: () => import('../../pages/Conta'),
  Configuracoes: () => import('../../pages/Configuracoes'),
  SeusDados: () => import('../../pages/SeusDados'),
  Lembretes: () => import('../../pages/Lembretes'),
  Privacidade: () => import('../../pages/Privacidade'),
  Social: () => import('../../pages/Social'),
  AdicionarAmigo: () => import('../../pages/AdicionarAmigo'),
  PerfilAmigo: () => import('../../pages/PerfilAmigo'),
  AoVivo: () => import('../../pages/AoVivo'),
  Conversa: () => import('../../pages/Conversa'),
  PrivacidadeSocial: () => import('../../pages/PrivacidadeSocial'),
  Notificacoes: () => import('../../pages/Notificacoes'),
  Equipe: () => import('../../pages/Equipe'),
  Aluno: () => import('../../pages/Aluno'),
  ProgramaAluno: () => import('../../pages/ProgramaAluno'),
  DietaAluno: () => import('../../pages/DietaAluno'),
}

export type NomeTela = keyof typeof PAGINAS

/** Raiz de cada aba/tela -> o pedaco que ela precisa. Usada pra puxar o codigo no primeiro toque. */
const TELA_DA_ROTA: Record<string, NomeTela> = {
  '/treinos': 'Treinos',
  '/dieta': 'Dieta',
  '/progresso': 'Progresso',
  '/social': 'Social',
  '/exercicios': 'Exercicios',
  '/alimentos': 'Alimentos',
  '/perfil': 'Perfil',
  '/configuracoes': 'Configuracoes',
  '/equipe': 'Equipe',
  '/diario': 'Diario',
}

/**
 * Comeca a baixar a tela de um caminho, sem esperar o clique terminar. Chamada
 * no `pointerdown` das abas: entre encostar o dedo e soltar ja se foram uns
 * 80 ms, e o import() repetido nao custa nada (o modulo ja carregado volta na hora).
 */
export function precarregarRota(caminho: string) {
  const nome = TELA_DA_ROTA[caminho]
  if (nome) PAGINAS[nome]().catch(() => {})
}

/** As telas mais abertas primeiro: se a pessoa tocar cedo, o que ela quer ja chegou. */
const PRIORIDADE: NomeTela[] = [
  'Treinos', 'Dieta', 'Progresso', 'Social', 'Perfil', 'Exercicios', 'Sessao', 'EditorRotina',
  'DetalheExercicio', 'Alimentos', 'PlanoAlimentar', 'Configuracoes', 'Programas',
]

function quandoOciosa(fn: () => void) {
  if ('requestIdleCallback' in window) window.requestIdleCallback(() => fn(), { timeout: 3000 })
  else setTimeout(fn, 400)
}

/**
 * Baixa as outras telas quando o navegador estiver folgado, UMA POR VEZ: a
 * primeira visita a cada tela nao espera rede, e quem abre o app em casa e vai
 * pra academia sem internet ja tem tudo (mesmo antes do service worker terminar
 * de instalar). Antes eram as 33 de uma vez, e o celular passava os primeiros
 * segundos depois de abrir lendo e compilando JS - justo quando a pessoa comecava
 * a tocar nas abas. Em fila, cada pedaco so entra num intervalo livre.
 */
export function adiantarPaginas() {
  const fila = [...PRIORIDADE, ...(Object.keys(PAGINAS) as NomeTela[]).filter(n => !PRIORIDADE.includes(n))]
  const proxima = () => {
    const nome = fila.shift()
    if (!nome) return
    PAGINAS[nome]().catch(() => {}).finally(() => quandoOciosa(proxima))
  }
  quandoOciosa(proxima)
}
