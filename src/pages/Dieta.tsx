import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { db, hoje, diaMais, restaurarLinhas } from '../db'
import { textoDoDia } from '../lib/dietas'
import { compartilharTexto } from '../lib/arquivo'
import {
  usePerfil, useMapaAlimentos, usePlanos, useAguaDoDia, useGlicemiaDoDia, useRegistrosDoDia,
} from '../state/hooks'
import {
  totalDoDia, macrosDe, macrosDoRegistro, somaMacros, pendentesDoPlano, ZERO, type Macros, nomeMedida } from '../lib/nutricao'
import {
  registrarAlimento, removerRegistro, removerRefeicaoDoDia, checarMetasDoDia, addAgua, removerGlicemia,
} from '../lib/acoes'
import { SeletorAlimento, SheetQuantidade } from '../components/SeletorAlimento'
import { SheetSubstituir, type AlvoTroca } from '../components/Substituicoes'
import { SheetMetas } from '../components/SheetMetas'
import { Recebidos } from '../components/Recebidos'
import { SheetGlicemia, LinhaGlicemia } from '../components/Glicemia'
import { Icone } from '../components/Icone'
import { Titulo } from '../components/Cabecalho'
import { SegmentoDieta } from '../components/SegmentoDieta'
import { Card, Btn, Anel, Barra, Sheet, Confirmar } from '../components/ui'
import { useUI, vibrar } from '../state/ui'
import { n0, n1, nq, dataCurta, clamp, mesmoTexto, medidaPlural } from '../lib/format'
import type {
  Alimento, RegistroDieta, PlanoRefeicao, ItemRefeicao, MomentoGlicemia,
} from '../db/types'
import type { Substituto } from '../lib/substituicoes'
import { LIMITE_SODIO_OMS } from '../lib/nutricao'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/restricoes'
import type { Marcador } from '../db/marcadores'
import { useGestos } from '../lib/ponteiro'
import { temDiarioGlicemia } from '../lib/saude'

/**
 * De onde a troca partiu: de um item ja lancado no diario (troca substitui o
 * registro) ou de um item so planejado (troca lanca o substituto na refeicao).
 */
type ContextoTroca =
  | { tipo: 'registro'; registro: RegistroDieta }
  | { tipo: 'plano'; refeicao: string; item: ItemRefeicao }

