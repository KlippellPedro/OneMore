/**
 * Servidor do OneMore: serve o site compilado (site/) e a API sob /api/.
 *
 * A Discloud exige que TYPE=site escute em 0.0.0.0:8080, entao a pasta do
 * site nao sobe sozinha - precisa de alguem servindo.
 *
 * Site e API no MESMO processo e na MESMA origem de proposito: assim nao existe
 * CORS, nao existe mixed content e o cookie de sessao pode ser HttpOnly - que e
 * o que mantem o token fora do alcance de qualquer script da pagina.
 */
// PRIMEIRO import de proposito: popula process.env antes que banco.js seja
// avaliado e va procurar a DATABASE_URL.
import './servidor/env.js'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { basename, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, gzip as gzipCompress, constants as zlib } from 'node:zlib'
import { conectarComRetentativa, configurado } from './servidor/banco.js'
import { iniciarPush, iniciarEntregas } from './servidor/push.js'
import { iniciarLimpezaDeMensagens } from './servidor/mensagens.js'
import { tratarApi } from './servidor/api.js'
import { apagarRedefinicoesVencidas } from './servidor/auth.js'
import { emailConfigurado, resumoDoProvedor, urlPublica } from './servidor/correio.js'
import { CABECALHOS_SEGURANCA } from './servidor/seguranca.js'
import { injetarUrlPublica } from './servidor/pagina.js'

// "site" e nao "dist" de proposito - veja build.outDir no vite.config.ts
const RAIZ = join(fileURLToPath(new URL('.', import.meta.url)), 'site')
/**
 * 8080 e o que a Discloud espera de um TYPE=site. `--porta` existe so pro
 * desenvolvimento em maquina onde a 8080 ja esta ocupada - e argumento, e nao
 * PORT no .env, pra ninguem copiar o PORT pras Variaveis da Discloud: um
 * valor errado la derrubaria o site em producao.
 */
const argPorta = process.argv.find(a => a.startsWith('--porta='))
const PORTA = process.env.PORT || argPorta?.split('=')[1] || 8080

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

/**
 * O service worker e o index nunca podem ficar presos em cache, senao o app
 * atualizado nunca chega no celular. O resto do build tem hash no nome, entao
 * pode cachear pra sempre.
 *
 * lembretes-sw.js entra na lista porque o sw.js o importa: ao atualizar, o
 * navegador busca o importado pelo cache HTTP - com 1 dia de cache, o
 * service worker novo subia com os lembretes velhos (sem o push) por ate 24 h.
 */
function cacheDe(caminho) {
  if (/(^|\/)(sw|registerSW|lembretes-sw)\.js$|\.webmanifest$|index\.html$/.test(caminho)) {
    return 'no-cache'
  }
  return caminho.includes('/assets/')
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=86400'
}

async function achar(caminhoDecodificado) {
  // normalize + prefixo obrigatorio barram ../.. tentando sair da pasta
  const relativo = normalize(caminhoDecodificado).replace(/^(\.\.[/\\])+/, '')
  let alvo = join(RAIZ, relativo)
  // com o separador no fim: "site-secreto" tambem comeca com "site"
  if (alvo !== RAIZ && !alvo.startsWith(RAIZ + sep)) return null

  try {
    if ((await stat(alvo)).isDirectory()) alvo = join(alvo, 'index.html')
    return alvo
  } catch {
    return null
  }
}

/** Texto comprime ~70%: o JS do app cai de ~730 KB pra ~200 KB no 4G da academia. */
const COMPRIMIVEIS = new Set(['.html', '.js', '.css', '.json', '.webmanifest', '.svg', '.txt'])
const brotli = promisify(brotliCompress)
const gzip = promisify(gzipCompress)

/**
 * Arquivo lido e comprimido UMA vez, guardado em memoria. O site/ so muda num
 * deploy novo - que reinicia o processo - entao nao ha o que invalidar. Cabe
 * folgado: o site inteiro, com as versoes comprimidas, da poucos MB.
 *
 * Guarda a promessa, nao o resultado: duas requisicoes do mesmo arquivo
 * chegando juntas na primeira vez comprimem uma vez so.
 */
const memoria = new Map()

function carregar(alvo) {
  let item = memoria.get(alvo)
  if (!item) {
    item = (async () => {
      let corpo = await readFile(alvo)
      // as tags de pre-visualizacao do link precisam de endereco absoluto (ver servidor/pagina.js)
      if (basename(alvo) === 'index.html') {
        corpo = Buffer.from(injetarUrlPublica(corpo.toString('utf8'), urlPublica()))
      }
      if (!COMPRIMIVEIS.has(extname(alvo)) || corpo.length < 1024) return { corpo }
      const [br, gz] = await Promise.all([
        brotli(corpo, { params: { [zlib.BROTLI_PARAM_QUALITY]: 11 } }),
        gzip(corpo, { level: 9 }),
      ])
      return { corpo, br, gz }
    })()
    memoria.set(alvo, item)
    // erro de leitura nao pode ficar guardado pra sempre
    item.catch(() => memoria.delete(alvo))
  }
  return item
}

