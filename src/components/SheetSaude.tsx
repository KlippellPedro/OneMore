import { useState } from 'react'
import { salvarPerfil } from '../db'
import { useRedefinirQuando } from '../lib/app/useRedefinirQuando'
import { restricoesDoPerfil } from '../lib/dieta/restricoes'
import { MARCADORES, PRESETS, type Marcador } from '../db/marcadores'
import { Card, Sheet, Chip, Switch, Input, Btn } from './ui'
import { useUI } from '../state/ui'
import type { Perfil as TPerfil } from '../db/types'
import { LIMITE_SODIO_OMS } from '../lib/dieta/nutricao'

/**
 * Recursos de saúde que têm efeito no diário, na dieta e nos filtros do catálogo.
 */

export function SheetSaude({ aberto, fechar, perfil }: { aberto: boolean; fechar: () => void; perfil: TPerfil }) {
  const { toast } = useUI()
  const tipo1 = perfil.diabetesTipo1 === true
  const tipo2 = perfil.diabetesTipo2 === true

  return (
    <Sheet aberto={aberto} fechar={fechar} titulo="Saúde">
      <h3 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">
        Acompanhamento de glicemia
      </h3>
      <Card className="p-4">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">Diabetes tipo 1</p>
              <p className="text-[12px] text-muted leading-relaxed mt-1">
                Ativa o diário de glicemia e insulina, além de destacar carboidratos na dieta.
              </p>
            </div>
            <Switch ligado={tipo1} rotulo="Diabetes tipo 1" onChange={async v => {
              await salvarPerfil({ diabetesTipo1: v, ...(v ? { diabetesTipo2: false } : {}) })
              toast(v ? 'Acompanhamento do tipo 1 ligado' : 'Desligado', 'ok')
            }} />
          </div>
          <div className="border-t border-line/50" />
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">Diabetes tipo 2</p>
              <p className="text-[12px] text-muted leading-relaxed mt-1">
                Ativa somente o diário de glicemia; a dieta não muda automaticamente.
              </p>
            </div>
            <Switch ligado={tipo2} rotulo="Diabetes tipo 2" onChange={async v => {
              await salvarPerfil({ diabetesTipo2: v, ...(v ? { diabetesTipo1: false } : {}) })
              toast(v ? 'Acompanhamento do tipo 2 ligado' : 'Desligado', 'ok')
            }} />
          </div>
        </div>
      </Card>

      {(tipo1 || tipo2) && (
        <>
          <Card className="p-3.5 mt-3 border-warn/30">
            <p className="text-[12px] text-txt/85 leading-relaxed">
              O diário registra os valores e mostra referências gerais. Frequência de medição,
              metas pessoais e qualquer dose devem seguir a orientação da sua equipe de saúde.
              O OneMore não calcula dose nem faz diagnóstico.
            </p>
          </Card>
        </>
      )}

      {tipo1 && (
        <>
          <Card className="p-4 mb-3">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-accent mb-2">
              O que o app faz
            </h3>
            <ul className="text-[12.5px] leading-relaxed text-txt/85 space-y-1.5">
              <li>Mostra o carboidrato de cada refeição antes do total de calorias.</li>
              <li>Oferece refeições com quantidades de carboidrato próximas para facilitar a comparação.</li>
              <li>Guarda glicemia, insulina informada e contexto, com histórico e gráfico.</li>
            </ul>
          </Card>

          <Card className="p-4 mb-3 border-warn/30">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-warn mb-2">
              O que o app não faz
            </h3>
            <p className="text-[12.5px] leading-relaxed text-txt/85">
              Não calcula dose de insulina, razão carboidrato/insulina nem fator de
              correção. As quantidades mostradas não substituem seu plano alimentar
              individual nem a orientação do endocrinologista e do nutricionista.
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
  const [referencia, setReferencia] = useState(String(perfil.metaSodio ?? LIMITE_SODIO_OMS))
  useRedefinirQuando([perfil.metaSodio], () => setReferencia(String(perfil.metaSodio ?? LIMITE_SODIO_OMS)))

  const valorReferencia = Number(referencia.replace(',', '.'))
  const referenciaValida = referencia.trim() !== '' && Number.isFinite(valorReferencia) && valorReferencia > 0

  async function salvarReferencia() {
    if (!referenciaValida) return toast('Confira o valor de referência', 'erro')
    await salvarPerfil({ metaSodio: valorReferencia })
    toast('Referência de sódio salva', 'ok')
  }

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
              Mostra o sódio informado no seu diário alimentar e compara com uma referência que você define.
            </p>
          </div>
          <Switch ligado={ligado} rotulo="Acompanhar sódio" onChange={async v => {
            await salvarPerfil({ hipertensao: v })
            toast(v ? 'Ligado' : 'Desligado', 'ok')
          }} />
        </div>
      </Card>

      {ligado && (
        <div className="space-y-3 mt-3">
          <Card className="p-4">
            <label className="block text-[12px] font-semibold text-muted mb-1.5" htmlFor="referencia-sodio">
              Referência diária usada pelo app (mg)
            </label>
            <div className="flex gap-2">
              <Input id="referencia-sodio" type="number" min="1" inputMode="numeric"
                value={referencia} onChange={e => setReferencia(e.target.value)} />
              <Btn size="sm" variant="primary" disabled={!referenciaValida}
                onClick={() => void salvarReferencia()}>Salvar</Btn>
            </div>
            <p className="text-[11px] text-muted leading-relaxed mt-2">
              O valor inicial de {LIMITE_SODIO_OMS.toLocaleString('pt-BR')} mg/dia é uma referência geral
              para adultos. Crianças e algumas condições podem exigir outro limite; use o valor indicado
              pela sua equipe de saúde.
            </p>
          </Card>
          <Card className="p-4 border-warn/30">
            <h3 className="text-[11px] font-bold uppercase tracking-widest text-warn mb-2">
              Limite dos dados
            </h3>
            <p className="text-[12.5px] leading-relaxed text-txt/85">
              Os valores do catálogo não incluem sal adicionado e podem não representar marcas ou
              receitas reais. O total é uma estimativa do que foi registrado; não mede pressão nem
              substitui orientação profissional.
            </p>
          </Card>
        </div>
      )}
    </>
  )
}

/**
 * Preferências e restrições alimentares aplicadas ao catálogo e aos planos.
 */
function Restricoes({ perfil }: { perfil: TPerfil }) {
  const { toast } = useUI()
  const atuais = restricoesDoPerfil(perfil)
  const grupos: { titulo: string; marcadores: Marcador[] }[] = [
    { titulo: 'Intolerâncias e cereais', marcadores: ['lactose', 'leite', 'gluten', 'trigo'] },
    { titulo: 'Alergias e alimentos', marcadores: ['peixe', 'crustaceos', 'ovo', 'amendoim', 'castanhas', 'gergelim', 'soja'] },
    { titulo: 'Escolhas alimentares', marcadores: ['carne'] },
  ]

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
        Preferências, alergias e intolerâncias
      </h3>
      <p className="text-[12.5px] text-muted leading-relaxed mb-3 px-1">
        Escolha um atalho ou marque os itens que você evita. O app passa a avisar quando
        aparecer no seu plano, marca no catálogo, para de sugerir na substituição
        e não usa no cardápio gerado. São filtros de catálogo, não diagnóstico.
      </p>

      <p className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2 px-1">
        Atalhos de alimentação
      </p>
      <div className="flex flex-wrap gap-1.5 mb-4 px-1">
        {PRESETS.map(p => (
          <Chip key={p.id}
            ativo={p.marcadores.every(m => atuais.includes(m as Marcador))}
            onClick={() => aplicarPreset(p.marcadores as Marcador[], p.nome)}>
            {p.nome}
          </Chip>
        ))}
      </div>

      {grupos.map(grupo => (
        <section key={grupo.titulo} className="mb-4">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2 px-1">
            {grupo.titulo}
          </h4>
          <div className="space-y-2">
            {grupo.marcadores.map(m => {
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
        </section>
      ))}

      <p className="text-[11px] text-muted leading-relaxed mt-3 px-1">
        O catálogo cobre apenas os itens e associações cadastrados. Ele não detecta ingredientes,
        contaminação cruzada ou todos os alergênicos e intolerâncias. Em caso de alergia, confira
        sempre o rótulo do produto; outras condições ainda não alteram as recomendações do app.
      </p>
    </>
  )
}
