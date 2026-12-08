# Desenvolvimento

[← Documentação](README.md)

Como rodar, testar e mexer no OneMore sem estragar nada.

## Requisitos

- **Node 24 ou mais novo** (`engines` no `package.json`). Os testes importam `.ts` direto,
  o que depende do *type stripping* do Node 24.
- **Docker** (opcional): só pra subir um Postgres descartável quando for mexer na API.
- **Chrome, Chromium ou Edge** instalado: o `test:telas` abre um de verdade.

## Rodando

```powershell
npm install
```

```powershell
npm run dev
```

Abre em `http://localhost:5173`. Isso basta pra mexer em **treino, dieta e telas**: tudo
funciona offline, sem servidor.

Pra testar no celular, na mesma rede Wi-Fi:

```powershell
npm run dev -- --host
```

O terminal mostra um endereço tipo `http://192.168.0.10:5173`: abra esse no celular.

### Com a API e o Postgres (conta e sincronização)

Pra mexer em **conta, sincronização, social ou lembretes** você precisa da API e de um
Postgres. Suba um banco descartável:

```powershell
docker run -d --name onemore-pg -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=onemore -p 127.0.0.1:55432:5432 postgres:16-alpine
```

Copie o `.env.example` pra `.env`, aponte a `DATABASE_URL` pro banco acima
(`postgres://postgres:teste@127.0.0.1:55432/onemore`) e deixe `PRODUCAO` vazio. Num segundo
terminal:

```powershell
npm run servidor:local
```

O servidor sobe na **8099** e o Vite já repassa `/api` pra ela (`API_PORT` muda a porta do
proxy), então o navegador vê os dois na mesma origem, igual em produção. Quando terminar:

```powershell
docker rm -f onemore-pg
```

> **Atenção com o `.env`.** Ele pode estar apontando pro banco de **produção**. Nunca rode
> o servidor real com ele pra testar. Pra testes que sobem o servidor, rode a partir de uma
> **pasta vazia** (o `process.loadEnvFile()` não acha nenhum `.env`) com a `DATABASE_URL` do
> banco descartável no ambiente, e **sempre** remova o container depois. Nunca mexa em
> containers que não são seus.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento (Vite, porta 5173, sem service worker) |
| `npm run build:site` | `tsc -b` + `vite build`; gera o `site/` que vai pra produção |
| `npm run preview` | serve o `site/` compilado (porta 4173) |
| `npm run servidor:local` | o servidor (site + API) na porta 8099 |
| `npm run servidor` | o servidor na porta 8080 (a que a Discloud usa) |
| `npm run lint` | `oxlint` (precisa ficar com **zero** avisos) |
| `npm test` | todos os testes unitários (62 arquivos, sem banco) |
| `npm run test:telas` | as telas num Chrome de verdade, no site compilado |
| `npm run test:api` | segurança da API de ponta a ponta (precisa do servidor + Postgres) |

