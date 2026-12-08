# OneMore

App de treino e dieta com sistema de nível e XP, no formato de jogo. PWA — instala
no celular, funciona offline na academia e sincroniza com a nuvem quando você quiser.

Feito porque todo app de academia decente cobra pra liberar o básico.

O app já vem montado: programa de treino da semana, cardápio calculado nas suas
metas e o catálogo completo. Não abre num formulário em branco.

---

## Rodando

```bash
npm install
npm run dev
```

Abre em `http://localhost:5173`. Isso basta pra mexer em treino, dieta e telas —
tudo funciona offline, sem servidor.

Pra mexer em **conta e sincronização** você precisa também da API e de um Postgres.
Sobe um banco descartável no Docker e roda o servidor num segundo terminal:

```bash
docker run -d --name onemore-pg -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=onemore -p 55432:5432 postgres:16-alpine
```

```bash
npm run servidor:local
```

Copie `.env.example` pra `.env` e aponte a `DATABASE_URL` pro banco acima. O Vite
já repassa `/api` pro servidor, então o navegador vê os dois na mesma origem —
igual em produção. Quando terminar: `docker rm -f onemore-pg`.

Pra testar no celular na mesma rede Wi-Fi:

```bash
npm run dev -- --host
```

O terminal mostra um endereço tipo `http://192.168.0.10:5173` — abre esse no celular.

### Testes

```bash
npm test          # unidade: fusão, XP, semana, dieta, validação da API (sem banco)
npm run lint
npm run test:api  # segurança da API ponta a ponta - precisa do servidor local + Postgres
npm run build:site && npm run test:telas   # as telas num Chrome de verdade (precisa do Chrome instalado)
```

O `test:telas` (`testes/telas.e2e.mjs`) abre o site **compilado** num Chrome sem janela e
usa o app como uma pessoa: primeiro acesso, o questionário inteiro, **todas as rotas**
(com dado real e com id que não existe) e um treino com bi-set. Falha se aparecer erro no
console, exceção, "Algo deu errado nesta tela" ou tela mais larga que um celular de
375 px. Não precisa de servidor nem de banco (a API fica fora do ar de propósito: o app
tem que funcionar assim). Acha o Chrome sozinho; se não achar, aponte `CHROME_PATH`.

O `test:api` cria contas e tenta ler e mexer no que é dos outros (backup, caixa de
envios, alunos de outro treinador), força bruta, CSRF e corpo gigante. Ele só aceita
endereço local (`ONEMORE_API`, padrão `http://127.0.0.1:8099/api`) — nunca aponte pra
produção. Suba o Postgres descartável acima e o `npm run servidor:local` antes.

**CI.** O GitHub Actions (`.github/workflows/ci.yml`) roda em todo push na `master` e
em todo pull request: tipos e build do site, lint, `npm test`, `test:telas` (no Chrome do
próprio runner), auditoria das dependências de produção (`npm audit --omit=dev`) e, num
Postgres descartável, o `test:api`. Ele só confere — o deploy na Discloud continua manual.

---

## Instalando no celular

O app é um PWA. Depois de publicado (ou rodando com `--host`):

- **Android/Chrome**: botão **Instalar** em Configurações (ou menu ⋮ → *Instalar app*)
- **iPhone/Safari**: botão compartilhar → *Adicionar à Tela de Início* — o app mostra
  o passo a passo em Configurações

Instalado, ele abre em tela cheia, sem barra de navegador, funciona sem internet e
recebe os lembretes com ele fechado (no iPhone, só instalado). No Android, segurar o
dedo no ícone mostra atalhos: **Beber água (+250 ml)**, **Treinos** e **Dieta de hoje**.

### Primeira abertura: o questionário

Quem abre o app pela primeira vez (aparelho sem treino, dieta nem histórico) responde
cinco telas rápidas — **sobre você** (nome, sexo, idade, altura, peso), **objetivo**,
**treino** (academia ou casa, dias por semana, nível), **dia a dia** e **o que você
evita comer** — e o OneMore já preenche o perfil, as metas (calorias, macros, água), o
programa de treino e o cardápio. Nada vem pronto "de fábrica": antes o app nascia com o
perfil, o treino e a dieta de uma pessoa só, e agora cada um começa pelo que é seu.

- **Pular por agora** deixa o app vazio; a Início mostra *Monte seu plano em 1 minuto*
  pra voltar ao questionário quando quiser.
- Quem já usava o app **nunca** é perguntado: ter perfil mexido, rotina, dieta ou treino
  feito vale como "existente". Conta que já tem backup na nuvem também não — o
  questionário espera a primeira sincronização (até 8 s) antes de decidir.
- *Apagar tudo* (neste aparelho ou na conta) zera a marca, então o questionário volta.
- A lógica fica em `lib/questionario.ts` (pura, testada: metas, programa e avisos) e
  `lib/aplicarQuestionario.ts` (grava no banco sem sobrescrever o que já existe); a tela
  é `pages/Questionario.tsx`. A marca mora no `localStorage` (`onemore:questionario`:
  `feito`, `pulado`, `existente` ou `refazer`).

---

## O que tem dentro

### Treino
- **10 programas prontos** — PPL 6x, PPL+Upper/Lower 5x, Upper/Lower 4x, Full Body 3x,
  PHUL, ABCDE, Arnold Split, 5x5 de força e um bloco de casa (cardio e core).
  Cada um explica **por que funciona** e **pra quem não serve**. Escolher aplica as
  rotinas prontas, com exercícios, séries e descanso já definidos
- **Minha semana**: cada dia da semana recebe uma rotina (ou descanso), com um toque
- **182 exercícios** no catálogo, em português, com passo a passo de execução e os
  erros mais comuns de cada um — barra, halter, máquina, Smith, cabo e peso corporal
