/**
 * Os e-mails do OneMore: HTML com a cara do app e a versao em texto puro (quem
 * le por cliente simples, ou tem imagem e HTML desligados, ve o texto).
 *
 * E-mail nao e pagina web: nada de flexbox nem CSS externo. Tudo e tabela com
 * estilo "inline", que e o que Gmail, Outlook e Apple Mail entendem igual. O
 * cabecalho e escuro (a marca) e o miolo e claro (leitura), com ajuste pro
 * modo escuro dos clientes que o suportam.
 *
 * Toda palavra que vem de fora (e-mail da conta, link) passa por `esc` antes de
 * entrar no HTML.
 */

const COR = {
  marca: '#0a0714',
  roxo: '#6d51b8',
  roxoClaro: '#a58ce0',
  fundo: '#f3f0fa',
  cartao: '#ffffff',
  texto: '#1c1530',
  apoio: '#6b6585',
  linha: '#e6e1f3',
  caixa: '#f6f3fc',
  aviso: '#fff6e5',
  avisoBorda: '#f0d9a6',
}

const FONTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ENTIDADES[c])

/** "1 hora", "30 minutos"... */
export function descreverValidade(minutos) {
  if (minutos % 60 === 0) {
    const h = minutos / 60
    return h === 1 ? '1 hora' : `${h} horas`
  }
  return minutos === 1 ? '1 minuto' : `${minutos} minutos`
}

/* ------------------------------------------------------------------ */
/* PECAS                                                               */
/* ------------------------------------------------------------------ */

function botao(href, rotulo) {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 6px;">
  <tr>
    <td align="center" bgcolor="${COR.roxo}" style="border-radius:12px;">
      <a href="${esc(href)}" class="botao" target="_blank"
         style="display:inline-block;padding:15px 34px;font-family:${FONTE};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:12px;background:${COR.roxo};">${esc(rotulo)}</a>
    </td>
  </tr>
</table>`
}

const paragrafo = (html, extra = '') =>
  `<p class="txt" style="margin:0 0 14px;font-family:${FONTE};font-size:16px;line-height:25px;color:${COR.texto};${extra}">${html}</p>`

const apoio = html =>
  `<p class="apoio" style="margin:0 0 12px;font-family:${FONTE};font-size:13.5px;line-height:21px;color:${COR.apoio};">${html}</p>`

const divisor = `<div class="linha" style="height:1px;line-height:1px;font-size:1px;background:${COR.linha};margin:22px 0;">&nbsp;</div>`

/**
 * A moldura de todo e-mail: cabecalho da marca, cartao com o miolo e rodape.
 * `preheader` e o resumo que o cliente mostra ao lado do assunto na lista.
 */
function moldura({ titulo, preheader, etiqueta, miolo, urlBase, rodape }) {
  const logo = `${urlBase}/icon-192.png`
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${esc(titulo)}</title>
<style>
  @media only screen and (max-width:620px) {
    .caixa { width:100% !important; }
    .miolo { padding:28px 22px !important; }
    .botao { display:block !important; text-align:center !important; }
    .titulo { font-size:23px !important; line-height:30px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .fundo { background:#0a0714 !important; }
    .cartao { background:#181030 !important; }
    .txt, .titulo { color:#ece8fa !important; }
    .apoio { color:#9b91bd !important; }
    .linha { background:#2f2154 !important; }
    .caixa-link { background:#110c20 !important; border-color:#2f2154 !important; color:#a58ce0 !important; }
    .aviso { background:#2a2010 !important; border-color:#5b4620 !important; }
  }
</style>
</head>
<body class="fundo" style="margin:0;padding:0;background:${COR.fundo};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${esc(preheader)}${'&nbsp;&zwnj;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="fundo" style="background:${COR.fundo};">
  <tr>
    <td align="center" style="padding:28px 12px 36px;">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" class="caixa" style="width:560px;max-width:560px;">
        <tr>
          <td align="center" bgcolor="${COR.marca}" style="background:${COR.marca};border-radius:18px 18px 0 0;padding:30px 24px 26px;border-bottom:3px solid ${COR.roxo};">
            <img src="${esc(logo)}" width="56" height="56" alt="OneMore" style="display:block;margin:0 auto 12px;border:0;border-radius:14px;">
            <div style="font-family:${FONTE};font-size:22px;line-height:26px;font-weight:800;letter-spacing:.4px;color:#ece8fa;">OneMore</div>
          </td>
        </tr>
        <tr>
          <td class="cartao miolo" bgcolor="${COR.cartao}" style="background:${COR.cartao};border-radius:0 0 18px 18px;padding:36px 36px 34px;">
            <div style="margin:0 0 10px;font-family:${FONTE};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${COR.roxo};">${esc(etiqueta)}</div>
            <h1 class="titulo" style="margin:0 0 18px;font-family:${FONTE};font-size:26px;line-height:33px;font-weight:800;color:${COR.texto};">${esc(titulo)}</h1>
${miolo}
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:22px 20px 0;">
            <p class="apoio" style="margin:0 0 6px;font-family:${FONTE};font-size:12.5px;line-height:19px;color:${COR.apoio};">${rodape}</p>
            <p class="apoio" style="margin:0;font-family:${FONTE};font-size:12.5px;line-height:19px;color:${COR.apoio};">
              <a href="${esc(urlBase)}/#/privacidade" target="_blank" style="color:${COR.roxo};text-decoration:underline;">Política de privacidade</a>
              &nbsp;&middot;&nbsp; OneMore &mdash; treino, dieta e progresso no mesmo lugar
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`
}

