import type { Tema } from '../lib/app/tema'

export type GrupoMuscular =
  | 'peito' | 'costas' | 'ombro' | 'biceps' | 'triceps' | 'antebraco'
  | 'quadriceps' | 'posterior' | 'gluteo' | 'adutores' | 'panturrilha'
  | 'abdomen' | 'lombar' | 'cardio' | 'corpo-inteiro'

export type Equipamento =
  | 'barra' | 'halter' | 'maquina' | 'cabo' | 'peso-corporal'
  | 'kettlebell' | 'elastico' | 'anilha' | 'cardio' | 'outro'

export interface Exercicio {
  id: string
  nome: string
  grupo: GrupoMuscular
  gruposSecundarios?: GrupoMuscular[]
  equipamento: Equipamento
  /** Passo a passo da execucao. Curto, pra ler no meio da serie. */
  execucao: string[]
  /** Erros comuns - o que mais estraga o exercicio. */
  erros?: string[]
  /** Link (YouTube etc). O usuario pode colar o dele. */
  videoUrl?: string
  /** Esconde a demonstracao curada do catalogo neste aparelho/conta. */
  videoPadraoOculto?: boolean
  /** Nomes alternativos para busca, sem criar exercicios duplicados. */
  aliases?: string[]
  /** Imagem: data URL do proprio celular ou link. */
  imagemUrl?: string
  /** true = criado pelo usuario (nunca sobrescrito pelo seed). */
  custom?: boolean
  /**
   * Familia de variacao (ver db/variacoes.ts) de um exercicio criado pelo
   * usuario. Os do catalogo nao precisam: a familia deles esta no mapa.
   */
  familia?: string
  favorito?: boolean
  /**
   * Anotacao da pessoa sobre o exercicio: regulagem da maquina, pegada, "ombro
   * reclamou, ir mais leve". Fica no exercicio e nao no treino, porque e la que
   * ela serve - aparece toda vez que ele entra numa sessao, de qualquer rotina.
   *
   * Nao confundir com ItemRotina.obs, que e a instrucao da rotina (quem montou o
   * treino, as vezes o personal). E pessoal: nao vai junto quando o treino e
   * mandado pra alguem (ver paraCopia em lib/treino/semana.ts).
   */
  nota?: string
  /** Quando a nota foi escrita pela ultima vez - "anotado em ...". */
  notaEm?: number
  atualizadoEm: number
}

export interface ItemRotina {
  exercicioId: string
  series: number
  repsAlvo: string        // "8-12", "AMRAP", "30s"
  cargaAlvo?: number
  descansoSeg: number
  obs?: string
  /** Agrupa em bi-set/tri-set: mesmo id = mesmo bloco. */
  supersetId?: string
}

export interface Rotina {
  id: string
  nome: string            // "Treino A - Peito e Tríceps"
  descricao?: string
  cor: string
  itens: ItemRotina[]
  /** Dias da semana sugeridos: 0=Dom ... 6=Sab */
  dias?: number[]
  ordem: number
  /**
   * 0/1 e nao boolean: e um indice, e o IndexedDB nao indexa boolean nem
   * undefined - a linha simplesmente ficaria de fora. Obrigatorio pelo mesmo
   * motivo: rotina sem o campo sumiria da lista. Ver `flag()` em db/index.ts.
   */
  arquivada: 0 | 1
  atualizadoEm: number
}

/** Uma rotina como ela estava no momento em que a semana foi salva. */
export type RotinaSalva = Omit<Rotina, 'arquivada' | 'atualizadoEm'>

/**
 * A semana de treino inteira guardada com nome: as rotinas ativas, os
 * exercicios de cada uma, os dias e os exercicios criados pela pessoa que elas
 * usam. E o "save" do treino - se algo der errado (programa aplicado por cima,
 * rotina apagada, sincronizacao que baguncou), restaurar traz tudo de volta.
 *
 * Guarda copia, nao referencia: editar uma rotina depois nao mexe na semana
 * salva. Os ids das rotinas sao os originais, pra restaurar devolver as mesmas
 * rotinas - e o historico de treinos continuar apontando pra elas.
 */
