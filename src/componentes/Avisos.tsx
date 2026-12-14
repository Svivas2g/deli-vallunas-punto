import { AnimatePresence, motion } from 'motion/react'
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AlarmClock, AlertTriangle, CheckCircle2, Info, Undo2 } from 'lucide-react'
import { DESHACER_MS } from '../config'
import { useAhora } from '../hooks/useAhora'
import type { Recordatorio } from '../hooks/useAnuncios'
import { cuandoEs, duracionEnPalabras, horaCorta, horaProgramadaCorta } from '../lib/formato'

// Después de cada toque aparece abajo, cerca del dedo, "Listo: el pedido 7 pasó a
// Preparando" con "Deshacer" durante 15 segundos. Los cambios se apilan (hasta 3):
// "Deshacer el último" deshace uno y deja a la vista el anterior. Así no hay que
// pedir confirmación para todo. Los errores salen en el mismo lugar, en rojo.

/** Cuántos cambios seguidos se pueden deshacer. */
const MAX_DESHACER = 3

interface Cambio {
  id: number
  texto: string
  deshacer: () => void
  hasta: number
}

interface Mensaje {
  id: number
  tipo: 'hecho' | 'info' | 'error'
  texto: string
  dura: number
}

interface ApiAvisos {
  /** Cambio hecho; con `deshacer`, se puede deshacer durante 15 s. */
  hecho: (texto: string, deshacer?: () => void) => void
  /** Aviso neutro (por ejemplo, "Otro equipo ya cambió este pedido"). */
  info: (texto: string) => void
  error: (texto: string) => void
}

