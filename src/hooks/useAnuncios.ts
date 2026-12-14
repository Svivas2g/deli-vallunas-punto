import { useCallback, useEffect, useRef, useState } from 'react'
import { anunciador } from '../audio/voz'
import { esActivo, esSinRecibir } from '../lib/estados'
import { anuncioNuevo, anuncioPendientes, anuncioProgramado, anuncioVarios, anuncioVencido } from '../lib/habla'
import type { Pedido } from '../tipos'
import type { Ajustes } from './useAjustes'

const CLAVE_RECORDADOS = 'dv-punto-recordados'
const CLAVE_VENCIDOS = 'dv-punto-vencidos'

/** Pedidos que llegan con menos de 1,5 s entre uno y otro se anuncian juntos. */
const AGRUPAR_MS = 1_500
/** Pero nunca se espera más de 5 s para decirlo. */
const AGRUPAR_MAX_MS = 5_000
/** Un programado se da por vencido un minuto después de su hora. */
const VENCIDO_TRAS_MS = 60_000

function leerSet(clave: string): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(clave) ?? '[]') as number[])
  } catch {
    return new Set()
  }
}

function guardarSet(clave: string, valores: Set<number>) {
  localStorage.setItem(clave, JSON.stringify([...valores].slice(-300)))
}

export interface Recordatorio {
  id: number
  pedido: Pedido
  /** "pronto": faltan minutos para la hora; "vencido": ya pasó la hora y no ha salido. */
  tipo: 'pronto' | 'vencido'
}

/**
 * Todo lo que suena y salta a la vista para que ningún pedido se pase:
 * - pedido nuevo (por tiempo real o descubierto en una recarga): campanazo de una,
 *   aviso grande, vibración y, cuando dejan de llegar, un solo anuncio en voz para
 *   todos los que llegaron juntos;
 * - repetición cada N segundos (contados desde que terminó de hablar) mientras haya
 *   pedidos sin ver; con cada repetición el aviso grande vuelve a salir;
 * - al abrir, se anuncian los que ya estaban sin ver;
 * - recordatorio de programados X minutos antes, y otro si pasó la hora y no ha
 *   salido (una sola vez por pedido).
 */
