/**
 * O que o servidor deixa no endereco quando a pessoa volta do Google. Parte pura
 * (sem rede nem banco), por isso mora separada de google.ts e tem teste proprio.
 */

export type MotivoErroGoogle = 'erro' | 'cancelado' | 'em-uso' | 'ja-tem-google' | 'sem-sessao'

export type RetornoGoogle =
  | { tipo: 'entrou'; nova: boolean; senhaRemovida: boolean }
  | { tipo: 'conectou' }
  | { tipo: 'erro'; motivo: MotivoErroGoogle }

const MOTIVOS: readonly string[] = ['erro', 'cancelado', 'em-uso', 'ja-tem-google', 'sem-sessao']

/**
 * Le o que o servidor deixou no endereco ao voltar do Google. `search` e o
 * `location.search`. Devolve null quando a pagina nao e uma volta do Google.
 * Motivo desconhecido vira "erro": o endereco e so texto na barra de qualquer um.
 */
export function lerRetornoDoGoogle(search: string): RetornoGoogle | null {
  const q = new URLSearchParams(search)
  if (q.get('entrou') === 'google') {
    return { tipo: 'entrou', nova: q.get('conta') === 'nova', senhaRemovida: q.get('senha') === 'removida' }
  }
  if (q.get('conectou') === 'google') return { tipo: 'conectou' }
  const g = q.get('google')
  if (g) return { tipo: 'erro', motivo: MOTIVOS.includes(g) ? (g as MotivoErroGoogle) : 'erro' }
  return null
}

/** O que dizer quando o login nao deu. `cancelado` e a pessoa que desistiu: nao se diz nada. */
export function avisoDeErroGoogle(motivo: MotivoErroGoogle): { titulo: string; sub?: string } | null {
  switch (motivo) {
    case 'cancelado': return null
    case 'em-uso': return { titulo: 'Esse Google já está em outra conta', sub: 'Use outro Google, ou entre na conta que já tem esse.' }
    case 'ja-tem-google': return { titulo: 'Esta conta já tem um Google', sub: 'Desconecte o atual antes de ligar outro.' }
    case 'sem-sessao': return { titulo: 'Entre na sua conta primeiro', sub: 'Depois é só ligar o Google.' }
    default: return { titulo: 'Não deu pra entrar com o Google', sub: 'Tente de novo, ou use e-mail e senha.' }
  }
}

/**
 * O que do Google entra no perfil. So preenche o que a pessoa ainda nao tem:
 * nome se ainda e o padrao do app, foto se nao tem nenhuma. Nunca sobrescreve
 * o que ela mesma escolheu.
 */
export function decidirPreenchimento(
  atual: { nome?: string; foto?: string },
  google: { nome: string; foto: string | null },
  nomePadrao: string,
): { nome?: string; usarFoto: boolean } {
  const nomeGoogle = google.nome.trim().slice(0, 40)
  const semNome = !atual.nome?.trim() || atual.nome === nomePadrao
  return {
    ...(semNome && nomeGoogle ? { nome: nomeGoogle } : {}),
    usarFoto: !atual.foto && !!google.foto,
  }
}

/**
 * Data URL -> Blob sem `fetch`: a CSP do site (connect-src 'self') nao deixa o
 * app buscar um endereco data:. Devolve null se nao for uma imagem em base64.
 */
export function blobDeDataUrl(url: string): Blob | null {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url)
  if (!m) return null
  try {
    const bin = atob(m[2])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new Blob([bytes], { type: m[1] })
  } catch { return null }
}
