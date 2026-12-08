import { useEffect, useRef } from 'react'
import { decidirPop } from '../lib/app/pilhaVoltar'

/**
 * Voltar do celular (botao do Android, gesto do iPhone) fecha a janela aberta em
 * vez de sair da tela - ver `lib/app/pilhaVoltar.ts` pra regra e o motivo das
 * entradas "mortas". Aqui mora so a parte que mexe no historico.
 *
 * O HashRouter guarda a posicao em `history.state` (`idx`, `key`). A entrada
 * nossa copia esse estado e so acrescenta a marca, entao pro roteador ela e a
 * mesma pagina: empilhar e desempilhar nao muda de rota nem pula nenhuma.
 */
interface Entrada {
  id: string
  fechar: () => void
  /** Tem entrada no historico agora. */
  empilhada: boolean
}

/** Janelas abertas com entrada no historico, a de cima por ultimo. */
const pilha: Entrada[] = []
/** `history.back()` que o proprio app pediu e ainda nao chegou. O prazo evita ficar esperando um que nunca vem. */
const esperando: { token: number; timer: ReturnType<typeof setTimeout> }[] = []
let contador = 0

const marcaAtual = () => (window.history.state as { sobreposicao?: string } | null)?.sobreposicao ?? null

function voltarProgramado() {
  const token = ++contador
  const timer = setTimeout(() => {
    const i = esperando.findIndex(e => e.token === token)
    if (i >= 0) esperando.splice(i, 1)
  }, 1000)
  esperando.push({ token, timer })
  window.history.back()
}

function tirarDaPilha(e: Entrada) {
  const i = pilha.indexOf(e)
  if (i >= 0) pilha.splice(i, 1)
  e.empilhada = false
}

function empilhar(e: Entrada) {
  if (e.empilhada) return
  window.history.pushState({ ...(window.history.state ?? {}), sobreposicao: e.id }, '')
  pilha.push(e)
  e.empilhada = true
}

/** A janela fechou pela interface (ou a tela mudou): desfaz a entrada, se ainda for a atual. */
function desempilhar(e: Entrada) {
  if (!e.empilhada) return
  const aindaEAtual = marcaAtual() === e.id
  tirarDaPilha(e)
  // Se o roteador ja andou (o botao do menu levou a outra tela), a entrada fica
  // pra tras e o Voltar pula ela. Desfazer aqui desfaria a navegacao.
  if (aindaEAtual) voltarProgramado()
}

/** Tira a entrada e espera o navegador andar: depois disso a pagina de baixo e a atual. */
function liberar(e: Entrada): Promise<void> {
  if (!e.empilhada) return Promise.resolve()
  const aindaEAtual = marcaAtual() === e.id
  tirarDaPilha(e)
  if (!aindaEAtual) return Promise.resolve()
  return new Promise(ok => {
    const fim = () => { window.removeEventListener('popstate', fim); clearTimeout(prazo); ok() }
    const prazo = setTimeout(fim, 500)
    // registrado depois do `aoPop` do modulo: quando chega aqui o desfazer ja foi contado
    window.addEventListener('popstate', fim)
    voltarProgramado()
  })
}

function aoPop() {
  const acao = decidirPop({
    esperando: esperando.length > 0,
    marcaAtual: marcaAtual(),
    abertas: pilha.map(e => e.id),
  })
  if (acao.tipo === 'ignorar' || acao.tipo === 'pular') {
    const e = esperando.shift()
    if (e) clearTimeout(e.timer)
  }
  if (acao.tipo === 'pular') voltarProgramado()
  else if (acao.tipo === 'fechar') {
    const e = pilha.find(x => x.id === acao.id)
    if (e) {
      // a entrada dela ja saiu do historico com esse Voltar: nao ha o que desfazer
      tirarDaPilha(e)
      e.fechar()
    }
  }
}

if (typeof window !== 'undefined') window.addEventListener('popstate', aoPop)

/**
 * @param aberto a janela esta aberta
 * @param fechar fecha a janela (o mesmo que o X)
 * @returns `liberar`: tira a entrada do historico antes de uma acao que vai
 *   NAVEGAR por cima da janela aberta (um `replace` apagaria a entrada nossa e
 *   deixaria a pagina de baixo no historico). `retomar`: se a janela continuou
 *   aberta depois da acao (deu erro), empilha de novo.
 */
export function useSobreposicao(aberto: boolean, fechar: () => void) {
  const fecharRef = useRef(fechar)
  useEffect(() => { fecharRef.current = fechar })
  const atual = useRef<Entrada | null>(null)

  useEffect(() => {
    if (!aberto) return
    const e: Entrada = { id: `s${++contador}`, fechar: () => fecharRef.current(), empilhada: false }
    atual.current = e
    // adiado: no desenvolvimento o StrictMode monta, desmonta e monta de novo na
    // hora, e o `history.back()` do desmonte chegaria depois do segundo pushState
    const t = setTimeout(() => empilhar(e), 0)
    return () => {
      clearTimeout(t)
      desempilhar(e)
      atual.current = null
    }
  }, [aberto])

  return {
    liberar: () => (atual.current ? liberar(atual.current) : Promise.resolve()),
    retomar: () => {
      const e = atual.current
      if (!e) return
      // espera um pouco: se a janela fechou junto com a acao, o desmonte vem logo e nao ha o que retomar
      setTimeout(() => { if (atual.current === e) empilhar(e) }, 150)
    },
  }
}
