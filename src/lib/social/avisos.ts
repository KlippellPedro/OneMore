import { ultimoSync } from '../sync/sync'
import { listarRecebidos } from './envios'
import { useSocial } from '../../state/social'

/**
 * Atualiza o contador de treinos e dietas recebidos (o numero do sino). Roda ao
 * abrir o app e depois de cada sincronizacao. Sem conta nao ha o que perguntar,
 * e erro de rede deixa o numero como estava: aviso nunca vira tela de erro.
 */
export async function atualizarEnvios() {
  if (!ultimoSync()) return
  try {
    const l = await listarRecebidos()
    useSocial.getState().definir({ envios: l.length })
  } catch { /* sem rede: fica o numero de antes */ }
}
