import { useEffect } from 'react'

/**
 * Esconde as barras de baixo quando o teclado do celular abre. Elas ficam
 * `fixed` no fim da tela, e com o teclado em cima sobravam entre ele e o campo
 * de texto, comendo o espaco de quem esta digitando (o chat, os formularios).
 * O visualViewport encolhe quando o teclado aparece: mais de 150px a menos
 * e teclado, nao so a barra de endereco recolhendo.
 */
export function useEsconderComTeclado() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const conferir = () => {
      document.body.classList.toggle('teclado-aberto', window.innerHeight - vv.height > 150)
    }
    vv.addEventListener('resize', conferir)
    return () => { vv.removeEventListener('resize', conferir); document.body.classList.remove('teclado-aberto') }
  }, [])
}
