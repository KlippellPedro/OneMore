# OneMore: plano de remodelagem (navegação, conta, social e login)

> **✅ Plano concluído e arquivado.** Foi escrito em 2026-12-04 e executado entre
> 2026-12-04 e 2026-12-05. O que está abaixo é o **plano como foi pensado**,
> guardado como registro das decisões e dos motivos. Ele **não** descreve o app de
> hoje: pra isso leia a [documentação](../README.md). Se este texto e o código
> discordarem, vale o código.

## Status por fase

| Fase | O que entregou | Commits | Situação |
|---|---|---|---|
| Pré-requisito (seção 1) | Responsividade pro PC: layout em colunas, atalhos no editor, arrastar rotina pra um dia | `785f317` | ✅ feito |
| F0 | Pré-voo (sem commit) | — | ✅ feito |
| F1 | Fundação visual: fonte Inter, escala de texto, ícones novos, componentes base | `01c7c9c` | ✅ feito |
| F2 | Navegação nova: cinco abas, menu da conta, mini-player, rota Social | `c77e9c9`, `37c12f6` | ✅ feito |
| F3 | Perfil como vitrine, Editar perfil com foto, Conta, Configurações e Seus dados | `9ba37bd` | ✅ feito |
| F4 | Social, parte 1: hub com ranking e atividade, adicionar amigo, perfil do amigo | `a3be4d3`, `2187cd9` | ✅ feito |
| F5 | Presença online e treino ao vivo | `3f59b37` | ✅ feito |
| F6 | Conversas, reações e "Bora treinar?" | `669f765` | ✅ feito |
| F7 | Login com Google e a nova tela de Entrada | `a79e152`, `5039b3d` | ✅ feito |
| F8 | Polimento, acessibilidade e documentação | `34dc12f`, `d32a4b4` | ✅ feito |

## O que mudou no caminho

- **Código de recuperação virou link por e-mail.** O plano mantinha o código de
  recuperação pra conta com senha. Depois ele foi trocado pelo "Esqueci a senha"
  com link de uso único enviado por e-mail (`e13fa2b`). Ver
  [Conta e sincronização](../conta-e-sincronizacao.md).
- **Onboarding (item 1 do backlog) saiu como o questionário da primeira abertura**,
  que monta perfil, metas, treino e cardápio de cada pessoa. Ver
  [Primeira abertura](../funcionalidades/primeira-abertura.md).
- **Arquivos com outro nome.** `src/pages/Amigos.tsx` deixou de existir (a rota
  `/amigos` só redireciona). O estado do social mora em `src/state/social.ts` e os
  clientes da API em `src/lib/amigos.ts`, `equipe.ts`, `envios.ts` e `mensagens.ts`,
  e não num `src/lib/social.ts`.
- **Seção 14 (o que só o usuário podia fazer).** As credenciais do Google e do
  e-mail entram por variáveis de ambiente. O passo a passo vigente está em
  [Publicar na Discloud](../publicar.md).

## O que ficou pra depois

Dos 14 itens do backlog (seção 13), só o onboarding foi feito. Os outros 13
(desafios entre amigos, comparar recordes, treino como imagem, busca rápida no PC,
tema claro, SSE, bloquear e denunciar etc.) seguem no [roadmap](../roadmap.md).

---

> **Nota original do plano** (mantida como estava): "Documento de passagem. Foi
> escrito pra outro modelo executar **sem ter visto a conversa que o gerou**. Leia
> inteiro antes de mexer em qualquer arquivo. Escrito em 2026-12-04, a partir do
> código do commit `c2e08e0` com a obra de responsividade pro PC ainda em
> andamento (ver seção 1)."

---

## Índice

0. Regras pra quem vai executar
1. Pré-requisito: a responsividade pro PC
2. O que o usuário pediu (resumo fiel)
3. Visão e princípios de UX
4. Diagnóstico do que existe hoje
5. Revisão crítica: o que fica, o que muda, o que sai
6. Nova arquitetura de informação (navegação, rotas, menu da conta)
7. Design system: fonte, tokens, ícones, componentes
8. Fases de execução (F0 a F8), com critérios de aceite
9. Servidor: esquema e rotas novas (consolidado)
10. Privacidade, segurança e LGPD
11. Testes e verificação
12. Decisões já tomadas (e alternativas, se o usuário quiser mudar)
13. Ideias pra depois (backlog)
14. O que só o usuário pode fazer

---

## 0. Regras pra quem vai executar

1. **Uma fase por vez, com pelo menos um commit por fase.** Não comece a fase
   seguinte com a anterior quebrada. Se uma fase for grande, quebre em commits
   menores e coerentes.
2. **Antes de cada fase:** rode `git status` e leia os arquivos que vai tocar.
   Os números de linha deste documento são aproximados; o código pode ter mudado.
3. **Depois de cada fase:** `npm test`, `npm run lint` e `npm run build:site`
   (que roda `tsc -b` + `vite build`), mais uma verificação visual no navegador
   em **375px (celular)** e **1280px (PC)**. Mostre prints ao usuário.
4. **Convenções do projeto (siga as que existem, não invente outras):**
   - Nomes de código em português (`carregar`, `aberto`, `Cabecalho`, `useNivel`).
   - **Comentários em português sem acento** (é o padrão de todo o repo).
     Texto que aparece na tela vai **com acento**.
   - Os comentários explicam o *porquê* de cada decisão (veja os existentes em
     `src/lib/sync.ts`, `servidor/auth.js`). Não comente o óbvio.
   - Mensagem de commit no formato `Area: descricao curta sem acento`. Exemplos
     reais: `Treino: anotacao por exercicio e cancelar treino com Desfazer`,
     `Sync: aparelho novo nao apaga o perfil da conta`. Termine com a linha de
     coautoria que o seu ambiente pedir.
   - Stack: React 19, React Router 7 (**HashRouter**), Tailwind 4 (tokens em
     `@theme` no `src/index.css`), Dexie (IndexedDB) com `useLiveQuery`,
     Zustand em `src/state/ui.ts`. **Sem biblioteca de componentes.** Ícones são
     SVG próprios em `src/components/Icone.tsx`.
   - Servidor: Node puro (`servidor.js` + `servidor/*.js`), Postgres via `pg`,
     sem framework. As rotas ficam num **mapa de correspondência exata**
     (`'GET /api/eu': getEu`) no fim de `servidor/api.js`. Por isso **não existe
     parâmetro de caminho**: use query (`?id=`) ou corpo, como
     `GET /api/equipe/aluno?id=` já faz. Esquema em `servidor/banco.js` (string
     `ESQUEMA`, com migrações do tipo `add column if not exists`).
   - Toda escrita do servidor passa por `exigirLogin` (sessão + freio de
     `MAX_ESCRITAS_POR_MINUTO = 120` por conta) e pela checagem de origem contra
     CSRF em `tratarApi`. Rotas novas seguem o mesmo caminho.
   - Corpo de requisição sempre lido com `lerCorpo(req, LIMITE_...)`, com um
     limite próprio por rota, e validado campo a campo (veja `validarCartao` em
     `servidor/amigos.js`: campo estranho some, número fora da faixa é cortado).
5. **Segurança dos dados do usuário é prioridade máxima.** O usuário já perdeu
   treinos uma vez por um bug de sincronização. Por isso:
   - Não mexa na lógica de sincronização e fusão (`src/lib/sync.ts`,
     `src/lib/fundir.ts`), no seed (`src/db/seed.ts`) nem no registro de séries
     da Sessão. Se precisar de um gancho (por exemplo, avisar a interface que
     uma sincronização terminou), **acrescente** um evento sem mudar o fluxo.
   - Tirar uma tela **não** apaga a função por trás dela.
   - Toda ação destrutiva pede confirmação (`Confirmar` em `ui.tsx`) e, quando
     der, oferece Desfazer, no padrão do app:
     `toast('Feito', 'ok', undefined, { rotulo: 'Desfazer', fazer })`.
   - Nada do social pode travar ou atrasar o registro de série na academia,
     onde quase nunca tem sinal. Tudo que é rede no social é "manda e esquece",
     com erro engolido.
6. **Não rode o servidor real com o `.env`.** Ele pode estar apontando pro banco
   de produção. Pra testar a interface que depende da API, suba uma **API falsa
   em memória** num diretório temporário (porta 8199) e o Vite com
   `API_PORT=8199` (o `vite.config.ts` já lê essa variável pro proxy de `/api`).
   Pra testar SQL de verdade: Postgres descartável no Docker
   (`postgres:16-alpine` em `127.0.0.1:55432`), com o servidor rodando a partir
   de uma pasta vazia (pra `process.loadEnvFile()` não achar o `.env`) ou com
   um script que importa `servidor/banco.js` e `servidor/api.js` direto. Os
   detalhes estão em `docs/desenvolvimento.md`.
7. **Service worker e PWA não funcionam no painel de navegador embutido do app
   Claude**: ele recusa qualquer registro de service worker. Pra testar
   notificações e o modo offline, use o Chrome instalado em `--headless=new`
   via CDP, com `--user-data-dir` num caminho **curto** (caminho longo estoura
   o limite de 260 caracteres do Windows e parece bug do app, mas não é).
8. Se algo aqui contradisser o código de um jeito que importe, **pare e
   pergunte ao usuário** em vez de adivinhar.

---

## 1. Pré-requisito: a responsividade pro PC

Outra sessão está fazendo o layout de PC (até agora o app só tinha layout de
celular). Quando este plano foi escrito, essa obra estava **sem commit** no
`master` e mexia em `src/App.tsx`, `src/components/ui.tsx`, `src/index.css`,
`src/pages/{Home,Treinos,EditorRotina,Dieta,Exercicios,Programas,ProgramaAluno,DietaAluno,DetalheExercicio}.tsx`
e `src/components/{Grafico,ResumoSemana}.tsx`. Ela também criou
`src/lib/layout.ts`, `src/lib/telaLarga.ts` e `src/lib/layout.test.mjs`. Ainda
faltava a última etapa dessa obra.

**O que ela trouxe, e este plano aproveita em vez de refazer:**
- O corte de PC é o `lg:` do Tailwind (a partir de 1024px).
  `useTelaLarga()` (`src/lib/telaLarga.ts`) só é usado quando a **estrutura**
  muda. Ajuste de tamanho e espaço vai em classes `lg:`.
- `src/lib/layout.ts`:
  - `larguraDe(caminho)` devolve `'celular' | 'estreita' | 'larga'`.
  - `CLASSE_LARGURA` tem as classes de cada largura.
  - `LARGAS` é a lista das rotas que usam a largura toda.
  - `temNavegacao(caminho)` diz se a tela tem barra de navegação (a Sessão e as
    páginas de impressão não têm).
- `App.tsx`:
  - `TabBar` fica escondida no PC (`lg:hidden`).
  - Nova `BarraLateral` (`hidden lg:flex`, 232px de largura), com as abas, os
    `ATALHOS` (Exercícios, Alimentos, Amigos, Equipe) e o card do treino em
    andamento.
  - `Miolo` ganhou `lg:pl-[232px]` e a largura por rota.
- `Sheet` vira diálogo centralizado no PC. Botões, chips e cards ganharam
  `hover:`. O cursor de mão aparece em `@media (hover: hover)`.
- Home, Treinos, EditorRotina e Dieta foram reorganizados em colunas no PC.

