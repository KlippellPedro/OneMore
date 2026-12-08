import { useLocation, useNavigate } from 'react-router-dom'
import { paiDe } from '../lib/app/layout'

/**
 * O que o botao de voltar faz. O roteador guarda a posicao no historico em
 * `idx`. Zero = esta e a primeira tela do app nesta aba: `nav(-1)` saia do app
 * (ou nao fazia nada, numa aba nova) - o botao parecia quebrado. Ai sobe um nivel.
 */
export function useVoltar(voltarPara?: string, antesDeVoltar?: () => boolean) {
  const nav = useNavigate()
  const loc = useLocation()
  return function voltar() {
    if (antesDeVoltar?.()) return
    if (voltarPara) return nav(voltarPara)
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) return nav(-1)
    nav(paiDe(loc.pathname), { replace: true })
  }
}
