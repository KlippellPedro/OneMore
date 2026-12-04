import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { salvarPerfil } from '../db'
import { usePerfil, useNivel } from '../state/hooks'
import { gastoDiario, tmb, idadeDe } from '../lib/nutricao'
import {
  baixarBackup, importar, apagarTudo, apagarTudoNaConta,
  entrar, criarConta, sair, usuarioAtual, novoCodigoRecuperacao, excluirConta,
  sincronizar, ultimoSync, ultimaFalhaSync, ultimoBackup, donoDosDados, ErroOutraConta,
  type Backup, type ResultadoSync,
} from '../lib/sync'
import { CodigoRecuperacao } from '../components/CodigoRecuperacao'
import { ContaDiferente } from '../components/ContaDiferente'
import { rodarSeed } from '../db/seed'
import { restricoesDoPerfil } from '../lib/restricoes'
import { MARCADORES, PRESETS, type Marcador } from '../db/marcadores'
import { Titulo } from '../components/Cabecalho'
import { SheetMetas } from '../components/SheetMetas'
import { SheetAparencia } from '../components/SheetAparencia'
import { CardInstalar } from '../components/Instalar'
import { resumoTema } from '../lib/tema'
import { Card, Btn, Sheet, Campo, Input, Select, Confirmar, Barra, Chip, Switch } from '../components/ui'
import { useUI } from '../state/ui'
import { n0, n1, pl } from '../lib/format'
import { streakVivo } from '../lib/xp'
import { Icone } from '../components/Icone'
import type { Perfil as TPerfil } from '../db/types'
import { useGestos } from '../lib/ponteiro'

const ATIVIDADES = [
  { v: 1.2, nome: 'Sedentário', desc: 'Trabalho parado, sem exercício' },
  { v: 1.375, nome: 'Leve', desc: 'Exercício 1 a 3x por semana' },
  { v: 1.55, nome: 'Moderado', desc: 'Exercício 3 a 5x por semana' },
  { v: 1.725, nome: 'Intenso', desc: 'Exercício 6 a 7x por semana' },
  { v: 1.9, nome: 'Atleta', desc: 'Treino pesado 2x por dia' },
] as const

/**
 * Quando foi o ultimo arquivo de backup. Quem ja perdeu dado uma vez precisa
 * ver isso sem procurar: "nunca" e o empurrao pra baixar o primeiro.
 */
function textoBackup() {
  const d = ultimoBackup()
  if (!d) return 'Arquivo JSON com tudo do aparelho - você ainda não baixou nenhum'
  const dias = Math.floor((Date.now() - d.getTime()) / 86400000)
  return `Arquivo JSON com tudo do aparelho - último ${
    dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}`
}

