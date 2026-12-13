import { useEffect, useState } from 'react'
import { History, Maximize, Minimize, Settings, Volume2, VolumeX, Megaphone, Wifi, WifiOff, RefreshCw } from 'lucide-react'
import { useAhora } from '../hooks/useAhora'
import type { EstadoConexion } from '../hooks/usePedidos'
import { fechaLarga, horaReloj, pesos } from '../lib/formato'
import { NumeroAnimado } from './NumeroAnimado'

const TEXTO_CONEXION: Record<EstadoConexion, string> = {
  'en-linea': 'En línea',
  reconectando: 'Reconectando…',
  'sin-conexion': 'Sin conexión',
}

function Reloj() {
  const ahora = new Date(useAhora())
  const { hm, sufijo } = horaReloj(ahora)
  return (
    <div className="barra-tiempo">
      <span className="barra-fecha">{fechaLarga(ahora)}</span>
      <span className="barra-hora">
        {hm}
        <small>{sufijo}</small>
      </span>
    </div>
  )
}

function usePantallaCompleta() {
  const [activa, setActiva] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const f = () => setActiva(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const disponible = !!document.fullscreenEnabled
  const alternar = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      /* el navegador no lo permitió */
    }
  }
  return { activa, disponible, alternar }
}

export function BarraSuperior({
  pedidosHoy,
  ventaHoy,
  pendientes,
  conexion,
  silenciado,
  alProbarVoz,
  alSilenciar,
  alAbrirHistorial,
  alAbrirAjustes,
  probando,
}: {
  pedidosHoy: number
  ventaHoy: number
  pendientes: number
  conexion: EstadoConexion
  silenciado: boolean
  alProbarVoz: () => void
  alSilenciar: () => void
  alAbrirHistorial: () => void
  alAbrirAjustes: () => void
  probando: boolean
}) {
  const pantalla = usePantallaCompleta()
  const IconoConexion = conexion === 'en-linea' ? Wifi : conexion === 'reconectando' ? RefreshCw : WifiOff

  return (
    <header className="barra">
      <div className="barra-marca">
        <img src={`${import.meta.env.BASE_URL}logo-barra.png`} alt="Deli Vallunas" className="barra-logo" />
        <span className="barra-titulo">Pedidos</span>
      </div>

      <Reloj />

      <dl className="barra-cifras">
        <div className="cifra">
          <dt>Pedidos hoy</dt>
          <dd>
            <NumeroAnimado valor={pedidosHoy} />
          </dd>
        </div>
        <div className="cifra">
          <dt>Venta hoy</dt>
          <dd>
            <NumeroAnimado valor={ventaHoy} formato={pesos} />
          </dd>
        </div>
        <div className="cifra">
          <dt>Pendientes</dt>
          <dd>
            <NumeroAnimado valor={pendientes} />
          </dd>
        </div>
      </dl>

      <div className="barra-estado">
        <span className={`conexion conexion-${conexion}`} role="status" aria-live="polite">
          <IconoConexion aria-hidden className={conexion === 'reconectando' ? 'girando' : ''} />
          <span className="conexion-texto">{TEXTO_CONEXION[conexion]}</span>
        </span>
        <span className={`estado-sonido ${silenciado ? 'apagado' : ''}`}>
          {silenciado ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
          <span className="estado-sonido-texto">{silenciado ? 'Sonido apagado' : 'Sonido activo'}</span>
        </span>
      </div>

      <nav className="barra-botones" aria-label="Herramientas">
        <button className="boton-barra solo-amplio-medio" onClick={alProbarVoz} disabled={probando} title="Probar voz">
          <Megaphone aria-hidden />
          <span className="boton-barra-texto">Probar voz</span>
        </button>
        <button
          className={`boton-barra ${silenciado ? 'boton-barra-alerta' : ''}`}
          onClick={alSilenciar}
          aria-pressed={silenciado}
          title={silenciado ? 'Activar sonido' : 'Silenciar'}
        >
          {silenciado ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          <span className="boton-barra-texto">{silenciado ? 'Activar sonido' : 'Silenciar'}</span>
        </button>
        {pantalla.disponible && (
          <button
            className="boton-barra solo-amplio-medio"
            onClick={pantalla.alternar}
            title={pantalla.activa ? 'Salir de pantalla completa' : 'Pantalla completa'}
            aria-label={pantalla.activa ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {pantalla.activa ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
            <span className="boton-barra-texto">{pantalla.activa ? 'Salir de pantalla' : 'Pantalla completa'}</span>
          </button>
        )}
        <button className="boton-barra" onClick={alAbrirHistorial} title="Historial" aria-label="Historial">
          <History aria-hidden />
          <span className="boton-barra-texto">Historial</span>
        </button>
        <button className="boton-barra" onClick={alAbrirAjustes} title="Ajustes" aria-label="Ajustes">
          <Settings aria-hidden />
          <span className="boton-barra-texto">Ajustes</span>
        </button>
      </nav>
    </header>
  )
}
