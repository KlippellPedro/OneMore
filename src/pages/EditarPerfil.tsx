import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { salvarPerfil } from '../db'
import { usePerfilCarregado } from '../state/hooks'
import { useUI } from '../state/ui'
import { gastoDiario, tmb, idadeDe } from '../lib/nutricao'
import { prepararFoto, problemaNoArquivo } from '../lib/imagem'
import { n0 } from '../lib/format'
import { Cabecalho } from '../components/Cabecalho'
import { Avatar } from '../components/Avatar'
import { Esqueleto } from '../components/Esqueleto'
import { Icone } from '../components/Icone'
import { Card, Btn, Campo, Input, Select, Chip, Confirmar } from '../components/ui'
import type { Perfil } from '../db/types'

const ATIVIDADES = [
  { v: 1.2, nome: 'Sedentário', desc: 'Trabalho parado, sem exercício' },
  { v: 1.375, nome: 'Leve', desc: 'Exercício 1 a 3x por semana' },
  { v: 1.55, nome: 'Moderado', desc: 'Exercício 3 a 5x por semana' },
  { v: 1.725, nome: 'Intenso', desc: 'Exercício 6 a 7x por semana' },
  { v: 1.9, nome: 'Atleta', desc: 'Treino pesado 2x por dia' },
] as const

/** O que esta tela edita. Cada campo so e gravado (e carimbado) se de fato mudou. */
const CAMPOS = ['nome', 'sexo', 'nascimento', 'alturaCm', 'pesoKg', 'atividade', 'metaTreinosSemana', 'foto', 'fotoMini'] as const
type Rascunho = Pick<Perfil, (typeof CAMPOS)[number]>

const doPerfil = (p: Perfil): Rascunho => ({
  nome: p.nome, sexo: p.sexo, nascimento: p.nascimento || undefined, alturaCm: p.alturaCm, pesoKg: p.pesoKg,
  atividade: p.atividade, metaTreinosSemana: p.metaTreinosSemana, foto: p.foto, fotoMini: p.fotoMini,
})

export default function EditarPerfil() {
  const perfil = usePerfilCarregado()
  if (!perfil) {
    return (
      <div>
        <Cabecalho titulo="Editar perfil" />
        <div className="px-4 pt-6 space-y-3"><Esqueleto className="h-24 w-24 rounded-full mx-auto" /><Esqueleto className="h-11" /><Esqueleto className="h-11" /></div>
      </div>
    )
  }
  return <Formulario perfil={perfil} />
}

