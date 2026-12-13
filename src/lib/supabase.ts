import { createClient } from '@supabase/supabase-js'
import { SUPABASE_LLAVE_PUBLICABLE, SUPABASE_URL } from '../config'

// Sesión persistente: supabase-js la guarda en localStorage y la renueva sola,
// así el personal ingresa la clave una sola vez por equipo.
export const supabase = createClient(SUPABASE_URL, SUPABASE_LLAVE_PUBLICABLE, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    storageKey: 'dv-punto-sesion',
  },
  realtime: {
    params: { eventsPerSecond: 10 },
  },
})
