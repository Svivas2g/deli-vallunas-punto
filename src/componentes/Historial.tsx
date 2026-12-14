import { AnimatePresence } from 'motion/react'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { hoyBogota, normalizar } from '../lib/formato'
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

  return (
    <PanelLateral abierto={abierto} titulo="Entregados y cancelados de hoy" alCerrar={alCerrar}>
      <p className="historial-resumen">
        Hoy van <strong>{entregados.length}</strong> {entregados.length === 1 ? 'entregado' : 'entregados'} y{' '}
        <strong>{delDia.length - entregados.length}</strong>{' '}
        {delDia.length - entregados.length === 1 ? 'cancelado' : 'cancelados'}.
      </p>
      <label className="buscador">
        <span className="buscador-etiqueta">Buscar por nombre, teléfono o número de pedido</span>
        <span className="buscador-campo">
          <Search aria-hidden />
          <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </span>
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
              ? 'Ningún pedido entregado o cancelado coincide con esa búsqueda. Los que siguen abiertos están en el tablero (o en «Buscar un pedido», arriba).'
              : 'Todavía no hay pedidos entregados ni cancelados hoy.'}
          </p>
        )}
      </div>
    </PanelLateral>
  )
}
