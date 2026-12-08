import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { restaurarTemaSalvo } from './lib/app/tema'
import { escutarInstalacao } from './lib/app/instalar'
import { iniciarAtualizacao } from './lib/app/atualizacao'
import { instalarRelatorDeErros } from './lib/app/erros'

// primeiro de tudo: assim ate um erro na hora de abrir o app chega em quem mantem
instalarRelatorDeErros()
// antes do primeiro render: senao o app abre roxo e muda de cor em seguida
restaurarTemaSalvo()
// o convite de instalar do Chrome dispara uma vez so, logo ao carregar
escutarInstalacao()
// pega a versao nova assim que ela chega, sem Ctrl+F5 nem fechar e abrir o app
iniciarAtualizacao()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