export interface SemanaSalva {
  id: string
  nome: string
  rotinas: RotinaSalva[]
  /** Exercicios criados pela pessoa que as rotinas usam - sem eles, restaurar num aparelho novo daria "Exercício removido". */
  exercicios?: Exercicio[]
  /**
   * Copia automatica, tirada antes de algo que troca a semana inteira - o que
   * ia acontecer ('programa', 'restaurar'). O motivo legivel fica no `nome`.
   * Ausente = salva pela pessoa.
   */
  auto?: 'programa' | 'restaurar'
  criadoEm: number
  atualizadoEm: number
}

export interface SerieLog {
  exercicioId: string
  serie: number
  reps: number
  carga: number
  feito: boolean
  /** Serie de aquecimento nao conta pro volume nem pro PR. */
  aquecimento?: boolean
  rpe?: number
  ts?: number
}

export interface Sessao {
  id: string
  rotinaId?: string
  nome: string
  inicio: number
  fim?: number
  series: SerieLog[]
  notas?: string
  xpGanho?: number
  /** 0/1 porque e indice - ver a nota em Rotina.arquivada. */
  concluida: 0 | 1
  atualizadoEm: number
}

export interface Medida {
  nome: string            // "colher de sopa", "unidade média", "fatia"
  gramas: number
}

export interface Alimento {
  id: string
  nome: string
  marca?: string
  categoria: string
  /** Macros SEMPRE por 100 g (ou 100 ml). */
  kcal: number
  prot: number
  carb: number
  gord: number
  fibra?: number
  /**
   * Sodio em MILIGRAMAS por 100 g, do alimento sem sal adicionado. O sal de
   * cozinha e um alimento a parte, justamente porque quanto voce poe na panela
   * o app nao tem como saber.
   */
  sodio?: number
  /** Referencia dos valores nutricionais, quando foi conferida por item. */
  fonte?: string
  /** Outros nomes pra busca: "coca", "x-tudo". Mesmo papel dos aliases dos exercicios. */
  apelidos?: string[]
  unidadeBase: 'g' | 'ml'
  medidas: Medida[]
  custom?: boolean
  favorito?: boolean
  /** Prato/receita da pessoa: de que e feito, pra poder editar. Os macros acima ja saem dessa conta (lib/dieta/pratos.ts). */
  composicao?: ComposicaoPrato
  atualizadoEm: number
}

export interface ComposicaoPrato {
  itens: { alimentoId: string; gramas: number }[]
  /** Peso da receita pronta, de quem pesa a panela. Ausente = a soma dos ingredientes. */
  pesoPronto?: number
  /** Quantas porcoes a receita rende (2 ou mais). */
  porcoes?: number
}

export type NomeRefeicao = string

export interface ItemRefeicao {
  alimentoId: string
  /** Quantidade na medida escolhida (ex: 2 colheres). */
  qtd: number
  medida: string          // "g" | nome de uma Medida
  gramas: number          // sempre resolvido em gramas
}

/**
 * Outra forma de fazer a mesma refeicao ("Tapioca com ovo" no lugar do pao com
 * ovo). Mora DENTRO da refeicao do plano, nao numa tabela: dieta salva, copia
 * automatica, dieta do treinador e PDF levam as opcoes junto, sem tabela nova
 * no sync.
 */
export interface OpcaoRefeicao {
  id: string
  nome: string
  itens: ItemRefeicao[]
  /** Criada pela pessoa, salva de uma sugestao do app ou mandada pelo treinador. */
  origem: 'minha' | 'sugestao' | 'treinador'
  /** Dias da semana (0 = domingo) em que ela e a opcao do dia. So vale com modo 'dias'. */
  dias?: number[]
  criadoEm: number
}

/** Qual opcao aparece no dia: sempre o padrao, rodizio entre elas, ou por dia da semana. */
export type ModoOpcoes = 'padrao' | 'alternar' | 'dias'

export interface PlanoRefeicao {
  id: string
  nome: NomeRefeicao      // "Café da manhã"
  horario: string         // "07:30"
  itens: ItemRefeicao[]
  ordem: number
  atualizadoEm: number
  /** Ate 8. Ausente = so o padrao. */
  opcoes?: OpcaoRefeicao[]
  /** Ausente = 'padrao'. */
  modo?: ModoOpcoes
}

