import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { useConta } from '../state/conta'
import {
  CHAVE_AVISO_CONTA, CHAVE_AVISO_INSTALAR, dispensadoAinda, dispensar, quandoDispensou, usoSuficienteParaConvidar,
} from '../lib/onboarding/convites'
import { CHAVE_QUESTIONARIO } from '../lib/onboarding/questionario'
import { refazerQuestionario } from '../lib/onboarding/aplicarQuestionario'
import { Card, Btn } from './ui'
import { Icone } from './Icone'
import { CardInstalar } from './Instalar'

/**
 * Os recados da Home: criar conta (pra quem usa sem) e instalar o app. Um de
 * cada vez - o da conta ganha, porque perder treino e pior que nao ter icone.
 * "Agora nao" cala por 30 dias; nada disso trava o uso.
 */
export function AvisosDaHome() {
  const { estado } = useConta()
  // fixo na montagem: Date.now() solto na renderizacao daria resultado instavel
  const [agora] = useState(() => Date.now())
  const [, redesenhar] = useState(0)

  // so conta quando for preciso: sem conta e depois de dispensado nao ha o que perguntar
  const semConta = estado === 'sem-conta'
  const calaConta = dispensadoAinda(quandoDispensou(CHAVE_AVISO_CONTA), agora)
  const uso = useLiveQuery(async () => {
    if (!semConta || calaConta) return null
    // contagem e o treino mais antigo pelo indice: nao precisa trazer o historico inteiro da Inicio so pra isto
    const treinos = await db.sessoes.where('concluida').equals(1).count()
    const primeiro = treinos ? await db.sessoes.orderBy('inicio').filter(s => s.concluida === 1).first() : undefined
    return { treinos, primeiroTreino: primeiro?.inicio ?? null }
  }, [semConta, calaConta])

  const convidarConta = !!uso && usoSuficienteParaConvidar({ ...uso, agora })

  // pulou o questionario e ainda esta sem treino e sem dieta: oferece montar agora
  const [pulou] = useState(() => localStorage.getItem(CHAVE_QUESTIONARIO) === 'pulado')
  const semPlano = useLiveQuery(
    async () => pulou && (await db.rotinas.count()) === 0 && (await db.planos.count()) === 0,
    [pulou],
  )

  if (semPlano) {
    return (
      <Card className="p-4 mb-4 border-accent/25">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl grad-accent flex items-center justify-center text-white">
            <Icone nome="alvo" tamanho={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="texto-corpo font-bold">Monte seu plano em 1 minuto</p>
            <p className="texto-apoio text-muted mt-1">
              Responda umas perguntas rápidas e o OneMore monta suas metas, o treino da semana e o cardápio.
            </p>
            <div className="mt-3">
              <Btn variant="primary" size="sm" onClick={() => { refazerQuestionario(); location.reload() }}>Começar</Btn>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  if (convidarConta) {
    return (
      <Card className="p-4 mb-4 border-accent/25">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 shrink-0 rounded-xl grad-accent flex items-center justify-center text-white">
            <Icone nome="nuvem" tamanho={20} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="texto-corpo font-bold">Seus treinos estão só neste aparelho</p>
            <p className="texto-apoio text-muted mt-1">Crie uma conta pra não perder nada se trocar de celular.</p>
            <div className="flex items-center gap-1 mt-3">
              <Link to="/conta"><Btn variant="primary" size="sm">Criar conta</Btn></Link>
              <Btn variant="ghost" size="sm" onClick={() => { dispensar(CHAVE_AVISO_CONTA); redesenhar(n => n + 1) }}>Agora não</Btn>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  if (dispensadoAinda(quandoDispensou(CHAVE_AVISO_INSTALAR), agora)) return null
  return (
    <CardInstalar className="mb-4"
      motivo="Abre em tela cheia, funciona offline na academia e recebe os lembretes com o app fechado."
      aoDispensar={() => { dispensar(CHAVE_AVISO_INSTALAR); redesenhar(n => n + 1) }} />
  )
}
