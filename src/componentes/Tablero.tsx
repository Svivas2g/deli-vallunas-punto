import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { ChefHat, ChevronDown, Inbox, PackageCheck, type LucideIcon } from 'lucide-react'
import { ENTREGADO_VISIBLE_MS } from '../config'
import { COLUMNAS, columnaDe, esSinRecibir, horaOrden, vaFijoArriba, type IdColumna } from '../lib/estados'
import type { Pedido } from '../tipos'
import { TarjetaPedido, type AccionesPedido } from './TarjetaPedido'

const ICONOS: Record<IdColumna, LucideIcon> = {
  'por-atender': Inbox,
  preparando: ChefHat,
  listos: PackageCheck,
}

/** Pedido que acaba de cambiar: se queda 3 s donde estaba (`previo`) diciendo a dónde pasó. */
export interface Reciente {
  previo: Pedido
  texto: string
}

interface Item {
  p: Pedido
  /** Con qué datos se ubica (el pedido de antes del toque, mientras se queda en su sitio). */
  base: Pedido
  resultado?: string
  entregado: boolean
  /** Cuenta en el número de la columna. */
  cuenta: boolean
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

/** Reloj lento (cada 10 s) para sacar a los entregados después de 5 minutos. */
function useRelojLento() {
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 10_000)
    return () => clearInterval(t)
  }, [])
  return ahora
}

/**
 * Cuántas tarjetas de cada columna quedan fuera de la vista, abajo. En pantalla
 * ancha cada columna se desplaza sola; en celular se desplaza la página.
 */
function useDebajo(cuerpos: RefObject<Partial<Record<IdColumna, HTMLDivElement | null>>>, pestana: IdColumna) {
  const [debajo, setDebajo] = useState<Record<IdColumna, number>>({ 'por-atender': 0, preparando: 0, listos: 0 })
  const pestanaRef = useRef(pestana)
  pestanaRef.current = pestana

  useEffect(() => {
    let marco = 0
    const medir = () => {
      marco = 0
      const movil = window.matchMedia('(max-width: 899px)').matches
      const avisos = document.querySelector('.avisos')?.getBoundingClientRect().height ?? 0
      const nuevo = { 'por-atender': 0, preparando: 0, listos: 0 } as Record<IdColumna, number>
      for (const c of COLUMNAS) {
        const cuerpo = cuerpos.current?.[c.id]
        if (!cuerpo || (movil && c.id !== pestanaRef.current)) continue
        const limite = movil ? window.innerHeight - avisos : cuerpo.getBoundingClientRect().bottom
        cuerpo.querySelectorAll<HTMLElement>(':scope > .tarjeta').forEach((el) => {
          if (el.getBoundingClientRect().top > limite - 48) nuevo[c.id]++
        })
      }
      setDebajo((antes) => (COLUMNAS.every((c) => antes[c.id] === nuevo[c.id]) ? antes : nuevo))
    }
    const pedir = () => {
      if (!marco) marco = requestAnimationFrame(medir)
    }
    const lista = COLUMNAS.map((c) => cuerpos.current?.[c.id]).filter(Boolean) as HTMLDivElement[]
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    lista.forEach((el) => el.addEventListener('scroll', pedir, { passive: true }))
    // Las tarjetas entran y salen con animación: se vuelve a medir seguido.
    const intervalo = setInterval(pedir, 600)
    pedir()
    return () => {
      cancelAnimationFrame(marco)
      clearInterval(intervalo)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      lista.forEach((el) => el.removeEventListener('scroll', pedir))
    }
  }, [cuerpos])

  return debajo
}