- **Ilustração de execução em 177 dos 182**: dois quadros (início e fim do movimento)
  que alternam sozinhos, em SVG, **todos no mesmo estilo** (traço branco, figura realista;
  um teste impede de misturar outro) — 6 KB em média. Aparece grande na página do
  exercício e em miniatura no player, do lado de cada série. **Offline:** a instalação do
  app baixa só o código (~1,5 MB); os desenhos (~1,8 MB) não entram nela. Eles ficam guardados
  conforme aparecem na tela e, uns 8 segundos depois de abrir o app já instalado, o
  celular baixa o resto num momento ocioso (primeiro os das suas rotinas; nada em rede
  lenta nem com "economizar dados" ligado).
  `lib/ilustracoes.ts` decide o que baixar; `lib/aquecerIlustracoes.ts` faz o download;
  o cache se chama `ilustracoes` (`vite.config.ts`)
- **Bi-set e tri-set**: no editor da rotina, abra o exercício → *Bi-set e tri-set* →
  **Juntar com o próximo** (a ligação vale pra exercícios vizinhos; **Tirar do bloco** desfaz).
  No treino, ao marcar uma série o app leva direto ao outro exercício do bloco, **sem
  descanso**, e só descansa quando a rodada fecha — pelo maior descanso do bloco. A
  duração estimada da rotina já leva isso em conta. O campo (`ItemRotina.supersetId`)
  viaja nas semanas salvas e nos treinos mandados pelo treinador; a regra mora em
  `lib/superset.ts` (pura e testada)
- **Variações**: cada exercício sabe quais outros fazem o mesmo movimento em outro
  aparelho (supino com halter → na máquina, no Smith, com barra, flexão). Aparecem na
  página do exercício, e exercício criado por você entra escolhendo o movimento dele
- **Trocar no meio do treino**: aparelho ocupado? O botão de troca do lado de cada
  exercício mostra primeiro as variações do mesmo movimento, com a última carga que
  você usou em cada uma, depois os outros do mesmo músculo. As séries já feitas ficam
  registradas no exercício original; só as que faltam mudam
- Campo de **link de vídeo** por exercício — cola um YouTube e ele toca dentro do app
- Monta rotinas (Treino A/B/C…) com séries, repetições alvo, carga alvo e descanso.
  O seletor marca **vários exercícios de uma vez** (entram na ordem em que você tocou,
  com as séries e o descanso do último da rotina), e o que não está no catálogo dá pra
  criar ali mesmo
- Na ficha de cada exercício da rotina: **trocar o exercício** (variações primeiro)
  mantendo séries, reps, descanso e posição; descanso livre além dos atalhos; a carga da
  última vez do lado da carga alvo. Fechar a ficha salva — não precisa achar o botão
- Exercício criado por você pode ser **editado** depois (nome, músculo, aparelho,
  execução, erros comuns, vídeo)
- **Semanas salvas**: guarda a semana inteira — treinos, exercícios, séries e o dia de
  cada um — e restaura com um toque. Vai pra nuvem com a conta e sai em **arquivo**
  (`onemore-semana-*.json`), a cópia que sobrevive até a perder o celular. Abrir arquivo
  aceita também o backup completo (Configurações → Seus dados), tirando dele só o treino. Antes de aplicar
  um programa por cima ou de restaurar outra semana, o app tira uma cópia automática
  (ficam as 5 mais novas), então dá pra desfazer
- **Player de treino**: marca série por série, cronômetro de descanso automático
  com bipe e vibração, carga da última vez já preenchida. A tela fica acesa enquanto
  o treino está aberto — o celular não apaga no meio do descanso
- **Sugestão de carga** (progressão dupla): bateu o topo da faixa de repetições em
  todas as séries? O player sugere subir (barra e máquina +2,5 kg, halter +2 kg) e
  um toque aplica, já voltando as reps pro piso da faixa. No primeiro treino de um
  exercício, as repetições vêm preenchidas com o piso do alvo
- **Calculadora de anilhas** nos exercícios de barra: quais anilhas por lado pra
  chegar na carga, com barra de 20, 15 ou 10 kg — no player e na página do exercício
- **1RM estimado** (Epley, últimos 90 dias) na página do exercício, com as cargas de
  90/80/70/60%
- **Compartilhar treino**: no fim do treino e no histórico, manda o resumo em texto
  pelo menu do celular (ou copia, no PC)
- **Séries por músculo na semana**: em Treino > Semana, quantas séries cada músculo
  recebe na semana montada, com a faixa de referência de 10 a 20 — mostra o músculo
  esquecido e o afogado. Cada rotina mostra a duração estimada e, no editor, as
  séries por músculo daquele treino. O cartão tem dois jeitos de contar (a escolha
  fica no aparelho): **Só principal** (padrão: cada série vale pro músculo principal
  do exercício) e **Com secundários** (série inteira pro principal e **meia série**
  pra cada músculo secundário: 5 de rosca + 5 de remada = 7,5 de bíceps). A parte
  que vem dos secundários aparece mais clara na barra
- **Também trabalha**: os músculos secundários de cada exercício (tela do exercício
  e cartão acima). No exercício que você cria, o campo "Também trabalha" é opcional
- **Apagar não perde nada**: apagar um treino manda ele pros Arquivados (apagar de
  vez é de lá), e tirar um treino ou um exercício da rotina mostra **Desfazer**
- Detecta **recorde pessoal** na hora e avisa
- Séries de aquecimento não contam volume nem recorde
- Treino livre, sem rotina, adicionando exercício na hora

### Dieta
- **Gerador de cardápio**: monta as 6 refeições em cima das suas metas, com comida
  de mercado e porções realistas ("2 escumadeiras de arroz", "1 filé médio de frango")
- **~150 alimentos brasileiros** com macros por 100 g e **medidas caseiras**
  (colher de sopa, concha, fatia, unidade, scoop…) — dá pra registrar sem balança
- Diário por dia e por refeição, com navegação entre datas
- **Plano alimentar**: monta o cardápio padrão de cada refeição e lança tudo com um toque
- **Substituições**: toca num alimento e vê o que dá pra comer no lugar, com a porção
  já ajustada pra entregar o mesmo tanto do macro que importa — "não tenho aveia agora"
  vira "6 torradas integrais (48 g), mesmos 34 g de carbo"
- Refeição pode ser comida em pedaços: troca um item e o resto do plano continua ali,
  esperando o "comi o resto da refeição"
