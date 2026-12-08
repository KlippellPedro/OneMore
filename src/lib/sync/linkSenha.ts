/**
 * O link do e-mail de "esqueci a senha" abre o app em `#/redefinir-senha?token=...`.
 * O token vai depois do "#" de proposito: o navegador nao manda essa parte pra
 * nenhum servidor, entao ele nao cai em log de acesso nem no Referer.
 *
 * Esta funcao so le o endereco. Quem confere se o token ainda vale e o servidor.
 */

/** Mesmo formato que o servidor gera (32 bytes em base64url). Barra lixo antes de gastar uma chamada. */
export const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/

export interface LinkSenha {
  /** O token do link, ou null se a pessoa abriu a tela sem um link valido (a tela entao oferece pedir outro). */
  token: string | null
}

/**
 * `hash` e o `location.hash`. Devolve null se o endereco NAO e da tela de
 * redefinir (o app abre normal); senao, o token quando ele tem cara de token.
 */
export function lerLinkDeSenha(hash: string): LinkSenha | null {
  const m = /^#\/redefinir-senha(?:\?(.*))?$/.exec(hash)
  if (!m) return null
  const token = new URLSearchParams(m[1] ?? '').get('token')
  return { token: token && FORMATO_TOKEN.test(token) ? token : null }
}
