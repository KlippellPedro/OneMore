import { useLiveQuery } from 'dexie-react-hooks'
import { db, hoje, salvarPerfil } from '../db'
import { useMapaAlimentos, usePerfil } from '../state/hooks'
import { FAIXA_KCAL, gastoDiario, macrosDoRegistro, tmb } from '../lib/dieta/nutricao'
import { pisoDeCalorias } from '../lib/dieta/objetivo'
import { segundaDe } from '../lib/social/cartao'
import { maisDias } from '../lib/app/datas'
import {
  semanaDaDieta, alturaDaBarra, diluirNaSemana, TETO_DILUICAO, INICIAL_DIA, type DiaDaSemana, type TotaisDoDia,
} from '../lib/dieta/semanaDieta'
import { dataDe, diaLongo, n0, n1 } from '../lib/app/format'
import { Card, Btn } from './ui'

/**
 * A semana da dieta em sete barras: kcal de cada dia contra a meta dele. O dia sem
 * registro aparece hachurado ("sem registro"), nunca como uma barra de 0 kcal: ele
 * fica fora do saldo e da media. Tocar numa barra abre aquele dia.
 */

const FUNDO_HACHURA =
  'repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in srgb, var(--color-muted) 35%, transparent) 4px 5px)'

/** Cor da barra pela faixa do objetivo: dentro = bom, passou = atencao, abaixo = neutro. */
function corDaBarra(d: DiaDaSemana, objetivo: Parameters<typeof faixa>[0]): string {
  const [min, max] = faixa(objetivo)
  const p = d.kcal / d.meta
  if (p > max) return 'bg-warn'
  if (p >= min) return 'bg-good'
  return 'bg-accent'
}
const faixa = (o: keyof typeof FAIXA_KCAL | undefined) => FAIXA_KCAL[o ?? 'manutencao'] ?? FAIXA_KCAL.manutencao

const ALTURA = 76