- **Lista de compras em PDF**: junta o cardápio inteiro num só lugar, agrupado por
  corredor de mercado, multiplicado pelos dias que você escolher (1 a 30) e com as
  trocas de cada item — dá pra marcar o que já tem em casa antes de imprimir
- Copiar o dia de ontem inteiro
- **Compartilhar o dia**: o diário em texto (refeições, itens, carbo de cada refeição,
  totais e água) pelo menu do celular — pra mandar pro nutricionista
- **Nada some sem volta**: tirar um alimento do diário, desfazer uma refeição, apagar
  uma glicemia, um item ou uma refeição do plano, uma dieta salva ou um alimento seu
  mostra **Desfazer**; tomar água também (tocou 500 em vez de 200? um toque volta)
- **Cópia automática do plano**: antes de gerar um cardápio, usar outra dieta ou
  aplicar uma pronta, o app guarda o plano atual em *Minhas dietas* (marcado como
  AUTOMÁTICA, ficam as 5 mais novas) — e o aviso tem **Desfazer**, que volta pra ele
- Calcula TMB (Mifflin-St Jeor) e gasto diário, e sugere kcal + macros pro seu objetivo
- Cadastro de alimentos próprios, com validação: se os macros não batem com as
  calorias que você digitou, ele avisa
- Controle de água

### Lembretes no celular
Em **Perfil > Lembretes**. O app monta uma agenda e avisa:

- **Água** de X em X horas dentro da sua janela do dia, dizendo quanto falta pra meta
- **Refeições** nos horários do plano alimentar, com a antecedência que você escolher
- **Treino** nos dias e horário que você marcar
- **Glicemia** nos horários que você cadastrar

Aviso que não faz mais sentido não sai: se você já bateu a meta de água, já lançou
aquela refeição, já treinou no dia ou já mediu a glicemia por perto do horário, ele
fica quieto.

Com o app **aberto**, o disparo é no minuto certo. Com o app **fechado**:

- **Com conta**: o servidor manda cada aviso na hora (Web Push) — no Android e no
  iPhone (iOS 16.4+, com o app instalado na Tela de Início). O aparelho manda a agenda
  dos próximos 3 dias pro servidor, de novo a cada mudança que importa (bebeu água,
  comeu, treinou, mudou o plano), e o servidor só entrega no horário. Na chegada, o
  service worker ainda confere se o aviso continua valendo
- **Sem conta**: quem acorda o app é o Android (Periodic Background Sync, só com o app
  instalado) — pode atrasar bastante, e no iPhone não existe

O aviso de água tem o botão **+250 ml**, que abre o app já registrando. O **Testar** da
tela de lembretes manda o aviso pelo servidor, então prova o caminho inteiro até o
celular.

### Diabetes tipo 1
O app é usado por quem conta carboidrato pra dosar insulina, então o carboidrato
não é "mais um macro":

- **Carboidrato em destaque** em cada refeição e em cada alimento, antes das calorias
- As substituições travam no **carboidrato** sempre que o alimento tem carbo pra valer:
  a troca mantém a dose, não a caloria
- O cardápio gerado mantém o **carboidrato parecido entre as refeições** (≈ 60 g cada,
  em vez de concentrar tudo no almoço) — dose previsível vale mais do que otimizar timing
- **Registro de glicemia** com contexto (jejum, pré-treino, pós-treino, hipo…), insulina
  aplicada e carboidrato da refeição, com histórico, gráfico e quanto ficou na faixa
- Liga e desliga em **Configurações → Saúde**

Quem tem **diabetes tipo 2** liga só o diário de glicemia (registro, gráfico e quanto
ficou na faixa); a dieta não muda sozinha. As duas opções não valem juntas.

O app **não** calcula dose de insulina, razão carbo/insulina nem fator de correção, e
não avalia se um valor está bom ou ruim. Ele anota e mostra. Dose é com o
endocrinologista — leve o plano de treino e o cardápio pra ele e pro nutricionista
antes de começar, porque superávit calórico muda a necessidade de insulina.

### Nível e XP
- XP por série (6), treino concluído (60), recorde (40), meta de proteína (30),
  dia de dieta na régua (50), água (15), peso registrado (15), glicemia medida (10,
  nas 4 primeiras do dia)
- **Streak** de dias ativos multiplica todo o XP — até 1,6× em 30 dias seguidos
- Curva de nível progressiva, 8 ranks: Ferro → Bronze → Prata → Ouro → Platina →
  Diamante → Mestre → Lenda. A **escada de ranks** (toque no card de nível da tela
  inicial, no rank do Perfil ou do Progresso) mostra onde você está, quantos níveis e
  XP faltam pro próximo e de onde vem o XP
- **58 conquistas** em 8 grupos (treinos, carga, sequência, recordes, hábitos,
  alimentação e água, variedade, níveis e ranks), com barra de progresso visível, as
  "mais perto de sair" em destaque e filtro de feitas e em andamento. Tem hábitos (treinar
  de madrugada ou à noite, 5 dias na mesma semana) e uma conquista secreta
- Conquista que paga bônus pode levar a um nível novo: a tela de level up aparece
  também nesse caso. Várias conquistas de uma vez entram numa fila, com "Pular as outras"
- **Missões diárias** na tela inicial: treinar, bater proteína, beber água, pesar,
  medir a glicemia
- Animação de level up e de conquista, com vibração

### Progresso
- **Esta semana**: treinos, séries, volume e dias com dieta, proteína e água na meta,
  contra o mesmo trecho da semana passada (quarta compara seg-qua com seg-qua), com
  seta de subiu/caiu e botão de compartilhar
- Volume levantado por semana
- Calendário de frequência dos últimos 28 dias
- Gráfico de peso corporal e medidas (peito, cintura, braço, coxa, quadril)
- Aba de glicemia: média, quantas ficaram na faixa, gráfico e histórico completo
- Evolução de carga por exercício, dentro da página de cada exercício
- Histórico completo de treinos

### Aparência
Em **Configurações → Aparência**:

- **Cor do tema**, em três modos:
  - **Fixa** — uma cor só, das 12 da paleta ou qualquer outra pelo seletor do celular
  - **Do treino do dia** — o app fica na cor da rotina marcada pra hoje na Minha semana
    (e na do treino em andamento, se você começar outro). Dia de descanso usa a cor fixa
  - **Uma por dia** — você escolhe a cor de cada dia da semana
