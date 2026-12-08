# Histórico

[← Documentação](README.md)

Como o OneMore chegou até aqui, por data, tirado do `git log` (103 commits entre
2026-09-07 e 2026-12-08). Serve pra entender **por que** certas coisas são do jeito que são.

## Linha do tempo

### Setembro de 2026: o app nasce e a conta própria aparece

| Data | Marco |
|---|---|
| 09-07 | Nasce a **Forja**: PWA de treino e dieta com nível e XP. No mesmo dia ganha tema de jogo, programas de treino e diabetes tipo 1, **troca o nome pra OneMore** e troca todos os emojis por ícones SVG. |
| 09-08 | Diário de glicemia, dieta reformulada, ilustrações, **substituição de alimentos** e **lista de compras em PDF**. O app é publicado no GitHub Pages. |
| 09-09 | **Lembretes** de água, refeição, treino e glicemia. |
| 09-12 | O dia mais cheio. **Conta própria** (API e Postgres no lugar do Supabase) e **publicação na Discloud**, que substitui o GitHub Pages: o site precisa de `/api`. **Sincronização por fusão**, com lápides e automática. Restrições alimentares, sódio e hipertensão, acentuação em todo o texto de tela, e uma rodada de reforço da API contra força bruta. |

**O bug de 09-12 que virou regra.** Duas correções seguidas mostram por que o app trata
sincronização com tanto cuidado:

- *"Corrige a sincronização, que nunca rodou por um acento"*: a lista de tabelas do sync tinha
  `'sessões'` com acento (sobra da passagem de acentuação do texto de tela), a tabela do
  Dexie é `sessoes`, e o sync estourava antes de mandar um byte. Hoje o `esquema.test.mjs`
  recusa acento em índice, chave de ícone e caminho de import, e confere que toda tabela
  citada no sync existe.
- *"Corrige perda de dados na sincronização: perfil funde campo a campo"*: o `perfil` era
  fundido por linha inteira, então marcar uma restrição alimentar num aparelho enquanto ligava
  um lembrete no outro fazia um **apagar o outro**. Daí a fusão do perfil por campo
  (`fundirPerfil`) e o XP recalculado a partir do registro de eventos.

### Outubro e novembro: o app fica "de verdade"

| Data | Marco |
|---|---|
| 10-29 | **Variações por movimento** e 43 exercícios novos. **Aparência**: cor do tema fixa, do treino do dia ou uma por dia, e fundo preto. Celular: tela acesa no treino, instalar o app, atalhos e site comprimido. **Web Push**: lembretes chegam com o app fechado. |
| 11-05 | O treino repete as séries da última vez, uma a uma. |
| 11-25 | Uma conta por e-mail, reforço de segurança do site e **política de privacidade** dentro do app. |
| 11-27 | **Semanas salvas** e **Desfazer em todo lugar**. **Amigos, envio de treino e modo treinador (equipe)**. Auditoria: troca de conta segura, XP sem duplicar, validação de dados de saúde. |
| 12-03 | Anotação por exercício e cancelar treino com Desfazer. |

### 4 e 5 de dezembro: a remodelagem

Escrito e executado em dois dias, o [plano de remodelagem](planos/2026-12-04-remodelagem.md)
reorganizou o app em torno de **cinco abas** e do **Social**:

- Layout em colunas pro PC; base visual nova (fonte Inter, escala de texto, ícones novos).
- Navegação nova: abas, menu da conta, rota Social. Perfil como vitrine, Conta e
  Configurações.
- **Social**: hub com ranking e atividade, perfil do amigo, **presença online e treino ao
  vivo**, **conversas**, reações e "Bora treinar?".
- **Login com Google** (OAuth no servidor, com PKCE e proteção contra sequestro de conta) e
  **senha esquecida por link de e-mail**, no lugar do código de recuperação.
- Catálogo **TACO** com fonte; vídeos de demonstração, 12 ilustrações novas e busca por
  apelido; novo ícone do app ("+1").
- Correção do login com Google no PWA instalado (o service worker interceptava a navegação
  pra `/api/google/entrar`), **atualização automática** do app e troca de página sem travar.
- **Diabetes tipo 2**, gráfico do diário e textos sem promessa clínica. **58 conquistas** e
  a escada de ranks.

### 8 de dezembro: a dieta e a faxina

O [plano da dieta](planos/2026-12-08-dieta.md) foi escrito e executado no mesmo dia, em seis
fases (25 commits):

1. **Comi fora do plano**: marcas do dia, catálogo da comida de fora, "de sempre", "Comi outra
   coisa", pular e trocar refeição.
2. **Opções por refeição**: biblioteca de 36 refeições, sugestões, rodízio, montar e editar.
3. **Objetivo e ritmo**: peso alvo, meta pelo déficit, previsão.
4. **Fechar o dia e a semana**, com o lembrete "Fechar o dia".
5. **Acompanhamento inteligente**: tendência do peso, ritmo real, gasto medido, check-in
   semanal.
6. **Pratos próprios, compartilhar o dia e treinador com opções**.

Depois vieram as ilustrações (30 novas) e a **faxina geral** (`e6507c8`): lint de 44 avisos
pra 0, pedaço principal do JS de 728 kB pra 142 kB, **todas as ilustrações num estilo só**,
o **teste de telas num Chrome de verdade**, o **CI**, e junto o **questionário da primeira
abertura**, o relato de erros ao servidor, o bi-set e tri-set, e a divisão do servidor em
`rotas-*.js`. Por fim, o alternador **Só principal / Com secundários** em "Séries por
músculo" e a revisão do catálogo de músculos secundários.

## Decisões que valem lembrar

| Decisão | Por quê / o que mudou |
|---|---|
| **Supabase → API própria + Postgres** | a conta passou a ser do próprio projeto (`servidor/` e um Postgres), sem serviço de terceiros no meio |
| **GitHub Pages → Discloud** | o site e a API precisam estar na mesma origem (cookie `HttpOnly`, sem CORS) |
| **Sobrescrever → fundir** | o modelo antigo apagava, calado, o treino de quem treinou noutro aparelho |
| **Código de recuperação → link por e-mail** | é o que as pessoas esperam de um app de verdade; o link vale 1 h e uma vez |
| **Setup de fábrica → questionário** | o app nascia com o perfil, o treino e a dieta de uma pessoa só |
| **View Transitions → entrada leve de tela** | a API fotografava a tela e deixava o toque preso: a "travada" de cada aba |
| **Bonecos de palito + Everkinetic → só Everkinetic** | dois estilos misturados ficavam feios; um desenho errado é pior que nenhum |
| **Pasta `dist/` e script `build` → `site/` e `build:site`** | a Discloud ignora `dist/` e apagava o `site/` no deploy ([detalhes](publicar.md#as-duas-armadilhas-do-nome-da-pasta-de-build)) |
| **Peso fixo de 0,5 pro músculo secundário** | é o que a literatura ajusta melhor, e os autores tratam como heurística ([detalhes](catalogos.md#músculos-secundários)) |

## Planos arquivados

Os dois planos longos já foram executados e ficam em [`planos/`](planos/README.md) só como
registro das decisões.
