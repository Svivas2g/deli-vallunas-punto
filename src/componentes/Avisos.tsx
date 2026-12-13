import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { AlarmClock, AlertTriangle, CheckCircle2, Undo2 } from 'lucide-react'
import { DESHACER_MS } from '../config'
import type { Recordatorio } from '../hooks/useAnuncios'
import { cuandoEs, duracionEnPalabras } from '../lib/formato'

// Después de cada toque aparece un aviso grande: "Listo: el pedido 7 pasó a
// Preparando", con "Deshacer" durante 8 segundos. Así no hay que pedir
// confirmación para todo. Los errores salen en el mismo lugar, en rojo.

interface Aviso {
  id: number
  tipo: 'hecho' | 'error'
  texto: string
  deshacer?: () => void
}

interface ApiAvisos {
  /** Cambio hecho, con opción de deshacer. */
  hecho: (texto: string, deshacer?: () => void) => void
  error: (texto: string) => void
}

const ContextoAvisos = createContext<ApiAvisos>({ hecho: () => {}, error: () => {} })
export const useAvisos = () => useContext(ContextoAvisos)

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const siguiente = useRef(1)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cerrar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current)
    setAviso(null)
  }, [])

  const mostrar = useCallback((nuevo: Omit<Aviso, 'id'>) => {
    if (temporizador.current) clearTimeout(temporizador.current)
    const id = siguiente.current++
    setAviso({ ...nuevo, id })
    temporizador.current = setTimeout(() => setAviso((a) => (a?.id === id ? null : a)), nuevo.tipo === 'error' ? 10_000 : DESHACER_MS)
  }, [])

  const api = useRef<ApiAvisos>({
    hecho: (texto, deshacer) => mostrar({ tipo: 'hecho', texto, deshacer }),
    error: (texto) => mostrar({ tipo: 'error', texto }),
  }).current

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current)
  }, [])

  return (
    <ContextoAvisos.Provider value={api}>
      {children}
      <div className="avisos" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {aviso && (
            <motion.div
              key={aviso.id}
              className={`aviso aviso-${aviso.tipo}`}
              role={aviso.tipo === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: -30, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 480, damping: 34 }}
            >
              {aviso.tipo === 'error' ? <AlertTriangle aria-hidden /> : <CheckCircle2 aria-hidden />}
              <span className="aviso-texto">{aviso.texto}</span>
              {aviso.deshacer ? (
                <button
                  className="aviso-boton aviso-deshacer"
                  onClick={() => {
                    aviso.deshacer?.()
                    cerrar()
                  }}
                >
                  <Undo2 aria-hidden />
                  Deshacer
                </button>
              ) : (
                <button className="aviso-boton" onClick={cerrar}>
                  Cerrar
                </button>
              )}
              <motion.span
                className="aviso-tiempo"
                aria-hidden
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: (aviso.tipo === 'error' ? 10_000 : DESHACER_MS) / 1000, ease: 'linear' }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ContextoAvisos.Provider>
  )
}

export function Recordatorios({
  lista,
  alCerrar,
  alVer,
}: {
  lista: Recordatorio[]
  alCerrar: (id: number) => void
  alVer: (id: number) => void
}) {
  return (
    <div className="recordatorios" aria-live="assertive">
      <AnimatePresence>
        {lista.map(({ id, pedido }) => {
          const prog = pedido.programado_para!
          const falta = Math.round((new Date(prog).getTime() - Date.now()) / 60000)
          const cual = pedido.consecutivo != null ? `El pedido ${pedido.consecutivo}` : 'Un pedido sin número'
          return (
            <motion.div
              key={id}
              className="recordatorio"
              role="alert"
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              <AlarmClock aria-hidden className="recordatorio-icono" />
              <p className="recordatorio-texto">
                <strong>
                  {cual}, de {pedido.cliente?.trim() || 'cliente sin nombre'}, es para {cuandoEs(prog).replace(/\.$/, '')}.
                </strong>{' '}
                {falta > 0 ? `Faltan ${duracionEnPalabras(falta)}.` : 'Ya es la hora.'}
              </p>
              <div className="recordatorio-botones">
                <button className="boton boton-neutro" onClick={() => alVer(id)}>
                  Ver el pedido
                </button>
                <button className="boton boton-dorado" onClick={() => alCerrar(id)}>
                  Entendido
                </button>
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
