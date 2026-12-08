import type { Perfil } from '../../db/types'

/** O diário é um registro opcional; o tipo 1 também habilita recursos de dieta. */
export const temDiarioGlicemia = (perfil?: Pick<Perfil, 'diabetesTipo1' | 'diabetesTipo2'>) =>
  perfil?.diabetesTipo1 === true || perfil?.diabetesTipo2 === true
