import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/kaushan-script/latin-400.css'
import '@fontsource-variable/atkinson-hyperlegible-next/index.css'
import './estilos/base.css'
import './estilos/barra.css'
import './estilos/tablero.css'
import './estilos/tarjeta.css'
import './estilos/capas.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
