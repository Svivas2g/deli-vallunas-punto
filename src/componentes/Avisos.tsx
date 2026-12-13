import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AlarmClock, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import type { Recordatorio } from '../hooks/useAnuncios'
import { fechaProgramada, minutosEntre } from '../lib/formato'

// Mensajes cortos abajo de la pantalla (errores, confirmaciones) y recordatorios
// de pedidos programados arriba.

type TipoAviso = 'error' | 'ok' | 'info'
interface Aviso {
  id: number
  tipo: TipoAviso
  texto: string
}

interface ApiAvisos {
  error: (texto: string) => void
  ok: (texto: string) => void
  info: (texto: string) => void
}

const ContextoAvisos = createContext<ApiAvisos>({ error: () => {}, ok: () => {}, info: () => {} })
export const useAvisos = () => useContext(ContextoAvisos)

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const siguiente = useRef(1)

  const quitar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), [])
  const poner = useCallback(
    (tipo: TipoAviso, texto: string) => {
      const id = siguiente.current++
      setAvisos((a) => [...a.slice(-3), { id, tipo, texto }])
      setTimeout(() => quitar(id), tipo === 'error' ? 10_000 : 5_000)
    },
    [quitar],
  )
  const api = useRef<ApiAvisos>({
    error: (t) => poner('error', t),
    ok: (t) => poner('ok', t),
    info: (t) => poner('info', t),
  }).current

  return (
    <ContextoAvisos.Provider value={api}>
      {children}
      <div className="avisos" aria-live="polite">
        <AnimatePresence initial={false}>
          {avisos.map((a) => (
            <motion.div
              key={a.id}
              layout
              className={`aviso aviso-${a.tipo}`}
              role={a.tipo === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 34 }}
            >
              {a.tipo === 'error' ? <AlertTriangle aria-hidden /> : a.tipo === 'ok' ? <CheckCircle2 aria-hidden /> : <Info aria-hidden />}
              <span>{a.texto}</span>
              <button onClick={() => quitar(a.id)} aria-label="Cerrar mensaje">
                <X aria-hidden />
              </button>
            </motion.div>
          ))}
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
              <div className="recordatorio-texto">
                <strong>
                  Pedido {pedido.consecutivo != null ? `#${pedido.consecutivo}` : 'sin número'} programado:{' '}
                  {fechaProgramada(prog)}
                </strong>
                <span className="recordatorio-detalle">
                  <span>{pedido.cliente ?? 'Cliente sin nombre'}</span>
                  <span>{pedido.tipo === 'Domicilio' ? 'Domicilio' : 'Recoge en el punto'}</span>
                  <span>{falta > 0 ? `Faltan ${falta} min` : `Era hace ${minutosEntre(prog)} min`}</span>
                </span>
              </div>
              <button className="boton boton-neutro boton-chico" onClick={() => alVer(id)}>
                Ver pedido
              </button>
              <button className="boton boton-dorado boton-chico" onClick={() => alCerrar(id)}>
                Entendido
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
