import { useCallback, useEffect, useState } from 'react'
import { AJUSTES_INICIALES } from '../config'
import { anunciador } from '../audio/voz'

export interface Ajustes {
  repetirCadaSeg: number
  recordatorioMin: number
  velocidadVoz: number
  vozURI: string | null
  silenciado: boolean
}

const CLAVE = 'dv-punto-ajustes'

function leer(): Ajustes {
  const base: Ajustes = { ...AJUSTES_INICIALES, vozURI: null, silenciado: false }
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Ajustes>
    return { ...base, ...guardado }
  } catch {
    return base
  }
}

/** Ajustes del equipo, guardados en este navegador. */
export function useAjustes() {
  const [ajustes, setAjustes] = useState<Ajustes>(leer)

  useEffect(() => {
    localStorage.setItem(CLAVE, JSON.stringify(ajustes))
    anunciador.vozElegida = ajustes.vozURI
    anunciador.velocidad = ajustes.velocidadVoz
    anunciador.silenciado = ajustes.silenciado
  }, [ajustes])

  const cambiar = useCallback((cambios: Partial<Ajustes>) => {
    setAjustes((a) => ({ ...a, ...cambios }))
    if (cambios.silenciado) anunciador.detener()
  }, [])

  return { ajustes, cambiar }
}
