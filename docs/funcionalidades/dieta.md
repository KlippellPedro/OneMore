# Dieta

[← Funcionalidades](README.md)

A dieta do OneMore parte de uma ideia: **a pessoa não segue o plano o tempo todo, e o
app precisa funcionar do mesmo jeito quando ela não segue**. Dá pra trocar a refeição
inteira, lançar o açaí das 23h, pular o jantar e fechar o dia sem que o excesso vire
tela vermelha. O tom dos textos é "fora do plano", "a mais", "extra". Nunca "furou",
"cheat" ou "estragou".

O app **não faz prescrição**: as contas são estimativas, o gerador sugere e a pessoa
decide. Quem tem diabetes tipo 1 ou segue orientação de nutricionista deve levar o
plano a ele (ver [Saúde e diabetes](saude.md)).

## O dia

A tela **Dieta** mostra o anel de calorias do dia, os macros contra a meta e a lista de
refeições. Cada refeição tem um estado:

| Estado | O que significa |
|---|---|
| Pendente | ainda não foi lançada |
| Comida | o plano (ou uma das opções dele) foi lançado |
| Comida com opção | lançada com uma opção ("Tapioca com ovo"), e o cartão diz qual |
| Trocada | a pessoa comeu outra coisa no lugar |
| Pulada | a pessoa não comeu |
| Parcial | parte lançada, parte ainda pendente ("comi o resto da refeição") |

Cada cartão de refeição tem **✓ Comi** (lança a opção do dia), **⇄ Trocar** (abre as
opções) e **⋯** (comi outra coisa no lugar, pulei, repetir de ontem, salvar o que comi
como opção, lançar item avulso). Tocar num alimento planejado abre a troca **daquele
item**. O diário também tem navegação entre datas e **copiar o dia de ontem** (inclusive
um dia parcial: copia só o que falta).

Na tela **Início**, o cartão **Próxima refeição** mostra a próxima do plano, já com a
opção do dia, e um ✓ pra lançar.

## Plano alimentar e cardápio

- **Plano alimentar** (`Dieta > Plano`): o cardápio padrão de cada refeição. Dá pra
  montar na mão e lançar tudo com um toque.
- **Gerador de cardápio**: monta as 6 refeições em cima das metas, com comida de
  mercado e porções realistas ("2 escumadeiras de arroz", "1 filé médio de frango"). Cada
  refeição leva uma fatia **parecida** do carboidrato do dia, em vez de concentrar tudo no
  almoço, o que deixa a dose previsível pra quem conta carboidrato.
- **Dietas prontas**: *Dieta do Híbrido* e uma de ganho de massa pra diabetes tipo 1
  (só aparece pra quem ativou o tipo 1). As "Opção 2 e 3" delas viram **opções de
  verdade** ao aplicar, e cada refeição explica *por que* é montada assim.
- **Minhas dietas**: guarda cardápios com nome pra alternar. Antes de gerar um cardápio,
  usar outra dieta, aplicar uma pronta ou **ajustar o plano ao objetivo**, o app guarda
  o plano atual numa cópia **AUTOMÁTICA** (ficam as 5 mais novas) e o aviso traz
  **Desfazer**.
- **Metas**: o app calcula a TMB (Mifflin-St Jeor) e o gasto diário e sugere calorias,
  macros e água pro objetivo. As metas podem ser editadas na mão a qualquer hora.

## Alimentos

- **249 alimentos** com macros por 100 g e **medidas caseiras** (colher de sopa, concha,
  fatia, unidade, scoop…), então dá pra registrar sem balança. Todo item do catálogo declara
  a **fonte**: 131 trazem valores da TACO (4ª ed., NEPA/UNICAMP) e 118 são **valor médio**
  (sem equivalente na TACO; varia com receita, marca e porção). A lista de alimentos mostra
  "· TACO" ou "· valor médio" do lado, e a ficha mostra a fonte. Alimento criado pela própria
  pessoa não tem fonte: a ficha avisa que ela não está registrada (e, em produto embalado,
  que vale conferir o rótulo da marca).
- **Comida de fora**: açaí e complementos, lanchonete e fast food, pratos prontos, doces,
  bebidas (inclusive alcoólicas, com o álcool contado a 7 kcal/g). Itens como batata frita
  e pipoca têm tamanhos P/M/G.
- **Apelidos na busca**: "coca", "x-tudo", "acai", "pf", "chope", "marmita" acham o
  alimento certo.
- **Restrições alimentares**: a pessoa marca o que precisa evitar (lactose, derivados de
  leite, glúten, trigo, carne, peixe, crustáceos, ovo, amendoim, castanhas, gergelim,
  soja). O app avisa quando um alimento restrito está no plano ou no diário, marca o item
  no catálogo e **não** o usa no cardápio gerado, nas substituições nem nas sugestões. Não
  bloqueia nada: marcar é escolha da pessoa.
