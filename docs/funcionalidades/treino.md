# Treino

[← Funcionalidades](README.md)

## Programas e semana

- **11 programas prontos**: Método Híbrido (5 dias), PPL + Upper/Lower 5x, PPL 6x, PPL 3x,
  Upper/Lower 4x, PHUL 4x, ABCDE 5x, Arnold Split 6x, Full Body 3x, Força 5x5 e um bloco
  de casa (cardio e core). Cada um explica **por que funciona** e **pra quem não serve**.
  Escolher aplica as rotinas prontas, já com exercícios, séries e descanso.
- **Minha semana**: cada dia da semana recebe uma rotina (ou descanso), com um toque. No
  PC dá pra **arrastar** a rotina pra um dia.
- **Semanas salvas**: guarda a semana inteira (treinos, exercícios, séries e o dia de cada
  um) e restaura com um toque. Vai pra nuvem com a conta e sai em **arquivo**
  (`onemore-semana-*.json`), a cópia que sobrevive até a perda do celular. Abrir arquivo
  aceita também o backup completo (Configurações → Seus dados), tirando dele só o treino.
  Antes de aplicar um programa por cima ou de restaurar outra semana, o app tira uma cópia
  automática (ficam as 5 mais novas), então dá pra desfazer.
- **Treino livre**, sem rotina, adicionando exercício na hora.

## Catálogo de exercícios

- **182 exercícios** em português, com o passo a passo da execução e os erros mais comuns:
  barra, halter, máquina, Smith, cabo, elástico e peso corporal. Dá pra buscar por
  **apelido** ("rosca de punho inversa", "terra romeno").
- **Ilustração de execução em 177 dos 182**: dois quadros (início e fim do movimento) que
  alternam sozinhos, em SVG e **todos no mesmo estilo** (traço branco, figura realista; um
  teste impede de misturar outro). Aparece grande na página do exercício e em miniatura no
  player.
  - **Offline:** a instalação baixa só o código (~1,5 MB); os desenhos (~1,8 MB) ficam
    guardados conforme aparecem na tela e, uns 8 segundos depois de abrir o app instalado,
    o celular baixa o resto num momento ocioso (primeiro os das suas rotinas; nada em rede
    lenta nem com "economizar dados" ligado).
- **Vídeo de demonstração**: a maioria dos exercícios já vem com um vídeo (curadoria). Ele só
  carrega quando a pessoa toca em **Assistir**. Dá pra trocar pelo seu link do YouTube ou
  esconder o vídeo padrão.
- **Variações**: cada exercício sabe quais outros fazem o mesmo movimento em outro aparelho
  (supino com halter → máquina, Smith, barra, flexão). Aparecem na página do exercício.
- **Também trabalha**: os músculos secundários de cada exercício (ver abaixo).
- **Exercícios seus**: dá pra criar e **editar** depois (nome, músculo principal,
  **também trabalha**, aparelho, movimento, execução, erros comuns, vídeo).

## Montando a rotina

- Rotinas (Treino A/B/C…) com séries, repetições alvo, carga alvo e descanso. O seletor
  marca **vários exercícios de uma vez** (entram na ordem em que você tocou, com as séries
  e o descanso do último da rotina), e o que não está no catálogo dá pra criar ali mesmo.
- Na ficha de cada exercício: **trocar o exercício** (variações primeiro) mantendo séries,
  reps, descanso e posição; descanso livre além dos atalhos; a carga da última vez ao lado
  da carga alvo. Fechar a ficha salva, e no PC o editor grava sozinho.
- **Atalhos no PC**: setas escolhem o exercício, Alt + setas mudam a ordem, Delete tira
  (com Desfazer), N adiciona.
- **Bi-set e tri-set**: no editor, abra o exercício → *Bi-set e tri-set* → **Juntar com o
  próximo** (vale pra exercícios vizinhos; **Tirar do bloco** desfaz). No treino, ao marcar
  uma série o app leva direto ao outro exercício do bloco, **sem descanso**, e só descansa
  quando a rodada fecha, pelo maior descanso do bloco. A duração estimada da rotina já
  leva isso em conta.
- **Apagar não perde nada**: apagar um treino manda ele pros **Arquivados** (apagar de vez é
  de lá), e tirar um treino ou um exercício da rotina mostra **Desfazer**.

