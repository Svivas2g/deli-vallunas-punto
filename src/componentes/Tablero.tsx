import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { ChefHat, Inbox, PackageCheck, type LucideIcon } from 'lucide-react'
import { COLUMNAS, esSinRecibir, horaOrden, type IdColumna } from '../lib/estados'
import type { Pedido } from '../tipos'
import { TarjetaPedido, type AccionesPedido } from './TarjetaPedido'

const ICONOS: Record<IdColumna, LucideIcon> = {
  'por-atender': Inbox,
  preparando: ChefHat,
  listos: PackageCheck,
}

/** Contador que "salta" cuando cambia. */
function Contador({ n, alerta }: { n: number; alerta?: boolean }) {
  return (
    <span className={`contador ${alerta ? 'contador-alerta' : ''}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={n}
          initial={{ y: '-70%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '70%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        >
          {n}
        </motion.span>
      </AnimatePresence>
      <span className="solo-lector">{n === 1 ? ' pedido' : ' pedidos'}</span>
    </span>
  )
}

/** Orden dentro de "Por atender": primero lo que nadie ha visto, luego por confirmar, luego por hora. */
function prioridad(p: Pedido): number {
  if (esSinRecibir(p)) return 0
  if (p.estado === 'Por confirmar') return 1
  return 2
}

export function Tablero({
  pedidos,
  acciones,
  pestana,
  alCambiarPestana,
  cargado,
}: {
  pedidos: Pedido[]
  acciones: AccionesPedido
  pestana: IdColumna
  alCambiarPestana: (id: IdColumna) => void
  cargado: boolean
}) {
  const porColumna = useMemo(() => {
    const grupos = new Map<IdColumna, Pedido[]>(COLUMNAS.map((c) => [c.id, []]))
    for (const p of pedidos) {
      const col = COLUMNAS.find((c) => c.estados.includes(p.estado))
      if (col) grupos.get(col.id)!.push(p)
    }
    for (const lista of grupos.values()) lista.sort((a, b) => prioridad(a) - prioridad(b) || horaOrden(a) - horaOrden(b))
    return grupos
  }, [pedidos])

  return (
    <div className="tablero-zona">
      <nav className="pestanas" aria-label="Pedidos por etapa">
        {COLUMNAS.map((c) => {
          const lista = porColumna.get(c.id)!
          const alerta = lista.some(esSinRecibir)
          return (
            <button
              key={c.id}
              className={`pestana ${pestana === c.id ? 'activa' : ''}`}
              aria-current={pestana === c.id ? 'true' : undefined}
              onClick={() => {
                alCambiarPestana(c.id)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <span className="pestana-texto">{c.titulo}</span>
              <Contador n={lista.length} alerta={alerta} />
            </button>
          )
        })}
      </nav>

      <div className="tablero">
        {COLUMNAS.map((c) => {
          const lista = porColumna.get(c.id)!
          const Icono = ICONOS[c.id]
          return (
            <section
              key={c.id}
              id={`columna-${c.id}`}
              className={`columna columna-${c.id} ${pestana === c.id ? 'activa' : ''}`}
              aria-labelledby={`titulo-${c.id}`}
            >
              <header className="columna-cabeza">
                <Icono aria-hidden className="columna-icono" />
                <h2 id={`titulo-${c.id}`} className="columna-titulo">
                  {c.titulo}
                </h2>
                <Contador n={lista.length} alerta={lista.some(esSinRecibir)} />
              </header>
              <div className="columna-cuerpo">
                {!cargado ? (
                  <p className="columna-vacia">Cargando los pedidos…</p>
                ) : (
                  <>
                    <AnimatePresence mode="popLayout">
                      {lista.map((p) => (
                        <TarjetaPedido key={p.id} p={p} acciones={acciones} />
                      ))}
                    </AnimatePresence>
                    {!lista.length && <p className="columna-vacia">{c.vacio}</p>}
                  </>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
