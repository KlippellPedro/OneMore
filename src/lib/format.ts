/*
 * Os formatadores sao criados UMA vez. `n.toLocaleString('pt-BR', {...})` monta
 * um Intl.NumberFormat novo a cada chamada - e montar um e caro (ICU carrega
 * regras de local). A Dieta formata centenas de numeros por desenho de tela, e
 * so isso eram ~75% do tempo dela no celular (n0/n1 no perfil de CPU).
 * O resultado e identico ao do toLocaleString: e o mesmo Intl por baixo.
 */
const FORMATO_INTEIRO = new Intl.NumberFormat('pt-BR')
const FORMATO_1_CASA = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const FORMATO_ATE_2_CASAS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export const n0 = (v: number) => FORMATO_INTEIRO.format(Math.round(v))
export const n1 = (v: number) => FORMATO_1_CASA.format(v)
/** Quantidade: mostra 3 em vez de 3,0, mas mantem o 2,5 quando precisa. */
export const nq = (v: number) => FORMATO_ATE_2_CASAS.format(v)

export const n2 = (v: number) => FORMATO_ATE_2_CASAS.format(v)

/** Comparador de texto em portugues (acento e maiuscula), pra `sort`. `a.localeCompare(b, 'pt-BR')` remonta o Collator a cada comparacao. */
export const compararTexto = new Intl.Collator('pt-BR').compare

/** 1250 -> "1,25 t" ; 800 -> "800 kg" */
export function peso(kg: number) {
  if (kg >= 1000) return n1(kg / 1000) + ' t'
  return n0(kg) + ' kg'
}

/** Cronometro de treino: 23:41, e 1:02:03 depois da primeira hora. Recebe milissegundos. */
export function cronometro(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`
}

export function tempo(seg: number) {
  const m = Math.floor(seg / 60)
  const s = Math.floor(seg % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function duracao(ms: number) {
  const min = Math.floor(ms / 60000)
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min`
}

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const DIAS_LONGO = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const diaCurto = (i: number) => DIAS[i]
export const diaLongo = (i: number) => DIAS_LONGO[i]

export function dataDe(iso: string) {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d)
}

/** "2026-09-07" -> "dom, 7 de set" */
export function dataCurta(iso: string) {
  const d = dataDe(iso)
  return `${DIAS[d.getDay()].toLowerCase()}, ${d.getDate()} de ${MESES[d.getMonth()]}`
}

export function dataNumerica(iso: string) {
  const [a, m, d] = iso.split('-')
  return `${d}/${m}/${a.slice(2)}`
}

export function horaDe(ts: number) {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Extrai o id de um video do YouTube de qualquer formato de link. */
export function youtubeId(url?: string): string | null {
  if (!url) return null
  const m = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/,
  )
  return m ? m[1] : null
}

/** Plural de UMA palavra em portugues - as regras que as medidas caseiras usam. */
function pluralDe(p: string): string {
  if (/ão$/.test(p)) return p.replace(/ão$/, 'ões')
  if (/[rz]$/i.test(p)) return p + 'es'
  if (/al$/.test(p)) return p.replace(/al$/, 'ais')
  if (/el$/.test(p)) return p.replace(/el$/, 'éis')
  if (/ol$/.test(p)) return p.replace(/ol$/, 'óis')
  if (/il$/.test(p)) return p.replace(/il$/, 'is')
  if (/m$/.test(p)) return p.replace(/m$/, 'ns')
  if (/[aeiouáéíóúâêôãõ]$/i.test(p)) return p + 's'
  return p
}

/**
 * Nome da medida concordando com a quantidade: "3 unidades médias", "2
 * colheres de sopa" - nao "3 unidade média". Plural so a partir de 2, que e o
 * uso no Brasil ("1,5 xícara"). So o comeco do nome concorda: o que vem depois
 * de "de" ou de um parentese e complemento ("de sopa", "(porção)"). Nome que
 * ja comeca com numero ("2 fatias") fica como esta.
 */
export function medidaPlural(nome: string, qtd: number): string {
  if (!(qtd >= 2) || /^\d/.test(nome) || nome === 'g' || nome === 'ml') return nome
  const palavras = nome.split(' ')
  const fim = palavras.findIndex(w => w === 'de' || w === 'do' || w === 'da' || w.startsWith('('))
  const ate = fim < 0 ? palavras.length : fim
  return palavras.map((w, i) => (i < ate ? pluralDe(w) : w)).join(' ')
}

/**
 * O link so serve se for http(s). O link de video vem de quem digitou - e
 * tambem de treino mandado por amigo ou treinador, e de backup importado. Um
 * `javascript:` ali virava um link que roda codigo ao ser tocado; o React 19 e
 * a CSP ja barram, mas o app nao deveria nem guardar nem desenhar isso.
 */
export function linkSeguro(url?: string | null): string | undefined {
  const t = url?.trim()
  if (!t) return undefined
  try {
    const u = new URL(t)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined
  } catch {
    return undefined
  }
}

/** Imagem: http(s) ou foto embutida (data:image/...) tirada no proprio celular. */
export function imagemSegura(url?: string | null): string | undefined {
  const t = url?.trim()
  if (t && /^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(t)) return t
  return linkSeguro(t)
}

export function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

/** "1 dia" / "3 dias" - evita o "1 dias" que denuncia app mal acabado. */
export const pl = (n: number, singular: string, plural = singular + 's') =>
  `${n0(n)} ${Math.round(n) === 1 ? singular : plural}`

/**
 * Compara texto ignorando acento e caixa.
 *
 * Precisa existir porque dado JA SALVO no aparelho guarda o texto do jeito que
 * estava quando foi gravado. O catalogo passou a ter acento, mas o plano
 * alimentar e o diario de quem ja usava o app continuam com a forma antiga.
 * Comparar com === faria a medida nao resolver e a refeicao de ontem nao casar
 * com a do plano.
 */
export const semAcento = (s: string) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Minusculas e sem acento, pra busca (nao apara: quem chama ja faz trim). */
export const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

export const mesmoTexto = (a: string, b: string) => semAcento(a) === semAcento(b)
