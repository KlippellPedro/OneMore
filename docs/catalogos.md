# Catálogos

[← Documentação](README.md)

Os catálogos são os dados que vêm **dentro do app**: exercícios, programas de treino,
alimentos, refeições-modelo e dietas prontas. Tudo mora em `src/db/`.

| Catálogo | Quantos | Arquivo |
|---|---|---|
| Exercícios | 182 | `seedExercicios.ts` (+ `catalogoExercicios.ts`) |
| Ilustrações de execução | 177 dos 182 | `imagensExercicios.ts` + `public/exercicios/` |
| Vídeos de demonstração | a maioria dos exercícios | `videosExercicios.ts` |
| Famílias de variação | 37 | `variacoes.ts` |
| Programas de treino | 11 | `programas.ts` |
| Alimentos | 249 | `seedAlimentos.ts`, `categoriasAlimento.ts`, `apelidos.ts`, `marcadores.ts` |
| Refeições-modelo | 36 | `refeicoesModelo.ts` |
| Dietas prontas | 2 | `dietasProntas.ts` |
| Conquistas | 60 em 8 grupos | `src/lib/xp/conquistas.ts` |

## Como o seed funciona

`src/db/seed.ts` roda **toda vez que o app abre** (uma execução só, mesmo com o
StrictMode do React montando duas vezes) e cuida só dos **catálogos**:

- **Exercícios**: o catálogo é **regravado a cada abertura**, preservando o que é da
  pessoa: `videoUrl`, `videoPadraoOculto`, `imagemUrl`, `favorito`, `nota` (e o carimbo de
  edição). Consequência prática: corrigir um exercício no código **chega a quem já usa o
  app sem precisar subir nenhuma versão**.
- **Alimentos**: com a mesma versão de catálogo, preserva as edições locais. Uma versão
  nova (`VERSAO_ALIMENTOS`, hoje **2**) aplica a revisão **uma vez**; depois disso o editor
  volta a ser persistente.
- **Nada do que a pessoa criou** (exercício ou alimento próprio) é tocado.
- `VERSAO_SEED` (hoje **3**) **não** versiona o catálogo: só marca a primeira execução e
  decide se o aparelho é "existente" pro [questionário](funcionalidades/primeira-abertura.md).
  O seed **nunca cria treino nem dieta**.

Os dois catálogos grandes (`seedExercicios`, `seedAlimentos`) são importados de forma
dinâmica, num pedaço à parte que o service worker guarda: o app abre sem esperar por eles.
Por isso `catalogoExercicios.ts` (nomes, cores e equipamentos, o que as telas usam) fica
**fora** do seed de propósito.

## Exercícios

### Adicionar um exercício

1. Acrescente a linha em `src/db/seedExercicios.ts` (o `id` nunca muda depois: ele viaja
   nas rotinas e nos treinos já gravados).
2. Coloque-o numa **família** em `src/db/variacoes.ts`. O `variacoes.test.mjs` falha se
   ficar de fora, ou se o id não bater com o nome.
3. Se houver desenho do **mesmo movimento**, aponte o id no mapa de
   `src/db/imagensExercicios.ts`.
