import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

/** Panel que entra por la derecha (Historial, Ajustes). */
export function PanelLateral({
  abierto,
  titulo,
  alCerrar,
  children,
}: {
  abierto: boolean
  titulo: string
  alCerrar: () => void
  children: ReactNode
}) {
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const anterior = document.activeElement as HTMLElement | null
    const t = setTimeout(() => caja.current?.querySelector<HTMLElement>('input, select, button')?.focus(), 60)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') alCerrar()
    }
    window.addEventListener('keydown', tecla)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', tecla)
      anterior?.focus?.()
    }
  }, [abierto, alCerrar])

  return (
    <AnimatePresence>
      {abierto && (
        <motion.div
          className="panel-fondo"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={alCerrar}
        >
          <motion.aside
            ref={caja}
            className="panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-titulo"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 38 }}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="panel-cabeza">
              <h2 id="panel-titulo" className="panel-titulo">
                {titulo}
              </h2>
              <button className="boton-icono" onClick={alCerrar} aria-label="Cerrar">
                <X aria-hidden />
              </button>
            </header>
            <div className="panel-cuerpo">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