**Antes da Fase 1:**
1. Confirme com `git log` e `git status` que essa obra foi commitada. Se ainda
   não foi, **pergunte ao usuário** e não edite os mesmos arquivos em paralelo.
2. Leia a versão final de `App.tsx`, `src/lib/layout.ts`, `src/components/ui.tsx`
   e `src/index.css`. Tudo que este plano diz sobre a barra lateral parte do
   estado que essa obra deixou.
3. Toda rota nova deste plano precisa ser classificada em `layout.ts`
   (larga, estreita ou celular), e `layout.test.mjs` precisa cobrir as novas.

---

## 2. O que o usuário pediu (resumo fiel)

- **Refazer o menu de baixo** (a barra de abas): tirar o que tem hoje e deixar
  melhor, com cara de aplicativo que existe de verdade, bom e gostoso de usar.
- **Conta como num app:** tocar no seu ícone de perfil abre um **menuzinho por
  cima** com as opções: minha conta, social, sair e afins. Poder ver e mudar as
  próprias informações e **colocar uma foto de perfil**.
- **Uma área só pro social:**
  - ver os amigos, **quem está online**, **quem está treinando** e o que está
    fazendo;
  - **chat** entre dois amigos, pra mandar uma mensagem;
  - **ver o treino que o amigo está fazendo**;
  - interação entre amigos que seja divertida.
- **Login com o Google**, pra não precisar preencher tudo.
- **Refatorar o Perfil:** hoje ele mistura menu com um monte de informação.
  Dividir em telas e menus com sentido.
- **Olhar crítico em tudo:** o que não precisa mais (backup em JSON, restaurar
  backup, "Sua conta e sincronização"), o que falta, o que pode melhorar e o que
  deve ficar. A sincronização hoje é automática, então pra usar outro celular
  ninguém mais precisa baixar e subir um JSON.
- Agir como **especialista em UI/UX e front-end**, com resultado profissional.
- Levar em conta a **responsividade pro PC**, que outra sessão está fazendo.

---

## 3. Visão e princípios de UX

O OneMore deve parecer um app de treino moderno e profissional, na linha de
Hevy, Strava e MFIT, sem perder o que tem de único: funciona offline, tem XP e
nível como num jogo, cores por seção e cuidado com os dados.

Princípios que valem pra toda decisão de tela:

1. **Cada coisa no seu lugar.** Treino fica no Treino, dieta na Dieta. Conta,
   preferências e dados viram três lugares diferentes. O Perfil deixa de ser
   gaveta de tudo.
2. **O social é pilar, não rodapé.** Ele ganha aba própria. Ver quem está
   treinando agora tem que ser a coisa mais fácil do app depois de começar o
   próprio treino.
3. **Offline primeiro, sempre.** Nada do que é rede (social, chat, Google)
   pode quebrar ou atrasar o uso sem internet. Sem conexão, a tela diz isso com
   calma e continua útil.
4. **Menos texto na cara.** Hoje quase todo bloco tem um parágrafo explicando
   como funciona. Explicação vira rótulo curto, legenda de uma linha ou um "?".
   O cuidado com a pessoa (avisos de saúde, privacidade, confirmações de risco)
   continua, só que mais enxuto.
5. **Padrões que a pessoa já conhece.** Abas embaixo no celular, barra lateral
   no PC, avatar abrindo o menu da conta, sino de notificações, bolhas de chat,
   lista de configurações no estilo de celular. Nada de reinventar.
6. **Consistência.** Um só componente de lista, de avatar, de menu e de barra
   de topo, usados em todo lugar. Mesmo espaçamento, mesmos raios, mesma
   tipografia.
7. **Retorno a cada toque.** Estado ativo visível, `vibrar()` curto nas ações
   importantes, transições suaves e esqueletos (*skeletons*) no lugar de tela
   vazia girando.
8. **Acessível.** Alvos de toque de pelo menos 44px, foco visível, `aria-*`
   certos e respeito a `prefers-reduced-motion`.

---

## 4. Diagnóstico do que existe hoje

### Navegação (`src/App.tsx`)
- Barra de baixo: Início, Treino, Dieta, Progresso e Perfil. Pra quem ligou
  diabetes tipo 1 entra também o Diário, e aí são **6 abas** apertadas.
- Os ícones são finos, só a cor muda. Não tem indicador de aba ativa, não tem
  contador (badge), e tocar na aba ativa não faz nada.
- A faixa "Treino em andamento" flutua sobre o conteúdo, acima das abas.
- No PC (obra da outra sessão), Amigos e Equipe aparecem como atalhos na barra
  lateral.

### Perfil (`src/pages/Perfil.tsx`, 781 linhas)
É a gaveta de tudo. Tem:
- o card do "Jogador" (nível, rank, XP, sequência);
- o card de instalar o app;
- Você: Meus dados e Metas de dieta;
- App: Aparência;
- Social: Amigos e Equipe;
- Avisos: Lembretes;
- Saúde: diabetes, sódio e restrições;
- Catálogos: Programas, Exercícios, Alimentos e Plano alimentar;
- Seus dados: conta e sincronização, baixar backup, restaurar backup, apagar
  tudo e política.

A janela **"Sua conta"** (`SheetNuvem`) é um passo a passo "1. Entrar,
2. Sincronizar", com login, sair, código de recuperação, excluir conta,
"Sincronizar agora" e a última falha.

Não existe foto de perfil, menu de conta nem tela de conta própria.

### Entrada (`src/pages/Entrada.tsx`)
- Aparece na primeira abertura, com abas "Já tenho conta" e "Criar conta",
  e-mail, senha, esqueci a senha e "Usar só neste aparelho".
- Tem bastante texto explicativo.
- Só aceita e-mail e senha, com código de recuperação, porque o servidor não
  manda e-mail.

### Social (`src/pages/Amigos.tsx`, `src/pages/Equipe.tsx`)
- Amizade por **código de convite** ou link (`#/amigos?convite=CODIGO`).
- Cada conta publica um **cartão** (`src/lib/cartao.ts`, validado em
  `servidor/amigos.js`) com nome, XP, sequência, dias em que treinou, últimos
  5 treinos e 3 maiores cargas. Dieta, peso, saúde e e-mail **nunca** vão no
  cartão.
- A tela de Amigos é uma lista de cartões grandes, mais o campo de adicionar,
  o seu código e uma prévia do próprio cartão.
- Dá pra **mandar treino ou dieta** pra amigos (`SheetEnviar`, `envios`), e
  quem recebe vê em `Recebidos` (dentro de Treinos e Dieta).
- A Equipe tem os dois lados: o treinador (alunos, painel, montar treino e
  dieta) e o aluno.
- **Não existe:** presença online, "treinando agora", chat, reações, feed nem
  foto.

### Servidor
- Conta com e-mail e senha (`scrypt`). A sessão é um token aleatório guardado
  só como SHA-256, num cookie `HttpOnly` com `SameSite=Lax`. Tem código de
  recuperação e freio de força bruta.
- CSP rígida (`servidor/seguranca.js`): `script-src 'self'`,
  `connect-src 'self'`, `frame-src` só YouTube e
  `Cross-Origin-Opener-Policy: same-origin`.
- Web Push já funciona (VAPID, `push_inscricoes`, `push_avisos`), com entregas
  a cada 30s. Hoje é só pra lembretes agendados.
- `sessoes.visto_em` é atualizado a cada requisição autenticada.

### Visual
- O tema é escuro, com cor de destaque e cores por seção (`src/lib/secoes.ts`).
- A fonte "Inter" está no CSS mas **não é carregada**: cada aparelho mostra a
  fonte do sistema, então o visual muda de um celular pro outro.
- Os tamanhos de texto são escritos solto pelo código (`text-[13px]`,
  `text-[11.5px]`, `text-[12.5px]`...), sem uma escala.
- O `Sheet` não fecha com o botão Voltar do Android.
- As notificações do service worker usam `tag: tipo`, então um aviso substitui
  o anterior do mesmo tipo (`public/lembretes-sw.js`).

---

## 5. Revisão crítica: o que fica, o que muda, o que sai

| Item de hoje | Decisão | Por quê |
|---|---|---|
| Aba **Perfil** na barra de baixo | **Sai da barra.** Vira o avatar no topo, que abre o menu da conta | É o padrão dos apps grandes, libera espaço pra aba Social e atende o pedido do usuário |
| Card "Jogador" no Perfil | **Fica**, vira o topo da nova tela Meu perfil | É identidade do app |
| "Meus dados" (janela) | **Vira a tela Editar perfil**, com foto | Editar perfil é tela, não gaveta |
| "Metas de dieta" | **Vai pra Configurações → Saúde e dieta**, com atalho na Dieta | É ajuste de dieta, não identidade |
| Aparência | **Configurações → Preferências** | |
| Lembretes | **Configurações → Lembretes e notificações**, com atalho no menu da conta | |
| Saúde (diabetes, sódio, restrições) | **Configurações → Saúde e dieta** | |
| Catálogos (Programas, Exercícios, Alimentos, Plano alimentar) | **Saem do Perfil.** Programas e Exercícios ficam no Treino, Alimentos e Plano alimentar na Dieta. No PC continuam na barra lateral | Ficam onde a pessoa procura |
| Amigos e Equipe no Perfil | **Viram a aba Social** (a Equipe aparece dentro do Social e no menu da conta) | O social vira pilar |
| **"Sua conta e sincronização"** (passos 1 e 2) | **Sai.** No lugar entra a tela **Conta e segurança**, com o estado da sincronização numa linha ("Tudo sincronizado, há 2 min") e "Sincronizar agora" como ação pequena | A sincronização é automática, e o passo a passo é herança do tempo em que era manual |
| **Baixar backup** (JSON) | **Fica, mas escondido e com outro nome:** "Exportar meus dados", em Configurações → Seus dados | (1) A LGPD dá direito de levar os dados, e a Política de privacidade promete isso nesse botão. (2) Quem usa **sem conta** não tem outra rede de segurança. (3) O usuário já perdeu dados uma vez. Só não precisa estar na cara |
| **Restaurar backup** | **Fica em "Avançado"**, dentro de Seus dados, com a confirmação de hoje | É raro, mas é o caminho de quem usa sem conta e troca de celular. Com conta, a nuvem já resolve |
| Lembrete "último backup há X dias" | **Só pra quem não tem conta** | Com conta, ele só assusta à toa |
| Apagar tudo | **Configurações → Seus dados → zona de perigo** | |
| Política de privacidade | **Configurações → Seus dados**, e o link no rodapé da Entrada | |
| Card "Instalar app" no topo do Perfil | **Vira um aviso que se pode dispensar na Home**, mais o item em Configurações | |
| Rodapé "seus dados ficam no seu aparelho" | **Vai pra Configurações → Sobre** | |
| Campo "Seu nome no cartão" na tela de Amigos | **Sai.** O nome é um só (`perfil.nome`), editado em Editar perfil | Hoje são dois lugares pra editar o mesmo campo |
| Explicações longas em Amigos, Entrada e Sua conta | **Encurtar.** Uma linha de legenda, o resto num "Saiba mais" | |
| Tela de Entrada | **Refeita** (Fase 7): Google primeiro, depois e-mail, depois "Usar sem conta" | |
| "Usar só neste aparelho" | **Fica** (renomeado pra "Usar sem conta") | O app é offline-first; exigir conta quebraria o uso na academia |
| Código de recuperação | **Fica pra conta com senha.** Conta só do Google não precisa | |
| Diário (glicemia) como 6ª aba | **No celular vira uma aba interna da Dieta** ("Refeições" e "Glicemia"). A rota `/diario` continua existindo e, no PC, ele segue na barra lateral | Seis abas não cabem bem em 360px |
| Faixa "Treino em andamento" | **Vira um mini-player** com nome, cronômetro e séries feitas | Mais compacto e útil, no padrão dos apps de música |

