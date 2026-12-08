import type { ItemRefeicao } from './types'

export interface RefeicaoPronta {
  nome: string
  horario: string
  itens: ItemRefeicao[]
  /** Por que essa refeicao e montada assim. Aparece ao abrir a dieta. */
  nota?: string
  /** Outras formas de fazer a mesma refeicao: viram as opcoes dela ao aplicar a dieta. */
  opcoes?: { nome: string; itens: ItemRefeicao[] }[]
}

export interface DietaPronta {
  id: string
  nome: string
  apelido?: string
  /** Uma linha: o que e. */
  resumo: string
  /** Descrição da proposta alimentar. */
  porque: string
  /** Observação sobre limites e uso. */
  cuidado?: string
  /** Plano especial que só aparece quando o perfil ativou diabetes tipo 1. */
  soDiabetesTipo1?: boolean
  refeicoes: RefeicaoPronta[]
}

const i = (alimentoId: string, qtd: number, medida: string, gramas: number): ItemRefeicao =>
  ({ alimentoId, qtd, medida, gramas })

/* ================================================================== */

export const DIETAS_PRONTAS: DietaPronta[] = [
  {
    id: 'dieta-hibrido',
    nome: 'Dieta do Hibrido',
    apelido: 'Metodo Hibrido - Edição 01',
    resumo: '~2.800 kcal em 3 refeições grandes, com comida barata de mercado.',
    porque:
      'A aposta e praticidade: três refeições, nenhum alimento caro e nada que precise '
      + 'de preparo complicado. Arroz, cuscuz, pão, ovo, sobrecoxa e macarrão seguram '
      + 'cerca de 155 g de proteína e 285 g de carboidrato sem você cozinhar seis vezes '
      + 'por dia. Se comer mais vezes te atrapalha mais do que ajuda, esse formato ganha '
      + 'do plano de 7 refeições no único criterio que decide dieta: o que você consegue '
      + 'repetir por meses. A regra fixa do metodo e encaixar uma fruta em cada refeição.',
    cuidado:
      'Este cardápio usa porções de referência e não é um plano individual. Se você tem '
      + 'diabetes tipo 1 ou outra condição de saúde, revise as refeições com sua equipe '
      + 'antes de aplicar. O app não define horários de medição nem ajusta tratamento.',
    refeicoes: [
      {
        nome: 'Café da manhã', horario: '07:00',
        nota: 'Encaixe uma fruta. Tem uma opção com pão, queijo e ovo em "Opções" da refeição.',
        itens: [
          i('al_cuscuz-de-milho-cozido', 2, 'prato', 300),
          i('al_ovo-de-galinha-cozido', 3, 'unidade', 150),
        ],
        opcoes: [{
          nome: 'Pão, queijo e ovo',
          itens: [
            i('al_pao-frances', 3, 'unidade', 150),
            i('al_queijo-mussarela', 3, 'fatia', 60),
            i('al_ovo-de-galinha-cozido', 3, 'unidade', 150),
          ],
        }],
      },
      {
        nome: 'Almoço', horario: '12:30',
        nota:
          'Tem duas opções em "Opções" da refeição (macarrão e tapioca). A salada e a vontade - '
          + 'o alface e o tomate aqui são só o mínimo pra conta não ficar zerada.',
        itens: [
          i('al_arroz-branco-cozido', 250, 'g', 250),
          i('al_sobrecoxa-assada-sem-pele', 120, 'g', 120),
          i('al_alface', 1, 'prato', 60),
          i('al_tomate', 1, 'unidade média', 90),
        ],
        opcoes: [
          {
            nome: 'Macarrão com sobrecoxa',
            itens: [
              i('al_macarrao-cozido', 200, 'g', 200),
              i('al_sobrecoxa-assada-sem-pele', 120, 'g', 120),
              i('al_alface', 1, 'prato', 60),
              i('al_tomate', 1, 'unidade média', 90),
            ],
          },
          {
            nome: 'Tapioca com sobrecoxa',
            itens: [
              i('al_tapioca-goma-hidratada', 120, 'g', 120),
              i('al_sobrecoxa-assada-sem-pele', 120, 'g', 120),
              i('al_alface', 1, 'prato', 60),
              i('al_tomate', 1, 'unidade média', 90),
            ],
          },
        ],
      },
      {
        nome: 'Janta', horario: '20:00',
        nota: 'Se quiser, repita o almoço: ele está em "Opções" da refeição. As porções são estimativas do catálogo.',
        opcoes: [{
          nome: 'Repetir o almoço',
          itens: [
            i('al_arroz-branco-cozido', 250, 'g', 250),
            i('al_sobrecoxa-assada-sem-pele', 120, 'g', 120),
            i('al_alface', 1, 'prato', 60),
            i('al_tomate', 1, 'unidade média', 90),
          ],
        }],
        itens: [
          i('al_pao-frances', 4, 'unidade', 200),
          i('al_hamburguer-bovino', 4, 'unidade', 320),
          i('al_queijo-mussarela', 4, 'fatia', 80),
        ],
      },
    ],
  },
  {
    id: 'dieta-t1d-bulking',
    nome: 'Ganho de massa com diabetes tipo 1',
    apelido: 'T1D + bulking',
    resumo: 'Cardápio ilustrativo de 7 refeições, com valores estimados do catálogo.',
    soDiabetesTipo1: true,
    porque:
      'Exemplo de distribuição de alimentos e carboidratos ao longo do dia. As porções '
      + 'não preveem a resposta glicêmica individual e não devem ser usadas para calcular '
      + 'dose de insulina ou ajustar tratamento.',
    cuidado:
      'Não é prescrição nem plano individual. Antes de usar, revise cada refeição e porção '
      + 'com endocrinologista e nutricionista. O OneMore não recomenda frequência de medição '
      + 'nem calcula insulina.',
    refeicoes: [
      {
        nome: 'Café da manhã', horario: '07:00',
        itens: [
          i('al_aveia-em-flocos', 4, 'colher de sopa', 60),
          i('al_leite-integral', 1, 'copo (200 ml)', 200),
          i('al_banana-prata', 1, 'unidade média', 70),
          i('al_ovo-de-galinha-cozido', 2, 'unidade', 100),
          i('al_pasta-de-amendoim-integral', 1, 'colher de sopa', 15),
        ],
      },
      {
        nome: 'Lanche da manhã', horario: '10:00',
        itens: [
          i('al_pao-de-forma-integral', 3, 'fatia', 75),
          i('al_queijo-minas-frescal', 1, 'fatia', 30),
          i('al_maca', 1, 'unidade média', 130),
        ],
      },
      {
        nome: 'Almoço', horario: '12:30',
        itens: [
          i('al_arroz-branco-cozido', 2, 'escumadeira', 160),
          i('al_feijao-carioca-cozido', 1, 'concha média', 80),
          i('al_peito-de-frango-grelhado', 1, 'file medio', 120),
          i('al_brocolis-cozido', 1, 'prato', 80),
          i('al_cenoura-crua', 1, 'colher de sopa', 20),
          i('al_azeite-de-oliva', 1, 'fio', 5),
        ],
      },
      {
        nome: 'Lanche da tarde', horario: '16:00',
        itens: [
          i('al_iogurte-grego', 1, 'pote', 130),
          i('al_granola', 2, 'colher de sopa', 30),
          i('al_mamao-papaia', 1, 'fatia', 100),
          i('al_castanha-de-caju', 1, 'punhado', 30),
        ],
      },
      {
        nome: 'Pré-treino', horario: '18:00',
        nota: 'A adequação do horário e da composição deve ser revisada com sua equipe de saúde.',
        itens: [
          i('al_tapioca-goma-hidratada', 1, 'beiju medio', 60),
          i('al_banana-nanica', 1, 'unidade média', 85),
        ],
      },
      {
        nome: 'Jantar', horario: '21:00',
        itens: [
          i('al_arroz-integral-cozido', 2, 'escumadeira', 160),
          i('al_feijao-preto-cozido', 1, 'concha média', 80),
          i('al_patinho-grelhado', 1, 'bife medio', 100),
          i('al_tomate', 1, 'unidade média', 90),
          i('al_azeite-de-oliva', 1, 'fio', 5),
        ],
      },
      {
        nome: 'Lanche noturno', horario: '22:30',
        nota: 'Este exemplo não previne nem trata alterações de glicemia durante a noite.',
        itens: [
          i('al_iogurte-natural-integral', 1, 'copo', 200),
          i('al_aveia-em-flocos', 1, 'colher de sopa', 15),
          i('al_pasta-de-amendoim-integral', 1, 'colher de sopa', 15),
        ],
      },
    ],
  },
]

export const getDietaPronta = (id: string) => DIETAS_PRONTAS.find(d => d.id === id)
