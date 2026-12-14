import { motion } from 'motion/react'
import { memo, useState, type ReactNode } from 'react'
import {
  AlertTriangle,
  Bike,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  PhoneCall,
  Store,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Truck,
  Undo2,
} from 'lucide-react'
import { useAhora } from '../hooks/useAhora'
import type { Resultado } from '../hooks/usePedidos'
import { tomarToque } from '../lib/bloqueo'
import { avisandoAlCliente, esActivo, esSinAnotar, esSinRecibir, nombreEstado } from '../lib/estados'
import {
  cuandoEs,
  duracion,
  duracionEnPalabras,
  enlaceMapa,
  horaProgramadaCorta,
  minutosEntre,
  pesos,
  telefonoDigitos,
  telefonoLegible,
} from '../lib/formato'
import { lineaVisible, lineasDe } from '../lib/habla'
import type { Estado, Pedido } from '../tipos'
import { FormDomicilio } from './FormDomicilio'

export interface AccionesPedido {
  recibir: (p: Pedido) => void
  mover: (p: Pedido, estado: Estado) => void
  noSePuede: (p: Pedido) => void
  /** Un pedido recién entregado vuelve a "Listos y en camino". */
  noEntregado: (p: Pedido) => void
  masOpciones: (p: Pedido) => void
  guardarDomicilio: (p: Pedido, valor: number) => Promise<Resultado>
  cambiarPago: (p: Pedido, pago: Pedido['estado_pago']) => void
}

/** Un toque que vale (fuera del candado de 800 ms). */
const conCandado = (f: () => void) => () => {
  if (tomarToque()) f()
}

const ANTES_DE_SALIR: Estado[] = ['Por confirmar', 'Nuevo', 'Confirmado', 'En preparacion']

/**
 * Cuánto lleva, con ícono y palabra además del color: "A tiempo", "Ojo" y
 * "Atrasado" (el color solo no se distingue con daltonismo ni de lejos).
 */
function Tiempo({ p }: { p: Pedido }) {
  const ahora = useAhora()
  const prog = p.programado_para ? new Date(p.programado_para).getTime() : null
  const antesDeSalir = ANTES_DE_SALIR.includes(p.estado)

  if (prog != null && prog > ahora) {
    const faltan = Math.ceil((prog - ahora) / 60000)
    return (
      <p className="tiempo tiempo-programado">
        <CalendarClock aria-hidden />
        <span>
          <strong>Es para {cuandoEs(p.programado_para!)}</strong> · faltan {duracionEnPalabras(faltan)}
        </span>
      </p>
    )
  }

  if (prog != null && antesDeSalir) {
    // La hora programada ya llegó y el pedido no ha salido: nunca "Acaba de llegar".
    if (ahora - prog < 60_000) {
      return (
        <p className="tiempo tiempo-ambar">
          <Timer aria-hidden />
          <span>
            <strong>Ojo</strong> · ya es la hora
          </span>
        </p>
      )
    }
    return (
      <p className="tiempo tiempo-rojo">
        <AlertTriangle aria-hidden />
        <span>
          <strong>Era para {horaProgramadaCorta(p.programado_para!)}</strong>, ya pasó la hora
        </span>
      </p>
    )
  }

  const min = minutosEntre(p.creado_en, new Date(ahora))
  // Corto para que quepa en un renglón: "hace 25 min", "hace 1 h 15 min".
  const llego = min < 1 ? 'acaba de llegar' : `hace ${duracion(min)}`
  if (!antesDeSalir) {
    return <p className="tiempo tiempo-neutro">{min < 1 ? 'Acaba de llegar' : `Llegó hace ${duracionEnPalabras(min)}`}</p>
  }
  if (min < 10) {
    return (
      <p className="tiempo tiempo-verde">
        <Clock aria-hidden />
        <span>
          <strong>A tiempo</strong> · {llego}
        </span>
      </p>
    )
  }
  if (min < 20) {
    return (
      <p className="tiempo tiempo-ambar">
        <Timer aria-hidden />
        <span>
          <strong>Ojo</strong> · {llego}
        </span>
      </p>
    )
  }
  return (
    <p className="tiempo tiempo-rojo">
      <AlertTriangle aria-hidden />
      <span>
        <strong>Atrasado</strong> · {llego}
      </span>
    </p>
  )
}