## Treinando

- **Player de treino**: marca série por série, cronômetro de descanso automático com bipe e
  vibração, carga e repetições da última vez já preenchidas (no primeiro treino de um
  exercício, as repetições vêm com o piso do alvo). A tela fica acesa enquanto o treino
  está aberto.
- **Sugestão de carga** (progressão dupla): bateu o topo da faixa de repetições em todas
  as séries? O player sugere subir (barra e máquina +2,5 kg, halter +2 kg) e um toque
  aplica, já voltando as reps pro piso da faixa.
- **Trocar no meio do treino**: aparelho ocupado? O botão de troca mostra primeiro as
  variações do mesmo movimento, com a última carga usada em cada uma, depois os outros do
  mesmo músculo. As séries já feitas ficam registradas no exercício original; só as que
  faltam mudam.
- **Anotação por exercício** e **cancelar treino** com Desfazer (tocou em Começar sem
  querer).
- **Calculadora de anilhas** nos exercícios de barra: quais anilhas por lado pra chegar na
  carga, com barra de 20, 15 ou 10 kg.
- **1RM estimado** (Epley, últimos 90 dias) na página do exercício, com as cargas de
  90/80/70/60%.
- **Recorde pessoal** detectado na hora. Séries de aquecimento não contam volume nem
  recorde.
- **Compartilhar treino**: no fim do treino e no histórico, manda o resumo em texto pelo
  menu do celular (ou copia, no PC).

## Séries por músculo na semana

Em **Treino > Semana**, o cartão mostra quantas séries cada músculo recebe na semana
montada, contra a faixa de referência de **10 a 20 séries por semana**. Mostra o músculo
esquecido e o afogado. Cada rotina mostra a duração estimada e, no editor, as séries por
músculo daquele treino.

O cartão tem **dois jeitos de contar** (a escolha fica guardada no aparelho):

| Modo | Como conta |
|---|---|
| **Só principal** (padrão) | cada série vale 1 pro músculo principal do exercício |
| **Com secundários** | 1 série pro principal **e meia série** pra cada músculo secundário |

Exemplo: 5 séries de rosca + 5 de remada dão **7,5 séries de bíceps** (5 diretas + 5 × 0,5
da remada). Na barra, a parte que vem dos secundários aparece **mais clara**.

- Uma rotina conta uma vez por dia marcado na semana; rotina sem dia não entra. Cardio fica
  de fora, e cardio e "corpo inteiro" nunca contam como músculo secundário.
- **De onde vem o 0,5:** do melhor ajuste na meta-regressão de Pelland et al. (*Sports
  Medicine*, 2026), que somou série direta + 0,5 × série indireta. Os próprios autores tratam
  o 0,5 como heurística, e o app diz isso na tela.
- **O que é secundário:** só o músculo que trabalha de verdade no movimento (o remador usa o
  bíceps, o supino usa o tríceps e o deltoide anterior), nunca o que só estabiliza ou segura
  a barra. Os critérios e as fontes estão em [Catálogos](../catalogos.md#músculos-secundários).
- **Limites conhecidos:** o grupo **Ombro** junta as três cabeças, então o supino conta pro
  Ombro mesmo trabalhando só a da frente (a tela avisa). O cartão mostra a semana
  **planejada**, não as séries que foram feitas.
- O levantamento terra tem **Posterior** como músculo principal (e não Costas).

## Onde fica no código

| O quê | Onde |
|---|---|
| Contas do treino (faixa de reps, carga, anilhas, séries por músculo, duração, 1RM) | `lib/treino/treino.ts` |
| Bi-set e tri-set | `lib/treino/superset.ts` |
| Ações no banco (iniciar, concluir, corrigir, rotinas, semanas) | `lib/acoes/acoesTreino.ts`, `lib/acoes/acoesRotinas.ts` |
| Semanas salvas | `lib/treino/semana.ts`, `components/SemanasSalvas.tsx` |
| Telas | `pages/Treinos.tsx`, `EditorRotina.tsx`, `Sessao.tsx`, `DetalheExercicio.tsx`, `Programas.tsx` |
| Cartão de séries por músculo | `components/VolumeSemanal.tsx` |
| Catálogo, programas, variações, ilustrações | ver [Catálogos](../catalogos.md) |
