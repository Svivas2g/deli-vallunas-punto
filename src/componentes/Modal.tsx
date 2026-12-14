import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

// Ventana de confirmación propia (nunca alert/confirm del navegador).
// Uso: const respuesta = await preguntar({ titulo, mensaje, opciones })

export type Tono = 'primario' | 'peligro' | 'dorado' | 'neutro'

export interface OpcionModal<T extends string = string> {
  valor: T
  texto: string
  tono?: Tono
  icono?: ReactNode
}

export interface Pregunta<T extends string = string> {
  titulo: string
  mensaje?: ReactNode
  opciones: OpcionModal<T>[]
  /** Texto del botón que cierra sin hacer nada. */
  textoCerrar?: string
  /** Qué botón lleva el foco al abrir: 'cerrar' (la opción segura) o el valor de una opción. */
  foco?: 'cerrar' | T
  /** Contenido propio (por ejemplo, un campo). Reemplaza las opciones y el botón de cerrar. */
  cuerpo?: (responder: (valor: T | null) => void) => ReactNode
}

type Preguntar = <T extends string>(p: Pregunta<T>) => Promise<T | null>

const ContextoModal = createContext<Preguntar>(() => Promise.resolve(null))

export const usePreguntar = () => useContext(ContextoModal)

interface Abierta {
  pregunta: Pregunta
  resolver: (v: string | null) => void
}

export function ProveedorModal({ children }: { children: ReactNode }) {
  const [abierta, setAbierta] = useState<Abierta | null>(null)
  const anteriorFoco = useRef<HTMLElement | null>(null)
  const caja = useRef<HTMLDivElement>(null)

  const preguntar = useCallback<Preguntar>((pregunta) => {
    anteriorFoco.current = document.activeElement as HTMLElement | null
    return new Promise((resolver) => {
      setAbierta({ pregunta: pregunta as Pregunta, resolver: resolver as (v: string | null) => void })
    }) as never
  }, [])

  const cerrar = useCallback(
    (valor: string | null) => {
      abierta?.resolver(valor)
      setAbierta(null)
      setTimeout(() => anteriorFoco.current?.focus?.(), 0)
    },
    [abierta],
  )

  useEffect(() => {
    if (!abierta) return
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar(null)
      if (e.key === 'Tab' && caja.current) {
        // Mantener el foco dentro de la ventana.
        const focos = caja.current.querySelectorAll<HTMLElement>('button, [href], input, select')
        if (!focos.length) return
        const primero = focos[0]
        const ultimo = focos[focos.length - 1]
        if (e.shiftKey && document.activeElement === primero) {
          e.preventDefault()
          ultimo.focus()
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault()
          primero.focus()
        }
      }
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [abierta, cerrar])

  return (
    <ContextoModal.Provider value={preguntar}>
      {children}
      <AnimatePresence>
        {abierta && (
          <motion.div
            className="modal-fondo"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => cerrar(null)}
          >
            <motion.div
              ref={caja}
              className="modal"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="modal-titulo"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="modal-titulo" className="modal-titulo">
                {abierta.pregunta.titulo}
              </h2>
              {abierta.pregunta.mensaje && <div className="modal-mensaje">{abierta.pregunta.mensaje}</div>}
              {abierta.pregunta.cuerpo ? (
                abierta.pregunta.cuerpo(cerrar)
              ) : (
                <div className="modal-opciones">
                  {abierta.pregunta.opciones.map((o, i) => (
                    <button
                      key={o.valor}
                      className={`boton boton-${o.tono ?? 'neutro'}`}
                      autoFocus={
                        abierta.pregunta.foco ? abierta.pregunta.foco === o.valor : i === 0 && o.tono !== 'peligro'
                      }
                      onClick={() => cerrar(o.valor)}
                    >
                      {o.icono}
                      {o.texto}
                    </button>
                  ))}
                  <button
                    className="boton boton-neutro"
                    autoFocus={
                      abierta.pregunta.foco
                        ? abierta.pregunta.foco === 'cerrar'
                        : abierta.pregunta.opciones[0]?.tono === 'peligro'
                    }
                    onClick={() => cerrar(null)}
                  >
                    {abierta.pregunta.textoCerrar ?? 'Volver'}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ContextoModal.Provider>
  )
}
