# OneMore

**Treino, dieta e progresso num PWA que funciona offline**, com nível e XP no formato de jogo
e sincronização por conta. Instala no celular, abre na academia sem sinal e sincroniza quando
você quiser.

Feito porque todo app de academia decente cobra pra liberar o básico.

O app já nasce montado pra você: um questionário de cinco telas monta o **perfil, as metas, o
programa de treino da semana e o cardápio** calculado nelas. Ele não abre num formulário em
branco.

👉 **Use o app:** [onemore.discloud.app](https://onemore.discloud.app/)

## Telas

![Tela de entrada do OneMore, com login por e-mail ou uso só neste aparelho](docs/screenshots/entrada.png)

*Tela de entrada: dá pra usar só neste aparelho, sem conta e sem internet — a conta serve pra
backup e sincronização entre aparelhos.*

<img src="docs/screenshots/onboarding.png" alt="Primeira tela do questionário inicial do OneMore (Sobre você), no celular" width="320">

*O questionário inicial no celular, que monta perfil, metas, treino e cardápio.*

---

## O que tem dentro

| | |
|---|---|
| **Treino** | 11 programas prontos, 182 exercícios em português (177 com ilustração de execução), player com descanso automático, bi-set e tri-set, sugestão de carga, recorde na hora, séries por músculo na semana |
| **Dieta** | cardápio gerado nas suas metas, opções por refeição, "comi fora do plano" sem culpa, objetivo e previsão, 249 alimentos brasileiros com medidas caseiras, lista de compras em PDF |
| **Saúde** | diário de glicemia, modo diabetes tipo 1 (carboidrato em destaque, trocas que mantêm a dose), restrições alimentares e sódio |
| **Jogo** | XP por tudo que importa, streak, 8 ranks (Ferro a Lenda), 60 conquistas, missões diárias |
| **Progresso** | semana contra semana, volume, peso e medidas, tendência e check-in semanal |
| **Social** | amigos, ranking, treino ao vivo, conversas, modo treinador com equipe de alunos |
| **Conta** | entrar com Google ou e-mail, backup e fusão registro a registro entre aparelhos |
| **Celular** | instala como app, lembretes com o app fechado (Web Push), atualização automática, tema com a cor que você quiser |

**Nada some sem volta**: apagar manda pros Arquivados ou mostra *Desfazer*, e as operações
grandes tiram uma cópia automática antes. E o app **mostra, não julga**: não prescreve, não
calcula dose de insulina e nunca diz que você "furou".

👉 Veja tudo, tela por tela, em [docs/funcionalidades](docs/funcionalidades/README.md).

---

## Rodando

Precisa do **Node 24** ou mais novo.

```powershell
npm install
```

```powershell
npm run dev
```

Abre em `http://localhost:5173`. Isso basta pra mexer em treino, dieta e telas: tudo funciona
offline, sem servidor. Pra testar no celular na mesma rede Wi-Fi, `npm run dev -- --host`.

Pra mexer em **conta e sincronização** é preciso também a API e um Postgres (um descartável no
Docker serve). O passo a passo, os testes e as convenções estão em
[docs/desenvolvimento.md](docs/desenvolvimento.md).

### Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build:site` | tipos + build do site (gera `site/`) |
| `npm run lint` | `oxlint` (zero avisos) |
| `npm test` | testes unitários (762, sem banco) |
| `npm run test:telas` | as telas num Chrome de verdade, no site compilado (44 etapas) |
| `npm run test:api` | segurança da API de ponta a ponta (precisa de Postgres) |
| `npm run servidor:local` | o servidor (site + API) na porta 8099 |

O **GitHub Actions** roda tipos, build, lint, testes, telas e a API contra um Postgres
descartável em todo push na `master` e em todo pull request. O deploy na Discloud é manual:
ver [docs/publicar.md](docs/publicar.md).

---

## Como o projeto está organizado

```
.
├── src/             o app (PWA): db/ (dados e catálogos), lib/ (regras, em subpastas por domínio), components/, pages/, state/
├── servidor.js      ponto de entrada: serve o site e a API na mesma origem
├── servidor/        a API em Node puro (sem framework) + Postgres
├── testes/          testes de ponta a ponta (telas e API) e o "Google de mentira"
├── scripts/         ferramentas de apoio (otimizar ilustração SVG)
├── public/          ícones, ilustrações dos exercícios, service worker dos lembretes
├── docs/            documentação completa
└── .github/         CI
```

Stack: **React 19**, React Router 7 (`HashRouter`), Tailwind 4, **Dexie** (IndexedDB),
Vite 8 + `vite-plugin-pwa`, TypeScript, e no servidor **Node puro + PostgreSQL**. O IndexedDB do
aparelho é a fonte da verdade; a conta é backup e continuidade entre aparelhos.

---

## Documentação

| Documento | O que tem |
|---|---|
| [Documentação](docs/README.md) | o índice de tudo |
| [Funcionalidades](docs/funcionalidades/README.md) | o que o app faz, tela por tela |
| [Arquitetura](docs/arquitetura.md) | como o código está organizado, rotas, tabelas, servidor |
| [Desenvolvimento](docs/desenvolvimento.md) | rodar, testar, convenções, receitas de mudança |
| [Conta e sincronização](docs/conta-e-sincronizacao.md) | Google, senha esquecida, fusão de dados |
| [Catálogos](docs/catalogos.md) | exercícios, ilustrações, alimentos, músculos secundários |
| [Publicar](docs/publicar.md) | Discloud, variáveis, armadilhas, erros em produção |
| [Roadmap](docs/roadmap.md) | o que ainda não foi feito |
| [Histórico](docs/historico.md) | como o app chegou até aqui |
| [Planos arquivados](docs/planos/README.md) | os planos longos já executados |

---

## Licença

- **Código**: [MIT](LICENSE).
- **Ilustrações dos exercícios** (`public/exercicios/`): **não** são MIT. São adaptações do
  Everkinetic sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), e o aviso
  com o que foi modificado está em [`public/exercicios/LICENCA.txt`](public/exercicios/LICENCA.txt).
- **Fonte Inter**: [SIL Open Font License 1.1](https://openfontlicense.org/).

## Créditos

- **Ilustrações de execução** dos exercícios: [Bryl Lim](https://github.com/bryllim/workout-guide),
  derivadas do **Everkinetic**, sob
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). O crédito também aparece no
  app, em Configurações → Sobre.
- **Alimentos**: 131 itens com valores da **TACO** (4ª edição, NEPA/UNICAMP, 2011) e 118 marcados
  como média de referência (sem equivalente na TACO: marca, prato, suplemento); todos os 249
  declaram a fonte.
- **Séries por músculo**: o peso de meia série pro músculo secundário vem de Pelland, Remmert,
  Robinson, Hinson e Zourdos, *Sports Medicine* 2026;56:481–505. Detalhes e ressalvas em
  [docs/catalogos.md](docs/catalogos.md#músculos-secundários).
- **Fonte**: [Inter](https://rsms.me/inter/) (via `@fontsource-variable/inter`).
