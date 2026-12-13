import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { EMAIL_PUNTO } from '../config'
import { supabase } from '../lib/supabase'

/** Sesión del usuario del punto (persistente en este equipo). */
export function useSesion() {
  const [sesion, setSesion] = useState<Session | null>(null)
  const [revisada, setRevisada] = useState(false)

  useEffect(() => {
    let vivo = true
    supabase.auth.getSession().then(({ data }) => {
      if (!vivo) return
      setSesion(data.session)
      setRevisada(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_evento, nueva) => {
      setSesion(nueva)
      setRevisada(true)
    })
    return () => {
      vivo = false
      data.subscription.unsubscribe()
    }
  }, [])

  const ingresar = useCallback(async (clave: string): Promise<string | null> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: EMAIL_PUNTO, password: clave })
      if (!error) return null
      if (/invalid login credentials/i.test(error.message)) return 'Esa no es la clave del punto. Revísala e intenta otra vez.'
      if (/fetch|network/i.test(error.message)) return 'No hay conexión a internet. Revisa el wifi del punto e intenta otra vez.'
      return `No se pudo ingresar: ${error.message}`
    } catch {
      return 'No hay conexión a internet. Revisa el wifi del punto e intenta otra vez.'
    }
  }, [])

  const salir = useCallback(async () => {
    await supabase.auth.signOut()
  }, [])

  return { sesion, revisada, ingresar, salir }
}
