# Aparência

[← Funcionalidades](README.md)

Em **Configurações → Aparência**:

- **Cor do tema**, em três modos:
  - **Fixa**: uma cor só, das 12 da paleta ou qualquer outra pelo seletor do celular.
  - **Do treino do dia**: o app fica na cor da rotina marcada pra hoje na Minha semana (e
    na do treino em andamento, se você começar outro). Dia de descanso usa a cor fixa.
  - **Uma por dia**: você escolhe a cor de cada dia da semana.
- **Fundo**: tingido com a cor do tema, cinza neutro ou **preto de verdade** (tela OLED).
- **Seções**: cada uma com a sua cor (Dieta verde, Progresso dourado…) ou tudo na cor do
  tema.

## Como a paleta é calculada

A paleta inteira sai de **uma cor só** (`src/lib/app/tema.ts`, em OKLCH): fundo, cards, bordas
e botões mudam juntos, com a mesma luminosidade do roxo original. Por isso o contraste não
muda de uma cor pra outra, e o roxo padrão continua idêntico ao do começo.

O tema fica no **perfil**, então vai junto pros outros aparelhos da conta.

## Ícones e tipografia

- Todos os ícones são SVG de traço (`src/components/Icone.tsx`); não há emoji na interface.
- A fonte é a **Inter** (variável), servida junto com o app, sem pedir nada a terceiros.