> O script que gera o site se chama **`build:site`** e não `build` **de propósito**. Ver
> [Publicar](publicar.md#as-duas-armadilhas-do-nome-da-pasta-de-build).

## Testes

### Unitários (`npm test`)

`node --test` sobre `src/**/*.test.mjs`, `servidor/**/*.test.mjs` e
`scripts/**/*.test.mjs`. São **762 testes em 62 arquivos**, e rodam em segundos, sem banco.
Cobrem a lógica pura (fusão, XP, semana, dieta, restrições, validação da API, e-mail,
catálogos).

Quatro testes de catálogo valem atenção, porque travam regras do projeto:

| Teste | O que trava |
|---|---|
| `src/db/esquema.test.mjs` | índices e chaves sem acento; toda tabela do sync existe; toda ilustração existe e segue **um estilo só** |
| `src/db/variacoes.test.mjs` | todo exercício está numa família de variação |
| `src/db/musculos.test.mjs` | regras dos músculos secundários |
| `src/db/marcadores.test.mjs` | todo marcador aponta pra um alimento que existe |

### Telas (`npm run test:telas`)

```powershell
npm run build:site
```

```powershell
npm run test:telas
```

Abre o site **compilado** num Chrome sem janela (pelo protocolo de depuração, sem
dependência nova) e usa o app como uma pessoa: primeiro acesso, o questionário inteiro,
**todas as rotas** (com dado real e com id que não existe), o editor de treino, a calculadora
de anilhas, o cartão "Séries por músculo" e um treino com bi-set. **Falha** se aparecer erro
no console, exceção, "Algo deu errado nesta tela" ou tela mais larga que um celular de
375 px.

Não precisa de servidor nem de banco: a API responde 503 de propósito, porque o app tem que
abrir e funcionar assim. Acha o Chrome sozinho; se não achar, aponte `CHROME_PATH`. Hoje são
**44 etapas**.

### API (`npm run test:api`)

Cria contas e tenta ler e mexer no que é dos outros (backup, caixa de envios, alunos de
outro treinador), força bruta, CSRF, corpo gigante e exclusão de conta. Só aceita endereço
**local** (`ONEMORE_API`, padrão `http://127.0.0.1:8099/api`): **nunca aponte pra produção**.

Passo a passo, a partir de uma pasta vazia pra o servidor não ler o `.env`:

```powershell
docker run -d --name onemore-pg -e POSTGRES_PASSWORD=teste -e POSTGRES_DB=onemore -p 127.0.0.1:55432:5432 postgres:16-alpine
```

```powershell
$env:DATABASE_URL='postgres://postgres:teste@127.0.0.1:55432/onemore'
$env:EMAIL_CAIXA="$env:TEMP\caixa-onemore"
$vazia = New-Item -ItemType Directory -Force "$env:TEMP\pasta-vazia"
New-Item -ItemType Directory -Force $env:EMAIL_CAIXA | Out-Null
$servidor = Start-Process node -ArgumentList "`"$((Get-Location).Path)\servidor.js`"", '--porta=8099' -WorkingDirectory $vazia.FullName -PassThru -WindowStyle Hidden
```

```powershell
$env:ONEMORE_CAIXA=$env:EMAIL_CAIXA
$env:ONEMORE_DB=$env:DATABASE_URL
npm run test:api
```

O bloco "esqueci a senha" precisa ler os e-mails que o servidor mandou: por isso o
`EMAIL_CAIXA` (o servidor grava cada e-mail como arquivo, sem mandar pra ninguém) e o
`ONEMORE_CAIXA`. Sem eles esse bloco é pulado e avisa. O `ONEMORE_DB` serve pra testar o
vencimento do link. Com `ONEMORE_GOOGLE=http://127.0.0.1:8098` ele também exercita o login
com Google contra o [Google de mentira](conta-e-sincronizacao.md#testar-sem-credencial).

Quando acabar, encerre o servidor e o banco:

```powershell
Stop-Process -Id $servidor.Id
docker rm -f onemore-pg
```

### CI

`.github/workflows/ci.yml` roda em todo push na `master` e em todo pull request, com dois
trabalhos independentes (Node 24):

| Trabalho | Passos |
|---|---|
| **site** | `npm ci`, tipos e build do site, lint, `npm test`, `test:telas` (no Chrome do próprio runner) e auditoria das dependências de produção (`npm audit --omit=dev --audit-level=high`) |
| **api** | Postgres descartável como *service*, gera o `site/` (`vite build`), sobe o servidor e roda o `test:api` |

O CI **só confere**: o deploy na Discloud continua manual.

## Testando o PWA

O painel de navegador embutido do app Claude **recusa qualquer registro de service
worker**, então PWA, offline e atualização não dá pra testar ali. O que funciona é o Chrome
instalado em `--headless=new` com `--remote-debugging-port`, dirigido por CDP (o Node 24
tem `WebSocket` global).

- Mantenha o `--user-data-dir` num caminho **curto**. Um longo passa do limite de 260
  caracteres do Windows nos arquivos do CacheStorage e a instalação do service worker falha
  com `Cache.put: Entry already exists`: parece bug do app, mas não é.
- O servidor de desenvolvimento **não tem service worker**. Qualquer fluxo que navega a
  página inteira (OAuth: `location.href = '/api/google/entrar'`) passa no `dev` e pode
  quebrar no build. Teste esses fluxos **no site compilado**, olhando `fromServiceWorker`
  nas respostas de rede.
- `npm run test:telas` já faz isso (serve o `site/`, ou a pasta passada como argumento).
  Pra emular 375 px, use `mobile:false`: com `mobile:true` o Chrome alarga o *viewport* pra
  caber o que vaza, e o teste "tela mais larga que o celular" passa à toa.

## Convenções do projeto

- **Nomes de código em português** (`carregar`, `aberto`, `Cabecalho`, `useNivel`).
- **Comentários em português sem acento**, explicando o *porquê* (não o óbvio). Texto que
  **aparece na tela** vai **com acento**. (Um teste recusa acento em índice, chave de ícone
  e caminho de import.)
- **Mensagem de commit**: `Area: descricao curta sem acento`. Exemplos reais:
  `Treino: anotacao por exercicio e cancelar treino com Desfazer`,
  `Sync: aparelho novo nao apaga o perfil da conta`. O corpo explica o porquê, em tópicos.
- **`src/lib/` em subpastas por domínio** (`xp/`, `dieta/`, `social/`, `sync/`…): módulo novo
  entra na pasta do assunto e o teste (`.test.mjs`) vai junto, ao lado. O mapa está em
  [Arquitetura](arquitetura.md#srclib-regras-e-clientes).
- **Sem biblioteca de componentes.** Ícones são SVG próprios (`src/components/Icone.tsx`);
  nada de emoji na interface.
- **Servidor**: Node puro, sem framework. As rotas ficam num **mapa de correspondência
  exata** (`'GET /api/eu': getEu`), então **não existe parâmetro de caminho**: use query
  (`?id=`) ou corpo. O esquema do Postgres é a string `ESQUEMA` de `servidor/banco.js`, com
  migrações do tipo `add column if not exists`.
- **Toda escrita do servidor** passa por `exigirLogin` (sessão + freio de escritas por
  conta) e pela checagem de origem contra CSRF em `tratarApi`. O corpo é sempre lido com
  `lerCorpo(req, LIMITE_…)`, com um limite próprio por rota, e validado campo a campo (campo
  estranho some, número fora da faixa é cortado; ver `validarCartao` em `servidor/amigos.js`).
- **Um estilo de ilustração.** Ver [Catálogos](catalogos.md#ilustrações).

## Regras de segurança dos dados

A pessoa que usa o app já perdeu treinos por um bug de sincronização, então:

- Mexer na **sincronização e fusão** (`src/lib/sync/sync.ts`, `src/lib/sync/fundir.ts`), no **seed**
  (`src/db/seed.ts`) ou no **registro de séries** da Sessão pede cuidado redobrado e teste.
  Se precisar de um gancho (avisar a interface que uma sincronização terminou),
  **acrescente** um evento sem mudar o fluxo.
- Tirar uma tela **não** apaga a função por trás dela.
- Toda ação destrutiva pede confirmação (`Confirmar`, em `ui.tsx`) e, quando der, oferece
  **Desfazer**: `toast('Feito', 'ok', undefined, { rotulo: 'Desfazer', fazer })`.
- **Nada do social pode travar ou atrasar o registro de série na academia**, onde quase
  nunca tem sinal. Tudo que é rede no social é "manda e esquece", com erro engolido.
- Mudança de schema do Dexie: **some** uma versão, nunca edite uma antiga.

## Receitas de mudança

### Mudar as regras de XP

`src/lib/xp/xp.ts`: a constante `XP` tem os valores. `src/lib/xp/nivel.ts`: `xpDoNivel()` tem a
curva e `RANKS` a escada. `src/lib/xp/conquistas.ts`: `CONQUISTAS` tem a lista. O **`id` de uma
conquista nunca muda** (ele viaja no XP já pago), e o nome não leva vírgula nem repete.
Toda concessão de XP passa por `darXP()`, o único lugar que mexe no XP, no streak e nas
conquistas. Ver [XP e conquistas](funcionalidades/xp-e-conquistas.md).

### Mudar o cardápio gerado

`src/lib/dieta/gerarPlano.ts`: a constante `MODELO` define as refeições, os alimentos de cada uma
e a fatia de carboidrato que cada refeição carrega. O comentário no topo explica a ordem de
cálculo: ela não é óbvia e mexer nela quebra o total de calorias. A escala de porções está
em `src/lib/dieta/escalar.ts`, com teste de regressão do cardápio gerado.

### Adicionar um programa de treino

`src/db/programas.ts`. Cada programa tem `porque` e `cuidado`, que é o que aparece na tela
pra ajudar a escolher.

### Adicionar exercícios ou alimentos

Ver [Catálogos](catalogos.md#adicionar-um-exercício). Resumo: o seed regrava os exercícios
a cada abertura (não precisa subir versão); pra **alimentos**, suba `VERSAO_ALIMENTOS` em
`src/db/seed.ts` se quiser que a revisão chegue a quem já tem o catálogo.

### Adicionar uma rota da API

1. Escreva o tratador no arquivo `servidor/rotas-*.js` do assunto e registre no mapa
   `ROTAS` (`'VERBO /api/caminho': tratador`). Sem parâmetro de caminho.
2. Valide o corpo campo a campo e leia com `lerCorpo` e um limite próprio.
3. Escritas passam por `exigirLogin`.
4. Acrescente a rota ao cabeçalho de `servidor/api.js` (a lista de rotas) e um caso no
   `testes/api.e2e.mjs` (inclusive "o outro usuário não consegue").

### Adicionar uma tabela no Dexie

Versão **nova** em `src/db/index.ts`; se a pessoa cria os dados, entre na lista `TABELAS` de
`src/lib/sync/sync.ts` (o `esquema.test.mjs` confere); se é derivada, entre em `TABELAS_DERIVADAS`
e em `DERIVADAS` (`index.ts`) pra não acordar a sincronização.
