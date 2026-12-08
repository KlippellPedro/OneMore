# OneMore: plano da dieta (opções por refeição, fora do plano, objetivo e déficit)

> Documento de passagem. Foi escrito pra outro modelo (ou outra sessão) executar
> **sem ter visto a conversa que o gerou**. Leia inteiro antes de mexer em
> qualquer arquivo. Escrito em 2026-12-08 a partir do commit `71623a3`.
> Os números de linha são aproximados; o código pode ter mudado.

---

## Índice

0. Regras pra quem vai executar
1. O que o usuário pediu (resumo fiel)
2. Diagnóstico: o que existe e onde trava
3. Princípios
4. A experiência nova (telas e fluxos)
5. Modelo de dados
6. As contas (gasto, déficit, previsão, balanço, impacto, gasto medido)
7. Sugestões de opções pra uma refeição
8. Fases de execução (F0 a F6), com critérios de aceite
9. Saúde, segurança e tom
10. Testes e verificação
11. Decisões já tomadas (e alternativas)
12. Ideias pra depois (backlog)
13. Riscos conhecidos

---

## 0. Regras pra quem vai executar

Valem **todas** as regras da seção 0 do `PLANO-REMODELAGEM.md` (convenções de
nome e comentário, `npm test` + `npm run lint` + `npm run build:site` a cada
fase, verificação visual em 375 px e 1280 px, não rodar o servidor real com o
`.env`, API falsa em memória pra testar a interface). Além delas:

1. **Uma fase por vez, com pelo menos um commit por fase.** Fase grande vira
   commits menores e coerentes. Faça `git add` **por caminho explícito**: outras
   sessões mexem nesta pasta ao mesmo tempo, e `git add -A` leva o trabalho delas.
   Mensagem no formato `Dieta: descricao curta sem acento`.
2. **Nenhum dado do usuário pode sumir.** O usuário já perdeu treinos por um bug
   de sincronização. Por isso:
   - Todo campo novo é **opcional**. Registro antigo, sem o campo, funciona igual.
   - Tabela nova entra no sync **exatamente** pelo caminho que a `semanas` usou
     (v9): versão nova do Dexie em `src/db/index.ts`, nome em `TABELAS`
     (`src/lib/sync.ts`), em `TabelaSync` e em `CRIADAS_PELA_PESSOA`. **Não**
     mexa em `fundirTabela`, `fundirPerfil` nem no fluxo de `sincronizar`.
   - Apagar é sempre `apagarLinha`/`apagarLinhas` (com lápide), nunca
     `db.x.delete()` solto. Toda remoção oferece **Desfazer** no padrão do app:
     `toast('Feito', 'ok', undefined, { rotulo: 'Desfazer', fazer })`.
3. **Conta nova mora em módulo puro** em `src/lib/` (sem Dexie), com teste
   `.test.mjs` do lado. O script `test` do `package.json` **lista os arquivos um
   por um**: teste que não for acrescentado lá não roda.
4. **Tom dos textos** (ver seção 9): nada de "porcaria", "jacada", "furou",
   "cheat", "estragou". Use "fora do plano", "a mais", "extra". Excesso nunca vira
   tela vermelha.
5. **Diabetes tipo 1**: carboidrato continua sendo o primeiro número em tudo, e
   nenhuma sugestão muda o carbo de uma refeição sem mostrar. O app não fala de
   insulina nem de dose.
6. Se algo aqui contradisser o código de um jeito que importe, **pare e pergunte
   ao usuário** em vez de adivinhar.
7. Este arquivo fica fora do pacote da Discloud: ele já está em `.discloudignore`.

---

## 1. O que o usuário pediu (resumo fiel)

1. Manter a **dieta padrão**, mas ao tocar numa refeição ver **recomendações de
   substituição pra refeição inteira**, pra não comer todo dia a mesma coisa.
