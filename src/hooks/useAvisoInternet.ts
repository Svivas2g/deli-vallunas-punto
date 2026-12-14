import { useEffect, useRef } from 'react'
import { anunciador } from '../audio/voz'
import type { EstadoConexion } from './usePedidos'

/** Se espera un momento antes de decirlo, para no alarmar por un corte de 1 s. */
const CONFIRMAR_CAIDA_MS = 3_000
/** Si sigue sin internet, se repite una vez a los 2 minutos. */
const REPETIR_MS = 120_000

/**
 * Dice en voz alta cuando se va el internet (una vez, y otra a los 2 minutos si
 * sigue caído) y cuando vuelve ("Volvió el internet."), y en ese momento recarga.
 */
export function useAvisoInternet(conexion: EstadoConexion, recargar: () => void) {
  const conexionRef = useRef(conexion)
  conexionRef.current = conexion
  const recargarRef = useRef(recargar)
  recargarRef.current = recargar

  useEffect(() => {
    let caidaDesde: number | null = null
    let veces = 0
    let ultimo = 0
    const decirCaida = () =>
      anunciador.anunciar(['Se fue el internet.', 'Los pedidos nuevos no van a llegar hasta que vuelva.'], {
        campana: true,
        clave: 'internet',
      })
    const reloj = setInterval(() => {
      const ahora = Date.now()
      const estado = conexionRef.current
      if (estado === 'sin-conexion') {
        caidaDesde ??= ahora
        if (veces === 0 && ahora - caidaDesde >= CONFIRMAR_CAIDA_MS) {
          decirCaida()
          veces = 1
          ultimo = ahora
        } else if (veces === 1 && ahora - ultimo >= REPETIR_MS) {
          decirCaida()
          veces = 2
        }
        return
      }
      if (estado === 'en-linea') {
        if (veces > 0) {
          anunciador.quitar((a) => a.clave === 'internet')
          anunciador.anunciar(['Volvió el internet.'], { campana: false, clave: 'internet-volvio' })
          recargarRef.current()
        }
        caidaDesde = null
        veces = 0
      }
    }, 1000)
    return () => clearInterval(reloj)
  }, [])
}
