import { useEffect, useState } from 'react'
import { Cabecalho } from '../components/Cabecalho'
import { Grupo, ListaItem } from '../components/ListaItem'
import { CartaoTreino } from '../components/CartaoTreino'
import { Sheet, Switch } from '../components/ui'
import { usePerfil } from '../state/hooks'
import { salvarPerfil, hoje } from '../db'
import type { PrefsSocial } from '../db/types'
import { cartaoLocal, publicarCartao } from '../lib/social/amigos'
import { pedirPulso } from '../lib/social/pulso'
import type { Cartao } from '../lib/social/cartao'

/**
 * O que os amigos veem de voce, ligado e desligado em um lugar so. As quatro
 * chaves moram em perfil.social e sincronizam entre os aparelhos; ausente conta
 * como ligado (so um `false` explicito desliga). Dieta, peso, medidas,
 * glicemia, saude e e-mail nao tem chave: nunca saem.
 */

const OPCOES: { chave: keyof PrefsSocial; icone: string; titulo: string; ligado: string; desligado: string }[] = [
  {
    chave: 'online', icone: 'olho', titulo: 'Online e visto por último',
    ligado: 'Seus amigos veem quando você está no app',
    desligado: 'Você aparece como offline pra todo mundo',
  },
  {
    chave: 'aoVivo', icone: 'halter', titulo: 'Treino ao vivo',
    ligado: 'Seus amigos acompanham série por série',
    desligado: 'Seus amigos só veem que você está treinando',
  },
  {
    chave: 'foto', icone: 'pessoa', titulo: 'Minha foto',
    ligado: 'A foto aparece no cartão dos amigos',
    desligado: 'Seus amigos veem só as suas iniciais',
  },
  {
    chave: 'mensagens', icone: 'balao', titulo: 'Mensagens',
    ligado: 'Seus amigos podem te escrever',
    desligado: 'Seus amigos não conseguem te escrever. Seu treinador continua podendo',
  },
]

export default function PrivacidadeSocial() {
  const perfil = usePerfil()
  const [verCartao, setVerCartao] = useState(false)
  const [meu, setMeu] = useState<Cartao | null>(null)
  const social = perfil.social ?? {}

  useEffect(() => {
    if (verCartao) cartaoLocal().then(setMeu).catch(() => {})
  }, [verCartao, perfil.nome, perfil.fotoMini, perfil.xp, perfil.social?.foto])

  async function mudar(chave: keyof PrefsSocial, valor: boolean) {
    await salvarPerfil({ social: { ...perfil.social, [chave]: valor } })
    // a mudanca vale na hora: o sinal de presenca e o cartao saem agora, sem esperar a rodada de 20 s
    // foto e mensagens moram no cartao (semMensagens): publica na hora
    if (chave === 'foto' || chave === 'mensagens') publicarCartao(true).catch(() => {})
    else pedirPulso(300)
  }

  return (
    <div>
      <Cabecalho titulo="Privacidade no social" />
      <div className="px-4 pt-4">
        <p className="texto-apoio text-muted mb-4 leading-relaxed">
          Só quem é seu amigo vê isso, e você escolhe o que mostrar.
        </p>

        <Grupo rodape="Dieta, peso, medidas, glicemia, saúde e e-mail nunca vão pros amigos.">
          {OPCOES.map(o => {
            const ligado = social[o.chave] !== false
            return (
              <ListaItem key={o.chave} icone={o.icone} titulo={o.titulo}
                sub={ligado ? o.ligado : o.desligado}
                subLongo
                direita={<Switch ligado={ligado} rotulo={o.titulo} onChange={v => mudar(o.chave, v)} />} />
            )
          })}
        </Grupo>

        <Grupo>
          <ListaItem icone="olho" titulo="O que meus amigos veem" sub="Ver o meu cartão" onClick={() => setVerCartao(true)} />
        </Grupo>
      </div>

      <Sheet aberto={verCartao} fechar={() => setVerCartao(false)} titulo="O que meus amigos veem">
        <p className="texto-apoio text-muted mb-3 leading-relaxed">
          Este é o seu cartão. É só isso que aparece pra quem é seu amigo.
        </p>
        {meu && <CartaoTreino cartao={meu} hoje={hoje()} proprio />}
      </Sheet>
    </div>
  )
}