2. Poder **cadastrar a própria variante** de prato/refeição na dieta.
3. Registrar que **comeu algo fora da dieta** naquele dia ("comi um açaí com tal
   coisa") e o app **calcular quanto passou** do que precisava.
4. **Calcular o déficit calórico** da pessoa a partir das informações dela.
5. Motivo de tudo: hoje está **difícil de usar**. Quando come outra coisa
   ("porcaria"), deixa sem marcar.
6. Deixar o diário **mais dinâmico, fácil e prático de preencher** (e pode
   propor coisas além do pedido).
7. Mais **informação pra pessoa saber o que fazer** pra chegar no objetivo:
   perder peso (cutting), ganhar massa (bulking), manter (manutenção).

---

## 2. Diagnóstico: o que existe e onde trava

| O que existe | Onde | O que trava |
|---|---|---|
| Diário do dia, um cartão por refeição. O plano aparece apagado até comer; "Comi essa refeição" lança tudo de uma vez | `src/pages/Dieta.tsx` (`RefeicaoCard`) | Bom pro dia "certinho". Ruim pra todo o resto |
| Troca de **um alimento** por equivalente, com a porção ajustada pro macro que importa | `src/lib/substituicoes.ts` (`equivalentes`, `porcaoBonita`), `src/components/Substituicoes.tsx` | Troca é item por item: trocar o almoço inteiro são 3 a 5 trocas. **Não existe "opção B" da refeição** |
| Gerador de cardápio: fixos → proteína → gordura → carbo fecha as kcal | `src/lib/gerarPlano.ts` | Gera sempre o mesmo cardápio. A lógica de escalar porções a um alvo é exatamente o que as sugestões de refeição precisam, mas está presa dentro de `gerarPlano` |
| Dietas prontas | `src/db/dietasProntas.ts` | A "Dieta do Hibrido" já descreve opções **em texto** dentro de `nota` ("Opção 2: 200 g de macarrão + 120 g de sobrecoxa"). A ideia de opção por refeição já existe, mas não dá pra tocar e lançar |
| Comer fora do plano: "+ Adicionar outra coisa" dentro de uma refeição → busca (`SeletorAlimento`) → quantidade (`SheetQuantidade`) | `Dieta.tsx`, `src/components/SeletorAlimento.tsx` | (a) tem que escolher em qual refeição enfiar o lanche das 23h; (b) "açaí com granola e leite condensado" são 3 buscas e 3 confirmações; (c) quando a pizza **substitui** o jantar, os itens do jantar ficam "pendentes" pra sempre; (d) não existe "só sei as calorias" |
| Catálogo com 175 alimentos, 12 em "Doces e lanches" | `src/db/seedAlimentos.ts` | Falta o que se come fora: o único açaí é "Açaí polpa (sem açúcar)", **58 kcal/100 g**. O açaí de tigela, com xarope de guaraná, tem perto do dobro e ainda leva complementos. Sem x-burguer, pastel, esfiha, cachorro-quente, lasanha, strogonoff, sushi, brigadeiro, bolo, salgadinho, vinho, caipirinha, leite condensado, creme de avelã. A busca não tem apelido ("coca", "x-tudo", "acai") |
| **Lançamento invisível (bug que já existe)** | `Dieta.tsx`: `nomesRefeicao.map(nome => registros.filter(r => mesmoTexto(r.refeicao, nome)))` | A tela só mostra registros cujo `refeicao` bate com uma refeição do plano. Lançamento com nome antigo (refeição renomeada, apagada, dieta trocada) **soma no total mas não aparece em lugar nenhum** |
| Metas: objetivo com porcentagem fixa (−20%, 0, +12%), TMB Mifflin-St Jeor × fator de atividade | `src/components/SheetMetas.tsx`, `sugerirMetas` em `src/lib/nutricao.ts` | Sem peso alvo, ritmo (kg por semana), prazo, previsão nem piso de segurança. "20% abaixo do gasto" não diz nada em kg |
| Peso na tabela `corpo`, gráfico em Progresso > Corpo; `registrarCorpo` atualiza `perfil.pesoKg` | `src/pages/Progresso.tsx`, `src/lib/acoes.ts` | Sem tendência (a balança oscila 1 a 2 kg de água), sem ritmo real e sem cruzar o peso com o que foi comido |
| "Dia na régua": kcal ±10% e proteína ≥ 90%; XP em `checarMetasDoDia` | `diaBatido` (`nutricao.ts`), `acoes.ts` | Mesmo critério pra cutting e bulking. E quem lança o doce perde o "dia na régua": **o app ensina, sem querer, a não lançar**. Não há prêmio por registrar tudo |
| Visão da semana | nenhuma | O excesso de sábado não tem contexto ("um dia não define nada") |
| Lembrete de refeição; ação no aviso só pra água (+250 ml) | `src/lib/lembretes.ts`, `public/lembretes-sw.js` | Não dá pra marcar "comi" pelo aviso. Refeição pulada continua cobrando |
| "Copiar tudo de ontem" | `Dieta.tsx` | Só aparece com o dia vazio e copia o dia inteiro, não uma refeição |

---

## 3. Princípios

1. **Registrar tem que ser mais fácil do que não registrar.** Meta: comida do
   plano em 1 toque, os "de sempre" fora do plano em 2 toques, fechar o dia
   inteiro em menos de 20 segundos.
2. **Honestidade vale mais que perfeição.** O app premia o dia **registrado por
   inteiro**, não só o dia perfeito. Passar da meta não tira XP já dado.
3. **Um dia não define nada.** O número que importa é a semana e a tendência do
   peso. Toda mensagem de excesso mostra a semana junto.
4. **Variar sem refazer a dieta.** O padrão continua sendo a referência; as
   opções giram em volta dele com macros parecidos.
5. **Conta transparente.** Todo número tem um "como calculei" de uma linha.
6. **Nada muda sozinho.** Meta só muda com o "sim" da pessoa (a não ser que ela
   ligue um ajuste automático).

---

## 4. A experiência nova (telas e fluxos)

### 4.1 Tela Dieta (o dia)

```
┌────────────────────────────────────────────┐
│ Dieta · ter, 8 dez             ⤴  PDF  Plano│
│ ┌────────────────────────────────────────┐ │
│ │ (anel) 1.640 de 2.300 kcal · faltam 660 │ │
│ │ Carbo 180/235  Prot 120/187  Gord 50/68 │ │
│ │ Semana: déficit de 1.950 · no caminho   │ │
│ │ ▸ No jantar, 150 g de frango fecha a    │ │  ← próximo passo (F5)
│ │   proteína                              │ │
│ └────────────────────────────────────────┘ │
│ [        + Comi outra coisa         ]       │  ← F1
│                                             │
│ ✓ Café da manhã  07:30 · Tapioca com ovo    │  ← opção usada (F2)
│ ✓ Almoço         12:30 · Padrão             │
│ ○ Lanche da tarde 16:00            AGORA    │
│   iogurte, granola, mamão…        420 kcal  │
│   [ ✓ Comi ]  [ ⇄ Trocar ]  [ ⋯ ]           │
│ ○ Jantar         21:00 · hoje: Macarrão     │  ← rodízio (F2)
│ ─ Fora do plano ─────────────────────────── │  ← F1
│   23:10  Açaí 500 ml + 3           790 kcal │
│                                             │
│ [ Fechar o dia ]                            │  ← F4
└────────────────────────────────────────────┘
```

Estados do cartão da refeição: **pendente**, **comida** (padrão), **comida com
opção** ("Tapioca com ovo"), **trocada** (comeu outra coisa no lugar),
**pulada**, **parcial** (parte lançada, parte pendente; já existe hoje).

Ações do cartão:
- **✓ Comi**: lança a opção do dia (o padrão, ou a do rodízio).
- **⇄ Trocar**: abre as opções da refeição (4.2).
- **⋯**: Comi outra coisa no lugar · Pulei · Repetir de ontem · Salvar o que
  comi como opção · Lançar um item avulso · Desfazer.
- Tocar num item planejado continua abrindo a troca **daquele item** (o que já
  existe).

### 4.2 Opções de uma refeição (pedidos 1 e 2)

```
Opções pra Almoço                              ✕
Alvo: ~650 kcal · Carbo 70 · Prot 48 · Gord 15
─ Do plano ─
● Padrão: arroz, feijão, frango, salada        650 kcal
─ Minhas opções ─
○ Macarrão com carne moída          +30 kcal · P 45
○ Marmita de domingo                −40 kcal · P 50
─ Sugestões do app ─                     [Outras ↻]
○ Batata-doce, tilápia e legumes  −60 · P 50  MAIS LEVE
○ Cuscuz com frango desfiado      +10 · P 47  PARECIDA
○ Arroz, ovo mexido e legumes     −20 · P 32  RÁPIDA
[ + Criar opção ]
```

Tocar numa opção abre a prévia: itens com porção caseira, total e diferença pro
padrão, e os botões **Comi essa hoje**, **Ajustar porções e comer**, **Salvar
nas minhas opções** (só em sugestão) e **Usar nos dias…** (rodízio).

### 4.3 "Comi outra coisa" (pedido 3)

Botão largo no topo da Dieta, atalho do PWA "Comi outra coisa" e um botão no
card de dieta da Início. Uma sheet só:

```
O que você comeu?                              ✕
[ buscar: açaí, pizza, coca…                 ]
De sempre: [Coca lata] [Açaí 500 + 3] [2 cervejas] [Brigadeiro]
─ resultados ─
Açaí na tigela (com xarope)     300 ml · 500 ml · 700 ml
…
─ No prato (4) ──────────────────────────────
Açaí na tigela · 500 ml                   550
+ Granola · 2 col. de sopa                141   [−][+]
+ Leite condensado · 1 col. de sopa        63
+ Banana prata · 40 g                       39
[ + adicionar mais ]
Total ≈ 790 kcal · Carbo 148 g · Prot 9 g · Gord 26 g
Foi:  (●) a mais, fora das refeições
      ( ) no lugar de: [ Jantar ▾ ]
Hora: 23:10
[ Lançar ]                  [ Só sei as calorias ]
```

- **De sempre**: os 6 itens ou grupos fora do plano mais lançados nos últimos 60
  dias, já com a porção de sempre. Calculado do histórico, sem nada pra salvar.
- **Só sei as calorias**: nome livre + kcal (proteína, carbo e gordura opcionais).
- **No lugar de**: marca a refeição como **trocada** (5.3). Os itens do plano
  param de aparecer pendentes, e o cartão mostra o que foi comido.

### 4.4 Cartão de impacto (o "quanto passei")

Aparece depois de lançar algo fora do plano ou trocar uma refeição:

```
Açaí + 3 complementos · 790 kcal · 148 g de carbo
Hoje: 2.690 de 2.300 kcal → 390 acima da meta
Ainda 160 kcal abaixo do seu gasto (2.850): hoje não
teve ganho, o déficit só foi menor.
Semana: déficit de 3.460 até agora (≈ −0,45 kg). No caminho.
[ Diluir os 390 até domingo? ]        (opcional, ver 6.5)
```

As regras desse texto estão em 6.4.

### 4.5 Objetivo e déficit (pedidos 4 e 7)

Página nova `/dieta/objetivo`, um assistente de 3 passos. A `SheetMetas`
continua existindo pra editar os números na mão e ganha o botão "Calcular pelo
meu objetivo".

1. **Seus dados**: sexo, idade, altura e peso (vêm do perfil; a pessoa
   confirma), % de gordura (opcional) e nível de atividade com exemplos.
2. **Objetivo**: Perder gordura, Manter ou Ganhar massa. Peso alvo. Ritmo:
   - perder: Leve 0,25 · Moderado 0,5 · Rápido 0,75 kg por semana;
   - ganhar: Enxuto 0,15 · Padrão 0,25 · Rápido 0,5 kg por semana.
3. **Resultado**, com o "como calculei":

```
Gasto estimado   2.850 kcal/dia
  TMB 1.840 (Mifflin-St Jeor) × 1,55 (moderado)
Meta             2.300 kcal/dia  → déficit de 550
Ritmo            ~0,5 kg por semana
85 → 78 kg       ~14 semanas · lá por meados de março
Proteína 187 g · Gordura 68 g · Carbo 235 g · Água 3,0 L
[ Usar essas metas ]   [ Ajustar o plano alimentar também ]
```

Depois disso, um card fixo (recolhível) na Dieta e em Progresso > Corpo:
"Perder gordura · 82,4 → 78 kg · faltam 4,4 kg · ritmo real −0,45 kg/sem ·
previsão: meados de março". E um explicador "Entenda seus números" (TMB,
gasto, déficit, por que a balança oscila, por que 0,5 kg/semana).

