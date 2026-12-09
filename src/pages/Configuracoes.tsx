import { useState } from 'react'
import { usePerfil } from '../state/hooks'
import { temDiarioGlicemia } from '../lib/saude/saude'
import { restricoesDoPerfil } from '../lib/dieta/restricoes'
import { resumoTema } from '../lib/app/tema'
import { n0 } from '../lib/app/format'
import { useGestos } from '../lib/app/ponteiro'
import { CREDITO_IMAGENS } from '../db/imagensExercicios'
import { Cabecalho } from '../components/Cabecalho'
import { Grupo, ListaItem } from '../components/ListaItem'
import { SheetAparencia } from '../components/SheetAparencia'
import { SheetMetas } from '../components/SheetMetas'
import { SheetSaude } from '../components/SheetSaude'
import { CardInstalar } from '../components/Instalar'
import { Sheet } from '../components/ui'

type Janela = null | 'aparencia' | 'metas' | 'saude' | 'sobre'

/**
 * Configuracoes: tudo que se ajusta uma vez e some da frente. As janelas de
 * Aparencia, Metas e Saude continuam sendo janelas, so que abertas daqui em vez
 * de morar dentro do Perfil.
 */
export default function Configuracoes() {
  const g = useGestos()
  const perfil = usePerfil()
  const [aberta, setAberta] = useState<Janela>(null)
  const fechar = () => setAberta(null)

  const saude = [
    perfil.diabetesTipo1 && 'Diabetes tipo 1',
    perfil.diabetesTipo2 && 'Diabetes tipo 2',
    perfil.hipertensao && 'Sódio',
    restricoesDoPerfil(perfil).length > 0 && `${restricoesDoPerfil(perfil).length} restrições`,
  ].filter(Boolean) as string[]

  return (
    <div>
      <Cabecalho titulo="Configurações" />
      <div className="px-4 pt-4">
        <Grupo titulo="Preferências">
          <ListaItem icone="faisca" titulo="Aparência" sub={resumoTema(perfil.tema)} onClick={() => setAberta('aparencia')} />
          <ListaItem icone="sino" titulo="Lembretes e notificações"
            sub={temDiarioGlicemia(perfil)
              ? `Água, refeição, treino e glicemia no ${g.aparelho}`
              : `Água, refeição e treino no ${g.aparelho}`}
            to="/lembretes" />
        </Grupo>

        <Grupo titulo="Saúde e dieta">
          <ListaItem icone="alvo" titulo="Metas de dieta"
            sub={`${n0(perfil.metaKcal)} kcal · P ${n0(perfil.metaProt)} C ${n0(perfil.metaCarb)} G ${n0(perfil.metaGord)}`}
            onClick={() => setAberta('metas')} />
          <ListaItem icone="coracao" titulo="Saúde"
            sub={saude.length ? saude.join(' · ') : 'Diabetes, sódio e filtros alimentares'}
            onClick={() => setAberta('saude')} />
        </Grupo>

        <Grupo titulo="Social">
          <ListaItem icone="pessoas" titulo="Privacidade no social"
            sub="O que seus amigos veem: online, treino ao vivo e foto" to="/configuracoes/privacidade-social" />
        </Grupo>

        <Grupo titulo="Dados">
          <ListaItem icone="nuvem" titulo="Seus dados" sub="Exportar, importar e apagar" to="/configuracoes/dados" />
          <ListaItem icone="cadeado" titulo="Política de privacidade" sub="O que o app guarda e seus direitos" to="/privacidade" />
        </Grupo>

        <CardInstalar className="mb-5"
          motivo="Abre em tela cheia, funciona offline na academia e recebe os lembretes com o app fechado." />

        <Grupo titulo="App">
          <ListaItem icone="info" titulo="Sobre o OneMore" sub="Versão e créditos" onClick={() => setAberta('sobre')} />
        </Grupo>
      </div>

      <SheetAparencia aberto={aberta === 'aparencia'} fechar={fechar} perfil={perfil} />
      <SheetMetas aberto={aberta === 'metas'} fechar={fechar} perfil={perfil} />
      <SheetSaude aberto={aberta === 'saude'} fechar={fechar} perfil={perfil} />
      <SheetSobre aberto={aberta === 'sobre'} fechar={fechar} />
    </div>
  )
}

function SheetSobre({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  // com a hora: dois deploys no mesmo dia precisam ser distinguíveis (é como a pessoa confere
  // que o app já pegou a versão nova)
  const versao = new Date(__COMPILADO_EM__).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  const link = 'underline inline-block py-1'
  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Sobre o OneMore">
      <p className="texto-corpo font-bold">OneMore</p>
      <p className="texto-apoio text-muted mb-4">Versão de {versao}</p>

      <p className="texto-corpo text-muted mb-4">
        Seus dados ficam no seu aparelho. Com conta, uma cópia fica guardada na nuvem pra você usar o mesmo perfil no celular e no PC.
      </p>

      <h3 className="texto-mini text-muted mb-1.5">Créditos</h3>
      <p className="texto-apoio text-muted leading-relaxed pb-2">
        Ilustrações de execução por{' '}
        <a href={CREDITO_IMAGENS.autorUrl} target="_blank" rel="noreferrer" className={link}>{CREDITO_IMAGENS.autor}</a>{' '}
        a partir do{' '}
        <a href={CREDITO_IMAGENS.fonteUrl} target="_blank" rel="noreferrer" className={link}>{CREDITO_IMAGENS.fonte}</a>
        , sob{' '}
        <a href={CREDITO_IMAGENS.licencaUrl} target="_blank" rel="noreferrer" className={link}>{CREDITO_IMAGENS.licenca}</a>.
      </p>
    </Sheet>
  )
}
