import { useCallback, useEffect, useRef, useState } from 'react'
import { anunciador } from '../audio/voz'
import { esActivo, esSinRecibir } from '../lib/estados'
import { anuncioNuevo, anuncioPendientes, anuncioProgramado } from '../lib/habla'
import type { Pedido } from '../tipos'
import type { Ajustes } from './useAjustes'

const CLAVE_RECORDADOS = 'dv-punto-recordados'

function leerRecordados(): Set<number> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLAVE_RECORDADOS) ?? '[]') as number[])
  } catch {
    return new Set()
  }
}

export interface Recordatorio {
  id: number
  pedido: Pedido
}

/**
 * Todo lo que suena y salta a la vista para que ningún pedido se pase:
 * - pedido nuevo (por tiempo real o descubierto en una recarga): campanazo, voz,
 *   aviso grande y vibración;
 * - repetición cada N segundos mientras haya pedidos sin recibir;
 * - al abrir, se anuncian los que ya estaban sin recibir;
 * - recordatorio de programados X minutos antes (una sola vez por pedido).
 */
export function useAnuncios(pedidos: Pedido[], cargado: boolean, desbloqueado: boolean, ajustes: Ajustes) {
  const [avisos, setAvisos] = useState<Pedido[]>([])
  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([])

  const vistos = useRef<Set<number> | null>(null)
  const inicialHecho = useRef(false)
  const ultimoAnuncio = useRef(0)
  const pedidosRef = useRef(pedidos)
  pedidosRef.current = pedidos
  const ajustesRef = useRef(ajustes)
  ajustesRef.current = ajustes

  const anunciar = useCallback((frases: string[]) => {
    ultimoAnuncio.current = Date.now()
    return anunciador.anunciar(frases, { campana: true })
  }, [])

  // 1. Pedidos nuevos.
  useEffect(() => {
    if (!cargado) return
    if (vistos.current === null) {
      // Primera carga: se registran; los que estén sin recibir se anuncian al activar el sonido.
      vistos.current = new Set(pedidos.map((p) => p.id))
      return
    }
    const nuevos = pedidos.filter((p) => !vistos.current!.has(p.id))
    if (!nuevos.length) return
    nuevos.forEach((p) => vistos.current!.add(p.id))
    const anunciables = nuevos.filter(esActivo).sort((a, b) => a.id - b.id)
    if (!anunciables.length) return

    setAvisos((cola) => [...cola, ...anunciables])
    try {
      navigator.vibrate?.([400, 150, 400, 150, 700])
    } catch {
      /* no todos los equipos vibran */
    }
    if (desbloqueado && inicialHecho.current) {
      for (const p of anunciables) anunciar(anuncioNuevo(p))
    }
  }, [pedidos, cargado, desbloqueado, anunciar])

  // 2. Al activar el sonido: anunciar los que ya estaban sin recibir.
  useEffect(() => {
    if (!desbloqueado || !cargado || inicialHecho.current) return
    inicialHecho.current = true
    const sinRecibir = pedidosRef.current.filter(esSinRecibir).sort((a, b) => a.id - b.id)
    if (!sinRecibir.length) return
    if (sinRecibir.length <= 3) sinRecibir.forEach((p) => anunciar(anuncioNuevo(p)))
    else anunciar(anuncioPendientes(sinRecibir))
  }, [desbloqueado, cargado, anunciar])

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
        !silenciado &&
        !anunciador.ocupado &&
        ahora - ultimoAnuncio.current >= repetirCadaSeg * 1000
      ) {
        anunciar(anuncioPendientes(pendientes))
      }

      const recordados = leerRecordados()
      for (const p of lista) {
        if (!p.programado_para || recordados.has(p.id)) continue
        if (!['Por confirmar', 'Nuevo', 'Confirmado', 'En preparacion'].includes(p.estado)) continue
        const falta = new Date(p.programado_para).getTime() - ahora
        if (falta > recordatorioMin * 60_000 || falta < -30 * 60_000) continue
        recordados.add(p.id)
        localStorage.setItem(CLAVE_RECORDADOS, JSON.stringify([...recordados].slice(-300)))
        setRecordatorios((r) => [...r.filter((x) => x.id !== p.id), { id: p.id, pedido: p }])
        if (!silenciado) anunciar(anuncioProgramado(p))
      }
    }, 1000)
    return () => clearInterval(reloj)
  }, [desbloqueado, anunciar])

  const descartarAviso = useCallback((id: number) => setAvisos((cola) => cola.filter((p) => p.id !== id)), [])
  const descartarRecordatorio = useCallback(
    (id: number) => setRecordatorios((r) => r.filter((x) => x.id !== id)),
    [],
  )

  return { avisos, descartarAviso, recordatorios, descartarRecordatorio }
}