export function Tablero({
  pedidos,
  acciones,
  pestana,
  alCambiarPestana,
  cargado,
  recientes,
}: {
  pedidos: Pedido[]
  acciones: AccionesPedido
  pestana: IdColumna
  alCambiarPestana: (id: IdColumna) => void
  cargado: boolean
  recientes: Map<number, Reciente>
}) {
  const ahora = useRelojLento()
  const cuerpos = useRef<Partial<Record<IdColumna, HTMLDivElement | null>>>({})
  const debajo = useDebajo(cuerpos, pestana)

  const porColumna = useMemo(() => {
    const grupos = new Map<IdColumna, Item[]>(COLUMNAS.map((c) => [c.id, []]))
    for (const p of pedidos) {
      const r = recientes.get(p.id)
      const base = r ? r.previo : p
      let col = columnaDe(base) ?? (r ? columnaDe(p) : null)
      let entregado = false
      // Recién entregado: 5 minutos en "Listos y en camino", en gris.
      if (!col && !r && p.estado === 'Entregado') {
        const desde = new Date(p.actualizado_en ?? p.creado_en).getTime()
        if (ahora - desde < ENTREGADO_VISIBLE_MS) {
          col = 'listos'
          entregado = true
        }
      }
      if (!col) continue
      const cuenta = !entregado && columnaDe(p) === col
      grupos.get(col)!.push({ p, base, resultado: r?.texto, entregado, cuenta })
    }
    // Arriba, fijos hasta resolverse: por confirmar y sin anotar. Después, por hora.
    // "Ya lo vi" no cambia el orden: el pedido visto se queda donde estaba.
    for (const lista of grupos.values()) {
      lista.sort(
        (a, b) =>
          Number(!vaFijoArriba(a.base)) - Number(!vaFijoArriba(b.base)) ||
          Number(a.entregado) - Number(b.entregado) ||
          horaOrden(a.base) - horaOrden(b.base) ||
          a.p.id - b.p.id,
      )
    }
    return grupos
  }, [pedidos, recientes, ahora])

  /** Lleva a la primera tarjeta que no se ve. */
  const bajar = (id: IdColumna) => {
    const cuerpo = cuerpos.current[id]
    if (!cuerpo) return
    const movil = window.matchMedia('(max-width: 899px)').matches
    const limite = movil ? window.innerHeight : cuerpo.getBoundingClientRect().bottom
    const siguiente = [...cuerpo.querySelectorAll<HTMLElement>(':scope > .tarjeta')].find(
      (el) => el.getBoundingClientRect().top > limite - 48,
    )
    siguiente?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const textoDebajo = (n: number) => (n === 1 ? 'Hay 1 pedido más abajo' : `Hay ${n} pedidos más abajo`)

  return (
    <div className="tablero-zona">
      <nav className="pestanas" aria-label="Pedidos por etapa">
        {COLUMNAS.map((c) => {
          const lista = porColumna.get(c.id)!
          const alerta = lista.some((x) => x.cuenta && esSinRecibir(x.p))
          return (
            <button
              key={c.id}
              className={`pestana ${pestana === c.id ? 'activa' : ''}`}
              aria-current={pestana === c.id ? 'true' : undefined}
              aria-label={`${c.titulo}: ${lista.filter((x) => x.cuenta).length}`}
              onClick={() => {
                alCambiarPestana(c.id)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <span className="pestana-texto">
                <span className="pestana-largo">{c.titulo}</span>
                <span className="pestana-corto">{c.corto}</span>
              </span>
              <Contador n={lista.filter((x) => x.cuenta).length} alerta={alerta} />
            </button>
          )
        })}
      </nav>

      <div className="tablero">
        {COLUMNAS.map((c) => {
          const lista = porColumna.get(c.id)!
          const Icono = ICONOS[c.id]
          const n = debajo[c.id]
          return (
            <section
              key={c.id}
              id={`columna-${c.id}`}
              className={`columna columna-${c.id} ${pestana === c.id ? 'activa' : ''} ${n > 0 ? 'con-mas-abajo' : ''}`}
              aria-labelledby={`titulo-${c.id}`}
            >
              <header className="columna-cabeza">
                <Icono aria-hidden className="columna-icono" />
                <h2 id={`titulo-${c.id}`} className="columna-titulo">
                  {c.titulo}
                </h2>
                <Contador n={lista.filter((x) => x.cuenta).length} alerta={lista.some((x) => x.cuenta && esSinRecibir(x.p))} />
              </header>
              <div
                className="columna-cuerpo"
                ref={(el) => {
                  cuerpos.current[c.id] = el
                }}
              >
                {!cargado ? (
                  <p className="columna-vacia">Cargando los pedidos…</p>
                ) : (
                  <>
                    <AnimatePresence mode="popLayout">
                      {lista.map((x) => (
                        <TarjetaPedido
                          key={x.p.id}
                          p={x.p}
                          acciones={acciones}
                          resultado={x.resultado}
                          entregadoReciente={x.entregado}
                        />
                      ))}
                    </AnimatePresence>
                    {!lista.length && <p className="columna-vacia">{c.vacio}</p>}
                  </>
                )}
              </div>
              {n > 0 && (
                <button className="mas-abajo" onClick={() => bajar(c.id)}>
                  <ChevronDown aria-hidden />
                  {textoDebajo(n)}
                </button>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
