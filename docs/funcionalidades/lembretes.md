# Lembretes no celular

[← Funcionalidades](README.md)

Ficam em **Perfil → Lembretes** (`#/lembretes`). O app monta uma agenda e avisa:

- **Água** de X em X horas dentro da janela do seu dia, dizendo quanto falta pra meta.
- **Refeições** nos horários do plano alimentar, com a antecedência que você escolher.
- **Treino** nos dias e no horário que você marcar.
- **Glicemia** nos horários que você cadastrar.
- **Fechar o dia** (dieta): um aviso à noite pra fechar o dia sem lançar o que sobrou.
  Vem **desligado** por padrão. Ver [Dieta](dieta.md).

## Aviso que não faz mais sentido não sai

Se você já bateu a meta de água, já lançou aquela refeição, já treinou no dia ou já mediu a
glicemia por perto do horário, o aviso fica quieto. Refeição **pulada** na dieta também
não avisa.

## Com o app aberto e com o app fechado

Com o app **aberto**, o disparo é no minuto certo. Com o app **fechado**:

| Situação | Como o aviso chega |
|---|---|
| **Com conta** | O **servidor** manda cada aviso na hora (Web Push), no Android e no iPhone (iOS 16.4+, com o app instalado na Tela de Início). O aparelho manda a agenda dos próximos **3 dias** pro servidor, e de novo a cada mudança que importa (bebeu água, comeu, treinou, mudou o plano). O servidor só entrega no horário, e na chegada o service worker ainda confere se o aviso continua valendo. |
| **Sem conta** | Quem acorda o app é o Android (*Periodic Background Sync*, só com o app instalado). Pode atrasar bastante, e no iPhone não existe. |

O aviso de água tem o botão **+250 ml**, que abre o app já registrando. O botão **Testar**
da tela de lembretes manda o aviso **pelo servidor**, então prova o caminho inteiro até o
celular.

## Onde fica no código

| O quê | Onde |
|---|---|
| Agenda, disparo com o app aberto e agenda do push | `src/lib/lembretes/lembretes.ts` |
| Inscrição deste aparelho no Web Push | `src/lib/lembretes/push.ts` |
| Service worker (avisos com o app fechado) | `public/lembretes-sw.js`, carregado pelo `vite.config.ts` (vite-plugin-pwa, `importScripts`) |
| Entrega no servidor | `servidor/push.js`, tabelas `push_inscricoes` e `push_avisos` |

As chaves VAPID do push são geradas na primeira subida do servidor e guardadas no banco
(tabela `config`). Ver [Publicar](../publicar.md#push-dos-lembretes).
