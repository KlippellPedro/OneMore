# Primeira abertura e instalação

[← Funcionalidades](README.md)

## O questionário

Quem abre o app pela primeira vez (aparelho sem treino, dieta nem histórico) responde
**cinco telas rápidas**:

1. **Sobre você**: nome, sexo, idade, altura e peso.
2. **Objetivo**.
3. **Treino**: academia ou casa, dias por semana e nível.
4. **Dia a dia**.
5. **O que você evita comer**.

Com isso o OneMore preenche o **perfil**, as **metas** (calorias, macros, água), o
**programa de treino** e o **cardápio**. Nada vem pronto "de fábrica": antes o app nascia
com o perfil, o treino e a dieta de uma pessoa só, e agora cada um começa pelo que é seu.

### Regras

- **Pular por agora** deixa o app vazio. A Início mostra *Monte seu plano em 1 minuto*
  pra voltar ao questionário quando quiser.
- Quem **já usava** o app **nunca** é perguntado: ter perfil mexido, rotina, dieta ou
  treino feito vale como "existente".
- Conta que já tem backup na nuvem também não: o questionário espera a **primeira
  sincronização** (até 8 s) antes de decidir.
- **Apagar tudo** (neste aparelho ou na conta) zera a marca, então o questionário volta.
- O questionário **grava sem sobrescrever** o que já existe.

### Onde fica no código

| O quê | Onde |
|---|---|
| Regras puras e testadas (metas, programa, avisos) | `src/lib/onboarding/questionario.ts` |
| O que grava no banco | `src/lib/onboarding/aplicarQuestionario.ts` |
| A tela | `src/pages/Questionario.tsx` |
| A marca | `localStorage`, chave `onemore:questionario`, valores `feito`, `pulado`, `existente` ou `refazer` |

O seed do app (`src/db/seed.ts`) só carrega os **catálogos** (exercícios e alimentos). Treino
e dieta pessoais são sempre do questionário. Ver [Catálogos](../catalogos.md#como-o-seed-funciona).

## Instalando no celular

O app é um **PWA**. Depois de publicado (ou rodando com `npm run dev -- --host`):

- **Android/Chrome**: botão **Instalar** em Configurações (ou menu ⋮ → *Instalar app*).
- **iPhone/Safari**: botão compartilhar → *Adicionar à Tela de Início*. O app mostra o
  passo a passo em Configurações.

Instalado, ele abre em **tela cheia**, sem barra de navegador, **funciona sem internet** e
recebe os [lembretes](lembretes.md) com ele fechado (no iPhone, só instalado). No Android,
segurar o dedo no ícone mostra atalhos: **Beber água (+250 ml)**, **Treinos** e **Dieta de
hoje**.

A tela fica **acesa** enquanto um treino está aberto, pra o celular não apagar no meio do
descanso.

O código do botão de instalação e da detecção de iPhone está em `src/lib/app/instalar.ts` e
`src/components/Instalar.tsx`.