/** Um cardapio inteiro guardado com nome, pra trocar de dieta sem perder a anterior. */
export interface DietaSalva {
  id: string
  nome: string
  /** Snapshot das refeicoes do plano no momento em que foi salva. */
  refeicoes: RefeicaoSalva[]
  /**
   * Copia automatica do plano, tirada antes de algo que troca o cardapio
   * inteiro (gerar, usar outra dieta, aplicar uma pronta). Ausente = salva
   * pela pessoa. Mesma ideia da SemanaSalva.auto.
   */
  auto?: 'gerar' | 'carregar' | 'pronta' | 'objetivo'
  criadoEm: number
  atualizadoEm: number
}

export interface RefeicaoSalva {
  nome: NomeRefeicao
  horario: string
  itens: ItemRefeicao[]
  ordem: number
  opcoes?: OpcaoRefeicao[]
  modo?: ModoOpcoes
}

/** Nutrientes da porcao consumida, congelados no momento do lancamento. */
export interface NutrientesConsumidos {
  kcal: number
  prot: number
  carb: number
  gord: number
  fibra: number
  sodio: number
}

export interface RegistroDieta {
  id: string
  data: string            // YYYY-MM-DD
  refeicao: NomeRefeicao
  alimentoId: string
  qtd: number
  medida: string
  gramas: number
  /**
   * Id do alimento do plano que esse registro substituiu. Sem isso o item
   * trocado continuaria aparecendo como pendente na refeicao.
   */
  noLugarDe?: string
  /** Nome e marca como estavam quando a refeicao foi registrada. */
  alimentoNome?: string
  alimentoMarca?: string
  /** Total da porcao registrada; alteracoes futuras no catalogo nao mudam o diario. */
  nutrientes?: NutrientesConsumidos
  /** false quando a fonte do alimento nao informa sodio; o total diario fica parcial. */
  sodioInformado?: boolean
  /**
   * Fora do plano: nao entrou no lugar de refeicao nenhuma ("comi um acai as
   * 23h"). Grava `refeicao = REFEICAO_EXTRA` (lib/dieta/opcoes.ts), pra entrar no
   * indice [data+refeicao] e nao calar o lembrete de refeicao nenhuma.
   */
  extra?: boolean
  /** Opcao da refeicao que gerou esse lancamento. Ausente = lancamento avulso (ou refeicao sem opcoes). */
  opcaoId?: string
  /** O nome da opcao na hora: o cartao continua dizendo "Almoco - Macarrao" mesmo se a opcao for apagada depois. */
  opcaoNome?: string
  /** Lancamentos que entraram juntos (acai + granola + leite condensado) dividem o mesmo grupo. */
  grupo?: string
  /** Nome do grupo na tela: "Açaí na tigela + 3". */
  grupoNome?: string
  /** "23:10": quando comeu, se a pessoa disse. O `ts` e a hora do lancamento, nao da comida. */
  hora?: string
  ts: number
  atualizadoEm: number
}

/**
 * O que a pessoa disse sobre uma refeicao do dia, ou sobre o dia inteiro.
 *
 * Uma linha por refeicao por dia (e nao um mapa por dia): a fusao do sync e por
 * linha, entao "pulei o lanche" num aparelho e "fechei o dia" no outro nao se
 * apagam. Apagar a linha desfaz a marca (lapide, via apagarLinha).
 */
export interface MarcaDieta {
  /** `${data}|${chave}` - chave e o nome da refeicao sem acento e em minusculo, ou '_dia'. */
  id: string
  data: string            // YYYY-MM-DD
  /** Nome da refeicao como estava na hora; '_dia' pra marca do dia inteiro. */
  alvo: string
  /**
   * pulada: nao comeu - sai dos pendentes e do lembrete.
   * trocada: comeu outra coisa no lugar - os registros da refeicao sao o que comeu.
   * fechado (alvo '_dia'): disse que registrou tudo. (F4)
   */
  estado: 'pulada' | 'trocada' | 'fechado'
  /** Meta de kcal do dia quando foi fechado: o balanco da semana usa a da epoca. */
  metaKcal?: number
  atualizadoEm: number
}

export interface RegistroCorpo {
  id: string
  data: string            // YYYY-MM-DD
  peso?: number
  gorduraPct?: number
  cintura?: number
  braco?: number
  peito?: number
  coxa?: number
  quadril?: number
  atualizadoEm: number
}

