# Arquitetura

[← Documentação](README.md)

Como o OneMore é montado: o que roda onde, onde cada coisa mora e por que o código é
organizado assim.

## Visão geral

```
 ┌──────────────────────────── celular / PC ────────────────────────────┐
 │  PWA (React 19 + Tailwind 4)          service worker (vite-plugin-pwa)│
 │     │                                   │  cache do app, ilustrações, │
 │     ▼                                   │  avisos push                │
 │  IndexedDB (Dexie)  ← fonte da verdade  │                             │
 └─────┼───────────────────────────────────┼─────────────────────────────┘
       │ fusão registro a registro         │ Web Push
       ▼                                   ▲
 ┌─────────────────── servidor.js (Node puro, sem framework) ────────────┐
 │  serve site/ comprimido  +  API em /api/*   (mesma origem, mesma porta)│
 └─────────────────────────────────┬─────────────────────────────────────┘
                                   ▼
                              PostgreSQL
```

### Princípios

1. **Offline-first.** O IndexedDB do aparelho é a fonte da verdade e o app funciona inteiro
   sem internet. A conta é **backup e continuidade** entre aparelhos, não pré-requisito.
2. **Site e API na mesma origem.** Zero CORS, zero mixed content, cookie de sessão
   `HttpOnly`. Por isso o servidor serve as duas coisas. Ver [Publicar](publicar.md).
3. **Sincronizar é fundir, não sobrescrever.** Cada registro tem carimbo de tempo, e o que
   foi apagado viaja como lápide. Ver [Conta e sincronização](conta-e-sincronizacao.md).
4. **Lógica pura separada de efeito.** Regra de negócio fica em módulos puros (sem Dexie, sem
   rede, sem React) que o `node --test` importa direto. Os efeitos (gravar, chamar a API)
   ficam em módulos finos por cima.
5. **Nada some sem volta.** Apagar manda pros Arquivados ou mostra **Desfazer**, e as
   operações grandes (aplicar programa, trocar dieta) tiram uma cópia automática antes.
   (A regra tem origem concreta: um bug de sincronização já fez treinos sumirem. Ver o
   [histórico](historico.md).)
6. **Mostra, não julga.** Em saúde e dieta o app anota e mostra; não prescreve, não calcula
   dose, não chama ninguém de "furou".
