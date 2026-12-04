import { salvarPerfil } from '../db'
import { restricoesDoPerfil } from '../lib/restricoes'
import { MARCADORES, PRESETS, type Marcador } from '../db/marcadores'
import { Card, Sheet, Chip, Switch } from './ui'
import { useUI } from '../state/ui'
import type { Perfil as TPerfil } from '../db/types'

/**
 * A janela de Saude: diabetes tipo 1, pressao alta (sodio) e o que a pessoa
 * evita comer. Morava dentro de pages/Perfil.tsx; saiu pra ser aberta de
 * Configuracoes. Nada mudou no que ela faz - so de onde e chamada.
 */

export function SheetSaude({ aberto, fechar, perfil }: { aberto: boolean; fechar: () => void; perfil: TPerfil }) {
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
