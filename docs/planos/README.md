# Planos

[← Documentação](../README.md)

Os planos são **documentos de passagem**: escritos antes de uma obra grande, pra outra
sessão (ou outra pessoa) executar sem ter visto a conversa que os gerou. Depois de
executados, ficam aqui **só como registro** das decisões e dos motivos.

> Um plano arquivado **não descreve o app de hoje**. Pra isso leia a
> [documentação](../README.md). Se o plano e o código discordarem, vale o código. Os
> caminhos de `src/lib/` nos planos são os de quando foram escritos (a pasta era plana, sem
> as subpastas por domínio de hoje: `src/lib/xp.ts` é `src/lib/xp/xp.ts`).

## Índice

| Plano | Escrito em | Situação | O que cobre |
|---|---|---|---|
| [Remodelagem](2026-12-04-remodelagem.md) | 2026-12-04 | ✅ concluído em 2026-12-05 | Navegação em cinco abas, perfil, conta e configurações, Social (ranking, ao vivo, conversas), treinador e aluno, login com Google. Fases F0 a F8. |
| [Dieta](2026-12-08-dieta.md) | 2026-12-08 | ✅ concluído em 2026-12-08 | Comi fora do plano, opções por refeição, objetivo e ritmo, fechar o dia, acompanhamento e treinador. Fases F0 a F6. |

Cada plano começa com um **quadro de status por fase** (com os commits de cada entrega),
uma seção **"O que mudou no caminho"** (onde o código divergiu do plano) e **"O que ficou
pra depois"** (que aponta pro [roadmap](../roadmap.md)). O texto original vem logo depois,
sem edição.

## Como escrever e arquivar um plano novo

1. **Nome do arquivo**: `AAAA-MM-DD-assunto.md`, com a data em que foi escrito.
2. **Estrutura que funcionou nos dois planos**: regras pra quem vai executar (convenções,
   testes, segurança dos dados), resumo fiel do pedido, diagnóstico do que existe, princípios,
   a experiência nova, modelo de dados, **fases de execução com critérios de aceite**,
   decisões já tomadas, ideias pra depois e riscos.
3. **Uma fase por vez, com pelo menos um commit por fase.** Depois de cada fase: `npm test`,
   `npm run lint` e `npm run build:site`, mais a verificação das telas em 375 px e 1280 px.
4. **Ao terminar, arquive**:
   - ponha no topo o aviso **"✅ Plano concluído e arquivado"**, com as datas;
   - acrescente o **quadro de status por fase** (fase, o que entregou, commits, situação);
   - escreva **"O que mudou no caminho"** (onde o código divergiu do plano) e **"O que ficou
     pra depois"**;
   - **mantenha o texto original** abaixo, intacto;
   - mova o que sobrou em aberto pro [roadmap](../roadmap.md);
   - atualize a documentação em [`docs/`](../README.md) pro que foi **de fato** construído e
     acrescente a linha na tabela acima.
5. Plano **não** sobe pro pacote da Discloud (`docs/` está no `.discloudignore`).
