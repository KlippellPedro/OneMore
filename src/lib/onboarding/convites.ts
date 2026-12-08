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

/* ------------------------------------------------------------------ */
/* CONVITE DE AMIGO ABERTO ANTES DE ENTRAR NA CONTA                    */
/* ------------------------------------------------------------------ */

/**
 * Quem abre um link de convite sem ter conta precisa criar uma antes de
 * adicionar o amigo. O codigo fica guardado aqui pra tela de "Adicionar amigo"
 * achar depois do cadastro, em vez de a pessoa ter que abrir o link de novo.
 * Vale por 7 dias: um convite parado ha semanas nao e mais um convite.
 */
export const CHAVE_CONVITE_PENDENTE = 'onemore:convite-pendente'
export const DIAS_CONVITE_PENDENTE = 7

export function guardarConvitePendente(codigo: string, agora = Date.now()) {
  const c = codigo.trim().slice(0, 64)
  if (!c) return
  try { localStorage.setItem(CHAVE_CONVITE_PENDENTE, JSON.stringify({ codigo: c, em: agora })) } catch { /* sem storage */ }
}

export function lerConvitePendente(agora = Date.now()): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_CONVITE_PENDENTE) ?? 'null')
    if (!v || typeof v.codigo !== 'string' || typeof v.em !== 'number') return null
    return agora - v.em < DIAS_CONVITE_PENDENTE * DIA_MS ? v.codigo : null
  } catch { return null }
}

export function limparConvitePendente() {
  try { localStorage.removeItem(CHAVE_CONVITE_PENDENTE) } catch { /* sem storage */ }
}
