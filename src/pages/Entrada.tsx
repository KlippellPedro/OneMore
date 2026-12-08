import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import {
  entrar, criarConta, pedirLinkDeSenha, conferirLinkDeSenha, redefinirComLink, sair, donoDosDados, ErroApi,
} from '../lib/sync/sync'
import type { LinkSenha } from '../lib/sync/linkSenha'
import { googleDisponivel, iniciarGoogle } from '../lib/sync/google'
import { ContaDiferente } from '../components/ContaDiferente'
import { BotaoGoogle } from '../components/BotaoGoogle'
import { Btn, Campo, Input, Chip } from '../components/ui'
import { Icone } from '../components/Icone'
import { useUI } from '../state/ui'

// o texto da politica e grande e so aparece se a pessoa tocar em "Politica": fica num
// pedaco a parte. (Importar estatico daqui anulava o import dinamico da rota /privacidade.)
const Politica = lazy(() => import('./Privacidade').then(m => ({ default: m.Politica })))

/**
 * Porta de entrada do app. Aparece uma vez, na primeira abertura, e some assim
 * que a pessoa escolhe - entrando, criando conta ou dispensando.
 *
 * Dispensar e uma opcao de proposito: o OneMore guarda tudo em IndexedDB e
 * funciona sem internet. Exigir login na porta quebraria justamente o cenario
 * pra que ele existe - treinar na academia, onde quase nunca ha sinal.
 *
 * Com o Google ligado no servidor, "Continuar com o Google" vem primeiro e o
 * formulario de e-mail abre logo abaixo, sob demanda. Sem ele (ou sem internet)
 * o formulario ja aparece aberto, como sempre foi.
 *
 * Tambem e daqui que se recupera a senha: "esqueci" pede o link por e-mail e
 * "redefinir" e a tela que o link do e-mail abre (ver App.tsx, que a mostra
 * mesmo pra quem ja passou da porta).
 */
type Modo = 'entrar' | 'criar' | 'esqueci' | 'redefinir'

/** Quanto tempo ate poder pedir outro e-mail. Segura o dedo nervoso; o servidor tem o freio de verdade. */
const ESPERA_REENVIO_S = 45
const SENHA_MINIMA = 8

type Verificacao =
  | { estado: 'verificando' }
  | { estado: 'valido'; email: string }
  | { estado: 'invalido' }
  | { estado: 'erro'; mensagem: string }

