import { LogoGoogle } from './LogoGoogle'

/**
 * "Continuar com o Google". Segue as regras de marca do Google pra botao de
 * login: fundo branco, texto #1f1f1f, o "G" com as cores originais - mesmo no
 * tema escuro, por isso as cores aqui sao fixas e nao vem dos tokens do app.
 */
export function BotaoGoogle({ onClick, rotulo = 'Continuar com o Google', disabled, className = '' }: {
  onClick: () => void
  rotulo?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={`toque w-full h-12 rounded-2xl bg-white text-[#1f1f1f] font-semibold text-[15px] flex items-center justify-center gap-3 border border-[#dadce0] shadow-sm active:bg-[#f1f3f4] disabled:opacity-60 transition-colors ${className}`}>
      <LogoGoogle tamanho={20} />
      {rotulo}
    </button>
  )
}
