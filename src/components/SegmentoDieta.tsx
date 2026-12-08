import { useLocation, useNavigate } from 'react-router-dom'
import { usePerfil } from '../state/hooks'
import { temDiarioGlicemia } from '../lib/saude/saude'
import { Segmentado } from './Segmentado'

/**
 * "Refeicoes | Glicemia", so no celular e so pra quem habilitou o diario.
 * Com seis abas embaixo nao cabia nada em 360px: o Diario virou uma aba
 * interna da Dieta. A rota /diario continua a mesma (atalhos e links seguem
 * valendo), e no PC ele segue na barra lateral - la sobra lugar.
 *
 * `replace` porque alternar entre as duas nao e navegar: o Voltar nao deve
 * ficar pulando de um lado pro outro.
 */
export function SegmentoDieta() {
  const perfil = usePerfil()
  const loc = useLocation()
  const nav = useNavigate()
  if (!temDiarioGlicemia(perfil)) return null
  const valor = loc.pathname.startsWith('/diario') ? 'glicemia' : 'refeicoes'
  return (
    <div className="px-4 pb-3 lg:hidden">
      <Segmentado rotulo="Dieta" valor={valor}
        onChange={v => nav(v === 'glicemia' ? '/diario' : '/dieta', { replace: true })}
        opcoes={[{ id: 'refeicoes', rotulo: 'Refeições' }, { id: 'glicemia', rotulo: 'Glicemia' }]} />
    </div>
  )
}
