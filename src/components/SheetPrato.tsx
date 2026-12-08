import { useState } from 'react'
import { db, uid } from '../db'
import type { Alimento, ComposicaoPrato } from '../db/types'
import { useMapaAlimentos } from '../state/hooks'
import { useUI } from '../state/ui'
import { calcularPrato, alimentoDoPrato } from '../lib/dieta/pratos'
import { n0, n1 } from '../lib/app/format'
import { Sheet, Btn, Input, Campo } from './ui'
import { Icone } from './Icone'
import { SeletorAlimento } from './SeletorAlimento'

/**
 * "+ Prato": junta ingredientes (e quantas gramas de cada) num alimento so - "Strogonoff da
 * minha mae", "Marmita de sempre". O resto do app ve um alimento comum. O peso da receita
 * pronta e opcional (quem pesa a panela) e as porcoes viram a medida "porcao".
 */

/** Fora do componente: o lint nao confunde com chamada no render. */
const agora = () => Date.now()

interface Linha { alimentoId: string; gramas: number }

export interface InicialDoPrato { nome: string; itens: Linha[] }

export function SheetPrato({ aberto, fechar, base, inicial, onSalvo }: {
  aberto: boolean
  fechar: () => void
  /** Editar um prato que ja existe. */
  base?: Alimento | null
  /** Montar a partir de um grupo ja lancado (o "Fora do plano" do dia). */
  inicial?: InicialDoPrato | null
  onSalvo: (nome: string) => void
}) {
  const { toast } = useUI()
  const mapa = useMapaAlimentos()
  const [nome, setNome] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [pronto, setPronto] = useState('')
  const [porcoes, setPorcoes] = useState('')
  const [escolher, setEscolher] = useState(false)
  const [chaveAberta, setChaveAberta] = useState<string | null>(null)

  // recarrega o formulario quando abre de novo ou muda o alvo (mesmo jeito do editor de alimento)
  const chave = aberto ? (base?.id ?? (inicial ? `ini:${inicial.nome}` : 'novo')) : null
  if (chave !== chaveAberta) {
    setChaveAberta(chave)
    if (chave) {
      const c = base?.composicao
      setNome(base?.nome ?? inicial?.nome ?? '')
      setLinhas(c?.itens ?? inicial?.itens ?? [])
      setPronto(c?.pesoPronto ? String(c.pesoPronto) : '')
      setPorcoes(c?.porcoes ? String(c.porcoes) : '')
    }
  }

  const comp: ComposicaoPrato = {
    itens: linhas,
    pesoPronto: Number(pronto) > 0 ? Number(pronto) : undefined,
    porcoes: Number(porcoes) >= 2 ? Math.round(Number(porcoes)) : undefined,
  }
  const calc = calcularPrato(comp, mapa)

  async function salvar() {
    const id = base?.id ?? 'usr_' + uid()
    const a = alimentoDoPrato({ id, nome, marca: base?.marca, favorito: base?.favorito }, comp, mapa)
    if (!nome.trim()) return toast('Dê um nome pro prato', 'erro')
    if (!a) return toast('Adicione pelo menos um ingrediente com gramas', 'erro')
    await db.alimentos.put({ ...a, atualizadoEm: agora() })
    onSalvo(a.nome)
    fechar()
  }

  return (
    <>
      <Sheet aberto={aberto && !escolher} fechar={fechar} titulo={base ? 'Editar prato' : 'Novo prato'} alto>
        <Campo label="Nome do prato">
          <Input value={nome} onChange={e => setNome(e.target.value)} maxLength={80} placeholder="Strogonoff da casa" autoFocus={!base && !inicial} />
        </Campo>

        <div className="flex items-center justify-between mb-2 mt-1">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Ingredientes</p>
          <button onClick={() => setEscolher(true)} className="toque text-[12px] font-semibold text-accent">+ Ingrediente</button>
        </div>
        <div className="space-y-2 mb-3">
          {linhas.map((l, i) => {
            const a = mapa.get(l.alimentoId)
            return (
              <div key={i} className="flex items-center gap-2">
                <p className="flex-1 min-w-0 text-[13px] truncate">{a?.nome ?? 'Alimento removido'}</p>
                <Input className="w-24" type="number" inputMode="decimal" min={0} value={l.gramas === 0 ? '' : l.gramas}
                  placeholder={a?.unidadeBase ?? 'g'} aria-label={`Quantidade de ${a?.nome ?? 'ingrediente'}`}
                  onChange={e => setLinhas(v => v.map((x, k) => (k === i ? { ...x, gramas: Number(e.target.value || 0) } : x)))} />
                <span className="text-[11px] text-muted w-4">{a?.unidadeBase ?? 'g'}</span>
                <button onClick={() => setLinhas(v => v.filter((_, k) => k !== i))} aria-label="Remover ingrediente"
                  className="w-10 h-10 shrink-0 flex items-center justify-center text-muted active:text-bad">
                  <Icone nome="lixeira" tamanho={16} />
                </button>
              </div>
            )
          })}
          {linhas.length === 0 && (
            <p className="text-[12px] text-muted/80 text-center py-3">Nenhum ingrediente ainda.</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Campo label="Peso pronto (g)" hint="Opcional: pese a panela. Cozinhar muda o peso.">
            <Input type="number" inputMode="decimal" min={0} value={pronto} placeholder="soma dos ingredientes"
              onChange={e => setPronto(e.target.value)} />
          </Campo>
          <Campo label="Porções" hint="Quantas porções a receita rende.">
            <Input type="number" inputMode="numeric" min={0} value={porcoes} placeholder="1"
              onChange={e => setPorcoes(e.target.value)} />
          </Campo>
        </div>

        {calc && (
          <div className="p-3 mb-4 rounded-xl bg-surface-2 text-[12px] leading-relaxed">
            <p className="font-semibold">
              {n0(calc.kcal)} kcal por 100 g · P {n1(calc.prot)} C {n1(calc.carb)} G {n1(calc.gord)}
            </p>
            <p className="text-muted">
              Receita toda: {n0(calc.total.kcal)} kcal em {n0(calc.pesoBase)} g
              {calc.porPorcao && ` · cada porção: ${n0(calc.porPorcao.gramas)} g, ${n0(calc.porPorcao.kcal)} kcal, ${n0(calc.porPorcao.carb)} g de carbo`}
            </p>
            {calc.faltando > 0 && <p className="text-warn">{calc.faltando} ingrediente(s) saíram do catálogo e ficaram fora da conta.</p>}
          </div>
        )}

        <Btn variant="primary" size="lg" className="w-full" onClick={() => { void salvar() }}>Salvar prato</Btn>
        <p className="text-[11px] text-muted text-center leading-relaxed mt-3">
          O prato vira um alimento seu: entra no plano e no diário como qualquer outro. É uma conta estimada com os
          ingredientes de hoje; se mudar um ingrediente depois, edite o prato pra recalcular.
        </p>
      </Sheet>

      <SeletorAlimento aberto={aberto && escolher} fechar={() => setEscolher(false)} titulo="Adicionar ingrediente"
        onEscolher={a => {
          if (a.id === base?.id) return toast('Um prato não pode ter ele mesmo como ingrediente', 'erro')
          setLinhas(v => [...v, { alimentoId: a.id, gramas: 100 }])
          setEscolher(false)
        }} />
    </>
  )
}
