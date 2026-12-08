import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { db, hoje, diaMais, restaurarLinhas, apagarLinhas, salvarPerfil } from '../db'
import { textoDoDia } from '../lib/dietas'
import { compartilharTexto } from '../lib/arquivo'
import {
  usePerfil, useMapaAlimentos, usePlanos, useAguaDoDia, useGlicemiaDoDia, useRegistrosDoDia, useMarcasDoDia,
} from '../state/hooks'
import {
  totalDoDia, macrosDe, macrosDoRegistro, macrosDosItens, somaMacros, ZERO, type Macros, nomeMedida, pendentesDoPlano } from '../lib/nutricao'
import {
  registrarAlimento, comerRefeicao, removerRegistro, removerRefeicaoDoDia, checarMetasDoDia, addAgua, removerGlicemia,
  marcarRefeicao, desmarcarRefeicao, desfazerLancamento, fecharDia, reabrirDia, copiarRefeicoes,
  type ResultadoLancamento, type DestinoLancamento,
} from '../lib/acoes'
import {
  marcaDaRefeicao, pendentesDaRefeicao, foraDasRefeicoes, agruparLancamentos, idDaMarca, ALIMENTO_RAPIDO,
  REFEICAO_EXTRA, formaDaRefeicao, OPCAO_PADRAO, pendentesDoDia as pendentesDe, proximaRefeicao,
  type GrupoDeLancamentos, type FormaDaRefeicao,
} from '../lib/opcoes'
import { SheetComiOutraCoisa, type TotalLancado } from '../components/SheetComiOutraCoisa'
import { CartaoImpacto, type DadosImpacto } from '../components/CartaoImpacto'
import { SheetOpcoes } from '../components/SheetOpcoes'
import { SheetFecharDia, type RefeicaoPendente } from '../components/SheetFecharDia'
import { CartaoSemana } from '../components/CartaoSemana'
import { CartaoCheckin } from '../components/CartaoCheckin'
import { SheetPrato, type InicialDoPrato } from '../components/SheetPrato'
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
  Alimento, RegistroDieta, PlanoRefeicao, ItemRefeicao, MomentoGlicemia, MarcaDieta, OpcaoRefeicao,
} from '../db/types'
import type { Substituto } from '../lib/substituicoes'
import { LIMITE_SODIO_OMS } from '../lib/nutricao'
import { restricoesDoPerfil, conflitos, textoConflito } from '../lib/restricoes'
import { previsao } from '../lib/objetivo'
import { marcaDoDia } from '../lib/semanaDieta'
import { proximoPasso, type PendenteDica } from '../lib/tendencia'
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
  const marcas = useMarcasDoDia(data)
  /** Ontem: de onde sai o "repetir de ontem" (o dia inteiro ou so uma refeicao). */
  const ontem = diaMais(data, -1)
  const registrosOntem = useRegistrosDoDia(ontem)

  /** "Comi outra coisa" aberto; `noLugar` quando veio do menu de uma refeicao. */
  const [outra, setOutra] = useState<{ noLugar: string | null } | null>(null)
  /** Menu "mais" de uma refeicao (pulei, comi outra coisa no lugar, voltar ao plano). */
  const [menuRefeicao, setMenuRefeicao] = useState<string | null>(null)
  const [grupoAberto, setGrupoAberto] = useState<GrupoDeLancamentos | null>(null)
  /** "Salvar como prato": o grupo do fora do plano vira um prato seu, pra lancar de uma vez da proxima. */
  const [pratoInicial, setPratoInicial] = useState<InicialDoPrato | null>(null)
  /** Sheet "Fechar o dia". Some enquanto outra sheet (outra coisa, opcoes) esta aberta por cima e volta depois. */
  const [fechando, setFechando] = useState(false)
  /** Refeicao cuja sheet de opcoes (padrao, minhas opcoes, sugestoes) esta aberta. */
  const [opcoesDe, setOpcoesDe] = useState<{ nome: string; rascunho?: ItemRefeicao[] } | null>(null)
  /** O ultimo "comi outra coisa": mostra o impacto no dia e na semana e deixa desfazer. */
  const [impacto, setImpacto] = useState<{
    r: ResultadoLancamento; destino: DestinoLancamento; dados: DadosImpacto
  } | null>(null)

  /**
   * O atalho do icone do app ("Comi outra coisa"), o botao da Inicio e os botoes do aviso de
   * refeicao abrem a Dieta com um pedido na URL:
   *   ?outra=1           abre o "Comi outra coisa";
   *   ?outra=<refeicao>  abre ele ja no lugar dessa refeicao;
   *   ?comer=<refeicao>  lanca a refeicao (a opcao do dia) e deixa desfazer;
   *   ?fechar=1          abre o "Fechar o dia" de hoje (o aviso da noite).
   * Atende uma vez e limpa o parametro: senao voltar pra Dieta repetiria o pedido. O ref
   * segura o StrictMode, que roda o efeito duas vezes em desenvolvimento.
   */
  const [params, setParams] = useSearchParams()
  const pedidoOutra = params.get('outra')
  const pedidoComer = params.get('comer')
  const pedidoFechar = params.get('fechar')
  const atendido = useRef(false)
  useEffect(() => {
    if (pedidoOutra === null) { atendido.current = false; return }
    if (atendido.current) return
    // o plano ainda carregando: com o nome de uma refeicao, espera pra saber qual e
    if (pedidoOutra !== '1' && !planos.length) return
    atendido.current = true
    // nome de refeicao so vale se ela existe no plano; senao abre sem lugar
    const plano = pedidoOutra === '1' ? undefined : planos.find(p => mesmoTexto(p.nome, pedidoOutra))
    setParams({}, { replace: true })
    // adiado um tique: abrir a sheet no meio do efeito refaria a tela duas vezes seguidas
    queueMicrotask(() => setOutra({ noLugar: plano?.nome ?? null }))
  }, [pedidoOutra, planos, setParams])

  const atendidoComer = useRef(false)
  const voltarPraHoje = useEffectEvent(() => queueMicrotask(() => setData(hoje())))
  const atenderComer = useEffectEvent((nome: string) => {
    setParams({}, { replace: true })
    const plano = planos.find(p => mesmoTexto(p.nome, nome))
    if (!plano) return toast('Não achei essa refeição no plano', 'erro')
    void comer(plano, true)
  })
  useEffect(() => {
    if (!pedidoComer) { atendidoComer.current = false; return }
    if (atendidoComer.current) return
    // o aviso e de hoje: se a tela estava num dia antigo, volta pra hoje e atende na proxima
    if (data !== hoje()) { voltarPraHoje(); return }
    // plano e alimentos ainda carregando (abriu pelo aviso com o app fechado)
    if (!planos.length || !mapa.size) return
    atendidoComer.current = true
    atenderComer(pedidoComer)
  }, [pedidoComer, data, planos.length, mapa.size])
  const atendidoFechar = useRef(false)
  const abrirFechar = useEffectEvent(() => {
    setParams({}, { replace: true })
    queueMicrotask(() => { setData(hoje()); setFechando(true) })
  })
  useEffect(() => {
    if (pedidoFechar === null) { atendidoFechar.current = false; return }
    if (atendidoFechar.current) return
    atendidoFechar.current = true
    abrirFechar()
  }, [pedidoFechar])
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

  /** O objetivo da pessoa em uma linha: pra onde vai, em que ritmo e quando chega (estimativa). */
  const resumoObjetivo = (() => {
    if (perfil.objetivo === 'manutencao' || !perfil.pesoAlvo || !perfil.ritmoKgSemana) return null
    const p = previsao({ pesoKg: perfil.pesoKg, pesoAlvo: perfil.pesoAlvo, ritmoKgSemana: perfil.ritmoKgSemana })
    const ritmo = String(perfil.ritmoKgSemana).replace('.', ',')
    return {
      titulo: `${perfil.objetivo === 'cutting' ? 'Perder' : 'Ganhar'} até ${String(perfil.pesoAlvo).replace('.', ',')} kg`,
      sub: p ? `${ritmo} kg por semana · ${p.texto}` : 'Você chegou no peso alvo',
    }
  })()

  const nomesRefeicao = planos.length
    ? planos.map(p => p.nome)
    : ['Café da manhã', 'Almoço', 'Jantar', 'Lanches']

  /** O que nao cai em cartao de refeicao nenhum: o fora do plano e o registro orfao (refeicao renomeada). */
  const foraDoPlano = foraDasRefeicoes(registros, nomesRefeicao)
  const gruposFora = agruparLancamentos(foraDoPlano)

  /** O que do plano ainda nao tem resposta hoje: nao foi comido e nao foi pulado nem trocado. */
  const pendentesDoDia = pendentesDe(planos, registros, marcas, data)
  const refeicoesPendentes: RefeicaoPendente[] = pendentesDoDia.map(({ plano, faltam }) => ({
    nome: plano.nome, horario: plano.horario, itens: faltam.length,
    kcal: macrosDosItens(faltam, mapa).kcal, temOpcoes: !!plano.opcoes?.length,
  }))
  const diaFechado = !!marcaDoDia(marcas, data)

  /** Uma dica por vez pro resto do dia (so hoje): some sozinha quando resolvida. */
  const dica = ehHoje && !diaFechado ? (() => {
    const agora = new Date()
    const pendentesDica: PendenteDica[] = pendentesDoDia.map(({ plano, faltam, forma }) => {
      const kcal = macrosDosItens(faltam, mapa).kcal
      const rico = faltam.map(i => mapa.get(i.alimentoId)).filter((a): a is Alimento => !!a && a.prot >= 15)
        .sort((a, b) => b.prot - a.prot)[0]
      const leve = (plano.opcoes ?? []).filter(o => o.id !== forma.opcao?.id)
        .map(o => ({ opcao: o.nome, economiaKcal: kcal - macrosDosItens(o.itens, mapa).kcal }))
        .sort((a, b) => b.economiaKcal - a.economiaKcal)[0]
      return {
        nome: plano.nome, kcal,
        proteina: rico ? { alimento: rico.nome, protPor100g: rico.prot } : undefined,
        maisLeve: leve && leve.economiaKcal > 0 ? leve : undefined,
      }
    })
    return proximoPasso({
      hora: agora.getHours() + agora.getMinutes() / 60, objetivo: perfil.objetivo, kcal: total.kcal, prot: total.prot,
      metaKcal: perfil.metaKcal, metaProt: perfil.metaProt, aguaMl: agua?.ml ?? 0, metaAguaMl: perfil.metaAgua,
      pendentes: pendentesDica,
    })
  })() : null
  /** Refeicoes que ontem teve e hoje ainda nao: nem comida, nem pulada, nem trocada. */
  const faltamDeOntem = [...new Set(registrosOntem.filter(r => !r.extra).map(r => r.refeicao))]
    // so refeicao que existe no plano de hoje: a de um plano antigo nao volta como orfa
    .filter(nome => nomesRefeicao.some(n => mesmoTexto(n, nome)))
    .filter(nome => !registros.some(r => mesmoTexto(r.refeicao, nome)) && !marcaDaRefeicao(marcas, nome))

  /** Refeicao do plano ainda pendente mais proxima do horario atual - so pra destacar na lista. */
  const proximaNome = ehHoje ? proximaRefeicao(pendentesDoDia.map(x => x.plano), new Date())?.nome ?? null : null

  /** Comer algo numa refeicao marcada como pulada desfaz a marca: ela deixou de ser pulada. */
  async function tirarPulada(refeicao: string) {
    const marca = await db.marcasDieta.get(idDaMarca(data, refeicao))
    if (marca?.estado === 'pulada') await desmarcarRefeicao(data, refeicao)
  }

  async function adicionar(a: Alimento, qtd: number, medida: string) {
    if (!refeicaoAlvo) return
    vibrar()
    await tirarPulada(refeicaoAlvo)
    await registrarAlimento(data, refeicaoAlvo, a, qtd, medida)
    const ganhos = await checarMetasDoDia(data)
    if (ganhos.length) ganhos.forEach(celebrar)
    else toast(`${a.nome} adicionado`, 'ok')
    setRefeicaoAlvo(null)
  }

  /**
   * "Comi essa refeicao" (o check do cartao, o botao do aviso): lanca o que falta na forma de
   * hoje. `aviso`: sempre mostra o toast com Desfazer, mesmo com festa de XP - quem tocou no
   * botao da notificacao nao viu o cartao e precisa de um jeito de voltar.
   */
  async function comer(plano: PlanoRefeicao, aviso = false) {
    // dois toques no check antes de a tela redesenhar lancavam a refeicao em dobro
    if (lancando.current) return
    lancando.current = true
    try {
      const { ids } = await comerRefeicao(plano, data, mapa)
      if (!ids.length) return aviso ? toast(`${plano.nome} já estava resolvida`, 'ok') : undefined
      vibrar([20, 40, 20])
      const ganhos = await checarMetasDoDia(data)
      ganhos.forEach(celebrar)
      if (!ganhos.length || aviso) {
        toast(`${plano.nome} marcada como comida`, 'ok', undefined, {
          rotulo: 'Desfazer', fazer: () => { void apagarLinhas('dieta', ids) },
        })
      }
    } finally {
      lancando.current = false
    }
  }

  /**
   * "Comi essa hoje" da sheet de opcoes: lanca uma forma da refeicao (o padrao, uma
   * opcao guardada ou uma sugestao). Vale o que a pessoa escolheu, nao o rodizio: o
   * lancamento leva o id da opcao e o cartao passa a mostrar ela.
   */
  async function comerForma(plano: PlanoRefeicao, itens: ItemRefeicao[], opcao: OpcaoRefeicao | null) {
    if (lancando.current) return
    lancando.current = true
    try {
      await tirarPulada(plano.nome)
      const doDia = await db.dieta.where('data').equals(data).toArray()
      const faltam = pendentesDoPlano(itens, doDia.filter(r => mesmoTexto(r.refeicao, plano.nome)))
      if (!faltam.length) return toast('Essa já está toda lançada', 'ok')
      vibrar([20, 40, 20])
      const marcaOpcao = { id: opcao?.id ?? OPCAO_PADRAO, nome: opcao?.nome }
      for (const item of faltam) {
        const a = mapa.get(item.alimentoId)
        if (a) await registrarAlimento(data, plano.nome, a, item.qtd, item.medida, undefined, item.gramas, marcaOpcao)
      }
      const ganhos = await checarMetasDoDia(data)
      if (ganhos.length) ganhos.forEach(celebrar)
      else toast(`${plano.nome}: ${opcao?.nome ?? 'o padrão'} anotado`, 'ok')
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
    // refeicao desfeita volta a ser plano puro: a marca (pulada, trocada) sai junto
    const marcaAntes = await desmarcarRefeicao(data, nome)
    setDesfazerAlvo(null)
    toast(`${nome} desfeita`, 'ok', undefined, tirados.length || marcaAntes ? {
      rotulo: 'Desfazer', fazer: () => {
        if (tirados.length) restaurarLinhas('dieta', tirados)
        if (marcaAntes) restaurarLinhas('marcasDieta', [marcaAntes])
      },
    } : undefined)
  }

  /** "Pulei essa refeicao": o plano dela some dos pendentes e o lembrete se cala. */
  async function pular(nome: string) {
    const antes = await marcarRefeicao(data, nome, 'pulada')
    setMenuRefeicao(null)
    toast(`Anotado: você pulou ${nome}`, 'ok', 'Não conta no que falta comer hoje', {
      rotulo: 'Desfazer', fazer: () => {
        if (antes) restaurarLinhas('marcasDieta', [antes])
        else desmarcarRefeicao(data, nome)
      },
    })
  }

  /** Volta a refeicao ao plano: tira a marca de pulada ou trocada. O que foi lancado fica. */
  async function voltarAoPlano(nome: string) {
    const antes = await desmarcarRefeicao(data, nome)
    setMenuRefeicao(null)
    if (!antes) return
    toast(`${nome} voltou pro plano`, 'ok', undefined, {
      rotulo: 'Desfazer', fazer: () => { restaurarLinhas('marcasDieta', [antes]) },
    })
  }

  /** Depois de lancar o que comeu fora do plano: avisa e deixa desfazer tudo de uma vez. */
  async function aoLancar(
    r: ResultadoLancamento, destino: DestinoLancamento, soma: TotalLancado, nome: string,
  ) {
    const ganhos = await checarMetasDoDia(data)
    ganhos.forEach(celebrar)
    // o cartao mostra a conta do dia e da semana e ja traz o Desfazer
    setImpacto({
      r, destino,
      dados: {
        nome, adicionado: { kcal: soma.kcal, carb: soma.carb },
        onde: destino.tipo === 'lugar' ? `no lugar de ${destino.refeicao}` : 'fora do plano',
      },
    })
  }

  async function desfazerDoImpacto() {
    if (!impacto) return
    const { r, destino } = impacto
    setImpacto(null)
    await desfazerLancamento(r, data, destino.tipo === 'lugar' ? destino.refeicao : undefined)
    toast('Lançamento desfeito', 'ok')
  }

  /** "Fechei o dia": diz que registrou tudo. Vale XP (uma vez, so hoje), mesmo acima da meta. */
  async function fecharODia() {
    const { antes, ganho } = await fecharDia(data, perfil.metaKcal)
    setFechando(false)
    // a oferta do aviso da noite aparece uma vez: quem fechou o dia ja a viu
    if (ofertaFechar) void salvarPerfil({ ofertaFecharVista: true })
    vibrar([20, 40, 20])
    if (ganho) celebrar(ganho)
    toast('Dia fechado', 'ok', ganho ? 'Dia registrado: tudo anotado' : undefined, {
      rotulo: 'Desfazer', fazer: () => {
        if (antes) restaurarLinhas('marcasDieta', [antes])
        else reabrirDia(data)
      },
    })
  }

  /** Oferece o aviso da noite uma vez, a quem ainda nao viu nem ligou. */
  const ofertaFechar = !perfil.ofertaFecharVista && !perfil.lembretes?.fechar?.ativo && !diaFechado

  async function reabrirODia() {
    const antes = await reabrirDia(data)
    setFechando(false)
    if (antes) toast('Dia reaberto', 'ok', undefined, { rotulo: 'Desfazer', fazer: () => { restaurarLinhas('marcasDieta', [antes]) } })
  }

  const linhaDoRegistro = (r: RegistroDieta) => {
    const a = mapa.get(r.alimentoId)
    const m = macrosDoRegistro(r, a)
    return { nome: r.alimentoNome ?? a?.nome ?? 'Alimento', qtd: r.qtd, medida: nomeMedida(a, r.medida, r.qtd), kcal: m.kcal, carb: m.carb }
  }

  /** O dia em texto, pro nutricionista ou pra guardar. */
  async function compartilharDia() {
    const texto = textoDoDia({
      data: dataCurta(data),
      refeicoes: [
        ...nomesRefeicao.map(nome => {
          const regs = registros.filter(r => mesmoTexto(r.refeicao, nome))
          const marca = marcaDaRefeicao(marcas, nome)
          return {
            nome,
            itens: regs.map(linhaDoRegistro),
            opcao: regs.find(r => r.opcaoNome)?.opcaoNome,
            estado: marca?.estado === 'pulada' || marca?.estado === 'trocada' ? marca.estado : undefined,
          }
        }),
        // o que nao caiu em refeicao nenhuma (fora do plano, refeicao renomeada) tambem conta nos totais
        ...(foraDoPlano.length ? [{ nome: REFEICAO_EXTRA, itens: foraDoPlano.map(linhaDoRegistro), fora: true }] : []),
      ],
      total,
      metaKcal: perfil.metaKcal,
      aguaMl: agua?.ml,
      fechado: diaFechado,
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

  /**
   * Repete de ontem: o dia inteiro, o que ainda falta, ou uma refeicao so (`so`). Copia o
   * que foi comido de fato, grama por grama, e deixa desfazer. O que foi fora do plano
   * ontem nao se repete sozinho: pra isso tem o "de sempre".
   */
  async function copiarDeOntem(so?: string[]) {
    const novos = await copiarRefeicoes(ontem, data, so, marcas.filter(m => m.alvo !== '_dia' && m.estado !== 'fechado').map(m => m.alvo))
    if (!novos.length) return toast('Não há nada de ontem pra copiar', 'erro')
    const ganhos = await checarMetasDoDia(data)
    ganhos.forEach(celebrar)
    toast(`${novos.length} ${novos.length === 1 ? 'item copiado' : 'itens copiados'} de ontem`, 'ok', undefined, {
      rotulo: 'Desfazer', fazer: () => { void apagarLinhas('dieta', novos.map(r => r.id)) },
    })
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

          {/* o objetivo: onde a pessoa esta indo e em quanto tempo, ou o convite pra definir */}
          <Link to="/dieta/objetivo"
            className="mt-3 pt-3 border-t border-line/50 flex items-center gap-2 text-[12px] active:text-accent">
            <Icone nome="alvo" tamanho={15} className="text-accent shrink-0" />
            <span className="flex-1 min-w-0 leading-snug">
              {resumoObjetivo
                ? <><b className="text-txt">{resumoObjetivo.titulo}</b><span className="block text-muted">{resumoObjetivo.sub}</span></>
                : <><b className="text-txt">Objetivo e ritmo</b><span className="block text-muted">Calcule sua meta pelo peso alvo</span></>}
            </span>
            <Icone nome="chevron-direita" tamanho={14} className="text-muted shrink-0" />
          </Link>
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
        {/* -------- check-in da semana e proximo passo -------- */}
        {ehHoje && <CartaoCheckin />}
        {dica && (
          <div className="flex items-center gap-3 p-3 mb-3 rounded-2xl bg-surface border border-line/60">
            <Icone nome="sino" tamanho={17} className="text-accent shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] uppercase tracking-wider text-muted font-semibold">Próximo passo</p>
              <p className="text-[12.5px] leading-snug mt-0.5">{dica.texto}</p>
            </div>
            {dica.acao && (
              <Btn size="sm" onClick={() => {
                if (dica.acao?.tipo === 'trocar') setOpcoesDe({ nome: dica.acao.refeicao })
                else if (dica.acao?.tipo === 'agua') void beberAgua(dica.acao.ml)
              }}>{dica.acao.rotulo}</Btn>
            )}
          </div>
        )}

        {/* -------- refeicoes -------- */}
        <h2 className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2 px-1">
          Refeições do dia
        </h2>

        {/* o botao que faltava: comer fora do plano e de verdade a maior parte dos dias */}
        <button onClick={() => setOutra({ noLugar: null })}
          className="w-full flex items-center gap-3 p-3.5 mb-3 rounded-2xl border border-accent/35 bg-accent/10 text-left active:bg-accent/20 transition-colors">
          <span className="w-10 h-10 shrink-0 rounded-xl bg-accent/20 text-accent flex items-center justify-center">
            <Icone nome="mais" tamanho={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-bold">Comi outra coisa</span>
            <span className="block text-[11.5px] text-muted leading-snug">
              Açaí, lanche, pizza, festa... o app soma e mostra quanto passou, sem cobrança.
            </span>
          </span>
        </button>

        {nomesRefeicao.map(nome => {
          const itens = registros.filter(r => mesmoTexto(r.refeicao, nome))
          const plano = planos.find(p => mesmoTexto(p.nome, nome))
          return (
            <RefeicaoCard key={nome}
              nome={nome} plano={plano} itens={itens} mapa={mapa}
              forma={plano ? formaDaRefeicao(plano, itens, data) : null}
              onOpcoes={() => setOpcoesDe({ nome })}
              marca={marcaDaRefeicao(marcas, nome)}
              comido={itens.length > 0} destaque={nome === proximaNome}
              registraGlicemia={acompanhaGlicemia} ehHoje={ehHoje} evitar={evitar}
              onComer={() => plano && comer(plano)}
              onDesfazer={() => setDesfazerAlvo(nome)}
              onAdicionar={() => setRefeicaoAlvo(nome)}
              onAbrirItem={setDetalhe}
              onTrocarItem={item => trocarDoPlano(nome, item)}
              onGlicemia={carbo => setGlicemia({ momento: 'antes-refeicao', carbo })}
              onMenu={() => setMenuRefeicao(nome)}
              onVoltarAoPlano={() => voltarAoPlano(nome)}
            />
          )
        })}

        {foraDoPlano.length > 0 && (
          <Card className="overflow-hidden mb-3 border-warn/30">
            <div className="px-3.5 py-3 border-b border-line/40">
              <h2 className="text-[13.5px] font-bold">Fora do plano</h2>
              <p className="text-[11px] text-muted">
                {n0(somaMacros(...foraDoPlano.map(r => macrosDoRegistro(r, mapa.get(r.alimentoId)))).kcal)} kcal
                · conta no total do dia
              </p>
            </div>
            {gruposFora.map(gr => {
              const kcal = somaMacros(...gr.registros.map(r => macrosDoRegistro(r, mapa.get(r.alimentoId)))).kcal
              const orfao = gr.registros.some(r => !r.extra && r.refeicao !== REFEICAO_EXTRA)
              return (
                <button key={gr.chave} onClick={() => setGrupoAberto(gr)}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 border-b border-line/40 last:border-0 text-left active:bg-surface-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium truncate">{gr.nome}</p>
                    <p className="text-[10.5px] text-muted truncate">
                      {gr.hora ? `${gr.hora} · ` : ''}
                      {orfao ? `era de "${gr.registros[0].refeicao}"` : gr.registros.length > 1 ? `${gr.registros.length} itens` : 'fora do plano'}
                    </p>
                  </div>
                  <p className="text-[12.5px] font-bold text-accent tabular-nums shrink-0">{n0(kcal)} kcal</p>
                </button>
              )
            })}
          </Card>
        )}

        {registros.length === 0 ? (
          <Btn className="w-full mb-4" onClick={() => copiarDeOntem(faltamDeOntem)}>Copiar tudo de ontem</Btn>
        ) : faltamDeOntem.length > 0 && (
          <Btn variant="ghost" className="w-full mb-3" onClick={() => copiarDeOntem(faltamDeOntem)}>
            Copiar de ontem o que falta ({faltamDeOntem.join(', ')})
          </Btn>
        )}

        {/* o fim do dia: resolver o que ficou pendente e dizer que anotou tudo */}
        {(registros.length > 0 || marcas.length > 0) && (
          diaFechado ? (
            <button onClick={() => setFechando(true)}
              className="w-full flex items-center gap-3 p-3.5 mb-3 rounded-2xl border border-good/35 bg-good/10 text-left active:bg-good/20">
              <span className="w-9 h-9 shrink-0 rounded-xl bg-good/20 text-good flex items-center justify-center">
                <Icone nome="check" tamanho={18} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] font-bold">Dia fechado</span>
                <span className="block text-[11.5px] text-muted">Tudo anotado. Toque pra rever ou reabrir.</span>
              </span>
            </button>
          ) : (
            <button onClick={() => setFechando(true)}
              className="w-full flex items-center gap-3 p-3.5 mb-3 rounded-2xl border border-line bg-surface text-left active:bg-surface-2">
              <span className="w-9 h-9 shrink-0 rounded-xl bg-surface-2 text-muted flex items-center justify-center">
                <Icone nome="lua" tamanho={18} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[13.5px] font-bold">Fechar o dia</span>
                <span className="block text-[11.5px] text-muted leading-snug">
                  {refeicoesPendentes.length > 0
                    ? `${refeicoesPendentes.length} ${refeicoesPendentes.length === 1 ? 'refeição sem resposta' : 'refeições sem resposta'}. Resolva e diga que anotou tudo.`
                    : 'Tudo resolvido. Diga que anotou tudo e o dia entra na semana.'}
                </span>
              </span>
            </button>
          )
        )}

        <CartaoSemana data={data} onEscolherDia={setData} />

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
              {detalhe.alimentoId === ALIMENTO_RAPIDO
                ? `${n0(macrosDoRegistro(detalhe).kcal)} kcal, lançado só com as calorias em ${detalhe.refeicao}`
                : `${nq(detalhe.qtd)} ${medidaPlural(detalhe.medida, detalhe.qtd)} - ${n0(detalhe.gramas)} g em ${detalhe.refeicao}`}
              {detalhe.hora ? ` às ${detalhe.hora}` : ''}
            </p>
            {/* so da pra trocar por equivalente o que existe no catalogo: "so as calorias" nao tem o que equivaler */}
            {mapa.get(detalhe.alimentoId) && (
              <Btn variant="primary" className="w-full mb-2" onClick={() => {
                const a = mapa.get(detalhe.alimentoId)
                if (!a) return
                setTroca({
                  ctx: { tipo: 'registro', registro: detalhe },
                  alvo: { alimento: a, qtd: detalhe.qtd, medida: detalhe.medida, gramas: detalhe.gramas },
                })
                setDetalhe(null)
              }}>Trocar por um equivalente</Btn>
            )}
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

      {(() => {
        const p = opcoesDe ? planos.find(x => mesmoTexto(x.nome, opcoesDe.nome)) ?? null : null
        const regs = p ? registros.filter(r => mesmoTexto(r.refeicao, p.nome)) : []
        return (
          <SheetOpcoes aberto={!!p} fechar={() => setOpcoesDe(null)} data={data} plano={p}
            rascunho={opcoesDe?.rascunho}
            forma={p ? formaDaRefeicao(p, regs, data) : null}
            onComer={(itens, opcao) => { if (p) { setOpcoesDe(null); void comerForma(p, itens, opcao) } }} />
        )
      })()}

      <SheetFecharDia aberto={fechando && !outra && !opcoesDe && !impacto} fechar={() => setFechando(false)}
        titulo={ehHoje ? 'Hoje' : dataCurta(data)} total={total.kcal} meta={perfil.metaKcal}
        pendentes={refeicoesPendentes} fechado={diaFechado}
        onComerPlano={nome => { const p = planos.find(x => mesmoTexto(x.nome, nome)); if (p) void comer(p) }}
        onOpcoes={nome => setOpcoesDe({ nome })}
        onOutraCoisa={nome => setOutra({ noLugar: nome })}
        onPular={nome => { void pular(nome) }}
        onAlgoAMais={() => setOutra({ noLugar: null })}
        onFechar={() => { void fecharODia() }} onReabrir={() => { void reabrirODia() }}
        ofertaAviso={ofertaFechar} onDispensarOferta={() => { void salvarPerfil({ ofertaFecharVista: true }) }} />

      <SheetComiOutraCoisa aberto={!!outra} fechar={() => setOutra(null)} data={data}
        refeicoes={planos.filter(p => p.itens.length > 0).map(p => p.nome)}
        noLugarInicial={outra?.noLugar} onLancado={(r, destino, total, nome) => aoLancar(r, destino, total, nome)} />

      <CartaoImpacto dados={impacto?.dados ?? null} data={data}
        fechar={() => setImpacto(null)} onDesfazer={desfazerDoImpacto} />

      {/* menu de uma refeicao: o que fazer quando o dia nao seguiu o plano */}
      <Sheet aberto={!!menuRefeicao} fechar={() => setMenuRefeicao(null)} titulo={menuRefeicao ?? ''}>
        {menuRefeicao && (() => {
          const marca = marcaDaRefeicao(marcas, menuRefeicao)
          return (
            <div className="space-y-2">
              {marca ? (
                <Btn variant="primary" className="w-full" onClick={() => voltarAoPlano(menuRefeicao)}>
                  Voltar essa refeição pro plano
                </Btn>
              ) : (
                <Btn className="w-full" onClick={() => pular(menuRefeicao)}>Pulei essa refeição</Btn>
              )}
              <Btn className="w-full" onClick={() => { setOutra({ noLugar: menuRefeicao }); setMenuRefeicao(null) }}>
                Comi outra coisa no lugar
              </Btn>
              {/* a refeicao de ontem, de uma vez: pra quem come igual de um dia pro outro */}
              {faltamDeOntem.some(n => mesmoTexto(n, menuRefeicao)) && (
                <Btn className="w-full" onClick={() => { void copiarDeOntem([menuRefeicao]); setMenuRefeicao(null) }}>
                  Repetir de ontem
                </Btn>
              )}
              {(() => {
                // o que ela comeu de verdade vira opcao da refeicao: um toque e nao precisa montar de novo
                const plano = planos.find(p => mesmoTexto(p.nome, menuRefeicao))
                const comidos = registros
                  .filter(r => mesmoTexto(r.refeicao, menuRefeicao) && !r.extra && r.alimentoId !== ALIMENTO_RAPIDO && mapa.has(r.alimentoId))
                  .map((r): ItemRefeicao => ({ alimentoId: r.alimentoId, qtd: r.qtd, medida: r.medida, gramas: r.gramas }))
                if (!plano || !comidos.length) return null
                return (
                  <Btn className="w-full" onClick={() => { setOpcoesDe({ nome: menuRefeicao, rascunho: comidos }); setMenuRefeicao(null) }}>
                    Salvar o que comi como opção
                  </Btn>
                )
              })()}
              <p className="text-[11.5px] text-muted leading-relaxed px-1 pt-1">
                {marca?.estado === 'pulada'
                  ? 'Pulada: o que estava planejado não aparece mais como falta, e o lembrete desta refeição se cala hoje.'
                  : marca?.estado === 'trocada'
                    ? 'Trocada: você comeu outra coisa no lugar. O plano dela fica de lado hoje, sem apagar nada.'
                    : 'Pulou ou trocou? Marque aqui e o app para de cobrar essa refeição hoje. O plano não muda.'}
              </p>
            </div>
          )
        })()}
      </Sheet>

      {/* um lancamento de "fora do plano": ver o que tinha e tirar do diario */}
      <Sheet aberto={!!grupoAberto} fechar={() => setGrupoAberto(null)} titulo={grupoAberto?.nome ?? ''}>
        {grupoAberto && (
          <>
            <div className="space-y-1.5 mb-4">
              {grupoAberto.registros.map(r => {
                const a = mapa.get(r.alimentoId)
                const m = macrosDoRegistro(r, a)
                return (
                  <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60">
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-medium truncate">{r.alimentoNome ?? a?.nome ?? 'Alimento'}</p>
                      <p className="text-[10.5px] text-muted">
                        {r.alimentoId === ALIMENTO_RAPIDO
                          ? 'só as calorias'
                          : `${nq(r.qtd)} ${nomeMedida(a, r.medida, r.qtd)}${r.gramas > 0 && r.medida !== 'g' && r.medida !== 'ml' ? ` (${n0(r.gramas)} g)` : ''}`}
                      </p>
                      <AvisoRestricao alimentoId={r.alimentoId} evitar={evitar} />
                    </div>
                    <p className="text-[12.5px] font-bold tabular-nums text-accent shrink-0">{n0(m.kcal)} kcal</p>
                  </div>
                )
              })}
            </div>
            {grupoAberto.registros.some(r => r.alimentoId !== ALIMENTO_RAPIDO && r.gramas > 0) && (
              <Btn className="w-full mb-2" onClick={() => {
                setPratoInicial({
                  nome: grupoAberto.nome,
                  itens: grupoAberto.registros.filter(r => r.alimentoId !== ALIMENTO_RAPIDO && r.gramas > 0)
                    .map(r => ({ alimentoId: r.alimentoId, gramas: r.gramas })),
                })
                setGrupoAberto(null)
              }}>Salvar como prato</Btn>
            )}
            <Btn variant="danger" className="w-full" onClick={async () => {
              const tirados = grupoAberto.registros
              await apagarLinhas('dieta', tirados.map(r => r.id))
              setGrupoAberto(null)
              toast(`${grupoAberto.nome} saiu do diário`, 'ok', undefined, {
                rotulo: 'Desfazer', fazer: () => { restaurarLinhas('dieta', tirados) },
              })
            }}>{grupoAberto.registros.length > 1 ? 'Remover tudo do diário' : 'Remover do diário'}</Btn>
          </>
        )}
      </Sheet>

      <SheetPrato aberto={!!pratoInicial} fechar={() => setPratoInicial(null)} inicial={pratoInicial}
        onSalvo={n => toast(`${n} salvo em Alimentos`, 'ok', 'Já dá pra lançar de uma vez, ou usar no plano')} />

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
function RefeicaoCard({ nome, plano, itens, mapa, forma, onOpcoes, marca, comido, destaque, registraGlicemia, ehHoje, evitar, onComer, onDesfazer, onAdicionar, onAbrirItem, onTrocarItem, onGlicemia, onMenu, onVoltarAoPlano }: {
  nome: string
  plano?: PlanoRefeicao
  itens: RegistroDieta[]
  mapa: Map<string, Alimento>
  /** A forma que vale hoje: o padrao, uma opcao do rodizio ou a que ela ja lancou. */
  forma: FormaDaRefeicao | null
  /** Abre as opcoes e sugestoes de troca da refeicao inteira. */
  onOpcoes: () => void
  /** O que a pessoa disse dessa refeicao hoje: pulada ou trocada por outra coisa. */
  marca?: MarcaDieta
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
  onMenu: () => void
  onVoltarAoPlano: () => void
}) {
  const temPlano = !!plano?.itens.length
  // pulada ou trocada: o plano dela ja foi resolvido, nada fica pendente
  const pendentes = pendentesDaRefeicao(forma ? forma.itens : plano?.itens ?? [], itens, marca)
  // o nome da forma de hoje: a opcao do rodizio, ou a que ela lancou (mesmo sem guardar)
  const nomeDaForma = (() => {
    if (!plano?.opcoes?.length) return null
    if (forma?.opcao) return forma.opcao.nome
    const ultimo = itens.reduce<RegistroDieta | null>((m, r) => (r.opcaoNome && (!m || r.ts >= m.ts) ? r : m), null)
    return ultimo?.opcaoNome ?? null
  })()
  const pulada = marca?.estado === 'pulada'
  const trocada = marca?.estado === 'trocada'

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

  // marcada mas sem nada lancado: o circulo vira o jeito de voltar ao plano
  const soMarcada = (pulada || trocada) && !comido

  return (
    <Card className={`overflow-hidden mb-3 ${
      soMarcada ? 'border-dashed opacity-80'
        : comido && !faltaComer ? 'border-good/35' : destaque ? 'border-accent/40' : ''
    }`}>
      <div className="flex items-center gap-3 px-3.5 py-3 border-b border-line/40">
        <button onClick={soMarcada ? onVoltarAoPlano : comido ? onDesfazer : (temPlano ? onComer : undefined)}
          disabled={!soMarcada && !comido && !temPlano}
          aria-label={soMarcada ? `Voltar ${nome} pro plano`
            : comido ? `Desfazer ${nome}` : `Marcar ${nome} como comida`}
          className={`toque w-9 h-9 shrink-0 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
            soMarcada ? 'border-muted/60 text-muted'
              : comido && !faltaComer ? 'bg-good border-good text-[#0a0714]'
              : comido ? 'border-good text-good'
              : temPlano ? 'border-accent text-accent/70 active:border-good active:text-good'
              : 'border-line text-muted/30'
          }`}>
          <Icone nome={soMarcada ? (pulada ? 'x' : 'trocar') : 'check'} tamanho={16} traco={2.6} />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[13.5px] font-bold truncate">
              {nome}{nomeDaForma && <span className="font-medium text-muted"> · {nomeDaForma}</span>}
            </h2>
            {destaque && faltaComer && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-accent/15 text-accent">
                AGORA
              </span>
            )}
            {(pulada || trocada) && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-surface-2 text-muted uppercase">
                {pulada ? 'Pulada' : 'Trocada'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted truncate">
            {plano?.horario}{plano?.horario && linhas.length > 0 ? ' · ' : ''}
            {linhas.length > 0 && `${n0(macros.carb)} g carbo · ${n0(macros.kcal)} kcal`}
            {pulada && linhas.length === 0 && ' · não conta no que falta hoje'}
          </p>
        </div>

        {registraGlicemia && ehHoje && comido && (
          <button onClick={() => onGlicemia(macros.carb)} aria-label="Registrar glicemia dessa refeição"
            className="toque shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-muted active:text-accent active:bg-surface-2">
            <Icone nome="sangue" tamanho={17} />
          </button>
        )}

        {temPlano && (
          <button onClick={onOpcoes} aria-label={`Trocar a refeição inteira: opções e sugestões de ${nome}`}
            className="toque shrink-0 w-9 h-9 rounded-lg flex items-center justify-center text-accent bg-accent/10 active:bg-accent/20">
            <Icone nome="trocar" tamanho={17} />
          </button>
        )}
      </div>

      {linhas.length === 0 ? (
        <p className="px-3.5 py-4 text-[12.5px] text-muted text-center">
          {pulada ? 'Você pulou essa refeição hoje.'
            : trocada ? 'Você comeu outra coisa no lugar.'
            : 'Nada planejado pra essa refeição ainda.'}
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
                  {l.alimentoId === ALIMENTO_RAPIDO
                    ? 'só as calorias'
                    : <>
                        {nq(l.qtd)} {nomeMedida(a, l.medida, l.qtd)}
                        {l.medida !== 'g' && l.medida !== 'ml' && l.gramas > 0 ? ` (${n0(l.gramas)} g)` : ''}
                      </>}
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
        <button onClick={onMenu} aria-label={`Mais opções de ${nome}: pular ou trocar`}
          className="toque w-12 h-10 shrink-0 text-[16px] font-bold leading-none text-muted border-l border-line/40 active:bg-surface-2">
          <span aria-hidden="true">⋯</span>
        </button>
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
