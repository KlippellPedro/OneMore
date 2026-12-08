/**
 * O index.html e estatico, mas as tags de pre-visualizacao do link (og:image,
 * og:url) PRECISAM de endereco absoluto: WhatsApp, Telegram e companhia nao
 * resolvem "/og-image.png" contra o site. O endereco do app so e conhecido na
 * hora de rodar (URL_PUBLICA), entao o build deixa a marca abaixo e o servidor
 * troca por ele uma vez, ao ler o arquivo (ver carregar em servidor.js).
 *
 * O endereco vem da configuracao e nunca do cabecalho Host da requisicao: a
 * pagina fica guardada em memoria e e a mesma pra todo mundo, entao quem
 * controlasse o Host envenenaria a pre-visualizacao de todos.
 */
export const MARCA_URL = '__URL_PUBLICA__'

/** Sem endereco configurado a marca some e o caminho fica relativo: nao quebra nada, so nao ajuda o crawler. */
export function injetarUrlPublica(html, url) {
  return html.replaceAll(MARCA_URL, url ?? '')
}
