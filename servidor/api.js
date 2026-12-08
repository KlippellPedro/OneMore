/**
 * A API do OneMore. Mora no MESMO servidor que serve o site, sob /api/, e isso
 * e uma decisao de projeto: mesma origem significa zero CORS, zero mixed
 * content e cookie HttpOnly funcionando - que e o unico jeito de guardar
 * sessao sem deixar o token ao alcance de qualquer script da pagina.
 *
 * Rotas:
 *   POST   /api/conta    cria a conta e ja deixa logado (uma conta por e-mail)
 *   DELETE /api/conta    apaga a conta e tudo dela (logado + confirma a senha)
 *   POST   /api/sessao   entra
 *   DELETE /api/sessao   sai
 *   GET    /api/eu       quem esta logado (204 se ninguem)
 *   POST   /api/senha/esqueci    manda por e-mail o link de redefinir a senha (sem login; sempre 204)
 *   POST   /api/senha/link       confere se o link do e-mail ainda vale (sem login)
 *   POST   /api/senha/redefinir  cria a senha nova com o link do e-mail e ja entra (sem login)
 *   PUT    /api/senha        troca a senha sabendo a atual (logado); fecha as OUTRAS sessoes
 *   DELETE /api/sessoes/outras  sai de todos os outros aparelhos, menos este (logado)
 *   GET    /api/config   o que o servidor oferece (hoje: se o login com Google esta ligado)
 *   GET    /api/google/entrar    comeca o login com Google: guarda o desafio e redireciona (302)
 *   GET    /api/google/retorno   o Google volta pra ca com o codigo: confere, escolhe a conta, entra (302)
 *   GET    /api/google/perfil    nome e foto do Google, uma vez so, logo depois de entrar (logado)
 *   DELETE /api/google           desliga o Google da conta; so quem tem senha (logado)
 *   GET    /api/dados    baixa o backup da conta (204 se ainda nao enviou nada)
 *   PUT    /api/dados    sobe o backup da conta
 *   GET    /api/push/chave      chave VAPID publica, pro navegador se inscrever
 *   POST   /api/push/inscricao  este aparelho aceita push (logado)
 *   DELETE /api/push/inscricao  este aparelho nao quer mais (logado)
 *   PUT    /api/push/agenda     os proximos lembretes deste aparelho (logado)
 *   POST   /api/push/teste      manda um aviso agora, pra conferir (logado)
 *   GET    /api/amigos          meu codigo de convite + amigos com o cartao de cada um (logado)
 *   POST   /api/amigos          vira amigo de quem e dono do codigo (logado)
 *   DELETE /api/amigos          desfaz uma amizade, dos dois lados (logado)
 *   POST   /api/amigos/convite  gera ou troca meu codigo de convite (logado)
 *   DELETE /api/amigos/convite  desliga meu codigo: ninguem mais me adiciona (logado)
 *   PUT    /api/amigos/cartao   o resumo que meus amigos veem (logado)
 *   PUT    /api/social/pulso    o sinal deste aparelho (online, treinando) e a resposta com a presenca dos amigos (logado)
 *   GET    /api/social/ao-vivo?id=  a foto do momento do treino de um amigo (logado, so amigo)
 *   GET    /api/conversas       minhas conversas: a ultima mensagem de cada e quantas nao li (logado)
 *   GET    /api/conversas/mensagens?com=&antes=|depois=  uma pagina da conversa (logado, amigo ou equipe)
 *   POST   /api/conversas/mensagens  manda texto, reacao, "bora treinar?" ou treino (logado, amigo ou equipe)
 *   PUT    /api/conversas/lida  marco a conversa como lida (logado)
 *   GET    /api/envios          treinos e dietas que mandaram pra mim, pendentes (logado)
 *   POST   /api/envios          manda treino ou dieta pra amigos (logado)
 *   DELETE /api/envios          usei ou recusei: tira da caixa (logado)
 *   GET    /api/equipe          minha equipe (se sou treinador) e a equipe em que sou aluno (logado)
 *   POST   /api/equipe          cria minha equipe de treinador (logado)
 *   PUT    /api/equipe          muda nome, meu nome ou o codigo da equipe (logado)
 *   DELETE /api/equipe          desfaz minha equipe (logado)
 *   POST   /api/equipe/entrar   entro numa equipe com o codigo, dizendo o que libero (logado)
 *   PUT    /api/equipe/permissoes  mudo o que libero pro treinador (logado)
 *   DELETE /api/equipe/sair     saio da equipe em que sou aluno (logado)
 *   GET    /api/equipe/aluno?id=  o que um aluno meu liberou (logado, treinador)
 *   DELETE /api/equipe/aluno    tiro um aluno da equipe (logado, treinador)
 *   PUT    /api/equipe/prescricao  mando treino ou dieta montados pra um aluno (logado, treinador)
 *   POST   /api/erro     o app relata um erro de tela; vira uma linha `[erro-app]` no log (sem login, sem banco)
 */
import { configurado, pronto } from './banco.js'
import { limparRelato, linhaDoRelato, MAX_RELATOS_POR_IP, MAX_RELATOS_GLOBAL } from './erros.js'
import { responder, erro, lerCorpo } from './http.js'
import { ipDe, contar, HORA_MS } from './freios.js'
import { ROTAS as rotasConta } from './rotas-conta.js'
import { ROTAS as rotasDados } from './rotas-dados.js'
import { ROTAS as rotasSocial } from './rotas-social.js'
import { ROTAS as rotasEquipe } from './rotas-equipe.js'

