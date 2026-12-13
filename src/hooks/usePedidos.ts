import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RECARGA_CADA_MS } from '../config'
import { hoyBogota, sumarDias } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { CambioPedido, Pedido } from '../tipos'

/** `a` tiene una actualización posterior a la de `b` (según actualizado_en). */
function esMasNuevo(a: Pedido, b: Pedido): boolean {
  if (!a.actualizado_en || !b.actualizado_en) return false
  return new Date(a.actualizado_en).getTime() > new Date(b.actualizado_en).getTime()
}

export type EstadoConexion = 'en-linea' | 'reconectando' | 'sin-conexion'

type EstadoCanal = 'conectando' | 'suscrito' | 'caido'

/** Ajusta el total cuando cambia el domicilio (en la base es una columna generada). */
function conTotal(p: Pedido): Pedido {
  return { ...p, total: (p.subtotal ?? 0) + (p.valor_domicilio ?? 0) }
}

/**
 * Pedidos en vivo: carga inicial, tiempo real (INSERT y UPDATE), recarga completa
 * cada 60 s como red de seguridad, recarga al reconectar, y cambios optimistas con
 * reversa si la base los rechaza.
 */
export function usePedidos(activo: boolean, alFallar: (mensaje: string) => void) {
  const [mapa, setMapaEstado] = useState<Map<number, Pedido>>(() => new Map())
  // Copia síncrona del mapa: los cambios optimistas necesitan leer el valor actual
  // sin esperar al siguiente render.
  const mapaRef = useRef(mapa)
  const setMapa = useCallback((f: (m: Map<number, Pedido>) => Map<number, Pedido>) => {
    const nuevo = f(mapaRef.current)
    if (nuevo === mapaRef.current) return
    mapaRef.current = nuevo
    setMapaEstado(nuevo)
  }, [])
  const [cargado, setCargado] = useState(false)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [canal, setCanal] = useState<EstadoCanal>('conectando')
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const [ultimaCarga, setUltimaCarga] = useState<number | null>(null)

  // Cambios que la pantalla mandó y la base todavía no confirma: se aplican encima
  // de cualquier recarga para que la tarjeta no "salte" hacia atrás.
  const enVuelo = useRef(new Map<number, CambioPedido>())
  const cargando = useRef(false)
  const alFallarRef = useRef(alFallar)
  alFallarRef.current = alFallar

  const recargar = useCallback(async () => {
    if (cargando.current) return
    cargando.current = true
    try {
      const ayer = sumarDias(hoyBogota(), -1)
      const ahora = new Date().toISOString()
      const { data, error } = await supabase
        .from('pedidos')
        .select('*')
        .or(`fecha.gte.${ayer},estado.not.in.(Entregado,Cancelado),programado_para.gte.${ahora}`)
        .order('creado_en', { ascending: true })
        .limit(1000)
      if (error) throw error
      setMapa((m) => {
        const nuevo = new Map<number, Pedido>()
        for (const fila of (data ?? []) as Pedido[]) {
          const viejo = m.get(fila.id)
          // Si el tiempo real ya trajo una versión más nueva mientras se cargaba, se conserva.
          const base = viejo && esMasNuevo(viejo, fila) ? viejo : fila
          const pendiente = enVuelo.current.get(fila.id)
          nuevo.set(fila.id, pendiente ? conTotal({ ...base, ...pendiente }) : base)
        }
        return nuevo
      })
      setErrorCarga(null)
      setCargado(true)
      setUltimaCarga(Date.now())
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)
      console.warn('No se pudieron cargar los pedidos:', mensaje)
      setErrorCarga('No se pudieron traer los pedidos.')
    } finally {
      cargando.current = false
    }
  }, [setMapa])

  const aplicarFila = useCallback((fila: Pedido) => {
    setMapa((m) => {
      const nuevo = new Map(m)
      const viejo = m.get(fila.id)
      if (viejo && esMasNuevo(viejo, fila)) return m
      const pendiente = enVuelo.current.get(fila.id)
      // Se mezcla con lo que había: si la base omite columnas grandes sin cambios
      // en el aviso de tiempo real, se conservan.
      nuevo.set(fila.id, conTotal({ ...(viejo ?? ({} as Pedido)), ...fila, ...(pendiente ?? {}) }))
      return nuevo
    })
  }, [setMapa])

  // Carga inicial + tiempo real.
  useEffect(() => {
    if (!activo) return
    let caido = false
    recargar()
    const ch = supabase
      .channel('pedidos-punto')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pedidos' }, (carga) =>
        aplicarFila(carga.new as Pedido),
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pedidos' }, (carga) =>
        aplicarFila(carga.new as Pedido),
      )
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'pedidos' }, (carga) => {
        const id = (carga.old as { id?: number }).id
        if (id == null) return
        setMapa((m) => {
          if (!m.has(id)) return m
          const nuevo = new Map(m)
          nuevo.delete(id)
          return nuevo
        })
      })
      .subscribe((estado) => {
        if (estado === 'SUBSCRIBED') {
          setCanal('suscrito')
          if (caido) recargar() // volvió la conexión: traer lo que se haya perdido
          caido = false
        } else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT' || estado === 'CLOSED') {
          setCanal('caido')
          caido = true
        }
      })
    return () => {
      supabase.removeChannel(ch)
    }
  }, [activo, recargar, aplicarFila, setMapa])

  // Red de seguridad: recarga cada 60 s, al volver la red y al volver a la pestaña.
  useEffect(() => {
    if (!activo) return
    const intervalo = setInterval(recargar, RECARGA_CADA_MS)
    const alConectar = () => {
      setEnLinea(true)
      recargar()
    }
    const alDesconectar = () => setEnLinea(false)
    const alVolver = () => {
      if (document.visibilityState === 'visible') recargar()
    }
    window.addEventListener('online', alConectar)
    window.addEventListener('offline', alDesconectar)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(intervalo)
      window.removeEventListener('online', alConectar)
      window.removeEventListener('offline', alDesconectar)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [activo, recargar])

  /** Cambio optimista: se ve de una; si la base lo rechaza, se devuelve y se avisa. */
  const actualizar = useCallback(
    async (id: number, cambios: CambioPedido): Promise<boolean> => {
      const previo = mapaRef.current.get(id)
      if (!previo) return false
      const parche: CambioPedido = { ...cambios }
      // Cualquier cambio de estado hecho desde la pantalla cuenta como recibido
      // (va en el mismo UPDATE).
      if (parche.estado && !previo.recibido_en && !parche.recibido_en) {
        parche.recibido_en = new Date().toISOString()
      }
      enVuelo.current.set(id, { ...(enVuelo.current.get(id) ?? {}), ...parche })
      setMapa((m) => {
        const actual = m.get(id)
        if (!actual) return m
        const nuevo = new Map(m)
        nuevo.set(id, conTotal({ ...actual, ...parche }))
        return nuevo
      })

      const { data, error } = await supabase.from('pedidos').update(parche).eq('id', id).select().single()
      enVuelo.current.delete(id)

      if (error || !data) {
        setMapa((m) => {
          const actual = m.get(id)
          if (!actual) return m
          const revertido = { ...actual }
          for (const clave of Object.keys(parche) as (keyof CambioPedido)[]) {
            ;(revertido as Record<string, unknown>)[clave] = previo[clave]
          }
          const nuevo = new Map(m)
          nuevo.set(id, conTotal(revertido))
          return nuevo
        })
        const motivo = error?.message ?? 'la base no devolvió el pedido'
        console.warn('No se guardó el cambio:', motivo)
        alFallarRef.current(
          /fetch|network/i.test(motivo)
            ? 'No se guardó: no hay internet. El pedido quedó como estaba. Intenta otra vez cuando vuelva.'
            : 'No se guardó el cambio. El pedido quedó como estaba. Intenta otra vez.',
        )
        return false
      }
      aplicarFila(data as Pedido)
      return true
    },
    [aplicarFila, setMapa],
  )

  const pedidos = useMemo(() => [...mapa.values()], [mapa])

  const conexion: EstadoConexion = !enLinea
    ? 'sin-conexion'
    : canal === 'suscrito'
      ? 'en-linea'
      : errorCarga && canal === 'caido'
        ? 'sin-conexion'
        : 'reconectando'

  return { pedidos, cargado, errorCarga, conexion, ultimaCarga, recargar, actualizar }
}
