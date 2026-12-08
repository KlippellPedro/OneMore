# Social

[← Funcionalidades](README.md)

A quinta aba. Tudo aqui **exige conta** e só funciona entre pessoas que se ligaram por um
**código de convite** (ou pelo link `#/social/adicionar?convite=…`).

## O que tem

- **Hub**: ranking da semana entre você e os amigos (treinos, XP, sequência) e a atividade
  recente. A conta sem amigos vê um convite pra adicionar, nunca uma tela vazia.
- **Adicionar amigo**: por código ou link. O código dá pra trocar ou desligar.
- **Perfil do amigo**: o **cartão** com nome, foto (miniatura), XP, sequência, dias que
  treinou, últimos treinos e maiores cargas.
- **Treino ao vivo**: "Online" / "Treinando Pernas · 23 min · 8/18". Quem está treinando
  publica uma foto do momento (rotina, exercícios, cargas, repetições) que só os amigos
  leem, e o amigo acompanha em tempo quase real. Dá pra desligar em **Configurações →
  Privacidade no social**.
- **Conversas**, entre amigos e entre treinador e aluno: texto (até 1000 caracteres),
  reação com emoji a um treino, "Bora treinar?" (uma por amigo por hora) e treino
  compartilhado.
- **Sino** (`#/notificacoes`): mensagens não lidas e treinos/dietas que mandaram pra você.
  Com o app fechado, o push avisa de mensagem nova.
- **Equipe** (modo treinador): o treinador cria uma equipe e passa o código; o aluno entra
  e escolhe o que libera. Ver abaixo.

## O que sai do seu aparelho

O cartão do amigo tem uma **lista fechada** de campos. Dieta, peso, medidas, glicemia,
saúde e e-mail **nunca** saem: o servidor descarta qualquer campo fora da lista.

As conversas **não têm criptografia de ponta a ponta**: ficam no banco, em texto, por até
**180 dias** (ou até desfazer a amizade ou excluir a conta). A [política de
privacidade](../../src/pages/Privacidade.tsx) dentro do app diz isso.

## Equipe: treinador e aluno

- O aluno escolhe o que libera: **treinos** sempre; **medidas** e **dieta** só se ligar;
  **glicemia nunca**.
- O treinador **lê** direto do backup do aluno, sem escrever nada. O treino e a dieta que
  ele monta chegam como **envio**, e o aluno decide quando usar (a dieta pode vir com
  **opções por refeição**, marcadas com o selo *Do treinador*).
- O treinador vê, do aluno, os dias fechados, o que foi comido fora do plano e o peso
  alvo (se a dieta estiver liberada).

## O pulso

O "pulso" (`src/lib/social/pulso.ts`) é **uma requisição só** a cada 20 s (10 s com o Social
aberto) que avisa que você está online e traz de volta presença, versões dos cartões,
envios e mensagens que esperam. **Com o app em segundo plano não há consulta nenhuma**, e
erro de rede é engolido: nunca atrapalha o treino.

A presença mora na **memória do servidor**; só o "visto por último" vai pro banco (no
máximo a cada 5 minutos).

## Onde fica no código

| O quê | Onde |
|---|---|
| Telas | `src/pages/Social.tsx`, `AdicionarAmigo`, `PerfilAmigo`, `AoVivo`, `Conversa`, `Notificacoes`, `Equipe`, `Aluno`, `ProgramaAluno`, `DietaAluno` |
| Cartão, ranking, ao vivo, conversa | `src/lib/social/cartao.ts`, `ranking.ts`, `aoVivo.ts`, `conversa.ts` |
| Clientes da API | `src/lib/social/amigos.ts`, `equipe.ts`, `envios.ts`, `mensagens.ts`, `pulso.ts` |
| Estado | `src/state/social.ts`, `presenca.ts`, `aoVivo.ts` |
| Servidor | `servidor/rotas-social.js`, `rotas-equipe.js`, `amigos.js`, `social.js`, `mensagens.js`, `equipe.js` |
| Tabelas (Postgres) | `convites`, `amizades`, `cartoes`, `equipes`, `equipe_membros`, `envios`, `presenca`, `mensagens` |
