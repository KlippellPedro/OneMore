import { Link } from 'react-router-dom'
import { Sheet, Btn } from './ui'
import { Icone } from './Icone'
import { n0 } from '../lib/app/format'

/**
 * "Fechar o dia": o fim do diario em poucos toques. Lista so o que ainda nao tem
 * resposta (refeicao do plano sem registro e sem marca) e deixa resolver cada uma
 * com um chip - comi o plano, comi outra coisa, pulei. Depois, "comeu algo a mais?"
 * e o botao de fechar. Fechar nao cobra meta: o XP "Dia registrado" vale mesmo
 * acima dela, porque o que se premia e anotar.
 */

export interface RefeicaoPendente {
  nome: string
  horario: string
  /** Quantos itens do plano ainda faltam. */
  itens: number
  kcal: number
  /** A refeicao tem opcoes guardadas: da pra escolher outra. */
  temOpcoes: boolean
}

export function SheetFecharDia({
  aberto, fechar, titulo, total, meta, pendentes, fechado,
  onComerPlano, onOpcoes, onOutraCoisa, onPular, onAlgoAMais, onFechar, onReabrir,
  ofertaAviso, onDispensarOferta,
}: {
  aberto: boolean
  fechar: () => void
  /** "Hoje" ou "ter, 8 de dez". */
  titulo: string
  total: number
  meta: number
  pendentes: RefeicaoPendente[]
  fechado: boolean
  onComerPlano: (nome: string) => void
  onOpcoes: (nome: string) => void
  onOutraCoisa: (nome: string) => void
  onPular: (nome: string) => void
  onAlgoAMais: () => void
  onFechar: () => void
  onReabrir: () => void
  /** Mostra a oferta (uma vez so) de um aviso de fechar o dia a noite. */
  ofertaAviso?: boolean
  onDispensarOferta?: () => void
}) {
  const dif = total - meta
  return (
    <Sheet aberto={aberto} fechar={fechar} titulo={fechado ? 'Dia fechado' : 'Fechar o dia'}>
      <p className="text-[12px] text-muted mb-1">{titulo}</p>
      <p className="text-[22px] font-black leading-tight tabular-nums mb-1">
        {n0(total)} <span className="text-[13px] font-medium text-muted">de {n0(meta)} kcal</span>
      </p>
      <p className="text-[12px] text-muted mb-4">
        {Math.abs(dif) < 25 ? 'Na meta.' : dif > 0 ? `${n0(dif)} kcal acima da meta.` : `${n0(-dif)} kcal abaixo da meta.`}
      </p>

      {pendentes.length > 0 ? (
        <div className="mb-4">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted mb-2">
            Ainda sem resposta
          </p>
          <div className="space-y-2">
            {pendentes.map(p => (
              <div key={p.nome} className="p-3 rounded-xl bg-surface border border-line/60">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <p className="text-[13.5px] font-bold truncate">{p.nome}</p>
                  <p className="text-[11px] text-muted shrink-0">
                    {p.horario} · {p.itens} {p.itens === 1 ? 'item' : 'itens'} · {n0(p.kcal)} kcal
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Btn size="sm" variant="primary" onClick={() => onComerPlano(p.nome)}>Comi o plano</Btn>
                  {p.temOpcoes && <Btn size="sm" onClick={() => onOpcoes(p.nome)}>Outra opção</Btn>}
                  <Btn size="sm" onClick={() => onOutraCoisa(p.nome)}>Outra coisa</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => onPular(p.nome)}>Pulei</Btn>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-[12.5px] text-good font-semibold mb-4">
          <Icone nome="check" tamanho={15} />
          {fechado ? 'Tudo registrado nesse dia.' : 'Todas as refeições do plano estão resolvidas.'}
        </p>
      )}

      <button onClick={onAlgoAMais}
        className="w-full flex items-center gap-3 p-3 mb-4 rounded-xl border border-accent/35 bg-accent/10 text-left active:bg-accent/20">
        <Icone nome="mais" tamanho={18} className="text-accent shrink-0" />
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-bold">Comeu algo a mais?</span>
          <span className="block text-[11.5px] text-muted leading-snug">
            Um lanche, uma bebida, um beliscão: lance antes de fechar.
          </span>
        </span>
      </button>

      {fechado ? (
        <div className="flex gap-2">
          <Btn size="lg" className="shrink-0 px-5" onClick={onReabrir}>Reabrir o dia</Btn>
          <Btn variant="primary" size="lg" className="flex-1" onClick={fechar} focoInicial>Beleza</Btn>
        </div>
      ) : (
        <>
          <Btn variant="primary" size="lg" className="w-full" onClick={onFechar} focoInicial>Fechar o dia</Btn>
          <p className="text-[11px] text-muted leading-relaxed mt-3">
            Fechar é dizer ao app que você anotou tudo o que comeu. O dia entra no saldo da semana
            e rende XP mesmo acima da meta: o que vale é registrar, não comer pouco.
          </p>
        </>
      )}

      {ofertaAviso && (
        <div className="mt-4 p-3 rounded-xl bg-surface border border-line/60">
          <p className="text-[13px] font-bold">Quer um aviso à noite?</p>
          <p className="text-[11.5px] text-muted leading-snug mt-0.5 mb-2.5">
            Um lembrete às 21:30 que abre direto aqui. Dá pra mudar o horário depois.
          </p>
          <div className="flex gap-2">
            <Link to="/lembretes" onClick={onDispensarOferta}
              className="h-9 px-4 inline-flex items-center rounded-xl grad-accent text-white text-[12.5px] font-bold">
              Ver lembretes
            </Link>
            <Btn size="sm" variant="ghost" onClick={onDispensarOferta}>Agora não</Btn>
          </div>
        </div>
      )}
    </Sheet>
  )
}
