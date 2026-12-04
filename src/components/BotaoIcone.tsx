import type { Ref } from 'react'
import { Link } from 'react-router-dom'
import { Icone } from './Icone'
import { Badge } from './Badge'

type Comum = {
  icone: string
  /** Obrigatorio: o botao nao tem texto, o leitor de tela le isto. */
  rotulo: string
  contador?: number
  className?: string
  ref?: Ref<HTMLButtonElement>
  /** Pra quem abre um menu: aria-expanded. */
  expandido?: boolean
  temMenu?: boolean
  tamanhoIcone?: number
}

/** Botao so de icone, com alvo de toque de 44px e contador opcional. */
export function BotaoIcone(props: Comum & { onClick?: () => void; to?: never }): React.ReactElement
export function BotaoIcone(props: Comum & { to: string; onClick?: never }): React.ReactElement
export function BotaoIcone({ icone, rotulo, contador, className = '', ref, expandido, temMenu, tamanhoIcone = 22, ...resto }: Comum & {
  onClick?: () => void; to?: string
}) {
  const classe = `relative w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-muted transition-colors hover:bg-surface-2 hover:text-txt active:bg-surface-2 ${className}`
  const conteudo = (
    <>
      <Icone nome={icone} tamanho={tamanhoIcone} />
      {!!contador && contador > 0 && <Badge valor={contador} className="absolute top-1 right-0.5 ring-2 ring-bg" />}
    </>
  )
  // o contador faz parte do nome acessivel: "Notificações, 2 novas"
  const nome = contador && contador > 0 ? `${rotulo}, ${contador} ${contador === 1 ? 'nova' : 'novas'}` : rotulo
  if (resto.to) {
    return <Link to={resto.to} aria-label={nome} className={classe}>{conteudo}</Link>
  }
  return (
    <button ref={ref} type="button" onClick={resto.onClick} aria-label={nome} className={classe}
      {...(temMenu ? { 'aria-haspopup': 'menu' as const, 'aria-expanded': !!expandido } : {})}>
      {conteudo}
    </button>
  )
}