// o que os testes (e o resto do servidor) sempre importaram daqui continua aqui
export { lerCorpo, LIMITE_CORPO_CONTA } from './http.js'
export {
  ipDe, freadoPorIp, freadoPorConta, freadoNoConvite, esqueciPorIpDemais, esqueciPorContaDemais, escritasDemais,
  MAX_POR_IP, MAX_POR_CONTA, MAX_CONVITE, MAX_ESQUECI_POR_IP, MAX_ESQUECI_POR_CONTA, MAX_ESCRITAS_POR_MINUTO,
} from './freios.js'
export { SENHA_MAXIMA, googleDeps, mandarLinkDeRedefinicao } from './rotas-conta.js'

/** Relato de erro: mensagem (300) + pilha (1500) + rota, versao e a moldura do JSON, com folga pra acento escapado. */
export const LIMITE_CORPO_ERRO = 8 * 1024

/**
 * O app relata aqui o erro que tomou. Sem login (o erro pode ser justamente o
 * de quem nao conseguiu entrar) e sem banco (e so uma linha de log). Acima do
 * teto por IP ou do teto geral o relato e descartado em silencio: quem relata
 * nao tem o que fazer com a recusa, e o log nao pode virar alvo de enchente.
 */
async function postErro(req, res) {
  const relato = limparRelato(await lerCorpo(req, LIMITE_CORPO_ERRO))
  if (!relato) return erro(res, 400, 'Relato inválido.')
  const demais = contar(`erro-ip:${ipDe(req)}`, MAX_RELATOS_POR_IP, HORA_MS)
    || contar('erro-global', MAX_RELATOS_GLOBAL, HORA_MS)
  if (!demais) console.error(linhaDoRelato(relato))
  responder(res, 204)
}

/** Rotas que funcionam mesmo com o banco fora do ar: erro de tela nao pode depender dele. */
const ROTAS_SEM_BANCO = {
  'POST /api/erro': postErro,
}

/**
 * Uma linha por requisicao, sucesso ou erro - e nao so quando estoura excecao.
 * Sem isto, a unica visibilidade de erro era `console.error` nos casos que
 * derrubam excecao, e a falha de sincronizacao guardada no proprio aparelho
 * de quem tomou o erro (ver registrarFalha em lib/sync/sync.ts) - que ninguem mais
 * ve sem pedir print. Isto nao manda nada pra lugar nenhum, so loga: o log da
 * Discloud ja da pra somar "quantos 503 hoje" ou "que fracao das tentativas de
 * login volta 401" sem precisar de servico de telemetria nenhum.
 */
function logarAcesso(req, caminho, status, desde) {
  console.log(`[api] ${req.method} ${caminho} -> ${status} (${Date.now() - desde}ms)`)
}

/**
 * Devolve true se tratou a requisicao. O servidor de arquivos so e consultado
 * quando isso retorna false, entao /api nunca cai no index.html.
 */
export async function tratarApi(req, res, caminho) {
  if (caminho !== '/api' && !caminho.startsWith('/api/')) return false
  const desde = Date.now()

  /**
   * CSRF, em camada dupla com o SameSite=Lax do cookie: o navegador informa em
   * `Sec-Fetch-Site` de onde veio a requisicao, e isso um site malicioso nao
   * consegue forjar. Escrita (POST/PUT/DELETE) vinda de OUTRO site e barrada
   * antes de chegar na rota. Nao se compara Origin/Host de proposito: atras do
   * proxy da Discloud o Host pode nao ser o que o navegador digitou, e isso
   * derrubaria o login de todo mundo. Navegador sem o cabecalho (antigo) segue
   * so com o SameSite - e `curl`/scripts, que nao sao vetor de CSRF, tambem.
   */
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origem = req.headers['sec-fetch-site']
    if (origem === 'cross-site' || origem === 'same-site') {
      erro(res, 403, 'Requisição de outro site bloqueada.')
      logarAcesso(req, caminho, 403, desde)
      return true
    }
  }

  const chave = `${req.method} ${caminho}`
  const semBanco = ROTAS_SEM_BANCO[chave]

  // sem banco a conta nao funciona, mas o site continua servindo normalmente
  if (!semBanco && (!configurado || !pronto)) {
    erro(res, 503, 'O servidor ainda não está conectado ao banco. Tente daqui a pouco.')
    logarAcesso(req, caminho, 503, desde)
    return true
  }

  const rota = semBanco ?? ROTAS[chave]
  if (!rota) {
    erro(res, 404, 'Rota não encontrada.')
    logarAcesso(req, caminho, 404, desde)
    return true
  }

  try {
    await rota(req, res)
  } catch (e) {
    // erro do cliente (400, 413) ja aparece na linha de acesso; stack so pro que e nosso
    if (!e.status || e.status >= 500) console.error(`[api] ${req.method} ${caminho}:`, e)
    if (!res.headersSent) {
      // mensagem generica pra fora: detalhe de erro interno so no log
      erro(res, e.status ?? 500, e.status ? e.message : 'Erro no servidor.',
        e.fechar ? { Connection: 'close' } : undefined)
    }
    // corpo grande demais: o resto nao vai ser lido, entao a conexao fecha depois da resposta
    if (e.fechar) res.once('finish', () => req.destroy())
  }
  logarAcesso(req, caminho, res.statusCode, desde)
  return true
}

/**
 * A tabela de rotas e a soma das de cada assunto (rotas-*.js). Rota repetida em dois
 * assuntos e erro de quem escreveu, e quebra o servidor ao subir, nao em producao.
 */
const ROTAS = {}
for (const tabela of [rotasConta, rotasDados, rotasSocial, rotasEquipe]) {
  for (const [chave, handler] of Object.entries(tabela)) {
    if (chave in ROTAS) throw new Error(`rota repetida: ${chave}`)
    ROTAS[chave] = handler
  }
}
