import { useEffect, useState } from 'react'
import { useConta, useEstadoSync } from '../state/conta'
import { usePerfil } from '../state/hooks'
import { useUI } from '../state/ui'
import {
  entrar, criarConta, sair, excluirConta, trocarSenha, sairDosOutrosAparelhos, pedirLinkDeSenha,
  sincronizar, ultimaFalhaSync, donoDosDados, ErroOutraConta, type ResultadoSync,
} from '../lib/sync/sync'
import { googleDisponivel, iniciarGoogle, desconectarGoogle } from '../lib/sync/google'
import { Cabecalho } from '../components/Cabecalho'
import { BotaoGoogle } from '../components/BotaoGoogle'
import { Avatar } from '../components/Avatar'
import { Icone } from '../components/Icone'
import { Grupo, ListaItem } from '../components/ListaItem'
import { Segmentado } from '../components/Segmentado'
import { Esqueleto } from '../components/Esqueleto'
import { ContaDiferente } from '../components/ContaDiferente'
import { NuvemSync } from '../components/AcoesConta'
import { textoDoSync } from '../lib/sync/textoSync'
import { Btn, Campo, Card, Confirmar, Input, Sheet } from '../components/ui'

/**
 * Conta e seguranca. No lugar do passo a passo de antes ("1. entre, 2.
 * sincronize"): a sincronizacao e automatica, entao aqui ela e UMA linha de
 * estado. O resto e o que se faz com a conta - senha, outros aparelhos, sair,
 * excluir. (Senha esquecida nao tem tela aqui: vai por e-mail, ver Entrada.)
 *
 * O aviso "estes dados sao de outra conta" (ContaDiferente) continua aqui, e
 * aparece antes de qualquer sincronizacao: sem ele a primeira rodada levaria
 * treino, dieta e glicemia de outra pessoa pra dentro desta conta.
 */
