import type { Estado, Pedido } from '../tipos'

// Los valores de la base no cambian ('Despachado', 'En preparacion'...). Aquí se
// traducen a las palabras de la casa, que son las únicas que ve el personal.

export type IdColumna = 'por-atender' | 'preparando' | 'listos'

export interface Columna {
  id: IdColumna
  titulo: string
  estados: Estado[]
  vacio: string
}

export const COLUMNAS: Columna[] = [
  {
    id: 'por-atender',
    titulo: 'Por atender',
    estados: ['Por confirmar', 'Nuevo', 'Confirmado'],
    vacio: 'No hay pedidos por ahora. Cuando llegue uno, suena y aparece aquí.',
  },
  {
    id: 'preparando',
    titulo: 'Preparando',
    estados: ['En preparacion'],
    vacio: 'No hay nada preparándose.',
  },
  {
    id: 'listos',
    titulo: 'Listos y en camino',
    estados: ['Despachado'],
    vacio: 'Aquí quedan los pedidos que ya salieron o están listos para recoger.',
  },
]

export const esFinal = (e: Estado) => e === 'Entregado' || e === 'Cancelado'
export const esActivo = (p: Pedido) => !esFinal(p.estado)

/** Pedido que nadie ha marcado como visto: se anuncia en voz alta y brilla. */
export const esSinRecibir = (p: Pedido) =>
  (p.estado === 'Nuevo' || p.estado === 'Por confirmar') && !p.recibido_en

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

/** "el pedido 7" / "el pedido de Laura" cuando no tiene número. */
export function nombrePedido(p: Pedido): string {
  if (p.consecutivo != null) return `el pedido ${p.consecutivo}`
  return `el pedido de ${p.cliente?.trim() || 'cliente sin nombre'}`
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