### 4.6 Fechar o dia e a semana (pedidos 5 e 6)

- **Fechar o dia**: botão no fim da lista e lembrete opcional (ex.: 21:30).
  Abre uma sheet com as refeições ainda não resolvidas, cada uma com chips
  **[Comi o plano] [Opção ▾] [Outra coisa] [Pulei]**, e "Comeu algo a mais?"
  com os de sempre. Fechou → XP "Dia registrado", que vale mesmo acima da meta.
- **Semana**: 7 barras (kcal x meta). Dia sem registro aparece **hachurado**
  ("sem registro"), nunca como 0 kcal. Saldo da semana, média por dia, proteína
  média, dias fechados.
- **Check-in semanal** (segunda): peso médio da semana contra a anterior, ritmo
  real, aderência e uma sugestão (6.6).

### 4.7 Atalhos que deixam rápido (pedido 6)

- Aviso de refeição com os botões **Comi** e **Outra coisa**, como o +250 ml
  da água.
- Card "Próxima refeição" na Início: "Almoço 12:30 · hoje: Macarrão com carne"
  com ✓.
- **Repetir de ontem** por refeição, não só o dia inteiro.
- **Rodízio**: por refeição, "sempre o padrão", "alternar entre as minhas
  opções" ou "por dia da semana". O diário já abre com a opção do dia.
- **Apelidos** na busca: "coca", "x-tudo", "acai", "marmita", "pf".

---

## 5. Modelo de dados

Regra: tudo opcional, registro antigo funciona igual.

### 5.1 Opções da refeição (dentro da refeição do plano)

```ts
// src/db/types.ts
export interface OpcaoRefeicao {
  id: string
  nome: string                 // "Tapioca com ovo"
  itens: ItemRefeicao[]
  /** Criada pela pessoa, salva de uma sugestao do app ou mandada pelo treinador. */
  origem: 'minha' | 'sugestao' | 'treinador'
  /** Dias da semana (0=Dom) em que ela e a opcao do dia. So vale com modo 'dias'. */
  dias?: number[]
  criadoEm: number
}

export interface PlanoRefeicao {
  // ...o que ja existe
  /** Ate 8. */
  opcoes?: OpcaoRefeicao[]
  /** Qual opcao aparece no dia. Ausente = 'padrao'. */
  modo?: 'padrao' | 'alternar' | 'dias'
}

export interface RefeicaoSalva {
  // ...o que ja existe
  opcoes?: OpcaoRefeicao[]
  modo?: PlanoRefeicao['modo']
}
```

**Por que dentro da refeição e não numa tabela própria:** dieta salva, cópia
automática, dieta mandada pelo treinador e PDF carregam as opções junto, sem
tabela nova no sync. O custo: a fusão é por linha, então editar as opções da
mesma refeição em dois aparelhos ao mesmo tempo fica só com a última edição. É
o que já acontece hoje com `itens`.

**Obrigatório no mesmo commit (senão perde dado):**
- `retratoDoPlano` e `mesmoCardapio` (`src/lib/dietas.ts`) copiam e comparam
  `opcoes` e `modo`. Sem isso, `guardarPlanoAtual` acharia "plano igual" a uma
  dieta salva **sem** as opções e não tiraria cópia: o **Desfazer** de "gerar
  cardápio" voltaria sem elas. Teste obrigatório em `dietas.test.mjs`.
- `trocarPlano` (`src/lib/acoes.ts`) grava `opcoes` e `modo`.
- `pacoteDeDieta` e `lerPacoteDieta` (`src/lib/pacotes.ts`) levam as opções (até
  8 por refeição, até 40 itens cada) e os alimentos que elas usam.
  `problemaNoPacote` (`servidor/equipe.js`) valida esse formato.
- Conferir todo `db.planos.put` e `bulkPut`. O `db.planos.update(id, { itens })`
  do editor já preserva `opcoes`.

### 5.2 Registro do diário

```ts
export interface RegistroDieta {
  // ...o que ja existe
  /** Opcao da refeicao que gerou esse lancamento. Ausente = padrao ou avulso. */
  opcaoId?: string
  /** Fora do plano: nao entrou no lugar de refeicao nenhuma. */
  extra?: boolean
  /** Lancamentos que entraram juntos ("acai + granola + leite condensado"). */
  grupo?: string
  /** Nome do grupo na tela: "Açaí na tigela + 2". */
  grupoNome?: string
  /** "23:10": quando comeu, se a pessoa disse. O `ts` e a hora do lancamento. */
  hora?: string
}
```

