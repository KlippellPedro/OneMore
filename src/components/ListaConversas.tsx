import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Avatar } from './Avatar'
import { Badge } from './Badge'
import { EsqueletoLista } from './Esqueleto'
import { Btn, Card, Vazio } from './ui'
import { useSocial } from '../state/social'
import { usePresenca, presencaVigente } from '../state/presenca'
import { listarConversas, type ConversaDaLista } from '../lib/social/mensagens'
import { previaDaConversa, tempoCurto } from '../lib/social/conversa'

/**
 * As conversas, da mais recente pra mais antiga: com quem, a ultima mensagem e
 * quantas faltam ler. Mora na aba Conversas do Social (celular) e na coluna da
 * esquerda da tela de conversa (PC). Atualiza ao abrir, ao voltar pro app, de
 * 15 em 15 s com a tela visivel e na hora em que o sinal de presenca diz que
 * chegou mensagem (o contador de nao lidas mudou).
 */

const A_CADA_MS = 15_000

/** O "meu id" que previaDaConversa precisa: o de quem mandou a ultima, se fui eu; senao qualquer outro. */
const minhaVez = (c: ConversaDaLista) => (c.ultima.de === c.com ? 'eu' : c.ultima.de)

export function ListaConversas({ ativa, semCartao = false }: {
  /** Id da conversa aberta (fica destacada). */
  ativa?: string
  /** Sem a moldura de cartao em volta (a coluna do PC ja e uma moldura). */
  semCartao?: boolean
}) {
  const [lista, setLista] = useState<ConversaDaLista[] | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [agora, setAgora] = useState(() => Date.now())
  const amigos = useSocial(s => s.amigos)
  const naoLidas = useSocial(s => s.naoLidas)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const porAmigo = usePresenca(s => s.porAmigo)
  const recebidoEm = usePresenca(s => s.recebidoEm)

  useEffect(() => { if (!amigos) carregarAmigos() }, [amigos, carregarAmigos])

  useEffect(() => {
    let vivo = true
    async function buscar() {
      if (document.visibilityState !== 'visible') return
      try {
        const l = await listarConversas()
        if (!vivo) return
        setLista(l)
        setFalhou(false)
        setAgora(Date.now())
      } catch {
        // sem rede: segue com o que ja tinha
        if (vivo) setFalhou(true)
      }
    }
    buscar()
    const t = setInterval(buscar, A_CADA_MS)
    document.addEventListener('visibilitychange', buscar)
    return () => { vivo = false; clearInterval(t); document.removeEventListener('visibilitychange', buscar) }
    // naoLidas muda quando chega mensagem: busca na hora
  }, [naoLidas])

  const cartoes = useMemo(() => new Map((amigos ?? []).map(a => [a.id, a.cartao])), [amigos])

  if (!lista) {
    return falhou
      ? <Vazio icone="nuvem-off" titulo="Sem conexão" texto="As conversas voltam quando a internet voltar." />
      : <EsqueletoLista linhas={4} />
  }

  if (!lista.length) {
    const vazio = (
      <Vazio icone="balao" titulo="Nenhuma conversa ainda"
        texto="Toque no balão ao lado de um amigo, ou chame alguém pra treinar."
        acao={<Link to="/social"><Btn size="sm">Ver amigos</Btn></Link>} />
    )
    return semCartao ? vazio : <Card className="p-0">{vazio}</Card>
  }

  const linhas = lista.map(c => {
    const cartao = cartoes.get(c.com)
    const nome = cartao?.nome ?? c.nome ?? (cartoes.has(c.com) ? 'Amigo' : 'Conversa')
    const pres = presencaVigente(porAmigo, recebidoEm, c.com)
    const nao = c.naoLidas
    const ts = Date.parse(c.ultima.criadoEm)
    return (
      <Link key={c.com} to={`/social/conversa?id=${encodeURIComponent(c.com)}`}
        aria-current={ativa === c.com ? 'page' : undefined}
        className={`flex items-center gap-3 px-4 py-3 hover:bg-surface-2/50 active:bg-surface-2 ${ativa === c.com ? 'bg-accent/[.08]' : ''}`}>
        <Avatar nome={nome} foto={cartao?.foto} tamanho="md" semente={c.com}
          presenca={pres && pres.estado !== 'offline' ? pres.estado : undefined} />
        <span className="flex-1 min-w-0">
          <span className="flex items-baseline gap-2">
            <span className={`flex-1 min-w-0 truncate texto-corpo ${nao ? 'font-bold' : 'font-semibold'}`}>{nome}</span>
            <span className={`shrink-0 text-[11.5px] tabular-nums ${nao ? 'text-accent font-semibold' : 'text-muted'}`}>
              {tempoCurto(ts, agora)}
            </span>
          </span>
          <span className="flex items-center gap-2 mt-0.5">
            <span className={`flex-1 min-w-0 truncate texto-apoio ${nao ? 'text-txt font-medium' : 'text-muted'}`}>
              {previaDaConversa(c.ultima, minhaVez(c), nome)}
            </span>
            <Badge valor={nao} className="shrink-0" />
          </span>
        </span>
      </Link>
    )
  })

  return semCartao
    ? <div className="divide-y divide-line/40">{linhas}</div>
    : <Card className="overflow-hidden divide-y divide-line/40">{linhas}</Card>
}
