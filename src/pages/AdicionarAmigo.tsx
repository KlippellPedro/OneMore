import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Cabecalho } from '../components/Cabecalho'
import { Btn, Card, Confirmar, Input, Secao, Sheet, Vazio } from '../components/ui'
import { Icone } from '../components/Icone'
import { Grupo, ListaItem } from '../components/ListaItem'
import { CartaoTreino } from '../components/CartaoTreino'
import { useUI } from '../state/ui'
import { useConta } from '../state/conta'
import { useSocial } from '../state/social'
import { hoje } from '../db'
import {
  adicionarAmigo, cartaoLocal, desligarConvite, gerarConvite, linkDeConvite, publicarCartao,
} from '../lib/social/amigos'
import { codigoDoTexto, type Cartao } from '../lib/social/cartao'
import { guardarConvitePendente, lerConvitePendente, limparConvitePendente } from '../lib/onboarding/convites'
import { compartilharTexto } from '../lib/app/arquivo'
import { acordarPulso } from '../lib/social/pulso'
import { usePerfil } from '../state/hooks'

/**
 * Adicionar amigo: digitar o codigo de alguem, ou mandar o seu. Quem usa o
 * codigo de outra pessoa (ou deixa a pessoa usar o seu) passa a ver o cartao
 * dela, e ela o seu - ver lib/social/cartao.ts. Precisa de conta e de internet: e o
 * servidor que liga uma conta a outra.
 */