- **Fundo**: tingido com a cor do tema, cinza neutro ou preto de verdade (tela OLED)
- **Seções**: cada uma com sua cor (Dieta verde, Progresso dourado…) ou tudo na cor do tema

A paleta inteira sai da cor escolhida (`lib/tema.ts`): fundo, cards, bordas e botões
mudam juntos, com a mesma luminosidade do roxo original — então o contraste não muda
de uma cor pra outra, e o roxo padrão continua idêntico. O tema fica no perfil, então
vai junto pros outros aparelhos da conta.

### Social

A quinta aba. Tudo aqui exige conta, e só funciona entre pessoas que se ligaram por um
**código de convite** (ou pelo link `#/social/adicionar?convite=…`).

- **Hub** — ranking da semana entre você e os amigos (treinos, XP, sequência) e a
  atividade recente. A conta sem amigos vê um convite pra adicionar, nunca uma tela
  vazia.
- **Adicionar amigo** — por código ou link; o código dá pra trocar ou desligar.
- **Perfil do amigo** — o **cartão**: nome, foto (miniatura), XP, sequência, dias que
  treinou, últimos treinos e maiores cargas. Dieta, peso, medidas, glicemia, saúde e
  e-mail **nunca** saem (o servidor descarta qualquer campo fora da lista).
- **Treino ao vivo** — "Online" / "Treinando Pernas · 23 min · 8/18". Quem está
  treinando publica uma foto do momento (rotina, exercícios, cargas, repetições) que só
  os amigos leem, e o amigo acompanha em tempo quase real. Dá pra desligar em
  **Configurações → Privacidade no social**. A presença mora na memória do servidor; só
  o "visto por último" vai pro banco (no máximo a cada 5 minutos).
- **Conversas** — entre amigos e entre treinador e aluno: texto (até 1000 caracteres),
  reação com emoji a um treino, "Bora treinar?" (uma por amigo por hora) e treino
  compartilhado. **Sem criptografia de ponta a ponta**: ficam no banco, em texto, por
  até **180 dias** (ou até desfazer a amizade / excluir a conta) — a política de
  privacidade diz isso.
- **Sino** (`#/notificacoes`) — mensagens não lidas e treinos/dietas que mandaram pra
  você. Com o app fechado, o push avisa de mensagem nova.
- **Equipe** — o treinador cria uma equipe e passa o código; o aluno entra e escolhe o
  que libera (treinos sempre; **medidas** e **dieta** só se ligar; glicemia nunca). O
  treinador lê direto do backup do aluno, sem escrever nada: o treino e a dieta que ele
  monta chegam como **envio**, e o aluno decide quando usar.

O "pulso" (`lib/pulso.ts`) é uma requisição só a cada 20 s (10 s com o Social aberto)
que avisa que você está online e traz de volta presença, versões dos cartões, envios e
mensagens que esperam. **Com o app em segundo plano não há consulta nenhuma**; erro de
rede é engolido e nunca atrapalha o treino.

### Navegação, conta e configurações

- **Cinco abas** — Início, Treino, Dieta, Progresso e Social. No celular são uma barra
  flutuante (pílula) com a cor da seção na aba acesa; no PC, uma barra lateral que
  também mostra Exercícios, Programas e Alimentos. Trocar de aba tem um esmaecer curto
  (`lib/transicao.ts`, só onde o navegador suporta e sem "menos movimento").
- **Avatar do topo** — abre o menu da conta: perfil, social, equipe, **Conta e
  segurança**, **Configurações**, lembretes, entrar/sair.
- **Perfil** — quem você é (nome, foto, nível, rank).
- **Conta e segurança** (`#/conta`) — e-mail e como a conta entra (senha e/ou Google),
  sincronização, trocar/criar senha, conectar/desconectar o Google, sair dos outros
  aparelhos, sair, excluir a conta.
- **Configurações** — Aparência, Lembretes, Metas de dieta, Saúde, Privacidade no
  social, **Seus dados** (exportar, importar, apagar), política de privacidade e Sobre
  (versão e créditos).
- **Voltar do celular** fecha a janela ou o menu aberto em vez de sair da tela
  (`components/useSobreposicao.ts` + `lib/pilhaVoltar.ts`).

---

## Conta e sincronização

O app funciona 100% offline. A conta serve pra ter backup e usar o mesmo perfil no
celular e no PC. Em **Conta e segurança** (menu do avatar) você cria a conta com
Google ou com e-mail e senha e toca em **Sincronizar agora**. Não há nada pra configurar: a API vem
junto com o site.

Como funciona por dentro: a senha é guardada com `scrypt` (nunca em texto puro), a
sessão é um token aleatório de 256 bits gravado no banco **só como SHA-256**, e ele
viaja num cookie `HttpOnly` — fora do alcance de qualquer script da página. Cada
conta só enxerga a própria linha da tabela `dados`.

### Entrar com o Google

O botão **Continuar com o Google** aparece na tela de entrada e em *Conta e segurança*
**só quando o servidor tem as credenciais** (`GET /api/config` responde `google: true`).
Sem elas o app funciona igual, só sem o botão.

Variáveis (nas Variáveis da Discloud e no `.env` local):

| Variável | O que é |
|---|---|
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth (Google Cloud Console → Credenciais) |
| `GOOGLE_CLIENT_SECRET` | segredo do mesmo cliente (nunca vai pro navegador) |
| `URL_PUBLICA` | `https://seu-dominio` em produção, `http://localhost:5173` no desenvolvimento |

URI de redirecionamento autorizada, no Google: `<URL_PUBLICA>/api/google/retorno`
(uma pra produção, outra pro `localhost`). Escopos: `openid email profile` — nada além.

Como funciona por dentro (tudo no servidor, `servidor/google.js`; o navegador não carrega
nenhum script do Google):

- **OAuth 2.0 com PKCE (S256) + OpenID Connect.** O `state`, o `nonce` e o verificador do PKCE ficam num cookie
  `onemore_google` (HttpOnly, 10 min, só em `/api/google`) e são conferidos na volta;
  o `redirect_uri` vem só de `URL_PUBLICA`, nunca do cabeçalho da requisição.