export default function Conta() {
  const { estado, email, metodos, atualizar, limpar } = useConta()
  const perfil = usePerfil()
  const sync = useEstadoSync()
  const { toast } = useUI()

  const [ocupado, setOcupado] = useState<string | null>(null)
  /** So pra a tela se redesenhar depois de algo que mexe em localStorage (o dono dos dados). */
  const [, redesenhar] = useState(0)
  const [pergunta, setPergunta] = useState<null | 'sair' | 'outros' | 'google'>(null)
  /** O servidor tem o Google ligado? So entao aparece o "Conectar". */
  const [googleOk, setGoogleOk] = useState(false)
  useEffect(() => {
    let vivo = true
    googleDisponivel().then(g => { if (vivo) setGoogleOk(g) })
    return () => { vivo = false }
  }, [])
  const [janela, setJanela] = useState<null | 'senha' | 'excluir'>(null)

  const logada = estado === 'logada' || (estado === 'offline' && !!email)
  /** Os dados daqui sao de OUTRA conta: a sincronizacao espera a escolha. Derivado, sem efeito. */
  const dono = logada ? donoDosDados() : null
  const conflito = logada && email && dono && dono !== email ? { dono, conta: email } : null
  const falha = ultimaFalhaSync()

  async function tentar(nome: string, fn: () => Promise<void>, erro = 'Não deu certo') {
    setOcupado(nome)
    try { await fn() } catch (e) { toast(erro, 'erro', (e as Error).message) }
    finally { setOcupado(null) }
  }

  function mostrarResultado(r: ResultadoSync, silencioso = false) {
    redesenhar(n => n + 1)
    if (silencioso && r.semNovidade) return
    if (r.primeiraVez) return toast('Tudo salvo na nuvem', 'ok', 'Era a primeira vez deste perfil')
    if (r.semNovidade) return toast('Já estava em dia', 'info')
    toast('Sincronizado', 'ok',
      r.recebidos ? `${r.recebidos} ${r.recebidos === 1 ? 'registro veio' : 'registros vieram'} de outro aparelho` : undefined)
  }

  async function sincronizarAgora(silencioso = false) {
    try {
      mostrarResultado(await sincronizar(), silencioso)
    } catch (e) {
      // dados de outra conta aqui: o aviso aparece sozinho (derivado do dono)
      if (e instanceof ErroOutraConta) { redesenhar(n => n + 1); return }
      throw e
    }
  }

  async function sairDaConta() {
    try {
      await sair()
      limpar()
      setPergunta(null)
      toast('Você saiu', 'ok', 'Os dados continuam neste aparelho')
    } catch (e) {
      setPergunta(null)
      toast('Não consegui sair', 'erro', (e as Error).message)
    }
  }

  return (
    <div>
      <Cabecalho titulo="Conta e segurança" />
      <div className="px-4 pt-4">
        {estado === 'carregando' && !email ? (
          <div className="space-y-3"><Esqueleto className="h-20" /><Esqueleto className="h-32" /></div>
        ) : !logada ? (
          <SemConta
            aoEntrar={async u => {
              await atualizar()
              if (donoDosDados() && donoDosDados() !== u) { redesenhar(n => n + 1); return }
              await sincronizarAgora(true)
            }}
            offline={estado === 'offline'} google={googleOk} />
        ) : (
          <>
            <Card className="p-4 mb-5">
              <div className="flex items-center gap-3">
                <Avatar nome={perfil.nome} foto={perfil.foto} semente="eu" tamanho="lg" />
                <div className="min-w-0 flex-1">
                  <p className="texto-subtitulo truncate">{email}</p>
                  <p className="texto-apoio text-muted">
                    Entra com {[metodos.google && 'Google', metodos.senha && 'e-mail e senha'].filter(Boolean).join(' e ')}
                  </p>
                </div>
              </div>
            </Card>

            {conflito && (
              <div className="mb-5">
                <ContaDiferente dono={conflito.dono} conta={conflito.conta}
                  onFeito={(r, escolha) => {
                    mostrarResultado(r)
                    // comecar limpo trocou o banco inteiro por baixo das telas: recarrega
                    if (escolha === 'limpo') setTimeout(() => location.reload(), 900)
                  }}
                  onSair={() => tentar('sair', async () => {
                    await sair(); limpar()
                    toast('Você saiu', 'ok', 'Os dados deste aparelho ficaram como estavam')
                  })} />
              </div>
            )}

            <Grupo titulo="Sincronização">
              <ListaItem
                direita={<NuvemSync tamanho={22} />}
                titulo={textoDoSync(sync)}
                sub="Acontece sozinha quando você abre o app" />
              <div className="px-4 py-2.5">
                <Btn size="sm" className="w-full" disabled={ocupado === 'sync' || !!conflito || sync.estado === 'sincronizando'}
                  onClick={() => tentar('sync', () => sincronizarAgora(), 'Não consegui sincronizar')}>
                  {ocupado === 'sync' || sync.estado === 'sincronizando' ? 'Sincronizando...' : 'Sincronizar agora'}
                </Btn>
              </div>
            </Grupo>
            {falha && (
              <p className="texto-apoio text-bad -mt-3 mb-5 px-1">
                A última tentativa falhou em {falha.quando.toLocaleString('pt-BR')}: {falha.mensagem}
              </p>
            )}

            <Grupo titulo="Segurança">
              <ListaItem icone="cadeado" titulo={metodos.senha ? 'Trocar senha' : 'Criar senha'}
                sub={metodos.senha ? 'Os outros aparelhos saem da conta' : 'Pra entrar também com e-mail e senha'} subLongo
                onClick={() => setJanela('senha')} />
              {metodos.google ? (
                <ListaItem icone="link" titulo="Google" disabled={ocupado === 'google'}
                  sub={metodos.senha ? 'Conectado · toque pra desconectar' : 'Conectado · crie uma senha pra poder desconectar'} subLongo
                  onClick={() => metodos.senha ? setPergunta('google') : setJanela('senha')} />
              ) : googleOk && (
                <ListaItem icone="link" titulo="Conectar ao Google" sub="Pra entrar também com um toque"
                  onClick={() => iniciarGoogle('conectar')} />
              )}
              <ListaItem icone="celular" titulo="Sair dos outros aparelhos"
                sub="Você continua conectado aqui" onClick={() => setPergunta('outros')} />
            </Grupo>

            <Grupo>
              <ListaItem icone="sair" titulo="Sair da conta" sub="Os dados continuam neste aparelho"
                onClick={() => setPergunta('sair')} />
            </Grupo>

            <Grupo titulo="Zona de perigo">
              <ListaItem icone="lixeira" perigo titulo="Excluir minha conta"
                sub="Apaga a conta e a cópia na nuvem" onClick={() => setJanela('excluir')} />
            </Grupo>
          </>
        )}
      </div>

      <SheetSenha aberto={janela === 'senha'} fechar={() => setJanela(null)} temSenha={metodos.senha}
        email={email ?? ''} />
      <SheetExcluir aberto={janela === 'excluir'} fechar={() => setJanela(null)} temSenha={metodos.senha} email={email ?? ''}
        aoExcluir={() => { limpar(); redesenhar(n => n + 1); toast('Conta excluída', 'ok', 'Seus dados continuam neste aparelho') }} />

      <Confirmar aberto={pergunta === 'sair'} perigo sim="Sair" titulo="Sair da conta?"
        texto="Seus dados continuam neste aparelho. Pra voltar a sincronizar, é só entrar de novo."
        onNao={() => setPergunta(null)} onSim={sairDaConta} />

      <Confirmar aberto={pergunta === 'google'} sim="Desconectar" titulo="Desconectar o Google?"
        texto="Você continua entrando com e-mail e senha. Dá pra conectar de novo quando quiser."
        onNao={() => setPergunta(null)}
        onSim={async () => {
          try {
            await desconectarGoogle()
            setPergunta(null)
            await atualizar()
            toast('Google desconectado', 'ok')
          } catch (e) {
            setPergunta(null)
            toast('Não consegui desconectar', 'erro', (e as Error).message)
          }
        }} />

      <Confirmar aberto={pergunta === 'outros'} sim="Sair dos outros" titulo="Sair dos outros aparelhos?"
        texto="Você continua conectado aqui. Nos outros celulares e computadores vai ser preciso entrar de novo."
        onNao={() => setPergunta(null)}
        onSim={async () => {
          try {
            const r = await sairDosOutrosAparelhos()
            setPergunta(null)
            toast(r?.encerradas ? 'Pronto' : 'Nenhum outro aparelho estava conectado', r?.encerradas ? 'ok' : 'info',
              r?.encerradas ? `${r.encerradas} ${r.encerradas === 1 ? 'conexão encerrada' : 'conexões encerradas'}` : undefined)
          } catch (e) {
            setPergunta(null)
            toast('Não consegui', 'erro', (e as Error).message)
          }
        }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

/**
 * Quem nao tem conta: o convite com o que se ganha e, so quando a pessoa pede,
 * o formulario. O botao do Google entra aqui na fase do login com Google.
 */
function SemConta({ aoEntrar, offline, google }: {
  aoEntrar: (email: string) => Promise<void>
  offline: boolean
  /** O servidor tem o Google ligado. */
  google: boolean
}) {
  const { toast } = useUI()
  const [formulario, setFormulario] = useState<null | 'entrar' | 'criar'>(null)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)

  /** Pede o link de nova senha pro e-mail digitado (a resposta e a mesma exista a conta ou nao). */
  async function esqueci() {
    const alvo = email.trim()
    if (!alvo) return toast('Digite o e-mail da conta', 'info', 'É pra ele que enviamos o link.')
    if (ocupado) return
    setOcupado(true)
    try {
      await pedirLinkDeSenha(alvo)
      toast('Confira seu e-mail', 'ok', `Se existe uma conta com ${alvo}, o link está a caminho`)
    } catch (e) {
      toast('Não consegui enviar', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function enviar() {
    if (!formulario || ocupado) return
    setOcupado(true)
    try {
      if (formulario === 'criar') {
        const u = await criarConta(email.trim(), senha)
        toast('Conta criada', 'ok')
        setSenha('')
        await aoEntrar(u!.email)
      } else {
        const u = await entrar(email.trim(), senha)
        toast('Conectado', 'ok')
        setSenha('')
        await aoEntrar(u!.email)
      }
    } catch (e) {
      toast(formulario === 'criar' ? 'Não consegui criar a conta' : 'Não consegui entrar', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  const ganhos = [
    { icone: 'nuvem', texto: 'Backup automático: trocou de celular, está tudo lá' },
    { icone: 'celular', texto: 'Use no celular e no computador' },
    { icone: 'pessoas', texto: 'Amigos e treinador' },
  ]

  return (
    <>
      <Card className="p-5 mb-4">
        <p className="texto-subtitulo">Crie sua conta</p>
        <p className="texto-apoio text-muted mt-1 mb-4">
          Você não precisa de conta pra treinar. Ela serve pra não perder nada.
        </p>
        <ul className="space-y-3 mb-5">
          {ganhos.map(g => (
            <li key={g.texto} className="flex items-center gap-3">
              <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-accent bg-accent/12">
                <Icone nome={g.icone} tamanho={18} />
              </span>
              <span className="texto-corpo">{g.texto}</span>
            </li>
          ))}
        </ul>

        {offline && (
          <p className="texto-apoio text-warn mb-3">Sem internet agora. Conectando de novo, dá pra criar a conta.</p>
        )}

        {google && !offline && (
          <>
            <BotaoGoogle onClick={() => iniciarGoogle('entrar')} />
            <div className="flex items-center gap-3 my-4">
              <span className="flex-1 h-px bg-line" />
              <span className="texto-mini text-muted">ou com e-mail</span>
              <span className="flex-1 h-px bg-line" />
            </div>
          </>
        )}

        {!formulario ? (
          <div className="flex flex-col gap-2">
            <Btn variant={google ? 'surface' : 'primary'} size="lg" className="w-full" onClick={() => setFormulario('criar')}>Criar conta</Btn>
            <Btn variant="ghost" className="w-full" onClick={() => setFormulario('entrar')}>Já tenho conta</Btn>
          </div>
        ) : (
          <form onSubmit={e => { e.preventDefault(); enviar() }}>
            <Segmentado rotulo="Entrar ou criar conta" valor={formulario} onChange={setFormulario} className="mb-4"
              opcoes={[{ id: 'entrar', rotulo: 'Já tenho conta' }, { id: 'criar', rotulo: 'Criar conta' }]} />
            <Campo label="E-mail">
              <Input type="email" value={email} onChange={e => setEmail(e.target.value)}
                autoComplete="email" placeholder="voce@email.com" />
            </Campo>
            <Campo label="Senha" hint={formulario === 'criar' ? 'Mínimo 8 caracteres.' : undefined}>
              <Input type="password" value={senha} onChange={e => setSenha(e.target.value)}
                autoComplete={formulario === 'criar' ? 'new-password' : 'current-password'} />
            </Campo>
            <Btn variant="primary" size="lg" type="submit" className="w-full" disabled={ocupado || !email || !senha}>
              {ocupado ? (formulario === 'criar' ? 'Criando...' : 'Entrando...') : (formulario === 'criar' ? 'Criar conta' : 'Entrar')}
            </Btn>
            {formulario === 'entrar' && (
              <button type="button" onClick={esqueci} disabled={ocupado}
                className="toque w-full texto-apoio font-semibold text-muted mt-3 py-1 active:text-accent">
                Esqueci a senha
              </button>
            )}
          </form>
        )}
      </Card>
    </>
  )
}

/* ------------------------------------------------------------------ */

function SheetSenha({ aberto, fechar, temSenha, email }: {
  aberto: boolean; fechar: () => void; temSenha: boolean; email: string
}) {
  const { toast } = useUI()
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [repetida, setRepetida] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const problema = nova.length > 0 && nova.length < 8 ? 'Mínimo de 8 caracteres.'
    : repetida.length > 0 && nova !== repetida ? 'As duas senhas precisam ser iguais.' : null
  const pronto = nova.length >= 8 && nova === repetida && (!temSenha || atual.length > 0)

  function fecharLimpando() { setAtual(''); setNova(''); setRepetida(''); fechar() }

  async function salvar() {
    if (!pronto || ocupado) return
    setOcupado(true)
    try {
      await trocarSenha(temSenha ? atual : '', nova)
      toast(temSenha ? 'Senha trocada' : 'Senha criada', 'ok', 'Os outros aparelhos precisam entrar de novo')
      // criar a senha muda como a conta entra (e libera o desconectar do Google)
      if (!temSenha) void useConta.getState().atualizar()
      fecharLimpando()
    } catch (e) {
      toast('Não consegui trocar a senha', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Sheet aberto={aberto} fechar={fecharLimpando} titulo={temSenha ? 'Trocar senha' : 'Criar senha'}>
      <form onSubmit={e => { e.preventDefault(); salvar() }}>
        {/* o gerenciador de senhas do navegador usa o e-mail pra guardar a senha nova na conta certa */}
        <input type="email" value={email} readOnly autoComplete="username" className="hidden" tabIndex={-1} aria-hidden="true" />
        {temSenha && (
          <Campo label="Senha atual">
            <Input type="password" value={atual} autoComplete="current-password" onChange={e => setAtual(e.target.value)} />
          </Campo>
        )}
        <Campo label="Nova senha" hint="Mínimo 8 caracteres.">
          <Input type="password" value={nova} autoComplete="new-password" onChange={e => setNova(e.target.value)} />
        </Campo>
        <Campo label="Repita a nova senha">
          <Input type="password" value={repetida} autoComplete="new-password" onChange={e => setRepetida(e.target.value)} />
        </Campo>
        {problema && <p className="texto-apoio text-bad -mt-1.5 mb-3">{problema}</p>}
        <Btn variant="primary" size="lg" type="submit" className="w-full" disabled={!pronto || ocupado}>
          {ocupado ? 'Salvando...' : 'Salvar senha'}
        </Btn>
      </form>
    </Sheet>
  )
}

function SheetExcluir({ aberto, fechar, aoExcluir, temSenha, email }: {
  aberto: boolean; fechar: () => void; aoExcluir: () => void
  /** Conta so do Google nao tem senha: confirma digitando o e-mail. */
  temSenha: boolean; email: string
}) {
  const { toast } = useUI()
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)

  function fecharLimpando() { setSenha(''); fechar() }

  async function excluir() {
    if (!senha || ocupado) return
    setOcupado(true)
    try {
      await excluirConta(temSenha ? { senha } : { confirmacao: senha })
      setSenha('')
      fechar()
      aoExcluir()
    } catch (e) {
      toast('Não consegui excluir', 'erro', (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Sheet aberto={aberto} fechar={fecharLimpando} titulo="Excluir minha conta">
      <p className="texto-corpo text-muted mb-4">
        Apaga a conta e a cópia na nuvem, e não dá pra desfazer. Os dados <b className="text-txt">deste aparelho</b> continuam
        aqui. {temSenha ? 'Confirme com a sua senha.' : 'Confirme digitando o e-mail da conta.'}
      </p>
      <form onSubmit={e => { e.preventDefault(); excluir() }}>
        {temSenha ? (
          <Campo label="Senha">
            <Input type="password" value={senha} autoComplete="current-password" onChange={e => setSenha(e.target.value)} />
          </Campo>
        ) : (
          <Campo label="E-mail da conta" hint={email}>
            <Input type="email" value={senha} autoComplete="off" inputMode="email" placeholder={email}
              onChange={e => setSenha(e.target.value)} />
          </Campo>
        )}
        <div className="flex gap-2">
          <Btn variant="ghost" className="flex-1" onClick={fecharLimpando}>Cancelar</Btn>
          <Btn variant="danger" type="submit" className="flex-1" disabled={ocupado || !senha}>
            {ocupado ? 'Excluindo...' : 'Excluir de vez'}
          </Btn>
        </div>
      </form>
    </Sheet>
  )
}