- `extra: true` grava `refeicao = 'Fora do plano'` (constante `REFEICAO_EXTRA`
  em `src/lib/opcoes.ts`). Assim entra no índice `[data+refeicao]` e não cala
  o lembrete de refeição nenhuma.
- **Registro rápido** (só calorias): `alimentoId: 'rapido'`, `alimentoNome` = o
  que a pessoa escreveu, `nutrientes` = o que ela digitou (kcal obrigatório,
  macros vazios viram 0), `gramas: 0`, `qtd: 1`, `medida: 'porção'`.
  `macrosDoRegistro` já usa o snapshot. Conferir quem faz
  `mapa.get(r.alimentoId)` e pula quando não acha: `copiarOntem` (copia o
  snapshot) e "Trocar por um equivalente" (some pra esse registro).

### 5.3 Marcas do dia (tabela nova `marcasDieta`)

```ts
/** O que a pessoa disse sobre uma refeicao do dia, ou sobre o dia inteiro. */
export interface MarcaDieta {
  /** `${data}|${chave}` - chave e o nome da refeicao normalizado (sem acento,
   *  minusculo), ou '_dia' pra marca do dia inteiro. */
  id: string
  data: string                 // YYYY-MM-DD
  /** Nome da refeicao como estava na hora; '_dia' pro dia inteiro. */
  alvo: string
  estado: 'pulada' | 'trocada' | 'fechado'
  /** Meta de kcal do dia quando foi fechado: o balanco da semana usa a da epoca. */
  metaKcal?: number
  atualizadoEm: number
}
```

- `pulada`: não comeu. Sai dos pendentes e do lembrete.
- `trocada`: comeu outra coisa no lugar. Os registros daquela refeição são o
  que comeu, e o plano para de aparecer pendente.
- `fechado` (alvo `_dia`): a pessoa disse que registrou tudo. É o que dá o XP
  "Dia registrado" e o que torna o dia **confiável** pro gasto medido (6.6).
- **Uma linha por refeição por dia**, e não um mapa por dia: com fusão por
  linha, "pulei o lanche" num aparelho e "fechei o dia" no outro não se apagam.
- Caminho da tabela nova (igual à `semanas`, v9):
  `this.version(12).stores({ marcasDieta: 'id, data' })`, o campo
  `marcasDieta!: Table<MarcaDieta, string>`, `'marcasDieta'` em `TABELAS` de
  `sync.ts`, em `TabelaSync` e em `CRIADAS_PELA_PESSOA`. O teste
  `src/db/esquema.test.mjs` já confere que toda tabela do sync existe no banco.
- Desmarcar = `apagarLinha('marcasDieta', id)` (com Desfazer).
- `importar()` em `sync.ts` refaz a agenda de lembretes quando `marcasDieta`
  muda (igual faz com `dieta`).
- Aparelho com versão velha passa a tabela adiante intacta (ver o comentário
  "Tabela que esta versao nao conhece" em `sync.ts`).
- `public/lembretes-sw.js` lê o IndexedDB direto: a checagem de "refeição já
  resolvida" passa a olhar `marcasDieta`, **tolerando a tabela não existir**
  (aparelho ainda na v11).

### 5.4 Perfil (objetivo)

```ts
export interface Perfil {
  // ...o que ja existe
  pesoAlvo?: number
  /** kg por semana, sempre positivo: o sinal vem do objetivo. */
  ritmoKgSemana?: number
  /** Quando o objetivo atual comecou e com que peso: base da previsao e do grafico. */
  objetivoDesde?: string
  pesoInicial?: number
  /** Gasto diario medido pelo app (6.6) que a pessoa aceitou usar no lugar da formula. */
  gastoMedido?: { kcal: number; em: string }
  /** Diluir excesso/sobra nos dias seguintes da semana (6.5). Desligado por padrao. */
  compensarSemana?: boolean
}
```

`fundirPerfil` já funde campo a campo: nada muda no sync. Se um dia entrar um
quarto objetivo (seção 11), `Aluno.tsx` (`OBJETIVO`) precisa do rótulo novo.
`servidor/equipe.js` pode acrescentar `pesoAlvo` e `ritmoKgSemana` em
`PERFIL_DIETA` (o treinador vê o objetivo só com a permissão de dieta).

### 5.5 Alimento

```ts
export interface Alimento {
  // ...o que ja existe
  /** Outros nomes pra busca: "coca", "x-tudo". Mesmo papel dos aliases dos exercicios. */
  apelidos?: string[]
  /** Prato montado pela pessoa: os ingredientes. Macros por 100 g calculados ao salvar. (F6) */
  composicao?: ItemRefeicao[]
}
```

Um prato (receita) é um `Alimento` `custom` com `composicao`: entra na busca,
nas opções, nas trocas e no plano como qualquer alimento. Como o diário guarda
o snapshot dos nutrientes, editar a receita depois não muda o passado.

### 5.6 Catálogo e biblioteca

- `src/db/seedAlimentos.ts`: uns 60 itens novos (lista na F1) e duas
  categorias: **"Fast food e salgados"** e **"Pratos prontos"**. Categoria nova
  precisa entrar em `CATEGORIAS_ALIMENTO`, em `PARENTES`
  (`src/lib/substituicoes.ts`) e em `iconeCategoria` (`SeletorAlimento.tsx`).
- `src/db/refeicoesModelo.ts` (novo): uns 36 modelos de refeição (lista na F2),
  no mesmo formato de `Slot` do `gerarPlano`.

---

## 6. As contas

Tudo em módulos puros: `src/lib/objetivo.ts`, `src/lib/balanco.ts`,
`src/lib/tendencia.ts`, `src/lib/opcoes.ts`.

### 6.1 Gasto diário

- TMB por **Mifflin-St Jeor** (`tmb` em `nutricao.ts`, já existe). Se houver %
  de gordura registrado nos últimos 60 dias, usa **Katch-McArdle**:
  `370 + 21,6 × massa magra (kg)`. A tela diz qual fórmula foi usada.