function CampoDomicilio({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  const [editando, setEditando] = useState(false)
  if (p.valor_domicilio != null && !editando) {
    return (
      <div className="fila-dinero">
        <span>Domicilio</span>
        <span className="fila-dinero-valor">
          {pesos(p.valor_domicilio)}
          <button className="boton boton-neutro boton-chico" onClick={() => setEditando(true)}>
            Cambiar
          </button>
        </span>
      </div>
    )
  }
  return (
    <FormDomicilio
      id={`dom-${p.id}`}
      etiqueta={p.valor_domicilio == null ? 'Falta poner el valor del domicilio' : 'Valor del domicilio'}
      valorInicial={p.valor_domicilio}
      guardar={async (valor) => {
        // El cambio se pinta antes de que responda el servidor: sin esto, el formulario
        // desaparece mientras guarda y, si falla, vuelve vacío y se pierde lo escrito.
        setEditando(true)
        const r = await acciones.guardarDomicilio(p, valor)
        if (r === 'conflicto') setEditando(false)
        return r
      }}
      alGuardado={() => setEditando(false)}
      alCancelar={editando ? () => setEditando(false) : undefined}
    />
  )
}

/** Mensaje completo del bot (va en el detalle; arriba solo queda la alerta de una línea). */
function AvisoBot({ p }: { p: Pedido }) {
  const ahora = useAhora()
  if (avisandoAlCliente(p)) {
    const desde = p.actualizado_en ? new Date(p.actualizado_en).getTime() : ahora
    if (ahora - desde > 120_000) {
      return (
        <p className="aviso-bot aviso-bot-tarde">
          <AlertTriangle aria-hidden />
          <span>Al cliente todavía no le ha llegado el aviso por WhatsApp. Si es urgente, escríbanle desde el WhatsApp del negocio.</span>
        </p>
      )
    }
    return (
      <p className="aviso-bot aviso-bot-enviando">
        <Loader2 className="girando" aria-hidden />
        <span>Avisándole al cliente por WhatsApp…</span>
      </p>
    )
  }
  if (!p.aviso_mensaje) return null
  const ok = p.aviso_ok === true
  const fallo = p.aviso_ok === false
  return (
    <p className={`aviso-bot ${ok ? 'aviso-bot-ok' : fallo ? 'aviso-bot-error' : ''}`}>
      {ok ? <CheckCheck aria-hidden /> : fallo ? <AlertTriangle aria-hidden /> : <MessageCircle aria-hidden />}
      <span>{p.aviso_mensaje}</span>
    </p>
  )
}

function Alerta({ tono, icono, children }: { tono: 'roja' | 'ambar' | 'palida'; icono: ReactNode; children: ReactNode }) {
  return (
    <p className={`alerta alerta-${tono}`}>
      {icono}
      <span>{children}</span>
    </p>
  )
}

/** Alertas de una línea que siempre se ven, aunque el detalle esté cerrado. */
function Alertas({ p }: { p: Pedido }) {
  const ahora = useAhora()
  const activo = esActivo(p)
  const digitos = telefonoDigitos(p.telefono)
  const esDomicilio = p.tipo === 'Domicilio'
  const lista: ReactNode[] = []

  if (activo && esSinAnotar(p)) {
    lista.push(
      <div key="anotar" className="alerta alerta-roja alerta-con-boton" role="alert">
        <PhoneCall aria-hidden />
        {digitos ? (
          <span>
            Este pedido no quedó anotado. Llamen al cliente al <strong className="sin-partir">{telefonoLegible(digitos)}</strong> para confirmarlo.
          </span>
        ) : (
          <span>
            Este pedido no quedó anotado. Escríbanle por WhatsApp al cliente para confirmarlo
            {p.telefono?.trim() ? ` (en WhatsApp: «${p.telefono.trim()}»)` : ''}.
          </span>
        )}
        {digitos && (
          <a className="boton boton-neutro boton-chico boton-en-alerta" href={`tel:+${digitos}`}>
            <PhoneCall aria-hidden />
            Llamar
          </a>
        )}
      </div>,
    )
  } else if (activo && !p.en_hoja) {
    lista.push(
      <Alerta key="hoja" tono="ambar" icono={<AlertTriangle aria-hidden />}>
        Este pedido no quedó en la planilla. Avísenle al encargado.
      </Alerta>,
    )
  }

  if (esDomicilio && activo && p.valor_domicilio == null) {
    lista.push(
      <Alerta key="valor" tono="ambar" icono={<Bike aria-hidden />}>
        Falta el valor del domicilio
      </Alerta>,
    )
  }

  if (esDomicilio && p.estado_pago === 'Pendiente') {
    if (p.estado === 'En preparacion')
      lista.push(
        <Alerta key="pago" tono="ambar" icono={<Clock aria-hidden />}>
          Domicilio sin pagar
        </Alerta>,
      )
    else if (p.estado === 'Despachado')
      lista.push(
        <Alerta key="pago" tono="ambar" icono={<Clock aria-hidden />}>
          Salió sin pagar: falta cobrar
        </Alerta>,
      )
    else if (p.estado === 'Entregado')
      lista.push(
        <Alerta key="pago" tono="roja" icono={<AlertTriangle aria-hidden />}>
          Se entregó sin pagar: falta cobrar
        </Alerta>,
      )
  }

  if (p.estado !== 'Cancelado') {
    if (p.aviso_ok === false && !avisandoAlCliente(p)) {
      lista.push(
        <Alerta key="bot" tono="palida" icono={<MessageCircle aria-hidden />}>
          No le llegó el WhatsApp al cliente
        </Alerta>,
      )
    } else if (avisandoAlCliente(p)) {
      const desde = p.actualizado_en ? new Date(p.actualizado_en).getTime() : ahora
      if (ahora - desde > 120_000)
        lista.push(
          <Alerta key="bot" tono="ambar" icono={<MessageCircle aria-hidden />}>
            Al cliente todavía no le llega el WhatsApp
          </Alerta>,
        )
    }
  }

  if (!lista.length) return null
  return <div className="alertas">{lista}</div>
}

/** El número del pedido dentro del botón: "Ya lo vi · 912". El botón nunca queda sin dueño. */
function NumeroEnBoton({ p }: { p: Pedido }) {
  if (p.consecutivo == null) return null
  return (
    <span className="paso-numero" aria-label={`del pedido ${p.consecutivo}`}>
      {p.consecutivo}
    </span>
  )
}

/** El siguiente paso, siempre abajo y a lo ancho. Un solo botón (dos en Por confirmar). */
function SiguientePaso({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  if (p.estado === 'Por confirmar') {
    // Se decide de una: "Sí, lo hacemos" también lo marca como visto.
    return (
      <>
        <button className="boton boton-verde boton-paso" onClick={conCandado(() => acciones.mover(p, 'Confirmado'))}>
          <ThumbsUp aria-hidden />
          Sí, lo hacemos
          <NumeroEnBoton p={p} />
        </button>
        <button className="boton boton-peligro boton-paso" onClick={conCandado(() => acciones.noSePuede(p))}>
          <ThumbsDown aria-hidden />
          No se puede
        </button>
      </>
    )
  }
  if (esSinRecibir(p)) {
    return (
      <button className="boton boton-dorado boton-paso" onClick={conCandado(() => acciones.recibir(p))}>
        <Eye aria-hidden />
        Ya lo vi
        <NumeroEnBoton p={p} />
      </button>
    )
  }
  switch (p.estado) {
    case 'Nuevo':
    case 'Confirmado':
      return (
        <button className="boton boton-primario boton-paso" onClick={conCandado(() => acciones.mover(p, 'En preparacion'))}>
          <ChefHat aria-hidden />
          Empezar a preparar
          <NumeroEnBoton p={p} />
        </button>
      )
    case 'En preparacion':
      return (
        <button className="boton boton-primario boton-paso" onClick={conCandado(() => acciones.mover(p, 'Despachado'))}>
          {p.tipo === 'Domicilio' ? <Truck aria-hidden /> : <PackageCheck aria-hidden />}
          {p.tipo === 'Domicilio' ? 'Ya salió' : 'Ya está listo'}
          <NumeroEnBoton p={p} />
        </button>
      )
    case 'Despachado':
      return (
        <button className="boton boton-verde boton-paso" onClick={conCandado(() => acciones.mover(p, 'Entregado'))}>
          <CheckCheck aria-hidden />
          Ya se entregó
          <NumeroEnBoton p={p} />
        </button>
      )
    default:
      return null
  }
}

/** "Ver dirección, teléfono y pago" (o lo que tenga el pedido). */
function textoDetalle(p: Pedido): string {
  const partes = [p.tipo === 'Domicilio' ? 'dirección' : null, 'teléfono', 'pago', (p.observaciones ?? '').trim() ? 'nota del cliente' : null].filter(
    Boolean,
  ) as string[]
  return `Ver ${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

function TarjetaPedidoBase({
  p,
  acciones,
  resultado,
  entregadoReciente,
}: {
  p: Pedido
  acciones: AccionesPedido
  /** Los 3 s después del toque: la tarjeta se queda y dice a dónde pasó. */
  resultado?: string
  /** Entregado hace menos de 5 minutos: se queda en gris con "No se entregó todavía". */
  entregadoReciente?: boolean
}) {
  const [abierta, setAbierta] = useState(false)
  const sinRecibir = esSinRecibir(p)
  const lineas = lineasDe(p)
  const digitos = telefonoDigitos(p.telefono)
  const esDomicilio = p.tipo === 'Domicilio'
  const final = p.estado === 'Entregado' || p.estado === 'Cancelado'
  const observaciones = (p.observaciones ?? '').trim()
  const porConfirmar = p.estado === 'Por confirmar'

  let pie: ReactNode = null
  if (resultado) {
    pie = (
      <p className="resultado" role="status">
        <CheckCircle2 aria-hidden />
        {resultado}
      </p>
    )
  } else if (entregadoReciente) {
    pie = (
      <button className="boton boton-neutro boton-paso" onClick={conCandado(() => acciones.noEntregado(p))}>
        <Undo2 aria-hidden />
        No se entregó todavía
        <NumeroEnBoton p={p} />
      </button>
    )
  } else if (!final) {
    pie = <SiguientePaso p={p} acciones={acciones} />
  }

  return (
    <motion.article
      id={`pedido-${p.id}`}
      layout="position"
      initial={{ opacity: 0, y: 28, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 40, transition: { duration: 0.35 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.9 }}
      className={[
        'tarjeta',
        abierta ? 'abierta' : '',
        sinRecibir && !resultado ? 'tarjeta-sin-recibir' : '',
        porConfirmar ? 'tarjeta-por-confirmar' : '',
        p.estado === 'Cancelado' ? 'tarjeta-cancelada' : '',
        entregadoReciente ? 'tarjeta-entregada' : '',
        resultado ? 'tarjeta-con-resultado' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={`Pedido ${p.consecutivo ?? 'sin anotar'} de ${p.cliente ?? 'cliente sin nombre'}`}
    >
      {porConfirmar && !resultado ? (
        <p className="franja franja-confirmar">¿Lo podemos hacer? Toquen Sí o No. Al cliente le llega la respuesta por WhatsApp.</p>
      ) : sinRecibir && !resultado ? (
        <p className="franja franja-nuevo">Pedido nuevo</p>
      ) : entregadoReciente ? (
        <p className="franja franja-entregado">Entregado</p>
      ) : null}

      <header className="tarjeta-cabeza">
        {p.consecutivo != null ? (
          <span className="tarjeta-numero">
            <span className="tarjeta-numeral">Pedido</span>
            {p.consecutivo}
          </span>
        ) : (
          <span className="tarjeta-numero tarjeta-sin-numero">Pedido sin anotar</span>
        )}
        <div className="tarjeta-quien">
          <h3 className="tarjeta-cliente">{p.cliente?.trim() || 'Cliente sin nombre'}</h3>
          {esDomicilio ? (
            <span className="insignia insignia-domicilio">
              <Bike aria-hidden />A domicilio
            </span>
          ) : (
            <span className="insignia insignia-punto">
              <Store aria-hidden />
              Recoge en el punto
            </span>
          )}
        </div>
      </header>

      <div className="insignias">
        {final ? <p className={`estado-final estado-${p.estado.toLowerCase()}`}>{nombreEstado(p)}</p> : <Tiempo p={p} />}
        {p.estado === 'Despachado' && <span className="insignia insignia-camino">{nombreEstado(p)}</span>}
      </div>

      <Alertas p={p} />

      <ul className="lineas" aria-label="Lo que pidieron">
        {lineas.length ? (
          lineas.map((l, i) => {
            const v = lineaVisible(l)
            return (
              <li key={i} className="linea">
                <span className="linea-cantidad">{v.cantidad ?? ''}</span>
                <span className="linea-nombre">
                  {v.nombre}
                  {v.paquete && <span className="linea-paquete"> {v.paquete}</span>}
                  {v.nota && <span className="linea-nota">{v.nota}</span>}
                </span>
              </li>
            )
          })
        ) : (
          <li className="linea linea-detalle">{p.detalle || 'El pedido no dice qué pidieron. Llamen al cliente.'}</li>
        )}
      </ul>

      <button
        className="boton boton-neutro boton-detalle"
        aria-expanded={abierta}
        aria-controls={`detalle-${p.id}`}
        onClick={() => setAbierta((a) => !a)}
      >
        {abierta ? <ChevronUp aria-hidden /> : <ChevronDown aria-hidden />}
        {abierta ? 'Ocultar' : textoDetalle(p)}
      </button>

      {abierta && (
        <div className="detalle" id={`detalle-${p.id}`}>
          {observaciones && (
            <p className="observaciones">
              <strong>Nota del cliente:</strong> {observaciones}
            </p>
          )}

          {esDomicilio &&
            (p.direccion?.trim() ? (
              <a className="contacto-direccion" href={enlaceMapa(p.direccion)} target="_blank" rel="noreferrer">
                <MapPin aria-hidden />
                <span>
                  {p.direccion} <span className="contacto-mapa">(ver en el mapa)</span>
                </span>
              </a>
            ) : (
              <p className="contacto-direccion contacto-falta">
                <MapPin aria-hidden />
                Falta la dirección: pídansela al cliente.
              </p>
            ))}

          {p.telefono?.trim() && (
            <div className="contacto-telefono">
              <span className="contacto-numero">
                <Phone aria-hidden />
                {digitos ? telefonoLegible(digitos) : `WhatsApp: ${p.telefono}`}
              </span>
              {digitos && (
                <span className="contacto-botones">
                  <a className="boton boton-whatsapp boton-chico" href={`https://wa.me/${digitos}`} target="_blank" rel="noreferrer">
                    <MessageCircle aria-hidden />
                    WhatsApp
                  </a>
                  <a className="boton boton-neutro boton-chico" href={`tel:+${digitos}`}>
                    <PhoneCall aria-hidden />
                    Llamar
                  </a>
                </span>
              )}
            </div>
          )}

          <div className="dinero">
            <div className="fila-dinero">
              <span>Productos</span>
              <span className="fila-dinero-valor">{pesos(p.subtotal)}</span>
            </div>
            {esDomicilio && <CampoDomicilio key={p.id} p={p} acciones={acciones} />}
            <div className="fila-dinero fila-total">
              <span>{esDomicilio && p.valor_domicilio == null ? 'Total sin domicilio' : 'Total'}</span>
              <span className="fila-dinero-valor">{pesos(p.total)}</span>
            </div>
            <p className="pago-forma">Paga con: {p.forma_pago?.trim() || 'no lo dijo'}</p>
            <p className="pago-pregunta" id={`pago-${p.id}`}>
              ¿Ya pagó?
            </p>
            <div className="selector-pago" role="group" aria-labelledby={`pago-${p.id}`}>
              <button
                className={`selector-pago-opcion es-pendiente ${p.estado_pago === 'Pendiente' ? 'activa' : ''}`}
                aria-pressed={p.estado_pago === 'Pendiente'}
                onClick={() => p.estado_pago !== 'Pendiente' && acciones.cambiarPago(p, 'Pendiente')}
              >
                {p.estado_pago === 'Pendiente' && <Clock aria-hidden />}
                Sin pagar
              </button>
              <button
                className={`selector-pago-opcion es-pagado ${p.estado_pago === 'Pagado' ? 'activa' : ''}`}
                aria-pressed={p.estado_pago === 'Pagado'}
                onClick={() => p.estado_pago !== 'Pagado' && acciones.cambiarPago(p, 'Pagado')}
              >
                {p.estado_pago === 'Pagado' && <Check aria-hidden />}
                Pagado
              </button>
            </div>
          </div>

          <AvisoBot p={p} />

          <button className="boton boton-fantasma boton-mas" onClick={conCandado(() => acciones.masOpciones(p))}>
            Más opciones
          </button>
        </div>
      )}

      {pie && <footer className={`tarjeta-acciones ${porConfirmar && !resultado ? 'tarjeta-acciones-doble' : ''}`}>{pie}</footer>}
    </motion.article>
  )
}

export const TarjetaPedido = memo(TarjetaPedidoBase)