export function useAnuncios(pedidos: Pedido[], cargado: boolean, desbloqueado: boolean, ajustes: Ajustes) {
  /** Cola del aviso grande (ids de pedidos). */
  const [avisos, setAvisos] = useState<number[]>([])
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([])

  const vistos = useRef<Set<number> | null>(null)
  const inicialHecho = useRef(false)
  const pedidosRef = useRef(pedidos)
  pedidosRef.current = pedidos
  const ajustesRef = useRef(ajustes)
  ajustesRef.current = ajustes
  const desbloqueadoRef = useRef(desbloqueado)
  desbloqueadoRef.current = desbloqueado

  // Pedidos nuevos que esperan su anuncio en voz (para decirlos juntos).
  const porAnunciar = useRef<number[]>([])
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const primeroEn = useRef(0)

  const decirNuevos = useCallback(() => {
    temporizador.current = null
    const ids = porAnunciar.current
    porAnunciar.current = []
    if (!desbloqueadoRef.current) return
    // Solo los que siguen activos y sin ver (otro equipo pudo verlos en este rato).
    const lista = pedidosRef.current
      .filter((p) => ids.includes(p.id) && esActivo(p) && !p.recibido_en)
      .sort((a, b) => a.id - b.id)
    if (!lista.length) return
    anunciador.anunciar(lista.length === 1 ? anuncioNuevo(lista[0]) : anuncioVarios(lista), {
      campana: false,
      clave: `nuevos:${lista.map((p) => p.id).join(',')}`,
      pedidos: lista.map((p) => p.id),
    })
  }, [])

  // 1. Pedidos nuevos.
  useEffect(() => {
    if (!cargado) return
    if (vistos.current === null) {
      // Primera carga: se registran; los que estén sin ver se anuncian al activar el sonido.
      vistos.current = new Set(pedidos.map((p) => p.id))
      return
    }
    const nuevos = pedidos.filter((p) => !vistos.current!.has(p.id))
    if (!nuevos.length) return
    nuevos.forEach((p) => vistos.current!.add(p.id))
    const anunciables = nuevos.filter((p) => esActivo(p) && !p.recibido_en).sort((a, b) => a.id - b.id)
    if (!anunciables.length) return

    setAvisos((cola) => [...cola, ...anunciables.map((p) => p.id).filter((id) => !cola.includes(id))])
    try {
      navigator.vibrate?.([400, 150, 400, 150, 700])
    } catch {
      /* no todos los equipos vibran */
    }
    if (!desbloqueado || !inicialHecho.current) return

    // El campanazo suena de una; la voz espera a que dejen de llegar para decirlos juntos.
    const ahora = Date.now()
    if (!porAnunciar.current.length) {
      primeroEn.current = ahora
      anunciador.anunciar([], { campana: true, clave: 'campana-nuevos' })
    }
    porAnunciar.current.push(...anunciables.map((p) => p.id))
    if (temporizador.current) clearTimeout(temporizador.current)
    const espera = Math.max(0, Math.min(AGRUPAR_MS, primeroEn.current + AGRUPAR_MAX_MS - ahora))
    temporizador.current = setTimeout(decirNuevos, espera)
  }, [pedidos, cargado, desbloqueado, decirNuevos])

  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current)
    },
    [],
  )

  // 2. Al activar el sonido: anunciar los que ya estaban sin ver.
  useEffect(() => {
    if (!desbloqueado || !cargado || inicialHecho.current) return
    inicialHecho.current = true
    const sinRecibir = pedidosRef.current.filter(esSinRecibir).sort((a, b) => a.id - b.id)
    if (!sinRecibir.length) return
    const frases = sinRecibir.length === 1 ? anuncioNuevo(sinRecibir[0]) : anuncioPendientes(sinRecibir)
    anunciador.anunciar(frases, { campana: true, clave: 'pendientes', pedidos: sinRecibir.map((p) => p.id) })
    // Y el aviso grande de una vez, sin esperar a la primera repetición.
    setAvisos((cola) => [...cola, ...sinRecibir.map((p) => p.id).filter((id) => !cola.includes(id))])
  }, [desbloqueado, cargado])

  // 3. Repetición y 4. recordatorio de programados (un solo reloj).
  useEffect(() => {
    if (!desbloqueado) return
    const reloj = setInterval(() => {
      const ahora = Date.now()
      const lista = pedidosRef.current
      const { repetirCadaSeg, recordatorioMin, silenciado } = ajustesRef.current

      const pendientes = lista.filter(esSinRecibir).sort((a, b) => a.id - b.id)
      if (
        pendientes.length &&
        !anunciador.ocupado &&
        !porAnunciar.current.length &&
        ahora - anunciador.ultimoFin >= repetirCadaSeg * 1000
      ) {
        if (!silenciado) {
          anunciador.anunciar(anuncioPendientes(pendientes), {
            campana: true,
            clave: 'pendientes',
            pedidos: pendientes.map((p) => p.id),
          })
        } else {
          // En silencio igual se cuenta el tiempo, para que el aviso grande vuelva.
          anunciador.ultimoFin = ahora
        }
        // El aviso grande vuelve a salir con cada repetición, mientras sigan sin ver.
        setAvisos((cola) => [...cola, ...pendientes.map((p) => p.id).filter((id) => !cola.includes(id))])
      }

      const activos = lista.filter((p) =>
        p.programado_para && ['Por confirmar', 'Nuevo', 'Confirmado', 'En preparacion'].includes(p.estado),
      )
      if (!activos.length) return

      // Faltan pocos minutos para la hora.
      const recordados = leerSet(CLAVE_RECORDADOS)
      for (const p of activos) {
        if (recordados.has(p.id)) continue
        const falta = new Date(p.programado_para!).getTime() - ahora
        if (falta > recordatorioMin * 60_000 || falta < 0) continue
        recordados.add(p.id)
        guardarSet(CLAVE_RECORDADOS, recordados)
        setRecordatorios((r) => [...r.filter((x) => x.id !== p.id), { id: p.id, pedido: p, tipo: 'pronto' }])
        if (!silenciado) anunciador.anunciar(anuncioProgramado(p), { clave: `programado:${p.id}`, pedidos: [p.id] })
      }

      // Ya pasó la hora y no ha salido. Los que llegaron después de su hora ya lo
      // dijeron al llegar ("Era para…, ya pasó la hora").
      const vencidos = leerSet(CLAVE_VENCIDOS)
      const recienVencidos: Pedido[] = []
      for (const p of activos) {
        if (vencidos.has(p.id)) continue
        const hora = new Date(p.programado_para!).getTime()
        if (ahora - hora < VENCIDO_TRAS_MS) continue
        vencidos.add(p.id)
        guardarSet(CLAVE_VENCIDOS, vencidos)
        if (new Date(p.creado_en).getTime() >= hora) continue
        recienVencidos.push(p)
      }
      if (recienVencidos.length) {
        const ids = recienVencidos.map((p) => p.id)
        setRecordatorios((r) => [
          ...r.filter((x) => !ids.includes(x.id)),
          ...recienVencidos.map((p) => ({ id: p.id, pedido: p, tipo: 'vencido' as const })),
        ])
        if (!silenciado) anunciador.anunciar(anuncioVencido(recienVencidos), { clave: `vencido:${ids.join(',')}`, pedidos: ids })
      }
    }, 1000)
    return () => clearInterval(reloj)
  }, [desbloqueado])

  const descartarAviso = useCallback((id: number) => setAvisos((cola) => cola.filter((x) => x !== id)), [])
  const descartarRecordatorio = useCallback((id: number) => setRecordatorios((r) => r.filter((x) => x.id !== id)), [])
  const descartarRecordatorios = useCallback(() => setRecordatorios([]), [])

  /**
   * Alguien tocó "Ya lo vi": se saca de la cola de voz lo que hablaba solo de ese
   * pedido y, si ya no queda ninguno sin ver, se corta lo que se esté diciendo.
   */
  const pedidoVisto = useCallback((id: number) => {
    const quedanSinVer = pedidosRef.current.filter((p) => p.id !== id && esSinRecibir(p)).map((p) => p.id)
    porAnunciar.current = porAnunciar.current.filter((x) => x !== id)
    if (!quedanSinVer.length) {
      porAnunciar.current = []
      if (temporizador.current) clearTimeout(temporizador.current)
      temporizador.current = null
      anunciador.detener()
      return
    }
    // Solo los anuncios de pedidos nuevos o sin ver; los recordatorios se quedan.
    anunciador.quitar(
      (a) =>
        (a.clave === 'pendientes' || !!a.clave?.startsWith('nuevos:')) &&
        !!a.pedidos?.length &&
        a.pedidos.every((x) => !quedanSinVer.includes(x)),
    )
  }, [])

  return { avisos, descartarAviso, recordatorios, descartarRecordatorio, descartarRecordatorios, pedidoVisto }
}