- O `id_token` vem direto do endpoint do Google por TLS e tem `iss`, `aud`, `azp`,
  `exp`, `nonce` e `email_verified` conferidos (`validarIdToken`).
- O `voltar` (pra onde o app retorna) só aceita `#/rota` — qualquer outra coisa vira
  `#/`, então não dá pra usar o login como redirecionador aberto.
- **Qual conta?** Primeiro pelo identificador do Google (`google_sub`); depois pelo
  e-mail (liga a uma conta que já existia); senão cria uma nova.
- **Proteção contra sequestro de conta.** Se a conta existente tem senha e o e-mail
  **nunca foi confirmado**, quem a criou pode não ser o dono do e-mail. Ao ligar o Google
  a ela, a senha é **removida** e as outras sessões e links de redefinição caem (o app
  avisa, e a pessoa cria outra senha em *Conta e segurança*). `email_verificado` vira
  verdadeiro quando o e-mail é provado: link de senha usado ou login com o Google.
- Conta **só do Google** não tem senha: o login por senha responde o mesmo erro genérico
  de qualquer senha errada (sem revelar nada), *Criar senha* não pede a atual, o Google só
  desconecta depois de existir uma senha, e *Excluir conta* pede o e-mail da conta.
- Nome e foto vêm **uma vez**: o servidor baixa a foto (só `https://*.googleusercontent.com`,
  até 200 KB, PNG/JPEG/WEBP conferidos pelos primeiros bytes, sem seguir redirecionamento)
  e guarda nome e foto 10 minutos na memória até o app buscar (`GET /api/google/perfil`).
  O app só preenche o que a pessoa ainda não tem no perfil.
- Voltando do Google, o app confere de quem são os dados do aparelho **antes** de
  sincronizar (a mesma tela de "aparelho com dados de outra conta" do login por e-mail).

**Testar sem credencial** (`servidor/google-falso.mjs`, um "Google" de mentira que só
escuta em `127.0.0.1` e só é aceito fora de produção):

```
node servidor/google-falso.mjs                       # porta 8098
GOOGLE_CLIENT_ID=teste GOOGLE_CLIENT_SECRET=teste \
GOOGLE_AUTH_URL=http://127.0.0.1:8098/auth GOOGLE_TOKEN_URL=http://127.0.0.1:8098/token \
node servidor.js --porta=8099                        # com DATABASE_URL de um Postgres de teste
curl -X POST 127.0.0.1:8098/persona -d '{"email":"bia@teste.dev","name":"Bia"}'
```

`npm run test:api` exercita o fluxo inteiro contra ele quando `ONEMORE_GOOGLE=http://127.0.0.1:8098`
(e `ONEMORE_DB` pra o caso do e-mail confirmado).

### Esqueci a senha (link por e-mail)

Como nos apps de verdade: em *Esqueci a senha* a pessoa digita o e-mail, recebe uma
mensagem do OneMore com um botão, e o botão abre o site direto na tela de **criar nova
senha** (`#/redefinir-senha?token=…`). Salvou, já está logada.

- O link vale **1 hora** e funciona **uma vez**; pedir outro invalida o anterior.
- No banco fica só o **SHA-256** do token (tabela `redefinicoes_senha`), como a sessão.
- A resposta é a mesma exista a conta ou não (ninguém descobre quem tem conta), e há
  freios por IP e por e-mail.
- Trocar a senha encerra as outras sessões e manda um aviso "sua senha foi alterada".
- O endereço do botão vem **só** de `URL_PUBLICA` (nunca do cabeçalho da requisição).

**Pra enviar e-mail precisa de um provedor** (o login com Google *não* envia e-mail — são
credenciais diferentes). Configure UM, nas Variáveis da Discloud (e no `.env` local):

| Provedor | Variáveis |
|---|---|
| **Resend** (recomendado) | `RESEND_API_KEY`, `EMAIL_REMETENTE` (ex.: `OneMore <nao-responda@seudominio.com>`) |
| **SMTP** (Gmail com senha de app, Brevo, Zoho…) | `SMTP_HOST`, `SMTP_PORTA` (465 ou 587), `SMTP_USUARIO`, `SMTP_SENHA`, `EMAIL_REMETENTE` |

E sempre `URL_PUBLICA=https://seu-dominio`. Sem provedor o app funciona normal; só o
*Esqueci a senha* responde "serviço indisponível". Os modelos dos e-mails (claro/escuro,
texto puro junto) estão em `servidor/modelos-email.js`. Em desenvolvimento,
`EMAIL_CAIXA=<pasta>` grava as mensagens em arquivos em vez de enviar.

### Sincronização

A sincronização **funde** os dois lados, registro por registro. Não existe mais
*enviar* nem *baixar* — só **Sincronizar agora**. Cada linha é decidida pelo próprio
carimbo de tempo, e o que você apagou continua apagado porque a remoção viaja como
*lápide* (ver `lib/fundir.ts`). Treinar no celular e sincronizar do PC não apaga o
treino de ninguém: era exatamente isso que o modelo antigo de sobrescrita fazia,
calado.

Na prática você não precisa tocar nesse botão: **o app se mantém sincronizado
sozinho**. Mexeu em algo aqui, ele publica poucos segundos depois; mudou em outro
aparelho, este busca em até ~10 segundos com a tela aberta. São três gatilhos, cada um
cobrindo um buraco diferente:

- **Gravou algo** — qualquer escrita no banco agenda a publicação. Sem isso, mexer no PC
  e continuar no PC não mandava nada pra lugar nenhum, porque só saía do aparelho ao
  trocar de aba
- **Consulta periódica** — com o app na tela, pergunta de 10 em 10 s se a nuvem mudou.
  A resposta tem algumas dezenas de bytes (`GET /api/dados/versao`, só o carimbo de
  tempo), e o estado inteiro só é baixado quando há mesmo o que baixar. Parado, o custo
  é praticamente zero
- **Voltar pro app e reconectar** — cobre o aparelho que estava fechado

Com o app **fechado** nada chega até você abrir: avisar app fechado exige servidor de
Web Push, que é outra obra.

