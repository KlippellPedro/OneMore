/**
 * O botao Voltar com uma janela aberta (Sheet, Confirmar, Menu). A decisao,
 * sem tocar no navegador, pra poder ser testada: quem mexe no `history` e o
 * `useSobreposicao`.
 *
 * Como funciona: ao abrir uma janela o app empilha UMA entrada no historico,
 * igual a pagina de baixo mas com uma marca (`sobreposicao: id`). Voltar (botao
 * do Android, gesto do iPhone, Alt+seta) desempilha essa entrada em vez de sair
 * da tela - e e a deixa pra fechar a janela. Fechar pela interface (X, Esc,
 * tocar fora) desfaz a entrada com um `history.back()` nosso, que nao pode
 * fechar mais nada: e o `esperando`.
 *
 * Uma entrada pode sobrar no historico quando a janela fecha porque a pessoa
 * navegou (o botao do menu leva a outra tela, por exemplo): ela fica "morta",
 * entre a pagina e a nova. Quando o Voltar cair nela, pula-se pra de baixo.
 * Sem isso seria um Voltar que nao muda nada na tela.
 */
export type AcaoDoPop =
  /** Era o `history.back()` que o proprio app pediu: nada a fazer. */
  | { tipo: 'ignorar' }
  /** Caiu numa entrada de janela que ja fechou: volta mais uma. */
  | { tipo: 'pular' }
  /** A pessoa voltou com a janela aberta: fecha a de cima. */
  | { tipo: 'fechar'; id: string }
  /** Voltar comum: o roteador cuida. */
  | { tipo: 'nada' }

export function decidirPop(p: {
  /** O app pediu algum `history.back()` que ainda nao chegou. */
  esperando: boolean
  /** A marca da entrada em que o navegador parou agora (`history.state.sobreposicao`). */
  marcaAtual: string | null | undefined
  /** Janelas abertas com entrada no historico, a de cima por ultimo. */
  abertas: readonly string[]
}): AcaoDoPop {
  const marca = p.marcaAtual ?? null
  if (marca && !p.abertas.includes(marca)) return { tipo: 'pular' }
  if (p.esperando) return { tipo: 'ignorar' }
  const topo = p.abertas[p.abertas.length - 1]
  if (topo && marca !== topo) return { tipo: 'fechar', id: topo }
  return { tipo: 'nada' }
}
