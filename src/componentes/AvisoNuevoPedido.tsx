import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { AlertTriangle, Bike, CalendarClock, Eye, PhoneCall, Store, X } from 'lucide-react'
import { AVISO_GRANDE_MS } from '../config'
import { tomarToque } from '../lib/bloqueo'
import { cuandoEs, horaProgramadaCorta } from '../lib/formato'
import { lineasDe, programadoVencido, textoLinea } from '../lib/habla'
import type { Pedido } from '../tipos'

/** Máximo de productos en el aviso; el resto va como "y 2 más". */
const MAX_LINEAS = 3

/** Marco dorado con la silueta del cartel del logo (esquinas cóncavas y remates en punta). */
function Marco() {
  const d =
    'M60 50 H420 C460 50 480 12 500 12 C520 12 540 50 580 50 H940 A40 40 0 0 0 980 90 V530 A40 40 0 0 0 940 570 H580 C540 570 520 608 500 608 C480 608 460 570 420 570 H60 A40 40 0 0 0 20 530 V90 A40 40 0 0 0 60 50 Z'
  return (
    <svg className="aviso-marco" viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden>
      <defs>
        {/* Rojo hondo a más hondo: el texto blanco queda en 11,4:1 y el número dorado en 7,1:1. */}
        <radialGradient id="marco-fondo" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stopColor="#6E1A24" />
          <stop offset="100%" stopColor="#4A1118" />
        </radialGradient>
      </defs>
      <path d={d} fill="url(#marco-fondo)" stroke="#D9A23A" strokeWidth="9" vectorEffect="non-scaling-stroke" />
      <path
        d={d}
        fill="none"
        stroke="#F2C66B"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        transform="translate(500 310) scale(0.965 0.94) translate(-500 -310)"
      />
    </svg>
  )
}

function Contenido({
  p,
  restantes,
  alRecibir,
  alCerrar,
}: {
  p: Pedido
  restantes: number
  alRecibir: () => void
  alCerrar: () => void
}) {
  const reducido = useReducedMotion()
  const lineas = lineasDe(p)
  const porConfirmar = p.estado === 'Por confirmar'
  const titulo = porConfirmar ? 'Llegó un pedido por confirmar' : 'Llegó un pedido nuevo'
  const resumen = lineas.slice(0, MAX_LINEAS).map(textoLinea)
  const resto = lineas.length - resumen.length
  const vencido = programadoVencido(p)

  return (
    <motion.div
      className="aviso-caja"
      initial={reducido ? { opacity: 0 } : { opacity: 0, scale: 0.82, y: 30 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    >
      <Marco />
      <div className="aviso-contenido">
        <p className="aviso-titulo">{titulo}</p>
        <motion.p
          className={`aviso-numero ${p.consecutivo == null ? 'aviso-sin-numero' : ''}`}
          initial={reducido ? false : { scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 320, damping: 14, delay: 0.12 }}
        >
          {p.consecutivo != null ? (
            <>
              <span className="aviso-numeral">Pedido</span>
              {p.consecutivo}
            </>
          ) : (
            'Pedido sin anotar'
          )}
        </motion.p>
        <p className="aviso-cliente">{p.cliente?.trim() || 'Cliente sin nombre'}</p>
        <div className="aviso-insignias">
          <span className="aviso-insignia">
            {p.tipo === 'Domicilio' ? <Bike aria-hidden /> : <Store aria-hidden />}
            {p.tipo === 'Domicilio' ? 'A domicilio' : 'Recoge en el punto'}
          </span>
          {p.programado_para &&
            (vencido ? (
              <span className="aviso-insignia aviso-insignia-alerta">
                <AlertTriangle aria-hidden />
                Era para {horaProgramadaCorta(p.programado_para)}, ya pasó la hora
              </span>
            ) : (
              <span className="aviso-insignia">
                <CalendarClock aria-hidden />
                Es para {cuandoEs(p.programado_para)}
              </span>
            ))}
        </div>
        {porConfirmar && (
          <p className="aviso-nota aviso-nota-dorada">¿Lo podemos hacer? Toquen Sí o No. Al cliente le llega la respuesta por WhatsApp.</p>
        )}
        {p.consecutivo == null && (
          <p className="aviso-nota">
            <PhoneCall aria-hidden />
            Este pedido no quedó anotado. Llamen al cliente para confirmarlo.
          </p>
        )}
        {resumen.length > 0 && (
          <ul className="aviso-lineas">
            {resumen.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
            {resto > 0 && <li>y {resto} más</li>}
          </ul>
        )}
        <div className="aviso-botones">
          {!p.recibido_en && (
            <button className="boton boton-dorado boton-enorme" onClick={alRecibir}>
              <Eye aria-hidden />
              Ya lo vi
            </button>
          )}
          <button className="boton aviso-cerrar" onClick={alCerrar}>
            <X aria-hidden />
            Cerrar
          </button>
        </div>
        {restantes > 0 && (
          <p className="aviso-pie">
            Después de este hay {restantes} {restantes === 1 ? 'pedido nuevo más' : 'pedidos nuevos más'}.
          </p>
        )}
      </div>
    </motion.div>
  )
}

/**
 * Aviso a pantalla completa cuando llega un pedido. "Ya lo vi" lo marca como visto;
 * "Cerrar" solo lo cierra. Se cierra solo a los 15 s y vuelve con cada repetición
 * de la voz mientras el pedido siga sin ver. Va por encima de cualquier ventana.
 */
export function AvisoNuevoPedido({
  pedido,
  restantes,
  alCerrar,
  alRecibir,
}: {
  pedido: Pedido | undefined
  restantes: number
  /** `mirar` es false cuando se cerró solo (no se mueve el tablero). */
  alCerrar: (p: Pedido, mirar?: boolean) => void
  alRecibir: (p: Pedido) => void
}) {
  const reducido = useReducedMotion()
  // El temporizador depende solo del pedido que se muestra: los cambios de otros
  // pedidos (o de este mismo) no lo reinician.
  const pedidoRef = useRef(pedido)
  pedidoRef.current = pedido
  const alCerrarRef = useRef(alCerrar)
  alCerrarRef.current = alCerrar
  const id = pedido?.id

  useEffect(() => {
    if (id == null) return
    const cerrar = (mirar: boolean) => {
      if (pedidoRef.current) alCerrarRef.current(pedidoRef.current, mirar)
    }
    const t = setTimeout(() => cerrar(false), AVISO_GRANDE_MS)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        cerrar(true)
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [id])

  return (
    <AnimatePresence>
      {pedido && (
        <motion.div
          key={pedido.id}
          className={`aviso-grande ${pedido.estado === 'Por confirmar' ? 'aviso-grande-dorado' : ''}`}
          role="alertdialog"
          aria-modal="true"
          aria-label={`Nuevo pedido ${pedido.consecutivo ?? 'sin anotar'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          transition={{ duration: 0.2 }}
        >
          {!reducido && (
            <div className="aviso-ondas" aria-hidden>
              <span />
              <span />
              <span />
            </div>
          )}
          <Contenido
            p={pedido}
            restantes={restantes}
            alRecibir={() => {
              if (!tomarToque()) return
              alRecibir(pedido)
              alCerrar(pedido)
            }}
            alCerrar={() => {
              if (!tomarToque()) return
              alCerrar(pedido)
            }}
          />
          <motion.div
            className="aviso-progreso"
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: AVISO_GRANDE_MS / 1000, ease: 'linear' }}
            aria-hidden
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
