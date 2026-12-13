import { useSyncExternalStore } from 'react'

// Un solo reloj para toda la pantalla: todos los relojes de las tarjetas se
// actualizan juntos, una vez por segundo, sin un setInterval por tarjeta.

let ahora = Date.now()
const oyentes = new Set<() => void>()
let temporizador: ReturnType<typeof setInterval> | null = null

function suscribir(f: () => void) {
  oyentes.add(f)
  if (!temporizador) {
    temporizador = setInterval(() => {
      ahora = Date.now()
      oyentes.forEach((o) => o())
    }, 1000)
  }
  return () => {
    oyentes.delete(f)
    if (!oyentes.size && temporizador) {
      clearInterval(temporizador)
      temporizador = null
    }
  }
}

/** Milisegundos actuales, refrescados cada segundo. */
export function useAhora(): number {
  return useSyncExternalStore(suscribir, () => ahora)
}
