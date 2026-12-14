import type { Estado, Pedido } from '../tipos'

// Los valores de la base no cambian ('Despachado', 'En preparacion'...). Aquí se
// traducen a las palabras de la casa, que son las únicas que ve el personal.

export type IdColumna = 'por-atender' | 'preparando' | 'listos'

export interface Columna {
  id: IdColumna
  titulo: string
  /** Rótulo de la pestaña en celular. */
  corto: string
  estados: Estado[]
  vacio: string
}

export const COLUMNAS: Columna[] = [
  {
    id: 'por-atender',
    titulo: 'Por atender',
    corto: 'Por atender',
    estados: ['Por confirmar', 'Nuevo', 'Confirmado'],
    vacio: 'No hay pedidos por ahora. Cuando llegue uno, suena y aparece aquí.',
  },
  {
    id: 'preparando',
    titulo: 'Preparando',
    corto: 'Preparando',
    estados: ['En preparacion'],
    vacio: 'No hay nada preparándose.',
  },
  {
    id: 'listos',
    titulo: 'Listos y en camino',
    corto: 'Listos',
    estados: ['Despachado'],
    vacio: 'Aquí quedan los pedidos que ya salieron o están listos para recoger.',
  },
]

export const esFinal = (e: Estado) => e === 'Entregado' || e === 'Cancelado'
export const esActivo = (p: Pedido) => !esFinal(p.estado)

/** Pedido que nadie ha marcado como visto: se anuncia en voz alta y brilla. */
export const esSinRecibir = (p: Pedido) =>
  (p.estado === 'Nuevo' || p.estado === 'Por confirmar') && !p.recibido_en

/** No quedó anotado (el bot no le pudo dar número): hay que llamar al cliente. */
export const esSinAnotar = (p: Pedido) => p.consecutivo == null

/** Se queda arriba de su columna hasta resolverse: por confirmar y sin anotar. */
export const vaFijoArriba = (p: Pedido) => esActivo(p) && (p.estado === 'Por confirmar' || esSinAnotar(p))

export const columnaDe = (p: Pick<Pedido, 'estado'>): IdColumna | null =>
  COLUMNAS.find((c) => c.estados.includes(p.estado))?.id ?? null

/** Lo que dice la tarjeta durante los 3 s que se queda en su sitio después del toque. */
export function textoResultado(antes: Pedido, despues: Pedido): string {
  if (antes.estado === despues.estado) return antes.recibido_en || !despues.recibido_en ? 'Listo' : 'Visto'
  switch (despues.estado) {
    case 'Confirmado':
      return antes.estado === 'Por confirmar' ? 'Quedó confirmado' : 'Pasó a Por atender'
    case 'Nuevo':
    case 'Por confirmar':
      return 'Pasó a Por atender'
    case 'En preparacion':
      return 'Pasó a Preparando'
    case 'Despachado':
      return antes.estado === 'Entregado' ? 'Volvió a Listos y en camino' : 'Pasó a Listos y en camino'
    case 'Entregado':
      return 'Quedó entregado'
    case 'Cancelado':
      return 'Quedó cancelado'
  }
}

/** El bot todavía no ha procesado el último cambio. */
export const avisandoAlCliente = (p: Pedido) => !!p.estado_bot && p.estado !== p.estado_bot

/** Dónde está el pedido, en palabras de la casa. */
export function nombreEstado(p: Pick<Pedido, 'estado' | 'tipo'>): string {
  switch (p.estado) {
    case 'Por confirmar':
      return 'Por confirmar'
    case 'Nuevo':
    case 'Confirmado':
      return 'Por atender'
    case 'En preparacion':
      return 'Preparando'
    case 'Despachado':
      return p.tipo === 'Domicilio' ? 'En camino' : 'Listo para recoger'
    case 'Entregado':
      return 'Entregado'
    case 'Cancelado':
      return 'Cancelado'
  }
}

/** "el pedido 7" / "el pedido sin anotar de Laura" cuando no tiene número. */
export function nombrePedido(p: Pedido): string {
  if (p.consecutivo != null) return `el pedido ${p.consecutivo}`
  return `el pedido sin anotar de ${p.cliente?.trim() || 'cliente sin nombre'}`
}

/** Mensaje después de un cambio: "el pedido 7 pasó a Preparando". */
export function textoCambio(p: Pedido, estado: Estado): string {
  const quien = nombrePedido(p)
  switch (estado) {
    case 'Nuevo':
    case 'Por confirmar':
      return `${quien} volvió a Por atender`
    case 'Confirmado':
      return p.estado === 'Por confirmar' ? `${quien} quedó confirmado` : `${quien} volvió a Por atender`
    case 'En preparacion':
      return `${quien} pasó a Preparando`
    case 'Despachado':
      if (p.estado === 'Entregado') return `${quien} volvió a Listos y en camino`
      return p.tipo === 'Domicilio' ? `${quien} va en camino` : `${quien} está listo para recoger`
    case 'Entregado':
      return `${quien} quedó entregado`
    case 'Cancelado':
      return `${quien} quedó cancelado`
  }
}

/** Hora que ordena el pedido dentro de su columna: la programada, o la de llegada. */
export function horaOrden(p: Pedido): number {
  return new Date(p.programado_para ?? p.creado_en).getTime()
}
