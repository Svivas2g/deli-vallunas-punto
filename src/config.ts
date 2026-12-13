// Configuración pública de la pantalla del punto.
//
// La URL y la llave publicable de Supabase son públicas por diseño: cualquiera que
// abra la página las puede ver. La seguridad está en las políticas RLS de la tabla
// `pedidos` (el usuario del punto solo lee y actualiza unas columnas) y en la clave
// del punto, que NUNCA va en este archivo ni en el repositorio.

export const SUPABASE_URL = 'https://hlomqkhimcelbrlrtuzt.supabase.co'
export const SUPABASE_LLAVE_PUBLICABLE = 'sb_publishable_Z99fwfeyRvUYkESxtLfOIQ_9C7MspjX'

/** Usuario fijo del punto. La pantalla de ingreso solo pide la clave. */
export const EMAIL_PUNTO = 'punto@delivallunas.app'

export const ZONA_HORARIA = 'America/Bogota'
export const CIUDAD_MAPAS = 'Cali'

/** Valores por defecto de los ajustes (el personal los puede cambiar en Ajustes). */
export const AJUSTES_INICIALES = {
  /** Cada cuántos segundos se repite el anuncio de pedidos sin recibir. */
  repetirCadaSeg: 30,
  /** Cuántos minutos antes de la hora programada se recuerda un pedido. */
  recordatorioMin: 45,
  /** Velocidad de la voz (1 = normal del navegador; 0,9 se entiende mejor). */
  velocidadVoz: 0.9,
}

/** Red de seguridad: recarga completa aunque el tiempo real esté funcionando. */
export const RECARGA_CADA_MS = 60_000

/** Cuánto dura en pantalla el aviso grande de pedido nuevo si nadie lo toca. */
export const AVISO_GRANDE_MS = 6_500

/** Cuánto tiempo se puede deshacer el último toque. */
export const DESHACER_MS = 8_000
