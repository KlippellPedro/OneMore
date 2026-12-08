/**
 * Mandar e-mail. O OneMore so manda e-mail transacional (o link de redefinir a
 * senha e o aviso de senha alterada) - nada de propaganda -, entao um provedor
 * simples resolve. Tres jeitos, escolhidos pelas variaveis de ambiente:
 *
 *   RESEND_API_KEY      Resend (https://resend.com): API HTTPS, o jeito
 *                       recomendado pra lancar. Precisa de dominio proprio
 *                       verificado pra entregar a qualquer pessoa.
 *   SMTP_HOST ...       qualquer servidor SMTP com login. O caminho gratis e
 *                       rapido e o Gmail com "senha de app" (smtp.gmail.com):
 *                       serve pra comecar, mas o remetente e a conta Gmail e
 *                       o limite e baixo.
 *   EMAIL_CAIXA=pasta   so desenvolvimento e teste: grava cada e-mail como
 *                       arquivo .json na pasta, sem mandar nada pra ninguem.
 *                       Ignorado quando PRODUCAO=1.
 *
 * As chaves do Google (login com Google) NAO servem pra mandar e-mail: sao outra
 * coisa. Ver docs/conta-e-sincronizacao.md ("Esqueci a senha").
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { analisarRemetente, formatarEndereco, montarMensagem, enviarSmtp } from './smtp.js'

const TEMPO_API_MS = 15_000

/** Sem "/" no fim, e so http(s): e dai que sai o link do e-mail. */
function limparUrl(v) {
  const t = String(v ?? '').trim().replace(/\/+$/, '')
  return /^https?:\/\/[^\s/]+/.test(t) ? t : null
}

/**
 * Endereco publico do app, usado nos links dos e-mails. SEMPRE vem da
 * configuracao e nunca do cabecalho Host da requisicao: quem controla o Host
 * pediria uma redefinicao e o link do e-mail apontaria pro site dele.
 * Em producao a variavel e obrigatoria; no desenvolvimento cai no Vite local.
 */
export function urlPublica(env = process.env) {
  const configurada = limparUrl(env.URL_PUBLICA)
  if (configurada) return configurada
  return env.PRODUCAO === '1' ? null : 'http://localhost:5173'
}

/**
 * Valor de variavel de ambiente: sem espaco nas pontas e sem as aspas que a
 * pessoa as vezes cola junto no painel (`"valor"` ou `'valor'`).
 */
