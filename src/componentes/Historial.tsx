import { AnimatePresence } from 'motion/react'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { hoyBogota, normalizar, pesos } from '../lib/formato'
import type { Pedido } from '../tipos'
import { PanelLateral } from './PanelLateral'
import { TarjetaPedido, type AccionesPedido } from './TarjetaPedido'

/** Entregados y cancelados de hoy, con búsqueda por nombre, teléfono o número. */
export function Historial({
  abierto,
  alCerrar,
  pedidos,
  acciones,
}: {
  abierto: boolean
  alCerrar: () => void
  pedidos: Pedido[]
  acciones: AccionesPedido
}) {
  const [busqueda, setBusqueda] = useState('')
  const hoy = hoyBogota()

  const delDia = useMemo(
    () =>
      pedidos
        .filter((p) => p.fecha === hoy && (p.estado === 'Entregado' || p.estado === 'Cancelado'))
        .sort((a, b) => new Date(b.actualizado_en ?? b.creado_en).getTime() - new Date(a.actualizado_en ?? a.creado_en).getTime()),
    [pedidos, hoy],
  )

  const filtrados = useMemo(() => {
    const q = normalizar(busqueda.replace(/^#/, ''))
    if (!q) return delDia
    const digitos = q.replace(/\D/g, '')
    return delDia.filter(
      (p) =>
        normalizar(p.cliente ?? '').includes(q) ||
        (digitos.length >= 3 && (p.telefono ?? '').includes(digitos)) ||
        String(p.consecutivo ?? '') === q,
    )
  }, [delDia, busqueda])

  const entregados = delDia.filter((p) => p.estado === 'Entregado')
  const ventaEntregada = entregados.reduce((s, p) => s + (p.subtotal ?? 0), 0)

  return (
    <PanelLateral abierto={abierto} titulo="Historial de hoy" alCerrar={alCerrar}>
      <div className="historial-resumen">
        <span>
          <strong>{entregados.length}</strong> entregados
        </span>
        <span>
          <strong>{delDia.length - entregados.length}</strong> cancelados
        </span>
        <span>
          <strong>{pesos(ventaEntregada)}</strong> entregado
        </span>
      </div>
      <label className="buscador">
        <Search aria-hidden />
        <span className="solo-lector">Buscar en el historial</span>
        <input
          type="search"
          placeholder="Nombre, teléfono o número"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </label>
      <div className="historial-lista">
        <AnimatePresence mode="popLayout">
          {filtrados.map((p) => (
            <TarjetaPedido key={p.id} p={p} acciones={acciones} />
          ))}
        </AnimatePresence>
        {!filtrados.length && (
          <p className="columna-vacia">
            {delDia.length
              ? 'Ningún pedido de hoy coincide con esa búsqueda.'
              : 'Todavía no hay pedidos entregados ni cancelados hoy.'}
          </p>
        )}
      </div>
    </PanelLateral>
  )
}
