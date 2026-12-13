import { useEffect, useState } from 'react'

type Sentinela = { release: () => Promise<void>; addEventListener: (t: 'release', f: () => void) => void }

/**
 * Mantiene la pantalla encendida (Wake Lock API). El navegador suelta el bloqueo
 * al cambiar de pestaña o minimizar; se vuelve a pedir al regresar.
 */
export function useWakeLock(activo: boolean) {
  const [encendida, setEncendida] = useState(false)

  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Sentinela> } }).wakeLock
    if (!activo || !api) return
    let sentinela: Sentinela | null = null
    let vivo = true

    const pedir = async () => {
      if (document.visibilityState !== 'visible' || sentinela) return
      try {
        sentinela = await api.request('screen')
        if (!vivo) {
          sentinela.release()
          return
        }
        setEncendida(true)
        sentinela.addEventListener('release', () => {
          sentinela = null
          setEncendida(false)
        })
      } catch {
        setEncendida(false)
      }
    }

    pedir()
    const alVolver = () => pedir()
    document.addEventListener('visibilitychange', alVolver)
    // Algunos navegadores solo lo conceden después de un toque.
    window.addEventListener('pointerdown', alVolver)
    return () => {
      vivo = false
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('pointerdown', alVolver)
      sentinela?.release().catch(() => {})
    }
  }, [activo])

  return encendida
}