- **Alimentos e pratos próprios**: cadastro com validação (se os macros não batem com as
  calorias digitadas, o app avisa). **+ Prato** junta ingredientes (com as gramas de cada)
  num alimento só ("Strogonoff da minha mãe"), com número de porções e peso pronto
  opcional, pra quem pesa a panela.

## Opções por refeição

Cada refeição do plano pode ter **opções**: outras formas de fazer a mesma refeição.
Tocar no nome da refeição abre uma folha com três partes:

- **Do plano**: o padrão.
- **Minhas opções**: as que a pessoa guardou (até 8 por refeição).
- **Sugestões do app**: refeições do mesmo tipo, escaladas pro tamanho da refeição dela.
  Vêm de uma biblioteca de **36 modelos** (café, lanche, principal, pré e pós-treino,
  ceia) e de variações da própria refeição (a mesma com outra proteína ou outro
  carboidrato). Cada sugestão diz a diferença pro padrão ("−60 kcal · P 50", "mais leve",
  "parecida", "rápida"). Respeitam as restrições alimentares e são determinísticas: dois
  aparelhos mostram a mesma lista.

Tocar numa opção abre a prévia com os itens em medida caseira e os botões **Comi essa
hoje**, **Ajustar porções e comer**, **Salvar nas minhas opções** (se for sugestão) e
**Usar nos dias…**.

Dá pra **montar a própria opção**, editar e **Igualar ao padrão** (reescala a opção pra
bater com as calorias e macros do padrão; o aviso diz quando isso não muda nada).
Quando a pessoa monta uma refeição na mão, o app oferece **Salvar o que comi como opção**.

O **rodízio** é por refeição: *sempre o padrão*, *alternar entre as minhas opções* ou *por
dia da semana* (na terça o diário já abre com a opção de terça).

## Comi outra coisa (fora do plano)

Um botão largo no topo da Dieta, um **atalho do app instalado** ("Comi outra coisa") e um
botão no cartão de dieta da Início abrem a mesma folha:

- Busca com apelidos e **De sempre**: os itens ou combinações fora do plano que a pessoa
  mais lançou nos últimos 60 dias, já com a porção de sempre (calculado do histórico,
  sem nada pra salvar).
