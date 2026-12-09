# Publicar na Discloud

[← Documentação](README.md)

O `servidor.js` serve **o site e a API no mesmo processo e na mesma porta**. Isso é de
propósito: mesma origem significa **zero CORS, zero mixed content** e cookie de sessão
`HttpOnly` funcionando. Por isso o site **não** pode ir pra um host estático puro (GitHub
Pages, Netlify): lá não existe `/api`, e o login quebraria. (O projeto já foi publicado no
GitHub Pages no começo; a história está no [histórico](historico.md).)

O `discloud.config` do projeto: `TYPE=site`, `MAIN=servidor.js`, `RAM=512`,
`AUTORESTART=true`, `START=node servidor.js`. **Não há `BUILD`**: o site vai compilado
dentro do pacote.

## Passo a passo

1. Na Discloud, **Templates → PostgreSQL**: provisione e copie a *connection string*.
2. Coloque ela em `DATABASE_URL` nas **Variáveis** do painel do app e marque `PRODUCAO=1`
   (pro teste local, o mesmo vale no `.env`).
3. `npm run build:site`: o `site/` precisa estar pronto **antes** de empacotar.
4. Empacote e suba (`discloud commit` ou o painel). O que entra e o que fica de fora está
   no `.discloudignore`.
5. Ligue a **Rede Privada (VLAN)** em Configurações do app: o Postgres da Discloud não é
   exposto à internet e só aceita conexão de apps do mesmo cluster.

As tabelas são criadas sozinhas na primeira subida (`create table if not exists`), então
**não há passo manual de migração**.

### O que vai no pacote

O `.discloudignore` deixa subir o **código-fonte** e o **`site/` já compilado**, os dois de
propósito:

- o código-fonte (`src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig*`) porque, se
  um dia a Discloud rodar um build, ele quebra sem esses arquivos;
- o `site/` porque o build feito por ela não chega ao runtime.

Ficam **de fora**: `node_modules`, `.env`, `.env.example`, `.git`, `.github`, `.claude`,
`README.md`, `docs/`, `testes/`, `scripts/`, `OneMore.zip` e os arquivos de configuração do
lint. O `.env` **nunca** sobe: a senha do banco fica nas Variáveis do painel.

> **Dica de empacotamento.** Gere o zip a partir de um *checkout limpo* do commit que você
> quer publicar (por exemplo, um `git worktree` do `HEAD`), rode `npm ci` e
> `npm run build:site` ali e zipe respeitando o `.discloudignore`. Assim nenhum arquivo
> solto da sua pasta de trabalho vai junto.

## As duas armadilhas do nome da pasta de build

> Elas já derrubaram o site em produção. **Não renomeie nem a pasta nem o script de volta.**

1. **A pasta compilada se chama `site/`, não `dist/`** (`build.outDir` no `vite.config.ts`).
   A Discloud **ignora o conteúdo** de uma pasta chamada `dist/` no upload, assumindo que é
   artefato descartável. Ela chegava vazia e o app respondia 500 em tudo.
2. **O script se chama `build:site`, não `build`.** A Discloud roda
   `npm run build --if-present` em todo deploy. Como o `vite build` esvazia a pasta de
   saída antes de compilar, ela apagava o `site/` recém-enviado, e o resultado da
   compilação dela não chega ao runtime: sobrava uma pasta vazia. Sem um script chamado
   exatamente `build`, ela pula esse passo e o `site/` enviado fica intacto.

Os dois 500 a Discloud **mascara com a página de erro dela, com status 200**.

## Variáveis do painel

Só `DATABASE_URL` e `PRODUCAO=1` são obrigatórias; o resto liga recursos.