- Gasto = TMB × fator de atividade (1,2 · 1,375 · 1,55 · 1,725 · 1,9, os de
  hoje). Só os textos melhoram, com exemplos ("trabalho sentado e 3 a 4 treinos
  por semana = Moderado").
- Se `gastoMedido` existe (6.6), ele vale no lugar da fórmula.

### 6.2 Meta pelo ritmo

- 1 kg de gordura ≈ 7.700 kcal, então `déficit por dia = ritmo × 7.700 / 7`
  (0,5 kg por semana = 550 kcal por dia).
- Perder: `meta = gasto − déficit`. Ganhar: `gasto + superávit`. Manter: `gasto`.
  Arredonda pra múltiplo de 50.
- **Travas**, todas com aviso e "como calculei":
  - ritmo de perda até 1% do peso por semana, e déficit até 25% do gasto;
  - **piso**: nunca sugerir abaixo de `max(TMB, 1.200 mulher / 1.500 homem)`. A
    pessoa ainda pode digitar menos na `SheetMetas`, mas vê um aviso fixo;
  - ganhar: superávit até 500 kcal por dia.
- **Perfil sem ritmo** (todo mundo hoje): continua usando `AJUSTE_OBJETIVO`.
  Nada muda pra quem não abrir o assistente.
- Macros:
  - proteína 2,2 g/kg pra perder, 2,0 g/kg nos outros (como hoje). Se o peso
    atual passar do alvo em mais de 20%, conta sobre o **peso alvo**, senão
    superestima pra quem tem muita gordura;
  - gordura 0,8 / 1,0 / 1,1 g/kg com piso de 20% das kcal (como hoje);
  - carbo fecha as calorias. Fibra 14 g por 1.000 kcal. Água 35 ml/kg.
- Previsão: `semanas = |peso − alvo| / ritmo`. Mostrar como "~14 semanas (lá por
  meados de março)", **nunca** uma data exata. Recalculada toda semana com o
  ritmo real (6.6).

**Exemplo trabalhado (vira teste):** homem, 28 anos, 180 cm, 85 kg, moderado
(1,55), perder 0,5 kg por semana, alvo 78 kg →
TMB `10×85 + 6,25×180 − 5×28 + 5 = 1.840` · gasto `1.840 × 1,55 = 2.852` ·
déficit 550 · meta **2.300** · proteína `2,2 × 85 = 187 g` · gordura
`0,8 × 85 = 68 g` · carbo `(2.300 − 748 − 612) / 4 = 235 g` · 7 kg / 0,5 =
**14 semanas**.

### 6.3 Balanço do dia e da semana

- Dia: `consumido − meta` (acima ou abaixo da meta) e `consumido − gasto` (o
  que vale pro corpo).
- Semana: **segunda a domingo**, a mesma régua do resto do app (`segundaDe` em
  `src/lib/cartao.ts`). Meta de cada dia = `metaKcal` da marca `_dia` se o dia
  foi fechado, senão a meta atual. Saldo = soma de `gasto − consumido` **só dos
  dias com registro**. Dia sem registro **não entra como 0**: aparece como "sem
  registro" e é contado à parte.
- kg estimados = saldo / 7.700, sempre com "≈" e uma casa decimal.

### 6.4 Cartão de impacto: regras do texto

1. O que entrou: kcal e carbo (pra quem tem T1, carbo primeiro).
2. Hoje contra a meta: "X acima / abaixo da meta".
3. Hoje contra o gasto (perder e manter): se `consumido ≤ gasto`, "ainda
   abaixo do seu gasto: hoje não teve ganho, o déficit só foi menor". Se passou
   do gasto: "passou do gasto em Y kcal; na semana isso é ≈ +0,05 kg, e o saldo
   da semana segue em −1.200".
4. A semana: saldo e se está no ritmo.
5. Opcional (só com `compensarSemana` ligado, ou num botão "Diluir?"): "−130
   kcal por dia até domingo", com um exemplo concreto tirado do plano (o item de
   carbo ou gordura da próxima refeição: "≈ 4 colheres de arroz a menos no
   almoço"). Teto de 15% da meta por dia e o piso de 6.2. Pra quem tem T1 o app
   **não** oferece diluição tirando carbo; o texto diz pra falar com a equipe
   antes de mexer no carbo.
6. Ganhar massa é o inverso: "faltaram 400 kcal; um lanche de 400 fecha", com as
   opções de lanche que fecham.

**Exemplo (vira teste):** meta 2.300, gasto 2.850, já tinha 1.900 no dia, lança
açaí na tigela 500 ml + granola 30 g + leite condensado 20 g + banana 40 g ≈
790 kcal e 148 g de carbo → 2.690 no dia, **390 acima da meta**, **160 abaixo
do gasto**. Seis dias na meta (6 × 550) + 160 = 3.460 de déficit na semana
(≈ −0,45 kg).

### 6.5 Diluir na semana (opcional)

Com `compensarSemana` ligado, a meta dos dias seguintes vira
`meta − excessoRestante / diasRestantes`, com teto de 15% e o piso. A tela diz
"Meta de hoje: 2.170 (−130 do açaí de sábado)". Domingo zera. **Desligado por
padrão.**

### 6.6 Tendência do peso e gasto medido

- **Tendência**: média móvel exponencial diária (α = 0,1, dias sem pesagem
  interpolados). É a curva que tira a oscilação de água.
- **Ritmo real**: inclinação (regressão linear) da tendência nos últimos 21
  dias, em kg por semana.
- **Gasto medido**: janela de 21 a 28 dias,
  `gasto ≈ média de kcal dos dias confiáveis − (Δ tendência em kg × 7.700 / dias)`.
  Dia confiável = fechado (5.3) ou com todas as refeições resolvidas. Exige pelo
  menos 14 dias confiáveis e 6 pesagens; antes disso, "juntando dados (9 de 14
  dias)". Enquanto a confiança é baixa, mistura com a fórmula
  (`peso = dias / 28`).
- **Check-in semanal** (segunda; card na Dieta e na Início): "Peso médio 82,4
  (−0,4) · ritmo real −0,4 kg/sem (alvo 0,5) · 6 de 7 dias registrados ·
  Sugestão: manter" ou "seu gasto parece ser 2.650, não 2.850: ajustar a meta
  pra 2.100?" [Ajustar] [Agora não]. **Nunca ajusta sozinho.** No máximo 150
  kcal de mudança por check-in. Não aparece duas vezes na mesma semana.

### 6.7 "Dia na régua" por objetivo

- Perder: de −15% a +5% da meta, e proteína ≥ 90%.
- Manter: ±10% (como hoje).
- Ganhar: de −5% a +15%, e proteína ≥ 90%.
- XP novo **"Dia registrado"** quando o dia é fechado. Vale mesmo acima da meta.

---

## 7. Sugestões de opções pra uma refeição

### 7.1 Tipo da refeição

`tipoRefeicao(nome, horario)`: pelo nome primeiro (café, almoço, jantar,
lanche, pré-treino, pós-treino, ceia); sem nome reconhecido, pelo horário
(5h–10h café, 10h–11h30 lanche, 11h30–14h30 principal, 14h30–17h30 lanche,
17h30–22h principal, depois das 22h ceia).

### 7.2 Duas fontes de sugestão

