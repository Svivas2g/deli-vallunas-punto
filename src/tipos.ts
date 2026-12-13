// Tipos de la tabla public.pedidos (no cambiar: el esquema lo maneja el bot).

export type Estado =
  | 'Por confirmar'
  | 'Nuevo'
  | 'Confirmado'
  | 'En preparacion'
  | 'Despachado'
  | 'Entregado'
  | 'Cancelado'

export type TipoPedido = 'Domicilio' | 'Punto fisico'
export type EstadoDomicilio = 'Por cotizar' | 'Confirmado' | 'No aplica'
export type EstadoPago = 'Pendiente' | 'Pagado'

export interface LineaPedido {
  codigo?: string | null
  nombre: string
  cantidad: number
  precio_unitario?: number | null
  subtotal?: number | null
  nota?: string | null
}

export interface Pedido {
  id: number
  fecha: string
  consecutivo: number | null
  creado_en: string
  cliente: string | null
  telefono: string | null
  tipo: TipoPedido
  direccion: string | null
  detalle: string | null
  lineas: LineaPedido[] | null
  subtotal: number
  valor_domicilio: number | null
  estado_domicilio: EstadoDomicilio
  total: number
  forma_pago: string | null
  estado_pago: EstadoPago
  estado: Estado
  observaciones: string | null
  programado_para: string | null
  por_confirmar: boolean
  en_hoja: boolean
  recibido_en: string | null
  estado_bot: string | null
  aviso_ok: boolean | null
  aviso_mensaje: string | null
  aviso_en: string | null
  actualizado_en: string | null
}

/** Columnas que el usuario del punto puede modificar (RLS). */
export type CambioPedido = Partial<
  Pick<Pedido, 'estado' | 'valor_domicilio' | 'estado_domicilio' | 'estado_pago' | 'recibido_en'>
>