/* ------------------------------------------------------------------ */
/* MODELOS                                                             */
/* ------------------------------------------------------------------ */

/**
 * O link pra criar uma senha nova. `validadeMin` e quanto o link vale. Devolve
 * `{ assunto, texto, html }`.
 */
export function emailRedefinirSenha({ email, link, validadeMin, urlBase }) {
  const validade = descreverValidade(validadeMin)
  const assunto = 'Redefina sua senha do OneMore'

  const miolo = [
    paragrafo(`Recebemos um pedido para redefinir a senha da conta <b>${esc(email)}</b>. Toque no botão abaixo para escolher uma nova senha.`),
    botao(link, 'Criar nova senha'),
    apoio(`Por segurança, este link vale por <b>${esc(validade)}</b> e só pode ser usado uma vez.`),
    divisor,
    apoio('Se o botão não funcionar, copie este endereço e cole no navegador:'),
    `<div class="caixa-link" style="margin:0 0 6px;padding:12px 14px;background:${COR.caixa};border:1px solid ${COR.linha};border-radius:10px;font-family:Menlo,Consolas,'Courier New',monospace;font-size:12.5px;line-height:19px;color:${COR.roxo};word-break:break-all;overflow-wrap:anywhere;"><a href="${esc(link)}" target="_blank" style="color:${COR.roxo};text-decoration:none;">${esc(link)}</a></div>`,
    divisor,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="aviso" style="background:${COR.aviso};border:1px solid ${COR.avisoBorda};border-radius:12px;padding:14px 16px;">
      <p class="txt" style="margin:0;font-family:${FONTE};font-size:14px;line-height:22px;color:${COR.texto};"><b>Não foi você?</b> Pode ignorar este e-mail: sua senha continua a mesma e ninguém entra na sua conta só por causa dele.</p>
    </td></tr></table>`,
  ].join('\n')

  const html = moldura({
    titulo: 'Vamos criar uma nova senha',
    preheader: `O link vale por ${validade}. Se não foi você, ignore este e-mail.`,
    etiqueta: 'Redefinição de senha',
    miolo,
    urlBase,
    rodape: 'Você recebeu este e-mail porque alguém pediu a redefinição da senha da conta com este endereço.<br>É uma mensagem automática; não responda.',
  })

  const texto = [
    'OneMore - Redefinição de senha',
    '',
    `Recebemos um pedido para redefinir a senha da conta ${email}.`,
    '',
    'Para escolher uma nova senha, abra este link:',
    link,
    '',
    `Por segurança, o link vale por ${validade} e só pode ser usado uma vez.`,
    '',
    'Não foi você? Pode ignorar este e-mail: sua senha continua a mesma e ninguém',
    'entra na sua conta só por causa dele.',
    '',
    '--',
    'OneMore - treino, dieta e progresso no mesmo lugar',
    'Mensagem automática; não responda.',
    `Política de privacidade: ${urlBase}/#/privacidade`,
  ].join('\n')

  return { assunto, texto, html }
}

/**
 * Aviso depois que a senha mudou (por link ou dentro do app). Quem nao fez isso
 * precisa saber na hora: o botao leva pra pedir um link novo.
 */
export function emailSenhaAlterada({ email, quando, urlBase }) {
  const assunto = 'Sua senha do OneMore foi alterada'
  const alvo = `${urlBase}/#/redefinir-senha`

  const miolo = [
    paragrafo(`A senha da conta <b>${esc(email)}</b> foi alterada em <b>${esc(quando)}</b>. Por segurança, os outros aparelhos saíram da conta e precisam entrar de novo.`),
    paragrafo('Se foi você, não precisa fazer nada.'),
    divisor,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="aviso" style="background:${COR.aviso};border:1px solid ${COR.avisoBorda};border-radius:12px;padding:14px 16px;">
      <p class="txt" style="margin:0;font-family:${FONTE};font-size:14px;line-height:22px;color:${COR.texto};"><b>Não foi você?</b> Alguém pode ter acesso à sua conta. Crie uma nova senha agora pra trancar a porta.</p>
    </td></tr></table>`,
    botao(alvo, 'Redefinir minha senha'),
  ].join('\n')

  const html = moldura({
    titulo: 'Sua senha foi alterada',
    preheader: 'Se não foi você, redefina a senha agora.',
    etiqueta: 'Segurança da conta',
    miolo,
    urlBase,
    rodape: 'Você recebeu este e-mail porque a senha da sua conta foi alterada.<br>É uma mensagem automática; não responda.',
  })

  const texto = [
    'OneMore - Sua senha foi alterada',
    '',
    `A senha da conta ${email} foi alterada em ${quando}.`,
    'Por segurança, os outros aparelhos saíram da conta e precisam entrar de novo.',
    '',
    'Se foi você, não precisa fazer nada.',
    '',
    'Não foi você? Alguém pode ter acesso à sua conta. Crie uma nova senha agora:',
    alvo,
    '',
    '--',
    'OneMore - treino, dieta e progresso no mesmo lugar',
    'Mensagem automática; não responda.',
    `Política de privacidade: ${urlBase}/#/privacidade`,
  ].join('\n')

  return { assunto, texto, html }
}