1. **Biblioteca** (`src/db/refeicoesModelo.ts`), comida de mercado, com slots
   `{ alimento, papel, peso, min }` como no `gerarPlano`:
   - **Café (8):** pão francês com ovos e café com leite · tapioca com ovo e
     queijo · cuscuz com ovo · iogurte com granola e fruta · vitamina de banana
     com aveia e whey · pão integral com queijo branco e peito de peru ·
     omelete com fruta e torrada · panqueca de aveia com banana e mel.
   - **Lanche (8):** fruta com castanhas · iogurte com whey · sanduíche natural
     de frango · crepioca com queijo · pão de queijo com iogurte · banana com
     pasta de amendoim · torrada com queijo e fruta · shake de whey com fruta.
   - **Principal (12):** arroz, feijão, frango e salada · arroz, feijão e carne
     moída · macarrão com carne moída e molho · batata-doce, tilápia e legumes ·
     arroz, ovo mexido e legumes (rápida) · cuscuz com frango desfiado ·
     mandioca com carne e salada · macarrão com atum (rápida) · arroz, lentilha e
     ovo (sem carne) · purê de batata com patinho · arroz, feijão e omelete
     (rápida) · arroz, feijão e sobrecoxa.
   - **Pré-treino (4):** banana com mel · pão com mel · tapioca com mel ·
     batata-doce.
   - **Ceia (4):** iogurte com castanha · leite com whey · ovos mexidos · queijo
     minas com fruta.
   Itens que o modelo usar e o catálogo não tiver (ex.: geleia, café) entram no
   seed na mesma fase, ou o modelo usa o que já existe.
2. **Variação do padrão**: troca a fonte principal de proteína e/ou de carbo
   do padrão por equivalentes (`equivalentes()`, que já existe). "Mesma
   refeição, outra proteína": fica parecida com o que a pessoa já come.

### 7.3 Escalar ao alvo

Extrair de `gerarPlano` uma função pura `escalarRefeicao(slots, alvo,
alimentos)` com a **mesma ordem** (fixos → proteína com porção mínima → gordura
→ carbo fecha as kcal) e o mesmo `melhorMedida`. O `gerarPlano` passa a
chamá-la por refeição. É refatoração: o teste de regressão confere que o plano
gerado pras metas do `PERFIL_PADRAO` continua **idêntico**.

- Alvo = macros do padrão daquela refeição. Sem padrão, a fatia da meta diária
  (a mesma do `MODELO`, ou meta / número de refeições).
- **T1**: o carbo fica travado no do padrão (±5 g). Nesse modo o carbo deixa
  de "fechar as kcal" e passa a fechar o carbo; as kcal ficam livres em ±15%.

### 7.4 Filtrar e ordenar

- Fora da lista: alimento que não existe no catálogo, conflito com as
  restrições do perfil (`temConflito`), kcal fora de ±15% do alvo, proteína
  abaixo de 80% do alvo.
- Pontuação (menor é melhor):
  `|Δkcal|/kcal + 0,8 × |Δprot|/prot` (+ `2 × |Δcarb|/carb` com T1)
  `− 0,2` por favorito `+ 0,3` se o alimento principal foi comido nos últimos 3
  dias (pra variar de verdade).
- Diversidade: no máximo uma sugestão por proteína principal.
- Rótulos: MAIS PARECIDA, MAIS LEVE, MAIS PROTEÍNA, RÁPIDA (modelo marcado).
- "Outras ↻" mostra a próxima página da lista. **Determinístico, sem
  aleatório**: dá pra testar e os dois aparelhos mostram o mesmo.
- `alternar` (rodízio): opção do dia = `opcoes[diasDesde2020 % (n + 1)]`, com o
  padrão contando como uma delas. Também determinístico.

---

## 8. Fases de execução

Ordem recomendada: F1 (o que mais trava hoje é o fora do plano), F2, F3, F4,
F5, F6. Dá pra inverter F1 e F2 (seção 11).

### F0: Pré-voo (sem commit)

1. `git status`; `npm test`, `npm run lint` e `npm run build:site` verdes antes
   de mexer.
2. Ler os arquivos da fase e conferir que este documento bate com o código.

### F1: Comi fora do plano (pedidos 3 e 5)

**Commits sugeridos:** (a) marcas do dia no banco e no sync; (b) catálogo e
apelidos; (c) sheet "Comi outra coisa" e seção Fora do plano; (d) cartão de
impacto; (e) atalhos e lembretes.

1. **Marcas do dia** (5.3): tipo, Dexie v12, sync, `apagarLinha`. Funções em
   `src/lib/acoes.ts`: `marcarRefeicao(data, refeicao, estado)` e
   `desmarcarRefeicao(...)`, devolvendo o que precisa pro Desfazer.
2. **Catálogo** (5.6), uns 60 itens com medidas P/M/G e `apelidos`. Valores da
   TACO quando existir (com `fonte`); o resto como referência média, com `fonte`
   dizendo isso. A tela mostra "≈" nesses.
   - Açaí e complementos: açaí na tigela com xarope de guaraná (copo 300, 500 e
     700 ml), leite condensado, leite em pó, paçoca, creme de avelã, farinha
     láctea, granulado, calda de chocolate.
   - Fast food e salgados: x-burguer, x-salada, x-tudo, hambúrguer artesanal,
     cachorro-quente, pastel (carne, queijo), esfiha, kibe frito, empada, misto
     quente, pizza (calabresa, frango com catupiry, portuguesa), nuggets,
     tapioca recheada; batata frita e coxinha ganham P/M/G.
   - Pratos prontos: lasanha à bolonhesa, strogonoff de frango, feijoada,
     escondidinho de carne, yakisoba, parmegiana de frango, prato feito (PF),
     sushi (peça), temaki, hot roll, macarrão à bolonhesa, picanha, linguiça,
     pão de alho.
   - Doces: brigadeiro, bolo de chocolate, bolo de cenoura com cobertura,
     pudim, milk-shake, donut, churros, cookie, bombom, picolé, brownie,
     salgadinho de pacote, pipoca (micro-ondas e cinema P/M/G).
   - Bebidas: vinho (taça), caipirinha, chope, cerveja long neck e 600 ml,
     destilado (dose), refrigerante guaraná, suco de caixinha, chá gelado,
     cappuccino.
   - Apelidos na busca de `SeletorAlimento` e da sheet nova (`normalizar` em
     nome, marca e apelidos).
3. **`SheetComiOutraCoisa`** (`src/components/`), o fluxo de 4.3: busca, "De
   sempre", prato com vários itens e −/+ na porção, "a mais" ou "no lugar de",
   hora, "Só sei as calorias". `registrarAlimento` ganha um parâmetro de opções
   (`{ extra, grupo, grupoNome, hora, opcaoId }`) **sem mudar a assinatura dos
   chamadores atuais**.
4. **Seção "Fora do plano"** no fim do dia: os extras e os **lançamentos
   órfãos** (refeição que não existe mais no plano), agrupados por `grupo`.
   Tocar no grupo: editar porções, remover o grupo (Desfazer).
5. **Cartão de impacto** (`src/components/CartaoImpacto.tsx` +
   `src/lib/balanco.ts`): dia e semana, regras de 6.4, sem diluição ainda.
