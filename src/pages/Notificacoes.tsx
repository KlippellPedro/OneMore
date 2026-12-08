import { useCallback, useEffect, useMemo, useState } from 'react'
import { Cabecalho } from '../components/Cabecalho'
import { Badge } from '../components/Badge'
import { Grupo, ListaItem } from '../components/ListaItem'
import { EsqueletoLista } from '../components/Esqueleto'
import { Btn, Vazio } from '../components/ui'
import { useSocial } from '../state/social'
import { useUI } from '../state/ui'
import { ultimoSync } from '../lib/sync/sync'
import { listarRecebidos, type Envio } from '../lib/social/envios'
import { listarConversas, marcarComoLida, type ConversaDaLista } from '../lib/social/mensagens'
import { previaDaConversa } from '../lib/social/conversa'
import { haQuanto } from '../lib/social/cartao'

/**
 * O sino: tudo que espera uma resposta sua. Dois grupos:
 *  - Mensagens: as conversas com mensagem que voce ainda nao leu;
 *  - Recebidos: treinos e dietas que mandaram pra voce (quem decide o que fazer
 *    com cada um e o Recebidos, dentro de Treino e Dieta).
 * O numero do sino e a soma dos dois (state/social.ts, totalDoSino).
 */
export default function Notificacoes() {
  const logada = !!ultimoSync()
  const { toast } = useUI()
  const amigos = useSocial(s => s.amigos)
  const naoLidas = useSocial(s => s.naoLidas)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const lerConversa = useSocial(s => s.lerConversa)
  const [envios, setEnvios] = useState<Envio[] | null>(null)
  const [conversas, setConversas] = useState<ConversaDaLista[] | null>(null)
  const [marcando, setMarcando] = useState(false)

  // sem nunca ter sincronizado aqui nao ha conta: seria so um 401 a cada visita
  useEffect(() => {
    if (!logada) return
    let vivo = true
    listarRecebidos().then(l => { if (vivo) setEnvios(l) }).catch(() => { if (vivo) setEnvios([]) })
    return () => { vivo = false }
  }, [logada])

  useEffect(() => { if (logada && !amigos) carregarAmigos() }, [logada, amigos, carregarAmigos])

  // naoLidas muda quando chega mensagem (ou quando se le uma): busca de novo
  useEffect(() => {
    if (!logada) return
    let vivo = true
    listarConversas().then(l => { if (vivo) setConversas(l) }).catch(() => { if (vivo) setConversas(c => c ?? []) })
    return () => { vivo = false }
  }, [logada, naoLidas])

  const cartoes = useMemo(() => new Map((amigos ?? []).map(a => [a.id, a.cartao])), [amigos])
  const pendentes = useMemo(() => (conversas ?? []).filter(c => c.naoLidas > 0), [conversas])

  const marcarTudo = useCallback(async () => {
    setMarcando(true)
    try {
      await Promise.all(pendentes.map(async c => { await marcarComoLida(c.com); lerConversa(c.com) }))
      setConversas(l => (l ?? []).map(c => ({ ...c, naoLidas: 0 })))
    } catch (e) {
      toast((e as Error).message || 'Não deu pra marcar agora', 'erro')
    } finally {
      setMarcando(false)
    }
  }, [pendentes, lerConversa, toast])

  const carregando = logada && (envios === null || conversas === null)
  const vazio = !pendentes.length && !envios?.length

  return (
    <div>
      <Cabecalho titulo="Notificações" />
      <div className="px-4 pt-4 max-w-2xl">
        {carregando ? <EsqueletoLista linhas={3} /> : vazio ? (
          <Vazio icone="sino" titulo="Tudo em dia"
            texto="Mensagens dos amigos e treinos ou dietas que mandarem pra você aparecem aqui." />
        ) : (
          <>
            {pendentes.length > 0 && (
              <section className="mb-5">
                <div className="flex items-center justify-between mb-2 px-1">
                  <h2 className="texto-mini text-muted">Mensagens</h2>
                  <Btn size="sm" variant="ghost" className="!text-accent" onClick={marcarTudo} disabled={marcando}>
                    Marcar tudo como visto
                  </Btn>
                </div>
                <Grupo className="!mb-0">
                  {pendentes.map(c => {
                    const nome = cartoes.get(c.com)?.nome ?? c.nome ?? (cartoes.has(c.com) ? 'Amigo' : 'Conversa')
                    const minhaVez = c.ultima.de === c.com ? 'eu' : c.ultima.de
                    return (
                      <ListaItem key={c.com} icone="balao" titulo={nome}
                        sub={previaDaConversa(c.ultima, minhaVez, nome)}
                        to={`/social/conversa?id=${encodeURIComponent(c.com)}`}
                        direita={<Badge valor={c.naoLidas} />} />
                    )
                  })}
                </Grupo>
              </section>
            )}
            {!!envios?.length && (
              <Grupo titulo="Recebidos">
                {envios.map(e => (
                  <ListaItem key={e.id} icone={e.tipo === 'treino' ? 'halter' : 'prato'}
                    titulo={e.nome}
                    sub={`${e.origem === 'treinador' ? 'Treinador' : 'De'} ${e.de.nome} · ${haQuanto(new Date(e.criadoEm).getTime())}`}
                    to={e.tipo === 'treino' ? '/treinos' : '/dieta'} />
                ))}
              </Grupo>
            )}
          </>
        )}
      </div>
    </div>
  )
}
