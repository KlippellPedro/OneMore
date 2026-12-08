# Navegação, perfil e configurações

[← Funcionalidades](README.md)

## As cinco abas

**Início, Treino, Dieta, Progresso e Social.**

- No **celular** são uma barra flutuante (pílula) com a cor da seção na aba acesa.
- No **PC** é uma barra lateral que também mostra Exercícios, Programas e Alimentos, e o
  conteúdo se organiza em colunas.
- Trocar de aba tem uma entrada curta da tela nova (só opacidade e transformação, classe
  `.pagina-entra` em `src/index.css`). Antes era a View Transitions API, que fotografa a
  tela inteira, segura o primeiro quadro e deixava o toque preso: no celular, era a
  "travada" de cada aba. Cada tela tem um **esqueleto** enquanto carrega.
- Quais telas têm abas ou barra lateral, e a que aba cada uma pertence, está em
  `src/lib/app/layout.ts`.

## Avatar do topo

Abre o menu da conta: perfil, social, equipe, **Conta e segurança**, **Configurações**,
lembretes, entrar e sair.

## Perfil

Quem você é: nome, foto, nível e rank. **Editar perfil** muda nome (é o que os amigos
veem), foto, sexo, nascimento, altura, peso, nível de atividade e a meta de treinos por
semana.

## Conta e segurança (`#/conta`)

E-mail e como a conta entra (senha e/ou Google), sincronização, trocar ou criar senha,
conectar ou desconectar o Google, **sair dos outros aparelhos**, sair e **excluir a conta**.
Os detalhes estão em [Conta e sincronização](../conta-e-sincronizacao.md).

## Configurações (`#/configuracoes`)

| Seção | O que tem |
|---|---|
| Aparência | cor do tema, fundo, cores por seção ([detalhes](aparencia.md)) |
| Lembretes | água, refeição, treino, glicemia, fechar o dia ([detalhes](lembretes.md)) |
| Metas de dieta | calorias, macros e água ([Dieta](dieta.md)) |
| Saúde | diabetes tipo 1 e 2, restrições, sódio ([detalhes](saude.md)) |
| Privacidade no social | treino ao vivo, o que os amigos veem ([Social](social.md)) |
| **Seus dados** | exportar, **restaurar backup** e apagar (neste aparelho ou na conta). A linha do backup mostra quando foi o último arquivo baixado ("há 12 dias", "você ainda não baixou nenhum"). |
| Política de privacidade | o que fica no aparelho e o que vai pra conta |
| Sobre | versão do app (data do build) e **créditos** das ilustrações |

## Voltar do celular

O botão **Voltar** fecha a janela ou o menu aberto em vez de sair da tela
(`src/components/useSobreposicao.ts` + `src/lib/app/pilhaVoltar.ts`, esta última a parte pura
e testada).

## Instalar e atualizar

- O botão **Instalar** (Android) fica em Configurações; no iPhone o app mostra o passo a
  passo. Ver [Primeira abertura](primeira-abertura.md#instalando-no-celular).
- A **atualização** do app instalado é automática e só recarrega quando é seguro. Ver
  [Publicar](../publicar.md#atualização-do-app-instalado).