export default function Entrada({ pronto, link, aoDispensarLink }: {
  pronto: () => void
  /** Veio do link do e-mail de "esqueci a senha". */
  link?: LinkSenha | null
  /** Sai da tela do link sem redefinir (volta pro app ou pra entrada normal). */
  aoDispensarLink?: () => void
}) {
  const { toast } = useUI()
  const [modo, setModo] = useState<Modo>(link ? (link.token ? 'redefinir' : 'esqueci') : 'entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [verSenha, setVerSenha] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [verPolitica, setVerPolitica] = useState(false)
  /** Os dados deste aparelho sao de outra conta: nada sincroniza ate a escolha (ver ContaDiferente). */
  const [conflito, setConflito] = useState<{ dono: string; conta: string } | null>(null)
  /** Pra quem o link foi pedido (tela "confira seu e-mail"). */
  const [enviadoPara, setEnviadoPara] = useState<string | null>(null)
  const [espera, setEspera] = useState(0)
  const [verificacao, setVerificacao] = useState<Verificacao | null>(link?.token ? { estado: 'verificando' } : null)
  const [tentativa, setTentativa] = useState(0)
  /** O servidor tem o Google ligado e ha internet? `null` = ainda perguntando. */
  const [google, setGoogle] = useState<boolean | null>(null)
  /** Com o Google ligado, o formulario de e-mail comeca fechado. */
  const [emailAberto, setEmailAberto] = useState(false)

  const token = link?.token ?? null

  useEffect(() => {
    let vivo = true
    googleDisponivel().then(g => { if (vivo) setGoogle(g) })
    return () => { vivo = false }
  }, [])

  // confere o link assim que a tela abre: link vencido avisa antes de a pessoa digitar a senha
  useEffect(() => {
    if (!token) return
    let vivo = true
    conferirLinkDeSenha(token)
      .then(r => { if (vivo) setVerificacao({ estado: 'valido', email: r?.email ?? '' }) })
      .catch(e => {
        if (!vivo) return
        setVerificacao(e instanceof ErroApi && e.status === 410
          ? { estado: 'invalido' }
          : { estado: 'erro', mensagem: (e as Error).message })
      })
    return () => { vivo = false }
  }, [token, tentativa])

  useEffect(() => {
    if (espera <= 0) return
    const t = setTimeout(() => setEspera(e => e - 1), 1000)
    return () => clearTimeout(t)
  }, [espera])

  /** Entrou: segue pro app, a nao ser que os dados daqui sejam de outra conta. */
  function continuar(emailDaConta: string) {
    const dono = donoDosDados()
    if (dono && dono !== emailDaConta) return setConflito({ dono, conta: emailDaConta })
    pronto()
  }

  const criando = modo === 'criar'

  async function autenticar() {
    if (ocupado) return
    setOcupado(true)
    try {
      if (criando) {
        const u = await criarConta(email.trim(), senha)
        toast('Conta criada', 'ok')
        continuar(u!.email)
        return
      }
      const u = await entrar(email.trim(), senha)
      toast(`Bem-vindo, ${u?.email ?? ''}`, 'ok')
      continuar(u!.email)
    } catch (e) {
      // 409 no cadastro: esse e-mail ja tem conta - leva direto pro login
      if (criando && e instanceof ErroApi && e.status === 409) {
        setModo('entrar')
        setSenha('')
        toast('Esse e-mail já tem conta', 'info', google ? 'Entre com a senha dela, use "Esqueci a senha" ou o Google.' : 'Entre com a senha dela, ou use "Esqueci a senha".')
        return
      }
      toast('Não deu', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function enviarLink() {
    const alvo = email.trim()
    if (ocupado || !alvo || espera > 0) return
    setOcupado(true)
    try {
      await pedirLinkDeSenha(alvo)
      setEnviadoPara(alvo)
      setEspera(ESPERA_REENVIO_S)
    } catch (e) {
      toast('Não consegui enviar', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function salvarSenha() {
    if (ocupado || !token) return
    if (senha.length < SENHA_MINIMA) return toast('Senha curta demais', 'erro', `Use pelo menos ${SENHA_MINIMA} caracteres.`)
    setOcupado(true)
    try {
      const u = await redefinirComLink(token, senha)
      toast('Senha trocada', 'ok', 'Você já entrou na conta')
      setSenha('')
      continuar(u!.email)
    } catch (e) {
      if (e instanceof ErroApi && e.status === 410) setVerificacao({ estado: 'invalido' })
      else toast('Não consegui trocar a senha', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  /** "Voltar": sai do link (se veio de um) ou volta pro login. */
  function voltar() {
    setSenha('')
    setEnviadoPara(null)
    if (link && aoDispensarLink) return aoDispensarLink()
    setModo('entrar')
  }

  // a politica abre aqui mesmo: a tela de entrada vive fora do roteador do app
  if (verPolitica) {
    return (
      <Suspense fallback={null}>
        <Politica onVoltar={() => setVerPolitica(false)} rotulo="Voltar ao cadastro" semConta />
      </Suspense>
    )
  }

  if (conflito) {
    return (
      <TelaContaDiferente dono={conflito.dono} conta={conflito.conta} pronto={pronto}
        aoSair={() => {
          setConflito(null)
          setSenha('')
          // o link ja foi gasto (a senha trocou): voltar pra ele so levaria a "link vencido"
          if (modo === 'redefinir') voltar()
        }} />
    )
  }

  /* ---------- o link do e-mail: criar a senha nova ---------- */
  if (modo === 'redefinir') {
    if (!verificacao || verificacao.estado === 'verificando') {
      return (
        <Casca>
          <div role="status" className="flex flex-col items-center text-center py-10">
            <div className="w-9 h-9 rounded-full border-2 border-line border-t-accent animate-spin mb-4" />
            <p className="texto-corpo text-muted">Conferindo o link…</p>
          </div>
        </Casca>
      )
    }
    if (verificacao.estado === 'invalido') {
      return (
        <Casca>
          <Aviso icone="alerta" cor="warn" titulo="Esse link venceu ou já foi usado"
            texto="Por segurança, cada link vale por 1 hora e só funciona uma vez. É só pedir um novo.">
            <Btn variant="primary" size="lg" className="w-full" onClick={() => { setModo('esqueci'); setSenha('') }}>
              Pedir um novo link
            </Btn>
            <BotaoTexto onClick={voltar}>{link && aoDispensarLink ? 'Voltar pro app' : 'Voltar pro login'}</BotaoTexto>
          </Aviso>
        </Casca>
      )
    }
    if (verificacao.estado === 'erro') {
      return (
        <Casca>
          <Aviso icone="nuvem-off" cor="muted" titulo="Sem conexão com o servidor" texto={verificacao.mensagem}>
            <Btn variant="primary" size="lg" className="w-full"
              onClick={() => { setVerificacao({ estado: 'verificando' }); setTentativa(n => n + 1) }}>
              Tentar de novo
            </Btn>
            <BotaoTexto onClick={voltar}>Voltar</BotaoTexto>
          </Aviso>
        </Casca>
      )
    }
    return (
      <Casca>
        <form onSubmit={e => { e.preventDefault(); salvarSenha() }}>
          <Marca compacta />
          <h1 className="texto-titulo mb-1.5">Crie uma nova senha</h1>
          <p className="texto-corpo text-muted mb-5">
            {verificacao.email ? <>Para a conta <b className="text-txt">{verificacao.email}</b>.</> : 'Escolha a senha da sua conta.'}
          </p>
          <Campo label="Nova senha" hint={`Mínimo ${SENHA_MINIMA} caracteres.`}>
            <Input type={verSenha ? 'text' : 'password'} value={senha} onChange={e => setSenha(e.target.value)}
              autoComplete="new-password" autoFocus />
          </Campo>
          <button type="button" onClick={() => setVerSenha(v => !v)} aria-pressed={verSenha}
            className="toque flex items-center gap-1.5 -mt-1 mb-4 texto-apoio font-semibold text-muted active:text-accent">
            <Icone nome={verSenha ? 'olho-fechado' : 'olho'} tamanho={16} /> {verSenha ? 'Esconder a senha' : 'Mostrar a senha'}
          </button>
          <Btn variant="primary" size="lg" type="submit" className="w-full" disabled={ocupado || !senha}>
            {ocupado ? 'Salvando...' : 'Salvar nova senha'}
          </Btn>
          <p className="texto-apoio text-muted mt-3 text-center">
            Você entra na conta na hora, e os outros aparelhos precisam entrar de novo.
          </p>
          <BotaoTexto onClick={voltar}>Cancelar</BotaoTexto>
        </form>
      </Casca>
    )
  }

  /* ---------- esqueci a senha: pedir o link ---------- */
  if (modo === 'esqueci') {
    if (enviadoPara) {
      return (
        <Casca>
          <Aviso icone="enviar" cor="accent" titulo="Confira seu e-mail"
            texto={<>Se existe uma conta com <b className="text-txt break-words">{enviadoPara}</b>, o link para criar uma nova senha está a caminho. Ele vale por 1 hora.</>}>
            <p className="texto-apoio text-muted mb-4">
              Não chegou? Olhe a caixa de spam e espere alguns minutos. O e-mail vem de OneMore.
            </p>
            <Btn size="lg" className="w-full" disabled={ocupado || espera > 0} onClick={enviarLink}>
              {espera > 0 ? `Reenviar em ${espera}s` : ocupado ? 'Enviando...' : 'Reenviar o e-mail'}
            </Btn>
            <BotaoTexto onClick={() => setEnviadoPara(null)}>Usar outro e-mail</BotaoTexto>
            <BotaoTexto onClick={voltar}>{link && aoDispensarLink ? 'Voltar pro app' : 'Voltar pro login'}</BotaoTexto>
          </Aviso>
        </Casca>
      )
    }
    return (
      <Casca>
        <form onSubmit={e => { e.preventDefault(); enviarLink() }}>
          <Marca compacta />
          <h1 className="texto-titulo mb-1.5">Esqueceu a senha?</h1>
          <p className="texto-corpo text-muted mb-5">
            Digite o e-mail da sua conta. Enviamos um link pra você criar uma nova senha.
          </p>
          <Campo label="E-mail">
            <Input type="email" value={email} onChange={e => setEmail(e.target.value)}
              autoComplete="email" placeholder="voce@email.com" inputMode="email" autoFocus />
          </Campo>
          <Btn variant="primary" size="lg" type="submit" className="w-full" disabled={ocupado || !email.trim()}>
            {ocupado ? 'Enviando...' : 'Enviar link'}
          </Btn>
          <BotaoTexto onClick={voltar}>{link && aoDispensarLink ? 'Voltar pro app' : 'Voltar pro login'}</BotaoTexto>
        </form>
      </Casca>
    )
  }

  /* ---------- entrar / criar conta ---------- */
  // com o Google ligado o formulario de e-mail comeca fechado; sem ele (ou ainda perguntando), aberto
  const mostrarForm = google !== true || emailAberto

  return (
    <Casca>
      <Marca />

      {google === null ? (
        // a pergunta ao servidor e rapida (4 s no maximo); o espaco fica reservado pra tela nao pular
        <div className="h-12 rounded-2xl bg-surface-2/60 animate-pulse mb-4" aria-hidden="true" />
      ) : (
        <>
          {google && (
            <>
              <BotaoGoogle onClick={iniciarGoogle} />
              {!mostrarForm && (
                <button type="button" onClick={() => setEmailAberto(true)}
                  className="toque w-full h-12 mt-2.5 rounded-2xl border border-line text-[15px] font-semibold flex items-center justify-center gap-2.5 active:bg-surface-2">
                  <Icone nome="enviar" tamanho={18} className="text-muted" /> Entrar com e-mail
                </button>
              )}
              {mostrarForm && (
                <div className="flex items-center gap-3 my-5">
                  <span className="flex-1 h-px bg-line" />
                  <span className="text-[11px] text-muted">ou com e-mail</span>
                  <span className="flex-1 h-px bg-line" />
                </div>
              )}
            </>
          )}

          {mostrarForm && (
            <>
              <div className="flex gap-1.5 mb-4">
                <Chip ativo={modo === 'entrar'} onClick={() => setModo('entrar')}>Já tenho conta</Chip>
                <Chip ativo={criando} onClick={() => setModo('criar')}>Criar conta</Chip>
              </div>

              <form onSubmit={e => { e.preventDefault(); autenticar() }}>
                <Campo label="E-mail">
                  <Input type="email" value={email} onChange={e => setEmail(e.target.value)}
                    autoComplete="email" placeholder="voce@email.com" inputMode="email" />
                </Campo>

                <Campo label="Senha" hint={criando ? 'Mínimo 8 caracteres.' : undefined}>
                  <Input type="password" value={senha} onChange={e => setSenha(e.target.value)}
                    autoComplete={criando ? 'new-password' : 'current-password'} />
                </Campo>

                <Btn variant="primary" size="lg" type="submit" className="w-full" disabled={ocupado}>
                  {ocupado ? 'Um instante...' : criando ? 'Criar conta' : 'Entrar'}
                </Btn>
              </form>

              {!criando && (
                <>
                  {google && (
                    <p className="texto-apoio text-muted mt-3 text-center">
                      Criou a conta com o Google? Use <b className="text-txt/80">Continuar com o Google</b>.
                    </p>
                  )}
                  <BotaoTexto onClick={() => { setModo('esqueci'); setSenha('') }}>Esqueci a senha</BotaoTexto>
                </>
              )}
            </>
          )}

          <p className="text-[11px] text-muted leading-relaxed mt-3 text-center">
            Ao {criando || google ? 'continuar' : 'criar a conta'} você concorda com o tratamento dos seus dados descrito na{' '}
            <button type="button" onClick={() => setVerPolitica(true)} className="underline font-semibold text-txt/80">
              política de privacidade
            </button>.
          </p>
        </>
      )}

      <div className="flex items-center gap-3 my-6">
        <span className="flex-1 h-px bg-line" />
        <span className="text-[11px] text-muted">ou</span>
        <span className="flex-1 h-px bg-line" />
      </div>

      <button onClick={pronto}
        className="toque w-full h-12 rounded-2xl border border-line text-[14px] font-semibold text-txt/90 active:bg-surface-2">
        Usar só neste aparelho
      </button>
      <p className="text-[11.5px] text-muted leading-relaxed mt-3 text-center">
        Tudo funciona sem conta e sem internet - os dados ficam neste aparelho.
        A conta serve pra ter backup e usar o mesmo perfil no celular e no PC.
        Dá pra criar depois em Conta e segurança.
      </p>
    </Casca>
  )
}

/* ------------------------------------------------------------------ */

export function Casca({ children }: { children: ReactNode }) {
  return <div className="min-h-full flex flex-col justify-center px-6 py-10 max-w-[420px] mx-auto">{children}</div>
}

/** O logo e o nome. `compacta` e a versao pequena das telas de recuperar a senha. */
function Marca({ compacta = false }: { compacta?: boolean }) {
  return compacta ? (
    <div className="w-12 h-12 mb-5 rounded-2xl grad-accent glow-accent flex items-center justify-center text-white">
      <Icone nome="halter" tamanho={22} />
    </div>
  ) : (
    <div className="text-center mb-7">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl grad-accent glow-accent flex items-center justify-center text-white">
        <Icone nome="halter" tamanho={30} />
      </div>
      <h1 className="text-[26px] font-black leading-tight">OneMore</h1>
      <p className="text-[13px] text-muted mt-1.5 leading-relaxed">
        Treino, dieta e progresso no mesmo lugar.
      </p>
    </div>
  )
}

const COR_AVISO = { accent: 'var(--color-accent)', warn: 'var(--color-warn)', muted: 'var(--color-muted)' } as const

/** Tela de um recado so (link vencido, e-mail enviado...): icone, titulo, texto e as acoes. */
function Aviso({ icone, cor, titulo, texto, children }: {
  icone: string; cor: keyof typeof COR_AVISO; titulo: string; texto: ReactNode; children: ReactNode
}) {
  return (
    <div role="status" className="text-center">
      <div className="w-14 h-14 mx-auto mb-5 rounded-2xl flex items-center justify-center"
        style={{ color: COR_AVISO[cor], background: `color-mix(in srgb, ${COR_AVISO[cor]} 14%, transparent)` }}>
        <Icone nome={icone} tamanho={26} />
      </div>
      <h1 className="texto-titulo mb-2">{titulo}</h1>
      <p className="texto-corpo text-muted mb-6">{texto}</p>
      <div className="text-left">{children}</div>
    </div>
  )
}

function BotaoTexto({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="toque w-full texto-apoio font-semibold text-muted mt-3 py-1 active:text-accent">
      {children}
    </button>
  )
}

/**
 * Os dados deste aparelho sao de OUTRA conta: a pessoa escolhe o que fazer antes
 * de qualquer sincronizacao. Usada na Entrada (login por e-mail e por link) e na
 * volta do Google (App.tsx) - o mesmo cuidado nos tres caminhos.
 */
export function TelaContaDiferente({ dono, conta, pronto, aoSair }: {
  dono: string
  conta: string
  /** Escolheu: segue pro app. `escolha` diz o que a pessoa decidiu. */
  pronto: (escolha?: 'limpo' | 'juntar') => void
  /** Desistiu: ja saiu da conta nova; a tela de cima decide pra onde voltar. */
  aoSair: () => void
}) {
  return (
    <Casca>
      <ContaDiferente dono={dono} conta={conta}
        onFeito={(_, escolha) => {
          pronto(escolha)
          // comecar limpo trocou o banco inteiro: recarrega pra nenhuma tela segurar o estado velho
          if (escolha === 'limpo') setTimeout(() => location.reload(), 300)
        }}
        onSair={async () => {
          await sair().catch(() => {})
          aoSair()
        }} />
    </Casca>
  )
}