6. **⋯ do cartão da refeição**: "Pulei" e "Comi outra coisa no lugar" (abre a
   sheet já com "no lugar de" marcado). O cartão mostra os estados novos.
   `pendentesDoPlano` passa a respeitar as marcas (nova `pendentesDaRefeicao`
   em `src/lib/opcoes.ts`; a velha continua existindo pra quem chama).
7. **Atalhos**: atalho do PWA "Comi outra coisa" (`./#/dieta?outra=1`) em
   `vite.config.ts`; a Dieta abre a sheet ao ver `?outra=1` (igual ao
   `?beber=250` da Início). Botão "Comi outra coisa" no card de dieta da Início.
8. **Lembretes**: `aindaVale` (`lembretes.ts`) e o service worker tratam
   `pulada` e `trocada` como resolvidas.

**Arquivos:** `src/db/types.ts`, `src/db/index.ts`, `src/lib/sync.ts`,
`src/db/seedAlimentos.ts`, `src/lib/substituicoes.ts`,
`src/components/SeletorAlimento.tsx`, `src/lib/acoes.ts`, `src/lib/opcoes.ts`
(novo), `src/lib/balanco.ts` (novo), `src/components/SheetComiOutraCoisa.tsx`
(novo), `src/components/CartaoImpacto.tsx` (novo), `src/pages/Dieta.tsx`,
`src/pages/Home.tsx`, `src/lib/lembretes.ts`, `public/lembretes-sw.js`,
`vite.config.ts`.

**Testes:** `balanco.test.mjs` (o exemplo do açaí de 6.4; semana com dia sem
registro não conta como 0); `opcoes.test.mjs` (pendentes com `pulada` e
`trocada`; órfãos vão pra Fora do plano); catálogo: ids únicos e
`4P + 4C + 9G` ≈ kcal dentro de 15% (bebida alcoólica fica de fora da regra, o
álcool tem 7 kcal/g).

**Aceite:**
- Açaí 500 ml + granola + leite condensado lançado em até 6 toques a partir da
  Dieta.
- Um item "de sempre" (ex.: coca lata) lançado em 2 toques.
- Pizza "no lugar do jantar": o jantar sai de pendente e mostra "Trocada"; o
  Desfazer volta tudo.
- Lançamento com nome de uma refeição antiga aparece em "Fora do plano".
- Registro rápido "Festa ~900 kcal" soma no total e aparece; "Copiar de ontem"
  copia ele.
- Dois perfis de navegador com a API falsa: "pulei" num, sincroniza, o outro
  para de mostrar a refeição como pendente.

### F2: Opções por refeição (pedidos 1 e 2)

**Commits sugeridos:** (a) tipos + `retratoDoPlano`/`mesmoCardapio`/
`trocarPlano`/pacote com opções, **com teste, antes de qualquer tela**;
(b) `escalarRefeicao` extraída do `gerarPlano`; (c) biblioteca de modelos +
`sugerirOpcoes`; (d) telas.

1. Modelo de 5.1 e tudo que tem que andar junto.
2. `escalarRefeicao` (7.3), com teste de regressão do `gerarPlano`.
3. `src/db/refeicoesModelo.ts` (7.2) + teste: todo id existe no seed e todo
   modelo escala sem item zerado.
4. `src/lib/opcoes.ts`: `tipoRefeicao`, `opcaoDoDia(plano, data)`,
   `pendentesDaRefeicao(...)`, `sugerirOpcoes(...)` (7.4).
5. `src/components/SheetOpcoes.tsx` (4.2) e a prévia (Comi essa hoje, Ajustar
   porções e comer, Salvar nas minhas opções, Usar nos dias…).
6. `RefeicaoCard`: mostra a opção do dia; botões ✓ Comi, ⇄ Trocar e ⋯; tocar
   no nome abre as opções. Lançar uma opção grava `opcaoId` em cada registro.
7. "Salvar o que comi como opção": no ⋯ do cartão, e como ação do toast
   quando a refeição foi montada na mão com 2 ou mais itens fora do padrão.
8. `PlanoAlimentar.tsx`: em cada refeição, o padrão + "Opções (n)", com o mesmo
   editor de itens, o comparativo contra o padrão e o botão **"Igualar ao
   padrão"** (`escalarRefeicao` com os itens da opção como slots, o papel
   deduzido pela categoria). E o modo da refeição: sempre o padrão, alternar,
   por dia da semana.
9. "Dieta do Hibrido": as "Opção 2/3" que hoje estão em texto viram `opcoes`.

**Aceite:**
- Tocar no Almoço mostra padrão, minhas opções e pelo menos 3 sugestões em
  menos de 300 ms.
- "Comi essa" lança a opção, e o cartão diz "Almoço · Macarrão com carne".
- T1: toda sugestão com carbo dentro de ±5 g do padrão.
- Restrição a lactose: nenhuma sugestão com laticínio marcado.
- Gerar cardápio → Desfazer devolve as opções junto.
- Rodízio "por dia da semana": na terça o diário já abre com a opção de terça.

### F3: Objetivo e déficit (pedidos 4 e 7)

1. `src/lib/objetivo.ts`: `gastoEstimado`, `metaPorRitmo`, `travas`,
   `macrosPorObjetivo`, `previsao` (6.1 e 6.2). `sugerirMetas` passa a usar
   quando houver ritmo; sem ritmo, o resultado é idêntico ao de hoje (teste).
2. Página `/dieta/objetivo` (4.5), rota em `src/App.tsx`. Entradas: card de
   metas da Dieta, botão na `SheetMetas` e Configurações.
3. Card do objetivo na Dieta e em Progresso > Corpo (linha do peso alvo no
   gráfico e a previsão).
4. "Ajustar o plano alimentar também": escala cada refeição do plano, e as
   opções, à nova meta (`escalarRefeicao`), com cópia automática antes
   (`trocarPlano` com `copiaAntes`) e Desfazer.
5. Explicador "Entenda seus números".
6. `diaBatido` por objetivo (6.7).

**Aceite:** o exemplo de 6.2 bate nos testes; o piso impede sugestão abaixo da
TMB; perfil sem ritmo mantém as metas idênticas; a ficha do aluno
(`Aluno.tsx`) continua mostrando o objetivo.

### F4: Fechar o dia e a semana (pedidos 5 e 6)

1. Sheet **Fechar o dia** (4.6) e botão no fim da lista. Lembrete opcional
   "Fechar o dia" em Lembretes (desligado por padrão, oferecido uma vez).
2. Marca `_dia` `fechado` com `metaKcal`. XP **"Dia registrado"** (+25, nova
   constante em `XP`, `src/lib/xp.ts`) e conquistas "Diário Honesto" (7 dias
   fechados) e "Livro Aberto" (30), em `src/lib/conquistas.ts` +
   `coletarStats`.
3. Card **Semana** na Dieta (7 barras, hachura "sem registro", saldo, média,
   proteína média, dias fechados).
