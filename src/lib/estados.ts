import type { Estado, Pedido } from '../tipos'

export const ESTADOS: Estado[] = [
  'Por confirmar',
  'Nuevo',
  'Confirmado',
  'En preparacion',
  'Despachado',
  'Entregado',
  'Cancelado',
]

export type IdColumna = 'por-confirmar' | 'nuevos' | 'preparacion' | 'listos'

export interface Columna {
  id: IdColumna
  titulo: string
  tituloCorto: string
  estados: Estado[]
  vacio: string
}

export const COLUMNAS: Columna[] = [
  {
    id: 'por-confirmar',
    titulo: 'Por confirmar',
    tituloCorto: 'Por confirmar',
    estados: ['Por confirmar'],
    vacio: 'Nada por confirmar. Los pedidos fuera de horario o muy grandes llegan aquí.',
  },
  {
    id: 'nuevos',
    titulo: 'Nuevos',
    tituloCorto: 'Nuevos',
    estados: ['Nuevo', 'Confirmado'],
    vacio: 'Sin pedidos por ahora. Apenas llegue uno, te aviso en voz alta.',
  },
  {
    id: 'preparacion',
    titulo: 'En preparación',
    tituloCorto: 'Preparando',
    estados: ['En preparacion'],
    vacio: 'No hay nada en la cocina.',
  },
  {
    id: 'listos',
    titulo: 'Listos / En camino',
    tituloCorto: 'Listos',
    estados: ['Despachado'],
    vacio: 'Cuando despaches un pedido, queda aquí hasta que lo entreguen.',
  },
]

export const esFinal = (e: Estado) => e === 'Entregado' || e === 'Cancelado'
export const esActivo = (p: Pedido) => !esFinal(p.estado)

/** Pedido que todavía nadie ha marcado como recibido: se anuncia y brilla. */
export const esSinRecibir = (p: Pedido) =>
  (p.estado === 'Nuevo' || p.estado === 'Por confirmar') && !p.recibido_en

/** El bot todavía no ha procesado el último cambio de estado. */
export const avisandoAlCliente = (p: Pedido) =>
  !!p.estado_bot && p.estado !== p.estado_bot

/** Nombre del estado tal como lo lee el personal. */
export function nombreEstado(p: Pick<Pedido, 'estado' | 'tipo'>): string {
  switch (p.estado) {
    case 'En preparacion':
      return 'En preparación'
    case 'Despachado':
      return p.tipo === 'Domicilio' ? 'En camino' : 'Listo para recoger'
    default:
      return p.estado
  }
}

/** Nombre de un estado para el menú de corrección. */
export function nombreEstadoMenu(e: Estado, tipo: Pedido['tipo']): string {
  if (e === 'Despachado') return tipo === 'Domicilio' ? 'Despachado (en camino)' : 'Listo para recoger'
  if (e === 'En preparacion') return 'En preparación'
  return e
}

/** Hora que ordena el pedido dentro de su columna: la programada, o la de llegada. */
export function horaOrden(p: Pedido): number {
  return new Date(p.programado_para ?? p.creado_en).getTime()
}