Sincronizar deixou de ser pesado, e por isso deixou de ser bloqueado durante o treino:
a fusão diz quais tabelas mudaram e só essas são regravadas — no caso comum, nenhuma.
Antes ela reescrevia as 13 tabelas e recalculava tudo, o que não podia acontecer na tela
onde você anota série. O bloqueio antigo era pior do que parecia: valia enquanto
houvesse sessão aberta, então um treino abandonado pela metade desligava a
sincronização daquele aparelho para sempre, calado.

Erro de rede no caminho automático é engolido de propósito — quem está treinando não
precisa de um alerta na cara —, mas a última falha fica registrada e aparece em
**Conta e segurança**, embaixo de "Última vez".

**Aparelho compartilhado.** O app lembra de qual conta são os dados do aparelho, mesmo
depois de sair dela. Se outra conta entrar ali, nada sincroniza até a pessoa escolher:
**usar só a conta dela** (limpa o aparelho; os dados da outra conta continuam na nuvem
dela), **juntar tudo** (só se as duas contas forem suas) ou **cancelar e sair**. Sem
isso, entrar no celular de outra pessoa levava os treinos, a dieta, o peso e a glicemia
dela pra sua conta. Sair da conta sincroniza antes, pra não deixar a última mudança só
no aparelho.

Sem nuvem, **Configurações → Seus dados** gera um JSON com tudo, e **Restaurar backup**
traz de volta. A linha do backup mostra quando foi o último arquivo baixado naquele
aparelho ("há 12 dias", "você ainda não baixou nenhum").

---

## Publicar na Discloud

O `servidor.js` serve **o site e a API no mesmo processo e na mesma porta**. Isso é
de propósito: mesma origem significa zero CORS, zero mixed content e cookie de
sessão `HttpOnly` funcionando. Por isso o site **não** pode ir pra um host estático
puro (GitHub Pages, Netlify) — lá não existe `/api`, e o login quebraria.

1. Na Discloud, **Templates → PostgreSQL**, provisione e copie a connection string
2. Coloque ela na `DATABASE_URL` do `.env` e marque `PRODUCAO=1`
3. `npm run build:site` — o `site/` precisa estar pronto **antes** de empacotar
4. Suba o app (`discloud commit` ou pelo painel)

> **Duas armadilhas com o nome da pasta de build — as duas já derrubaram o site.**
>
> A primeira: a pasta compilada se chama `site/` e não `dist/` (`build.outDir` no
> `vite.config.ts`). A Discloud ignora o conteúdo de uma pasta chamada `dist/` no
> upload, assumindo que é artefato descartável — ela chegava vazia e o app respondia
> 500 em tudo.
>
> A segunda: o script se chama `build:site` e não `build`. A Discloud roda
> `npm run build --if-present` em todo deploy, e como o `vite build` esvazia a pasta
> de saída antes de compilar, ela apagava o `site/` recém-enviado — e o resultado da
> compilação dela não chega ao runtime, então sobrava uma pasta vazia. Sem um script
> chamado exatamente `build`, ela pula esse passo e o `site/` enviado fica intacto.
>
> Os dois 500 a Discloud mascara com a página de erro *dela*, com status 200. Não
> renomeie nem a pasta nem o script de volta.

O `.env` **não** sobe: a senha do banco fica em **Variáveis**, no painel do app.
E não coloque `PORT` lá: `TYPE=site` espera a 8080, e um valor errado derruba o
site. Pra rodar local noutra porta existe o `npm run servidor:local`.

O app precisa de **Rede Privada (VLAN)** ligada em Configurações — o Postgres da
Discloud não é exposto à internet e só aceita conexão de apps do mesmo cluster.

**Variáveis do painel (Discloud → Variáveis).** Só `DATABASE_URL` e `PRODUCAO=1` são
obrigatórias; o resto liga recursos:

| Variável | Pra quê |
|---|---|
| `DATABASE_URL`, `PRODUCAO=1` | banco e modo produção (cookie `Secure`, HSTS, sem atalhos de teste) |
| `URL_PUBLICA` | `https://seu-dominio`, sem barra no fim. **Obrigatória** pro Google e pros e-mails: é dela que saem o retorno do Google e o botão do e-mail. Também é ela que dá o endereço absoluto da imagem da prévia do link (o cartão que o WhatsApp e o Telegram mostram ao colar o link do app, `og-image.png`); sem ela a prévia sai sem imagem |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ligam o "Continuar com o Google" (ver *Entrar com o Google*) |
| `RESEND_API_KEY` **ou** `SMTP_*`, e `EMAIL_REMETENTE` | enviam o e-mail de redefinir senha (ver *Esqueci a senha*) |
| `VAPID_PUBLICA`, `VAPID_PRIVADA`, `VAPID_CONTATO` | opcionais: fixam as chaves do push |

Sem o Google e sem e-mail o app funciona inteiro; só some o botão do Google e o
*Esqueci a senha* responde "serviço indisponível".

As tabelas são criadas sozinhas na primeira subida (`create table if not exists`),
então não há passo manual de migração.

O push dos lembretes também não tem passo manual: as chaves VAPID são geradas na
primeira subida e ficam guardadas no banco (tabela `config`) — trocar de chave
invalidaria a inscrição de todo celular, por isso elas não mudam a cada reinício. Se
quiser fixar as suas, ponha `VAPID_PUBLICA` e `VAPID_PRIVADA` nas Variáveis (gere com
`npx web-push generate-vapid-keys`). `VAPID_CONTATO` (um `mailto:` seu) é opcional; o
serviço de push da Apple exige um contato, e sem a variável vai um genérico.

O servidor comprime o site (brotli/gzip) e guarda os arquivos em memória: o JS do app
chega no celular com ~180 KB em vez de ~730 KB.

**Atualização do app (quem já instalou).** Subir um zip novo basta: o app instalado
baixa a versão nova em segundo plano e, ao detectar, recarrega sozinho quando é seguro
(logo ao abrir ou ao voltar pro app). No meio de um treino, de uma edição ou com um
campo de texto em foco, ele **não** recarrega: mostra "Nova versão pronta" e espera o
toque em *Atualizar*. A regra está em `src/lib/atualizacaoRegra.ts`. Na primeira abertura
depois de um deploy, o celular ainda pode mostrar a versão antiga uma vez (é ela que
baixa a nova); na seguinte já vem a nova.

