# Saúde e diabetes

[← Funcionalidades](README.md)

Os recursos de saúde são **opcionais** e ligam em **Configurações → Saúde**. O app é usado
por quem conta carboidrato pra dosar insulina, então o carboidrato não é "mais um macro".

## Diabetes tipo 1

- **Carboidrato em destaque** em cada refeição e em cada alimento, antes das calorias.
- As **substituições** travam no carboidrato sempre que o alimento tem carbo pra valer: a
  troca mantém a dose, não a caloria.
- O **cardápio gerado** mantém o carboidrato parecido entre as refeições (em vez de
  concentrar tudo no almoço): dose previsível vale mais do que otimizar o horário.
- **Registro de glicemia** com contexto (jejum, pré-treino, pós-treino, hipo…), insulina
  aplicada e carboidrato da refeição, com histórico, gráfico e quanto ficou na faixa.
  Fica na Dieta ("Refeições | Glicemia" no celular).
- Há uma dieta pronta de ganho de massa pensada pra tipo 1.
- Em tudo que é automático, nenhuma sugestão muda o carboidrato de uma refeição sem
  mostrar, e a diluição do excesso na semana não se aplica.

## Diabetes tipo 2

Liga só o **diário de glicemia** (registro, gráfico e quanto ficou na faixa). A dieta não
muda sozinha. As duas opções (tipo 1 e tipo 2) não valem juntas.

## Outros recursos

- **Restrições alimentares** (lactose, glúten, ovo, amendoim…) e atenção ao **sódio** e à
  hipertensão: o app avisa, marca no catálogo e tira do caminho (cardápio gerado,
  substituições e sugestões), sem bloquear nada. Ver [Dieta](dieta.md#alimentos).

## O que o app não faz

O app **não** calcula dose de insulina, razão carbo/insulina nem fator de correção, e não
avalia se um valor está bom ou ruim. Ele anota e mostra. Dose é com o endocrinologista:
leve o plano de treino e o cardápio pra ele e pro nutricionista antes de começar, porque
superávit calórico muda a necessidade de insulina.

Os textos da dieta não prometem resultado clínico. A [política de
privacidade](../../src/pages/Privacidade.tsx) dentro do app explica o que fica no aparelho e
o que vai pra conta.

## Onde fica no código

`lib/saude/saude.ts`, `components/SheetSaude.tsx`, `lib/acoes/acoesGlicemia.ts`, `lib/saude/glicemia.ts`,
`components/Glicemia.tsx`, `components/GraficoGlicemia.tsx`, `lib/dieta/restricoes.ts`,
`db/marcadores.ts`.
