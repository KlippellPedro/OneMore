import { useEffect, useRef } from 'react'
import { useSobreposicao } from './useSobreposicao'

/**
 * Dialogos abertos, do de baixo pro de cima. So o de cima responde ao teclado:
 * um Confirmar aberto por cima de um Sheet fecha sozinho no Esc, sem levar o
 * Sheet junto.
 */
const pilhaDialogos: symbol[] = []
const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), '
  + 'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Os dois ultimos elementos que receberam foco. Um dialogo com campo
 * `autoFocus` (glicemia, link de video) ja puxou o foco pra dentro quando o
 * efeito roda - o `activeElement` ali e o campo, nao o botao que abriu. O
 * penultimo foco e quem abriu, e e pra ele que o foco volta ao fechar.
 */
let focoAtual: HTMLElement | null = null
let focoAnterior: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener('focusin', e => {
    if (!(e.target instanceof HTMLElement) || e.target === focoAtual) return
    focoAnterior = focoAtual
    focoAtual = e.target
  }, true)
}

/**
 * O que todo dialogo precisa pra teclado e leitor de tela (WCAG 2.1.2 e
 * 2.4.3): ao abrir, o foco entra nele (no botao marcado com
 * data-foco-inicial, ou no proprio painel); o Tab fica dando a volta la
 * dentro em vez de escapar pra pagina de tras; Esc fecha; e ao fechar o foco
 * volta pra quem abriu. No toque nada disso aparece - so o teclado ve.
 */
export function useDialogo(aberto: boolean, painel: React.RefObject<HTMLElement | null>, aoEsc: () => void) {
  // Voltar do celular fecha o dialogo (e o que vem de volta serve pra Confirmar)
  const voltar = useSobreposicao(aberto, aoEsc)
  // ref e nao dependencia: quem usa passa `() => setX(null)` novo a cada
  // render, e o efeito rodando de novo a cada render perderia quem abriu
  const esc = useRef(aoEsc)
  useEffect(() => { esc.current = aoEsc })

  useEffect(() => {
    if (!aberto) return
    const eu = Symbol('dialogo')
    pilhaDialogos.push(eu)
    const el = painel.current
    const ativo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // campo com autoFocus ja pegou o foco: quem abriu e o foco de antes dele
    const antes = ativo && el?.contains(ativo) ? focoAnterior : ativo
    el?.querySelector<HTMLElement>('[data-foco-inicial]')?.focus({ preventScroll: true })
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true })

    const tecla = (e: KeyboardEvent) => {
      if (pilhaDialogos[pilhaDialogos.length - 1] !== eu || !painel.current) return
      if (e.key === 'Escape') { e.preventDefault(); esc.current(); return }
      if (e.key !== 'Tab') return
      const lista = [...painel.current.querySelectorAll<HTMLElement>(FOCAVEIS)].filter(f => f.offsetParent !== null)
      if (!lista.length) { e.preventDefault(); return }
      const [primeiro, ultimo] = [lista[0], lista[lista.length - 1]]
      const atual = document.activeElement
      if (e.shiftKey && (atual === primeiro || atual === painel.current)) { e.preventDefault(); ultimo.focus() }
      else if (!e.shiftKey && (atual === ultimo || !painel.current.contains(atual))) { e.preventDefault(); primeiro.focus() }
    }
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('keydown', tecla)
      pilhaDialogos.splice(pilhaDialogos.indexOf(eu), 1)
      if (antes?.isConnected) antes.focus({ preventScroll: true })
    }
  }, [aberto, painel])
  return voltar
}