export interface EventoXP {
  id: string
  ts: number
  tipo: string
  motivo: string
  xp: number
  data: string            // YYYY-MM-DD
  /**
   * Treino que gerou o evento (tipo 'treino' e 'pr'). E o que deixa apagar um
   * treino levando junto o XP dele. Eventos de antes disso nao tem - ver
   * apagarSessao em lib/acoes/acoes.ts.
   */
  sessaoId?: string
  /**
   * Ids das conquistas pagas neste evento (tipo 'conquista'). O ledger e o que
   * sobrevive inteiro a fusao entre aparelhos, entao e ele quem diz o que ja
   * foi pago - ver reconstruirGamificacao em lib/xp/xp.ts.
   */
  conquistas?: string[]
}

/* ------------------------------------------------------------------ */
/* LEMBRETES                                                           */
/* ------------------------------------------------------------------ */

export type TipoLembrete = 'agua' | 'refeicao' | 'treino' | 'glicemia' | 'fechar'

export interface ConfigLembretes {
  /** Chave geral: desliga tudo sem perder a configuracao de cada um. */
  ativo: boolean
  agua: { ativo: boolean; intervaloMin: number; inicio: string; fim: string }
  /** Usa os horarios do plano alimentar; so escolhe a antecedencia. */
  refeicoes: { ativo: boolean; antecedenciaMin: number }
  treino: { ativo: boolean; horario: string; dias: number[]; antecedenciaMin: number }
  glicemia: { ativo: boolean; horarios: string[] }
  /** "Fechar o dia": um aviso a noite pra dizer que anotou tudo. Ausente em quem salvou antes - config() completa. */
  fechar?: { ativo: boolean; horario: string }
}

/**
 * Um aviso agendado. Fica numa tabela propria (nao entra no backup) porque e
 * coisa deste aparelho: o service worker le daqui pra avisar com o app fechado.
 */
export interface Lembrete {
  id: string
  tipo: TipoLembrete
  /** Quando deve tocar. */
  ts: number
  data: string            // YYYY-MM-DD do dia a que se refere
  titulo: string
  corpo: string
  /** Rota que abre ao tocar na notificacao. */
  rota: string
  /** Nome da refeicao, quando for lembrete de refeicao. */
  ref?: string
  /** Meta de agua do dia, pro service worker saber se ainda falta beber. */
  metaMl?: number
  disparadoEm?: number
}

/** Liga/desliga do que aparece pros amigos. Ausente = ligado. */
export interface PrefsSocial {
  /** Mostrar que estou online e "visto por ultimo". */
  online?: boolean
  /** Deixar os amigos acompanharem o treino em andamento, serie por serie. */
  aoVivo?: boolean
  /** Mostrar a minha foto no cartao. */
  foto?: boolean
  /** Receber mensagens de amigos. */
  mensagens?: boolean
}