- Um **prato** com vários itens e −/+ na porção ("açaí 500 ml + granola + leite
  condensado").
- **Foi a mais** (fora das refeições) ou **no lugar de** uma refeição, que passa a
  aparecer como **Trocada**. O Desfazer volta tudo.
- **Só sei as calorias**: nome livre e kcal (proteína, carbo e gordura são opcionais).
- **Salvar como prato** transforma o que foi lançado num alimento da pessoa.

O que foi comido fora do plano aparece numa seção **Fora do plano** no fim do dia, e
lançamentos de uma refeição que não existe mais no plano caem ali também, em vez de
sumir.

Depois de lançar, o **cartão de impacto** diz quanto o lançamento pesou no dia e na
semana, em texto calmo ("hoje não teve ganho, o déficit só foi menor").

## Objetivo e déficit

O assistente **Objetivo** (`Dieta > Objetivo`) usa os dados do perfil, o peso alvo e um
ritmo:

- **Perder:** Suave 0,25, Moderado 0,5, Firme 0,75 ou Agressivo 1 kg por semana.
- **Ganhar:** Limpo 0,1, Moderado 0,25 ou Firme 0,4 kg por semana.

O resultado mostra o "como calculei": gasto estimado, déficit ou superávit, calorias,
macros, água e a **previsão** de quando chega ao peso alvo. Tem **travas** (um piso de
calorias ligado à TMB, e o aviso de que perder mais de 1% do peso por semana costuma
custar músculo) e um explicador **Entenda seus números** (TMB, gasto, déficit, por que a
balança oscila).

**Ajustar o plano alimentar também** reescala cada refeição, e as opções delas, à nova
meta, com cópia automática antes e **Desfazer**. O objetivo aparece num cartão na Dieta e,
com a linha do peso alvo, em **Progresso > Corpo**. Quem não escolhe ritmo continua com as
metas de antes.

## Fechar o dia e a semana

- **Fechar o dia**: uma folha que lista as refeições ainda não resolvidas, cada uma com
  chips (*Comi o plano*, *Opção*, *Outra coisa*, *Pulei*), e "Comeu algo a mais?". Fechar
  dá o XP **Dia registrado** (+25), que vale **mesmo acima da meta**: o que o app premia é
  anotar, não comer pouco. Há um **lembrete opcional "Fechar o dia"**, desligado por
  padrão e oferecido uma vez.
- **Cartão Semana**: sete barras (kcal de cada dia contra a meta). **Dia sem registro
  aparece hachurado**, nunca como 0 kcal, e não entra nas médias. Mostra o saldo da
  semana, a média por dia, a proteína média e os dias fechados.
- **Diluir na semana** (opcional, só sugestão): o que passou da meta nos dias que já foram
  vira um pouco menos de meta nos dias que faltam, com teto de 15% da meta por dia e
  sempre acima do piso. A meta que vale pro XP e pro resto do app não muda. Fica de fora
  de quem quer ganhar massa e de quem tem diabetes tipo 1.
- **Avisos de refeição** (lembretes) ganham os botões **Comi** e **Outra coisa**, como o
  +250 ml da água. "Comi" lança a opção do dia e o app abre com um toast com Desfazer.

## Acompanhamento do peso

Em **Progresso > Corpo**, o peso aparece com a **tendência** (média móvel exponencial)
por cima dos pontos, porque a balança oscila de um dia pro outro. Daí saem:

- **Ritmo real** (janela de 21 dias) e a previsão atualizada.
- **Gasto medido** (janela de 28 dias): o gasto que a pessoa realmente tem, comparando o
  que ela comeu com o que a tendência do peso fez. Só aparece com dados suficientes
  (pelo menos 14 dias confiáveis e 6 pesagens) e sempre com o nível de confiança.
- **Check-in semanal**: peso médio contra a semana anterior, ritmo real contra o pedido e
  **uma** sugestão de ajuste. Nunca muda a meta sozinho e nunca em mais de 150 kcal de uma
  vez.
- **Próximo passo** no resumo do dia: uma dica por vez, por regras simples (proteína
  baixa depois das 16h, já acima da meta com refeição pela frente, calorias faltando à
  noite pra quem ganha massa, água baixa à tarde), que some quando resolvida.

Tudo é estimativa e a tela diz isso.

## Substituições, compras e compartilhamento

- **Substituições**: tocar num alimento mostra o que dá pra comer no lugar, com a porção
  ajustada pra entregar o mesmo tanto do macro que importa ("não tenho aveia" vira "6
  torradas integrais, mesmos 34 g de carbo"). Pra quem tem diabetes, a troca trava no
  carboidrato.
- **Lista de compras em PDF**: junta o cardápio inteiro, agrupado por corredor do
  mercado, multiplicado pelos dias escolhidos (1 a 30) e com as trocas de cada item. Tem a
  opção **a semana do rodízio**, que soma a opção de cada dia. Dá pra marcar o que já tem
  em casa antes de imprimir.
- **PDF do plano**, com as opções embaixo de cada refeição.
- **Compartilhar o dia**: o diário em texto (refeições, itens, carbo de cada refeição,
  totais e água), com marcação do que foi fora do plano, trocado, pulado e se o dia foi
  fechado. Serve pra mandar pro nutricionista.
- **Nada some sem volta**: tirar um alimento do diário, desfazer uma refeição, apagar um
  item, uma opção, uma dieta salva ou um alimento seu, e até tomar água, mostram
  **Desfazer**.

## Treinador e aluno

O treinador pode montar a dieta do aluno **com opções por refeição** (elas chegam com o
selo **Do treinador**) e, se o aluno permitir o compartilhamento de dieta, ver os **dias
fechados**, o que ele comeu **fora do plano** e o **peso alvo**. O aluno recebe a dieta
como um **envio** e decide quando usar. Ver [Social e equipe](social.md).

## Onde fica no código

| O quê | Onde |
|---|---|
| Gerador e escala de porções | `lib/dieta/escalar.ts`, `lib/dieta/gerarPlano.ts` |
| Opções, fora do plano, estados da refeição | `lib/dieta/opcoes.ts`, `lib/dieta/sugestoes.ts`, `db/refeicoesModelo.ts` |
| Balanço e cartão de impacto | `lib/dieta/balanco.ts`, `components/CartaoImpacto.tsx` |
| Objetivo, ritmo e previsão | `lib/dieta/objetivo.ts`, `pages/ObjetivoDieta.tsx` |
| Semana, diluição, fechar o dia | `lib/dieta/semanaDieta.ts`, `components/CartaoSemana.tsx`, `components/SheetFecharDia.tsx` |
| Tendência, gasto medido, check-in, próximo passo | `lib/dieta/tendencia.ts`, `state/acompanhamento.ts` |
| Pratos, compras, compartilhar | `lib/dieta/pratos.ts`, `lib/dieta/compras.ts`, `lib/dieta/dietas.ts` |
| Catálogo de alimentos | `db/seedAlimentos.ts`, `db/apelidos.ts`, `db/marcadores.ts` |

O raciocínio completo por trás destas telas e as decisões que foram tomadas estão no
[plano da dieta](../planos/2026-12-08-dieta.md) (arquivado).
