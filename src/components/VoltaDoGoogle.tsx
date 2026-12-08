import { useEffect, useRef, useState } from 'react'
import { usuarioAtual, donoDosDados } from '../lib/sync/sync'
import { perfilDoGoogle } from '../lib/sync/google'
import { decidirPreenchimento, blobDeDataUrl, type RetornoGoogle } from '../lib/sync/googleRetorno'
import { getPerfil, salvarPerfil, PERFIL_PADRAO } from '../db'
import { prepararFoto } from '../lib/app/imagem'
import { TelaContaDiferente } from '../pages/Entrada'
import { useUI } from '../state/ui'

/**
 * O app acabou de voltar do Google (`/?entrou=google`). Antes de abrir o app:
 *
 *  1. confere de quem sao os dados DESTE aparelho (a mesma pergunta do login por
 *     e-mail): se forem de outra conta, a pessoa escolhe antes de qualquer
 *     sincronizacao - senao a primeira rodada levaria treino, dieta e glicemia
 *     de outra pessoa pra dentro desta conta;
 *  2. preenche o perfil com o que vem do Google (nome e foto), so no que a
 *     pessoa ainda nao tem.
 */
export function VoltaDoGoogle({ retorno, pronto, falhou }: {
  retorno: Extract<RetornoGoogle, { tipo: 'entrou' }>
  /** Pode abrir o app. */
  pronto: () => void
  /** O servidor mandou voltar, mas nao ha sessao neste aparelho. */
  falhou: () => void
}) {
  const { toast } = useUI()
  const [conflito, setConflito] = useState<{ dono: string; conta: string } | null>(null)
  const rodou = useRef(false)

  async function concluir(email: string, preencher = true) {
    if (preencher) await preencherPerfil().catch(e => console.error('[google] nao consegui preencher o perfil', e))
    if (retorno.senhaRemovida) {
      toast('Conta ligada ao Google', 'ok', 'Por segurança a senha antiga foi removida. Crie outra em Conta e segurança, se quiser.')
    } else if (retorno.nova) {
      toast('Conta criada com o Google', 'ok')
    } else {
      toast('Você entrou', 'ok', email)
    }
    pronto()
  }

  useEffect(() => {
    if (rodou.current) return
    rodou.current = true
    usuarioAtual().then(u => {
      if (!u) throw new Error('sem sessao')
      const dono = donoDosDados()
      if (dono && dono !== u.email) setConflito({ dono, conta: u.email })
      else return concluir(u.email)
    }).catch(() => {
      const iphoneInstalado = (navigator as Navigator & { standalone?: boolean }).standalone === true
      toast('Não consegui entrar', 'erro',
        iphoneInstalado ? 'No iPhone, entre uma vez pelo Safari e depois abra o app.' : 'Tente de novo, ou use e-mail e senha.')
      falhou()
    })
    // roda uma vez: a volta do Google e um acontecimento, nao um estado
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (conflito) {
    return (
      <TelaContaDiferente dono={conflito.dono} conta={conflito.conta}
        pronto={escolha => { void concluir(conflito.conta, escolha !== 'limpo') }}
        aoSair={falhou} />
    )
  }
  return (
    <div role="status" className="min-h-full flex flex-col items-center justify-center gap-4">
      <div className="w-10 h-10 rounded-full border-2 border-line border-t-accent animate-spin" />
      <p className="texto-corpo text-muted">Entrando com o Google…</p>
    </div>
  )
}

/** Busca nome e foto do Google (uma vez) e completa o perfil, sem sobrescrever o que a pessoa ja tem. */
async function preencherPerfil() {
  const g = await perfilDoGoogle()
  if (!g) return
  const atual = await getPerfil()
  const decisao = decidirPreenchimento(atual, g, PERFIL_PADRAO.nome)
  const patch: Parameters<typeof salvarPerfil>[0] = {}
  if (decisao.nome) patch.nome = decisao.nome
  if (decisao.usarFoto && g.foto) {
    const blob = blobDeDataUrl(g.foto)
    if (blob) {
      const { foto, fotoMini } = await prepararFoto(blob)
      patch.foto = foto
      patch.fotoMini = fotoMini
    }
  }
  if (Object.keys(patch).length) await salvarPerfil(patch)
}
