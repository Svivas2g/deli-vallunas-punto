import { BLOQUEO_TOQUE_MS } from '../config'

// Un solo candado para toda la pantalla: después de cualquier toque que cambie un
// pedido, los demás botones del paso no responden durante 800 ms. Así un doble
// toque no cae sobre la tarjeta que sube a ocupar el mismo lugar.

let libreDesde = 0

/** true si el toque vale (y cierra el candado); false si hay que ignorarlo. */
export function tomarToque(): boolean {
  const ahora = performance.now()
  if (ahora < libreDesde) return false
  libreDesde = ahora + BLOQUEO_TOQUE_MS
  return true
}