function limpar(v) {
  return String(v ?? '').trim().replace(/^(["'])(.*)\1$/s, '$2').trim()
}

/** smtp.gmail.com e smtp.googlemail.com. */
const ehGmail = host => /(^|\.)(gmail|googlemail)\.com$/i.test(host)

/**
 * O Google mostra a senha de app em 4 grupos separados por espaco
 * ("abcd efgh ijkl mnop"), e quem copia leva os espacos junto. Eles nao fazem
 * parte da senha: com eles o Gmail responde 535 "Username and Password not
 * accepted". Pros outros servidores a senha vai como esta (so sem as pontas).
 */
function senhaSmtp(host, valor) {
  const s = limpar(valor)
  return ehGmail(host) ? s.replace(/\s+/g, '') : s
}

/** O que esta configurado: `{ tipo, ... }` ou null se o servidor nao consegue mandar e-mail. */
export function lerConfiguracao(env = process.env) {
  const producao = env.PRODUCAO === '1'
  const caixa = String(env.EMAIL_CAIXA ?? '').trim()
  if (caixa && !producao) {
    return { tipo: 'caixa', pasta: caixa, de: { nome: 'OneMore', email: 'nao-responda@onemore.local' } }
  }

  const de = analisarRemetente(limpar(env.EMAIL_REMETENTE))
  if (env.RESEND_API_KEY) {
    // o Resend recusa remetente sem dominio verificado: sem EMAIL_REMETENTE nao ha o que mandar
    return de ? { tipo: 'resend', chave: limpar(env.RESEND_API_KEY), de } : null
  }
  if (limpar(env.SMTP_HOST)) {
    const host = limpar(env.SMTP_HOST)
    const usuario = limpar(env.SMTP_USUARIO)
    const remetente = de ?? analisarRemetente(usuario) ?? null
    if (!remetente) return null
    const porta = Number(limpar(env.SMTP_PORTA)) || 465
    return {
      tipo: 'smtp', host, porta, usuario, senha: senhaSmtp(host, env.SMTP_SENHA),
      // o Gmail ignora o nome: o remetente e sempre a conta que fez o login
      de: { nome: remetente.nome ?? 'OneMore', email: remetente.email },
    }
  }
  return null
}

/** O servidor consegue mandar o link E sabe pra onde ele deve apontar. */
export function emailConfigurado(env = process.env) {
  return lerConfiguracao(env) !== null && urlPublica(env) !== null
}

/** Qual provedor esta valendo, pro log de inicializacao (nunca a chave). */
export const provedorAtual = (env = process.env) => lerConfiguracao(env)?.tipo ?? null

/**
 * Resumo pro log de inicializacao: o que ajuda a achar erro de configuracao
 * (qual usuario, qual porta, quantos caracteres tem a senha - uma senha de app
 * do Google tem 16), NUNCA a senha nem a chave.
 */
export function resumoDoProvedor(env = process.env) {
  const c = lerConfiguracao(env)
  if (!c) return null
  if (c.tipo === 'smtp') {
    return `smtp ${c.host}:${c.porta}, usuario ${c.usuario || '(nenhum)'}, senha com ${c.senha.length} caracteres, remetente ${c.de.email}`
  }
  if (c.tipo === 'resend') return `resend, remetente ${c.de.email}`
  return c.tipo
}

/** O link do e-mail: o token vai depois do "#", que o navegador nao manda pra servidor nenhum. */
export function linkDeRedefinicao(token, env = process.env) {
  const base = urlPublica(env)
  if (!base) throw new Error('URL_PUBLICA nao configurada.')
  return `${base}/#/redefinir-senha?token=${encodeURIComponent(token)}`
}

/**
 * Manda um e-mail. Lanca erro se falhar (quem chama decide o que fazer: quase
 * sempre so registrar no log, porque a resposta da API nao pode dizer se a
 * conta existe). `deps` e pros testes.
 */
export async function enviarEmail({ para, assunto, texto, html }, env = process.env, deps = {}) {
  const cfg = lerConfiguracao(env)
  if (!cfg) throw new Error('Envio de e-mail nao configurado.')
  const fetchFn = deps.fetch ?? globalThis.fetch

  if (cfg.tipo === 'caixa') {
    await mkdir(cfg.pasta, { recursive: true })
    const arquivo = join(cfg.pasta, `${Date.now()}-${randomUUID().slice(0, 8)}.json`)
    await writeFile(arquivo, JSON.stringify({ para, assunto, texto, html, de: formatarEndereco(cfg.de) }, null, 2))
    return { id: arquivo }
  }

  if (cfg.tipo === 'resend') {
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: formatarEndereco(cfg.de), to: [para], subject: assunto, html, text: texto,
        headers: { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated' },
      }),
      signal: AbortSignal.timeout(TEMPO_API_MS),
    })
    if (!r.ok) {
      const detalhe = (await r.text().catch(() => '')).slice(0, 300)
      throw new Error(`Resend respondeu ${r.status}: ${detalhe}`)
    }
    const j = await r.json().catch(() => ({}))
    return { id: j.id ?? null }
  }

  const mensagem = montarMensagem({ de: cfg.de, para, assunto, texto, html })
  await enviarSmtp({
    host: cfg.host, porta: cfg.porta, usuario: cfg.usuario, senha: cfg.senha,
    de: cfg.de, para, mensagem, ...(deps.smtp ?? {}),
  })
  return { id: null }
}
