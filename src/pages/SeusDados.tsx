import { useRef, useState } from 'react'
import { useConta } from '../state/conta'
import { useUI } from '../state/ui'
import {
  baixarBackup, importar, apagarTudo, apagarTudoNaConta, usuarioAtual, ultimoSync, ultimoBackup, type Backup,
} from '../lib/sync/sync'
import { rodarSeed } from '../db/seed'
import { Cabecalho } from '../components/Cabecalho'
import { Grupo, ListaItem } from '../components/ListaItem'
import { Confirmar } from '../components/ui'

/**
 * Quando foi o ultimo arquivo de backup. Quem usa SEM conta so tem isto como
 * rede de seguranca, e "nunca" e o empurrao pra baixar o primeiro. Com conta
 * a nuvem ja cuida, e o aviso so assustaria a toa.
 */
function textoDoArquivo(temConta: boolean) {
  if (temConta) return 'Um arquivo com tudo que é seu'
  const d = ultimoBackup()
  if (!d) return 'Nenhum arquivo baixado ainda'
  const dias = Math.floor((Date.now() - d.getTime()) / 86400000)
  return `Último arquivo ${dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${dias} dias`}`
}

/**
 * Seus dados: levar embora, trazer de volta e apagar. Antes era um bloco do
 * Perfil; mora aqui, longe do dedo, porque so e preciso de vez em quando. A
 * Politica de privacidade promete o "Exportar meus dados" deste lugar.
 */
export default function SeusDados() {
  const { toast } = useUI()
  const { estado, email } = useConta()
  const temConta = estado === 'logada' || (estado === 'offline' && !!email)
  const arquivo = useRef<HTMLInputElement>(null)
  /** Backup lido do arquivo, esperando a confirmacao. */
  const [restaurar, setRestaurar] = useState<Backup | null>(null)
  /** 'conta' = o aparelho sincroniza, entao apaga em todos; 'local' = so aqui. */
  const [apagar, setApagar] = useState<null | 'conta' | 'local'>(null)

  /**
   * Com conta, limpar so este aparelho nao apaga nada: a proxima sincronizacao
   * traz tudo de volta da nuvem. Sem internet nao da pra perguntar ao servidor
   * - ai quem ja sincronizou aqui conta como ligado a uma conta (sair() apaga
   * essa marca).
   */
  async function pedirApagar() {
    const ligada = await usuarioAtual().then(u => !!u, () => ultimoSync() != null)
    setApagar(ligada ? 'conta' : 'local')
  }

  /**
   * Le o arquivo e PERGUNTA antes de substituir. Escolher o arquivo ja
   * trocava tudo na hora: um backup velho escolhido por engano apagava o que
   * a pessoa tinha hoje, sem volta pra quem nao tem conta.
   */
  async function lerArquivo(f: File) {
    try {
      const backup = JSON.parse(await f.text()) as Backup
      if (backup?.app !== 'onemore' || !backup.dados) throw new Error('Esse arquivo não é um backup do OneMore.')
      setRestaurar(backup)
    } catch (e) {
      toast('Não consegui ler esse arquivo', 'erro', e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : (e as Error).message)
    }
  }

  async function restaurarBackup(backup: Backup) {
    try {
      const r = await importar(backup)
      setRestaurar(null)
      toast(`${r.registros} registros restaurados`, 'ok')
      setTimeout(() => location.reload(), 900)
    } catch (e) {
      setRestaurar(null)
      toast('Não consegui restaurar', 'erro', (e as Error).message)
    }
  }

  return (
    <div>
      <Cabecalho titulo="Seus dados" />
      <div className="px-4 pt-4">
        <p className="texto-corpo text-muted mb-5 px-1">
          {temConta
            ? 'Com conta, tudo é salvo na nuvem sozinho. O arquivo é pra você levar uma cópia.'
            : 'Sem conta, seus dados ficam só neste aparelho. Baixe um arquivo de vez em quando.'}
        </p>

        <Grupo titulo="Levar com você">
          <ListaItem icone="exportar" titulo="Exportar meus dados" sub={textoDoArquivo(temConta)}
            onClick={async () => {
              try { await baixarBackup(); toast('Arquivo gerado', 'ok') }
              catch (e) { toast('Não consegui gerar o arquivo', 'erro', (e as Error).message) }
            }} />
        </Grupo>

        <Grupo titulo="Avançado">
          <ListaItem icone="importar" titulo="Importar de um arquivo" sub="Troca o que está aqui pelo arquivo"
            onClick={() => arquivo.current?.click()} />
        </Grupo>

        <Grupo titulo="Zona de perigo">
          <ListaItem icone="lixeira" perigo titulo="Apagar tudo"
            sub="Zera treinos, dieta e XP" onClick={pedirApagar} />
        </Grupo>

        <Grupo>
          <ListaItem icone="info" titulo="Política de privacidade" sub="O que o app guarda e seus direitos" to="/privacidade" />
        </Grupo>

        <input ref={arquivo} type="file" accept="application/json,.json" className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) lerArquivo(f); e.target.value = '' }} />
      </div>

      <Confirmar aberto={restaurar != null} perigo titulo="Restaurar este backup?"
        texto={restaurar ? `O que está neste aparelho é trocado pelo arquivo${
          restaurar.criadoEm && !Number.isNaN(Date.parse(restaurar.criadoEm))
            ? ` de ${new Date(restaurar.criadoEm).toLocaleString('pt-BR')}` : ''
        }. Com conta, o que já está na nuvem volta na próxima sincronização; sem conta, o que não está no arquivo se perde. Baixe um backup de agora antes se tiver dúvida.` : undefined}
        onNao={() => setRestaurar(null)}
        onSim={() => restaurar && restaurarBackup(restaurar)} />

      <Confirmar aberto={apagar != null} perigo titulo="Apagar tudo mesmo?"
        texto={apagar === 'conta'
          ? 'Este aparelho sincroniza com uma conta: treinos, dieta, medidas, XP e conquistas somem daqui, da nuvem e dos outros aparelhos dela. Pra limpar só este aparelho, saia da conta antes. Baixe um backup se tiver dúvida.'
          : 'Treinos, dieta, medidas, XP e conquistas somem deste aparelho. Baixe um backup antes se tiver dúvida.'}
        onNao={() => setApagar(null)}
        onSim={async () => {
          if (apagar === 'conta') await apagarTudoNaConta()
          else await apagarTudo()
          await rodarSeed()
          setApagar(null); toast('Tudo apagado', 'ok')
          setTimeout(() => location.reload(), 700)
        }} />
    </div>
  )
}
