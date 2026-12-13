import { Settings, Wifi, WifiOff } from 'lucide-react'
import { useAhora } from '../hooks/useAhora'
import type { EstadoConexion } from '../hooks/usePedidos'
import { fechaLarga, horaReloj } from '../lib/formato'
import { NumeroAnimado } from './NumeroAnimado'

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

/** Barra mínima: logo, fecha y hora, pedidos de hoy, conexión y un solo botón "Ajustes". */
export function BarraSuperior({
  pedidosHoy,
  conexion,
  alAbrirAjustes,
}: {
  pedidosHoy: number
  conexion: EstadoConexion
  alAbrirAjustes: () => void
}) {
  return (
    <header className={`barra ${conexion === 'sin-conexion' ? 'barra-sin-conexion' : ''}`}>
      <img src={`${import.meta.env.BASE_URL}logo-barra.png`} alt="Deli Vallunas" className="barra-logo" />

      <Reloj />

      <p className="barra-hoy">
        Pedidos de hoy: <strong><NumeroAnimado valor={pedidosHoy} /></strong>
      </p>

      <p className={`conexion conexion-${conexion}`} role="status" aria-live="assertive">
        {conexion === 'sin-conexion' ? <WifiOff aria-hidden /> : <Wifi aria-hidden />}
        <span>
          {conexion === 'en-linea'
            ? 'Conectado'
            : conexion === 'reconectando'
              ? 'Conectando…'
              : 'Sin internet: los pedidos nuevos no van a llegar'}
        </span>
      </p>

      <button className="boton-barra" onClick={alAbrirAjustes}>
        <Settings aria-hidden />
        Ajustes
      </button>
    </header>
  )
}
