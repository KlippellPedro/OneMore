# Nível, XP e conquistas

[← Funcionalidades](README.md)

O OneMore tem o formato de um jogo: tudo que a pessoa faz pelo treino e pela dieta rende
XP, o XP sobe o nível e o nível leva a ranks. A parte de saúde **não** é gamificada
(glicemia não rende XP).

## XP

| O que rende | XP |
|---|---|
| Série concluída | 6 |
| Treino concluído (base) | 60 |
| Recorde de carga | 40 |
| Recorde de repetições | 20 |
| Refeição lançada | 5 |
| Dia de dieta na régua | 50 |
| Meta de proteína batida | 30 |
| Fechar o dia ("Dia registrado", vale mesmo acima da meta) | 25 |
| Meta de água batida | 15 |
| Peso ou medidas registrados | 15 |

- A **sequência** (streak) de dias ativos multiplica todo o XP, até **1,6×** em 30 dias
  seguidos (+2% por dia).
- Séries de aquecimento não contam, e treino vazio não rende XP.
- Toda concessão de XP passa por `darXP()` em `lib/xp/xp.ts`, que é o único lugar que mexe no
  XP, na sequência e nas conquistas.

## Nível e ranks

A curva de nível é progressiva (`lib/xp/nivel.ts`). Os **8 ranks** vão de Ferro a Lenda:

| Rank | A partir do nível |
|---|---|
| Ferro | 1 |
| Bronze | 5 |
| Prata | 10 |
| Ouro | 20 |
| Platina | 35 |
| Diamante | 55 |
| Mestre | 80 |
| Lenda | 100 |

A **escada de ranks** (toque no cartão de nível da tela inicial, no rank do Perfil ou do
Progresso) mostra onde a pessoa está, quantos níveis e quanto XP faltam pro próximo e de
onde vem o XP.

## Conquistas

**60 conquistas** em 8 grupos: treinos e séries, carga levantada, sequência, recordes,
hábitos, alimentação e água, variedade e corpo, e níveis e ranks.

- Barra de progresso em cada uma, as "mais perto de sair" em destaque e filtro de feitas e
  em andamento.
- Há hábitos (treinar de madrugada ou à noite, 5 dias na mesma semana), conquistas da
  dieta como **Diário Honesto** (7 dias fechados) e **Livro Aberto** (30), e uma conquista
  secreta.
- Conquista que paga bônus pode levar a um nível novo: a tela de level up aparece também
  nesse caso. Várias conquistas de uma vez entram numa fila, com "Pular as outras".
- O `id` de uma conquista nunca muda (ele viaja no XP já pago), e o nome não leva vírgula
  nem repete.

## Missões do dia

Na tela inicial, quatro missões com o XP de cada uma: **fazer o treino de hoje**, **bater a
proteína**, **beber a meta de água** e **registrar o peso**. Quando todas estão feitas, o
app comemora o "dia perfeito". Animação de level up e de conquista, com vibração.

## Onde fica no código

| O quê | Onde |
|---|---|
| Valores de XP, sequência, concessão | `lib/xp/xp.ts` |
| Curva de nível e ranks | `lib/xp/nivel.ts` |
| Catálogo de conquistas | `lib/xp/conquistas.ts` |
| Telas | `components/Conquistas.tsx`, `components/Ranks.tsx`, `pages/Home.tsx` |
