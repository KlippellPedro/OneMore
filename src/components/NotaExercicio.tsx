import { useState } from 'react'
import { Sheet, Btn, Textarea } from './ui'
import { Icone } from './Icone'
import { anotarExercicio, NOTA_MAX } from '../lib/acoes/acoes'
import { useUI } from '../state/ui'
import { dataCurta } from '../lib/app/format'
import { isoDia } from '../db'
import type { Exercicio } from '../db/types'
import { useGestos } from '../lib/app/ponteiro'

/** "anotado hoje" / "anotado em qua, 12 de nov" */
function quando(ts?: number) {
  if (!ts) return ''
  const dia = isoDia(new Date(ts))
  return dia === isoDia(new Date()) ? 'anotado hoje' : `anotado em ${dataCurta(dia)}`
}

/**
 * A anotacao pessoal de um exercicio (Exercicio.nota): mostra o que esta
 * anotado e abre o editor. Grava no exercicio, entao o que se escreve no meio
 * do treino ja aparece no proximo - de qualquer rotina.
 *
 * `treino`: dentro do cartao do exercicio na sessao. Sem nota e so um "Anotar"
 * pequeno, do lado do "Anilhas na barra"; com nota, um bloco na largura do
 * cartao - quem usa decide onde cada um entra.
 * `ficha`: cartao proprio na pagina do exercicio.
 */
export function NotaExercicio({ ex, variante }: { ex: Exercicio; variante: 'treino' | 'ficha' }) {
  const g = useGestos()
  const { toast } = useUI()
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')

  function abrir() {
    setTexto(ex.nota ?? '')
    setAberto(true)
  }

  /**
   * Fechar grava - pelo Pronto, pelo X ou tocando fora. E lembrete escrito com
   * pressa entre uma serie e outra: perder o texto por um toque fora da caixa
   * seria pior que gravar sem querer (e apagar e um toque).
   */
  async function fechar() {
    setAberto(false)
    const novo = texto.trim()
    if (novo === (ex.nota ?? '')) return
    await anotarExercicio(ex.id, novo)
    if (novo) toast('Anotação salva', 'ok', 'Aparece toda vez que esse exercício estiver no treino')
  }

  async function apagar() {
    const antes = ex.nota
    setAberto(false)
    await anotarExercicio(ex.id, '')
    if (antes) toast('Anotação apagada', 'ok', undefined, { rotulo: 'Desfazer', fazer: () => { anotarExercicio(ex.id, antes) } })
  }

  const editor = (
    <Sheet aberto={aberto} fechar={fechar} titulo="Anotação do exercício">
      <p className="text-[13.5px] font-bold leading-tight mb-1">{ex.nome}</p>
      <p className="text-[11.5px] text-muted leading-relaxed mb-3">
        Fica guardada no exercício e aparece toda vez que ele estiver no treino.
      </p>
      <Textarea rows={4} value={texto} maxLength={NOTA_MAX} data-foco-inicial=""
        aria-label={`Anotação sobre ${ex.nome}`}
        placeholder="Ex.: banco no furo 4, pegada fechada, segurar 2s embaixo"
        // editar e quase sempre acrescentar: o cursor vai pro fim, nao pro comeco
        onFocus={e => { const fim = e.currentTarget.value.length; e.currentTarget.setSelectionRange(fim, fim) }}
        onChange={e => setTexto(e.target.value)} />
      <div className="flex justify-between gap-3 mt-1.5 px-1 text-[11px] text-muted">
        <span>{ex.nota ? quando(ex.notaEm) : ''}</span>
        {texto.length > NOTA_MAX * 0.8 && <span className="tabular-nums">{texto.length}/{NOTA_MAX}</span>}
      </div>
      <Btn variant="primary" className="w-full mt-3" onClick={fechar}>Pronto</Btn>
      {ex.nota && (
        <button onClick={apagar}
          className="w-full mt-1.5 h-11 rounded-xl text-sm font-semibold text-bad active:bg-bad/10">
          Apagar anotação
        </button>
      )}
    </Sheet>
  )

  if (variante === 'ficha') {
    return (
      <>
        <div className={`rounded-2xl border p-4 mb-3 ${ex.nota ? 'border-warn/30 bg-warn/8' : 'cartao border-line/70'}`}>
          <div className="flex items-center justify-between gap-3 mb-1.5">
            <h2 className={`text-[11px] font-bold uppercase tracking-widest flex items-center gap-1.5 ${ex.nota ? 'text-warn' : 'text-muted'}`}>
              <Icone nome="lapis" tamanho={13} /> Sua anotação
            </h2>
            <button onClick={abrir} className="toque text-[12px] font-semibold text-accent">
              {ex.nota ? 'Editar' : 'Anotar'}
            </button>
          </div>
          {ex.nota ? (
            <>
              <p className="text-[13.5px] leading-relaxed text-txt/90 whitespace-pre-line break-words">{ex.nota}</p>
              {ex.notaEm && <p className="text-[11px] text-muted mt-1.5">{quando(ex.notaEm)}</p>}
            </>
          ) : (
            <p className="text-[12.5px] text-muted leading-relaxed">
              Regulagem da máquina, pegada, o que funcionou. Aparece no treino sempre que esse exercício estiver nele.
            </p>
          )}
        </div>
        {editor}
      </>
    )
  }

  return (
    <>
      {ex.nota ? (
        <button onClick={abrir} aria-label={`Anotação: ${ex.nota}. ${g.Tocar} pra editar`}
          className="mb-3 w-full flex items-start gap-2 text-left rounded-xl bg-warn/10 border border-warn/25 px-3 py-2 active:bg-warn/20">
          <Icone nome="lapis" tamanho={14} className="text-warn shrink-0 mt-[2px]" />
          <span className="flex-1 text-[12.5px] leading-snug text-txt/90 whitespace-pre-line break-words min-w-0">{ex.nota}</span>
        </button>
      ) : (
        <button onClick={abrir}
          className="toque mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent">
          <Icone nome="lapis" tamanho={13} /> Anotar
        </button>
      )}
      {editor}
    </>
  )
}