4. (Opcional) um vídeo em `src/db/videosExercicios.ts`.
5. Preencha os **músculos secundários** (6ª coluna da linha), seguindo a regra de
   [Músculos secundários](#músculos-secundários).

Pra itens pontuais, dá pra criar direto pelo app: o exercício criado pela pessoa nunca é
tocado pelo seed.

### Variações

Cada exercício sabe quais outros fazem o **mesmo movimento em outro aparelho** (supino com
halter → na máquina, no Smith, com barra, flexão). São as **famílias** de `variacoes.ts`.
Alimentam a página do exercício e o botão de trocar no meio do treino.

### Vídeos

Os vídeos são links do YouTube de demonstração, **não entram no pacote**: o app carrega o
player só quando a pessoa toca em *Assistir*. A curadoria cruza nomes de movimentos e
variantes nos catálogos públicos do Leandro Twin e do K&L Fit; variações de pegada ou de
equipamento compartilham o vídeo quando a execução-base é a mesma.

### Ilustrações

As figuras de execução são de **Bryl Lim**
([workout-guide](https://github.com/bryllim/workout-guide)), derivadas do **Everkinetic**,
sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). O crédito aparece em
**Configurações → Sobre o OneMore** (a licença exige) e está em `CREDITO_IMAGENS`. Junto dos
arquivos, `public/exercicios/LICENCA.txt` diz que são adaptações (o que o
`scripts/otimizar-svg.mjs` muda) e que seguem sob a mesma licença; o `esquema.test.mjs`
confere que o aviso continua lá. O **código** é MIT ([LICENSE](../LICENSE)): a licença das
figuras não passa pra ele, nem a dele pras figuras.

- Ficam em `public/exercicios/<slug>-1.svg` e `-2.svg` (dois quadros, início e fim do
  movimento), em média 6 KB cada.
- Exercícios que compartilham o mesmo movimento **apontam pro mesmo arquivo**, então nada
  duplica. Onde a fonte não tem o movimento exato, o id aponta pro mais parecido (rosca de
  punho no cabo usa a de punho com halter).
- **Cinco exercícios ficam sem ilustração de propósito**: pullover, snatch,
  pronação/supinação do antebraço, rotação externa no cabo e flexora em pé. O desenho mais
  parecido mostraria um movimento diferente, e **um desenho que ensina o movimento errado é
  pior que nenhum**.
- A espessura do traço varia de um quadro pro outro em vários pares (vem do próprio
  Everkinetic; não dá pra uniformizar sem redesenhar).
- **Um estilo só.** Não há mais bonecos de palito: o app já misturou os dois estilos e
  ficava feio. O teste de `src/db/esquema.test.mjs` recusa qualquer SVG que não seja um
  único `<path>` branco preenchido, e confere que todo arquivo do mapa existe em `public/`.
- **Offline:** a instalação do app baixa só o código (~1,5 MB); os desenhos (~1,8 MB) não
  entram nela. Eles ficam guardados conforme aparecem na tela e, uns 8 segundos depois de
  abrir o app já instalado, o celular baixa o resto num momento ocioso (primeiro os das
  suas rotinas; nada em rede lenta nem com "economizar dados" ligado).
  `src/lib/treino/ilustracoes.ts` decide o que baixar, `src/lib/treino/aquecerIlustracoes.ts` faz o
  download, e o cache se chama `ilustracoes` (`vite.config.ts`).

#### Trazer uma figura nova

Do `workout-guide`, a figura vem em `assets/<slug>/frame-N.svg`:

```powershell
node scripts/otimizar-svg.mjs frame-1.svg public/exercicios/<slug>-1.svg
node scripts/otimizar-svg.mjs frame-2.svg public/exercicios/<slug>-2.svg
```

O original tem 15–100 KB. O script arredonda pra inteiros, usa coordenadas relativas, troca
curva reta por reta e descarta manchinhas de poucos px: fica em 4–25 KB sem diferença
visível (as com máquina de cabo são as maiores). Depois é só apontar o id em
`src/db/imagensExercicios.ts`.

> **Cuidado:** alguns quadros da fonte vêm quebrados (o 2 do `pallof-press` é só
> pontilhado). Olhe antes de escolher o par.

## Programas de treino

`src/db/programas.ts`. Cada programa tem `porque` (por que funciona, o critério pra
escolher) e `cuidado` (pra quem **não** serve: ninguém escreve isso e é o que mais ajuda a
escolher). Os 11: Método Híbrido 5x (`hibrido-5`), PPL + Upper/Lower 5x, PPL 6x, PPL 3x,
Upper/Lower 4x, PHUL 4x, ABCDE 5x, Arnold Split 6x, Full Body 3x, Força 5x5 e um bloco de
casa com cardio e core.

## Alimentos

- **249 alimentos** brasileiros, com macros por 100 g e **medidas caseiras** (colher de
  sopa, concha, fatia, unidade, scoop…).
- **Fonte de cada número**: os 249 declaram a fonte. 131 trazem a **TACO** (4ª ed.,
  NEPA/UNICAMP, 2011): kcal, proteína, carboidrato, gordura, fibra e sódio conferidos item a
  item (traço, "Tr", vira 0; onde a TACO não tem o dado, ficou o valor anterior). 118 são
  marcados como **média de referência** (varia com receita, marca e porção) porque a TACO não
  tem o equivalente: comida de fora, produto de marca, suplemento, ou um preparo que ela só
  traz cru (inhame, vagem e quiabo cozidos) ou em outra forma. A TACO publica o alimento como
  foi analisado: o cuscuz de milho dela vem **com sal** (248 mg de sódio), diferente da regra
  do catálogo de lançar o sal à parte, e a castanha de caju e a amêndoa vêm torradas e
  salgadas. Na lista aparece "· TACO" ou "· valor médio"; a ficha mostra a fonte, e só a da
  TACO leva ao PDF dela.
- **Apelidos** (`apelidos.ts`): a busca acha o alimento pelo nome como a pessoa o chama
  ("ninho" acha *Leite em pó integral*, "esfirra" acha *Esfiha de carne*, "nutella" acha
  *Creme de avelã*). Ficam no código, e não no banco, pra chegarem também a quem já tem o
  catálogo instalado; alimento criado pela pessoa pode ter apelidos próprios, e os dois
  somam.
- **Marcadores** (`marcadores.ts`): `lactose`, `leite`, `gluten`, `trigo`, `carne`, `peixe`,
  `crustaceos`, `ovo`, `amendoim`, `castanhas`, `gergelim` e `soja`, usados nas
  [restrições alimentares](funcionalidades/saude.md). Nome que não existe no catálogo é
  apontado pelo teste de integridade (`marcadores.test.mjs`).
- **Categorias** (`categoriasAlimento.ts`) ficam fora do seed pela mesma razão do catálogo
  de exercícios (o seed é um pedaço baixado só quando precisa).

### Refeições-modelo e dietas prontas

- **36 refeições-modelo** (`refeicoesModelo.ts`) alimentam as **opções por refeição** da
  dieta. Ver [Dieta](funcionalidades/dieta.md).
- **2 dietas prontas** (`dietasProntas.ts`): *Dieta do Híbrido* (as opções 2 e 3 são opções
  de verdade, não só texto na nota) e *Ganho de massa com diabetes tipo 1*.
- O **cardápio gerado** não é catálogo: sai de `src/lib/dieta/gerarPlano.ts` (ver
  [Desenvolvimento](desenvolvimento.md#receitas-de-mudança)).

## Músculos secundários

6ª coluna de cada linha do `seedExercicios.ts` (separados por vírgula). Cada um vale **meia
série** no cartão "Séries por músculo" (`PESO_SECUNDARIO` em `src/lib/treino/treino.ts`). Ver
[Treino](funcionalidades/treino.md).

**De onde vem o 0,5.** Do melhor ajuste na meta-regressão de Pelland, Remmert, Robinson,
Hinson e Zourdos, *The Resistance Training Dose Response*, *Sports Medicine* 2026;56:481–505
(DOI 10.1007/s40279-025-02344-w): série direta + 0,5 × série indireta previu melhor a
hipertrofia do que contar a indireta como 1 ou como 0. Os próprios autores tratam o 0,5 como
**heurística, não padrão definitivo**.

**A regra do catálogo.** Só entra como secundário o músculo que **trabalha de verdade** no
movimento (o remador usa o bíceps, o supino usa o tríceps e o deltoide anterior), **nunca** o
que só estabiliza ou segura a barra (lombar na remada, abdômen na flexão, antebraço na rosca
reta). Sem respaldo, o músculo fica de fora: **subestimar é mais seguro que inflar**. Cardio
e corpo inteiro não são músculo.

Outras fontes usadas pra decidir *quais* músculos entram:

- Plotkin et al., *Frontiers in Physiology*, 2023: agachamento e hip thrust deram
  crescimento de glúteo parecido; o agachamento ganhou em quadríceps e adutores; o posterior
  de coxa praticamente não cresceu em nenhum dos dois (por isso o agachamento **não** tem
  `posterior`).
- Revisão sistemática de EMG do levantamento terra (2020): eretores da espinha e quadríceps
  ativam mais que o glúteo máximo e o bíceps femoral (por isso a lombar e o quadríceps
  entram no terra).

Duas decisões que valem saber:

- O **levantamento terra** tem **Posterior** como principal (e não Costas): quem o usava como
  exercício de costas vê Costas cair e Posterior subir no cartão.
- O grupo **Ombro** junta as três cabeças, então o supino conta pro Ombro mesmo trabalhando
  só a da frente. A tela avisa. Dividir o ombro em 3 grupos está no [roadmap](roadmap.md).

O `src/db/musculos.test.mjs` trava essas regras (secundário diferente do principal, sem
repetição, sem cardio nem corpo inteiro, grupo válido) e alguns casos conhecidos
(agachamento sem posterior de coxa, supino com tríceps e ombro, remada e puxada com bíceps).