const ContextoAvisos = createContext<ApiAvisos>({ hecho: () => {}, info: () => {}, error: () => {} })
export const useAvisos = () => useContext(ContextoAvisos)

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [cambios, setCambios] = useState<Cambio[]>([])
  const [mensaje, setMensaje] = useState<Mensaje | null>(null)
  const siguiente = useRef(1)
  const caja = useRef<HTMLDivElement>(null)

  const mostrar = useCallback((tipo: Mensaje['tipo'], texto: string) => {
    const id = siguiente.current++
    const dura = tipo === 'error' ? 10_000 : 6_000
    setMensaje({ id, tipo, texto, dura })
    setTimeout(() => setMensaje((m) => (m?.id === id ? null : m)), dura)
  }, [])

  const api = useRef<ApiAvisos>({
    hecho: (texto, deshacer) => {
      if (!deshacer) return mostrar('hecho', texto)
      const id = siguiente.current++
      setCambios((c) => [...c, { id, texto, deshacer, hasta: Date.now() + DESHACER_MS }].slice(-MAX_DESHACER))
      setTimeout(() => setCambios((c) => c.filter((x) => x.id !== id)), DESHACER_MS)
    },
    info: (texto) => mostrar('info', texto),
    error: (texto) => mostrar('error', texto),
  }).current

  // El tablero reserva abajo el alto de los avisos, para que no tapen ningún botón.
  useLayoutEffect(() => {
    const el = caja.current
    if (!el) return
    const raiz = document.documentElement
    const ajustar = () => raiz.style.setProperty('--alto-avisos', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    ajustar()
    const ro = new ResizeObserver(ajustar)
    ro.observe(el)
    return () => {
      ro.disconnect()
      raiz.style.setProperty('--alto-avisos', '0px')
    }
  }, [])

  const ultimo = cambios[cambios.length - 1]
  const anterior = cambios[cambios.length - 2]

  return (
    <ContextoAvisos.Provider value={api}>
      {children}
      <div className="avisos" ref={caja}>
        <div aria-live="polite">
          <AnimatePresence mode="popLayout">
            {mensaje && (
              <motion.div
                key={mensaje.id}
                className={`aviso aviso-${mensaje.tipo}`}
                role={mensaje.tipo === 'error' ? 'alert' : 'status'}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
              >
                {mensaje.tipo === 'error' ? (
                  <AlertTriangle aria-hidden />
                ) : mensaje.tipo === 'info' ? (
                  <Info aria-hidden />
                ) : (
                  <CheckCircle2 aria-hidden />
                )}
                <span className="aviso-texto">{mensaje.texto}</span>
                <button className="aviso-boton" onClick={() => setMensaje(null)}>
                  Cerrar
                </button>
                <motion.span
                  className="aviso-tiempo"
                  aria-hidden
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: mensaje.dura / 1000, ease: 'linear' }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div aria-live="polite">
          <AnimatePresence mode="popLayout">
            {ultimo && (
              <motion.div
                key={ultimo.id}
                className="aviso aviso-hecho aviso-deshacible"
                role="status"
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
              >
                <CheckCircle2 aria-hidden />
                <span className="aviso-texto">
                  {ultimo.texto}
                  {anterior && <span className="aviso-anterior">Antes: {anterior.texto.replace(/^Listo: /, '')}</span>}
                </span>
                <button
                  className="aviso-boton aviso-deshacer"
                  onClick={() => {
                    setCambios((c) => c.filter((x) => x.id !== ultimo.id))
                    ultimo.deshacer()
                  }}
                >
                  <Undo2 aria-hidden />
                  {cambios.length > 1 ? 'Deshacer el último' : 'Deshacer'}
                </button>
                <motion.span
                  className="aviso-tiempo"
                  aria-hidden
                  initial={{ scaleX: Math.max(0, (ultimo.hasta - Date.now()) / DESHACER_MS) }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: Math.max(0, ultimo.hasta - Date.now()) / 1000, ease: 'linear' }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </ContextoAvisos.Provider>
  )
}

/**
 * Una sola banda para todos los recordatorios de programados (antes cada uno
 * ocupaba su recuadro y dos se comían media pantalla). Alto máximo: 120 px.
 */
export function Recordatorios({
  lista,
  alVer,
  alCerrarTodos,
}: {
  lista: Recordatorio[]
  alVer: (id: number) => void
  alCerrarTodos: () => void
}) {
  const ahora = useAhora()
  if (!lista.length) return null
  const ordenados = [...lista].sort(
    (a, b) => new Date(a.pedido.programado_para!).getTime() - new Date(b.pedido.programado_para!).getTime(),
  )
  const primero = ordenados[0]
  const cual = (r: Recordatorio) => (r.pedido.consecutivo != null ? `${r.pedido.consecutivo}` : 'sin anotar')

  let texto: ReactNode
  if (ordenados.length === 1) {
    const { pedido, tipo } = primero
    const prog = pedido.programado_para!
    const falta = Math.round((new Date(prog).getTime() - ahora) / 60000)
    const quien = pedido.consecutivo != null ? `El pedido ${pedido.consecutivo}` : 'Un pedido sin anotar'
    texto =
      tipo === 'vencido' || falta < 0 ? (
        <>
          <strong>
            {quien}, de {pedido.cliente?.trim() || 'cliente sin nombre'}, era para {horaProgramadaCorta(prog)}:
          </strong>{' '}
          ya pasó la hora.
        </>
      ) : (
        <>
          <strong>
            {quien}, de {pedido.cliente?.trim() || 'cliente sin nombre'}, es para {cuandoEs(prog)}.
          </strong>{' '}
          {falta > 0 ? `Faltan ${duracionEnPalabras(falta)}.` : 'Ya es la hora.'}
        </>
      )
  } else {
    const partes = ordenados.map((r) => {
      const prog = r.pedido.programado_para!
      const paso = r.tipo === 'vencido' || new Date(prog).getTime() < ahora
      return `${cual(r)} a las ${horaCorta(prog)}${paso ? ' (ya pasó la hora)' : ''}`
    })
    texto = (
      <>
        <strong>{ordenados.length} pedidos programados:</strong> {partes.slice(0, -1).join(', ')} y {partes[partes.length - 1]}.
      </>
    )
  }

  return (
    <motion.div
      className={`recordatorio ${ordenados.some((r) => r.tipo === 'vencido') ? 'recordatorio-vencido' : ''}`}
      role="alert"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <AlarmClock aria-hidden className="recordatorio-icono" />
      <p className="recordatorio-texto">{texto}</p>
      <div className="recordatorio-botones">
        <button className="boton boton-neutro" onClick={() => alVer(primero.id)}>
          {ordenados.length > 1 ? `Ver el pedido ${cual(primero)}` : 'Ver el pedido'}
        </button>
        <button className="boton boton-dorado" onClick={alCerrarTodos}>
          Entendido
        </button>
      </div>
    </motion.div>
  )
}
