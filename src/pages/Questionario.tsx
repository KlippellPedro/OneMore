import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { getPerfil, hoje, PERFIL_PADRAO } from '../db'
import { aplicarQuestionario, pularQuestionario } from '../lib/onboarding/aplicarQuestionario'
import {
  dadosInvalidos, planejar, DIAS_DE_TREINO,
  type DiaADia, type Local, type Nivel, type Objetivo, type Respostas,
} from '../lib/onboarding/questionario'
import { PRESETS } from '../db/marcadores'
import { n0 } from '../lib/app/format'
import { Btn, Campo, Input, Chip } from '../components/ui'
import { Icone } from '../components/Icone'
import { useUI } from '../state/ui'

/**
 * O questionario da primeira abertura: quatro telas curtas e um resumo, no lugar
 * de um perfil pronto igual pra todo mundo. Roda fora do roteador, como a
 * Entrada. A conta de cada resposta fica em lib/onboarding/questionario.ts.
 *
 * "Pular" existe de proposito: ninguem fica preso numa tela de cadastro. Quem
 * pula ve o app em branco e um recado na Inicio pra montar depois.
 */

const OBJETIVOS: { id: Objetivo; titulo: string; texto: string }[] = [
  { id: 'cutting', titulo: 'Perder gordura', texto: 'Calorias um pouco abaixo do que você gasta, com muita proteína pra manter o músculo.' },
  { id: 'manutencao', titulo: 'Manter o peso', texto: 'Comer o que você gasta e treinar pra ficar mais forte e saudável.' },
  { id: 'bulking', titulo: 'Ganhar massa', texto: 'Calorias um pouco acima do que você gasta pra crescer com o treino.' },
]

const NIVEIS: { id: Nivel; titulo: string; texto: string }[] = [
  { id: 'iniciante', titulo: 'Estou começando', texto: 'Até uns 6 meses de treino de verdade' },
  { id: 'intermediario', titulo: 'Já treino', texto: 'De 6 meses a 2 anos, com regularidade' },
  { id: 'avancado', titulo: 'Treino há bastante tempo', texto: 'Mais de 2 anos, com carga progredindo' },
]

const DIAS_A_DIA: { id: DiaADia; titulo: string; texto: string }[] = [
  { id: 'parado', titulo: 'Mais parado', texto: 'Escritório, estudo, home office: passo a maior parte do dia sentado' },
  { id: 'moderado', titulo: 'Em movimento', texto: 'Fico em pé e ando bastante: comércio, aulas, casa com filhos' },
  { id: 'ativo', titulo: 'Bem ativo', texto: 'Trabalho braçal, muita caminhada ou outro esporte no meio da semana' },
]

const TITULOS = ['Sobre você', 'Seu objetivo', 'Seu treino', 'Seu dia a dia', 'Tudo pronto']
const ULTIMO = TITULOS.length - 1

/** Campo numerico digitado como texto: aceita virgula e deixa apagar tudo sem virar zero. */
const numero = (t: string) => Number(t.replace(',', '.'))

