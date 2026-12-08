/**
 * Foto de perfil: pega o arquivo que a pessoa escolheu (camera ou galeria) e
 * devolve dois quadradinhos prontos pra guardar no perfil como data URL.
 *
 * Por que reduzir tanto: a foto vive DENTRO do perfil, que viaja inteiro no
 * backup a cada sincronizacao, e a miniatura ainda vai no cartao dos amigos
 * (limite de poucos KB no servidor). Uma foto de celular tem 3 a 8 MB; o
 * avatar nunca aparece maior que ~96 px na tela, entao 256 px de lado ja sobra
 * pra telas de alta densidade.
 *
 * As contas (recorte, tamanho, formato aceito) sao puras e ficam fora das
 * funcoes que mexem em canvas, pra serem testadas em imagem.test.mjs.
 */

/** Lado da foto cheia e da miniatura, em px. */
export const LADO_FOTO = 256
export const LADO_MINI = 96
/** Orcamento de bytes de cada uma. A mini tem que caber no cartao (servidor/amigos.js). */
export const MAX_BYTES_FOTO = 30 * 1024
export const MAX_BYTES_MINI = 8 * 1024
/** Arquivo maior que isso nem tenta: foto de celular raramente passa de 15 MB. */
export const MAX_BYTES_ARQUIVO = 25 * 1024 * 1024

export interface Recorte { sx: number; sy: number; lado: number }

/** O maior quadrado centralizado que cabe numa imagem de `largura` x `altura`. */
export function recorteQuadrado(largura: number, altura: number): Recorte {
  const lado = Math.min(largura, altura)
  return { sx: Math.floor((largura - lado) / 2), sy: Math.floor((altura - lado) / 2), lado }
}

/** Nunca amplia: imagem pequena fica no tamanho dela em vez de borrar. */
export const ladoDeSaida = (origem: number, pedido: number) => Math.max(1, Math.min(origem, pedido))

/** Bytes de verdade que um data URL em base64 ocupa. */
export function bytesDoDataUrl(url: string): number {
  const i = url.indexOf(',')
  if (i < 0) return 0
  const b64 = url.slice(i + 1)
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.floor((b64.length * 3) / 4) - pad
}

/**
 * So estes formatos viram foto. SVG fica de fora de proposito: e texto, pode
 * carregar script, e o navegador de quem ve a foto o interpretaria.
 */
const FOTO_VALIDA = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/

export const ehFotoValida = (v: unknown): v is string =>
  typeof v === 'string' && v.length < 200_000 && FOTO_VALIDA.test(v)

/** Mensagem de erro se o arquivo nao serve como foto, ou null. */
export function problemaNoArquivo(arquivo: { type: string; size: number }): string | null {
  if (!arquivo.type.startsWith('image/') || arquivo.type === 'image/svg+xml') {
    return 'Escolha uma foto (JPG, PNG ou WebP).'
  }
  if (arquivo.size > MAX_BYTES_ARQUIVO) return 'Essa foto é grande demais. Escolha outra.'
  return null
}

/* ------------------------------------------------------------------ */
/* PARTE QUE USA O NAVEGADOR (canvas) - nao roda no Node               */
/* ------------------------------------------------------------------ */

type Fonte = { fonte: CanvasImageSource; largura: number; altura: number; liberar: () => void }

/**
 * Abre a imagem ja na orientacao certa (foto de celular vem "deitada" com um
 * aviso de rotacao no EXIF). `createImageBitmap` e o caminho bom; o `<img>` fica
 * de reserva pros navegadores que recusam a opcao.
 */
async function abrir(arquivo: Blob): Promise<Fonte> {
  for (const opcoes of [{ imageOrientation: 'from-image' as const }, undefined]) {
    try {
      const b = await createImageBitmap(arquivo, opcoes)
      return { fonte: b, largura: b.width, altura: b.height, liberar: () => b.close() }
    } catch { /* tenta o proximo jeito */ }
  }
  const url = URL.createObjectURL(arquivo)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, liberar: () => {} }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function desenhar(f: Fonte, lado: number): HTMLCanvasElement {
  const { sx, sy, lado: corte } = recorteQuadrado(f.largura, f.altura)
  const saida = ladoDeSaida(corte, lado)
  const c = document.createElement('canvas')
  c.width = c.height = saida
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Este navegador não consegue preparar a foto.')
  // fundo opaco: PNG com transparencia viraria preto ao cair no jpeg
  ctx.fillStyle = '#1a1626'
  ctx.fillRect(0, 0, saida, saida)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(f.fonte, sx, sy, corte, corte, 0, 0, saida, saida)
  return c
}

const paraBlob = (c: HTMLCanvasElement, tipo: string, q: number) =>
  new Promise<Blob | null>(ok => c.toBlob(ok, tipo, q))

const paraDataUrl = (b: Blob) => new Promise<string>((ok, falha) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.onerror = () => falha(new Error('Não consegui ler a foto.'))
  r.readAsDataURL(b)
})

/**
 * WebP quando o navegador sabe (e menor), senao JPEG - o Safari mais velho
 * pede webp e devolve PNG, que e enorme. Abaixa a qualidade ate caber no
 * orcamento de bytes.
 */
async function codificar(c: HTMLCanvasElement, maxBytes: number): Promise<string> {
  let ultimo = ''
  for (const tipo of ['image/webp', 'image/jpeg']) {
    for (const q of [0.82, 0.72, 0.62, 0.5, 0.4]) {
      const blob = await paraBlob(c, tipo, q)
      // pediu webp e veio outra coisa: esse navegador nao codifica webp
      if (!blob || blob.type !== tipo) break
      ultimo = await paraDataUrl(blob)
      if (bytesDoDataUrl(ultimo) <= maxBytes) return ultimo
    }
    if (ultimo && bytesDoDataUrl(ultimo) <= maxBytes * 2) return ultimo
  }
  if (!ehFotoValida(ultimo)) throw new Error('Não consegui preparar essa foto.')
  return ultimo
}

export interface FotoPronta { foto: string; fotoMini: string }

/** Recorta no centro e devolve a foto de 256 px e a miniatura de 96 px. */
export async function prepararFoto(arquivo: Blob): Promise<FotoPronta> {
  const f = await abrir(arquivo)
  try {
    const foto = await codificar(desenhar(f, LADO_FOTO), MAX_BYTES_FOTO)
    const fotoMini = await codificar(desenhar(f, LADO_MINI), MAX_BYTES_MINI)
    return { foto, fotoMini }
  } finally {
    f.liberar()
  }
}
