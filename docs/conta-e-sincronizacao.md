# Conta e sincronização

[← Documentação](README.md)

O app funciona **100% offline**. A conta serve pra ter **backup** e usar o mesmo perfil no
celular e no PC. Em **Conta e segurança** (menu do avatar) você cria a conta com **Google**
ou com **e-mail e senha** e toca em **Sincronizar agora**. Não há nada pra configurar do
lado de quem usa: a API vem junto com o site.

Quem publica o app e quer ligar o Google ou o e-mail de redefinição de senha precisa
configurar variáveis. Ver [Publicar](publicar.md#variáveis-do-painel).

## Como a conta é protegida

- A senha é guardada com **scrypt** (nunca em texto puro).
- A sessão é um token aleatório de **256 bits**, gravado no banco **só como SHA-256**, e
  viaja num cookie **`HttpOnly`**: fora do alcance de qualquer script da página.
- Cada conta só enxerga a **própria linha** da tabela `dados`.
- A API tem freios contra força bruta e exaustão de recursos, proteção contra CSRF e teto
  no tamanho do corpo das requisições (`servidor/freios.js`, `servidor/api.js`). O
  `npm run test:api` ataca tudo isso de verdade (ver [Desenvolvimento](desenvolvimento.md#testes)).

## Entrar com o Google

O botão **Continuar com o Google** aparece na tela de entrada e em *Conta e segurança*
**só quando o servidor tem as credenciais** (`GET /api/config` responde `google: true`).
Sem elas o app funciona igual, só sem o botão.

| Variável | O que é |
|---|---|
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth (Google Cloud Console → Credenciais) |
| `GOOGLE_CLIENT_SECRET` | segredo do mesmo cliente (nunca vai pro navegador) |
| `URL_PUBLICA` | `https://seu-dominio` em produção, `http://localhost:5173` no desenvolvimento |

URI de redirecionamento autorizada, no Google: `<URL_PUBLICA>/api/google/retorno` (uma pra
produção, outra pro `localhost`). Escopos: `openid email profile`, nada além.

### Como funciona por dentro

Tudo no servidor (`servidor/google.js`); o navegador **não carrega nenhum script do Google**.

- **OAuth 2.0 com PKCE (S256) + OpenID Connect.** O `state`, o `nonce` e o verificador do
  PKCE ficam num cookie `onemore_google` (HttpOnly, 10 min, só em `/api/google`) e são
  conferidos na volta. O `redirect_uri` vem só de `URL_PUBLICA`, nunca do cabeçalho da
  requisição.
- O `id_token` vem direto do endpoint do Google por TLS e tem `iss`, `aud`, `azp`, `exp`,
  `nonce` e `email_verified` conferidos (`validarIdToken`).
- O `voltar` (pra onde o app retorna) só aceita `#/rota`; qualquer outra coisa vira `#/`.
  Assim o login não vira um redirecionador aberto.
- **Qual conta?** Primeiro pelo identificador do Google (`google_sub`); depois pelo e-mail
  (liga a uma conta que já existia); senão cria uma nova.
- **Proteção contra sequestro de conta.** Se a conta existente tem senha e o e-mail
  **nunca foi confirmado**, quem a criou pode não ser o dono do e-mail. Ao ligar o Google a
  ela, a senha é **removida** e as outras sessões e links de redefinição caem (o app avisa,
  e a pessoa cria outra senha em *Conta e segurança*). `email_verificado` vira verdadeiro
  quando o e-mail é provado: link de senha usado ou login com o Google.
- Conta **só do Google** não tem senha: o login por senha responde o mesmo erro genérico de
  qualquer senha errada (sem revelar nada), *Criar senha* não pede a atual, o Google só
  desconecta depois de existir uma senha, e *Excluir conta* pede o e-mail da conta.
- **Nome e foto vêm uma vez.** O servidor baixa a foto (só `https://*.googleusercontent.com`,
  até 200 KB, PNG/JPEG/WEBP conferidos pelos primeiros bytes, sem seguir redirecionamento) e
  guarda nome e foto 10 minutos na memória até o app buscar (`GET /api/google/perfil`). O app
  só preenche o que a pessoa ainda não tem no perfil.
- Voltando do Google, o app confere de quem são os dados do aparelho **antes** de
  sincronizar (a mesma tela de "aparelho com dados de outra conta" do login por e-mail).

**Armadilha do PWA instalado.** O login é uma navegação de página inteira pra
`/api/google/entrar`. O service worker, por padrão, responde a toda navegação com o
`index.html`, e o botão voltava pro app sem nunca chegar ao servidor. Por isso o
`vite.config.ts` tem `navigateFallbackDenylist: [/^\/api\//]`. O problema **só aparece no
build** (o servidor de desenvolvimento não tem service worker), então o teste desse fluxo
é feito no site compilado. Ver [Desenvolvimento](desenvolvimento.md#testando-o-pwa).

### Testar sem credencial

`testes/google-falso.mjs` é um "Google" de mentira: só escuta em `127.0.0.1` e só é aceito
**fora de produção**.

```powershell
node testes/google-falso.mjs                       # porta 8098
```

```powershell
$env:GOOGLE_CLIENT_ID='teste'; $env:GOOGLE_CLIENT_SECRET='teste'
$env:GOOGLE_AUTH_URL='http://127.0.0.1:8098/auth'; $env:GOOGLE_TOKEN_URL='http://127.0.0.1:8098/token'
node servidor.js --porta=8099                      # com DATABASE_URL de um Postgres de teste
```

Pra criar uma "pessoa" no Google falso: `POST 127.0.0.1:8098/persona` com
`{"email":"bia@teste.dev","name":"Bia"}`.

O `npm run test:api` exercita o fluxo inteiro contra ele quando `ONEMORE_GOOGLE=http://127.0.0.1:8098`
(e `ONEMORE_DB` pro caso do e-mail confirmado).

## Esqueci a senha (link por e-mail)

Como nos apps de verdade: em *Esqueci a senha* a pessoa digita o e-mail, recebe uma
mensagem do OneMore com um botão, e o botão abre o site direto na tela de **criar nova
senha** (`#/redefinir-senha?token=…`). Salvou, já está logada.

- O link vale **1 hora** e funciona **uma vez**; pedir outro invalida o anterior.
- No banco fica só o **SHA-256** do token (tabela `redefinicoes_senha`), como a sessão.
- A resposta é a **mesma** exista a conta ou não (ninguém descobre quem tem conta), e há
  freios por IP e por e-mail.
- Trocar a senha encerra as outras sessões e manda um aviso "sua senha foi alterada".
- O endereço do botão vem **só** de `URL_PUBLICA` (nunca do cabeçalho da requisição).

### Provedor de e-mail

Pra enviar e-mail precisa de um provedor. O login com Google **não** envia e-mail: são
credenciais diferentes. Configure **um**:

| Provedor | Variáveis |
|---|---|
| **Resend** (recomendado) | `RESEND_API_KEY`, `EMAIL_REMETENTE` (ex.: `OneMore <nao-responda@seudominio.com>`) |
| **SMTP** (Gmail com senha de app, Brevo, Zoho…) | `SMTP_HOST`, `SMTP_PORTA` (465 ou 587), `SMTP_USUARIO`, `SMTP_SENHA`, `EMAIL_REMETENTE` |

E sempre `URL_PUBLICA=https://seu-dominio`. Se houver os dois provedores, o Resend vence.
Sem provedor o app funciona normal; só o *Esqueci a senha* responde "serviço indisponível".

Os modelos dos e-mails (claro e escuro, com texto puro junto) estão em
`servidor/modelos-email.js`. Em desenvolvimento, `EMAIL_CAIXA=<pasta>` grava as mensagens
em arquivos em vez de enviar (ignorado quando `PRODUCAO=1`).

## Sincronização

A sincronização **funde** os dois lados, **registro por registro**. Não existe *enviar* nem
*baixar*: só **Sincronizar agora**. Cada linha é decidida pelo próprio **carimbo de tempo**,
e o que você apagou continua apagado porque a remoção viaja como **lápide** (ver
`src/lib/sync/fundir.ts`).

> O modelo antigo sobrescrevia: treinar no celular e sincronizar do PC apagava, calado, o
> treino de alguém. A fusão acabou com isso.

### O app se mantém sincronizado sozinho

Mexeu em algo aqui, ele publica poucos segundos depois; mudou em outro aparelho, este busca
em até ~10 segundos com a tela aberta. São três gatilhos, cada um cobrindo um buraco
diferente:

| Gatilho | O que cobre |
|---|---|
| **Gravou algo** | Qualquer escrita no banco agenda a publicação. Sem isso, mexer no PC e continuar no PC não mandava nada pra lugar nenhum. |
| **Consulta periódica** | Com o app na tela, pergunta de 10 em 10 s se a nuvem mudou. A resposta tem algumas dezenas de bytes (`GET /api/dados/versao`, só o carimbo de tempo), e o estado inteiro só é baixado quando há mesmo o que baixar. Parado, o custo é praticamente zero. |
| **Voltar pro app e reconectar** | Cobre o aparelho que estava fechado. |

Com o app **fechado** nada chega até você abrir: avisar app fechado exige o Web Push (que
hoje só carrega lembretes e mensagens; ver [Lembretes](funcionalidades/lembretes.md)).

### Sincronizar é leve, então não bloqueia o treino

A fusão diz **quais tabelas mudaram** e só essas são regravadas (no caso comum, nenhuma).
Antes ela reescrevia todas as tabelas e recalculava tudo, o que não podia acontecer na tela
onde você anota série. O bloqueio antigo era pior do que parecia: valia enquanto houvesse
sessão aberta, então um treino abandonado pela metade desligava a sincronização daquele
aparelho **pra sempre**, calado.

### Erros

Erro de rede no caminho automático é engolido de propósito: quem está treinando não precisa
de um alerta na cara. Mas a **última falha fica registrada** e aparece em **Conta e
segurança**, embaixo de "Última vez".

### Aparelho compartilhado

O app lembra de **qual conta são os dados do aparelho**, mesmo depois de sair dela. Se outra
conta entrar ali, **nada sincroniza** até a pessoa escolher:

- **Usar só a conta dela**: limpa o aparelho (os dados da outra conta continuam na nuvem
  dela).
- **Juntar tudo**: só se as duas contas forem suas.
- **Cancelar e sair**.

Sem isso, entrar no celular de outra pessoa levava os treinos, a dieta, o peso e a glicemia
dela pra sua conta. **Sair da conta sincroniza antes**, pra não deixar a última mudança só
no aparelho.

### Sem nuvem

**Configurações → Seus dados** gera um JSON com tudo, e **Restaurar backup** traz de volta.
A linha do backup mostra quando foi o último arquivo baixado naquele aparelho.

## O que vai pra nuvem

As tabelas do backup são as que a pessoa cria: `exercicios`, `rotinas`, `sessoes`,
`alimentos`, `planos`, `dietas`, `dieta`, `corpo`, `xp`, `perfil`, `agua`, `glicemia`,
`semanas`, `marcasDieta` e as lápides (`apagados`). As **derivadas** (`lembretes`,
`melhores`) são recalculadas no aparelho e **nunca sincronizadas**, mas são limpas junto num
"apagar tudo". Ver [Arquitetura](arquitetura.md#dados-no-aparelho-dexie).

Código: `src/lib/sync/sync.ts` (cliente, backup e fusão), `src/lib/sync/fundir.ts` (a regra de fusão,
pura e testada), `src/lib/sync/textoSync.ts`, `servidor/rotas-dados.js` (a API do backup).
