# Progresso

[← Funcionalidades](README.md)

A aba **Progresso** tem três abas internas: **Treino**, **Corpo** e **Conquistas**.

## Treino

- **Esta semana**: treinos, séries, volume e dias com dieta, proteína e água na meta,
  contra o **mesmo trecho** da semana passada (quarta compara segunda a quarta com segunda a
  quarta), com seta de subiu/caiu e botão de compartilhar.
- Volume levantado por semana.
- Calendário de frequência dos últimos 28 dias.
- Quais exercícios estão subindo e quais empacaram.
- Evolução de carga por exercício, dentro da página de cada exercício.
- Histórico completo de treinos (cada treino abre série por série, e dá pra corrigir).

## Corpo

- **Peso com tendência**: pontos pequenos (a balança de cada dia, que oscila) e a linha da
  tendência por cima (o que sobra sem a oscilação), com a linha do peso alvo.
- **Medidas**: peito, cintura, braço, coxa e quadril.
- **Objetivo**: ritmo real, previsão de quando chega ao peso alvo, **gasto medido** e o
  **check-in semanal**. As contas estão explicadas em [Dieta](dieta.md#acompanhamento-do-peso).

## Conquistas

Resumo, "perto de sair" e o catálogo por grupo. Ver [Nível, XP e conquistas](xp-e-conquistas.md).

## Glicemia

O diário de glicemia (registro, média, quanto ficou na faixa, gráfico e histórico completo)
fica na **Dieta**, pra quem ligou o recurso. Ver [Saúde e diabetes](saude.md).

## Onde fica no código

`pages/Progresso.tsx`, `lib/xp/resumo.ts` (a semana contra a anterior), `lib/xp/progressao.ts`,
`components/Grafico.tsx`, `components/GraficoPeso.tsx`, `state/acompanhamento.ts`.
