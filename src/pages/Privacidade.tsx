import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Titulo } from '../components/Cabecalho'
import { BarraTopo } from '../components/BarraTopo'
import { Card } from '../components/ui'
import { CONTATO, RESPONSAVEL, POLITICA_ATUALIZADA_EM } from '../lib/sync/privacidade'

/**
 * Politica de privacidade. Dois jeitos de chegar aqui, por isso dois exports:
 *
 *  - rota /privacidade (dentro do app, com Perfil e barra de abas);
 *  - a tela de entrada, que aparece ANTES do HashRouter existir - la nao da pra
 *    usar useNavigate, entao ela renderiza `Politica` direto com um onVoltar e
 *    `semConta`: o sino e o avatar do topo (AcoesConta) precisam do roteador e
 *    derrubavam a tela - quem tocava em "politica de privacidade" no cadastro via
 *    "Algo deu errado".
 *
 * O texto descreve o que o codigo FAZ hoje (servidor/ e src/lib/sync/sync.ts). Se
 * mudar o que o app coleta, guarda ou manda pra fora, mude aqui junto e atualize
 * POLITICA_ATUALIZADA_EM em lib/sync/privacidade.ts.
 */
export function Politica({ onVoltar, rotulo = 'Voltar', semConta = false }: {
  onVoltar: () => void; rotulo?: string; semConta?: boolean
}) {
  const quem = RESPONSAVEL || 'o desenvolvedor do OneMore'

  return (
    <div className="min-h-full max-w-[560px] mx-auto pb-16">
      <div className="px-4 safe-pt-4">
        <button onClick={onVoltar}
          className="toque text-[13px] font-semibold text-accent py-1.5 -ml-1 px-1">
          {'<'} {rotulo}
        </button>
      </div>
      {semConta
        ? <BarraTopo titulo="Política de privacidade" sub={`Atualizada em ${POLITICA_ATUALIZADA_EM}`} />
        : <Titulo titulo="Política de privacidade" sub={`Atualizada em ${POLITICA_ATUALIZADA_EM}`} />}

      <div className="px-4 space-y-3">
        <Card className="p-4" destaque>
          <h2 className="text-[14px] font-bold mb-2">Em resumo</h2>
          <ul className="text-[13px] leading-relaxed space-y-1.5 list-disc pl-4">
            <li>Sem conta, <b>seus dados não saem do seu aparelho</b>. O app funciona inteiro assim. A única coisa que ele pode enviar é um <b>relato técnico quando algo quebra</b>, sem nada seu (seção 2).</li>
            <li>Com conta, guardamos seu e-mail e um <b>backup dos seus dados</b> (inclusive de saúde, se você preencher) para você usar em mais de um aparelho.</li>
            <li>Não há anúncios, rastreadores nem análise de uso. <b>Não vendemos nem compartilhamos</b> seus dados para marketing.</li>
            <li>Se você usar o <b>Social</b>, quem você adicionou vê um <b>resumo de treino</b> seu, se você está online e, se você deixar, o treino em andamento. Nunca dieta, peso, medidas, glicemia ou e-mail. Tudo isso dá para desligar em Configurações &gt; Privacidade no social.</li>
            <li>As <b>mensagens</b> não têm criptografia de ponta a ponta e são apagadas depois de 180 dias.</li>
            <li>Se você entrar na <b>equipe de um treinador</b>, ele vê seus treinos e, <b>só se você ligar</b>, suas medidas e sua dieta. Glicemia e dados de saúde nunca.</li>
            <li>Você pode baixar tudo (em Configurações &gt; Seus dados) e <b>excluir a conta</b> (em Conta e segurança) quando quiser.</li>
          </ul>
        </Card>

        <Secao n={1} titulo="Quem é o responsável">
          <p>
            Quem decide como seus dados são tratados (o controlador, na LGPD) é {quem}.{' '}
            {CONTATO
              ? <>Para qualquer pedido sobre seus dados, escreva para <a href={`mailto:${CONTATO}`} className="text-accent font-semibold">{CONTATO}</a>.</>
              : <>Para qualquer pedido sobre seus dados, fale com quem lhe passou o app.</>}
          </p>
        </Secao>

        <Secao n={2} titulo="O que fica só no seu aparelho">
          <p>
            Perfil, treinos, histórico, dieta, água, medidas, glicemia, XP e preferências ficam
            no armazenamento do próprio navegador (IndexedDB e localStorage). Se você usa o app
            sem conta, <b>é só isso</b>: nenhum desses dados é enviado a nós. Apagar os dados do
            navegador ou usar &quot;Apagar tudo&quot; em Configurações &gt; Seus dados remove tudo.
          </p>
          <p className="mt-2">
            <b>Uma exceção, com ou sem conta:</b> quando o app dá erro, ele envia ao servidor um
            relato técnico para que o problema possa ser corrigido: a mensagem do erro, o trecho
            do código do app onde falhou, a tela em que você estava (só o caminho, sem
            identificadores), a versão do app e se o erro veio da tela ou do navegador. Não leva
            seus treinos, dieta, medidas, nome nem e-mail (se um e-mail aparecer no texto do
            erro, é apagado antes). Vira uma linha no registro do servidor, sem ligação com a sua
            conta, e é limitado a poucos relatos por abertura do app.
          </p>
        </Secao>

        <Secao n={3} titulo="O que guardamos quando você cria uma conta">
          <ul className="list-disc pl-4 space-y-1.5">
            <li><b>E-mail.</b> Serve para identificar a conta. Cada e-mail só pode ter uma conta.</li>
            <li><b>Senha.</b> Guardamos apenas um <i>hash</i> (scrypt), nunca o texto. Nem nós conseguimos ver sua senha. Se você esquecer, pedimos um link de redefinição para o seu e-mail: ele vale por 1 hora, funciona uma vez só, e do link guardamos apenas uma impressão digital (SHA-256), nunca o link em si.</li>
            <li>
              <b>Entrar com o Google</b>, se você escolher: o identificador da sua conta Google e o
              seu e-mail. O nome e a foto vêm uma vez, passam pela memória do servidor por até 10
              minutos e vão para o seu perfil no app (que você pode trocar depois). Pedimos só
              as informações básicas (identificação, e-mail e perfil): não acessamos seus
              contatos, e-mails nem arquivos, e o Google não nos entrega a sua senha. O endereço da
              foto no Google não fica guardado. Dá para desconectar o Google em Conta e segurança.
            </li>
            <li>
              <b>Backup dos seus dados</b>, enviado pelo app ao sincronizar: nome, foto de perfil
              (se você escolher uma; fica reduzida a um quadradinho de 256 px), sexo, data de
              nascimento ou idade, altura, peso, objetivo e metas, treinos e histórico, dieta e
              alimentos, água, medidas corporais, XP e conquistas. Se você ativar, também{' '}
              <b>dados de saúde</b>: seleção de diabetes tipo 1 ou 2 e registros de glicemia, hipertensão e
              restrições alimentares (alergias e intolerâncias).
            </li>
            <li><b>Sessão.</b> Um cookie essencial (<code>onemore_sessao</code>), inacessível a scripts da página, mantém você conectado por até 90 dias. No servidor guardamos só um hash dele. Durante o &quot;Continuar com o Google&quot;, outro cookie, temporário (<code>onemore_google</code>, 10 minutos), guarda os códigos de segurança da volta e some em seguida.</li>
            <li>
              <b>Amigos</b>, se você criar um código de convite ou adicionar alguém: o código, quem
              são seus amigos e o seu <b>cartão</b>, um resumo montado pelo app com nome, a
              miniatura da sua foto (se houver e se você deixar), XP,
              sequência de dias, dias em que você treinou nas últimas 5 semanas, os últimos 5
              treinos (nome, data, séries, volume e duração), quantos treinos e recordes você tem
              e suas 3 maiores cargas. O cartão só fica guardado enquanto você tiver código ou amigo.
            </li>
            <li>
              <b>Presença e treino ao vivo</b>, para os seus amigos: se você está online ou
              treinando, quando foi visto pela última vez e, durante o treino, uma &quot;foto do
              momento&quot; com o nome da rotina, os exercícios, as cargas e as repetições. Isso fica
              na <b>memória do servidor</b> e some em poucos minutos sem sinal do aparelho; só o
              &quot;visto por último&quot; é guardado no banco. Nada de dieta, peso, medidas, glicemia, saúde ou
              e-mail. Você desliga o online, o ao vivo e a foto em Configurações &gt; Privacidade no social.
            </li>
            <li>
              <b>Mensagens</b> entre amigos e entre treinador e aluno: o texto, reações, convites
              para treinar e treinos compartilhados. Ficam no banco <b>sem criptografia de ponta a
              ponta</b> (quem administra o banco tecnicamente poderia lê-las, e esse acesso é
              restrito) e são apagadas <b>depois de 180 dias</b>, quando a amizade é desfeita ou
              quando uma das contas é excluída. O aviso no celular leva o começo do texto e viaja
              criptografado até o aparelho; o serviço de notificação do navegador não vê o conteúdo.
            </li>
            <li>
              <b>Equipe</b>, se você criar uma ou entrar numa: o nome da equipe e do treinador, o
              código de convite, quando você entrou, o que você liberou para o treinador e o treino
              e a dieta que ele montou para você.
            </li>
            <li>
              <b>Treinos e dietas enviados</b> (de um amigo, ou do treinador para o aluno): uma cópia
              das rotinas, exercícios, refeições e alimentos enviados, guardada até quem recebeu usar
              ou recusar.
            </li>
            <li><b>Lembretes com o app fechado</b>, se você aceitar notificações: o endereço e as chaves de notificação do seu navegador e a agenda dos próximos lembretes (título e texto, como &quot;beber água&quot;).</li>
            <li><b>Registros técnicos.</b> O servidor anota, para cada requisição, o método, o caminho, o código de resposta e o tempo. Não anota e-mail, senha nem o conteúdo dos seus dados. Os relatos de erro descritos na seção 2 entram nesse mesmo registro. O endereço IP é usado, só na memória, para limitar tentativas de login seguidas; a hospedagem pode registrar IPs na infraestrutura dela.</li>
          </ul>
          <p className="mt-2">
            Dados de saúde são <b>dados pessoais sensíveis</b>. Você escolhe se os preenche, e o
            app funciona sem eles.
          </p>
        </Secao>

        <Secao n={4} titulo="Para que usamos, e com qual base legal">
          <p>
            Usamos esses dados <b>apenas para fazer o app funcionar</b>: entrar na conta, guardar e
            sincronizar seu backup, enviar os lembretes que você ligou e proteger a conta contra
            abuso. A base legal é a execução do serviço que você pediu ao criar a conta (LGPD,
            art. 7º, V) e, para dados de saúde, o seu <b>consentimento</b> (art. 11, I), dado ao
            preenchê-los e sincronizá-los. Mostrar seus dados a um treinador depende do seu{' '}
            <b>consentimento</b> (art. 7º, I, e art. 11, I), dado ao entrar na equipe e ao ligar cada
            item; desligar ou sair da equipe retira na hora. Você pode retirar o consentimento a
            qualquer momento excluindo a conta ou os dados.
          </p>
        </Secao>

        <Secao n={5} titulo="Com quem os dados passam">
          <p className="mb-2">Não vendemos dados e não os usamos para publicidade. Para o app existir, alguns terceiros entram no caminho:</p>
          <ul className="list-disc pl-4 space-y-1.5">
            <li>
              <b>Seus amigos no app.</b> Só se você criar um código ou adicionar alguém: as contas
              ligadas à sua veem o seu cartão (descrito na seção 3), e mais nada. Seu e-mail, sua
              dieta, peso, medidas, glicemia e dados de saúde nunca vão para eles. Quem tiver o seu
              código pode te adicionar, então mande só para quem você quer; na aba Social você
              troca o código, desliga e desfaz amizades, e o cartão some do servidor quando você
              fica sem código e sem amigos.
            </li>
            <li>
              <b>Seu treinador</b>, só se você entrar na equipe dele. Ele vê seus treinos feitos
              (séries, cargas, recordes e histórico do último ano), sua semana de treino, nível,
              sequência e objetivo. Só se você ligar: <b>Corpo</b> (peso, medidas, altura, sexo e
              idade) e <b>Dieta</b> (plano alimentar, o que você registrou de comida e água nos
              últimos 60 dias e suas metas). Ele <b>nunca</b> vê glicemia, diabetes, hipertensão,
              alergias e restrições, lembretes nem seu e-mail. O servidor lê só o que foi liberado e
              não deixa o treinador mudar nada nos seus dados: o treino e a dieta que ele monta
              chegam como sugestão, e você decide se usa. Em Perfil &gt; Equipe você muda o que
              libera ou sai da equipe.
            </li>
            <li>
              <b>Amigos para quem você manda um treino</b> recebem uma cópia das rotinas e dos
              exercícios que você mesmo criou e que elas usam.
            </li>
            <li><b>Discloud</b> hospeda o site e o banco de dados onde ficam sua conta e seu backup.</li>
            <li><b>Google (entrar com o Google).</b> Só se você escolher esse botão: o Google sabe que você entrou no OneMore e nos envia seu identificador, e-mail, nome e foto. O tratamento do lado deles segue a política do Google.</li>
            <li><b>Serviço de envio de e-mail.</b> O seu e-mail passa pelo provedor que entrega as mensagens da conta: o link para redefinir a senha e o aviso de que a senha foi trocada. Não enviamos propaganda nem newsletter.</li>
            <li><b>Serviços de notificação do navegador</b> (Google, Apple, Mozilla ou Microsoft, conforme seu aparelho) entregam os lembretes. O conteúdo viaja criptografado com a chave do seu aparelho; eles veem que existe uma notificação, não o texto.</li>
            <li><b>YouTube (Google).</b> Ao abrir a ficha de um exercício com vídeo, o player do YouTube é carregado e o Google pode receber seu IP e dados do navegador, conforme a política deles. Isso só acontece nessa tela.</li>
          </ul>
        </Secao>

        <Secao n={6} titulo="Como protegemos">
          <p>
            Conexão por HTTPS; senhas e códigos com hash forte; cookie de sessão protegido contra
            leitura por scripts; limite de tentativas de login; cabeçalhos de segurança no site.
            Seu backup fica no banco de dados <b>sem criptografia de ponta a ponta</b>: quem
            administra o banco tecnicamente teria acesso a ele, e esse acesso é restrito. Nenhum
            sistema é 100% seguro; se houver um incidente que possa lhe causar dano relevante,
            avisaremos você e a autoridade competente, como a lei manda.
          </p>
        </Secao>

        <Secao n={7} titulo="Por quanto tempo guardamos">
          <p>
            Enquanto a conta existir. Ao <b>excluir a conta</b> (menu da sua foto &gt; Conta e segurança &gt;
            Excluir minha conta), apagamos na hora a conta, o backup, as sessões, as inscrições de
            notificação, o código de convite, as amizades, o cartão, as mensagens, a sua equipe (se você é
            treinador), o vínculo com o seu treinador e os envios pendentes. As mensagens também
            somem sozinhas depois de 180 dias, e a presença some em minutos. As sessões também vencem sozinhas em 90 dias. Os dados que estão no seu
            aparelho continuam nele até você apagá-los.
          </p>
        </Secao>

        <Secao n={8} titulo="Seus direitos">
          <p className="mb-2">Pela LGPD (art. 18), você pode:</p>
          <ul className="list-disc pl-4 space-y-1.5">
            <li><b>Acessar e levar seus dados</b>: Configurações &gt; Seus dados &gt; Exportar meus dados gera um arquivo JSON com tudo.</li>
            <li><b>Corrigir</b>: edite no próprio app; a sincronização leva a correção para a conta.</li>
            <li><b>Eliminar</b>: &quot;Apagar tudo&quot; zera o conteúdo e &quot;Excluir minha conta&quot; remove a conta.</li>
            <li><b>Retirar o consentimento</b> e pedir informações sobre o tratamento e o compartilhamento.</li>
          </ul>
          <p className="mt-2">
            O que o app não resolver sozinho, peça pelo contato da seção 1; respondemos em até 15
            dias. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
          </p>
        </Secao>

        <Secao n={9} titulo="Menores de idade">
          <p>
            O OneMore não é voltado a crianças. Se você tem menos de 18 anos, use o app com o
            conhecimento de um responsável, principalmente ao criar conta ou informar dados de saúde.
          </p>
        </Secao>

        <Secao n={10} titulo="Mudanças nesta política">
          <p>
            Se o que o app coleta ou compartilha mudar, atualizamos esta página e a data no topo.
          </p>
        </Secao>
      </div>
    </div>
  )
}

function Secao({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) {
  return (
    <Card className="p-4">
      <h2 className="text-[14px] font-bold mb-2">{n}. {titulo}</h2>
      <div className="text-[13px] leading-relaxed text-txt/90">{children}</div>
    </Card>
  )
}

/** A rota /privacidade: volta pras Configuracoes, de onde a pessoa veio. */
export default function Privacidade() {
  const ir = useNavigate()
  return <Politica onVoltar={() => ir('/configuracoes')} rotulo="Configurações" />
}