export default function Dieta() {
  const g = useGestos()
  const { toast, celebrar } = useUI()
  const perfil = usePerfil()
  const mapa = useMapaAlimentos()
  const planos = usePlanos()
  const [data, setData] = useState(hoje())
  const registros = useRegistrosDoDia(data)
  const agua = useAguaDoDia(data)
  const glicemias = useGlicemiaDoDia(data)

  const [refeicaoAlvo, setRefeicaoAlvo] = useState<string | null>(null)
  /** Trava do "comi a refeicao": um toque, um lancamento. */
  const lancando = useRef(false)
  const [escolhido, setEscolhido] = useState<Alimento | null>(null)
  const [detalhe, setDetalhe] = useState<RegistroDieta | null>(null)
  const [desfazerAlvo, setDesfazerAlvo] = useState<string | null>(null)
  const [glicemia, setGlicemia] = useState<{ momento?: MomentoGlicemia; carbo?: number } | null>(null)
  const [apagarGli, setApagarGli] = useState<string | null>(null)
  const [editarMetas, setEditarMetas] = useState(false)
  const [troca, setTroca] = useState<{ ctx: ContextoTroca; alvo: AlvoTroca } | null>(null)
  const [confirmarTroca, setConfirmarTroca] = useState<{ ctx: ContextoTroca; sub: Substituto } | null>(null)

  const total = totalDoDia(registros, mapa)
  const itensSemSodio = registros.filter(r =>
    !(r.sodioInformado ?? (mapa.get(r.alimentoId)?.sodio != null)),
  ).length
  const restante = perfil.metaKcal - total.kcal
  const ehHoje = data === hoje()
  const diabetes = perfil.diabetesTipo1 === true
  const acompanhaGlicemia = temDiarioGlicemia(perfil)
  const evitar = restricoesDoPerfil(perfil)
  const hipertensao = perfil.hipertensao === true

  const nomesRefeicao = planos.length
    ? planos.map(p => p.nome)
    : ['Café da manhã', 'Almoço', 'Jantar', 'Lanches']

  /** Refeicao do plano ainda pendente mais proxima do horario atual - só pra destacar na lista. */
  const proximaNome = (() => {
    if (!ehHoje || !planos.length) return null
    const pendentes = planos.filter(p => p.itens.length > 0
      && pendentesDoPlano(p.itens, registros.filter(r => mesmoTexto(r.refeicao, p.nome))).length > 0)
    if (!pendentes.length) return null
    const agora = new Date()
    const minAgora = agora.getHours() * 60 + agora.getMinutes()
    const comDif = pendentes.map(p => {
      const [h, m] = p.horario.split(':').map(Number)
      return { p, diff: (h * 60 + m) - minAgora }
    })
    const futuras = comDif.filter(x => x.diff >= -60)
    const lista = futuras.length ? futuras : comDif
    lista.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff))
    return lista[0].p.nome
  })()

  async function adicionar(a: Alimento, qtd: number, medida: string) {
    if (!refeicaoAlvo) return
    vibrar()
    await registrarAlimento(data, refeicaoAlvo, a, qtd, medida)
    const ganhos = await checarMetasDoDia(data)
    if (ganhos.length) ganhos.forEach(celebrar)
    else toast(`${a.nome} adicionado`, 'ok')
    setRefeicaoAlvo(null)
  }

  async function comer(plano: PlanoRefeicao) {
    // dois toques no check antes de a tela redesenhar lancavam a refeicao em dobro
    if (lancando.current) return
    lancando.current = true
    try {
      // o que ja foi lancado (a troca de um item, por exemplo) nao entra de novo.
      // Le do banco, nao da tela: a lista da tela pode estar um toque atrasada
      const doDia = await db.dieta.where('data').equals(data).toArray()
      const faltam = pendentesDoPlano(plano.itens, doDia.filter(r => mesmoTexto(r.refeicao, plano.nome)))
      if (!faltam.length) return
      vibrar([20, 40, 20])
      for (const item of faltam) {
        const a = mapa.get(item.alimentoId)
        // as gramas do plano, nao as da medida aproximada - ver registrarAlimento
        if (a) await registrarAlimento(data, plano.nome, a, item.qtd, item.medida, undefined, item.gramas)
      }
      const ganhos = await checarMetasDoDia(data)
      if (ganhos.length) ganhos.forEach(celebrar)
      else toast(`${plano.nome} marcada como comida`, 'ok')
    } finally {
      lancando.current = false
    }
  }

  /** Lanca um item do plano sozinho - usado pelo "comi esse mesmo" da troca. */
  async function comerItem(refeicao: string, item: ItemRefeicao) {
    const a = mapa.get(item.alimentoId)
    if (!a) return
    vibrar()
    await registrarAlimento(data, refeicao, a, item.qtd, item.medida, undefined, item.gramas)
    const ganhos = await checarMetasDoDia(data)
    if (ganhos.length) ganhos.forEach(celebrar)
    else toast(`${a.nome} adicionado`, 'ok')
  }

  /** Efetiva a troca escolhida na sheet de equivalentes. */
  async function aplicarTroca(ctx: ContextoTroca, a: Alimento, qtd: number, medida: string) {
    const refeicao = ctx.tipo === 'registro' ? ctx.registro.refeicao : ctx.refeicao
    // o substituto herda o lugar do item do plano, senao ele continuaria pendente
    const noLugarDe = ctx.tipo === 'registro'
      ? ctx.registro.noLugarDe ?? ctx.registro.alimentoId
      : ctx.item.alimentoId
    if (ctx.tipo === 'registro') await removerRegistro(ctx.registro.id)
    await registrarAlimento(data, refeicao, a, qtd, medida, noLugarDe)
    const ganhos = await checarMetasDoDia(data)
    if (ganhos.length) ganhos.forEach(celebrar)
    else toast(`${a.nome} no lugar`, 'ok')
  }

  /** Abre os equivalentes de um item do plano ainda nao lancado. */
  function trocarDoPlano(refeicao: string, item: ItemRefeicao) {
    const a = mapa.get(item.alimentoId)
    if (!a) return
    setTroca({
      ctx: { tipo: 'plano', refeicao, item },
      alvo: { alimento: a, qtd: item.qtd, medida: item.medida, gramas: item.gramas },
    })
  }

  async function desfazer(nome: string) {
    const tirados = await removerRefeicaoDoDia(data, nome)
    setDesfazerAlvo(null)
    toast(`${nome} desfeita`, 'ok', undefined, tirados.length ? {
      rotulo: 'Desfazer', fazer: () => { restaurarLinhas('dieta', tirados) },
    } : undefined)
  }

  /** O dia em texto, pro nutricionista ou pra guardar. */
  async function compartilharDia() {
    const texto = textoDoDia({
      data: dataCurta(data),
      refeicoes: nomesRefeicao.map(nome => ({
        nome,
        itens: registros.filter(r => mesmoTexto(r.refeicao, nome)).map(r => {
          const a = mapa.get(r.alimentoId)
          const m = macrosDoRegistro(r, a)
          return { nome: r.alimentoNome ?? a?.nome ?? 'Alimento', qtd: r.qtd, medida: nomeMedida(a, r.medida, r.qtd), kcal: m.kcal, carb: m.carb }
        }),
      })),
      total,
      metaKcal: perfil.metaKcal,
      aguaMl: agua?.ml,
    })
    const r = await compartilharTexto(`Dieta - ${dataCurta(data)}`, texto)
    if (r === 'copiado') toast('Dia copiado', 'ok', 'Cole no WhatsApp ou onde quiser')
    else if (r === 'falhou') toast('Não deu pra compartilhar daqui', 'erro')
  }

  async function beberAgua(ml: number) {
    const g = await addAgua(ml, data); vibrar()
    if (g) return celebrar(g)
    toast(`+${ml} ml de água`, 'ok', undefined, {
      rotulo: 'Desfazer', fazer: () => { addAgua(-ml, data) },
    })
  }

  async function copiarOntem() {
    const ontem = diaMais(data, -1)
    const doDia = await db.dieta.where('data').equals(ontem).toArray()
    if (!doDia.length) return toast('Não há nada registrado ontem', 'erro')
    for (const r of doDia) {
      const a = mapa.get(r.alimentoId)
      // copia o que foi comido de fato, grama por grama
      if (a) await registrarAlimento(data, r.refeicao, a, r.qtd, r.medida, r.noLugarDe, r.gramas)
    }
    const ganhos = await checarMetasDoDia(data)
    ganhos.forEach(celebrar)
    toast(`${doDia.length} itens copiados de ontem`, 'ok')
  }

  return (
    <div>
      <Titulo titulo="Dieta" sub={dataCurta(data)}
        acao={
          <div className="flex items-center gap-1">
            {registros.length > 0 && (
              <button onClick={compartilharDia} aria-label="Compartilhar o dia"
                className="toque w-10 h-11 flex items-center justify-center text-muted active:text-accent">
                <Icone nome="compartilhar" tamanho={18} />
              </button>
            )}
            <Link to="/dieta/imprimir" aria-label="Abrir versão pra imprimir"
              className="h-11 px-2 flex items-center text-[12px] font-semibold text-muted">PDF</Link>
            <Link to="/dieta/plano"><Btn size="sm">Plano</Btn></Link>
          </div>
        } />
      <SegmentoDieta />

      <div className="px-4">
        <Recebidos tipo="dieta" />
        {/* No PC: as refeicoes (onde se mexe) na coluna larga, e o dia (navegacao, resumo,
            glicemia e agua) fixo ao lado. No celular e uma fila so, o dia primeiro. */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-6 xl:gap-x-8">
        <div className="lg:col-start-2 lg:row-start-1 lg:sticky lg:top-6 lg:self-start">
        {/* -------- navegacao de dia -------- */}
        <div className="flex items-center gap-2 mb-4">
          <button onClick={() => setData(d => diaMais(d, -1))} aria-label="Dia anterior"
            className="w-11 h-11 shrink-0 rounded-xl bg-surface-2 border border-line text-txt text-lg leading-none active:bg-line">
            ‹
          </button>
          <button onClick={() => setData(hoje())}
            className={`flex-1 h-11 rounded-xl text-[13px] font-semibold ${
              ehHoje ? 'bg-surface-2 text-muted' : 'bg-accent/15 text-accent'
            }`}>
            {ehHoje ? 'Hoje' : 'Voltar para hoje'}
          </button>
          <button onClick={() => setData(d => diaMais(d, 1))} disabled={data >= hoje()} aria-label="Próximo dia"
            className="w-11 h-11 shrink-0 rounded-xl bg-surface-2 border border-line text-txt text-lg leading-none active:bg-line disabled:opacity-40">
            ›
          </button>
        </div>

        {/* -------- resumo do dia -------- */}
        <Card className="p-4 mb-4">
          <div className="flex items-center gap-4 mb-4">
            <Anel valor={total.kcal / perfil.metaKcal} cor="var(--color-accent)" tamanho={86} espessura={8}>
              <span className="text-[19px] font-black leading-none">{n0(total.kcal)}</span>
              <span className="text-[9px] text-muted mt-0.5">kcal</span>
            </Anel>
            <div className="flex-1 min-w-0">
              <button onClick={() => setEditarMetas(true)} aria-label="Editar metas do dia"
                className="toque flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted font-semibold active:text-accent">
                Meta {n0(perfil.metaKcal)} kcal
                <Icone nome="lapis" tamanho={12} />
              </button>
              <p className={`text-[19px] font-black leading-tight mt-0.5 ${
                restante < -100 ? 'text-bad' : restante < 200 ? 'text-good' : 'text-txt'
              }`}>
                {restante >= 0 ? `${n0(restante)}` : `+${n0(-restante)}`}
                <span className="text-[12px] font-medium text-muted ml-1.5">
                  {restante >= 0 ? 'restantes' : 'acima'}
                </span>
              </p>
              {total.fibra > 0 && (
                <p className="text-[11.5px] text-muted mt-1">Fibra {n1(total.fibra)} g</p>
              )}
            </div>
          </div>

          {/* carboidrato primeiro: e o numero que voce usa pra dosar */}
          <button onClick={() => setEditarMetas(true)} className="w-full grid grid-cols-3 gap-3 text-left">
            <Macro nome="Carboidrato" atual={total.carb} meta={perfil.metaCarb} cor="var(--color-accent)" />
            <Macro nome="Proteína" atual={total.prot} meta={perfil.metaProt} cor="var(--color-good)" />
            <Macro nome="Gordura" atual={total.gord} meta={perfil.metaGord} cor="var(--color-warn)" />
          </button>

          {hipertensao && <LinhaSodio atual={total.sodio} meta={perfil.metaSodio ?? LIMITE_SODIO_OMS} itensSemDado={itensSemSodio} />}
          <button onClick={() => setEditarMetas(true)}
            className="w-full mt-3 pt-3 border-t border-line/50 flex items-center justify-center gap-1.5 text-[11.5px] font-semibold text-muted active:text-accent">
            <Icone nome="lapis" tamanho={13} />
            Editar metas do dia
          </button>
        </Card>

        {/* -------- glicemia -------- */}
        {acompanhaGlicemia && (
          <Card className="overflow-hidden mb-4">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-line/40">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold">Glicemia</p>
                <p className="text-[11px] text-muted">
                  {glicemias.length
                    ? `${glicemias.length} medic${glicemias.length === 1 ? 'ao' : 'oes'} - média ${
                        n0(glicemias.reduce((t, g) => t + g.valor, 0) / glicemias.length)} mg/dL`
                    : 'Nenhuma medição nesse dia'}
                </p>
              </div>
              {ehHoje && (
                <Btn size="sm" variant="primary" onClick={() => setGlicemia({})}>+ Medir</Btn>
              )}
            </div>
            {glicemias.slice(0, 4).map(g => (
              <LinhaGlicemia key={g.id} r={g} onClick={() => setApagarGli(g.id)} />
            ))}
            {glicemias.length > 4 && (
              <Link to="/diario"
                className="block text-center text-[12px] text-muted py-2.5 active:bg-surface-2">
                ver todas ({glicemias.length}) ›
              </Link>
            )}
          </Card>
        )}

        {/* -------- agua -------- */}
        <Card className="p-3.5 mb-4">
          <div className="flex items-center gap-3">
            <Icone nome="gota" tamanho={19} className="text-accent-2 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline justify-between mb-1.5">
                <span className="text-[13px] font-bold">{n1((agua?.ml ?? 0) / 1000)} L</span>
                <span className="text-[11px] text-muted">meta {n1(perfil.metaAgua / 1000)} L</span>
              </div>
              <Barra valor={(agua?.ml ?? 0) / perfil.metaAgua} cor="var(--color-accent-2)" altura={6} />
            </div>
            <Btn size="sm" onClick={() => beberAgua(250)}>+250</Btn>
          </div>
        </Card>
        </div>

        <div className="lg:col-start-1 lg:row-start-1 min-w-0">
        {/* -------- refeicoes -------- */}
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">
          Refeições do dia
        </h2>
        {nomesRefeicao.map(nome => {
          const itens = registros.filter(r => mesmoTexto(r.refeicao, nome))
          const plano = planos.find(p => mesmoTexto(p.nome, nome))
          return (
            <RefeicaoCard key={nome}
              nome={nome} plano={plano} itens={itens} mapa={mapa}
              comido={itens.length > 0} destaque={nome === proximaNome}
              registraGlicemia={acompanhaGlicemia} ehHoje={ehHoje} evitar={evitar}
              onComer={() => plano && comer(plano)}
              onDesfazer={() => setDesfazerAlvo(nome)}
              onAdicionar={() => setRefeicaoAlvo(nome)}
              onAbrirItem={setDetalhe}
              onTrocarItem={item => trocarDoPlano(nome, item)}
              onGlicemia={carbo => setGlicemia({ momento: 'antes-refeicao', carbo })}
            />
          )
        })}

        {registros.length === 0 && (
          <Btn className="w-full mb-4" onClick={copiarOntem}>Copiar tudo de ontem</Btn>
        )}

        <Card className="p-4 mb-3 mt-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-surface-2 flex items-center justify-center text-muted">
              <Icone nome="prancheta" tamanho={20} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[14px] font-bold">Lista de compras</p>
              <p className="text-[11.5px] text-muted mt-0.5 leading-relaxed">
                O que comprar pro seu cardápio, agrupado por corredor do mercado e já com
                a troca de cada item pro caso de não ter. Da pra escolher pra quantos dias
                e baixar em PDF.
              </p>
              <Link to="/dieta/compras/imprimir" className="inline-block mt-3">
                <Btn size="sm">Montar lista</Btn>
              </Link>
            </div>
          </div>
        </Card>

        <Link to="/alimentos" className="block text-center text-[12.5px] text-muted py-3">
          Gerenciar alimentos ›
        </Link>
        </div>
        </div>
      </div>

      {/* -------- sheets -------- */}
      <SeletorAlimento aberto={!!refeicaoAlvo && !escolhido} fechar={() => setRefeicaoAlvo(null)}
        titulo={refeicaoAlvo ?? ''} onEscolher={setEscolhido} />

      <SheetQuantidade alimento={escolhido} fechar={() => setEscolhido(null)}
        onConfirmar={(q, md) => { if (escolhido) adicionar(escolhido, q, md) }} />

      <SheetGlicemia aberto={!!glicemia} fechar={() => setGlicemia(null)}
        momentoInicial={glicemia?.momento} carboSugerido={glicemia?.carbo} />

      <SheetMetas aberto={editarMetas} fechar={() => setEditarMetas(false)} perfil={perfil} />

      <SheetSubstituir alvo={troca && !confirmarTroca ? troca.alvo : null}
        fechar={() => setTroca(null)} priorizarCarbo={diabetes}
        acaoTexto={troca?.ctx.tipo === 'plano'
          ? `${g.Toque} num equivalente pra lançar no lugar`
          : `${g.Toque} num equivalente pra trocar no diário`}
        manterTexto="Comi esse mesmo"
        onManter={troca?.ctx.tipo === 'plano'
          ? () => {
              const { refeicao, item } = troca.ctx as { refeicao: string; item: ItemRefeicao }
              comerItem(refeicao, item)
              setTroca(null)
            }
          : undefined}
        onEscolher={s => { if (troca) setConfirmarTroca({ ctx: troca.ctx, sub: s }) }} />

      {confirmarTroca && (
        <SheetQuantidade alimento={confirmarTroca.sub.alimento}
          qtdInicial={confirmarTroca.sub.qtd} medidaInicial={confirmarTroca.sub.medida}
          textoBotao={confirmarTroca.ctx.tipo === 'registro' ? 'Trocar' : 'Comi isso'}
          fechar={() => { setConfirmarTroca(null); setTroca(null) }}
          onConfirmar={(q, md) => {
            aplicarTroca(confirmarTroca.ctx, confirmarTroca.sub.alimento, q, md)
            setConfirmarTroca(null); setTroca(null)
          }} />
      )}

      <Sheet aberto={!!detalhe} fechar={() => setDetalhe(null)}
        titulo={detalhe ? (detalhe.alimentoNome ?? mapa.get(detalhe.alimentoId)?.nome ?? 'Item') : ''}>
        {detalhe && (
          <>
            <p className="text-[13px] text-muted mb-4">
              {nq(detalhe.qtd)} {medidaPlural(detalhe.medida, detalhe.qtd)} - {n0(detalhe.gramas)} g em {detalhe.refeicao}
            </p>
            <Btn variant="primary" className="w-full mb-2" onClick={() => {
              const a = mapa.get(detalhe.alimentoId)
              if (!a) return
              setTroca({
                ctx: { tipo: 'registro', registro: detalhe },
                alvo: { alimento: a, qtd: detalhe.qtd, medida: detalhe.medida, gramas: detalhe.gramas },
              })
              setDetalhe(null)
            }}>Trocar por um equivalente</Btn>
            <Btn variant="danger" className="w-full" onClick={async () => {
              const tirado = await removerRegistro(detalhe.id)
              setDetalhe(null)
              toast(`${detalhe.alimentoNome ?? mapa.get(detalhe.alimentoId)?.nome ?? 'Item'} saiu do diário`, 'ok', undefined, tirado && {
                rotulo: 'Desfazer', fazer: () => { restaurarLinhas('dieta', [tirado]) },
              })
            }}>Remover do diário</Btn>
          </>
        )}
      </Sheet>

      <Confirmar aberto={!!desfazerAlvo} perigo titulo="Desfazer essa refeição?"
        texto="Tudo que foi lançado nela hoje sai do diário."
        onNao={() => setDesfazerAlvo(null)}
        onSim={() => desfazerAlvo && desfazer(desfazerAlvo)} />

      <Confirmar aberto={!!apagarGli} perigo titulo="Apagar essa medição?"
        onNao={() => setApagarGli(null)}
        onSim={async () => {
          const tirada = apagarGli ? await removerGlicemia(apagarGli) : undefined
          setApagarGli(null)
          if (tirada) toast('Medição apagada', 'ok', undefined, {
            rotulo: 'Desfazer', fazer: () => { restaurarLinhas('glicemia', [tirada]) },
          })
        }} />
    </div>
  )
}