const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local')
    // a API vem antes do disco: senao /api/dados cairia no fallback do index
    if (await tratarApi(req, res, url.pathname)) return
    // arquivo estatico so se le: POST/PUT/DELETE num caminho de pagina nao tem o que fazer
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, {
        Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8', ...CABECALHOS_SEGURANCA,
      })
      return res.end('Metodo nao permitido.')
    }
    let caminho
    try {
      caminho = decodeURIComponent(url.pathname)
    } catch {
      // %E0%A4%A: URL quebrada de proposito. E erro de quem pediu, nao do servidor
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...CABECALHOS_SEGURANCA })
      return res.end('Endereco invalido.')
    }
    // byte nulo no caminho faria o readFile estourar com detalhe do sistema de arquivos
    if (caminho.includes('\0')) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', ...CABECALHOS_SEGURANCA })
      return res.end('Endereco invalido.')
    }
    /**
     * O app usa rotas em #/, entao caminho de PAGINA desconhecido e o index
     * mesmo. Mas arquivo (tem extensao: /assets/Treinos-abc.js, /icon.png) que
     * nao existe e 404, nunca o index com 200: o service worker novo baixa os
     * assets da versao nova pra guardar, e um que faltasse no servidor chegava
     * como HTML com status 200 - o Workbox guardava aquilo como se fosse o JS,
     * a instalacao "dava certo" e a tela que usa o pedaco quebrava pra sempre
     * naquele aparelho. Com 404 a instalacao falha inteira, a versao anterior
     * continua de pe e o navegador tenta de novo depois. Tambem e o que faz a
     * aba aberta numa versao velha cair no aviso "O app foi atualizado" (ver
     * LimiteDeErro) em vez de tentar rodar HTML como JavaScript.
     */
    let alvo = await achar(caminho)
    if (!alvo) {
      if (extname(caminho)) {
        res.writeHead(404, {
          'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...CABECALHOS_SEGURANCA,
        })
        return res.end('Arquivo nao encontrado.')
      }
      alvo = join(RAIZ, 'index.html')
    }
    const item = await carregar(alvo)
    const aceita = String(req.headers['accept-encoding'] ?? '')
    const [codificacao, corpo] = item.br && /\bbr\b/.test(aceita) ? ['br', item.br]
      : item.gz && /\bgzip\b/.test(aceita) ? ['gzip', item.gz]
        : [null, item.corpo]
    res.writeHead(200, {
      'Content-Type': TIPOS[extname(alvo)] ?? 'application/octet-stream',
      'Cache-Control': cacheDe(alvo.replace(/\\/g, '/')),
      // proxy/CDN no caminho: a versao comprimida so serve pra quem pediu ela
      Vary: 'Accept-Encoding',
      ...(codificacao ? { 'Content-Encoding': codificacao } : {}),
      ...CABECALHOS_SEGURANCA,
    })
    res.end(corpo)
  } catch (e) {
    // o detalhe (que pode ter caminho de pasta do servidor) fica so no log
    console.error('[site] erro ao servir', req.url, e)
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', ...CABECALHOS_SEGURANCA })
    }
    res.end('Erro ao servir o site.')
  }
})

/**
 * Sem site/index.html todo caminho vira 500, e a Discloud troca 5xx pela
 * pagina de erro DELA - o log fica limpo e o motivo real, invisivel. Ja custou
 * um deploy inteiro de diagnostico, entao agora o aviso sai na subida.
 */
try {
  await stat(join(RAIZ, 'index.html'))
} catch {
  console.error(
    `[site] ${join(RAIZ, 'index.html')} NAO existe - o site vai responder 500 em tudo.\n`
    + '       Rode `npm run build:site` e garanta que site/ esta no pacote enviado.',
  )
}

// escuta PRIMEIRO e conecta no banco depois, em segundo plano: o site e
// estatico e nao depende do Postgres pra nada. Enquanto a conexao nao vem, a
// API responde 503 e o site funciona normal.
servidor.listen(PORTA, '0.0.0.0', () => {
  console.log(`OneMore em http://0.0.0.0:${PORTA} (site + /api)`)
  // diz no log como o e-mail esta (nunca a chave): "esqueci a senha" depende disso
  if (emailConfigurado()) console.log(`[email] envio pronto (${resumoDoProvedor()}), links em ${urlPublica()}`)
  else console.warn('[email] NAO configurado - "esqueci a senha" responde 503. Veja RESEND_API_KEY / SMTP_HOST / URL_PUBLICA no .env.example.')
})
// o push precisa das tabelas (e das chaves que moram nelas): so depois do banco
conectarComRetentativa()
  .then(async () => {
    if (!configurado) return
    // a limpeza de mensagens antigas nao depende do push: sobe primeiro
    iniciarLimpezaDeMensagens()
    setInterval(() => {
      apagarRedefinicoesVencidas().catch(e => console.error('[senha] limpeza dos links falhou:', e.message))
    }, 60 * 60_000).unref()
    await iniciarPush()
    iniciarEntregas()
  })
  .catch(e => console.error('[push] nao iniciou - lembrete com o app fechado fica desligado:', e.message))
