import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { usePerfil, useNivel } from '../state/hooks'
import { useConta } from '../state/conta'
import { coletarStats, resumoConquistas, streakVivo } from '../lib/xp/xp'
import { CONQUISTAS } from '../lib/xp/conquistas'
import { n0, pl } from '../lib/app/format'
import { Cabecalho } from '../components/Cabecalho'
import { Avatar } from '../components/Avatar'
import { BotaoIcone } from '../components/BotaoIcone'
import { Icone } from '../components/Icone'
import { Esqueleto } from '../components/Esqueleto'
import { Barra, Btn, Card } from '../components/ui'
import { ProximasConquistas } from '../components/Conquistas'
import { ProximoRank, SheetRanks } from '../components/Ranks'

/**
 * Meu perfil: a vitrine. Quem voce e no app (foto, nivel, sequencia,
 * conquistas) e como seus amigos te enxergam - nada de ajuste aqui. Os ajustes
 * foram pra Configuracoes (engrenagem) e a conta pra Conta e seguranca.
 */
export default function Perfil() {
  const perfil = usePerfil()
  const { nivel, rank, progresso, xpNoNivel, xpParaProximo } = useNivel()
  const { estado, email, metodos } = useConta()
  const logada = estado === 'logada' || (estado === 'offline' && !!email)
  const stats = useLiveQuery(() => coletarStats(perfil), [perfil.xp, perfil.conquistas.length])
  const sequencia = streakVivo(perfil)
  const [verRanks, setVerRanks] = useState(false)
  const resumo = resumoConquistas(perfil.conquistas)
  // as de agora primeiro: o array guarda na ordem em que foram desbloqueadas
  const recentes = [...perfil.conquistas].reverse()
    .map(id => CONQUISTAS.find(q => q.id === id)).filter(q => !!q)
  const MOSTRAR = 11

  return (
    <div>
      <Cabecalho titulo="Meu perfil"
        acao={<BotaoIcone icone="engrenagem" rotulo="Configurações" to="/configuracoes" />} />

      <div className="px-4 pt-6 pb-4">
        {/* ---------------- quem voce e ---------------- */}
        <section className="flex flex-col items-center text-center">
          <Link to="/perfil/editar" aria-label="Editar perfil" className="relative rounded-full">
            <Avatar nome={perfil.nome} foto={perfil.foto} semente="eu" tamanho="xl" anel={rank.cor} />
            <span className="absolute -right-1 -bottom-1 w-8 h-8 rounded-full bg-surface-2 border-[3px] border-bg text-muted flex items-center justify-center">
              <Icone nome="lapis" tamanho={14} />
            </span>
          </Link>
          <p className="texto-titulo mt-4 max-w-full truncate">{perfil.nome}</p>
          <p className="texto-apoio text-muted mt-0.5 max-w-full truncate">
            {logada
              ? <>{email}{metodos.google && ' · Entrou com Google'}</>
              : estado === 'carregando' ? (email ?? 'Verificando a conta...') : 'Sem conta · dados só neste aparelho'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2 mt-3.5">
            <Selo cor={rank.cor}>Nível {nivel}</Selo>
            <Selo cor={rank.cor} aoToque={() => setVerRanks(true)} rotulo={`Rank ${rank.nome} (${rank.letra}): ver a escada de ranks`}>
              Rank {rank.nome} <span className="font-mono text-[11px] opacity-80">{rank.letra}</span>
            </Selo>
            {sequencia > 0 && (
              <Selo cor="var(--color-warn)"><Icone nome="chama" tamanho={13} /> {pl(sequencia, 'dia')} seguidos</Selo>
            )}
          </div>

          <div className="w-full max-w-[360px] mt-4">
            <Barra valor={progresso} cor={rank.cor} altura={7} />
            <p className="texto-apoio text-muted mt-1.5">
              Faltam {n0(xpParaProximo - xpNoNivel)} XP pro nível {nivel + 1}
            </p>
            <div className="mt-3.5 text-left">
              <ProximoRank xp={perfil.xp} aoAbrir={() => setVerRanks(true)} />
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <Link to="/perfil/editar"><Btn variant="primary">Editar perfil</Btn></Link>
            {!logada && estado !== 'carregando' && <Link to="/conta"><Btn>Criar conta</Btn></Link>}
          </div>
        </section>

        {/* ---------------- numeros ---------------- */}
        <h2 className="texto-mini text-muted mt-8 mb-2 px-1">Números</h2>
        <div className="grid grid-cols-3 gap-2.5">
          <Numero valor={stats?.treinos} rotulo="Treinos" />
          <Numero valor={stats?.prs} rotulo="Recordes" />
          <Numero valor={perfil.melhorStreak} rotulo="Melhor sequência" sufixo="d" />
        </div>

        {/* ---------------- conquistas ---------------- */}
        <div className="flex items-baseline justify-between mt-8 mb-2 px-1">
          <h2 className="texto-mini text-muted">Conquistas · {resumo.feitas}/{resumo.total}</h2>
          <Link to="/progresso?aba=conquistas" className="texto-apoio text-accent font-semibold py-1">Ver todas</Link>
        </div>
        {stats
          ? <ProximasConquistas feitas={perfil.conquistas} stats={stats} quantas={1} className="mb-3" />
          : <Esqueleto className="h-[72px] w-full rounded-2xl mb-3" />}
        {recentes.length > 0 && (
          <ul className="grid grid-cols-6 lg:grid-cols-8 gap-2">
            {recentes.slice(0, recentes.length > MOSTRAR + 1 ? MOSTRAR : MOSTRAR + 1).map(q => (
              <li key={q.id} title={`${q.nome}: ${q.desc}`} aria-label={`${q.nome}: ${q.desc} (conquistada)`}
                className="aspect-square rounded-xl flex items-center justify-center bg-xp/15 text-xp">
                <Icone nome={q.icone} tamanho={22} />
              </li>
            ))}
            {recentes.length > MOSTRAR + 1 && (
              <li>
                <Link to="/progresso?aba=conquistas" aria-label={`Mais ${recentes.length - MOSTRAR} conquistas`}
                  className="aspect-square rounded-xl flex items-center justify-center bg-surface-2 text-muted text-[13px] font-bold active:bg-line">
                  +{recentes.length - MOSTRAR}
                </Link>
              </li>
            )}
          </ul>
        )}

        {/* ---------------- como os amigos te veem ---------------- */}
        {logada && (
          <>
            <h2 className="texto-mini text-muted mt-8 mb-2 px-1">Como seus amigos te veem</h2>
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <Avatar nome={perfil.nome} foto={perfil.fotoMini ?? perfil.foto} semente="eu" tamanho="md" anel={rank.cor} />
                <div className="min-w-0 flex-1">
                  <p className="texto-corpo font-bold truncate">{perfil.nome}</p>
                  <p className="texto-apoio text-muted">
                    Nível {nivel}{sequencia > 0 ? ` · ${pl(sequencia, 'dia')} seguidos` : ''}
                  </p>
                </div>
              </div>
              <p className="texto-apoio text-muted mt-3">
                Eles veem seu nome, foto, nível, sequência, treinos e recordes. Dieta, peso, saúde e e-mail ficam só com você.
              </p>
            </Card>
          </>
        )}
      </div>

      <SheetRanks aberto={verRanks} fechar={() => setVerRanks(false)} />
    </div>
  )
}

function Selo({ cor, children, aoToque, rotulo }: {
  cor: string; children: React.ReactNode; aoToque?: () => void; rotulo?: string
}) {
  const classe = 'inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[12px] font-bold'
  const estilo = { color: cor, background: `color-mix(in srgb, ${cor} 14%, transparent)` }
  // quem pode tocar e um botao de verdade (teclado, leitor de tela), nao um span com onClick
  if (aoToque) {
    return (
      <button type="button" onClick={aoToque} aria-label={rotulo} className={`${classe} active:opacity-70`} style={estilo}>
        {children}
      </button>
    )
  }
  return <span className={classe} style={estilo}>{children}</span>
}

function Numero({ valor, rotulo, sufixo }: { valor: number | undefined; rotulo: string; sufixo?: string }) {
  return (
    <Card className="p-3 text-center">
      {valor == null
        ? <Esqueleto className="h-6 w-10 mx-auto" />
        : <p className="text-[22px] font-black leading-none tabular-nums">{n0(valor)}{sufixo && <span className="text-[13px] text-muted font-bold ml-0.5">{sufixo}</span>}</p>}
      <p className="texto-apoio text-muted mt-1.5 leading-tight">{rotulo}</p>
    </Card>
  )
}
