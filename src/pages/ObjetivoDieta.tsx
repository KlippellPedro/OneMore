import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { hoje, salvarPerfil } from '../db'
import { registrarCorpo, trocarPlano } from '../lib/acoes/acoes'
import { usePerfil, usePlanos, useMapaAlimentos } from '../state/hooks'
import { useUI } from '../state/ui'
import {
  metasDoObjetivo, previsao, alvoCoerente, avisoDoAlvo, ajustarPlanoAoObjetivo, RITMOS, KCAL_POR_KG,
  type Objetivo,
} from '../lib/dieta/objetivo'
import { macrosDosItens, somaMacros } from '../lib/dieta/nutricao'
import { Cabecalho } from '../components/Cabecalho'
import { Card, Btn, Campo, Input, Chip } from '../components/ui'
import { Icone } from '../components/Icone'
import { n0 } from '../lib/app/format'
import type { ItemRefeicao, Perfil } from '../db/types'

const OBJETIVOS: { v: Objetivo; nome: string; desc: string }[] = [
  { v: 'cutting', nome: 'Perder gordura', desc: 'Comer um pouco abaixo do que o corpo gasta' },
  { v: 'manutencao', nome: 'Manter', desc: 'Comer o que o corpo gasta' },
  { v: 'bulking', nome: 'Ganhar massa', desc: 'Comer um pouco acima, com treino pesado' },
]

const ATIVIDADES = [
  { v: 1.2, nome: 'Sedentário', desc: 'Trabalho parado, sem exercício' },
  { v: 1.375, nome: 'Leve', desc: 'Exercício 1 a 3x por semana' },
  { v: 1.55, nome: 'Moderado', desc: 'Trabalha sentado e treina 3 a 4x por semana' },
  { v: 1.725, nome: 'Intenso', desc: 'Exercício 6 a 7x por semana' },
  { v: 1.9, nome: 'Atleta', desc: 'Treino pesado 2x por dia' },
] as const

const vir = (v: string) => Number(v.replace(',', '.'))
const pt = (v: number, casas = 2) => v.toFixed(casas).replace('.', ',').replace(/,?0+$/, '')

/**
 * Assistente de objetivo: peso alvo, ritmo e a conta que sai disso (calorias, macros,
 * previsao). Nada e gravado ate "Aplicar", e tudo que muda tem Desfazer. A conta e uma
 * estimativa - a tela diz isso e mostra como foi feita.
 */