/**
 * Uma refeicao, sempre mostrando a mesma lista de alimentos - a do plano antes
 * de comer, a do que foi de fato lancado depois. So muda o estado (comido ou
 * nao), nunca a "forma" do cartao - e o que estava confuso antes.
 *
 * Quando a refeicao e comida em pedacos (trocando um item por um equivalente,
 * por exemplo), as duas listas aparecem juntas: o que ja entrou no diario e,
 * apagado, o que do plano ainda falta.
 */
function RefeicaoCard({ nome, plano, itens, mapa, comido, destaque, registraGlicemia, ehHoje, evitar, onComer, onDesfazer, onAdicionar, onAbrirItem, onTrocarItem, onGlicemia }: {
  nome: string
  plano?: PlanoRefeicao
  itens: RegistroDieta[]
  mapa: Map<string, Alimento>
  comido: boolean
  destaque: boolean
  registraGlicemia: boolean
  ehHoje: boolean
  /** O que a pessoa marcou pra evitar em Perfil > Saude. */
  evitar: Marcador[]
  onComer: () => void
  onDesfazer: () => void
  onAdicionar: () => void
  onAbrirItem: (r: RegistroDieta) => void
  onTrocarItem: (item: ItemRefeicao) => void
  onGlicemia: (carbo: number) => void
}) {
  const temPlano = !!plano?.itens.length
  const pendentes = pendentesDoPlano(plano?.itens ?? [], itens)

  type Linha = {
    key: string; alimentoId: string; qtd: number; medida: string; gramas: number
    registro: RegistroDieta | null
    item: ItemRefeicao | null
  }
  const linhas: Linha[] = [
    ...itens.map(r => ({
      key: r.id, alimentoId: r.alimentoId, qtd: r.qtd, medida: r.medida,
      gramas: r.gramas, registro: r, item: null,
    })),
    ...pendentes.map((it, i) => ({
      key: `p${i}-${it.alimentoId}`, alimentoId: it.alimentoId, qtd: it.qtd,
      medida: it.medida, gramas: it.gramas, registro: null, item: it,
    })),
  ]

  const macros: Macros = somaMacros(...linhas.map(l => {
    const a = mapa.get(l.alimentoId)
    if (l.registro) return macrosDoRegistro(l.registro, a)
    return a ? macrosDe(a, l.gramas) : ZERO
  }))

  const faltaComer = temPlano && pendentes.length > 0

  return (
    <Card className={`overflow-hidden mb-3 ${
      comido && !faltaComer ? 'border-good/35' : destaque ? 'border-accent/40' : ''
    }`}>
      <div className="flex items-center gap-3 px-3.5 py-3 border-b border-line/40">
        <button onClick={comido ? onDesfazer : (temPlano ? onComer : undefined)}
          disabled={!comido && !temPlano}
          aria-label={comido ? `Desfazer ${nome}` : `Marcar ${nome} como comida`}
          className={`toque w-9 h-9 shrink-0 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
            comido && !faltaComer ? 'bg-good border-good text-[#0a0714]'
              : comido ? 'border-good text-good'
              : temPlano ? 'border-accent text-accent/70 active:border-good active:text-good'
              : 'border-line text-muted/30'
          }`}>
          <Icone nome="check" tamanho={16} traco={2.6} />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[13.5px] font-bold truncate">{nome}</h2>
            {destaque && faltaComer && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-accent/15 text-accent">
                AGORA
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted truncate">
            {plano?.horario}{plano?.horario && linhas.length > 0 ? ' · ' : ''}
            {linhas.length > 0 && `${n0(macros.carb)} g carbo · ${n0(macros.kcal)} kcal`}
          </p>
        </div>

        {registraGlicemia && ehHoje && comido && (
          <button onClick={() => onGlicemia(macros.carb)} aria-label="Registrar glicemia dessa refeição"
            className="toque shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-muted active:text-accent active:bg-surface-2">
            <Icone nome="sangue" tamanho={17} />
          </button>
        )}
      </div>

      {linhas.length === 0 ? (
        <p className="px-3.5 py-4 text-[12.5px] text-muted text-center">
          Nada planejado pra essa refeição ainda.
        </p>
      ) : (
        linhas.map(l => {
          const a = mapa.get(l.alimentoId)
          const mm = l.registro
            ? macrosDoRegistro(l.registro, a)
            : a ? macrosDe(a, l.gramas) : ZERO
          const planejado = !l.registro
          return (
            <button key={l.key}
              onClick={() => l.registro ? onAbrirItem(l.registro) : l.item && onTrocarItem(l.item)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 last:border-0 text-left active:bg-surface-2 ${
                planejado ? 'opacity-70' : ''
              }`}>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium truncate">
                  {l.registro?.alimentoNome ?? a?.nome ?? 'Alimento removido'}
                </p>
                <p className="text-[10.5px] text-muted">
                  {nq(l.qtd)} {nomeMedida(a, l.medida, l.qtd)}
                  {l.medida !== 'g' && l.medida !== 'ml' ? ` (${n0(l.gramas)} g)` : ''}
                </p>
                <AvisoRestricao alimentoId={l.alimentoId} evitar={evitar} />
              </div>
              <div className="text-right shrink-0">
                <p className="text-[12.5px] font-bold text-accent tabular-nums">{n0(mm.carb)}g</p>
                <p className="text-[10px] text-muted tabular-nums">{n0(mm.kcal)} kcal</p>
              </div>
            </button>
          )
        })
      )}

      {faltaComer && (
        <button onClick={onComer}
          className="w-full h-11 text-[13.5px] font-bold text-good active:bg-good/10 border-t border-line/40">
          {comido ? 'Comi o resto da refeição' : 'Comi essa refeição'}
        </button>
      )}

      <div className="flex border-t border-line/40">
        <button onClick={onAdicionar}
          className="flex-1 h-10 text-[12.5px] font-semibold text-muted active:bg-surface-2">
          + Adicionar {comido || !temPlano ? '' : 'outra coisa'}
        </button>
        {comido && (
          <button onClick={onDesfazer}
            className="flex-1 h-10 text-[12.5px] font-semibold text-muted border-l border-line/40 active:bg-surface-2">
            Desfazer
          </button>
        )}
      </div>
    </Card>
  )
}

function Macro({ nome, atual, meta, cor }: { nome: string; atual: number; meta: number; cor: string }) {
  const falta = meta - atual
  return (
    <div>
      <span className="block text-[10.5px] text-muted font-semibold uppercase tracking-wide mb-1">
        {nome}
      </span>
      <p className="text-[16px] font-black leading-none tabular-nums">
        {n0(atual)}<span className="text-[10px] text-muted font-medium">/{n0(meta)}g</span>
      </p>
      <div className="my-1.5"><Barra valor={clamp(atual / meta, 0, 1.15)} cor={cor} altura={5} /></div>
      <p className={`text-[10px] font-medium ${falta < 0 ? 'text-bad' : 'text-muted'}`}>
        {falta >= 0 ? `faltam ${n0(falta)}g` : `${n0(-falta)}g acima`}
      </p>
    </div>
  )
}

/**
 * Selo de restricao numa linha do diario. Mesmo texto e mesma cor do plano
 * alimentar e do catalogo - o aviso tem que ser reconhecivel em qualquer tela.
 */
function AvisoRestricao({ alimentoId, evitar }: { alimentoId: string; evitar: Marcador[] }) {
  const bate = conflitos(alimentoId, evitar)
  if (!bate.length) return null
  return (
    <p className="text-[10px] font-semibold text-warn mt-0.5 flex items-center gap-1">
      <Icone nome="alerta" tamanho={10} />
      {textoConflito(bate)}
    </p>
  )
}

/**
 * Sodio do dia. So aparece pra quem ligou hipertensao em Perfil > Saude - pra
 * quem nao ligou, e mais um numero competindo com os tres que importam.
 *
 * O texto lembra do sal da panela de proposito: os valores do catalogo sao do
 * alimento sem sal adicionado, entao o total aqui e um piso, nao um retrato.
 */
function LinhaSodio({ atual, meta, itensSemDado }: { atual: number; meta: number; itensSemDado: number }) {
  const p = meta > 0 ? atual / meta : 0
  const passou = atual > meta
  return (
    <div className="mt-3 pt-3 border-t border-line/50">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Sódio</span>
        <span className={`text-[12px] font-bold tabular-nums ${passou ? 'text-bad' : 'text-txt'}`}>
          {n0(atual)}<span className="text-muted font-medium">/{n0(meta)} mg</span>
        </span>
      </div>
      <Barra valor={p} cor={passou ? 'var(--color-bad)' : 'var(--color-accent-2)'} altura={6} />
      <p className="text-[10.5px] text-muted leading-relaxed mt-1.5">
        {itensSemDado > 0 && (
          <>Total parcial: sódio não informado para {itensSemDado} {itensSemDado === 1 ? 'item' : 'itens'}. Confira o rótulo quando houver marca. </>
        )}
        Conta só o sódio dos alimentos. O sal que você poe na panela entra
        lancando "Sal de cozinha" - uma colher de cha rasa já passa de 1.900 mg.
      </p>
    </div>
  )
}