/** "2026-12-07" -> "07/12" */
const curta = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`

export function CartaoSemana({ data, onEscolherDia }: { data: string; onEscolherDia: (d: string) => void }) {
  const perfil = usePerfil()
  const mapa = useMapaAlimentos()
  const segunda = segundaDe(data)
  const domingo = maisDias(segunda, 6)

  const registros = useLiveQuery(
    () => db.dieta.where('data').between(segunda, domingo, true, true).toArray(), [segunda, domingo], [],
  ) ?? []
  const marcas = useLiveQuery(
    () => db.marcasDieta.where('data').between(segunda, domingo, true, true).toArray(), [segunda, domingo], [],
  ) ?? []

  const gasto = gastoDiario(perfil)
  // sem useMemo: sao so os registros de uma semana, e a lista vem nova a cada consulta do banco
  const semana = (() => {
    const porDia = new Map<string, TotaisDoDia>()
    for (const r of registros) {
      const m = macrosDoRegistro(r, mapa.get(r.alimentoId))
      const t = porDia.get(r.data) ?? { kcal: 0, prot: 0, registros: 0 }
      t.kcal += m.kcal; t.prot += m.prot; t.registros += 1
      porDia.set(r.data, t)
    }
    return semanaDaDieta({ segunda, hoje: hoje(), porDia, marcas, metaKcal: perfil.metaKcal, gasto })
  })()

  const { balanco: b } = semana
  // diluir o que passou: so pra perder ou manter, e nunca pra quem conta carbo (T1) - tirar carbo
  // da meta de um dia sem a equipe saber nao e ajuste que o app faca sozinho
  const podeDiluir = perfil.objetivo !== 'bulking' && !perfil.diabetesTipo1
  const diluicao = podeDiluir ? diluirNaSemana(semana, perfil.metaKcal, pisoDeCalorias(perfil.sexo, tmb(perfil))) : null
  const teto = Math.max(1, ...semana.dias.map(d => Math.max(d.kcal, d.meta))) * 1.08
  const hojeIso = hoje()
  const hojeAberto = semana.dias.find(d => d.quando === 'hoje' && d.registrado && !d.fechado)

  const emKg = Math.abs(b.kg) < 0.05 ? '≈ 0 kg' : `≈ ${b.saldo >= 0 ? '−' : '+'}${n1(Math.abs(b.kg))} kg`

  return (
    <Card className="p-4 mb-3">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-[13.5px] font-bold">Semana</h2>
        <p className="text-[11px] text-muted">{segundaDe(hojeIso) === segunda ? 'esta semana' : `${curta(segunda)} a ${curta(domingo)}`}</p>
      </div>

      <div className="grid grid-cols-7 gap-1.5 mb-1" role="list">
        {semana.dias.map((d, i) => {
          const altura = alturaDaBarra(d.kcal, teto)
          const aberto = d.data === data
          const semRegistro = !d.registrado && d.quando !== 'futuro'
          const nomeDia = `${diaLongo(dataDe(d.data).getDay())}, ${Number(d.data.slice(8))}`
          const rotulo = d.quando === 'futuro'
            ? `${nomeDia}: ainda não chegou`
            : semRegistro
              ? `${nomeDia}: sem registro`
              : d.parcial
                ? `${nomeDia}: ${n0(d.kcal)} kcal, registro parcial`
                : `${nomeDia}: ${n0(d.kcal)} de ${n0(d.meta)} kcal${d.fechado ? ', dia fechado' : ''}`
          return (
            <div key={d.data} role="listitem">
              <button onClick={() => onEscolherDia(d.data)} disabled={d.quando === 'futuro'} aria-label={rotulo}
                aria-current={aberto ? 'date' : undefined}
                className="toque w-full flex flex-col items-center gap-1 disabled:opacity-40">
                <div className="relative w-full flex items-end justify-center" style={{ height: ALTURA }}>
                  {d.parcial ? (
                    <div className="w-full max-w-[26px] rounded-t-md border border-dashed border-muted/50"
                      style={{ height: `${Math.max(4, altura * 100)}%`, backgroundImage: FUNDO_HACHURA }} />
                  ) : d.registrado ? (
                    <div className={`w-full max-w-[26px] rounded-t-md ${corDaBarra(d, perfil.objetivo)} ${
                      d.quando === 'hoje' && !d.fechado ? 'opacity-60' : ''}`}
                      style={{ height: `${Math.max(4, altura * 100)}%` }} />
                  ) : semRegistro ? (
                    <div className="w-full max-w-[26px] rounded-t-md border border-dashed border-muted/50"
                      style={{ height: '55%', backgroundImage: FUNDO_HACHURA }} />
                  ) : (
                    <div className="w-full max-w-[26px] h-0.5 bg-line/60 rounded-full" />
                  )}
                  {/* a meta daquele dia */}
                  {d.quando !== 'futuro' && (
                    <span aria-hidden="true" className="absolute left-0 right-0 h-px bg-txt/45"
                      style={{ bottom: `${alturaDaBarra(d.meta, teto) * 100}%` }} />
                  )}
                </div>
                <span className={`text-[11px] font-bold leading-none ${
                  aberto ? 'text-accent' : d.quando === 'hoje' ? 'text-txt' : 'text-muted'}`}>
                  {INICIAL_DIA[i]}
                </span>
                <span className="text-[11px] text-muted leading-none h-2.5 flex items-center" aria-hidden="true">
                  {d.fechado ? '✓' : ''}
                </span>
              </button>
            </div>
          )
        })}
      </div>
      <p className="flex items-center gap-3 text-[11px] text-muted mb-3">
        <span className="flex items-center gap-1"><span className="w-3 h-px bg-txt/45" aria-hidden="true" />meta do dia</span>
        <span className="flex items-center gap-1"><span className="text-[11px]" aria-hidden="true">✓</span>dia fechado</span>
      </p>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px] border-t border-line/50 pt-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Saldo da semana</p>
          {b.diasComRegistro > 0
            ? <p className="font-bold tabular-nums">{b.saldo >= 0 ? 'déficit de' : 'superávit de'} {n0(Math.abs(b.saldo))} <span className="text-[11px] font-medium text-muted">kcal · {emKg}</span></p>
            : <p className="text-muted">sem dados ainda</p>}
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Média por dia</p>
          <p className="font-bold tabular-nums">
            {semana.mediaKcal != null ? <>{n0(semana.mediaKcal)} <span className="text-[11px] font-medium text-muted">kcal</span></> : <span className="text-muted font-normal">—</span>}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Proteína média</p>
          <p className="font-bold tabular-nums">
            {semana.mediaProt != null ? <>{n0(semana.mediaProt)} <span className="text-[11px] font-medium text-muted">g · meta {n0(perfil.metaProt)}</span></> : <span className="text-muted font-normal">—</span>}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted font-semibold">Dias fechados</p>
          <p className="font-bold tabular-nums">{semana.diasFechados} <span className="text-[11px] font-medium text-muted">de 7</span></p>
        </div>
      </div>

      {(semana.diasSemRegistro > 0 || semana.diasParciais > 0 || hojeAberto) && (
        <div className="text-[11px] text-muted leading-relaxed mt-3 space-y-1">
          {semana.diasSemRegistro > 0 && (
            <p>
              {semana.diasSemRegistro === 1 ? '1 dia sem registro não entra' : `${semana.diasSemRegistro} dias sem registro não entram`} na
              conta: o que não foi anotado não vira 0 kcal.
            </p>
          )}
          {semana.diasParciais > 0 && (
            <p>
              {semana.diasParciais === 1 ? '1 dia com registro parcial ficou' : `${semana.diasParciais} dias com registro parcial ficaram`} de
              fora também. Se foi isso mesmo que você comeu, abra o dia e feche.
            </p>
          )}
          {hojeAberto && <p>O de hoje entra no saldo quando você fecha o dia.</p>}
        </div>
      )}

      {/* diluir: opt-in, e so aparece quando ha o que diluir. Nunca muda a meta do app, so sugere */}
      {podeDiluir && (diluicao || perfil.compensarSemana) && (
        <div className="mt-3 pt-3 border-t border-line/50">
          {diluicao && perfil.compensarSemana ? (
            <>
              <p className="text-[12.5px] font-bold">
                Meta de hoje: {n0(diluicao.metaDeHoje)}{' '}
                <span className="text-[11.5px] font-medium text-muted">
                  (−{n0(diluicao.porDia)} pra diluir {n0(diluicao.excesso)} kcal da semana)
                </span>
              </p>
              <p className="text-[11px] text-muted leading-relaxed mt-1">
                São −{n0(diluicao.porDia)} kcal por dia até sábado
                {diluicao.limitada ? `, no máximo ${Math.round(TETO_DILUICAO * 100)}% da meta: o que sobrar fica pra semana que vem` : ''}.
                É só uma sugestão: sua meta e seu XP continuam os mesmos.
              </p>
            </>
          ) : diluicao ? (
            <div className="flex items-center gap-3">
              <p className="flex-1 min-w-0 text-[11.5px] text-muted leading-relaxed">
                Passou {n0(diluicao.excesso)} kcal da meta nesta semana. Dá pra diluir isso nos próximos
                dias, sem pressa.
              </p>
              <Btn size="sm" onClick={() => { void salvarPerfil({ compensarSemana: true }) }}>Diluir</Btn>
            </div>
          ) : (
            <p className="text-[11px] text-muted">Nada pra diluir agora.</p>
          )}
          {perfil.compensarSemana && (
            <button onClick={() => { void salvarPerfil({ compensarSemana: false }) }}
              className="toque text-[11px] font-semibold text-muted underline underline-offset-2 mt-1.5">
              Desligar a diluição
            </button>
          )}
        </div>
      )}
    </Card>
  )
}
