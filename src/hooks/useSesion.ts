import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMAIL_PUNTO } from '../config'
import { supabase } from '../lib/supabase'

// Marca de "este equipo estaba adentro". Si al abrir no hay sesión pero la marca
// sigue, la sesión se perdió sin que nadie tocara "Salir" (se venció, la borraron o
// la cerró otro equipo): la pantalla de la clave lo dice en rojo.
const CLAVE_ADENTRO = 'dv-punto-adentro'

/** Sesión del usuario del punto (persistente en este equipo). */
export function useSesion() {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [revisada, setRevisada] = useState(false)
  /** La sesión se cerró sola, sin que nadie tocara "Salir". */
  const [perdida, setPerdida] = useState(false)
  const saliendo = useRef(false)
  const anterior = useRef<Session | null>(null)

  useEffect(() => {
    let vivo = true
    const aplicar = (nueva: Session | null) => {
      const antes = anterior.current
      anterior.current = nueva
      if (nueva) {
        localStorage.setItem(CLAVE_ADENTRO, '1')
        setPerdida(false)
      } else if (!saliendo.current && (antes || localStorage.getItem(CLAVE_ADENTRO) === '1')) {
        setPerdida(true)
      }
      setSesion(nueva)
      setRevisada(true)
    }
    supabase.auth.getSession().then(({ data }) => {
      if (vivo) aplicar(data.session)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => aplicar(nueva))
    return () => {
      vivo = false
      data.subscription.unsubscribe()
    }
  }, [])

  const ingresar = useCallback(async (clave: string): Promise<string | null> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: EMAIL_PUNTO, password: clave })
      if (!error) {
        saliendo.current = false
        setPerdida(false)
        return null
      }
      if (/invalid login credentials/i.test(error.message)) return 'Esa no es la clave del punto. Revísala e intenta otra vez.'
      if (/fetch|network/i.test(error.message)) return 'No hay internet. Revisa el wifi del punto e intenta otra vez.'
      return 'No se pudo entrar. Espera un momento e intenta otra vez.'
    } catch {
      return 'No hay internet. Revisa el wifi del punto e intenta otra vez.'
    }
  }, [])

  /**
   * "Salir de este equipo": cierra SOLO este equipo. Todos los equipos comparten el
   * usuario del punto; con el alcance global (el de supabase por defecto) se caían
   * también la TV y las tabletas en la siguiente renovación de la sesión.
   */
  const salir = useCallback(async () => {
    saliendo.current = true
    localStorage.removeItem(CLAVE_ADENTRO)
    setPerdida(false)
    await supabase.auth.signOut({ scope: 'local' })
  }, [])

  /** La base rechazó la sesión (401): se cierra aquí y se avisa como sesión perdida. */
  const sesionRechazada = useCallback(async () => {
    if (saliendo.current) return
    await supabase.auth.signOut({ scope: 'local' })
  }, [])

  return { sesion, revisada, perdida, ingresar, salir, sesionRechazada }
}
