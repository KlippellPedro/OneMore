/**
 * O que toda rota da API usa: responder JSON, ler o corpo com teto, exigir login.
 * Os handlers de cada assunto ficam em rotas-*.js; a tabela e o despacho, em api.js.
 */
import { CABECALHOS_SEGURANCA } from './seguranca.js'
import { COOKIE, usuarioDaSessao, lerCookie } from './auth.js'
import { escritasDemais } from './freios.js'

/** O backup inteiro vai num JSON so. 12 MB cobre anos de treino com folga. */
const LIMITE_CORPO = 12 * 1024 * 1024
/** E-mail + senha (ou token + senha): cabe de sobra em 4 KB, mesmo com folga generosa. */
export const LIMITE_CORPO_CONTA = 4 * 1024

export function responder(res, status, corpo, cabecalhos = {}) {
  const texto = corpo === undefined ? '' : JSON.stringify(corpo)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...CABECALHOS_SEGURANCA,
    ...cabecalhos,
  })
  res.end(texto)
}

export const erro = (res, status, msg, cab) => responder(res, status, { erro: msg }, cab)

/**
 * `limite` e por chamada, nao fixo em LIMITE_CORPO: as rotas de conta
 * (e-mail + senha, no maximo umas dezenas de bytes) nao tem motivo pra aceitar
 * o mesmo teto de 12 MB do backup. Sem um limite proprio pra elas, um corpo
 * gigante era lido e bufferizado POR INTEIRO antes de qualquer validacao de
 * campo rodar - poucas requisicoes assim concorrentes ja pressionam os 512 MB
 * de RAM do processo, numa rota que nem exige login. Cortando aqui, durante o
 * streaming, a conexao e derrubada assim que passa do teto - nunca chega a
 * bufferizar o resto.
 */
export function lerCorpo(req, limite = LIMITE_CORPO) {
  return new Promise((ok, falhou) => {
    let tam = 0
    let estourou = false
    const partes = []
    req.on('data', p => {
      if (estourou) return
      tam += p.length
      if (tam > limite) {
        estourou = true
        partes.length = 0
        /**
         * Para de ler, mas NAO derruba a conexao aqui: derrubando antes de
         * responder, o navegador via so "conexao fechada" - e o app mostrava
         * "Sem conexao com o servidor" pra um backup grande demais, que e outra
         * coisa. Quem fecha e o tratarApi, depois que o 413 saiu (ver `fechar`).
         */
        req.pause()
        falhou(Object.assign(new Error('Corpo da requisição grande demais.'), { status: 413, fechar: true }))
        return
      }
      partes.push(p)
    })
    req.on('end', () => {
      if (estourou) return
      if (!partes.length) return ok({})
      try {
        ok(JSON.parse(Buffer.concat(partes).toString('utf8')))
      } catch {
        falhou(Object.assign(new Error('JSON invalido.'), { status: 400 }))
      }
    })
    req.on('error', falhou)
  })
}

export async function exigirLogin(req, res) {
  const u = await usuarioDaSessao(lerCookie(req, COOKIE))
  if (!u) {
    erro(res, 401, 'Entre na sua conta.')
    return null
  }
  if (req.method !== 'GET' && req.method !== 'HEAD' && escritasDemais(u.id)) {
    erro(res, 429, 'Muitas alterações seguidas. Espere um minuto.')
    return null
  }
  return u
}