| Variável | Pra quê |
|---|---|
| `DATABASE_URL`, `PRODUCAO=1` | banco e modo produção (cookie `Secure`, HSTS, sem atalhos de teste) |
| `PGSSL` | `1` exige TLS no banco. Deixe vazio pro Postgres interno da Discloud; ligue se usar banco externo (Neon, Railway…) |
| `URL_PUBLICA` | `https://seu-dominio`, sem barra no fim. **Obrigatória** pro Google e pros e-mails: é dela que saem o retorno do Google e o botão do e-mail. Também é ela que dá o endereço absoluto da imagem da prévia do link (o cartão que o WhatsApp e o Telegram mostram ao colar o link do app, `og-image.png`); sem ela a prévia sai sem imagem |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | ligam o "Continuar com o Google" ([detalhes](conta-e-sincronizacao.md#entrar-com-o-google)) |
| `RESEND_API_KEY` **ou** `SMTP_*`, e `EMAIL_REMETENTE` | enviam o e-mail de redefinir senha ([detalhes](conta-e-sincronizacao.md#esqueci-a-senha-link-por-e-mail)) |
| `VAPID_PUBLICA`, `VAPID_PRIVADA`, `VAPID_CONTATO` | opcionais: fixam as chaves do push |

Sem o Google e sem e-mail o app funciona inteiro; só some o botão do Google e o *Esqueci a
senha* responde "serviço indisponível".

> **Não coloque `PORT`** nas Variáveis (nem no `.env`). O `TYPE=site` da Discloud espera a
> 8080, e um valor errado derruba o site. Pra rodar local noutra porta existe
> `npm run servidor:local` (porta 8099, via argumento `--porta`).

O `.env.example` na raiz lista todas essas variáveis, comentadas.

## Push dos lembretes

Não tem passo manual. As chaves **VAPID** são geradas na primeira subida e ficam guardadas
no banco (tabela `config`): trocar de chave invalidaria a inscrição de todo celular, por
isso elas não mudam a cada reinício. Se quiser fixar as suas, ponha `VAPID_PUBLICA` e
`VAPID_PRIVADA` nas Variáveis (gere com `npx web-push generate-vapid-keys`).
`VAPID_CONTATO` (um `mailto:` seu) é opcional; o serviço de push da Apple exige um contato,
e sem a variável vai um genérico.

## Desempenho

O servidor comprime o site (brotli e gzip) e guarda os arquivos em memória: o JS do app
chega no celular com ~180 KB em vez de ~730 KB. As bibliotecas (React, roteador, Dexie)
saem em pedaços próprios (`vite.config.ts`), então uma versão nova do app só rebaixa o
pedaço do app.

## Atualização do app instalado

Subir um zip novo basta. O app instalado baixa a versão nova em segundo plano e, ao
detectar, **recarrega sozinho quando é seguro** (logo ao abrir ou ao voltar pro app).

- No meio de um **treino**, de uma **edição** ou com um **campo de texto em foco**, ele
  **não** recarrega: mostra "Nova versão pronta" e espera o toque em *Atualizar*. A regra
  está em `src/lib/app/atualizacaoRegra.ts`.
- Na primeira abertura depois de um deploy, o celular ainda pode mostrar a versão antiga
  **uma vez** (é ela que baixa a nova); na seguinte já vem a nova.
- **Arrastar a tela pra baixo não recarrega**: o app desliga o "puxar pra atualizar" do
  navegador (`overscroll-behavior-y: none` em `src/index.css`), então não adianta tentar e
  também não é preciso. Pra forçar, feche o app (tire da lista de recentes) e abra de novo.
- Pra **conferir qual versão está rodando**: Configurações → Sobre o OneMore mostra a data e
  a hora do build (a mesma `versao` que vai nos relatos de erro).

## Erros em produção

Quando o app dá erro na mão de alguém (erro de tela, erro solto ou promessa rejeitada sem
tratamento), ele manda um relato pro servidor (`POST /api/erro`, `src/lib/app/erros.ts`) e o
servidor escreve **uma linha** no log:

```
[erro-app] {"mensagem":"...","pilha":"...","origem":"tela","rota":"#/treinos","versao":"2026-12-08T13:07:44.492Z"}
```

Veja no log da Discloud (painel do app → *Logs*, ou `discloud logs` na CLI) e filtre por
`[erro-app]`.

| Campo | O que diz |
|---|---|
| `origem` | `tela` (erro de renderização contido pela tela "Algo deu errado"), `janela` (erro solto) ou `promessa` (promessa rejeitada) |
| `rota` | a tela, sem query e com ids trocados por `:id` |
| `versao` | a data do build, pra saber se o erro é da versão que você acabou de subir |
| `pilha` | aponta pro arquivo **minificado**; abra o `site/assets/*.js` da mesma versão pra achar a linha |

Funciona mesmo sem banco e sem login, **não guarda nada além do log** e tem freio: o mesmo
erro vale uma vez por abertura do app, no máximo 5 relatos por abertura, 20 por hora por IP
e 300 por hora no servidor todo (acima disso é descartado em silêncio). **Não vão** treinos,
dieta, nome nem e-mail (e-mail que apareça no texto do erro é mascarado); a política de
privacidade conta isso. Ruído que não é bug (rede caindo, versão velha pedindo um pedaço que
não existe mais, service worker que o navegador não deixa registrar) é filtrado no app.

Código: `servidor/erros.js` (valida e encolhe o relato) e `src/lib/app/erros.ts` (puro e
testado).

## Segurança do servidor

O `servidor/seguranca.js` define os cabeçalhos HTTP (incluindo HSTS em produção) e o
`servidor/pagina.js` injeta a `URL_PUBLICA` na prévia do link ao servir o `index.html`.
As rotas do app usam `#/`, então um caminho de **página** desconhecido devolve o
`index.html`. Já um **arquivo** (caminho com extensão, como `/assets/Treinos-abc.js`) que
não existe é **404**, nunca o `index.html` com status 200: o service worker novo baixa os
arquivos da versão nova, e um que faltasse chegaria como HTML e seria guardado como se
fosse o JS, quebrando a tela pra sempre naquele aparelho. Com 404 a instalação falha
inteira e a versão anterior continua de pé.
