import { corDaPessoa, iniciaisDe } from '../lib/social/pessoa'

export type TamanhoAvatar = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const PX: Record<TamanhoAvatar, number> = { xs: 24, sm: 32, md: 40, lg: 56, xl: 96 }
/** Tamanho da letra em proporcao ao circulo. */
const LETRA: Record<TamanhoAvatar, number> = { xs: 10, sm: 12, md: 15, lg: 21, xl: 34 }

/**
 * Foto de perfil, ou as iniciais numa cor fixa. A bolinha e o anel dizem o
 * estado no social: `online` e a bolinha verde; `treinando` e o anel que
 * respira na cor de destaque - a coisa que mais se quer achar numa lista.
 */
export function Avatar({ nome, foto, tamanho = 'md', presenca, anel, semente, className = '' }: {
  nome: string
  foto?: string
  tamanho?: TamanhoAvatar
  presenca?: 'online' | 'treinando'
  /** Cor da moldura (a do rank, no perfil). */
  anel?: string
  /** O que define a cor das iniciais. Padrao: o nome; passe o id se o nome puder mudar. */
  semente?: string
  className?: string
}) {
  const px = PX[tamanho]
  const cor = corDaPessoa(semente ?? nome)
  const treinando = presenca === 'treinando'
  const bolinha = Math.max(8, Math.round(px * 0.28))

  return (
    <span className={`relative inline-flex shrink-0 ${className}`} style={{ width: px, height: px }}>
      {/* o pulso fica num elemento a parte: a animacao reescreve o box-shadow inteiro e levaria o anel junto */}
      {treinando && <span aria-hidden="true" className="absolute inset-0 rounded-full anim-treinando pointer-events-none" />}
      <span
        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center select-none"
        style={{
          background: foto ? 'var(--color-surface-2)' : `color-mix(in srgb, ${cor} 22%, var(--color-surface))`,
          color: cor,
          boxShadow: treinando
            ? '0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-treinando)'
            : anel ? `0 0 0 2px var(--color-bg), 0 0 0 4px ${anel}` : undefined,
        }}
        {...(foto ? {} : { role: 'img', 'aria-label': nome })}
      >
        {foto
          ? <img src={foto} alt={nome} width={px} height={px} draggable={false}
              className="w-full h-full object-cover" />
          : <span className="font-extrabold leading-none" style={{ fontSize: LETRA[tamanho] }} aria-hidden="true">
              {iniciaisDe(nome)}
            </span>}
      </span>
      {presenca && (
        <span aria-hidden="true"
          className="absolute rounded-full border-2 border-bg"
          style={{
            width: bolinha, height: bolinha, right: -1, bottom: -1,
            background: treinando ? 'var(--color-treinando)' : 'var(--color-online)',
          }} />
      )}
    </span>
  )
}
