/**
 * Os dois recados que a Home pode dar de vez em quando: "instale o app" e "crie
 * uma conta". Nenhum vira cobranca - quem toca em "Agora não" fica 30 dias em
 * paz. As contas de tempo sao puras pra serem testadas (convites.test.mjs); o
 * localStorage fica nas duas funcoes do fim.
 */

const DIA_MS = 24 * 60 * 60 * 1000

/** Quanto tempo um "Agora nao" cala o recado. */
export const DIAS_SEM_AVISO = 30
/** So convida pra criar conta quem ja usa de verdade: uma semana e alguns treinos. */
export const DIAS_DE_USO = 7
export const TREINOS_MINIMOS = 3

export const CHAVE_AVISO_INSTALAR = 'onemore:aviso:instalar'
export const CHAVE_AVISO_CONTA = 'onemore:aviso:conta'

/** true enquanto o "Agora nao" ainda vale. `quando` e o instante em que a pessoa dispensou. */
export function dispensadoAinda(quando: number | null, agora: number, dias = DIAS_SEM_AVISO): boolean {
  return quando != null && Number.isFinite(quando) && agora - quando < dias * DIA_MS
}

/** Treinos concluidos e o dia do primeiro: quem tem so um dia de app nao precisa de conta ainda. */
export function usoSuficienteParaConvidar(
  { treinos, primeiroTreino, agora }: { treinos: number; primeiroTreino: number | null; agora: number },
): boolean {
  return treinos >= TREINOS_MINIMOS && primeiroTreino != null && agora - primeiroTreino >= DIAS_DE_USO * DIA_MS
}

export function quandoDispensou(chave: string): number | null {
  try {
    const v = Number(localStorage.getItem(chave))
    return v > 0 ? v : null
  } catch { return null }
}

export function dispensar(chave: string, agora = Date.now()) {
  try { localStorage.setItem(chave, String(agora)) } catch { /* sem storage: volta a aparecer, e tudo bem */ }
}