**Erros em produção.** Quando o app dá erro na mão de alguém (erro de tela, erro solto
ou promessa rejeitada sem tratamento), ele manda um relato pro servidor
(`POST /api/erro`, `lib/erros.ts`) e o servidor escreve **uma linha** no log:

```
[erro-app] {"mensagem":"...","pilha":"...","origem":"tela","rota":"#/treinos","versao":"2026-12-08T13:07:44.492Z"}
```

Veja no log da Discloud (painel do app → *Logs*, ou `discloud logs` na CLI) e filtre
por `[erro-app]`. `origem` diz de onde veio (`tela` = erro de renderização contido pela
tela de "Algo deu errado", `janela` = erro solto, `promessa` = promessa rejeitada),
`rota` é a tela (sem query e com ids trocados por `:id`) e `versao` é a data do build,
pra saber se o erro é da versão que você acabou de subir. A pilha aponta pro arquivo
minificado do build; abra o `site/assets/*.js` da mesma versão pra achar a linha.

Funciona mesmo sem banco e sem login, não guarda nada além do log, e tem freio: o mesmo
erro vale uma vez por abertura do app, no máximo 5 relatos por abertura, 20 por hora por
IP e 300 por hora no servidor todo (acima disso é descartado em silêncio). Não vão
treinos, dieta, nome nem e-mail (e-mail que apareça no texto do erro é mascarado); a
política de privacidade conta isso. Ruído que não é bug (rede caindo, versão velha pedindo
um pedaço que não existe mais, service worker que o navegador não deixa registrar) é
filtrado no app.

---

## Como o código está organizado

```
src/
  db/
    types.ts            tipos do domínio
    index.ts            Dexie (IndexedDB) + helpers de data
    seedExercicios.ts   catálogo de exercícios
    catalogoExercicios.ts  nomes, cores e equipamentos (o que as telas usam; fica fora do seed de propósito:
                        o seed é um pedaço à parte, baixado só quando precisa — ver vite.config.ts)
    imagensExercicios.ts  exercício -> arquivo da ilustração em public/exercicios/
    variacoes.ts        famílias de variação (mesmo movimento, outro aparelho)
    seedAlimentos.ts    catálogo de alimentos
    categoriasAlimento.ts  categorias dos alimentos (mesma razão)
    programas.ts        biblioteca de programas de treino
    seed.ts             catálogos na 1ª execução, atualiza sem apagar o que é seu (não cria treino nem dieta: isso é do questionário)
    migrar.ts           traz os dados do nome antigo (Forja); removível depois
  lib/
    xp.ts               darXP, streak e o que lê o banco (checarConquistas, coletarStats)
    nivel.ts            curva de nível e ranks (pura, testada)
    conquistas.ts       catálogo de conquistas e as contas em cima dele (puro, testado)
    acoes.ts            só reexporta os quatro abaixo (o app importa tudo daqui)
    acoesTreino.ts, acoesDieta.ts, acoesRotinas.ts, acoesGlicemia.ts   iniciar/concluir treino, registrar comida, água, peso, rotinas e semanas, glicemia
    gerarPlano.ts       monta o cardápio a partir das metas
    nutricao.ts         macros, TMB, sugestão de metas
    sync.ts             backup JSON + cliente da API de conta/nuvem (fusão registro a registro)
    questionario.ts, aplicarQuestionario.ts   o questionário da primeira abertura: regras puras e o que grava no banco
    superset.ts         bi-set/tri-set: quais exercícios formam bloco, juntar/separar, pra onde vai depois de cada série (puro, testado)
    ilustracoes.ts, aquecerIlustracoes.ts   baixa os desenhos de execução em segundo plano pra funcionarem offline
    erros.ts            relato de erro de produção (janela, promessa, tela) -> POST /api/erro; puro e testado
    google.ts           cliente do login com Google (googleRetorno.ts = a parte pura, testada)
    linkSenha.ts        o link de redefinir senha que chega por e-mail
    pulso.ts            o "pulso": presença, versões dos cartões, mensagens (20 s, só com o app na tela)
    cartao.ts, ranking.ts, aoVivo.ts, conversa.ts   o social: cartão do amigo, ranking, treino ao vivo, conversas
    amigos.ts, equipe.ts, envios.ts, mensagens.ts   clientes da API social
    lembretes.ts        agenda de lembretes, disparo com o app aberto, agenda do push
    push.ts             inscrição deste aparelho no Web Push do servidor
    pilhaVoltar.ts      regra do Voltar do celular com janela aberta (a parte pura)
    transicao.ts        esmaecer ao trocar de aba (View Transitions)
    layout.ts           quais telas têm abas/barra lateral e a que aba cada uma pertence
    instalar.ts         botão "Instalar o app" (Android) e detecção de iPhone
    tema.ts             paleta de cor do tema, calculada de uma cor só (OKLCH)
    format.ts           formatação pt-BR
  components/           UI compartilhada, gráficos SVG, seletores
    ui.tsx              Card, Btn, Campo, Sheet, Confirmar... (diálogos com foco preso e Esc)
    Menu.tsx, ListaItem.tsx, Avatar.tsx, Esqueleto.tsx, Navegacao.tsx   o design system novo
    BotaoGoogle.tsx, VoltaDoGoogle.tsx   o login com Google
    useSobreposicao.ts  Voltar do celular fecha a janela aberta
    Icone.tsx           todos os ícones do app, em SVG de traço (sem emoji)
  pages/                uma tela por arquivo
  state/                hooks do Dexie, conta, social, presença, feedback (toast/level up)
servidor/               a API (Node puro, sem framework) + testes
  api.js                a lista de rotas (no cabeçalho), o despacho (`tratarApi`: CSRF, banco fora do ar, log) e o relato de erro
  http.js, freios.js    o que toda rota usa (responder, ler o corpo com teto, exigir login) e os freios (força bruta, convite, escritas)
  rotas-conta.js        conta, sessão, senha, e-mail de redefinição e login com o Google
  rotas-dados.js        o backup da conta e os avisos push
  rotas-social.js       amigos, convites, presença, treino ao vivo e conversas
  rotas-equipe.js       envios, equipe do personal e prescrição
  auth.js, banco.js     contas, sessões, redefinição de senha; esquema do Postgres
  google.js             OAuth 2.0 + OpenID Connect com PKCE (google-falso.mjs = um Google de mentira pros testes)
  amigos.js, social.js, mensagens.js, equipe.js   cartões, presença/ao vivo, conversas, equipe e envios
  correio.js, smtp.js, modelos-email.js           envio de e-mail (Resend ou SMTP) e os modelos
  push.js, seguranca.js, env.js                   Web Push, cabeçalhos HTTP, leitura do .env
  erros.js              valida e encolhe o relato de erro que o app manda (vira uma linha `[erro-app]` no log)
  pagina.js             põe `URL_PUBLICA` na prévia do link (og:image, og:url) ao servir o index.html
  api.e2e.mjs           teste de ponta a ponta contra um servidor e Postgres de teste (npm run test:api)
testes/
  telas.e2e.mjs         as telas num Chrome de verdade: primeiro acesso, todas as rotas, treino com bi-set (npm run test:telas)
scripts/
  otimizar-svg.mjs      enxuga uma ilustração de exercício nova (ver "Créditos das ilustrações")
```