**O que está faltando** (entra no plano): foto de perfil, menu da conta, tela de
conta, estado da sincronização visível, login com Google, trocar senha estando
logado, "sair dos outros aparelhos", presença online, treino ao vivo, chat,
reações, feed de atividade, ranking da semana entre amigos, central de
notificações (o sino), fonte carregada de verdade, escala de texto, Voltar
fechando janelas no Android e esqueletos de carregamento.

---

## 6. Nova arquitetura de informação

### 6.1 Navegação no celular

**Barra de baixo (5 abas):** Início · Treino · Dieta · Progresso · Social

```
┌───────────────────────────────────────┐
│ Bom dia,                    [sino•] (A)│  ← sino com contador; (A) = avatar
│ Ana                                    │     tocar no avatar abre o menu
│                                        │
│   ... conteúdo da tela ...             │
│                                        │
│ ┌────────────────────────────────────┐ │
│ │ ● Peito e Tríceps  23:41  8/18   › │ │  ← mini-player do treino
│ └────────────────────────────────────┘ │
├───────────────────────────────────────┤
│  (casa)  halter  prato  barras  pessoas³│  ← aba ativa com "pílula" atrás
│  Início  Treino  Dieta  Progresso Social│     do ícone, na cor da seção
└───────────────────────────────────────┘
```

- **Barra de topo** nas 5 telas de aba: título grande à esquerda (na Home, a
  saudação e o nome) e, à direita, o **sino** (central de notificações) e o
  **avatar** (menu da conta). No PC o sino e o avatar ficam só na barra lateral,
  pra não aparecer duas vezes.
- Telas internas continuam com o `Cabecalho` de hoje (voltar, título e ação).
- **Quem tem diabetes tipo 1:** a Dieta ganha um controle segmentado no topo,
  "Refeições" e "Glicemia". "Glicemia" leva a `/diario`, e a aba Dieta continua
  acesa lá. O atalho "+ Medir" da Home continua.

### 6.2 Navegação no PC (encaixe na `BarraLateral` da outra sessão)

```
┌──────────────────┬──────────────────────────────────────────┐
│ OneMore   [sino•]│                                          │
│                  │                                          │
│ (casa) Início    │                                          │
│ halter Treino    │          conteúdo (largura por rota,      │
│ prato  Dieta     │          ver src/lib/layout.ts)           │
│ gota   Diário*   │                                          │
│ barras Progresso │                                          │
│ pessoas Social ³ │                                          │
│ ──────────────── │                                          │
│ Exercícios       │                                          │
│ Programas        │                                          │
│ Alimentos        │                                          │
│ ──────────────── │                                          │
│ [card do treino] │                                          │
│ (A) Ana        ⌃ │  ← abre o mesmo menu da conta, pra cima   │
└──────────────────┴──────────────────────────────────────────┘
```

- \* Só pra quem ligou diabetes tipo 1.
- O "Social" entra no lugar dos atalhos "Amigos" e "Equipe".
- O rodapé da barra lateral ganha um botão com avatar e nome, que abre o menu
  da conta **pra cima**, ancorado nele.

### 6.3 Mapa de rotas

Rotas novas estão marcadas com **(nova)**. Toda rota antiga continua abrindo,
porque existem links de convite, atalhos do ícone e notificações apontando pra
elas.

| Rota | Tela | Largura no PC | Observação |
|---|---|---|---|
| `/` | Início | larga | ganha sino e avatar |
| `/treinos/...` | Treino | larga | ganha links pra Programas e Exercícios no topo |
| `/dieta`, `/dieta/plano`, `/alimentos` | Dieta | larga | segmentado "Refeições/Glicemia" pra quem tem T1 |
| `/diario` | Diário | estreita | aba Dieta acesa no celular |
| `/progresso` | Progresso | larga | |
| `/social` **(nova)** | Social: Amigos, Atividade e Conversas | larga | aba interna na query: `?aba=atividade` |
| `/social/adicionar` **(nova)** | Adicionar amigo, seu código, QR (opcional) | estreita | |
| `/social/amigo?id=` **(nova)** | Perfil do amigo | estreita | |
| `/social/ao-vivo?id=` **(nova)** | Treino do amigo ao vivo | estreita | |
| `/social/conversa?id=` **(nova)** | Chat | larga no PC (lista + conversa); tela cheia no celular | **sem abas embaixo no celular** |
| `/notificacoes` **(nova)** | Central do sino | estreita | |
| `/amigos` | **redireciona** pra `/social` | | `/amigos?convite=X` vai pra `/social/adicionar?convite=X`. **Obrigatório:** é o link que as pessoas já compartilharam |
| `/equipe/...` | Equipe (treinador e aluno) | como hoje | acessível pelo Social e pelo menu da conta |
| `/perfil` | **Meu perfil** (vitrine) | estreita | mesma rota, conteúdo novo |
| `/perfil/editar` **(nova)** | Editar perfil (foto e dados) | estreita | |
| `/conta` **(nova)** | Conta e segurança | estreita | |
| `/configuracoes` **(nova)** | Configurações | estreita | |
| `/configuracoes/dados` **(nova)** | Seus dados (exportar, importar, apagar) | estreita | |
| `/configuracoes/privacidade-social` **(nova)** | O que os amigos veem | estreita | pode ser uma janela, se ficar melhor |
| `/lembretes` | Lembretes | estreita | o "voltar" passa a levar pra `/configuracoes` |
| `/privacidade` | Política | estreita | |

Também é preciso:
- **`src/lib/secoes.ts`:** criar a seção `social` com cor própria (sugestão:
  `--secao-social: var(--color-accent-2)`, o azul-ciano). A seção `perfil`
  passa a cobrir `/perfil`, `/conta` e `/configuracoes`. `/diario` continua
  rosa.
- **`src/components/Cabecalho.tsx`, função `paiDe`:** atualizar os pais.
  `/lembretes` e `/privacidade` sobem pra `/configuracoes`; `/social/*` sobe
  pra `/social`; `/perfil/editar` sobe pra `/perfil`; `/conta` e
  `/configuracoes` sobem pra `/perfil`.
- **`src/lib/layout.ts`:** separar `temNavegacao` em duas funções.
  `temAbas(caminho)` vale pro celular e é `false` também no chat.
  `temBarraLateral(caminho)` vale pro PC. Atualizar `LARGAS` e os testes.
- **Manifesto PWA** (`vite.config.ts`, `shortcuts`): acrescentar "Social".

### 6.4 Menu da conta (o "menuzinho por cima")

Abre ao tocar no avatar: no celular, ancorado no canto de cima à direita; no PC,
pra cima a partir do rodapé da barra lateral. Largura `min(320px, 100vw - 24px)`.

```
┌──────────────────────────────────┐
│ (foto)  Ana Souza                │
│         ana@email.com            │  ← ou "Sem conta · só neste aparelho"
│         Nível 12 · Rank B   [☁✓] │  ← ícone do estado da sincronização
├──────────────────────────────────┤
│ [pessoa]   Meu perfil            │
│ [pessoas]  Social             3  │  ← contador de mensagens e convites
│ [apito]    Treinador / Equipe    │  ← "Meus alunos" se for treinador
├──────────────────────────────────┤
│ [cadeado]  Conta e segurança     │
│ [engrenag] Configurações         │
│ [sino]     Lembretes             │
├──────────────────────────────────┤
│ [porta]    Sair                  │  ← sem conta: botão "Entrar ou criar conta"
└──────────────────────────────────┘
```

- **Estados da sincronização no ícone:**
  - ☁✓ "Tudo sincronizado, há 2 min";
  - ☁… "Sincronizando";
  - ☁⨯ "Sem internet, sincroniza quando voltar";
  - ☁! "A última tentativa falhou" (toque leva a `/conta`).
  Ler de `ultimoSync()` e `ultimaFalhaSync()`. Pra a tela atualizar sozinha,
  acrescente um evento (por exemplo `window.dispatchEvent(new Event('onemore:sync'))`)
  ao fim de cada rodada em `sync.ts`, **sem mudar a lógica**.