export default function AdicionarAmigo() {
  const { toast } = useUI()
  const nav = useNavigate()
  const perfil = usePerfil()
  const conta = useConta(s => s.estado)
  const convite = useSocial(s => s.convite)
  const carregarAmigos = useSocial(s => s.carregarAmigos)
  const [params, setParams] = useSearchParams()
  const doLink = params.get('convite') ?? lerConvitePendente()

  const [codigo, setCodigo] = useState(doLink ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [confirmarTroca, setConfirmarTroca] = useState(false)
  const [verCartao, setVerCartao] = useState(false)
  const [meu, setMeu] = useState<Cartao | null>(null)

  const logada = conta === 'logada' || conta === 'offline'

  // sem conta o convite espera: depois do cadastro a tela o acha de novo
  useEffect(() => {
    if (conta === 'sem-conta' && params.get('convite')) guardarConvitePendente(params.get('convite')!)
  }, [conta, params])
  useEffect(() => { if (logada) carregarAmigos() }, [logada, carregarAmigos])
  useEffect(() => { if (params.get('convite')) window.scrollTo(0, 0) }, [params])
  useEffect(() => {
    if (verCartao) cartaoLocal().then(setMeu).catch(() => {})
  }, [verCartao, perfil.nome, perfil.fotoMini, perfil.xp])

  async function tentar(fn: () => Promise<void>) {
    if (ocupado) return
    setOcupado(true)
    try { await fn() } catch (e) { toast((e as Error).message, 'erro') } finally { setOcupado(false) }
  }

  const criarCodigo = () => tentar(async () => {
    const r = await gerarConvite()
    useSocial.setState({ convite: r?.convite ?? null })
    // ligou agora: o cartao precisa estar la antes do primeiro amigo chegar
    await publicarCartao(true).catch(() => {})
    acordarPulso()
  })

  const trocarCodigo = () => tentar(async () => {
    setConfirmarTroca(false)
    const r = await gerarConvite()
    useSocial.setState({ convite: r?.convite ?? null })
    toast('Código trocado', 'ok', 'O antigo não funciona mais')
  })

  const desligar = () => tentar(async () => {
    await desligarConvite()
    useSocial.setState({ convite: null })
    toast('Código desligado', 'ok', 'Ninguém novo consegue te adicionar')
  })

  async function compartilhar() {
    if (!convite) return
    const res = await compartilharTexto('OneMore',
      `Me adiciona como amigo no OneMore: ${linkDeConvite(convite)}\nOu digite o código ${convite} em Social > Adicionar amigo.`)
    if (res === 'copiado') toast('Convite copiado', 'ok', 'Cole no WhatsApp ou onde quiser')
    else if (res === 'falhou') toast('Não deu pra compartilhar daqui', 'erro')
  }

  /** `texto` vem do campo, ou do link de convite. */
  const adicionar = (texto: string) => tentar(async () => {
    const r = await adicionarAmigo(codigoDoTexto(texto))
    const quem = r?.amigo?.cartao?.nome
    toast(r?.jaEram ? 'Vocês já estavam ligados' : `${quem ?? 'Pronto'}: agora vocês se veem`, 'ok')
    limparConvitePendente()
    await publicarCartao(true).catch(() => {})
    acordarPulso()
    await carregarAmigos()
    nav('/social', { replace: true })
  })

  const dispensarLink = () => {
    limparConvitePendente()
    setParams({}, { replace: true })
    setCodigo('')
  }

  if (!logada) {
    return (
      <div>
        <Cabecalho titulo="Adicionar amigo" />
        {conta === 'carregando' ? null : (
          <Vazio icone="pessoa-mais" titulo="Entre pra adicionar amigos"
            texto={doLink
              ? 'Você abriu um convite. Crie sua conta ou entre, e o convite fica esperando aqui.'
              : 'Amigos liga a sua conta à de outra pessoa, então precisa de conta e internet.'}
            acao={<Link to="/conta"><Btn variant="primary">Entrar ou criar conta</Btn></Link>} />
        )}
      </div>
    )
  }

  return (
    <div>
      <Cabecalho titulo="Adicionar amigo" />

      <div className="px-4 pt-4">
        {doLink && (
          <Card className="p-4 mb-5" destaque>
            <p className="texto-corpo font-bold mb-1">Você abriu um convite</p>
            <p className="texto-apoio text-muted mb-3 leading-relaxed">
              Adicionando, vocês dois passam a ver o cartão um do outro: nível, sequência e treinos.
            </p>
            <div className="flex gap-2">
              <Btn variant="ghost" className="flex-1" onClick={dispensarLink}>Agora não</Btn>
              <Btn variant="primary" className="flex-1" onClick={() => adicionar(doLink)} disabled={ocupado}>Adicionar</Btn>
            </div>
          </Card>
        )}

        <Secao titulo="Código do seu amigo">
          <Card className="p-4">
            <p className="texto-apoio text-muted mb-3 leading-relaxed">
              Peça o código pro seu amigo (ele fica aqui mesmo, no app de quem vai te mandar) e digite abaixo.
            </p>
            <div className="flex gap-2">
              <Input value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="K7Q2-XP9M" aria-label="Código do amigo"
                autoCapitalize="characters" autoComplete="off" spellCheck={false}
                className="font-mono tracking-[0.12em] uppercase"
                onKeyDown={e => { if (e.key === 'Enter' && codigo.trim()) adicionar(codigo) }} />
              <Btn variant="primary" onClick={() => adicionar(codigo)} disabled={ocupado || !codigo.trim()}>Adicionar</Btn>
            </div>
          </Card>
        </Secao>

        <Secao titulo="Seu código">
          <Card className="p-4">
            {convite ? (
              <>
                <p className="texto-apoio text-muted mb-3 leading-relaxed">
                  Quem usar este código vira seu amigo, e vocês dois passam a ver o cartão um do outro.
                  Mande só pra quem você quer.
                </p>
                <p className="text-center text-[22px] font-black font-mono tracking-[0.16em] py-3 mb-3 rounded-xl bg-bg border border-line select-all">
                  {convite}
                </p>
                <Btn variant="primary" className="w-full mb-2" onClick={compartilhar}>
                  <Icone nome="compartilhar" tamanho={17} /> Mandar convite
                </Btn>
                <div className="flex gap-2">
                  <Btn size="sm" className="flex-1" onClick={() => setConfirmarTroca(true)} disabled={ocupado}>Trocar código</Btn>
                  <Btn size="sm" variant="ghost" className="flex-1" onClick={desligar} disabled={ocupado}>Desligar</Btn>
                </div>
              </>
            ) : (
              <>
                <p className="texto-apoio text-muted mb-3 leading-relaxed">
                  Crie um código pra mandar pros seus amigos. Enquanto você não cria um código
                  nem adiciona ninguém, nada do seu treino fica visível pra outras contas.
                </p>
                <Btn variant="primary" className="w-full" onClick={criarCodigo} disabled={ocupado}>Criar meu código</Btn>
              </>
            )}
          </Card>
        </Secao>

        <Grupo rodape="Só o que está no cartão. Dieta, peso, medidas, glicemia, saúde e seu e-mail nunca vão pros amigos.">
          <ListaItem icone="olho" titulo="O que meus amigos veem" sub="Ver o meu cartão" onClick={() => setVerCartao(true)} />
        </Grupo>
      </div>

      <Sheet aberto={verCartao} fechar={() => setVerCartao(false)} titulo="O que meus amigos veem">
        <p className="texto-apoio text-muted mb-3 leading-relaxed">
          Este é o seu cartão. É só isso que aparece pra quem é seu amigo. Pra mudar o nome ou a foto, vá em Editar perfil.
        </p>
        {meu && <CartaoTreino cartao={meu} hoje={hoje()} proprio />}
        <Link to="/perfil/editar" onClick={() => setVerCartao(false)} className="block mt-3">
          <Btn className="w-full">Editar nome e foto</Btn>
        </Link>
      </Sheet>

      <Confirmar aberto={confirmarTroca} titulo="Trocar o código?"
        texto="O código atual para de funcionar na hora. Quem já é seu amigo continua. Use isso se o código foi parar onde não devia."
        onNao={() => setConfirmarTroca(false)} onSim={trocarCodigo} />
    </div>
  )
}
