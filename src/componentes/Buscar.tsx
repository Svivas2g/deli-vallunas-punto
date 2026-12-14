import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { COLUMNAS, esActivo } from '../lib/estados'
import { normalizar } from '../lib/formato'
import type { Pedido } from '../tipos'
import { PanelLateral } from './PanelLateral'
import { TarjetaPedido, type AccionesPedido } from './TarjetaPedido'

function dondeEsta(p: Pedido): string {
  if (p.estado === 'Entregado') return 'Ya se entregó'
  if (p.estado === 'Cancelado') return 'Se canceló'
  const col = COLUMNAS.find((c) => c.estados.includes(p.estado))
  return col ? `Está en ${col.titulo}` : ''
}

/**
 * "Buscar un pedido": busca en todos los pedidos cargados (los que siguen abiertos y
 * los entregados o cancelados de hoy y de ayer) por número, nombre o teléfono. Un
 * pedido abierto lleva a su tarjeta en el tablero; uno terminado se abre aquí.
 */
export function Buscar({
  abierto,
  alCerrar,
  pedidos,
  acciones,
  alIrA,
}: {
  abierto: boolean
  alCerrar: () => void
  pedidos: Pedido[]
  acciones: AccionesPedido
  alIrA: (id: number) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [desplegado, setDesplegado] = useState<number | null>(null)
  const campo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!abierto) return
    setBusqueda('')
    setDesplegado(null)
    // Después del foco que pone el panel en "Cerrar".
    const t = setTimeout(() => campo.current?.focus(), 120)
    return () => clearTimeout(t)
  }, [abierto])

  const resultados = useMemo(() => {
    const q = normalizar(busqueda.replace(/^#/, ''))
    if (!q) return []
    const digitos = q.replace(/\D/g, '')
    const esNumero = /^\d+$/.test(q)
    return pedidos
      .map((p) => {
        const numero = esNumero && String(p.consecutivo ?? '') === q
        const nombre = normalizar(p.cliente ?? '').includes(q)
        const telefono = digitos.length >= 3 && (p.telefono ?? '').replace(/\D/g, '').includes(digitos)
        return { p, puntos: numero ? 3 : nombre ? 2 : telefono ? 1 : 0 }
      })
      .filter((x) => x.puntos > 0)
      .sort(
        (a, b) =>
          b.puntos - a.puntos ||
          Number(esActivo(b.p)) - Number(esActivo(a.p)) ||
          new Date(b.p.creado_en).getTime() - new Date(a.p.creado_en).getTime(),
      )
      .slice(0, 30)
      .map((x) => x.p)
  }, [busqueda, pedidos])

  return (
    <PanelLateral abierto={abierto} titulo="Buscar un pedido" alCerrar={alCerrar}>
      <label className="buscador">
        <span className="buscador-etiqueta">Número del pedido, nombre o teléfono del cliente</span>
        <span className="buscador-campo">
          <Search aria-hidden />
          <input
            ref={campo}
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            enterKeyHint="search"
            onKeyDown={(e) => {
              // Con un solo resultado, "Enter" (o "Buscar" en el teclado del celular) lo abre.
              if (e.key !== 'Enter' || resultados.length !== 1) return
              e.preventDefault()
              const p = resultados[0]
              if (esActivo(p)) alIrA(p.id)
              else setDesplegado(p.id)
            }}
          />
        </span>
      </label>
      <p className="nota">Busca en los pedidos de hoy y de ayer, y en los que siguen sin terminar.</p>
      <div className="busqueda-lista" aria-live="polite">
        {busqueda.trim() && !resultados.length && (
          <p className="columna-vacia">No encontré ningún pedido con eso. Revisen el número o el nombre.</p>
        )}
        {resultados.map((p) => {
          const activo = esActivo(p)
          const abiertoAqui = desplegado === p.id
          return (
            <div key={p.id} className="busqueda-item">
              <button
                className={`resultado-busqueda ${activo ? '' : 'resultado-terminado'}`}
                aria-expanded={activo ? undefined : abiertoAqui}
                onClick={() => (activo ? alIrA(p.id) : setDesplegado(abiertoAqui ? null : p.id))}
              >
                <span className="resultado-numero">{p.consecutivo != null ? `Pedido ${p.consecutivo}` : 'Pedido sin anotar'}</span>
                <span className="resultado-nombre">{p.cliente?.trim() || 'Cliente sin nombre'}</span>
                <span className="resultado-donde">{dondeEsta(p)}</span>
                <span className="resultado-accion">
                  {activo ? 'Ver en el tablero' : abiertoAqui ? 'Ocultar' : 'Ver el pedido'}
                  <ChevronRight aria-hidden />
                </span>
              </button>
              {abiertoAqui && <TarjetaPedido p={p} acciones={acciones} />}
            </div>
          )
        })}
      </div>
    </PanelLateral>
  )
}