- **Sair:** pede confirmação ("Sair da conta? Seus dados continuam neste
  aparelho."). Usa `sair()` de `src/lib/sync.ts`, que já sincroniza antes de
  sair.
- **Acessibilidade:** o botão do avatar tem `aria-haspopup="menu"` e
  `aria-expanded`. O menu é `role="menu"` e cada item `role="menuitem"`. As
  setas ↑/↓ e as teclas Home/End navegam, Esc fecha e devolve o foco ao avatar,
  e tocar fora fecha.
- **Animação:** cresce a partir do avatar (escala de .96 a 1 com opacidade),
  em 140ms. Com `prefers-reduced-motion`, aparece sem animar.

---

## 7. Design system

Não dá pra reescrever o app inteiro de uma vez. Crie a base e use em **toda
tela nova ou remodelada** neste plano; o resto migra aos poucos.

### 7.1 Tipografia
- **Carregar a Inter de verdade**, hospedada no próprio site: pacote
  `@fontsource-variable/inter`, importado em `main.tsx`. A CSP já permite
  `font-src 'self'`. Ligue `font-feature-settings: "cv11", "ss01"` e
  `font-variant-numeric: tabular-nums` nos números (cronômetro, carga, kcal).
- **Escala de texto** como `@utility` no `index.css` (os nomes são sugestão):

  | utilidade | tamanho/altura | peso | uso |
  |---|---|---|---|
  | `texto-display` | 28/34 | 900 | título grande de aba, nome no perfil |
  | `texto-titulo` | 20/26 | 800 | título de tela interna, de janela |
  | `texto-subtitulo` | 16/22 | 700 | título de card |
  | `texto-corpo` | 15/22 | 500 | texto padrão |
  | `texto-apoio` | 13/18 | 500 | legenda, linha de baixo de item |
  | `texto-mini` | 11/14 | 700, maiúsculas, espaçado | rótulo de seção, badge |

### 7.2 Espaço, raio e superfície
- Grade de 4px. Margem da página: 16px no celular, 24px no PC.
- Raios: card 16 (`rounded-2xl`), item de lista dentro de card 0, botão 12,
  chip e pílula `full`, menu e janela 20.
- Item de lista com **altura mínima de 52px**, ícone num quadrado de 32px
  (`rounded-lg`) com a cor da seção a 15% de fundo, no estilo dos ajustes de
  celular.
- Elevação: o tema é escuro, então a profundidade vem da superfície
  (`bg`, depois `bg-soft`, depois `surface`, depois `surface-2`) e da borda
  `line`. Sombra forte só em menu e diálogo.

### 7.3 Cores de presença (novos tokens)
- `--color-online`: verde (pode reusar `--color-good`). Bolinha cheia.
- `--color-treinando`: a cor de destaque (`--color-accent`). Anel pulsando em
  volta do avatar.
- Offline: sem bolinha. A legenda diz "visto há 3 h".

### 7.4 Movimento
- Durações de 120 a 200ms com `ease-out`. Nada passa de 300ms, fora as
  comemorações que já existem.
- Troca de aba: o React Router 7 tem a prop `viewTransition` em
  `Link`/`NavLink`. Use pra um *cross-fade* curto entre abas. Confira que não
  briga com o `AoTrocarDeRota` (que rola a página pro topo) e que, sem suporte
  do navegador, tudo funciona igual.
- Tudo respeita `@media (prefers-reduced-motion: reduce)`.

### 7.5 Ícones (`src/components/Icone.tsx`)
Mantenha o conjunto próprio (`viewBox` 24, traço `currentColor`, espessura 1.9).
**Não** misture com uma biblioteca de ícones, que teria outro traço.

- **Ícones novos:** `sino`, `balao` (chat), `engrenagem`, `sair`, `camera`,
  `imagem`, `cadeado`, `nuvem`, `nuvemOk`, `nuvemErro`, `pessoaMais`
  (adicionar amigo), `pessoas` (aba Social), `enviar` (avião de papel),
  `maisVertical` (⋯), `olho`, `olhoFechado`, `link`, `qr`, `chevronDireita`,
  `chevronBaixo`, `apito` (treinador), `exportar`, `importar`, `info`,
  `coracao` (saúde), `alvo` (metas), `celular` (instalar).
- **Versão cheia** pra aba ativa (`casa`, `halter`, `prato`, `barras`,
  `pessoas`): uma prop `cheio` no `Icone`, ou um segundo mapa.
- **Logo do Google:** componente separado (`src/components/LogoGoogle.tsx`), o
  "G" oficial de quatro cores, usado só no botão de login. Siga as regras de
  marca do Google pra botões de login:
  https://developers.google.com/identity/branding-guidelines

### 7.6 Componentes novos (API sugerida)

Ficam em `src/components/`. Prefira arquivos pequenos.

```tsx
// Avatar.tsx: foto, ou iniciais numa cor fixa por pessoa (hash do id ou nome)
<Avatar nome="Ana Souza" foto={dataUrl | undefined} tamanho="xs"|"sm"|"md"|"lg"|"xl"
        presenca="online"|"treinando"|undefined anel={corDoRank?} />
// xs 24 · sm 32 · md 40 · lg 56 · xl 96. alt/aria-label = nome.
// "treinando" desenha o anel pulsando (anim-ring ja existe no CSS)

// Menu.tsx: menu suspenso acessivel, ancorado num botao
<Menu aberto onFechar ancora={ref} lado="baixo-direita"|"cima-esquerda">
  <Menu.Cabecalho>...</Menu.Cabecalho>
  <Menu.Item icone="pessoa" onClick|to="/perfil" contador={3} perigo>Meu perfil</Menu.Item>
  <Menu.Divisor />
</Menu>

// ListaItem.tsx: substitui Linha e LinhaLink do Perfil.tsx
<Grupo titulo="Preferências">
  <ListaItem icone="cor" corIcone="var(--secao-perfil)" titulo="Aparência"
             sub="Roxo, seções coloridas" to="/..." | onClick
             direita={<Switch/> | <Badge/> | 'chevron'} perigo />
</Grupo>

// BarraTopo.tsx: topo das 5 abas (substitui Titulo nessas telas)
<BarraTopo titulo="Treino" sub="4 rotinas" acoes={<BotaoIcone .../>} />
// Mostra o sino e o avatar so no celular (lg:hidden). Opcional: ao rolar,
// o titulo grande some e aparece uma barra compacta grudada no topo, com
// desfoque (sentinela com IntersectionObserver)

// BotaoIcone.tsx: alvo de 44px, aria-label obrigatorio, contador opcional
<BotaoIcone icone="sino" rotulo="Notificações" contador={2} onClick />

// Badge.tsx: contador (1..99+) ou ponto
// Segmentado.tsx: controle segmentado (Amigos | Atividade | Conversas),
//   role="tablist" e setas do teclado
// Esqueleto.tsx: blocos com shimmer (a keyframe shimmer ja existe) pra
//   lista de amigos, conversas e perfil do amigo
```

`Card`, `Btn`, `Sheet`, `Confirmar`, `Chip`, `Switch` e `Vazio` de
`src/components/ui.tsx` continuam e devem ser reaproveitados.

### 7.7 Acessibilidade (checar em toda fase)
- Contraste: `muted` (#9b91bd) sobre `bg` (#0a0714) passa. Não use `muted`
  abaixo de 11px.
- Foco visível (`focus-visible:ring-2 ring-accent/60`) em todo item clicável.
- A navegação tem `aria-label="Principal"`. O `NavLink` já põe
  `aria-current="page"`.
- O chat tem `aria-live="polite"` pra mensagem nova.
- Toda imagem de avatar tem `alt` com o nome.

---

## 8. Fases de execução

A ordem foi pensada pra cada fase ficar de pé sozinha e pra coisa que depende do
usuário (Google) vir por último. **Um commit (ou mais) por fase.**

### F0: Pré-voo (sem commit)
1. Confirme que a obra de responsividade está commitada (seção 1).
2. Rode `npm install`, `npm test`, `npm run lint` e `npm run build:site`, e
   anote o estado de partida (o que já falha antes de você mexer).
3. Leia: `App.tsx`, `layout.ts`, `ui.tsx`, `index.css`, `Perfil.tsx`,
   `Amigos.tsx`, `Equipe.tsx`, `Entrada.tsx`, `lib/sync.ts` (só a parte da
   API, linhas ~230 a 440), `lib/amigos.ts`, `lib/cartao.ts`,
   `servidor/api.js`, `servidor/amigos.js`, `servidor/auth.js`,
   `servidor/push.js` e `public/lembretes-sw.js`.
4. Monte a API falsa em memória (regra 6) com o que já existe: `/api/eu`,
   `/api/sessao`, `/api/amigos` e `/api/envios`. Você vai crescendo ela a cada
   fase.

### F1: Fundação visual
**Objetivo:** a base do design system, sem mudar o comportamento das telas.

1. Instalar e carregar `@fontsource-variable/inter`, e ajustar `--font-sans`.
2. Criar a escala de texto e os tokens de presença no `index.css` (seções 7.1
   e 7.3).
3. Criar os ícones novos e a variante cheia (7.5) e o `LogoGoogle.tsx`.
4. Criar `Avatar`, `Menu`, `ListaItem` com `Grupo`, `BotaoIcone`, `Badge`,
   `Segmentado`, `Esqueleto` e `BarraTopo` (7.6).
5. **Voltar do Android fecha janela e menu:** ao abrir `Sheet`/`Menu`,
   `history.pushState({ sobreposicao: true }, '')`; no `popstate`, fechar.
   Ao fechar pela interface, `history.back()` se o estado do topo ainda for o
   nosso. **Cuidado com o HashRouter:** teste abrir janela, apertar Voltar,
   abrir de novo, fechar pelo X e navegar, e confira que nenhuma rota é pulada.
   Se ficar frágil, deixe pra F8.

**Aceite:** build e testes verdes; o app com a cara de antes, só com a fonte
nova; uma página temporária de demonstração (não commitar) mostrando cada
componente em 375px e 1280px.

### F2: Navegação nova
**Objetivo:** abas novas, barra de topo, menu da conta e mini-player, no celular
e no PC.

1. **`TabBar` nova (celular):**
   - 5 abas: Início, Treino, Dieta, Progresso, Social.
   - Altura de 60px mais a área segura, fundo `bg/90` com desfoque e borda
     superior `line/60`.
   - Aba ativa: uma pílula de 56×32 atrás do ícone, com a cor da seção a 18%;
     ícone cheio na cor da seção; rótulo de 11px em negrito na mesma cor.
     Inativa: tudo em `muted`.
   - Contador no Social (mensagens não lidas mais convites); o sino soma
     também os envios recebidos.
   - **Tocar na aba que já está ativa:** se estiver numa subrota (ex.
     `/treinos/abc`), volta pra raiz da aba; se já estiver na raiz, rola pro
     topo com suavidade.
   - `vibrar(8)` ao trocar de aba.
   - **Esconder quando o teclado está aberto** (chat e formulários): escute
     `visualViewport` `resize` e, se a altura cair mais de 150px, ponha uma
     classe no `body`.
   - Some nas rotas em que `temAbas()` é `false` (Sessão, impressão e chat).
2. **Diário pra quem tem T1:** o segmentado "Refeições/Glicemia" no topo de
   `/dieta` e `/diario`; a aba Dieta acende em `/diario`. A rota e os atalhos
   não mudam.
3. **`BarraTopo`** em Início, Treinos, Dieta, Progresso, Diário e Social,
   substituindo `Titulo` nessas telas. Na Home, a saudação e o nome ficam à
   esquerda e o sino e o avatar à direita; o chip da sequência fica perto da
   saudação.
4. **Menu da conta** (seção 6.4), aberto pelo avatar da `BarraTopo` e, no PC,
   pelo rodapé da `BarraLateral`. Ainda sem as telas de F3, os itens apontam pra
   rota de hoje mais próxima (`/perfil`, `/amigos`).
5. **`BarraLateral` (PC):** trocar os `ATALHOS` Amigos/Equipe pelo item
   "Social"; pôr Programas junto de Exercícios e Alimentos; sino no topo, ao
   lado do nome do app; botão de avatar e nome no rodapé abrindo o menu pra
   cima. **Mexa só no necessário** na barra que a outra sessão fez.
6. **Mini-player do treino** (celular), no lugar da `BarraSessao`:
   - Mostra nome da rotina, cronômetro vivo (a partir de `sessao.inicio`), as
     séries feitas e o total, e uma seta "voltar".
   - Fica acima das abas.
   - No PC continua o card da barra lateral, que pode ganhar o mesmo
     cronômetro.
7. **Rota `/social`** provisória, mostrando a tela de Amigos de hoje, pra a aba
   já funcionar. **Redirecionar `/amigos` pra `/social`, mantendo
   `?convite=`.**
8. Atualizar `secoes.ts`, `Cabecalho.paiDe` e `layout.ts`, com testes.

**Aceite:**
- 5 abas sem aperto em 360px.
- Menu abre e fecha por toque, teclado e Voltar.
- `#/amigos?convite=ABCD2345` ainda abre o convite.
- Treino em andamento aparece no mini-player e volta pra Sessão.
- No PC a barra lateral mostra o Social e o menu da conta.

### F3: Perfil, Editar perfil, Conta e Configurações
**Objetivo:** desmontar a gaveta do `Perfil.tsx` em telas com propósito, e criar
a foto de perfil.

1. **Foto de perfil:**
   - Novos campos opcionais em `Perfil` (`src/db/types.ts`):
     `foto?: string` (data URL de 256px) e `fotoMini?: string` (96px, a que
     vai no cartão).
   - `src/lib/imagem.ts`: `reduzirFoto(arquivo, lado, qualidade)` com
     `createImageBitmap` e canvas. Recorte quadrado no centro, saída
     `image/webp` (se o navegador devolver PNG, cai pra `image/jpeg` com
     qualidade 0.82), mirando de 15 a 30 KB a de 256px e menos de 8 KB a de
     96px.
   - Entrada por `<input type="file" accept="image/*">` (no celular oferece
     câmera e galeria). **Não** use `capture`, que força a câmera.
   - Prévia antes de salvar, com as opções "Usar esta foto", "Trocar" e
     "Remover foto". Um editor de recorte (arrastar e pinçar) é opcional e
     fica pra depois.
   - A sincronização é campo a campo (`salvarPerfil` carimba `camposEm`, e
     `fundir.ts` decide por carimbo), então os campos novos já viajam pela
     nuvem. **Escreva um teste em `fundir.test.mjs`** provando que `foto`
     funde como os outros campos, e confira que nada no servidor
     (`putDados`) recusa um perfil por tamanho.
   - Confira que `servidor/equipe.js` → `dadosDoAluno` **não** passa `foto`
     pro treinador (a lista é fechada, então não deve passar). O treinador vê
     a mini pelo cartão.
2. **`/perfil` (Meu perfil, a vitrine):**
   ```
   Meu perfil                                [engrenagem]
            (foto 96, com o anel na cor do rank)  [lápis]
            Ana Souza
            ana@email.com · Entrou com Google
     [ Nível 12 ]  [ Rank B ]  [ 9 dias seguidos ]
     barra de XP: faltam 340 XP pro nível 13
     [ Editar perfil ]
     NÚMEROS     Treinos 128 · Recordes 34 · Melhor sequência 21
     CONQUISTAS  grade com as do perfil.conquistas (as que faltam esmaecidas)
     COMO SEUS AMIGOS TE VEEM  prévia do cartão; "O que eles veem ›"
   ```
   Os números vêm do que já existe (`useNivel`, `streakVivo`,
   `coletarStats`). Veja como o Progresso mostra as conquistas e reaproveite,
   sem duplicar a lógica. Sem conta, a linha do e-mail vira "Sem conta, dados
   só neste aparelho", com um botão "Criar conta".
3. **`/perfil/editar`:** foto, nome, sexo, nascimento, altura, peso, nível de
   atividade e meta de treinos por semana. É o `SheetDados` de hoje virando
   página, com a mesma regra de salvar (`salvarPerfil`) e o mesmo resumo de
   metabolismo. Botão "Salvar" fixo embaixo; sair com alteração sem salvar
   pergunta antes.
4. **`/conta` (Conta e segurança):**
   - **Com conta:** card com avatar, e-mail e como entra ("Google" e/ou
     "E-mail e senha").
   - **Sincronização:** uma linha de estado (seção 6.4), com
     "Sincronizar agora" pequeno ao lado. A falha, se houver, aparece em
     vermelho com a hora. O passo a passo antigo some.
   - **Segurança:**
     - "Trocar senha" (pede a atual e a nova; rota nova, ver seção 9);
     - "Criar senha" (só pra conta que entrou pelo Google e não tem senha);
     - "Código de recuperação" (só pra conta com senha; gerar novo, com o
       `CodigoRecuperacao` de hoje);
     - "Sair dos outros aparelhos" (rota nova).
   - **Google:** "Conectar ao Google" se ainda não conectou, ou
     "Desconectar" (só se a conta tiver senha). Entra de verdade na Fase 7;
     até lá fica escondido.
   - Botão "Sair" (com confirmação).
   - **Zona de perigo:** "Excluir minha conta", com o fluxo de hoje (senha).
     Conta só do Google confirma digitando o e-mail (Fase 7).
   - **Sem conta:** card "Crie sua conta" com os 3 ganhos numa linha cada
     (backup automático, usar no celular e no PC, amigos e treinador), botão
     do Google (Fase 7) e "Entrar com e-mail" abrindo o formulário. Reaproveite
     `ContaDiferente`: o aviso de "dados deste aparelho são de outra conta"
     **tem que** continuar aparecendo antes de qualquer sincronização.
5. **`/configuracoes`:**
   ```
   PREFERÊNCIAS
     Aparência                  Roxo · seções coloridas      ›   (SheetAparencia)
     Lembretes e notificações   Água, refeição, treino       ›   (/lembretes)
   SAÚDE E DIETA
     Metas de dieta             2.400 kcal · P 160 C 250 G 70 ›  (SheetMetas)
     Saúde                      Diabetes T1 ligado           ›   (SheetSaude)
   SOCIAL
     O que os amigos veem       Online e treino visíveis     ›   (F5)
   DADOS
     Seus dados                 Exportar, importar, apagar   ›
     Política de privacidade                                 ›
   APP
     Instalar o app                                         (CardInstalar)
     Sobre o OneMore            versão, créditos             ›
   ```
   As janelas que já existem (`SheetAparencia`, `SheetMetas` e o `SheetSaude`
   de dentro do `Perfil.tsx`) continuam sendo janelas, só que abertas daqui.
   Mova `SheetSaude`, `Hipertensao` e `Restricoes` pra arquivos próprios em
   `src/components/`.
6. **`/configuracoes/dados` (Seus dados):**
   - Uma linha de topo: "Com conta, tudo é salvo na nuvem sozinho."
   - "Exportar meus dados" (o `baixarBackup` de hoje). Sem conta, mostra
     também "último arquivo há X dias".
   - "Avançado": "Importar de um arquivo", com o mesmo `Confirmar` e o mesmo
     texto de hoje.
   - Zona de perigo: "Apagar tudo", com a mesma lógica de `pedirApagar`
     (conta contra local).
7. **Créditos:** o README diz que o crédito da licença das ilustrações aparece
   no rodapé de "Perfil → Exercícios". Confira onde ele está de fato e
   garanta que continua aparecendo (em Exercícios e em Sobre).
8. **Catálogos:** links pra Programas e Exercícios no topo de Treinos (se a
   outra sessão já não pôs) e pra Alimentos e Plano alimentar na Dieta.
9. **Aviso de instalar** na Home: aparece uma vez, some com "Agora não" e não
   volta por 30 dias. Usa `CardInstalar` e `lib/instalar.ts`.
10. **Aviso de conta pra quem usa sem conta:** depois de 7 dias de uso com
    pelo menos 3 treinos, um card na Home: "Seus treinos estão só neste
    aparelho. Crie uma conta pra não perder." Some com "Agora não" e volta em
    30 dias.
11. Atualizar a **Política de privacidade** (seção 10): onde fica exportar,
    a foto.

**Aceite:**
- `Perfil.tsx` fica pequeno: só a vitrine.
- Toda função que existia continua alcançável, e o caminho até ela está na
  tabela da seção 5.
- A foto aparece no avatar do topo, no menu, no perfil e no Editar.
- Foto trocada no celular aparece no PC depois da sincronização.
- Sem conta, a tela "Conta" convida a criar conta.

### F4: Social, parte 1 (hub, perfil do amigo, atividade e ranking)
**Objetivo:** a aba Social de verdade, ainda **sem** presença e chat. Usa só o
que o servidor já tem, mais a foto no cartão.

1. **Foto no cartão:**
   - `src/lib/cartao.ts`: `Cartao` ganha `foto?: string` (vem da `fotoMini`,
     e só se a preferência `social.foto` não for `false`).
   - `servidor/amigos.js` → `validarCartao`: aceita `foto` se for string
     `^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$` com até 16.000
     caracteres; se não for, descarta o campo (e não o cartão inteiro).
   - Subir `LIMITE_CORPO_CARTAO` (`servidor/api.js`) de 16 KB pra 32 KB.
   - Testes em `cartao.test.mjs` e `amigos.test.mjs`: aceita foto válida;
     descarta foto gigante, `javascript:`, `data:text/html` e SVG
     (**não aceitar `image/svg+xml`**, que pode carregar script).
2. **`src/lib/social.ts`:** fica com a API do social. Pode mover as funções de
   `lib/amigos.ts` pra cá, deixando o `lib/amigos.ts` só reexportando, pra não
   quebrar imports. **Store do social** em `src/state/social.ts` (Zustand):
   amigos, cartões, carregado/erro, mais os contadores que a F5 e a F6 vão
   preencher.
3. **`/social`**, com o segmentado **Amigos · Atividade · Conversas** (a aba de
   Conversas aparece na F6):
   ```
   Social                          [pessoaMais] [sino] (A)
   [ Amigos | Atividade | Conversas ]

   RANKING DA SEMANA                                    ver tudo ›
     1 Leo · 5 treinos   2 Você · 4   3 Ana · 3

   AMIGOS
     (B) Bia      Treinou ontem · Costas              [balão]
     (R) Rui      Treinou há 3 dias · Pernas          [balão]
     ...
   [ + Convidar amigos ]       ← card grande quando tiver menos de 3 amigos
   ```
   - Linha do amigo: `Avatar` md, nome e uma linha de estado. Sem presença
     (F5) o estado é o que o cartão dá: "Treinou hoje" ou "ontem · nome do
     treino" (`quandoFoi`), ou "N dias seguidos". O botão do balão fica
     desabilitado até a F6.
   - **Ranking da semana:** você e os amigos, ordenados por
     `treinosNaSemana(cartao, hoje)` (já existe em `cartao.ts`), desempate
     pela sequência. Medalhas pros 3 primeiros e você sempre visível. Tocar
     abre a lista inteira numa janela.
   - **Atividade (feed):** junta `cartao.ultimos` de todos os amigos, em ordem
     de dia (do mais novo pro mais velho), e mostra recordes novos como cards
     especiais. Cada card tem avatar, nome, "Pernas · ontem", séries, volume e
     minutos. As reações entram na F6.
   - **Sem conta:** um vazio bonito com "Entre pra ver seus amigos" e botão pra
     `/conta`. **Offline:** "Sem conexão. Seus treinos continuam
     funcionando." e "Tentar de novo".
   - **Carregando:** `Esqueleto` com 4 linhas de amigo.
   - **PC:** duas colunas, amigos e ranking à esquerda, atividade à direita.
4. **`/social/adicionar`:**
   - "Digite o código do amigo" (o campo de hoje);
   - "Seu código", com mandar convite, trocar e desligar (o de hoje);
   - o aviso de convite aberto por link (`?convite=`).
   - **QR code é opcional:** se quiser, gere o SVG localmente com uma
     biblioteca pequena e sem dependências (avalie o tamanho no pacote) ou
     deixe pra depois.
5. **`/social/amigo?id=` (perfil do amigo):**
   ```
   ‹  Ana                                         [⋯]
            (foto xl, com anel se estiver treinando)
            Ana Souza
            Nível 14 · Rank A · 12 dias seguidos
     [ Mensagem ]  [ Chamar pra treinar ]  [ Mandar treino ]
     ESTA SEMANA   3 de 4 treinos   (grade de 4 semanas, gradeDeDias)
     ÚLTIMOS TREINOS  (cards)
     MAIORES CARGAS
   ```
   - "Mensagem" e "Chamar pra treinar" ficam desabilitados até a F6.
   - "Mandar treino" usa o `SheetEnviar` que já existe.
   - O menu ⋯ tem "Desfazer amizade", com o `Confirmar` e o texto de hoje.
   - Reaproveite as partes do `CartaoTreino.tsx`. O cartão grande pode
     continuar existindo dentro do perfil do amigo, mas a lista do hub usa a
     linha compacta.
6. **Equipe dentro do Social:**
   - Se a pessoa é aluna, um card "Seu treinador: Nome" no topo do hub, que
     leva a `/equipe`.
   - Se é treinadora, um card "Seus alunos (N)".
   - Se não é nenhum dos dois, um item discreto no fim: "Treinar com um
     personal ›".
7. Apagar a tela `Amigos.tsx` antiga, ou reduzi-la ao redirecionamento.

**Aceite:**
- Com 0, 1 e 10 amigos (dados falsos), o hub fica bom em 375px e 1280px.
- Convite por link funciona do começo ao fim.
- A foto do amigo aparece.
- O ranking bate com os cartões.
- Nada de e-mail, dieta ou saúde aparece pra amigos (os testes de
  `validarCartao` cobrem).

### F5: Presença online e treino ao vivo
**Objetivo:** ver quem está online e quem está treinando, e acompanhar o treino
do amigo em tempo quase real.

**Modelo (servidor):**
- Presença fica **em memória** (`Map` em `servidor/social.js`, processo único
  na Discloud), com prazo de validade: online vale 75s depois do último sinal;
  treinando vale 20 min depois da última atualização (o celular trava a tela
  no descanso, e o JS para). Some no restart, o que é aceitável pra presença.
- "Visto por último" é gravado numa tabela `presenca`, **no máximo uma
  escrita a cada 5 min por conta**, pra sobreviver a restart sem pesar no banco.
- Estados: `online`, `treinando`, `ausente` (saiu do app agora) e `oculto`
  (escolheu não mostrar).

**Rotas** (detalhes na seção 9):
- `PUT /api/social/pulso`: o sinal do aparelho, mais a resposta com tudo que
  a interface precisa (presença dos amigos, mensagens não lidas, versões dos
  cartões, envios pendentes). **Uma requisição a cada 20s** com o app na tela
  e logado; a cada 10s com o Social aberto; parado com o app em segundo plano.
- `GET /api/social/ao-vivo?id=`: a foto do momento do treino do amigo (só se
  for amigo e estiver mostrando).

**Cliente:**
1. **`iniciarPulso()`**, chamado no `App.tsx` ao lado de
   `iniciarSyncAutomatico`, só com conta. Se o servidor responder que a conta
   não usa social (sem amigos e sem código), pergunte de novo só de hora em
   hora, com a mesma ideia do `publicarCartao`.
   - Ao esconder o app (`visibilitychange` pra `hidden`), mande
     `estado: 'ausente'` com `fetch(..., { keepalive: true })`.
2. **Treino ao vivo:** um hook `useTreinoAoVivo()` montado no `App` observa
   `useSessaoAtiva()`. Quando a sessão muda (série feita, exercício trocado),
   monta a foto do momento e publica pelo pulso, com espera de 2s. Quando a
   sessão termina ou é cancelada, publica `estado: 'online'` sem treino.
   **Não mexa em `Sessao.tsx`** pra isso: observe o banco. Monte a foto a
   partir de `Sessao.series` (`SerieLog`, veja `src/db/types.ts`) e do mapa de
   exercícios.
   ```ts
   interface TreinoAoVivo {
     v: 1
     nome: string            // rotina, ate 60
     inicio: number          // ms
     feitas: number; total: number
     atual: number | null    // indice do exercicio em andamento
     exercicios: { nome: string; series: { carga: number; reps: number; feita: boolean }[] }[]
     // ate 25 exercicios e 15 series cada; o servidor corta o resto
   }
   ```
3. **Preferências de privacidade** em `perfil.social` (sincroniza entre os
   aparelhos):
   `{ online?: boolean; aoVivo?: boolean; foto?: boolean; mensagens?: boolean }`.
   Campo ausente conta como `true`.
   - `online: false` manda `estado: 'oculto'` e não mostra "visto por último".
   - `aoVivo: false` mostra "Treinando" sem os detalhes, e o `ao-vivo` do
     servidor devolve 403.
   - A tela `/configuracoes/privacidade-social` tem os quatro switches e a
     prévia do cartão: "Dieta, peso, saúde e e-mail nunca vão pros amigos".
4. **No hub:**
   - Faixa "Treinando agora" no topo: avatares com anel pulsando, e o toque
     abre o ao-vivo.
   - Bolinha verde de online.
   - Linha de estado: "Treinando Pernas · 23 min · 8/18", "Online" ou
     "Visto há 3 h".
   - Ordem: treinando, depois online, depois quem foi visto mais recente.
5. **`/social/ao-vivo?id=`:**
   ```
   ‹  Ana está treinando
      Peito e Tríceps                         ⏱ 34:12
      ████████░░░░░░░  8 de 18 séries
      ✓ Supino reto        80×10  80×9  80×8
      ▶ Crucifixo          16×12  ·  ·          ← atual em destaque
        Tríceps corda      ·  ·  ·
      Atualizado há 4 s
      [ Mandar força ]   [ Mensagem ]            ← F6
   ```
   - Consulta a cada 4s com a tela visível.
   - O cronômetro anda sozinho no aparelho, a partir de `inicio`.
   - Quando o treino acaba: "Terminou! 52 min · 9.340 kg", com o botão de
     reagir.
   - Se o amigo some (passou o prazo): "A Ana saiu do app. O treino pode
     continuar sem internet."

**Aceite:**
- Com dois navegadores (`localhost:5173` e `127.0.0.1:5173` são origens
  diferentes, cada uma com seu banco e seus cookies), começar um treino num
  aparece como "Treinando" no outro em até 20s.
- Marcar uma série aparece no ao-vivo em até cerca de 6s.
- Terminar tira o "Treinando".
- Desligar "online" esconde a presença.
- **Offline na academia, o treino funciona igual e sem erro na tela.**

### F6: Chat, reações e "chamar pra treinar"
**Objetivo:** conversa de 1 pra 1 entre amigos (e entre treinador e aluno),
com reações aos treinos e notificação push.

**Servidor:**
- Tabela `mensagens` (seção 9).
- Só conversa quem é **amigo** (`amizades`) ou tem **vínculo de equipe**
  (treinador e aluno: use a mesma checagem de `vinculo` em
  `servidor/equipe.js`).
- **Tipos de mensagem:**
  - `texto`: até 1.000 caracteres, limpos com o `textoLimpo` que já existe.
  - `reacao`: emoji de uma lista fechada (💪 🔥 👏 ❤️ 😮) com
    `ref: { dia, nome }` do treino.
  - `cutucar`: "Bora treinar?". Uma por amigo por hora.
  - `treino`: compartilhar um resumo de treino; `ref` com os campos de
    `TreinoCartao`.
- **Freio:** 30 mensagens por minuto por conta, além do freio geral.
- **Guarda:** apagar mensagens com mais de 180 dias num giro de hora em hora.
  Ao desfazer amizade (e sem vínculo de equipe), apagar a conversa dos dois
  lados; o texto do `Confirmar` avisa. Ao excluir a conta, o `on delete
  cascade` cuida.
- **Push de mensagem:**
  - Nova função em `servidor/push.js`, `avisarAgora(usuarioId, payload)`,
    que manda pra todas as inscrições da conta e trata inscrição morta igual
    ao `enviarTeste`.
  - Não manda se o destinatário está com aquela conversa aberta (o pulso
    informa `conversa: amigoId`) ou desligou `social.mensagens`.
  - O título é o nome do remetente (vem do cartão dele, `cartoes`), e o
    corpo é o texto cortado em 120 caracteres.
  - Payload: `rota: '#/social/conversa?id=<remetente>'`, `tag` = id da
    conversa.
- **`public/lembretes-sw.js`:** hoje usa `tag: tipo`. Passe a usar
  `tag: payload.tag ?? tipo`, senão uma mensagem da Ana apaga a notificação do
  Leo. Confira que o clique abre a rota certa (`notificationclick` já usa
  `data.rota`).

**Cliente:**
1. **`/social?aba=conversas`:** lista com avatar, nome, prévia da última
   mensagem, hora relativa e contador de não lidas. Ordem: a mais recente
   primeiro.
2. **`/social/conversa?id=`:**
   ```
   ‹ (A) Ana                        Treinando agora ›
   ──────────────── Hoje ────────────────
                        Bora treinar hoje?  18:02 ✓✓
   Já tô na academia 💪  18:05
     ┌ Ana reagiu 🔥 ao seu treino "Pernas" ┐
   ─────────────────────────────────────
   [💪][🔥][👏]  [ Mensagem...            ] [enviar]
   ```
   - No celular é tela cheia, sem abas embaixo. No PC são duas colunas: a
     lista de conversas e a conversa.
   - Bolhas: as suas à direita, na cor de destaque; as do amigo à esquerda,
     em `surface`.
   - Separador por dia, hora pequena e "visto" (dois tracinhos) quando
     `lida_em` estiver preenchido.
   - A caixa de texto cresce até 5 linhas. Enter envia no PC; Shift+Enter
     quebra linha. No celular, o botão envia.
   - **Teclado do celular:** use `100dvh` e `visualViewport` pra a caixa não
     ficar escondida atrás do teclado.
   - Consulta `?depois=` a cada 3s com a conversa aberta.
   - Rola pra baixo ao chegar mensagem, a não ser que a pessoa esteja lendo
     lá em cima; aí aparece "Nova mensagem ↓".
   - Carrega mais antigas (`?antes=`) ao chegar no topo.
   - **Envio otimista:** a bolha aparece na hora, apagada. Se falhar, mostra
     "Não enviada. Tocar pra tentar de novo".
   - Marca como lida ao abrir e ao chegar mensagem com a tela visível.
   - **Segurança:** o texto é renderizado **como texto**, nunca com
     `dangerouslySetInnerHTML`. Links não viram link clicável na v1. Se virar
     um dia, use `rel="noopener noreferrer"` e só `https:`.
3. **Reações no feed** (Atividade) e no perfil do amigo: a fileira 💪 🔥 👏
   embaixo de cada treino manda uma `reacao` com a `ref` do treino. Guarde no
   `localStorage` quais você já mandou, pra o botão ficar aceso.
4. **"Chamar pra treinar"** no perfil do amigo manda `cutucar`. Se o servidor
   responder 429, aparece "Você já chamou a Ana faz pouco tempo".
5. **"Mandar força"** no ao-vivo: uma `reacao` com `ref` do treino em
   andamento. Do outro lado, se a pessoa está na Sessão, aparece um toast
   discreto ("Leo mandou 💪"), **sem tirar o foco nem tocar som por cima do
   cronômetro**. Com o app fechado, vira push.
6. **Contadores:** o pulso traz `naoLidas` e `porAmigo`, que alimentam a aba
   Social, a aba Conversas, o sino e o item "Social" do menu da conta.
7. **Mensagem chegando com o app aberto** fora da conversa: toast "Ana: Bora
   treinar?" com a ação "Responder".
8. **`/notificacoes` (o sino):** v1 montada no aparelho, com três grupos:
   "Mensagens" (por amigo, com contador), "Recebidos" (os envios de treino e
   dieta pendentes, levando a Treinos ou Dieta, onde o `Recebidos` já trata) e
   "Novos amigos" (quem entrou desde a última visita, comparando `desde` com
   uma marca no `localStorage`). Tem "Marcar tudo como visto".

**Aceite:**
- Dois navegadores conversam.
- A mensagem chega em até cerca de 3s com o chat aberto.
- Com o app fechado chega push, e tocar no push abre a conversa certa.
- Quem não é amigo recebe 403.
- Texto com `<script>` aparece como texto.
- O freio de 30 por minuto funciona.
- Desfazer amizade apaga a conversa.
- Excluir a conta apaga as mensagens.

### F7: Login com Google e nova tela de Entrada
**Objetivo:** "Continuar com o Google" na Entrada e na tela Conta, e uma Entrada
mais limpa.

**Como funciona: o servidor faz o vai-e-volta com o Google (OAuth 2.0 com
código e PKCE), sem o script do Google na página.**
Por quê: a CSP só aceita script do próprio site. O botão e o "One Tap" do Google
exigiriam liberar script, iframe e conexão com `accounts.google.com` e afrouxar
o `Cross-Origin-Opener-Policy`. Pelo servidor nada disso muda, e o segredo
nunca chega ao navegador.

**Configuração** (no `.env.example` e nas Variáveis da Discloud):
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- `URL_PUBLICA` (ex. `https://seuapp.discloud.app`): é dela que sai o
  `redirect_uri`. **Não** monte essa URL a partir do cabeçalho `Host`, que dá
  pra forjar.
- Sem `GOOGLE_CLIENT_ID`, o Google fica desligado e o botão não aparece.

**Servidor** (novo `servidor/google.js`):
1. **`GET /api/config`** (público) devolve `{ google: boolean }`.
2. **`GET /api/google/entrar?voltar=<hash>&intencao=entrar|conectar`:**
   - Gera `state` (32 bytes), `code_verifier` (32 bytes em base64url) e
     `nonce`.
   - Guarda tudo, mais `voltar` e `intencao`, num cookie `onemore_google`
     (`HttpOnly`, `SameSite=Lax`, `Path=/api/google`, `Max-Age=600`, `Secure`
     com a mesma regra de `cookieSessao`).
   - `voltar` só vale se casar com `^#\/[A-Za-z0-9\-_/?=&]{0,200}$`; se não,
     vira `#/`. Isso evita redirecionamento aberto.
   - Redireciona (302) pra
     `https://accounts.google.com/o/oauth2/v2/auth` com `client_id`,
     `redirect_uri=URL_PUBLICA/api/google/retorno`, `response_type=code`,
     `scope=openid email profile`, `state`, `code_challenge` (S256),
     `code_challenge_method=S256`, `nonce` e `prompt=select_account`.
3. **`GET /api/google/retorno?code&state`** (ou `?error=...`):
   - Freio por IP (`freadoPorIp`).
   - Confere o cookie e o `state` (comparação de tempo constante) e apaga o
     cookie.
   - Troca o `code` por tokens: `POST https://oauth2.googleapis.com/token`,
     form-urlencoded com `code`, `client_id`, `client_secret`,
     `redirect_uri`, `grant_type=authorization_code` e `code_verifier`, com
     `AbortSignal.timeout(10000)`.
   - Lê o `id_token`. Ele veio **direto do Google por TLS**, então a assinatura
     pode ser dispensada (OpenID Connect Core 3.1.3.7), mas **confira** `iss`
     (`https://accounts.google.com` ou `accounts.google.com`), `aud ===
     GOOGLE_CLIENT_ID`, `exp`, o `nonce` e `email_verified === true`. Faça
     isso numa função pura `validarIdToken(payload, { clientId, nonce, agora })`
     e teste.
   - **Qual conta:**
     1. Se já existe conta com esse `google_sub`, é ela.
     2. Se não, e existe conta com o mesmo e-mail (`acharPorEmail`, forma
        canônica), **liga** a conta ao Google (grava o `google_sub`). Só faça
        isso com o e-mail verificado.
     3. Se não, **cria** a conta (`senha_hash` e `codigo_hash` nulos,
        `google_sub` preenchido).
     - Com `intencao=conectar`, exige sessão e liga o Google **a essa conta**.
       Se o `google_sub` já for de outra conta, volta com erro.
   - `criarSessao` mais `Set-Cookie` igual ao login de hoje.
   - Guarda por 10 min, **em memória**, o `name` e o `picture` do Google
     dessa conta, pra o preenchimento do perfil.
   - Redireciona pra `/?entrou=google` mais o `voltar` (a query fica **antes**
     do `#`, fora do HashRouter). Em caso de erro, `/?google=erro`, ou
     `?google=cancelado` quando a pessoa cancelou.
4. **`GET /api/google/perfil`** (logado, uma vez só): devolve
   `{ nome, foto }`. A `foto` é baixada **pelo servidor** a partir do
   `picture` (com o sufixo de tamanho `=s256-c`), aceita até 200 KB, só
   `image/jpeg|png|webp`, e volta como data URL. Assim o cliente não precisa
   abrir `connect-src` pro Google. Depois de entregue, a entrada é apagada.
5. **Banco:** coluna `google_sub` única (índice parcial) e `senha_hash`
   aceitando nulo (seção 9).
6. **Ajustes no que já existe:**
   - `postSessao` (login com senha) numa conta sem senha: a mesma mensagem
     genérica de erro de hoje, mais uma dica fixa na tela de login: "Criou a
     conta com o Google? Use Continuar com o Google." **Não** diga se o e-mail
     existe.
   - `postRecuperacao` e `postSenha` numa conta sem senha: 400 com mensagem
     clara.
   - `deleteConta`: aceita `{ senha }` ou, se a conta não tem senha,
     `{ confirmacao: '<email da conta>' }`.
   - `GET /api/eu` devolve também `metodos: { senha: boolean, google: boolean }`.
     O tipo `Usuario` em `lib/sync.ts` ganha esse campo.
   - Rotas novas: `PUT /api/senha` (trocar ou criar senha logado) e
     `DELETE /api/google` (desconectar, só se tiver senha). As outras ficam
     na seção 9.

**Cliente:**
1. **Botão do Google** (`BotaoGoogle.tsx`): fundo branco, texto `#1f1f1f`, o
   "G" oficial e "Continuar com o Google". Ao tocar:
   `location.href = '/api/google/entrar?voltar=' + encodeURIComponent(location.hash || '#/')`.
   Só aparece se `GET /api/config` disser `google: true` e houver internet.
2. **Volta do Google** (`App.tsx`, logo ao abrir):
   - Leia `location.search`. Com `entrou=google`:
     1. limpe a query com `history.replaceState`;
     2. marque a Entrada como passada (`onemore:entrada`);
     3. **confira o dono dos dados** (`donoDosDados()` contra o e-mail de
        `usuarioAtual()`); se for diferente, mostre `ContaDiferente` **antes**
        de ligar a sincronização automática;
     4. depois, preencha o perfil: se `perfil.nome === 'Jogador'` (o padrão do
        seed), use o nome do Google; se não tem `foto`, use a do Google
        (reduza com `reduzirFoto` pra gerar a `fotoMini`).
   - Com `google=erro`: toast "Não deu pra entrar com o Google". Com
     `google=cancelado`: nada.
   - **Isso é o ponto mais delicado do plano.** O `sincronizar()` já recusa
     quando o dono é outro (`ErroOutraConta`), mas a interface **tem que**
     mostrar a escolha, igual faz no login com senha. Escreva o fluxo e teste
     os três cenários: aparelho vazio, aparelho com dados da mesma conta e
     aparelho com dados de outra conta.
3. **Nova Entrada** (`src/pages/Entrada.tsx`):
   ```
              (logo com brilho)
                  OneMore
      Treino, dieta e amigos no mesmo lugar.

      [ G   Continuar com o Google ]
      [ ✉   Entrar com e-mail      ]   ← abre o formulário ali mesmo:
                                           e-mail, senha, Entrar;
                                           "Criar conta" · "Esqueci a senha"
                 Usar sem conta
      Funciona offline. Dá pra criar a conta depois.

      Política de privacidade
   ```
   - A lógica de hoje continua: `criarConta`, `entrar`, `redefinirSenha`,
     `CodigoRecuperacao` e `ContaDiferente`.
   - O aviso de concordância com a política entra em uma linha, embaixo do
     botão de criar conta e do botão do Google.
   - Offline: o botão do Google some, e o formulário de e-mail mostra "Sem
     internet agora". "Usar sem conta" funciona sempre.
4. **Na `/conta`:** "Conectar ao Google" (`intencao=conectar`) e
   "Desconectar". Conta só do Google: "Criar senha" em vez de "Trocar senha";
   esconde o código de recuperação; excluir pede pra digitar o e-mail.
5. **iPhone com o app instalado na tela inicial:** o iOS abre o Google numa
   janela à parte, e às vezes o cookie não volta pro app instalado (o iOS
   separa os cookies do app instalado). **Teste num iPhone de verdade.** Se
   acontecer, mostre só nesse caso (iOS com
   `navigator.standalone === true`) a nota: "No iPhone, entre uma vez pelo
   Safari e depois abra o app". Android e PC não têm esse problema.

**Aceite (com Google simulado nos testes e com o real depois que o usuário
criar as credenciais):**
- Conta nova pelo Google entra, com nome e foto preenchidos.
- Conta antiga com o mesmo e-mail é ligada, e os treinos dela aparecem.
- Aparelho com dados de outra conta mostra `ContaDiferente`.
- O `state` errado é recusado.
- `voltar=https://malicioso` vira `#/`.
- Login com senha numa conta só do Google não revela nada.
- Excluir conta só do Google funciona.
- Sem as variáveis, nada do Google aparece e nada quebra.

### F8: Polimento, acessibilidade e documentação
1. Transições entre abas (`viewTransition`) e animação do menu. Esqueletos no
   Social, no perfil do amigo e nas conversas.
2. Voltar do Android fechando janela e menu, se não entrou na F1.
3. **Revisão de textos:** encurtar as explicações longas que sobraram (Equipe,
   Lembretes, Saúde), sempre mantendo os avisos de saúde e privacidade.
4. **Passada de acessibilidade:** navegar o app inteiro só com teclado no PC;
   leitor de tela (NVDA ou VoiceOver, se possível) no menu, nas abas e no
   chat; contraste.
5. **Desempenho:** sem consulta nenhuma com o app em segundo plano. Uma
   requisição de pulso a cada 20s no máximo. A lista de amigos não baixa o
   cartão inteiro a cada pulso: o pulso traz só as versões, e o cartão é
   rebaixado quando a versão muda.
6. **README:** atualizar "O que tem dentro" (Social, chat, presença, foto,
   Google), "Conta e sincronização" (Google, tela Conta, onde ficou exportar)
   e "Publicar na Discloud" (as novas variáveis), mais a árvore de arquivos.
7. **Política de privacidade:** a versão final (seção 10), com a data nova em
   `POLITICA_ATUALIZADA_EM`.
8. **Revisão final:**
   - toda rota da tabela 6.3 em 375px e 1280px;
   - `npm test`, `lint` e `build`;
   - `npm run test:api` **só** contra Postgres descartável e servidor local;
   - PWA no Chrome headless: instala, abre offline e o push de mensagem
     chega.

---

## 9. Servidor: esquema e rotas novas (consolidado)

### 9.1 Esquema (acrescentar no `ESQUEMA` de `servidor/banco.js`)

```sql
-- Google: conta pode nao ter senha (entra so pelo Google)
alter table usuarios add column if not exists google_sub text;
create unique index if not exists usuarios_google_sub on usuarios (google_sub) where google_sub is not null;
alter table usuarios alter column senha_hash drop not null;

-- presenca: so o "visto por ultimo"; o estado ao vivo fica em memoria
create table if not exists presenca (
  usuario_id  uuid primary key references usuarios(id) on delete cascade,
  visto_em    timestamptz not null
);

-- chat 1 pra 1 (amigos, ou treinador e aluno)
create table if not exists mensagens (
  id         uuid primary key,
  de         uuid not null references usuarios(id) on delete cascade,
  para       uuid not null references usuarios(id) on delete cascade,
  tipo       text not null default 'texto',      -- texto | reacao | cutucar | treino
  texto      text not null default '',
  ref        jsonb,                               -- reacao/treino: { dia, nome, ... }
  criado_em  timestamptz not null default now(),
  lida_em    timestamptz
);
create index if not exists mensagens_conversa
  on mensagens (least(de, para), greatest(de, para), criado_em desc);
create index if not exists mensagens_nao_lidas on mensagens (para) where lida_em is null;
```

**Lembrete:** o `ESQUEMA` é um template literal, então os comentários de SQL não
podem ter crase (já tem um aviso disso no arquivo).

### 9.2 Rotas novas

| Rota | Quem | Corpo/Query | Resposta |
|---|---|---|---|
| `GET /api/config` | público | | `{ google }` |
| `GET /api/google/entrar` | público | `?voltar&intencao` | 302 pro Google |
| `GET /api/google/retorno` | público | `?code&state` | 302 pro app |
| `GET /api/google/perfil` | logado | | `{ nome, foto }` uma vez, ou 204 |
| `DELETE /api/google` | logado, com senha | | 204 |
| `PUT /api/senha` | logado | `{ atual?, nova }` (`atual` obrigatória se já tem senha) | 204; com o freio de senha; derruba as **outras** sessões |
| `DELETE /api/sessoes/outras` | logado | | `{ encerradas: n }` |
| `PUT /api/social/pulso` | logado | `{ estado, treino?, conversa? }` | `{ amigos: [{ id, estado, visto, treino?: { nome, inicio, feitas, total } }], naoLidas, porAmigo, cartoes: { [id]: atualizadoEm }, envios, usaSocial }` |
| `GET /api/social/ao-vivo` | logado, amigo | `?id` | `{ estado, treino, atualizadoEm }` ou 403/404 |
| `GET /api/conversas` | logado | | `[{ com, ultima: { de, tipo, texto, criadoEm }, naoLidas }]` |
| `GET /api/conversas/mensagens` | logado, amigo ou vínculo | `?com&antes|depois` | `{ mensagens: [...50], mais }` |
| `POST /api/conversas/mensagens` | logado, amigo ou vínculo | `{ com, tipo, texto?, ref? }` | a mensagem criada |
| `PUT /api/conversas/lida` | logado | `{ com }` | 204 |

- `GET /api/eu` ganha `metodos`.
- `DELETE /api/conta` aceita `confirmacao`.
- `DELETE /api/amigos` passa a apagar a conversa (se não houver vínculo de
  equipe).
- `PUT /api/amigos/cartao` aceita `foto`.

**Limites de corpo novos** (constantes em `api.js`): pulso 12 KB (por causa da
foto do treino), mensagem 4 KB, senha `LIMITE_CORPO_CONTA`.

**Validação pura e testada** (nos moldes de `validarCartao`):
`validarPulso`, `validarTreinoAoVivo`, `validarMensagem` e `validarIdToken`.
Campo estranho some, texto é cortado, número fica na faixa, e `tipo` e emoji
vêm de lista fechada.

**Freios:** o pulso a cada 20s cabe nos 120 por minuto, mas some ao custo das
escritas. Mensagem tem freio próprio de 30 por minuto; `cutucar` é uma por
amigo por hora; e `google/retorno` passa pelo `freadoPorIp`.

---

## 10. Privacidade, segurança e LGPD

- **Política de privacidade** (`src/pages/Privacidade.tsx`). Acrescentar:
  - **Foto de perfil:** guardada no seu backup; a miniatura vai pros amigos
    (dá pra desligar).
  - **Presença e treino ao vivo:** só pra amigos; ficam na memória do servidor
    e somem em minutos; o "visto por último" fica guardado; dá pra desligar.
  - **Mensagens:** guardadas no servidor **sem criptografia de ponta a ponta**,
    apagadas depois de 180 dias, quando a amizade é desfeita ou quando a conta
    é excluída. O texto vai no push, que viaja criptografado pro aparelho.
  - **Login com Google:** recebemos nome, e-mail, foto e um identificador do
    Google. Nunca a senha. O Google entra na lista de terceiros.
  - Trocar "Perfil > Baixar backup" pelo caminho novo (Configurações → Seus
    dados → Exportar meus dados).
  - Atualizar `POLITICA_ATUALIZADA_EM`.
- **A CSP não muda** (o Google é pelo servidor). Fotos são data URL
  (`img-src data:` já permitido). **Nunca** aceitar SVG como foto.
- **XSS:** todo texto de outra pessoa (nome, mensagem, nome de treino) é
  renderizado pelo React como texto. Nada de `dangerouslySetInnerHTML`.
- **IDOR (acessar o que é de outra conta pelo id):** toda rota que recebe
  `id`/`com` confere amizade ou vínculo **no servidor**. Os testes e2e tentam
  ler a conversa, o ao-vivo e o perfil de quem não é amigo e esperam 403.
- **Redirecionamento aberto:** o `voltar` do Google só aceita hash interno.
- **Dados de saúde** continuam fora do cartão, do pulso e do ao-vivo. O ao-vivo
  tem só nomes de exercício, cargas e repetições.

---

## 11. Testes e verificação

- **Unidade** (`node --test`; todo arquivo de teste novo entra no `npm test`
  do `package.json`):
  - `servidor/social.test.mjs`: `validarPulso`, `validarTreinoAoVivo`, a
    presença (prazos de online e treinando, oculto) e a ordem dos amigos.
  - `servidor/mensagens.test.mjs`: `validarMensagem` (tamanho, tipos, emoji
    fora da lista, `ref`) e o freio.
  - `servidor/google.test.mjs`: `validarIdToken` (iss, aud, exp, nonce,
    `email_verified`), a validação do `voltar` e a escolha de conta (por
    `google_sub`, por e-mail, nova), com funções de banco injetadas.
  - `src/lib/cartao.test.mjs` e `servidor/amigos.test.mjs`: a foto no cartão.
  - `src/lib/fundir.test.mjs`: `foto`, `fotoMini` e `social` fundem campo a
    campo.
  - `src/lib/layout.test.mjs`: as rotas novas e `temAbas`/`temBarraLateral`.
  - Teste do `reduzirFoto`, se der pra isolar a parte pura (as contas de
    recorte).
- **API ponta a ponta** (`servidor/api.e2e.mjs`, **só local**): quem não é
  amigo não lê conversa nem ao-vivo; não dá pra mandar mensagem pra quem não é
  amigo; desfazer amizade apaga a conversa; excluir a conta apaga as
  mensagens; `PUT /api/senha` exige a atual; `DELETE /api/sessoes/outras`
  mantém a sessão atual; o Google com a troca de token simulada (a função de
  troca injetável).
- **Visual:** a cada fase, prints em 375px e 1280px das telas tocadas, mais os
  estados vazio, carregando, offline e erro.
- **Dois aparelhos:** `localhost:5173` e `127.0.0.1:5173` são origens
  separadas. Use pra presença, ao-vivo e chat entre duas contas.
- **PWA:** Chrome headless com CDP (regra 7). O push de mensagem chega com o
  app fechado, e o clique abre a conversa.

---

## 12. Decisões já tomadas (e alternativas)

O usuário pode mudar qualquer uma. Se mudar, ajuste o plano antes de executar.

1. **O Perfil sai da barra de baixo e vira o avatar no topo** (e no rodapé da
   barra lateral no PC). *Alternativa:* o avatar como 5ª aba (estilo
   Instagram), abrindo o menu em vez de navegar. Nesse caso o Progresso iria
   pra dentro do Perfil.
2. **Social é aba própria** e também aparece no menu da conta.
3. **Diário (T1) vira aba interna da Dieta no celular.** *Alternativa:* 6
   abas, com rótulos menores.
4. **O backup em JSON fica**, como "Exportar meus dados", escondido em
   Configurações → Seus dados (por causa da LGPD, de quem usa sem conta e da
   perda de dados que já aconteceu). **Restaurar** fica em "Avançado".
   *Alternativa:* esconder "Restaurar" pra quem tem conta.
5. **Presença e ao-vivo começam com consulta periódica** (20s, 4s e 3s), não
   com WebSocket nem SSE: funciona em qualquer hospedagem e é simples.
   *Upgrade:* SSE (`GET /api/eventos`, mesmo processo), mantendo a consulta
   como plano B. Precisa testar se o proxy da Discloud segura a conexão aberta.
6. **Mensagens apagadas depois de 180 dias** e ao desfazer amizade.
   *Alternativa:* guardar pra sempre.
7. **A foto aparece pros amigos por padrão** (só amigos, dá pra desligar).
8. **O Google é pelo servidor (redirecionamento)**, não pelo botão com script
   do Google.
9. **"Usar sem conta" continua existindo** (o app é offline-first).

---

## 13. Ideias pra depois (backlog)

Em ordem aproximada de valor:

1. **Onboarding** depois de entrar pela primeira vez, em 3 passos pulando à
   vontade: nome e foto; objetivo e dados básicos (calcula as metas); escolher
   um programa. Hoje o app abre com "Jogador" e as metas padrão.
2. **Desafios entre amigos:** "quem treina mais nesta semana", "100 mil kg no
   mês", com placar no Social.
3. **Comparar recordes** com um amigo no mesmo exercício.
4. **Compartilhar o treino concluído como imagem** (story), gerada num canvas.
5. **Chat do treinador:** anexar a prescrição (treino ou dieta) direto na
   conversa, e "feedback do treino" do treinador pro aluno.
6. **Fotos de progresso** (privadas, com opção de mandar pro treinador).
7. **Busca rápida no PC** (Ctrl+K) pra exercícios, alimentos, rotinas e
   telas.
8. **Cada aba lembra onde parou** (pilha por aba, como no iOS).
9. **Tema claro.**
10. **SSE no lugar da consulta periódica** (ver decisão 5).
11. **Editor de recorte da foto** (arrastar e pinçar).
12. **QR code de convite**, se não entrar na F4.
13. **Status personalizado** ("Descanso hoje", "Viajando").
14. **Bloquear** (além de desfazer amizade) e **denunciar**, se o social
    crescer pra além de amigos próximos.

---

## 14. O que só o usuário pode fazer

1. **Google Cloud Console** (https://console.cloud.google.com):
   1. Criar um projeto (ou usar um existente).
   2. Em "Tela de consentimento OAuth": tipo **Externo**, nome "OneMore",
      e-mail de suporte, link da política de privacidade (a página
      `#/privacidade` do site publicado) e os escopos `openid`, `email` e
      `profile`. Publicar (sair do modo de teste) quando for pra todo mundo
      usar.
   3. Em "Credenciais", **Criar credenciais → ID do cliente OAuth → Aplicativo
      da Web**.
   4. "URIs de redirecionamento autorizados":
      - `https://<seu-dominio>/api/google/retorno`
      - `http://localhost:5173/api/google/retorno` (desenvolvimento)
2. Na **Discloud → Variáveis**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e
   `URL_PUBLICA=https://<seu-dominio>`. Os mesmos três no `.env` local, com
   `URL_PUBLICA=http://localhost:5173`.
3. **Testar o login com Google num iPhone com o app instalado** (seção F7,
   item 5) e num Android.
4. Decidir se muda alguma das decisões da seção 12.
