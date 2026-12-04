import { useEffect, useState } from 'react'
import { Cabecalho } from '../components/Cabecalho'
import { Grupo, ListaItem } from '../components/ListaItem'
import { EsqueletoLista } from '../components/Esqueleto'
import { Vazio } from '../components/ui'
import { ultimoSync } from '../lib/sync'
import { listarRecebidos, type Envio } from '../lib/envios'
import { haQuanto } from '../lib/cartao'

/**
 * O sino: tudo que espera uma resposta sua. Hoje sao os treinos e dietas que
 * mandaram pra voce (quem decide o que fazer com cada um e o Recebidos, dentro
 * de Treino e Dieta). Mensagens e amigos novos entram aqui junto com o chat.
 */
export default function Notificacoes() {
  const [envios, setEnvios] = useState<Envio[] | null>(null)

  useEffect(() => {
    // sem nunca ter sincronizado aqui nao ha conta: seria so um 401 a cada visita
    if (!ultimoSync()) return
    let vivo = true
    listarRecebidos().then(l => { if (vivo) setEnvios(l) }).catch(() => { if (vivo) setEnvios([]) })
    return () => { vivo = false }
  }, [])

  const carregando = envios === null && !!ultimoSync()

  return (
    <div>
      <Cabecalho titulo="Notificações" />
      <div className="px-4 pt-4">
        {carregando ? <EsqueletoLista linhas={3} /> : !envios?.length ? (
          <Vazio icone="sino" titulo="Tudo em dia" texto="Treinos e dietas que mandarem pra você aparecem aqui." />
        ) : (
          <Grupo titulo="Recebidos">
            {envios.map(e => (
              <ListaItem key={e.id} icone={e.tipo === 'treino' ? 'halter' : 'prato'}
                titulo={e.nome}
                sub={`${e.origem === 'treinador' ? 'Treinador' : 'De'} ${e.de.nome} · ${haQuanto(new Date(e.criadoEm).getTime())}`}
                to={e.tipo === 'treino' ? '/treinos' : '/dieta'} />
            ))}
          </Grupo>
        )}
      </div>
    </div>
  )
}
