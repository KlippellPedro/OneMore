import type { useEstadoSync } from '../../state/conta'
import { haQuanto } from '../social/cartao'

/** O que o icone da nuvem diz, em uma frase. Serve de rotulo pro leitor de tela. */
export function textoDoSync(estado: ReturnType<typeof useEstadoSync>) {
  switch (estado.estado) {
    case 'sincronizando': return 'Sincronizando'
    case 'offline': return 'Sem internet, sincroniza quando voltar'
    case 'falhou': return 'A última tentativa falhou'
    case 'nunca': return 'Ainda não sincronizou'
    default: return `Tudo sincronizado, ${estado.quando ? haQuanto(estado.quando.getTime()) : 'agora'}`
  }
}
