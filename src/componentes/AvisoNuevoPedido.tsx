import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { Bike, CalendarClock, Eye, PhoneCall, Store } from 'lucide-react'
import { AVISO_GRANDE_MS } from '../config'
import { cuandoEs } from '../lib/formato'
import { lineasDe } from '../lib/habla'
import type { Pedido } from '../tipos'

/** Marco dorado con la silueta del cartel del logo (esquinas cóncavas y remates en punta). */
function Marco() {
  const d =
    'M60 50 H420 C460 50 480 12 500 12 C520 12 540 50 580 50 H940 A40 40 0 0 0 980 90 V530 A40 40 0 0 0 940 570 H580 C540 570 520 608 500 608 C480 608 460 570 420 570 H60 A40 40 0 0 0 20 530 V90 A40 40 0 0 0 60 50 Z'
  return (
    <svg className="aviso-marco" viewBox="0 0 1000 620" preserveAspectRatio="none" aria-hidden>
      <defs>
        <radialGradient id="marco-fondo" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stopColor="#A52E3B" />
          <stop offset="100%" stopColor="#6E1A24" />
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

function Contenido({ p, restantes, alRecibir }: { p: Pedido; restantes: number; alRecibir: () => void }) {
  const reducido = useReducedMotion()
  const lineas = lineasDe(p)
  const porConfirmar = p.estado === 'Por confirmar'
  const titulo = porConfirmar ? 'Llegó un pedido por confirmar' : 'Llegó un pedido nuevo'
  const resumen = lineas
    .slice(0, 4)
    .map((l) => (l.cantidad ? `${l.cantidad} × ${l.nombre}` : l.nombre))
  const resto = lineas.length - resumen.length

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
            'Pedido sin número'
          )}
        </motion.p>
        <p className="aviso-cliente">{p.cliente?.trim() || 'Cliente sin nombre'}</p>
        <div className="aviso-insignias">
          <span className="aviso-insignia">
            {p.tipo === 'Domicilio' ? <Bike aria-hidden /> : <Store aria-hidden />}
            {p.tipo === 'Domicilio' ? 'A domicilio' : 'Recoge en el punto'}
          </span>
          {p.programado_para && (
            <span className="aviso-insignia">
              <CalendarClock aria-hidden />
              Es para {cuandoEs(p.programado_para)}
            </span>
          )}
        </div>
        {porConfirmar && <p className="aviso-alerta aviso-alerta-dorada">Hay que confirmar con el cliente</p>}
        {p.consecutivo == null && (
          <p className="aviso-alerta">
            <PhoneCall aria-hidden />
            No quedó en la hoja: llama al cliente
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
        {!p.recibido_en && (
          <button
            className="boton boton-dorado boton-enorme"
            onClick={(e) => {
              e.stopPropagation()
              alRecibir()
            }}
          >
            <Eye aria-hidden />
            Ya lo vi
          </button>
        )}
        <p className="aviso-pie">
          {restantes > 0 ? `Después de este hay ${restantes} ${restantes === 1 ? 'pedido nuevo más' : 'pedidos nuevos más'}. ` : ''}
          Toca en cualquier parte para cerrar este aviso.
        </p>
      </div>
    </motion.div>
  )
}

/** Aviso a pantalla completa cuando llega un pedido. Se cierra solo o con un toque. */
export function AvisoNuevoPedido({
  pedido,
  restantes,
  alCerrar,
  alRecibir,
}: {
  pedido: Pedido | undefined
  restantes: number
  alCerrar: (p: Pedido) => void
  alRecibir: (p: Pedido) => void
}) {
  const reducido = useReducedMotion()

  useEffect(() => {
    if (!pedido) return
    const t = setTimeout(() => alCerrar(pedido), AVISO_GRANDE_MS)
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') alCerrar(pedido)
    }
    window.addEventListener('keydown', tecla)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', tecla)
    }
  }, [pedido, alCerrar])

  return (
    <AnimatePresence>
      {pedido && (
        <motion.div
          key={pedido.id}
          className={`aviso-grande ${pedido.estado === 'Por confirmar' ? 'aviso-grande-dorado' : ''}`}
          role="alertdialog"
          aria-modal="true"
          aria-label={`Nuevo pedido ${pedido.consecutivo ?? 'sin número'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          transition={{ duration: 0.2 }}
          onClick={() => alCerrar(pedido)}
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
              alRecibir(pedido)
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