Toda concessão de XP passa por `darXP()` em `lib/xp.ts` — é o único lugar que mexe no
XP, no streak e nas conquistas.

### Mudar as regras de XP
`src/lib/xp.ts`: a constante `XP` tem os valores. `src/lib/nivel.ts`: `xpDoNivel()` tem a
curva e `RANKS` a escada. `src/lib/conquistas.ts`: `CONQUISTAS` tem a lista — o `id` de uma
conquista nunca muda (ele viaja no XP já pago), e o nome não leva vírgula nem repete.

### Mudar o cardápio gerado
`src/lib/gerarPlano.ts`: a constante `MODELO` define as refeições, os alimentos de
cada uma e a fatia de carboidrato que cada refeição carrega. O comentário no topo
explica a ordem de cálculo — ela não é óbvia e mexer nela quebra o total de calorias.

### Adicionar um programa de treino
`src/db/programas.ts`. Cada programa tem `porque` e `cuidado`, que é o que aparece
na tela pra ajudar a escolher.

### Créditos das ilustrações
As figuras de execução são de **Bryl Lim**
([workout-guide](https://github.com/bryllim/workout-guide)), derivadas do
**Everkinetic**, sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Ficam em `public/exercicios/<slug>-1.svg` e `-2.svg`. Exercícios que compartilham o
mesmo movimento apontam pro mesmo arquivo, então nada duplica; onde a fonte não tem o
movimento exato o id aponta pro mais parecido (rosca de punho no cabo usa a de punho com
halter). Quando o desenho mais parecido mostraria um movimento diferente, o exercício
fica sem ilustração de propósito — pullover, snatch, pronação/supinação do antebraço,
rotação externa no cabo e flexora em pé —, porque um desenho que ensina o movimento
errado é pior que nenhum. A espessura do traço varia de um quadro pro outro em vários
pares (vem do próprio Everkinetic; não dá pra uniformizar sem redesenhar).
Não há mais bonecos de palito: o app já misturou os dois estilos e ficava feio, então
todo o catálogo é do Everkinetic e o teste de `esquema.test.mjs` recusa qualquer SVG
que não seja um único `<path>` branco preenchido.

**Trazer uma figura nova** (do `workout-guide`, `assets/<slug>/frame-N.svg`):
`node scripts/otimizar-svg.mjs frame-1.svg public/exercicios/<slug>-1.svg` (e o `-2`).
O original tem 15–100 KB; o script arredonda pra inteiros, usa coordenadas relativas,
troca curva reta por reta e descarta manchinhas de poucos px — fica em 4–25 KB sem
diferença visível (as com máquina de cabo são as maiores). Depois é só apontar o id em
`db/imagensExercicios.ts`. Cuidado: alguns quadros da fonte vêm quebrados (o 2 do
`pallof-press` é só pontilhado) — olhe antes de escolher o par.
O crédito aparece em **Configurações → Sobre o OneMore** — a licença exige.

### Adicionar exercícios ou alimentos ao catálogo
Edita `seedExercicios.ts` / `seedAlimentos.ts` e sobe o `VERSAO_SEED` em `seed.ts`.
Exercício novo também entra numa família em `db/variacoes.ts` — o `variacoes.test.mjs`
falha se ficar de fora (ou se o id não bater com o nome) — e, se houver desenho do
mesmo movimento, no mapa de `imagensExercicios.ts`.
O seed preserva o que você personalizou (vídeo, favorito) e nunca toca no que você criou.
Pra itens pontuais, dá pra criar direto pelo app.

**Músculos secundários** (6ª coluna de cada linha do `seedExercicios.ts`, separados por
vírgula). Cada um vale **meia série** no cartão "Séries por músculo" (`PESO_SECUNDARIO` em
`lib/treino.ts`). O peso vem do melhor ajuste na meta-regressão de Pelland et al. (*Sports
Medicine*, 2026: série direta + 0,5 × série indireta), que os próprios autores tratam como
heurística. Regra do catálogo: só entra o músculo que **trabalha de verdade** no movimento
(o remador usa o bíceps, o supino usa o tríceps e o deltoide anterior), nunca o que só
estabiliza ou segura a barra (lombar na remada, abdômen na flexão, antebraço na rosca
reta). Sem respaldo, o músculo fica de fora: subestimar é mais seguro que inflar. Cardio e
corpo inteiro não são músculo. O `db/musculos.test.mjs` trava essas regras e alguns casos
conhecidos (agachamento sem posterior de coxa, por exemplo, que não cresce com ele).
O levantamento terra tem **Posterior** como principal (e não Costas): quem o usava como
exercício de costas vê Costas cair e Posterior subir no cartão. O grupo Ombro junta as três
cabeças, então o supino conta pro Ombro mesmo trabalhando só a da frente (a tela avisa).
