import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../db'
import { useExercicios } from '../state/hooks'
import { GRUPOS, corGrupo, nomeGrupo, nomeEquip } from '../db/seedExercicios'
import { normalizar } from '../components/SeletorExercicio'
import { Cabecalho } from '../components/Cabecalho'
import { Btn, Input, Chip } from '../components/ui'
import { EsqueletoLista } from '../components/Esqueleto'
import { compararTexto } from '../lib/format'
import { BotaoFavorito } from '../components/Icone'
import { ImagemExercicio } from '../components/ImagemExercicio'
import { FormExercicio } from '../components/FormExercicio'
import { CREDITO_IMAGENS } from '../db/imagensExercicios'
import { videoPadraoExercicio } from '../db/videosExercicios'
import { useUI } from '../state/ui'
import type { GrupoMuscular } from '../db/types'

export default function Exercicios() {
  const todos = useExercicios()
  const { toast } = useUI()
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState<GrupoMuscular | 'todos' | 'favoritos'>('todos')
  const [novo, setNovo] = useState(false)

  const lista = useMemo(() => {
    const q = normalizar(busca.trim())
    return todos
      .filter(e => {
        if (grupo === 'favoritos' && !e.favorito) return false
        if (grupo !== 'todos' && grupo !== 'favoritos' && e.grupo !== grupo) return false
        if (!q) return true
        return normalizar(e.nome).includes(q)
          || (e.aliases ?? []).some(alias => normalizar(alias).includes(q))
      })
      .sort((a, b) => compararTexto(a.nome, b.nome))
  }, [todos, busca, grupo])

  /**
   * A lista tem ~130 linhas com imagem. Desenhar tudo junto segurava a troca de
   * aba: o cabecalho, a busca e os filtros esperavam as 130. Adiada, a tela abre
   * na hora e a lista chega em segundo plano - sem travar o toque, e a busca
   * continua respondendo enquanto digita.
   */
  const listaAdiada = useDeferredValue(lista, [])
  const desenhando = listaAdiada !== lista

  // agrupa por musculo pra ficar mais facil de varrer com o olho
  const porGrupo = useMemo(() => {
    const m = new Map<GrupoMuscular, typeof lista>()
    for (const e of listaAdiada) {
      if (!m.has(e.grupo)) m.set(e.grupo, [])
      m.get(e.grupo)!.push(e)
    }
    return [...m.entries()].sort((a, b) =>
      GRUPOS.findIndex(g => g.id === a[0]) - GRUPOS.findIndex(g => g.id === b[0]))
  }, [listaAdiada])

  return (
    <div>
      <Cabecalho titulo="Exercícios" sub={`${todos.length} no catálogo`}
        acao={<Btn size="sm" variant="primary" onClick={() => setNovo(true)}>+ Criar</Btn>} />

      <div className="px-4 pt-3">
        <Input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar..." aria-label="Buscar exercício" type="search" className="mb-3 lg:max-w-[420px]" />
        <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-3 lg:mx-0 lg:px-0 lg:flex-wrap">
          <Chip ativo={grupo === 'todos'} onClick={() => setGrupo('todos')}>Todos</Chip>
          <Chip ativo={grupo === 'favoritos'} onClick={() => setGrupo('favoritos')}>Favoritos</Chip>
          {GRUPOS.map(g => (
            <Chip key={g.id} ativo={grupo === g.id} cor={g.cor} onClick={() => setGrupo(g.id)}>{g.nome}</Chip>
          ))}
        </div>

        {desenhando && listaAdiada.length === 0 && lista.length > 0 && <EsqueletoLista linhas={6} />}

        {lista.length === 0 && (
          <div className="text-center py-12">
            <p className="text-[13px] text-muted mb-3">Nada encontrado.</p>
            <Btn size="sm" onClick={() => setNovo(true)}>
              Criar {busca.trim() ? `"${busca.trim()}"` : 'exercício'}
            </Btn>
          </div>
        )}

        {porGrupo.map(([g, itens]) => (
          <section key={g} className="mb-5">
            <h2 className="text-[11px] font-bold uppercase tracking-widest mb-2 px-1"
              style={{ color: corGrupo(g) }}>
              {nomeGrupo(g)} <span className="text-muted font-medium">({itens.length})</span>
            </h2>
            <div className="space-y-1.5 lg:space-y-0 lg:grid lg:grid-cols-2 xl:grid-cols-3 lg:gap-2">
              {itens.map(e => (
                <div key={e.id} className="flex items-center gap-2">
                  <Link to={`/exercicios/${e.id}`}
                    className="flex-1 min-w-0 flex items-center gap-3 p-3 rounded-xl bg-surface border border-line/60 hover:bg-surface-2 active:bg-surface-2">
                    <span className="w-1 h-9 rounded-full shrink-0" style={{ background: corGrupo(e.grupo) }} />
                    {/* sem animar: sao 126 na lista, animando todas trava a rolagem */}
                    <ImagemExercicio exercicioId={e.id} tamanho="mini" animar={false} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-semibold truncate">{e.nome}</p>
                      <p className="text-[11.5px] text-muted truncate">
                        {nomeEquip(e.equipamento)}
                        {(e.videoUrl || (!e.videoPadraoOculto && videoPadraoExercicio(e.id))) ? ' - com vídeo' : ''}
                        {e.custom ? ' - meu' : ''}
                      </p>
                    </div>
                  </Link>
                  <BotaoFavorito ativo={e.favorito} className="toque w-10 h-10 rounded-xl"
                    onClick={() => db.exercicios.update(e.id, { favorito: !e.favorito, atualizadoEm: Date.now() })} />
                </div>
              ))}
            </div>
          </section>
        ))}

        <p className="text-[10.5px] text-muted/70 leading-relaxed text-center px-2 pb-4 pt-2">
          Ilustracoes de execução por{' '}
          <a href={CREDITO_IMAGENS.autorUrl} target="_blank" rel="noreferrer" className="underline inline-block py-1.5">
            {CREDITO_IMAGENS.autor}
          </a>{' '}
          a partir do{' '}
          <a href={CREDITO_IMAGENS.fonteUrl} target="_blank" rel="noreferrer" className="underline inline-block py-1.5">
            {CREDITO_IMAGENS.fonte}
          </a>
          , sob{' '}
          <a href={CREDITO_IMAGENS.licencaUrl} target="_blank" rel="noreferrer" className="underline inline-block py-1.5">
            {CREDITO_IMAGENS.licenca}
          </a>.
          {' '}{CREDITO_IMAGENS.originais}.
        </p>
      </div>

      <FormExercicio aberto={novo} fechar={() => setNovo(false)} nomeInicial={busca.trim()}
        grupoInicial={grupo !== 'todos' && grupo !== 'favoritos' ? grupo : undefined}
        onSalvo={ex => toast(`${ex.nome} criado`, 'ok')} />
    </div>
  )
}
