import { AnimatePresence, motion } from 'motion/react'
import { useMemo } from 'react'
import { ChefHat, CircleHelp, Inbox, PackageCheck, type LucideIcon } from 'lucide-react'
import { COLUMNAS, esSinRecibir, horaOrden, type IdColumna } from '../lib/estados'
import type { Pedido } from '../tipos'
import { TarjetaPedido, type AccionesPedido } from './TarjetaPedido'

const ICONOS: Record<IdColumna, LucideIcon> = {
  'por-confirmar': CircleHelp,
  nuevos: Inbox,
  preparacion: ChefHat,
  listos: PackageCheck,
}

/** Contador que "salta" cuando cambia. */
function Contador({ n, alerta }: { n: number; alerta?: boolean }) {
  return (
    <span className={`contador ${alerta ? 'contador-alerta' : ''}`} aria-label={`${n} pedidos`}>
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
    </span>
  )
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
    for (const lista of grupos.values()) {
      // Los sin recibir arriba; luego por hora (programada o de llegada).
      lista.sort((a, b) => Number(esSinRecibir(b)) - Number(esSinRecibir(a)) || horaOrden(a) - horaOrden(b))
    }
    return grupos
  }, [pedidos])

  const irA = (id: IdColumna) => {
    alCambiarPestana(id)
    // En tableta las columnas se desplazan de lado: llevar la elegida a la vista.
    requestAnimationFrame(() =>
      document.getElementById(`columna-${id}`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }),
    )
  }

  return (
    <div className="tablero-zona">
      <nav className="pestanas" aria-label="Columnas de pedidos">
        {COLUMNAS.map((c) => {
          const lista = porColumna.get(c.id)!
          const alerta = lista.some(esSinRecibir)
          const Icono = ICONOS[c.id]
          return (
            <button
              key={c.id}
              className={`pestana ${pestana === c.id ? 'activa' : ''} ${alerta ? 'pestana-alerta' : ''}`}
              aria-current={pestana === c.id ? 'true' : undefined}
              onClick={() => irA(c.id)}
            >
              <Icono aria-hidden />
              <span className="pestana-texto">{c.tituloCorto}</span>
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
                  <div className="cargando-tarjetas" aria-label="Cargando pedidos">
                    <span className="esqueleto" />
                    <span className="esqueleto" />
                  </div>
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