export interface Perfil {
  id: 'me'
  nome: string
  sexo: 'M' | 'F'
  nascimento?: string
  /** Usada quando nao ha data de nascimento. */
  idade?: number
  alturaCm: number
  pesoKg: number
  atividade: 1.2 | 1.375 | 1.55 | 1.725 | 1.9
  objetivo: 'cutting' | 'manutencao' | 'bulking'
  metaKcal: number
  metaProt: number
  metaCarb: number
  metaGord: number
  metaAgua: number        // ml
  metaTreinosSemana: number
  /** Liga o diário de glicemia e recursos de dieta específicos do tipo 1. */
  diabetesTipo1?: boolean
  /** Liga somente o diário de registro; não altera a dieta automaticamente. */
  diabetesTipo2?: boolean
  /**
   * O que evitar: intolerancia, alergia ou escolha. Os valores sao os
   * marcadores de db/marcadores.ts. O app avisa e filtra - nao diagnostica.
   */
  restricoes?: string[]
  /** Liga o acompanhamento de sodio na dieta. */
  hipertensao?: boolean
  /** Referência diária de sódio em mg, ajustável no acompanhamento. */
  metaSodio?: number
  /** Peso que a pessoa quer chegar (kg). Junto do ritmo, vira a previsão e a meta de calorias. */
  pesoAlvo?: number
  /** Ritmo do objetivo em kg por semana, sempre positivo: o sinal vem do `objetivo`. */
  ritmoKgSemana?: number
  /** Dia (YYYY-MM-DD) em que o objetivo atual começou: base da previsão e do gráfico. */
  objetivoDesde?: string
  /** Peso no dia em que o objetivo começou. */
  pesoInicial?: number
  /** Gasto diário medido pelo app que a pessoa aceitou usar no lugar da fórmula. */
  gastoMedido?: { kcal: number; em: string }
  /** Diluir o excesso ou a sobra nos dias seguintes da semana. Desligado por padrão. */
  compensarSemana?: boolean
  /** Ja ofereceram o lembrete de "Fechar o dia" (aceitando ou nao): a oferta aparece uma vez so. */
  ofertaFecharVista?: boolean
  /** Segunda-feira da semana cujo check-in ja foi respondido ou dispensado: nao aparece duas vezes na semana. */
  checkinSemana?: string
  lembretes?: ConfigLembretes
  /** Cor e fundo do app. Ausente = roxo padrao - ver lib/app/tema.ts. */
  tema?: Tema
  /**
   * Foto de perfil: data URL de 256 px (webp ou jpeg, uns 20 KB). Viaja no
   * backup como qualquer outro campo do perfil - a fusao decide por carimbo.
   * Nunca SVG: ver lib/app/imagem.ts.
   */
  foto?: string
  /** A mesma foto em 96 px (menos de 8 KB): a que vai no cartao dos amigos. */
  fotoMini?: string
  /**
   * O que os amigos podem ver (Configuracoes > O que os amigos veem). Campo
   * ausente conta como ligado: so um `false` explicito desliga.
   */
  social?: PrefsSocial
  xp: number
  streak: number
  melhorStreak: number
  ultimoDiaAtivo?: string
  conquistas: string[]
  atualizadoEm: number
  /**
   * Quando cada campo foi gravado por ultimo, mantido por `salvarPerfil`.
   * `perfil` e uma linha SO (`id: 'me'`) que junta saude, metas, lembretes e
   * gamificacao - coisas editadas em telas diferentes, em momentos diferentes.
   * Sem isso, a fusao decidiria pelo `atualizadoEm` da linha inteira, e marcar
   * uma restricao aqui enquanto liga um lembrete no outro aparelho faria um
   * apagar o outro por completo na proxima sincronizacao. Ver fundirPerfil em
   * lib/sync/fundir.ts. Ausente em registros gravados antes desta mudanca - a fusao
   * cai pro atualizadoEm da linha inteira nesse caso, como rede de seguranca.
   */
  camposEm?: Record<string, number>
}

/**
 * Lapide de um registro apagado. Sem isso a sincronizacao por fusao traria de
 * volta tudo que voce apagou: o outro aparelho ainda tem a linha, e "existe de
 * um lado, nao existe do outro" e indistinguivel de "foi criado agora".
 */
export interface Apagado {
  id: string              // "tabela:chave", pra ser unico no banco todo
  tabela: string
  chave: string
  ts: number
}

export interface Agua {
  id: string              // data
  data: string
  ml: number
  atualizadoEm: number
}

/* ------------------------------------------------------------------ */
/* DIABETES                                                            */
/* ------------------------------------------------------------------ */

export type MomentoGlicemia =
  | 'jejum' | 'antes-refeicao' | 'depois-refeicao'
  | 'pre-treino' | 'durante-treino' | 'pos-treino'
  | 'antes-dormir' | 'madrugada' | 'hipo' | 'outro'

/**
 * Registro de glicemia. O app SO ANOTA e mostra - nunca calcula dose,
 * razao carbo/insulina nem fator de correcao. Isso e do medico.
 */
export interface RegistroGlicemia {
  id: string
  data: string            // YYYY-MM-DD
  ts: number
  valor: number           // mg/dL
  momento: MomentoGlicemia
  /** Insulina aplicada junto, se houve. Anotacao livre, sem sugestao. */
  insulinaUnidades?: number
  insulinaTipo?: 'rapida' | 'basal'
  /** Carboidrato da refeicao relacionada, em gramas. */
  carboG?: number
  obs?: string
  atualizadoEm: number
}
