# Roadmap

[← Documentação](README.md)

Ideias que **não foram feitas**, reunidas num lugar só. Os planos antigos
([remodelagem](planos/2026-12-04-remodelagem.md) e [dieta](planos/2026-12-08-dieta.md))
guardam só a história; o que segue em aberto mora aqui.

> Nada aqui é promessa nem está ordenado por prioridade. É a lista de onde dá pra ir
> depois. O que for escolhido vira um plano novo em `docs/planos/` (ver
> [como arquivar planos](planos/README.md)).

## Treino

- **RPE / RIR por série.** O campo `rpe` já existe no tipo `SerieLog` (`src/db/types.ts`),
  mas nenhuma tela o preenche.
- **Séries especiais**: drop set, rest-pause e afins.
- **Deload e periodização**: semana de descarga automática, blocos e mesociclos.
- **Fotos de progresso**: privadas, com a opção de mandar pro treinador.
- **Séries *realizadas* por músculo.** O cartão "Séries por músculo" mostra a semana
  **planejada**; contar o que foi de fato treinado é uma segunda visão.

### Séries por músculo: limites conhecidos

Escolhas deliberadas da versão atual, que podem ser revistas:

- **Dividir o Ombro em três cabeças** (anterior, lateral e posterior). Hoje o grupo junta as
  três, então o supino "enche" o Ombro mesmo trabalhando só a da frente. Mexe em schema,
  seed, rotinas, sincronização e testes.
- **Nível terciário** (estabilizadores). Não há base de pesquisa pra um peso.
- **Peso ajustável** do secundário (hoje fixo em 0,5, [por quê](catalogos.md#músculos-secundários)).

### Ilustrações

- **Cinco exercícios sem desenho** de propósito (pullover, snatch, pronação/supinação do
  antebraço, rotação externa no cabo, flexora em pé): entram quando houver uma figura que
  mostre o movimento certo, **no mesmo estilo** do resto. Ver [Catálogos](catalogos.md#ilustrações).

## Dieta

- **Código de barras** (Open Food Facts). Precisa de rede e não funciona offline; só o
  código sai do aparelho.
- **Foto do prato com IA.** Custo por uso e precisão discutível.
- **Texto livre** ("2 fatias de pizza e uma coca"): primeiro um leitor local (catálogo +
  apelidos + números); IA depois, se valer.
- **Dia livre planejado**: reservar calorias da semana pro sábado.
- **Ciclo de carbo**: meta diferente em dia de treino e de descanso.
- **Janela alimentar** (jejum intermitente).
- **Micronutrientes.**
- **Fonte dos alimentos.** Só 86 dos 249 declaram fonte (12 da TACO e 74 "valor médio"); nos
  outros 163 a ficha diz que a fonte não está registrada. Conferir cada um contra a TACO e
  registrar a fonte. Ver [Catálogos](catalogos.md#alimentos).

## Social e treinador

- **Desafios entre amigos**: "quem treina mais nesta semana", "100 mil kg no mês", com
  placar no Social.
- **Comparar recordes** com um amigo no mesmo exercício.
- **Compartilhar o treino concluído como imagem** (story), gerada num canvas.
- **Chat do treinador**: anexar a prescrição (treino ou dieta) direto na conversa e dar
  "feedback do treino" do treinador pro aluno.
- **QR code de convite.**
- **Status personalizado** ("Descanso hoje", "Viajando").
- **Bloquear** (além de desfazer amizade) e **denunciar**, se o social crescer pra além de
  amigos próximos.

## App e plataforma

- **Busca rápida no PC** (`Ctrl+K`) pra exercícios, alimentos, rotinas e telas.
- **Cada aba lembra onde parou** (pilha por aba, como no iOS).
- **Tema claro.**
- **SSE no lugar da consulta periódica** do [pulso](funcionalidades/social.md#o-pulso).
- **Editor de recorte da foto** (arrastar e pinçar).

## Dívida técnica

- **Licença do repositório e aviso das ilustrações.** O repositório é público e não tem
  `LICENSE`. As ilustrações são adaptações (otimizadas) de material **CC BY-SA 4.0**: o
  crédito está no app e no README, mas falta um aviso junto dos arquivos
  (`public/exercicios/`) dizendo que foram modificadas e que continuam sob a mesma licença.
  Escolher a licença do código é decisão do dono do projeto.
- **Datas soltas em `social/cartao.ts`.** Depois da divisão de `src/lib/` em subpastas
  ([Arquitetura](arquitetura.md#srclib-regras-e-clientes)) ficou à vista que `dieta/` (`balanco`,
  `compras`, `semanaDieta`, `tendencia`) e `sync/textoSync` dependem do `social/` só pra usar
  `maisDias` e `haQuanto`, que são contas de data e não de amigos. Tirar as funções de data
  pra um módulo próprio em `app/` desfaz essas dependências sem mudar comportamento.

## O que já saiu daqui

- **Onboarding** (era o primeiro item do backlog da remodelagem): virou o
  [questionário da primeira abertura](funcionalidades/primeira-abertura.md).
