# Documentação do OneMore

[← README do projeto](../README.md)

Tudo sobre o OneMore, organizado pra quem quer **usar**, **entender** ou **mexer**. A
documentação descreve o app **como ele é hoje**; o que já passou fica nos [planos
arquivados](planos/README.md) e no [histórico](historico.md).

## Pra começar

| Quero… | Leia |
|---|---|
| ver o que o app faz, tela por tela | [Funcionalidades](funcionalidades/README.md) |
| rodar o projeto e os testes | [Desenvolvimento](desenvolvimento.md) |
| entender como o código está organizado | [Arquitetura](arquitetura.md) |
| publicar na Discloud | [Publicar](publicar.md) |

## Mapa

### O produto

| Documento | O que tem |
|---|---|
| [Funcionalidades](funcionalidades/README.md) | o índice de tudo que o app faz |
| ↳ [Primeira abertura](funcionalidades/primeira-abertura.md) | o questionário e instalar no celular |
| ↳ [Treino](funcionalidades/treino.md) | programas, exercícios, player, séries por músculo |
| ↳ [Dieta](funcionalidades/dieta.md) | cardápio, opções, fora do plano, objetivo, compras |
| ↳ [Saúde](funcionalidades/saude.md) | diabetes, restrições, sódio |
| ↳ [XP e conquistas](funcionalidades/xp-e-conquistas.md) | nível, ranks, 60 conquistas, missões |
| ↳ [Progresso](funcionalidades/progresso.md) | semana contra semana, peso, glicemia |
| ↳ [Lembretes](funcionalidades/lembretes.md) | avisos com o app aberto ou fechado |
| ↳ [Aparência](funcionalidades/aparencia.md) | cor do tema, fundo, seções |
| ↳ [Social](funcionalidades/social.md) | amigos, ao vivo, conversas, equipe |
| ↳ [Navegação](funcionalidades/navegacao.md) | abas, menu da conta, configurações |
| [Conta e sincronização](conta-e-sincronizacao.md) | login, Google, senha esquecida, fusão registro a registro |
| [Catálogos](catalogos.md) | exercícios, ilustrações, alimentos, seed, músculos secundários |

### O código

| Documento | O que tem |
|---|---|
| [Arquitetura](arquitetura.md) | visão geral, mapa de pastas, rotas, tabelas, servidor |
| [Desenvolvimento](desenvolvimento.md) | rodar, testar, convenções, receitas de mudança |
| [Publicar](publicar.md) | Discloud, variáveis, armadilhas, atualização, erros em produção |

### O caminho

| Documento | O que tem |
|---|---|
| [Roadmap](roadmap.md) | o que ainda não foi feito |
| [Histórico](historico.md) | como o app chegou até aqui, por data |
| [Planos arquivados](planos/README.md) | os planos longos já executados |

## Como manter estes documentos

- **Mudou o comportamento do app?** Atualize o doc da funcionalidade **no mesmo commit**.
- **Fechou um plano?** Siga [como arquivar](planos/README.md#como-escrever-e-arquivar-um-plano-novo).
- **Número que aparece em vários lugares** (quantidade de exercícios, de conquistas, de
  testes): confira no código antes de escrever. Os que estão aqui foram contados em
  2026-12-08.
- **Docs não sobem pra Discloud** (`docs/` está no `.discloudignore`).
- Texto em português **com acento** (é documentação, não comentário de código).