4. Diluir na semana (6.5), atrás de `compensarSemana`.
5. Aviso de refeição com os botões **Comi** e **Outra coisa**: `actions` no
   service worker e rotas `#/dieta?comer=<refeicao>` / `#/dieta?outra=<refeicao>`,
   tratadas na abertura como o `?beber=250`. "Comi" lança a opção do dia e
   mostra toast com Desfazer.
6. "Repetir de ontem" por refeição (no ⋯). "Copiar de ontem" também com o dia
   parcial, copiando só o que falta.
7. Início: card "Próxima refeição" com ✓.

**Aceite:** fechar um dia com 3 refeições pendentes em até 5 toques; dia sem
registro aparece hachurado e não conta como 0; "Comi" pelo aviso lança e o
Desfazer funciona; o XP "Dia registrado" sai mesmo com +500 kcal.

### F5: Acompanhamento inteligente (pedido 7)

1. `src/lib/tendencia.ts`: média móvel, ritmo real, gasto medido e confiança
   (6.6).
2. Progresso > Corpo: a linha da tendência sobre os pontos, ritmo real e
   previsão atualizada.
3. Check-in semanal com sugestão de ajuste (nunca automático).
4. **Próximo passo** no resumo do dia, por regras simples e testáveis, uma dica
   por vez, que some quando resolvida:
   - proteína abaixo de 60% depois das 16h → "No jantar, X g de [proteína do
     plano] fecha a proteína";
   - já acima da meta e ainda falta refeição → "A opção mais leve do Jantar é Y
     (−220 kcal)" [Trocar];
   - ganhando massa e falta muita caloria à noite → a opção de lanche que fecha;
   - água abaixo de 50% depois das 15h.

**Aceite:** com série sintética (perde 0,5 kg/sem comendo 2.300), o gasto
medido dá 2.850 ± 50; com 9 dias, "juntando dados"; check-in não repete na
mesma semana.

### F6: Pratos próprios e integrações

1. **Prato/receita** (`Alimento.composicao`): "+ Prato" em Alimentos, peso
   pronto opcional (quem pesa a panela), número de porções; "Salvar como prato"
   no grupo de Fora do plano e na `SheetComiOutraCoisa`.
2. **Treinador**: `DietaAluno.tsx` monta opções por refeição; o pacote leva
   elas com `origem: 'treinador'`. `Aluno.tsx` mostra dias fechados e kcal fora
   do plano por dia (só com a permissão de dieta).
3. **PDF** (`ImprimirDieta.tsx`): as opções embaixo de cada refeição.
   **Lista de compras** (`src/lib/compras.ts`): "a semana do rodízio" soma a
   opção do dia de cada dia.
4. **Compartilhar o dia** (`textoDoDia`): marca o que foi fora do plano e o que
   foi trocado.

---

## 9. Saúde, segurança e tom

- **T1**: carbo primeiro em tudo; sugestão com carbo travado; sem diluição
  automática tirando carbo; nenhuma menção a insulina ou dose (regra que o app
  já segue, ver README).
- **Relação com a comida**: nada de culpa nem moral; "diluir" desligado por
  padrão; piso de calorias; sem conta de exercício pra "queimar" o que comeu. No
  explicador, uma linha discreta: se a comida estiver gerando ansiedade, vale
  conversar com um profissional.
- **Não é prescrição**: "estimativa", "referência", "≈". Mesma linha do README
  ("sem promessa clínica").
- **Privacidade**: o que é fora do plano é dado de dieta. Vai pro treinador
  **só** com a permissão de dieta ligada (regra que já existe) e **nunca** vai
  pros amigos (o cartão social não muda).

---

## 10. Testes e verificação

- Testes novos (todos acrescentados ao script `test` do `package.json`):
  `src/lib/opcoes.test.mjs`, `src/lib/balanco.test.mjs`,
  `src/lib/objetivo.test.mjs`, `src/lib/tendencia.test.mjs`,
  `src/db/refeicoesModelo.test.mjs`.
- Testes ampliados: `src/lib/dietas.test.mjs` (`mesmoCardapio` com opções),
  `src/lib/pacotes.test.mjs` (pacote com opções), `servidor/equipe.test.mjs`
  (`problemaNoPacote` com opções), `src/db/esquema.test.mjs` (já pega a tabela
  nova no sync).
- Visual a cada fase: 375 px e 1280 px, tema claro e escuro, com a API falsa.
- Sync: dois perfis de navegador contra a API falsa (marcar num, conferir no
  outro).
- Service worker e ações do aviso: Chrome headless via CDP com
  `--user-data-dir` em caminho curto (o painel de navegador do app Claude
  recusa service worker).

---

## 11. Decisões já tomadas (e alternativas)

1. **Opções dentro da refeição do plano**, não numa tabela própria. *Alternativa:*
   tabela `opcoes` sincronizada à parte (fusão mais fina, mais código).
2. **F1 antes da F2**: o que mais faz a pessoa parar de registrar é o fora do
   plano. *Alternativa:* começar pelas opções por refeição (o pedido número 1).
3. **Diluir na semana desligado por padrão.**
4. **Sem "equivalente em exercício"** ("isso são 80 min de caminhada").
   *Alternativa:* ligar como opção nas configurações.
5. **Três objetivos** (perder, manter, ganhar). Recomposição corporal fica como
   "Manter" com proteína alta, explicada no "Entenda seus números".
   *Alternativa:* quarto objetivo.
6. **Gasto medido nunca muda a meta sozinho.**
7. **Sugestões determinísticas** (sem sorteio).
8. **Categorias novas** "Fast food e salgados" e "Pratos prontos".
   *Alternativa:* tudo em "Doces e lanches".
9. **Lembrete "Fechar o dia" desligado por padrão**, oferecido uma vez.

---

## 12. Ideias pra depois (backlog)

- **Código de barras** (Open Food Facts): precisa de rede, não funciona offline;
  só o código sai do aparelho.
- **Foto do prato com IA**: custo por uso e precisão discutível.
- **Texto livre** ("2 fatias de pizza e uma coca"): primeiro um leitor local
  (catálogo + apelidos + números); IA depois, se valer.
- **Dia livre planejado**: reservar calorias da semana pro sábado.
- **Ciclo de carbo**: meta diferente em dia de treino e de descanso.
- **Janela alimentar** (jejum intermitente).
- **Micronutrientes.**

---

## 13. Riscos conhecidos

- **Aparelho com versão velha** que gera cardápio ou usa outra dieta derruba
  `opcoes` (não conhece o campo). Atenuado pela atualização automática do app e
  pela cópia automática, que na versão nova já guarda as opções.
- **Fusão por linha** da refeição do plano: opções editadas em dois aparelhos
  ao mesmo tempo ficam só com a última edição.
- **Valores de fast food são médias**: marcar `fonte` e mostrar "≈".
- **"Comi" pelo aviso** lança sem a pessoa ver a tela: toast com Desfazer ao
  abrir o app.
- **Desempenho das sugestões**: 36 modelos com escala simples, mais
  `equivalentes()` sobre uns 235 alimentos. Barato, mas memoizar por refeição e
  data.