export default function ObjetivoDieta() {
  const nav = useNavigate()
  const { toast } = useUI()
  const perfil = usePerfil()
  const planos = usePlanos()
  const mapa = useMapaAlimentos()

  const [obj, setObj] = useState<Objetivo>(perfil.objetivo)
  const [peso, setPeso] = useState(String(perfil.pesoKg))
  const [alvoTxt, setAlvoTxt] = useState(String(
    perfil.pesoAlvo ?? (perfil.objetivo === 'cutting' ? Math.max(40, perfil.pesoKg - 5) : perfil.objetivo === 'bulking' ? perfil.pesoKg + 3 : perfil.pesoKg)))
  const [ritmo, setRitmo] = useState(perfil.ritmoKgSemana ?? 0)
  const [atividade, setAtividade] = useState<Perfil['atividade']>(perfil.atividade)
  const [ajustarPlano, setAjustarPlano] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const travado = useRef(false)

  const pesoKg = vir(peso) || perfil.pesoKg
  const pesoAlvo = vir(alvoTxt) || undefined
  const ritmos = obj === 'manutencao' ? [] : RITMOS[obj]
  // o ritmo escolhido precisa existir pro objetivo de agora; senao, o do meio
  const ritmoValido = obj === 'manutencao' ? 0
    : ritmos.some(r => r.kg === ritmo) ? ritmo : (ritmos[1] ?? ritmos[0]).kg

  const metas = metasDoObjetivo({
    sexo: perfil.sexo, pesoKg, alturaCm: perfil.alturaCm, nascimento: perfil.nascimento, idade: perfil.idade,
    atividade, objetivo: obj, pesoAlvo: obj === 'manutencao' ? undefined : pesoAlvo,
    ritmoKgSemana: ritmoValido, gastoMedido: perfil.gastoMedido,
  })

  const coerente = obj === 'manutencao' || !pesoAlvo || alvoCoerente(obj, pesoKg, pesoAlvo)
  const avisoAlvo = obj === 'cutting' && pesoAlvo ? avisoDoAlvo(pesoAlvo, perfil.alturaCm) : null
  const prev = obj === 'manutencao' || !coerente ? null
    : previsao({ pesoKg, pesoAlvo, ritmoKgSemana: metas.ritmoKgSemana })

  // o plano de hoje e o que ele passaria a ser
  const refeicoes = planos.map(p => ({
    nome: p.nome, horario: p.horario, itens: p.itens,
    ...(p.opcoes?.length ? { opcoes: p.opcoes } : {}), ...(p.modo ? { modo: p.modo } : {}),
  }))
  const planoAjustado = ajustarPlanoAoObjetivo(refeicoes, { kcal: metas.kcal, prot: metas.prot }, mapa)
  const totalDe = (rs: { itens: ItemRefeicao[] }[]) => somaMacros(...rs.map(r => macrosDosItens(r.itens, mapa)))
  const planoHoje = totalDe(refeicoes)
  const planoDepois = totalDe(planoAjustado)
  const temPlano = planos.some(p => p.itens.length > 0)
  const diabetes1 = perfil.diabetesTipo1 === true

  const ajusteDia = metas.ajuste
  const podeAplicar = coerente && pesoKg > 0 && !aplicando

  async function aplicar() {
    if (travado.current || !podeAplicar) return
    travado.current = true
    setAplicando(true)
    try {
      const antes: Partial<Perfil> = {
        objetivo: perfil.objetivo, atividade: perfil.atividade, metaKcal: perfil.metaKcal, metaProt: perfil.metaProt,
        metaCarb: perfil.metaCarb, metaGord: perfil.metaGord, metaAgua: perfil.metaAgua, pesoAlvo: perfil.pesoAlvo,
        ritmoKgSemana: perfil.ritmoKgSemana, objetivoDesde: perfil.objetivoDesde, pesoInicial: perfil.pesoInicial,
      }
      const novo = {
        objetivo: obj, atividade, metaKcal: metas.kcal, metaProt: metas.prot, metaCarb: metas.carb, metaGord: metas.gord,
        metaAgua: Math.round((pesoKg * 35) / 50) * 50,
        pesoAlvo: obj === 'manutencao' ? undefined : pesoAlvo,
        ritmoKgSemana: obj === 'manutencao' ? undefined : ritmoValido,
        objetivoDesde: hoje(), pesoInicial: pesoKg,
      }
      if (pesoKg !== perfil.pesoKg) await registrarCorpo(hoje(), { peso: pesoKg })
      await salvarPerfil(novo)

      let copia: Awaited<ReturnType<typeof trocarPlano>> = null
      if (ajustarPlano && temPlano && !diabetes1) {
        copia = await trocarPlano(planoAjustado, { nome: `Antes de ajustar ao objetivo (${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })})`, auto: 'objetivo' })
      }
      toast('Objetivo aplicado', 'ok', copia ? 'O plano anterior ficou em Minhas dietas' : undefined, {
        rotulo: 'Desfazer', fazer: async () => {
          await salvarPerfil(antes)
          if (copia) await trocarPlano(copia.refeicoes)
        },
      })
      nav('/dieta')
    } finally {
      travado.current = false
      setAplicando(false)
    }
  }

  return (
    <div>
      <Cabecalho titulo="Objetivo e ritmo" voltarPara="/dieta" sub="Peso alvo, ritmo e a conta das suas metas" />

      <div className="px-4 pb-10 pt-4 space-y-4 max-w-[620px] mx-auto">
        {/* 1. objetivo */}
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">1 · O que você quer</h2>
          <div className="space-y-1.5">
            {OBJETIVOS.map(o => (
              <button key={o.v} onClick={() => setObj(o.v)} aria-pressed={obj === o.v}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${
                  obj === o.v ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}>
                <div className="flex-1">
                  <p className="text-[13.5px] font-semibold">{o.nome}</p>
                  <p className="text-[11.5px] text-muted">{o.desc}</p>
                </div>
                {obj === o.v && <Icone nome="check" tamanho={17} traco={2.4} className="text-accent shrink-0" />}
              </button>
            ))}
          </div>
        </section>

        {/* 2. pesos */}
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">2 · Seu peso</h2>
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Peso hoje (kg)">
              <Input type="text" inputMode="decimal" value={peso} onChange={e => setPeso(e.target.value)} />
            </Campo>
            {obj !== 'manutencao' && (
              <Campo label="Peso alvo (kg)">
                <Input type="text" inputMode="decimal" value={alvoTxt} onChange={e => setAlvoTxt(e.target.value)} />
              </Campo>
            )}
          </div>
          {!coerente && (
            <p className="text-[12px] text-warn leading-relaxed px-1 -mt-1">
              {obj === 'cutting' ? 'Pra perder gordura, o peso alvo precisa ser menor que o de hoje.' : 'Pra ganhar massa, o peso alvo precisa ser maior que o de hoje.'}
            </p>
          )}
          {avisoAlvo && (
            <Card className="p-3 mt-2 border-warn/30">
              <p className="text-[12px] text-warn leading-relaxed">{avisoAlvo.texto}</p>
            </Card>
          )}
        </section>

        {/* 3. ritmo */}
        {obj !== 'manutencao' && (
          <section>
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">3 · Em que ritmo</h2>
            <div className="flex flex-wrap gap-2 mb-2">
              {ritmos.map(r => (
                <Chip key={r.kg} ativo={ritmoValido === r.kg} onClick={() => setRitmo(r.kg)}>
                  {r.rotulo} · {pt(r.kg)} kg/sem
                </Chip>
              ))}
            </div>
            <p className="text-[11.5px] text-muted leading-relaxed px-1">
              {obj === 'cutting'
                ? `Perder ${pt(ritmoValido)} kg por semana pede cerca de ${n0((ritmoValido * KCAL_POR_KG) / 7)} kcal por dia a menos. Ritmo devagar costuma ser o que dá pra manter e poupa músculo.`
                : `Ganhar ${pt(ritmoValido)} kg por semana pede cerca de ${n0((ritmoValido * KCAL_POR_KG) / 7)} kcal por dia a mais. Ganho devagar tem menos gordura junto.`}
            </p>
          </section>
        )}

        {/* 4. atividade */}
        <section>
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">
            {obj === 'manutencao' ? '3' : '4'} · Seu dia a dia
          </h2>
          <div className="space-y-1.5">
            {ATIVIDADES.map(a => (
              <button key={a.v} onClick={() => setAtividade(a.v)} aria-pressed={atividade === a.v}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left ${
                  atividade === a.v ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold">{a.nome}</p>
                  <p className="text-[11px] text-muted">{a.desc}</p>
                </div>
                {atividade === a.v && <Icone nome="check" tamanho={16} traco={2.4} className="text-accent shrink-0" />}
              </button>
            ))}
          </div>
        </section>

        {/* resultado */}
        <Card className="p-4" destaque>
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-1">Sua meta</p>
          <p className="text-[28px] font-black leading-none tabular-nums">
            {n0(metas.kcal)}<span className="text-[13px] text-muted font-medium"> kcal por dia</span>
          </p>
          <p className="text-[12px] text-muted mt-1.5">
            {metas.ajuste === 0 ? 'Igual ao seu gasto estimado'
              : `${n0(Math.abs(ajusteDia))} kcal ${ajusteDia < 0 ? 'abaixo' : 'acima'} do seu gasto estimado de ${n0(metas.gasto)}`}
          </p>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
            {([['carboidrato', metas.carb], ['proteína', metas.prot], ['gordura', metas.gord]] as const).map(([nome, v]) => (
              <div key={nome} className="rounded-xl bg-surface border border-line/60 py-2">
                <p className="text-[16px] font-bold tabular-nums">{n0(v)}<span className="text-[11px] text-muted font-medium"> g</span></p>
                <p className="text-[11px] text-muted uppercase tracking-wide">{nome}</p>
              </div>
            ))}
          </div>
          {prev && (
            <p className="text-[13px] mt-3">
              <b>{pt(Math.abs(pesoKg - (pesoAlvo ?? pesoKg)), 1)} kg</b> até o alvo: <b>{prev.texto}</b>
              <span className="block text-[11px] text-muted mt-0.5">
                É uma estimativa: o ritmo real varia, e a previsão se ajusta conforme você registra o peso.
              </span>
            </p>
          )}
          {metas.avisos.map(a => (
            <p key={a.tipo} className="text-[12px] text-warn leading-relaxed mt-2 flex gap-1.5">
              <Icone nome="alerta" tamanho={13} className="shrink-0 mt-0.5" />{a.texto}
            </p>
          ))}
          {metas.fonteGasto === 'medido' && (
            <p className="text-[11px] text-muted mt-2">Usando o gasto que o app mediu em você, no lugar da fórmula.</p>
          )}
        </Card>

        {/* plano alimentar */}
        {temPlano && (
          <Card className="p-4">
            <p className="text-[13.5px] font-bold mb-1">Ajustar o plano alimentar também?</p>
            {diabetes1 ? (
              <p className="text-[12px] text-muted leading-relaxed">
                Com diabetes tipo 1 o app não mexe sozinho no carboidrato das suas refeições. As metas
                são salvas e você revisa o plano com a sua equipe.
              </p>
            ) : (
              <>
                <p className="text-[12px] text-muted leading-relaxed mb-3">
                  Refaz só as porções de cada refeição pra o dia fechar na meta nova, com os mesmos alimentos
                  e as suas opções. O plano de agora fica guardado em Minhas dietas, e dá pra desfazer.
                </p>
                <button onClick={() => setAjustarPlano(v => !v)} aria-pressed={ajustarPlano}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${
                    ajustarPlano ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}>
                  <div className="flex-1">
                    <p className="text-[13px] font-semibold">Ajustar o plano</p>
                    <p className="text-[11.5px] text-muted tabular-nums">
                      {n0(planoHoje.kcal)} → ~{n0(planoDepois.kcal)} kcal · proteína {n0(planoHoje.prot)} → ~{n0(planoDepois.prot)} g
                    </p>
                  </div>
                  {ajustarPlano && <Icone nome="check" tamanho={17} traco={2.4} className="text-accent shrink-0" />}
                </button>
              </>
            )}
          </Card>
        )}

        <Btn variant="primary" size="lg" className="w-full" disabled={!podeAplicar} onClick={aplicar}>
          Aplicar essas metas
        </Btn>

        {/* como calculei */}
        <details className="rounded-2xl border border-line/70 bg-surface/60 p-4">
          <summary className="text-[13.5px] font-bold cursor-pointer">Entenda seus números</summary>
          <div className="text-[12px] text-muted leading-relaxed space-y-2 mt-3">
            <p>
              <b className="text-txt">Gasto:</b> sua taxa metabólica basal ({n0(metas.tmb)} kcal, pela fórmula de
              Mifflin-St Jeor, com peso, altura, idade e sexo) vezes o fator do seu dia a dia
              ({pt(atividade, 3)}) = {n0(metas.gasto)} kcal. É uma média de população: o seu pode ser 10% pra mais ou pra menos.
              Com o tempo o app compara o que você come com o seu peso e mostra o gasto real.
            </p>
            <p>
              <b className="text-txt">Meta:</b> 1 kg de gordura equivale a cerca de 7.700 kcal. Perder {pt(0.5)} kg por semana
              é ficar uns 550 kcal por dia abaixo do gasto. Arredondo de 50 em 50, e nunca sugiro menos que
              {' '}{n0(metas.piso)} kcal (o maior entre a sua taxa basal e 1.200 pra mulher / 1.500 pra homem).
            </p>
            <p>
              <b className="text-txt">Macros:</b> proteína {obj === 'cutting' ? '2,2' : '2,0'} g por kg (quem está muito
              acima do peso alvo conta sobre o alvo), gordura {obj === 'cutting' ? '0,8' : obj === 'bulking' ? '1,1' : '1,0'} g por kg
              (no mínimo 20% das calorias) e o carboidrato completa o resto. Fibra: 14 g a cada 1.000 kcal. Água: 35 ml por kg.
            </p>
            <p>
              <b className="text-txt">Cuidado:</b> isso é uma estimativa, não uma prescrição. Se você tem alguma condição de
              saúde, converse com sua equipe antes de mudar a alimentação. E se a comida estiver gerando ansiedade, vale
              conversar com um profissional de saúde.
            </p>
            <p className="pt-1">
              <Link to="/dieta/plano" className="text-accent font-semibold">Ver o plano alimentar ›</Link>
            </p>
          </div>
        </details>
      </div>
    </div>
  )
}