export default function Questionario({ pronto }: { pronto: () => void }) {
  const { toast } = useUI()
  const [passo, setPasso] = useState(0)
  const [ocupado, setOcupado] = useState(false)

  const [nome, setNome] = useState('')
  const [sexo, setSexo] = useState<'M' | 'F' | null>(null)
  const [idade, setIdade] = useState('')
  const [altura, setAltura] = useState('')
  const [peso, setPeso] = useState('')
  const [objetivo, setObjetivo] = useState<Objetivo | null>(null)
  const [local, setLocal] = useState<Local>('academia')
  const [dias, setDias] = useState<number | null>(null)
  const [nivel, setNivel] = useState<Nivel | null>(null)
  const [diaADia, setDiaADia] = useState<DiaADia | null>(null)
  const [restricoes, setRestricoes] = useState<string[]>([])

  const titulo = useRef<HTMLHeadingElement>(null)

  // o nome que veio do Google (ou de uma conta) ja esta no perfil: nao precisa digitar de novo
  useEffect(() => {
    let vivo = true
    getPerfil().then(p => { if (vivo && p.nome && p.nome !== PERFIL_PADRAO.nome) setNome(n => n || p.nome) })
    return () => { vivo = false }
  }, [])

  // leitor de tela e teclado: cada passo novo leva o foco pro titulo dele
  useEffect(() => { titulo.current?.focus() }, [passo])

  const medidas = { idade: numero(idade), alturaCm: numero(altura), pesoKg: numero(peso) }
  const erroMedidas = idade && altura && peso ? dadosInvalidos(medidas) : null

  const respostas: Respostas | null = useMemo(() => {
    if (!nome.trim() || !sexo || !objetivo || !diaADia || !nivel) return null
    if (local === 'academia' && !dias) return null
    const m = { idade: numero(idade), alturaCm: numero(altura), pesoKg: numero(peso) }
    if (dadosInvalidos(m)) return null
    return {
      nome, sexo, ...m, objetivo, local, nivel, diaADia, restricoes,
      // em casa o programa e fixo: o numero de dias nao entra na escolha
      dias: local === 'casa' ? 3 : dias!,
    }
  }, [nome, sexo, idade, altura, peso, objetivo, local, dias, nivel, diaADia, restricoes])

  const plano = useMemo(() => (respostas ? planejar(respostas, hoje()) : null), [respostas])

  const podeAvancar = [
    !!nome.trim() && !!sexo && !!idade && !!altura && !!peso && !dadosInvalidos(medidas),
    !!objetivo,
    !!nivel && (local === 'casa' || !!dias),
    !!diaADia,
    !!respostas,
  ][passo]

  function alternarRestricao(id: string) {
    setRestricoes(r => r.includes(id) ? r.filter(x => x !== id) : [...r, id])
  }

  async function concluir() {
    if (!respostas || !plano || ocupado) return
    setOcupado(true)
    try {
      await aplicarQuestionario(respostas)
      toast('Tudo pronto', 'ok', `Seu treino: ${plano.programa.nome}`)
      pronto()
    } catch (e) {
      console.error('[questionario] nao consegui montar o plano', e)
      toast('Não consegui montar seu plano', 'erro', 'Tente de novo. Se continuar, escolha Pular e monte pelo app.')
      setOcupado(false)
    }
  }

  function pular() {
    pularQuestionario()
    pronto()
  }

  return (
    <div className="min-h-full flex flex-col px-6 pt-8 pb-10 max-w-[480px] mx-auto">
      <div className="flex items-center justify-between mb-5 min-h-9">
        {passo > 0 ? (
          <button type="button" onClick={() => setPasso(p => p - 1)} disabled={ocupado}
            className="toque flex items-center gap-1 texto-apoio font-semibold text-muted active:text-accent">
            <Icone nome="chevron-direita" tamanho={16} className="rotate-180" /> Voltar
          </button>
        ) : <span />}
        {passo < ULTIMO && (
          <button type="button" onClick={pular}
            className="toque texto-apoio font-semibold text-muted active:text-accent">
            Pular por agora
          </button>
        )}
      </div>

      <div role="progressbar" aria-label="Progresso do questionário" aria-valuemin={1} aria-valuemax={TITULOS.length}
        aria-valuenow={passo + 1} className="flex gap-1.5 mb-6">
        {TITULOS.map((t, i) => (
          <span key={t} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= passo ? 'bg-accent' : 'bg-line'}`} />
        ))}
      </div>

      <h1 ref={titulo} tabIndex={-1} className="text-[26px] font-black leading-tight mb-1.5 outline-none">
        {TITULOS[passo]}
      </h1>
      <p className="texto-corpo text-muted mb-6">
        {[
          'Com isso o OneMore calcula suas metas. Fica só neste aparelho (e na sua conta, se você tiver uma).',
          'O que você quer do seu corpo agora? Dá pra mudar quando quiser.',
          'Escolho o programa de treino que combina com o que você consegue fazer.',
          'Fecha o cálculo de calorias e monta o cardápio do jeito que você come.',
          'Confira o que montei. Tudo isso dá pra ajustar depois.',
        ][passo]}
      </p>

      {passo === 0 && (
        <div>
          <Campo label="Como quer ser chamado?">
            <Input value={nome} onChange={e => setNome(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="Seu nome" />
          </Campo>
          <div role="radiogroup" aria-label="Sexo" className="mb-3.5">
            <span className="block text-[12px] font-medium text-muted mb-1.5">Sexo</span>
            <div className="flex gap-2">
              {([['M', 'Masculino'], ['F', 'Feminino']] as const).map(([id, rotulo]) => (
                <button key={id} type="button" role="radio" aria-checked={sexo === id} onClick={() => setSexo(id)}
                  className={`flex-1 h-11 rounded-xl border text-[14px] font-semibold transition-colors ${
                    sexo === id ? 'border-accent bg-accent/15 text-txt' : 'border-line bg-surface-2 text-muted'}`}>
                  {rotulo}
                </button>
              ))}
            </div>
            <span className="block text-[11px] text-muted/80 mt-1.5">Usado só no cálculo de calorias.</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Campo label="Idade">
              <Input value={idade} onChange={e => setIdade(e.target.value.replace(/\D/g, '').slice(0, 2))}
                inputMode="numeric" placeholder="anos" />
            </Campo>
            <Campo label="Altura">
              <Input value={altura} onChange={e => setAltura(e.target.value.replace(/\D/g, '').slice(0, 3))}
                inputMode="numeric" placeholder="cm" />
            </Campo>
            <Campo label="Peso">
              <Input value={peso} onChange={e => setPeso(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
                inputMode="decimal" placeholder="kg" />
            </Campo>
          </div>
          {erroMedidas && <p role="alert" className="texto-apoio text-bad -mt-1">{erroMedidas}</p>}
        </div>
      )}

      {passo === 1 && (
        <Opcoes rotulo="Objetivo" valor={objetivo} onChange={setObjetivo}
          opcoes={OBJETIVOS.map(o => ({ id: o.id, titulo: o.titulo, texto: o.texto }))} />
      )}

      {passo === 2 && (
        <div>
          <div role="radiogroup" aria-label="Onde você treina" className="flex gap-2 mb-5">
            {([['academia', 'Na academia', 'halter'], ['casa', 'Em casa', 'casa']] as const).map(([id, rotulo, icone]) => (
              <button key={id} type="button" role="radio" aria-checked={local === id} onClick={() => setLocal(id)}
                className={`flex-1 h-14 rounded-2xl border text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors ${
                  local === id ? 'border-accent bg-accent/15 text-txt' : 'border-line bg-surface-2 text-muted'}`}>
                <Icone nome={icone} tamanho={18} /> {rotulo}
              </button>
            ))}
          </div>

          {local === 'academia' && (
            <div className="mb-5">
              <p className="text-[12px] font-medium text-muted mb-2">Quantos dias por semana você consegue treinar?</p>
              <div role="radiogroup" aria-label="Dias de treino por semana" className="flex gap-2">
                {DIAS_DE_TREINO.map(d => (
                  <Chip key={d} ativo={dias === d} onClick={() => setDias(d)}>{d === 3 ? '2 a 3' : String(d)}</Chip>
                ))}
              </div>
            </div>
          )}
          {local === 'casa' && (
            <p className="texto-apoio text-muted mb-5 rounded-xl bg-surface-2/70 border border-line/70 p-3">
              Em casa, sem aparelhos, o OneMore monta 2 treinos de cardio e core por semana.
              Quando for treinar com carga, é só trocar o programa em Treino.
            </p>
          )}

          <p className="text-[12px] font-medium text-muted mb-2">Há quanto tempo você treina?</p>
          <Opcoes rotulo="Tempo de treino" valor={nivel} onChange={setNivel}
            opcoes={NIVEIS.map(n => ({ id: n.id, titulo: n.titulo, texto: n.texto }))} />
        </div>
      )}

      {passo === 3 && (
        <div>
          <Opcoes rotulo="Seu dia a dia fora do treino" valor={diaADia} onChange={setDiaADia}
            opcoes={DIAS_A_DIA.map(o => ({ id: o.id, titulo: o.titulo, texto: o.texto }))} />
          <p className="text-[12px] font-medium text-muted mt-6 mb-2">Você evita algum tipo de alimento? (opcional)</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map(p => (
              <Chip key={p.id} ativo={restricoes.includes(p.id)} onClick={() => alternarRestricao(p.id)}>{p.nome}</Chip>
            ))}
          </div>
        </div>
      )}

      {passo === ULTIMO && plano && (
        <div>
          <Bloco icone="prato" titulo="Sua meta por dia">
            <p className="text-[30px] font-black leading-none tabular-nums">
              {n0(plano.metas.kcal)} <span className="text-[14px] font-semibold text-muted">kcal</span>
            </p>
            <p className="texto-apoio text-muted mt-2">
              {n0(plano.metas.prot)} g de proteína · {n0(plano.metas.carb)} g de carboidrato · {n0(plano.metas.gord)} g de gordura
            </p>
            <p className="texto-apoio text-muted mt-1">E {(plano.perfil.metaAgua! / 1000).toLocaleString('pt-BR')} L de água.</p>
          </Bloco>
          <Bloco icone="halter" titulo="Seu treino">
            <p className="texto-corpo font-bold">{plano.programa.nome}</p>
            <p className="texto-apoio text-muted mt-1">
              {plano.programa.dias} dias por semana · {plano.programa.resumo}
            </p>
            {plano.aviso && <p className="texto-apoio text-warn mt-2">{plano.aviso}</p>}
          </Bloco>
          <Bloco icone="talheres" titulo="Sua dieta">
            <p className="texto-apoio text-muted">
              Monto um cardápio de 6 refeições em cima da sua meta
              {plano.restricoes.length ? ', sem o que você evita' : ''}. Você troca qualquer alimento quando quiser.
            </p>
          </Bloco>
          <p className="texto-apoio text-muted mt-1">
            As metas são um ponto de partida: acompanhe o peso por algumas semanas e ajuste em Configurações.
          </p>
        </div>
      )}

      <div className="mt-auto pt-8">
        {passo < ULTIMO ? (
          <Btn variant="primary" size="lg" className="w-full" disabled={!podeAvancar} onClick={() => setPasso(p => p + 1)}>
            Continuar
          </Btn>
        ) : (
          <Btn variant="primary" size="lg" className="w-full" disabled={!podeAvancar || ocupado} onClick={concluir}>
            {ocupado ? 'Montando...' : 'Começar'}
          </Btn>
        )}
      </div>
    </div>
  )
}

/** Lista de cartoes de escolha unica, no padrao ARIA de radiogroup. */
function Opcoes<T extends string>({ rotulo, valor, onChange, opcoes }: {
  rotulo: string
  valor: T | null
  onChange: (v: T) => void
  opcoes: { id: T; titulo: string; texto: string }[]
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="flex flex-col gap-2.5">
      {opcoes.map(o => {
        const ativo = valor === o.id
        return (
          <button key={o.id} type="button" role="radio" aria-checked={ativo} onClick={() => onChange(o.id)}
            className={`text-left rounded-2xl border p-4 transition-colors ${
              ativo ? 'border-accent bg-accent/12' : 'border-line bg-surface-2/70 active:bg-surface-2'}`}>
            <span className="flex items-center justify-between gap-3">
              <span className="texto-corpo font-bold">{o.titulo}</span>
              <span className={`w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center ${
                ativo ? 'border-accent bg-accent text-white' : 'border-line'}`}>
                {ativo && <Icone nome="check" tamanho={12} />}
              </span>
            </span>
            <span className="block texto-apoio text-muted mt-1">{o.texto}</span>
          </button>
        )
      })}
    </div>
  )
}

function Bloco({ icone, titulo, children }: { icone: string; titulo: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 mb-3">
      <div className="flex items-center gap-2 mb-2.5 text-accent-soft">
        <Icone nome={icone} tamanho={16} />
        <span className="text-[11px] font-bold uppercase tracking-widest">{titulo}</span>
      </div>
      {children}
    </div>
  )
}