export default function Perfil() {
  const g = useGestos()
  const { toast } = useUI()
  const perfil = usePerfil()
  const { nivel, rank, progresso, xpNoNivel, xpParaProximo } = useNivel()

  const [aberto, setAberto] = useState<null | 'dados' | 'metas' | 'nuvem' | 'saude' | 'aparencia'>(null)
  /** 'conta' = o aparelho sincroniza, entao apaga em todos; 'local' = so aqui. */
  const [apagar, setApagar] = useState<null | 'conta' | 'local'>(null)
  const arquivo = useRef<HTMLInputElement>(null)
  /** Backup lido do arquivo, esperando a confirmacao. */
  const [restaurar, setRestaurar] = useState<Backup | null>(null)

  /**
   * Com conta, limpar so este aparelho nao apaga nada: a proxima sincronizacao
   * traz tudo de volta da nuvem. Sem internet nao da pra perguntar ao servidor
   * - ai quem ja sincronizou aqui conta como ligado a uma conta (sair() apaga
   * essa marca).
   */
  async function pedirApagar() {
    const temConta = await usuarioAtual().then(u => !!u, () => ultimoSync() != null)
    setApagar(temConta ? 'conta' : 'local')
  }

  /**
   * Le o arquivo e PERGUNTA antes de substituir. Escolher o arquivo ja
   * trocava tudo na hora: um backup velho escolhido por engano apagava o que
   * a pessoa tinha hoje, sem volta pra quem nao tem conta.
   */
  async function lerArquivo(f: File) {
    try {
      const backup = JSON.parse(await f.text()) as Backup
      if (backup?.app !== 'onemore' || !backup.dados) throw new Error('Esse arquivo não é um backup do OneMore.')
      setRestaurar(backup)
    } catch (e) {
      toast('Não consegui ler esse arquivo', 'erro', e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : (e as Error).message)
    }
  }

  async function restaurarBackup(backup: Backup) {
    try {
      const r = await importar(backup)
      setRestaurar(null)
      toast(`${r.registros} registros restaurados`, 'ok')
      setTimeout(() => location.reload(), 900)
    } catch (e) {
      setRestaurar(null)
      toast('Não consegui restaurar', 'erro', (e as Error).message)
    }
  }

  return (
    <div>
      <Titulo titulo="Perfil" sub={`${perfil.nome} - Nível ${nivel}`} />

      <div className="px-4">
        {/* No PC os grupos se dividem em duas colunas. Sao dois blocos (e nao CSS columns)
            pra a ordem do celular seguir a mesma e nada pular de coluna sozinho. */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start">
        <div className="min-w-0">
        <Card className="p-4 mb-4">
          <div className="flex items-center gap-4 mb-3">
            <div className="w-14 h-14 shrink-0 rounded-2xl flex items-center justify-center border-2"
              style={{ borderColor: rank.cor, background: rank.cor + '14' }}>
              <span className="text-2xl font-black" style={{ color: rank.cor }}>{nivel}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted">Jogador</p>
              <p className="text-[16px] font-bold truncate leading-tight">{perfil.nome}</p>
              <p className="text-[12px] flex items-center gap-1.5" style={{ color: rank.cor }}>
                Rank {rank.nome}
                <span className="font-mono text-[10px] px-1.5 rounded border" style={{ borderColor: rank.cor }}>{rank.letra}</span>
              </p>
              <p className="text-[11.5px] text-muted">
                {n0(perfil.xp)} XP - sequência {pl(streakVivo(perfil), 'dia')}
              </p>
            </div>
          </div>
          <Barra valor={progresso} cor={rank.cor} altura={7} />
          <p className="text-[11px] text-muted mt-1.5">
            {n0(xpParaProximo - xpNoNivel)} XP para o nível {nivel + 1}
          </p>
        </Card>

        <CardInstalar className="mb-4"
          motivo="Abre em tela cheia, funciona offline na academia e recebe os lembretes com o app fechado." />

        <Grupo titulo="Você">
          <Linha titulo="Meus dados" sub={`${perfil.sexo === 'M' ? 'Homem' : 'Mulher'} - ${perfil.alturaCm} cm - ${n1(perfil.pesoKg)} kg`}
            onClick={() => setAberto('dados')} />
          <Linha titulo="Metas de dieta"
            sub={`${n0(perfil.metaKcal)} kcal - P ${n0(perfil.metaProt)} C ${n0(perfil.metaCarb)} G ${n0(perfil.metaGord)}`}
            onClick={() => setAberto('metas')} />
        </Grupo>

        <Grupo titulo="App">
          <Linha titulo="Aparência" sub={resumoTema(perfil.tema)} onClick={() => setAberto('aparencia')} />
        </Grupo>

        <Grupo titulo="Social">
          <LinhaLink to="/amigos" titulo="Amigos"
            sub="Veja os treinos de quem você adicionou e mande os seus" />
          <LinhaLink to="/equipe" titulo="Equipe e treinador"
            sub="Treine com um personal, ou acompanhe seus alunos se você é treinador" />
        </Grupo>

        <Grupo titulo="Avisos">
          <LinhaLink to="/lembretes" titulo="Lembretes"
            sub={perfil.diabetesTipo1
              ? `Água, refeição, treino e glicemia no ${g.aparelho}`
              : `Água, refeição e treino no ${g.aparelho}`} />
        </Grupo>

        </div>

        <div className="min-w-0">
        <Grupo titulo="Saúde">
          <Linha titulo="Diabetes tipo 1"
            sub={perfil.diabetesTipo1
              ? 'Ligado - carboidrato em destaque e registro de glicemia'
              : 'Desligado'}
            onClick={() => setAberto('saude')} />
        </Grupo>

        <Grupo titulo="Catálogos">
          <LinhaLink to="/treinos/programas" titulo="Programas de treino" sub="PPL, Upper/Lower, Full Body, Arnold, 5x5" />
          <LinhaLink to="/exercicios" titulo="Exercícios" sub="Ver, favoritar, adicionar vídeo, criar novos" />
          <LinhaLink to="/alimentos" titulo="Alimentos" sub="Macros e medidas caseiras" />
          <LinhaLink to="/dieta/plano" titulo="Plano alimentar" sub="Cardápio padrão das refeições" />
        </Grupo>

        <Grupo titulo="Seus dados">
          <Linha titulo="Sua conta e sincronização"
            sub={ultimoSync() ? `Último envio: ${ultimoSync()!.toLocaleString('pt-BR')}` : 'Entre pra ter backup na nuvem'}
            onClick={() => setAberto('nuvem')} />
          <Linha titulo="Baixar backup" sub={textoBackup()}
            onClick={async () => { await baixarBackup(); toast('Backup gerado', 'ok') }} />
          <Linha titulo="Restaurar backup" sub="Substitui tudo pelo conteúdo do arquivo"
            onClick={() => arquivo.current?.click()} />
          <Linha titulo="Apagar tudo" sub="Zera treinos, dieta e XP - com conta, em todos os aparelhos" perigo
            onClick={pedirApagar} />
          <LinhaLink to="/privacidade" titulo="Política de privacidade" sub="O que o app guarda, com quem passa e seus direitos" />
        </Grupo>
        </div>
        </div>

        <input ref={arquivo} type="file" accept="application/json,.json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) lerArquivo(f); e.target.value = '' }} />

        <p className="text-center text-[11px] text-muted/60 py-6">
          OneMore - seus dados ficam no seu aparelho.
        </p>
      </div>

      <SheetDados aberto={aberto === 'dados'} fechar={() => setAberto(null)} perfil={perfil} />
      <SheetMetas aberto={aberto === 'metas'} fechar={() => setAberto(null)} perfil={perfil} />
      <SheetNuvem aberto={aberto === 'nuvem'} fechar={() => setAberto(null)} />
      <SheetSaude aberto={aberto === 'saude'} fechar={() => setAberto(null)} perfil={perfil} />
      <SheetAparencia aberto={aberto === 'aparencia'} fechar={() => setAberto(null)} perfil={perfil} />

      <Confirmar aberto={restaurar != null} perigo titulo="Restaurar este backup?"
        texto={restaurar ? `O que está neste aparelho é trocado pelo arquivo${
          restaurar.criadoEm && !Number.isNaN(Date.parse(restaurar.criadoEm))
            ? ` de ${new Date(restaurar.criadoEm).toLocaleString('pt-BR')}` : ''
        }. Com conta, o que já está na nuvem volta na próxima sincronização; sem conta, o que não está no arquivo se perde. Baixe um backup de agora antes se tiver dúvida.` : undefined}
        onNao={() => setRestaurar(null)}
        onSim={() => restaurar && restaurarBackup(restaurar)} />

      <Confirmar aberto={apagar != null} perigo titulo="Apagar tudo mesmo?"
        texto={apagar === 'conta'
          ? 'Este aparelho sincroniza com uma conta: treinos, dieta, medidas, XP e conquistas somem daqui, da nuvem e dos outros aparelhos dela. Pra limpar só este aparelho, saia da conta antes. Baixe um backup se tiver dúvida.'
          : 'Treinos, dieta, medidas, XP e conquistas somem deste aparelho. Baixe um backup antes se tiver dúvida.'}
        onNao={() => setApagar(null)}
        onSim={async () => {
          if (apagar === 'conta') await apagarTudoNaConta()
          else await apagarTudo()
          await rodarSeed()
          setApagar(null); toast('Tudo apagado', 'ok')
          setTimeout(() => location.reload(), 700)
        }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">{titulo}</h2>
      <Card className="overflow-hidden">{children}</Card>
    </section>
  )
}

function Linha({ titulo, sub, onClick, perigo }: {
  titulo: string; sub?: string; onClick?: () => void; perigo?: boolean
}) {
  return (
    <button onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3.5 border-b border-line/40 last:border-0 text-left active:bg-surface-2">
      <div className="flex-1 min-w-0">
        <p className={`text-[14px] font-semibold ${perigo ? 'text-bad' : ''}`}>{titulo}</p>
        {sub && <p className="text-[11.5px] text-muted truncate mt-0.5">{sub}</p>}
      </div>
      <span className="text-muted shrink-0">›</span>
    </button>
  )
}

function LinhaLink({ to, titulo, sub }: { to: string; titulo: string; sub?: string }) {
  return (
    <Link to={to} className="w-full flex items-center gap-3 px-4 py-3.5 border-b border-line/40 last:border-0 active:bg-surface-2">
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-semibold">{titulo}</p>
        {sub && <p className="text-[11.5px] text-muted truncate mt-0.5">{sub}</p>}
      </div>
      <span className="text-muted shrink-0">›</span>
    </Link>
  )
}

/* ------------------------------------------------------------------ */

function SheetDados({ aberto, fechar, perfil }: { aberto: boolean; fechar: () => void; perfil: TPerfil }) {
  const { toast } = useUI()
  const [f, setF] = useState(perfil)
  useEffect(() => { if (aberto) setF(perfil) }, [aberto])

  const gasto = gastoDiario(f)

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Meus dados" alto>
      <Campo label="Nome">
        <Input value={f.nome} onChange={e => setF(v => ({ ...v, nome: e.target.value }))} />
      </Campo>

      <div className="grid grid-cols-2 gap-3">
        <Campo label="Sexo">
          <Select value={f.sexo} onChange={e => setF(v => ({ ...v, sexo: e.target.value as 'M' | 'F' }))}>
            <option value="M">Homem</option>
            <option value="F">Mulher</option>
          </Select>
        </Campo>
        <Campo label="Nascimento">
          <Input type="date" value={f.nascimento ?? ''}
            onChange={e => setF(v => ({ ...v, nascimento: e.target.value }))} />
        </Campo>
        <Campo label="Altura (cm)">
          <Input type="number" inputMode="numeric" value={f.alturaCm || ''}
            onChange={e => setF(v => ({ ...v, alturaCm: Number(e.target.value || 0) }))} />
        </Campo>
        <Campo label="Peso (kg)">
          <Input type="number" inputMode="decimal" value={f.pesoKg || ''}
            onChange={e => setF(v => ({ ...v, pesoKg: Number(e.target.value || 0) }))} />
        </Campo>
      </div>

      <Campo label="Nível de atividade">
        <div className="space-y-1.5">
          {ATIVIDADES.map(a => (
            <button key={a.v} onClick={() => setF(v => ({ ...v, atividade: a.v }))}
              className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${
                f.atividade === a.v ? 'border-accent bg-accent/10' : 'border-line bg-surface'
              }`}>
              <div className="flex-1">
                <p className="text-[13.5px] font-semibold">{a.nome}</p>
                <p className="text-[11.5px] text-muted">{a.desc}</p>
              </div>
              {f.atividade === a.v && <Icone nome="check" tamanho={17} traco={2.4} className="text-accent shrink-0" />}
            </button>
          ))}
        </div>
      </Campo>

      <Campo label="Meta de treinos por semana">
        <div className="flex gap-1.5">
          {[2, 3, 4, 5, 6, 7].map(n => (
            <Chip key={n} ativo={f.metaTreinosSemana === n}
              onClick={() => setF(v => ({ ...v, metaTreinosSemana: n }))}>{n}x</Chip>
          ))}
        </div>
      </Campo>

      <Card className="p-3.5 mb-4">
        <p className="text-[12px] text-muted leading-relaxed">
          Com esses dados: metabolismo basal <b className="text-txt">{n0(tmb(f))} kcal</b>,
          gasto diário estimado <b className="text-txt">{n0(gasto)} kcal</b>
          {f.nascimento ? ` (${idadeDe(f.nascimento)} anos)` : ''}.
        </p>
      </Card>

      <Btn variant="primary" size="lg" className="w-full" onClick={async () => {
        await salvarPerfil({
          nome: f.nome.trim() || 'Atleta', sexo: f.sexo, nascimento: f.nascimento || undefined,
          alturaCm: f.alturaCm, pesoKg: f.pesoKg, atividade: f.atividade,
          metaTreinosSemana: f.metaTreinosSemana,
        })
        toast('Dados salvos', 'ok'); fechar()
      }}>Salvar</Btn>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ */

function SheetNuvem({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const { toast } = useUI()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [criando, setCriando] = useState(false)
  const [usuario, setUsuario] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [ultima, setUltima] = useState<Date | null>(ultimoSync())
  const [falha, setFalha] = useState(ultimaFalhaSync())
  /** Codigo recem-gerado, esperando a pessoa confirmar que anotou. */
  const [codigo, setCodigo] = useState<string | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [senhaExcluir, setSenhaExcluir] = useState('')
  /** A conta logada nao e a dona dos dados daqui: a sincronizacao espera a escolha. */
  const [conflito, setConflito] = useState<{ dono: string; conta: string } | null>(null)

  /** true = os dados deste aparelho sao de outra conta, e o painel de escolha abriu. */
  function conferirDono(conta: string) {
    const dono = donoDosDados()
    if (!dono || dono === conta) return false
    setConflito({ dono, conta })
    return true
  }

  useEffect(() => {
    if (!aberto) return
    setUltima(ultimoSync())
    setFalha(ultimaFalhaSync())
    usuarioAtual().then(u => {
      setUsuario(u?.email ?? null)
      if (u) conferirDono(u.email)
    }).catch(() => setUsuario(null))
  }, [aberto])

  async function tentar(nome: string, fn: () => Promise<void>) {
    setOcupado(nome)
    try { await fn() } catch (e) { toast('Deu ruim', 'erro', (e as Error).message) }
    finally { setOcupado(null) }
  }

  async function autenticar() {
    if (criando) {
      const u = await criarConta(email.trim(), senha)
      setUsuario(u!.email)
      setSenha('')
      // o codigo aparece uma vez so: mostra antes de qualquer outra coisa
      setCodigo(u!.codigo)
      toast('Conta criada', 'ok')
      if (conferirDono(u!.email)) return
      await sincronizarAgora(true)
      return
    }
    const u = await entrar(email.trim(), senha)
    setUsuario(u?.email ?? null)
    setSenha('')
    toast('Conectado', 'ok')
    // dados de outra conta aqui: nada sincroniza ate a pessoa escolher
    if (u && conferirDono(u.email)) return
    // primeira sincronizacao logo apos entrar: e o que a pessoa quer de fato
    await sincronizarAgora(true)
  }

  async function sincronizarAgora(silencioso = false) {
    let r: ResultadoSync
    try {
      r = await sincronizar()
    } catch (e) {
      if (e instanceof ErroOutraConta) { setConflito({ dono: e.dono, conta: e.conta }); return }
      throw e
    }
    mostrarResultado(r, silencioso)
  }

  function mostrarResultado(r: ResultadoSync, silencioso = false) {
    setUltima(r.quando)
    setFalha(null)
    if (silencioso && r.semNovidade) return
    if (r.primeiraVez) return toast('Tudo salvo na nuvem', 'ok', 'Era a primeira vez deste perfil')
    if (r.semNovidade) return toast('Já estava em dia', 'info')
    toast('Sincronizado', 'ok',
      r.recebidos ? `${r.recebidos} ${r.recebidos === 1 ? 'registro veio' : 'registros vieram'} de outro aparelho` : undefined)
  }

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Sua conta" alto>
      <p className="text-[12.5px] text-muted leading-relaxed mb-4">
        O app funciona 100% offline - a conta serve pra ter backup e usar o mesmo
        perfil no celular e no PC. Seus dados ficam na sua conta e ninguém mais lê.
      </p>

      {codigo && (
        <div className="mb-4">
          <CodigoRecuperacao codigo={codigo} email={usuario ?? undefined}
            onPronto={() => setCodigo(null)} />
        </div>
      )}

      {/* so com a conta do aviso ainda logada: depois de sair ou excluir, o aviso nao tem mais sentido */}
      {conflito && !codigo && usuario === conflito.conta && (
        <div className="mb-4">
          <ContaDiferente dono={conflito.dono} conta={conflito.conta}
            onFeito={(r, escolha) => {
              setConflito(null)
              mostrarResultado(r)
              // comecar limpo trocou o banco inteiro por baixo das telas: recarrega
              if (escolha === 'limpo') setTimeout(() => location.reload(), 900)
            }}
            onSair={() => tentar('sair', async () => {
              await sair(); setUsuario(null); setConflito(null); setCriando(false)
              toast('Você saiu', 'ok', 'Os dados deste aparelho ficaram como estavam')
            })} />
        </div>
      )}

      {/* passo 1 */}
      <Passo n={1} titulo={usuario ? 'Conta' : 'Entrar ou criar conta'} feito={!!usuario}>
        {usuario ? (
          <>
            <div className="flex items-center gap-3">
              <p className="flex-1 text-[13px] truncate">Conectado como <b>{usuario}</b></p>
              <Btn size="sm" disabled={ocupado === 'sair'} onClick={() => tentar('sair', async () => {
                await sair(); setUsuario(null); setConflito(null); setCriando(false); toast('Você saiu', 'ok')
              })}>Sair</Btn>
            </div>
            <p className="text-[11.5px] text-muted leading-relaxed mt-3">
              Perdeu o código de recuperação? Gere outro enquanto ainda está
              logado - o anterior para de valer na hora.
            </p>
            <Btn size="sm" className="w-full mt-2" disabled={ocupado === 'codigo'}
              onClick={() => tentar('codigo', async () => {
                const r = await novoCodigoRecuperacao()
                setCodigo(r!.codigo)
              })}>
              {ocupado === 'codigo' ? 'Gerando...' : 'Gerar novo código de recuperação'}
            </Btn>

            <div className="border-t border-line mt-4 pt-4">
              {!excluindo ? (
                <button onClick={() => setExcluindo(true)}
                  className="toque w-full text-[12px] font-semibold text-bad py-1">
                  Excluir minha conta
                </button>
              ) : (
                <>
                  <p className="text-[12px] text-muted leading-relaxed mb-3">
                    Apaga a conta e o backup na nuvem, e não dá pra desfazer. Os
                    dados <b>deste aparelho</b> continuam aqui. Confirme com a sua senha.
                  </p>
                  <Campo label="Senha">
                    <Input type="password" value={senhaExcluir} autoComplete="current-password"
                      onChange={e => setSenhaExcluir(e.target.value)} />
                  </Campo>
                  <div className="flex gap-2">
                    <Btn variant="ghost" className="flex-1"
                      onClick={() => { setExcluindo(false); setSenhaExcluir('') }}>Cancelar</Btn>
                    <Btn variant="danger" className="flex-1"
                      disabled={ocupado === 'excluir' || !senhaExcluir}
                      onClick={() => tentar('excluir', async () => {
                        await excluirConta(senhaExcluir)
                        setUsuario(null); setConflito(null); setExcluindo(false); setSenhaExcluir('')
                        toast('Conta excluída', 'ok', 'Seus dados continuam neste aparelho')
                      })}>
                      {ocupado === 'excluir' ? 'Excluindo...' : 'Excluir de vez'}
                    </Btn>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex gap-1.5 mb-3">
              <Chip ativo={!criando} onClick={() => setCriando(false)}>Já tenho conta</Chip>
              <Chip ativo={criando} onClick={() => setCriando(true)}>Criar conta</Chip>
            </div>
            <Campo label="E-mail">
              <Input type="email" value={email} onChange={e => setEmail(e.target.value)}
                autoComplete="email" placeholder="voce@email.com" />
            </Campo>
            <Campo label="Senha" hint={criando ? 'Mínimo 8 caracteres.' : undefined}>
              <Input type="password" value={senha} onChange={e => setSenha(e.target.value)}
                autoComplete={criando ? 'new-password' : 'current-password'}
                onKeyDown={e => { if (e.key === 'Enter') tentar('auth', autenticar) }} />
            </Campo>
            <Btn variant="primary" size="lg" className="w-full" disabled={ocupado === 'auth'}
              onClick={() => tentar('auth', autenticar)}>
              {ocupado === 'auth'
                ? (criando ? 'Criando...' : 'Entrando...')
                : (criando ? 'Criar conta' : 'Entrar')}
            </Btn>
            <p className="text-[11px] text-muted leading-relaxed mt-2.5">
              Ao criar a conta você recebe um código de recuperação - guarde. É o
              único jeito de trocar a senha se esquecer, porque o app não envia
              e-mail. Esqueceu a senha? Saia do app e use "Esqueci a senha" na
              tela de entrada.
            </p>
          </>
        )}
      </Passo>

      {/* passo 2 */}
      <Passo n={2} titulo="Sincronizar" desabilitado={!usuario}>
        <p className="text-[12px] text-muted leading-relaxed mb-3">
          Junta o que está aqui com o que está na nuvem, registro a registro -
          nada é sobrescrito. Acontece sozinho ao abrir o app; o botão é só pra
          quando você quiser na hora.
        </p>
        <Btn variant="primary" size="lg" className="w-full" disabled={ocupado === 'sync'}
          onClick={() => tentar('sync', () => sincronizarAgora())}>
          {ocupado === 'sync' ? 'Sincronizando...' : 'Sincronizar agora'}
        </Btn>
        <p className="text-[11px] text-muted mt-2.5 text-center">
          {ultima
            ? `Última vez: ${ultima.toLocaleString('pt-BR')}`
            : 'Ainda não sincronizou neste aparelho'}
        </p>
        {falha && (
          <p className="text-[11px] text-bad mt-1.5 text-center leading-relaxed">
            A última tentativa automática falhou em{' '}
            {falha.quando.toLocaleString('pt-BR')}: {falha.mensagem}
          </p>
        )}
      </Passo>
    </Sheet>
  )
}

// `quando` e `maisVelhaQueDaqui` sairam junto com os avisos de sobrescrita:
// a fusao nao sobrescreve nada, entao nao ha mais o que confirmar.

function SheetSaude({ aberto, fechar, perfil }: { aberto: boolean; fechar: () => void; perfil: TPerfil }) {
  const { toast } = useUI()
  const ligado = perfil.diabetesTipo1 === true

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Saúde">
      <Card className="p-4 mb-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold">Diabetes tipo 1</p>
            <p className="text-[12px] text-muted leading-relaxed mt-1">
              Com isso ligado, o carboidrato aparece em destaque em cada refeição
              e você ganha o registro de glicemia e insulina.
            </p>
          </div>
          <Switch ligado={ligado} rotulo="Diabetes tipo 1" onChange={async v => {
            await salvarPerfil({ diabetesTipo1: v })
            toast(v ? 'Ligado' : 'Desligado', 'ok')
          }} />
        </div>
      </Card>

      {ligado && (
        <>
          <Card className="p-4 mb-3">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-accent mb-2">
              O que o app faz
            </h3>
            <ul className="text-[12.5px] leading-relaxed text-txt/85 space-y-1.5">
              <li>Mostra o carboidrato de cada refeição antes do total de calorias.</li>
              <li>Gera o cardápio com carboidrato parecido entre as refeições, pra dose ficar previsível.</li>
              <li>Guarda glicemia, insulina aplicada e contexto, com histórico e gráfico.</li>
            </ul>
          </Card>

          <Card className="p-4 mb-3 border-warn/30">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-warn mb-2">
              O que o app não faz
            </h3>
            <p className="text-[12.5px] leading-relaxed text-txt/85">
              Não calcula dose de insulina, razão carboidrato/insulina nem fator de
              correção, e não avalia se um valor está bom ou ruim. Isso é do seu
              endocrinologista. Leve o plano de treino e o cardápio pra ele e pro
              nutricionista antes de começar - superávit calórico muda a necessidade
              de insulina.
            </p>
          </Card>

          <Card className="p-4">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">
              Na academia
            </h3>
            <p className="text-[12.5px] leading-relaxed text-txt/85">
              Leve carboidrato de ação rápida na mochila e meça antes e depois do
              treino - o app tem os momentos "pré-treino" e "pós-treino" prontos no
              registro justamente pra você enxergar esse padrão com o tempo.
            </p>
          </Card>
        </>
      )}

      <Hipertensao perfil={perfil} />
      <Restricoes perfil={perfil} />
    </Sheet>
  )
}

/**
 * Acompanhamento de sodio. Mesma regra do resto: mostra, nao julga.
 */
function Hipertensao({ perfil }: { perfil: TPerfil }) {
  const { toast } = useUI()
  const ligado = perfil.hipertensao === true

  return (
    <>
      <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 mt-7 px-1">
        Pressão alta
      </h3>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-bold">Acompanhar sódio</p>
            <p className="text-[12px] text-muted leading-relaxed mt-1">
              Mostra o sódio do dia na Dieta, com o teto de 2.000 mg da OMS.
            </p>
          </div>
          <Switch ligado={ligado} rotulo="Acompanhar sódio" onChange={async v => {
            await salvarPerfil({ hipertensao: v })
            toast(v ? 'Ligado' : 'Desligado', 'ok')
          }} />
        </div>
      </Card>

      {ligado && (
        <Card className="p-4 mt-3 border-warn/30">
          <h3 className="text-[11px] font-bold uppercase tracking-widest text-warn mb-2">
            Leia isto antes de confiar no número
          </h3>
          <p className="text-[12.5px] leading-relaxed text-txt/85">
            O catálogo traz o sódio do alimento <b>sem sal adicionado</b>. Arroz e
            feijão cozidos aparecem com quase nada porque e isso que o grão tem - o
            sal da panela não está aí. Pra conta fechar, lance também o
            <b> "Sal de cozinha"</b>: uma colher de cha rasa tem cerca de 1.900 mg,
            quase o dia inteiro sozinha.
          </p>
          <p className="text-[12.5px] leading-relaxed text-txt/85 mt-2.5">
            Ou seja: o total é um <b>piso</b>, não um retrato. E ele não substitui
            medir a pressão nem conversar com seu médico.
          </p>
        </Card>
      )}
    </>
  )
}

/**
 * O que evitar. Mesma ideia do diabetes: o app nao diagnostica nem bloqueia -
 * ele marca no catalogo, avisa no plano, some das sugestoes de substituicao e
 * nao usa no cardapio gerado.
 */
function Restricoes({ perfil }: { perfil: TPerfil }) {
  const { toast } = useUI()
  const atuais = restricoesDoPerfil(perfil)

  async function alternar(m: Marcador) {
    const novas = atuais.includes(m) ? atuais.filter(x => x !== m) : [...atuais, m]
    await salvarPerfil({ restricoes: novas })
  }

  async function aplicarPreset(ids: Marcador[], nome: string) {
    const jaTem = ids.every(m => atuais.includes(m))
    const novas = jaTem
      ? atuais.filter(m => !ids.includes(m))
      : [...new Set([...atuais, ...ids])]
    await salvarPerfil({ restricoes: novas })
    toast(jaTem ? `${nome} desligado` : `${nome} ligado`, 'ok')
  }

  return (
    <>
      <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 mt-7 px-1">
        O que você evita
      </h3>
      <p className="text-[12.5px] text-muted leading-relaxed mb-3 px-1">
        Marque o que não pode ou não quer comer. O app passa a avisar quando
        aparecer no seu plano, marca no catálogo, para de sugerir na substituição
        e não usa no cardápio gerado. Nada fica bloqueado - a escolha continua sua.
      </p>

      <div className="flex gap-1.5 mb-3 px-1">
        {PRESETS.map(p => (
          <Chip key={p.id}
            ativo={p.marcadores.every(m => atuais.includes(m as Marcador))}
            onClick={() => aplicarPreset(p.marcadores as Marcador[], p.nome)}>
            {p.nome}
          </Chip>
        ))}
      </div>

      <div className="space-y-2">
        {(Object.keys(MARCADORES) as Marcador[]).map(m => {
          const info = MARCADORES[m]
          const ligado = atuais.includes(m)
          return (
            <Card key={m} className="p-3.5" onClick={() => alternar(m)}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-bold leading-tight">{info.rotulo}</p>
                  <p className="text-[11.5px] text-muted leading-relaxed mt-1">{info.descricao}</p>
                </div>
                <span className={`w-10 h-6 shrink-0 rounded-full relative transition-colors mt-0.5 ${
                  ligado ? 'bg-accent' : 'bg-surface-2'}`}>
                  <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-all ${
                    ligado ? 'left-5' : 'left-1'}`} />
                </span>
              </div>
            </Card>
          )
        })}
      </div>

      <p className="text-[11px] text-muted leading-relaxed mt-3 px-1">
        Alergia grave é coisa séria: o catálogo cobre o que é óbvio pelo alimento,
        mas não substitui ler o rotulo do que você compra.
      </p>
    </>
  )
}

function Passo({ n, titulo, feito, desabilitado, children }: {
  n: number; titulo: string; feito?: boolean; desabilitado?: boolean; children: React.ReactNode
}) {
  return (
    <div className={`rounded-2xl border p-4 mb-3 ${
      desabilitado ? 'border-line/40 opacity-45 pointer-events-none' : 'border-line bg-surface'
    }`}>
      <div className="flex items-center gap-2.5 mb-3">
        <span className={`w-6 h-6 rounded-lg text-[12px] font-bold flex items-center justify-center ${
          feito ? 'bg-good text-[#0a0714]' : 'bg-surface-2 text-muted'
        }`}>{feito ? <Icone nome="check" tamanho={13} traco={2.8} /> : n}</span>
        <p className="text-[13.5px] font-bold">{titulo}</p>
      </div>
      {children}
    </div>
  )
}
