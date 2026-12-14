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

/** Cuánto dura en pantalla el aviso grande si nadie lo toca. Vuelve a salir con
 *  cada repetición de la voz mientras el pedido siga sin ver. */
export const AVISO_GRANDE_MS = 15_000

/** Cuánto tiempo se puede deshacer cada cambio (se apilan hasta 3). */
export const DESHACER_MS = 15_000

/** Después de un toque, los botones del paso no responden durante este tiempo
 *  (evita que un doble toque cambie también el pedido de al lado). */
export const BLOQUEO_TOQUE_MS = 800

/** La tarjeta que cambió se queda en su sitio este tiempo, diciendo a dónde pasó. */
export const QUEDARSE_MS = 3_000

/** Un pedido recién entregado se queda en "Listos y en camino", en gris. */
export const ENTREGADO_VISIBLE_MS = 5 * 60_000

/** Valor del domicilio: por encima de esto se pide confirmación, y no se acepta
 *  nada mayor que el tope (en Cali un domicilio vale miles de pesos). */
export const DOMICILIO_CONFIRMAR = 30_000
export const DOMICILIO_TOPE = 50_000