function Formulario({ perfil }: { perfil: Perfil }) {
  const nav = useNavigate()
  const { toast } = useUI()
  const [inicial] = useState(() => doPerfil(perfil))
  const [f, setF] = useState<Rascunho>(inicial)
  const [lendo, setLendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [descartar, setDescartar] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  const mudou = CAMPOS.some(c => f[c] !== inicial[c])
  const gasto = gastoDiario({ ...perfil, ...f })

  function voltar() {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) nav(-1)
    else nav('/perfil', { replace: true })
  }

  async function escolherFoto(a: File) {
    const problema = problemaNoArquivo(a)
    if (problema) return toast('Essa foto não serve', 'erro', problema)
    setLendo(true)
    try {
      const { foto, fotoMini } = await prepararFoto(a)
      setF(v => ({ ...v, foto, fotoMini }))
    } catch (e) {
      toast('Não consegui usar essa foto', 'erro', (e as Error).message)
    } finally {
      setLendo(false)
    }
  }

  async function salvar() {
    setSalvando(true)
    try {
      const patch: Partial<Perfil> = {}
      for (const c of CAMPOS) {
        if (f[c] === inicial[c]) continue
        ;(patch as Record<string, unknown>)[c] = c === 'nome' ? String(f.nome).trim() || 'Atleta' : f[c]
      }
      if (Object.keys(patch).length) await salvarPerfil(patch)
      toast('Perfil atualizado', 'ok')
      nav('/perfil', { replace: true })
    } catch (e) {
      toast('Não consegui salvar', 'erro', (e as Error).message)
      setSalvando(false)
    }
  }

  const fotoNova = f.foto !== inicial.foto

  return (
    <div>
      <Cabecalho titulo="Editar perfil" voltarPara="/perfil"
        antesDeVoltar={() => { if (mudou) { setDescartar(true); return true } return false }} />

      <div className="px-4 pt-5">
        {/* ---------------- foto ---------------- */}
        <div className="flex flex-col items-center mb-6">
          <button type="button" onClick={() => arquivo.current?.click()} disabled={lendo}
            aria-label={f.foto ? 'Trocar a foto' : 'Escolher uma foto'}
            className="relative rounded-full active:scale-[.98] transition-transform">
            <Avatar nome={String(f.nome) || perfil.nome} foto={f.foto} semente="eu" tamanho="xl" />
            <span className="absolute -right-0.5 -bottom-0.5 w-9 h-9 rounded-full grad-accent text-white flex items-center justify-center border-[3px] border-bg">
              {lendo ? <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" /> : <Icone nome="camera" tamanho={17} />}
            </span>
          </button>
          <input ref={arquivo} type="file" accept="image/*" className="hidden"
            onChange={e => { const a = e.target.files?.[0]; if (a) escolherFoto(a); e.target.value = '' }} />

          <div className="flex items-center gap-1 mt-3">
            <Btn size="sm" variant="ghost" onClick={() => arquivo.current?.click()} disabled={lendo}>
              {f.foto ? 'Trocar foto' : 'Escolher foto'}
            </Btn>
            {f.foto && (
              <Btn size="sm" variant="ghost" className="!text-bad" disabled={lendo}
                onClick={() => setF(v => ({ ...v, foto: undefined, fotoMini: undefined }))}>
                Remover foto
              </Btn>
            )}
          </div>
          <p className="texto-apoio text-muted text-center mt-1">
            {fotoNova ? (f.foto ? 'Foto nova: vale depois de salvar.' : 'A foto sai depois de salvar.') : 'Seus amigos veem esta foto.'}
          </p>
        </div>

        {/* ---------------- dados ---------------- */}
        <Campo label="Nome" hint="É o nome que seus amigos veem.">
          <Input value={f.nome} maxLength={40} autoComplete="nickname"
            onChange={e => setF(v => ({ ...v, nome: e.target.value }))} />
        </Campo>

        <div className="grid grid-cols-2 gap-3">
          <Campo label="Sexo">
            <Select value={f.sexo} onChange={e => setF(v => ({ ...v, sexo: e.target.value as 'M' | 'F' }))}>
              <option value="M">Homem</option>
              <option value="F">Mulher</option>
            </Select>
          </Campo>
          <Campo label="Nascimento">
            <Input type="date" value={f.nascimento ?? ''}
              onChange={e => setF(v => ({ ...v, nascimento: e.target.value || undefined }))} />
          </Campo>
          <Campo label="Altura (cm)">
            <Input type="number" inputMode="numeric" value={f.alturaCm || ''}
              onChange={e => setF(v => ({ ...v, alturaCm: Number(e.target.value || 0) }))} />
          </Campo>
          <Campo label="Peso (kg)">
            <Input type="number" inputMode="decimal" value={f.pesoKg || ''}
              onChange={e => setF(v => ({ ...v, pesoKg: Number(e.target.value || 0) }))} />
          </Campo>
        </div>

        <Campo label="Nível de atividade">
          <div className="space-y-1.5">
            {ATIVIDADES.map(a => (
              <button key={a.v} type="button" onClick={() => setF(v => ({ ...v, atividade: a.v }))}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${
                  f.atividade === a.v ? 'border-accent bg-accent/10' : 'border-line bg-surface'
                }`}>
                <div className="flex-1">
                  <p className="text-[13.5px] font-semibold">{a.nome}</p>
                  <p className="text-[11.5px] text-muted">{a.desc}</p>
                </div>
                {f.atividade === a.v && <Icone nome="check" tamanho={17} traco={2.4} className="text-accent shrink-0" />}
              </button>
            ))}
          </div>
        </Campo>

        <Campo label="Meta de treinos por semana">
          <div className="flex gap-1.5">
            {[2, 3, 4, 5, 6, 7].map(n => (
              <Chip key={n} ativo={f.metaTreinosSemana === n}
                onClick={() => setF(v => ({ ...v, metaTreinosSemana: n }))}>{n}x</Chip>
            ))}
          </div>
        </Campo>

        <Card className="p-3.5 mb-4">
          <p className="text-[12px] text-muted leading-relaxed">
            Com esses dados: metabolismo basal <b className="text-txt">{n0(tmb({ ...perfil, ...f }))} kcal</b>,
            gasto diário estimado <b className="text-txt">{n0(gasto)} kcal</b>
            {f.nascimento ? ` (${idadeDe(f.nascimento)} anos)` : ''}.
          </p>
        </Card>
      </div>

      <div className="acima-das-abas px-4 py-3 bg-bg/90 backdrop-blur-lg border-t border-line/60">
        <Btn variant="primary" size="lg" className="w-full" disabled={!mudou || salvando || lendo} onClick={salvar}>
          {salvando ? 'Salvando...' : 'Salvar'}
        </Btn>
      </div>

      <Confirmar aberto={descartar} perigo titulo="Descartar as alterações?" sim="Descartar" nao="Continuar editando"
        texto="O que você mudou aqui ainda não foi salvo."
        onNao={() => setDescartar(false)}
        onSim={() => { setDescartar(false); voltar() }} />
    </div>
  )
}