7. **Um estilo só nas ilustrações.** Ver [Catálogos](catalogos.md#ilustrações).

### Stack

| Camada | Tecnologia |
|---|---|
| Interface | React 19, React Router 7 (`HashRouter`), Tailwind 4 |
| Dados no aparelho | Dexie 4 (IndexedDB), `dexie-react-hooks`, Zustand |
| Build e PWA | Vite 8, `vite-plugin-pwa`, TypeScript 6 |
| Servidor | Node 24, `http` puro, `pg` (Postgres), `web-push` |
| Qualidade | `oxlint`, `node --test`, Chrome headless via CDP (telas), GitHub Actions |

## Mapa de pastas

```
.
├── README.md             vitrine do projeto
├── LICENSE               licença do código (MIT); as ilustrações têm a delas
├── docs/                 documentação (este índice: docs/README.md)
├── src/                  o app (PWA)
├── servidor.js           ponto de entrada do servidor (site + API)
├── servidor/             a API e tudo que ela usa
├── testes/               testes de ponta a ponta (telas e API) e o "Google de mentira"
├── scripts/              ferramentas de apoio (otimizar ilustração SVG)
├── public/               arquivos estáticos (ícones, ilustrações dos exercícios, service worker dos lembretes)
├── index.html            casca do app e meta tags da prévia do link
├── vite.config.ts        build, PWA, proxy do dev, divisão em pedaços
├── discloud.config       configuração do app na Discloud
├── .discloudignore       o que fica de fora do pacote
├── .env.example          todas as variáveis de ambiente, comentadas
└── .github/workflows/    CI
```

`site/` (saída do build), `node_modules/` e `OneMore.zip` são gerados e ficam fora do git.

## `src/` por domínio

### `src/db/`: dados e catálogos

| Arquivo | O quê |
|---|---|
| `types.ts` | os tipos do domínio |
| `index.ts` | o banco Dexie (`onemore`, versão 12), helpers de data e o aviso de escrita que dispara a sincronização |
| `seed.ts`, `migrar.ts` | catálogos na abertura (sem apagar o que é seu); `migrar` traz dados do nome antigo (Forja) |
| `seedExercicios.ts`, `catalogoExercicios.ts`, `imagensExercicios.ts`, `videosExercicios.ts`, `variacoes.ts` | exercícios, ilustrações, vídeos e famílias de variação |
| `programas.ts` | os 11 programas de treino |
| `seedAlimentos.ts`, `categoriasAlimento.ts`, `apelidos.ts`, `marcadores.ts` | alimentos, categorias, apelidos de busca e marcadores de restrição |
| `refeicoesModelo.ts`, `dietasProntas.ts` | as 36 refeições-modelo e as 2 dietas prontas |
| `melhores.ts` | recordes por exercício (derivado, recalculado) |

Detalhes e como mexer: [Catálogos](catalogos.md).

### `src/lib/`: regras e clientes

São 76 módulos e 42 testes, em **dez subpastas por domínio**. O teste de cada módulo mora ao
lado dele (`xp/nivel.ts` e `xp/nivel.test.mjs`). Módulo novo entra na pasta do seu assunto;
pasta nova só se for um assunto novo. Quem importa usa o caminho com a pasta
(`../lib/xp/xp`, ou `./xp.ts` entre vizinhos).

| Pasta | Módulos |
|---|---|
| `xp/` | XP, nível, conquistas: `xp` (único lugar que concede XP: `darXP()`), `nivel` (curva e ranks), `conquistas` (catálogo e contas), `resumo` (semana contra semana), `progressao` |
| `acoes/` | ações no banco: `acoes` (só reexporta; o resto do app importa dele), `acoesTreino`, `acoesDieta`, `acoesRotinas`, `acoesGlicemia` |
| `treino/` | `treino` (séries por músculo, duração, `PESO_SECUNDARIO`), `superset`, `semana` (semanas salvas e exercício compartilhado), `arrastarDia`, `atalhos`, `ilustracoes`, `aquecerIlustracoes` |
| `dieta/` | `gerarPlano`, `escalar`, `nutricao` (TMB, macros), `balanco`, `objetivo`, `tendencia`, `semanaDieta`, `opcoes`, `sugestoes`, `pratos`, `dietas`, `compras`, `restricoes`, `substituicoes` |
| `saude/` | `saude`, `glicemia`, `medidas` (faixas plausíveis, só barram erro de digitação) |
| `sync/` | sincronização e conta: `sync` (backup e cliente), `fundir` (regra de fusão), `textoSync`, `google`, `googleRetorno`, `linkSenha`, `privacidade` |
| `onboarding/` | primeira abertura: `questionario` (regras puras), `aplicarQuestionario` (grava), `convites` (recados da Home) |
| `social/` | `pulso`, `cartao`, `ranking`, `aoVivo`, `conversa`, `amigos`, `equipe`, `envios`, `mensagens`, `pacotes`, `painel`, `avisos`, `pessoa` |
| `lembretes/` | `lembretes`, `push` |
| `app/` | aparência, layout e PWA: `tema`, `secoes`, `layout`, `telas` (cada tela é um pedaço do JS), `telaLarga`, `ponteiro`, `pilhaVoltar`, `useRedefinirQuando`, `atualizacao`, `atualizacaoRegra`, `instalar`, `erros`, `som`, `imagem`, `arquivo`, `format`, `datas` (contas de dia "AAAA-MM-DD", sem Dexie); o `pwaApi.test.mjs` confere o `vite.config.ts` (o service worker não responde `/api/` com o `index.html`) |

### `src/components/`

UI compartilhada (66 arquivos). O **design system** é pequeno: `ui.tsx` (Card, Btn, Campo,
Sheet, Confirmar, com foco preso e Esc), `Menu`, `ListaItem`, `Avatar`, `Esqueleto`,
`Navegacao`, `Segmentado`, `Icone` (todos os ícones, em SVG de traço). Os demais são
blocos de tela (gráficos SVG, seletores, sheets, cartões).

### `src/pages/`

Uma tela por arquivo (37). Cada tela, exceto a Início e a Entrada, é um pedaço separado do
JS, carregado sob demanda (`src/lib/app/telas.ts`).

### `src/state/`

Hooks do Dexie e estado de interface: `dados` (consultas), `hooks`, `conta`, `social`,
`presenca`, `aoVivo`, `acompanhamento`, `ui` (toast, level up).

## Rotas do app

O roteador é um `HashRouter` (`#/…`), então o servidor não precisa conhecer nenhuma rota
do app. Definidas em `src/App.tsx`:

| Área | Rotas |
|---|---|
| Início | `/` |
| Treino | `/treinos`, `/treinos/programas`, `/treinos/:id`, `/sessao/:id`, `/historico/:id` |
| Exercícios | `/exercicios`, `/exercicios/:id` |
| Dieta | `/dieta`, `/dieta/plano`, `/dieta/objetivo`, `/dieta/imprimir`, `/dieta/compras/imprimir`, `/alimentos` |
| Saúde | `/diario`, `/diario/imprimir` (só com o diário de glicemia ligado) |
| Progresso | `/progresso` |
| Perfil e conta | `/perfil`, `/perfil/editar`, `/conta`, `/configuracoes`, `/configuracoes/dados`, `/configuracoes/privacidade-social`, `/lembretes`, `/privacidade` |
| Social | `/social`, `/social/adicionar`, `/social/amigo`, `/social/ao-vivo`, `/social/conversa`, `/notificacoes`, `/amigos` (redireciona) |
| Equipe | `/equipe`, `/equipe/aluno/:id`, `/equipe/aluno/:id/treino`, `/equipe/aluno/:id/dieta` |

Qualquer caminho desconhecido volta pra `/`. Duas coisas **não** são rotas do roteador e
ficam em estado no `App.tsx`: a **Entrada** (a porta de entrada da primeira abertura) e o
link `#/redefinir-senha?token=…` do e-mail, que passa na frente de tudo (o `HashRouter` não
conhece essa rota e a trocaria pelo início). O retorno do Google (`/?entrou=google#/…`)
também é tratado ali, pela `VoltaDoGoogle`.

## Dados no aparelho (Dexie)

Banco `onemore`, **versão 12**. Tabelas:

| Tabela | O que guarda | Sincroniza? |
|---|---|---|
| `exercicios`, `alimentos` | catálogos + o que a pessoa criou | sim |
| `rotinas`, `sessoes`, `semanas` | treinos, treinos feitos, semanas salvas | sim |
| `planos`, `dietas`, `dieta`, `marcasDieta`, `agua` | plano alimentar, dietas salvas, diário, marcas do dia, água | sim |
| `corpo`, `glicemia` | peso e medidas, glicemia | sim |
| `xp`, `perfil` | eventos de XP e o perfil | sim |
| `apagados` | lápides (o que foi apagado) | sim |
| `lembretes`, `melhores` | **derivadas** (agenda e recordes), recalculadas | **não** |

O Dexie avisa toda gravação em tabela sincronizada (`escutarEscrita`, em `index.ts`): é o
que agenda a publicação automática, sem ninguém precisar marcar "sujo" à mão.

Regras de ouro ao mexer no schema:

- Versão nova do Dexie **soma**; nunca edite uma versão antiga.
- Tabela nova que a pessoa cria precisa entrar na lista do `src/lib/sync/sync.ts` (o
  `esquema.test.mjs` confere que toda tabela citada no sync existe no banco).
- Índices e chaves de ícone **sem acento** (o teste recusa).

## Servidor

`servidor.js` é o ponto de entrada (carrega o `.env`, conecta no banco com retentativa,
serve `site/` comprimido e despacha `/api/*`). O resto está em `servidor/`:

| Arquivo | O quê |
|---|---|
| `api.js` | a **lista de rotas** (no cabeçalho), o despacho (`tratarApi`: CSRF, banco fora do ar, log) e o relato de erro |
| `http.js`, `freios.js` | o que toda rota usa (responder, ler o corpo com teto, exigir login) e os freios (força bruta, convite, escritas) |
| `rotas-conta.js` | conta, sessão, senha, e-mail de redefinição, Google |
| `rotas-dados.js` | backup da conta e avisos push |
| `rotas-social.js` | amigos, convites, presença, treino ao vivo, conversas |
| `rotas-equipe.js` | envios, equipe do treinador, prescrição |
| `auth.js`, `banco.js` | contas, sessões, redefinição de senha; esquema do Postgres |
| `google.js` | OAuth 2.0 + OpenID Connect com PKCE |
| `amigos.js`, `social.js`, `mensagens.js`, `equipe.js` | cartões, presença, conversas, equipe e envios |
| `correio.js`, `smtp.js`, `email.js`, `modelos-email.js` | envio de e-mail (Resend ou SMTP) e os modelos |
| `push.js`, `seguranca.js`, `env.js`, `erros.js`, `pagina.js` | Web Push, cabeçalhos HTTP, leitura do `.env`, relato de erro, prévia do link |

A **lista completa de rotas** da API está no cabeçalho de `servidor/api.js`.

### Tabelas do Postgres

Criadas sozinhas na primeira subida (`create table if not exists`, em `servidor/banco.js`):

`usuarios`, `redefinicoes_senha`, `sessoes`, `dados` (uma linha por conta: o backup),
`config` (chaves VAPID), `push_inscricoes`, `push_avisos`, `convites`, `amizades`,
`cartoes`, `equipes`, `equipe_membros`, `envios`, `presenca`, `mensagens`.

## Tipos e importações

- O `tsc -b` confere tipos (`tsconfig.app.json` pro app, `tsconfig.node.json` pro Vite).
- Os testes (`node --test`) importam `.ts` direto (type stripping do Node 24). Por isso
  módulos de `lib/` que os testes importam usam **extensão `.ts` explícita** nos imports
  vizinhos.
- Lint: `oxlint`, **zero avisos**.

## Onde cada coisa é testada

Ver [Desenvolvimento → Testes](desenvolvimento.md#testes).
