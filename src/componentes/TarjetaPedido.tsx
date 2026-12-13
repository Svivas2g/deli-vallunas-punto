import { motion } from 'motion/react'
import { memo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Bike,
  CalendarClock,
  Check,
  CheckCheck,
  ChefHat,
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
  Truck,
} from 'lucide-react'
import { useAhora } from '../hooks/useAhora'
import { avisandoAlCliente, esSinRecibir, nombreEstado } from '../lib/estados'
import {
  cuandoEs,
  duracionEnPalabras,
  enlaceMapa,
  minutosEntre,
  pesos,
  telefonoDigitos,
  telefonoLegible,
} from '../lib/formato'
import { lineasDe } from '../lib/habla'
import type { Estado, Pedido } from '../tipos'

export interface AccionesPedido {
  recibir: (p: Pedido) => void
  mover: (p: Pedido, estado: Estado) => void
  noSePuede: (p: Pedido) => void
  masOpciones: (p: Pedido) => void
  guardarDomicilio: (p: Pedido, valor: number) => Promise<boolean>
  cambiarPago: (p: Pedido, pago: Pedido['estado_pago']) => void
}

/** "Llegó hace 12 minutos", en verde, ámbar o rojo según la espera. */
function Tiempo({ p }: { p: Pedido }) {
  const ahora = new Date(useAhora())
  const programado = p.programado_para ? new Date(p.programado_para) : null

  if (programado && programado.getTime() > ahora.getTime()) {
    const faltan = Math.ceil((programado.getTime() - ahora.getTime()) / 60000)
    return <p className="tiempo tiempo-programado">Faltan {duracionEnPalabras(faltan)}</p>
  }

  // Un programado que ya llegó a su hora cuenta desde la hora programada.
  const desde = programado && programado.getTime() > new Date(p.creado_en).getTime() ? programado : new Date(p.creado_en)
  const min = minutosEntre(desde, ahora)
  const conColor = p.estado === 'Nuevo' || p.estado === 'Confirmado' || p.estado === 'En preparacion'
  const tono = !conColor ? 'neutro' : min < 10 ? 'verde' : min < 20 ? 'ambar' : 'rojo'
  const texto =
    desde === programado
      ? min < 1
        ? 'Ya es la hora'
        : `Era para hace ${duracionEnPalabras(min)}`
      : min < 1
        ? 'Acaba de llegar'
        : `Llegó hace ${duracionEnPalabras(min)}`
  return <p className={`tiempo tiempo-${tono}`}>{texto}</p>
}

function CampoDomicilio({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  const sinValor = p.valor_domicilio == null
  const [editando, setEditando] = useState(false)
  const [digitos, setDigitos] = useState(p.valor_domicilio != null ? String(p.valor_domicilio) : '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!digitos) {
      setError('Escribe cuánto vale el domicilio.')
      return
    }
    const valor = Number(digitos)
    if (valor > 500_000) {
      setError('Ese valor parece muy alto. Revísalo.')
      return
    }
    setError(null)
    setGuardando(true)
    const ok = await acciones.guardarDomicilio(p, valor)
    setGuardando(false)
    if (ok) setEditando(false)
  }

  if (!sinValor && !editando) {
    return (
      <div className="fila-dinero">
        <span>Domicilio</span>
        <span className="fila-dinero-valor">
          {pesos(p.valor_domicilio)}
          <button
            className="boton boton-neutro boton-chico"
            onClick={() => {
              setDigitos(String(p.valor_domicilio ?? ''))
              setEditando(true)
            }}
          >
            Cambiar
          </button>
        </span>
      </div>
    )
  }

  return (
    <form className="campo-domicilio" onSubmit={guardar}>
      <label htmlFor={`dom-${p.id}`}>{sinValor ? 'Falta poner el valor del domicilio' : 'Valor del domicilio'}</label>
      <input
        id={`dom-${p.id}`}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Escribe el valor"
        value={digitos ? pesos(Number(digitos)) : ''}
        onChange={(e) => setDigitos(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 7))}
        aria-invalid={!!error}
        aria-describedby={error ? `dom-err-${p.id}` : undefined}
      />
      {error && (
        <p className="campo-error" id={`dom-err-${p.id}`}>
          {error}
        </p>
      )}
      <div className="campo-domicilio-botones">
        <button className="boton boton-primario boton-grande" type="submit" disabled={guardando}>
          {guardando ? <Loader2 className="girando" aria-hidden /> : <Check aria-hidden />}
          Guardar
        </button>
        {editando && (
          <button type="button" className="boton boton-neutro boton-grande" onClick={() => setEditando(false)}>
            No cambiar
          </button>
        )}
      </div>
    </form>
  )
}

function AvisoBot({ p }: { p: Pedido }) {
  const ahora = useAhora()
  if (avisandoAlCliente(p)) {
    const desde = p.actualizado_en ? new Date(p.actualizado_en).getTime() : ahora
    if (ahora - desde > 120_000) {
      return (
        <p className="aviso-bot aviso-bot-tarde">
          <AlertTriangle aria-hidden />
          <span>Al cliente todavía no le ha llegado el aviso por WhatsApp. Si es urgente, escríbele.</span>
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

/** El siguiente paso, siempre abajo y a lo ancho. Un solo botón (dos en Por confirmar). */
function SiguientePaso({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  if (esSinRecibir(p)) {
    return (
      <button className="boton boton-dorado boton-paso" onClick={() => acciones.recibir(p)}>
        <Eye aria-hidden />
        Ya lo vi
      </button>
    )
  }
  switch (p.estado) {
    case 'Por confirmar':
      return (
        <>
          <button className="boton boton-verde boton-paso" onClick={() => acciones.mover(p, 'Confirmado')}>
            <ThumbsUp aria-hidden />
            Sí, lo hacemos
          </button>
          <button className="boton boton-peligro boton-paso" onClick={() => acciones.noSePuede(p)}>
            <ThumbsDown aria-hidden />
            No se puede
          </button>
        </>
      )
    case 'Nuevo':
    case 'Confirmado':
      return (
        <button className="boton boton-primario boton-paso" onClick={() => acciones.mover(p, 'En preparacion')}>
          <ChefHat aria-hidden />
          Empezar a preparar
        </button>
      )
    case 'En preparacion':
      return (
        <button className="boton boton-primario boton-paso" onClick={() => acciones.mover(p, 'Despachado')}>
          {p.tipo === 'Domicilio' ? <Truck aria-hidden /> : <PackageCheck aria-hidden />}
          {p.tipo === 'Domicilio' ? 'Ya salió' : 'Ya está listo'}
        </button>
      )
    case 'Despachado':
      return (
        <button className="boton boton-verde boton-paso" onClick={() => acciones.mover(p, 'Entregado')}>
          <CheckCheck aria-hidden />
          Ya se entregó
        </button>
      )
    default:
      return null
  }
}

function TarjetaPedidoBase({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  const sinRecibir = esSinRecibir(p)
  const lineas = lineasDe(p)
  const digitos = telefonoDigitos(p.telefono)
  const esDomicilio = p.tipo === 'Domicilio'
  const final = p.estado === 'Entregado' || p.estado === 'Cancelado'
  const observaciones = (p.observaciones ?? '').trim()
  const porConfirmar = p.estado === 'Por confirmar'

  return (
    <motion.article
      id={`pedido-${p.id}`}
      layout="position"
      initial={{ opacity: 0, y: 28, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.9 }}
      className={`tarjeta ${sinRecibir ? 'tarjeta-sin-recibir' : ''} ${porConfirmar ? 'tarjeta-por-confirmar' : ''} ${p.estado === 'Cancelado' ? 'tarjeta-cancelada' : ''}`}
      aria-label={`Pedido ${p.consecutivo ?? 'sin número'} de ${p.cliente ?? 'cliente sin nombre'}`}
    >
      {porConfirmar ? (
        <p className="franja franja-confirmar">Hay que confirmar con el cliente</p>
      ) : sinRecibir ? (
        <p className="franja franja-nuevo">Pedido nuevo</p>
      ) : null}

      <header className="tarjeta-cabeza">
        {p.consecutivo != null ? (
          <span className="tarjeta-numero">
            <span className="tarjeta-numeral">Pedido</span>
            {p.consecutivo}
          </span>
        ) : (
          <span className="tarjeta-numero tarjeta-sin-numero">Sin número</span>
        )}
        <h3 className="tarjeta-cliente">{p.cliente?.trim() || 'Cliente sin nombre'}</h3>
      </header>

      <div className="insignias">
        {final ? <p className={`estado-final estado-${p.estado.toLowerCase()}`}>{nombreEstado(p)}</p> : <Tiempo p={p} />}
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
        {p.estado === 'Despachado' && <span className="insignia insignia-camino">{nombreEstado(p)}</span>}
      </div>

      {p.programado_para && (
        <p className="programado">
          <CalendarClock aria-hidden />
          Es para {cuandoEs(p.programado_para)}
        </p>
      )}

      {p.consecutivo == null ? (
        <p className="alerta alerta-roja" role="alert">
          <PhoneCall aria-hidden />
          No quedó en la hoja: llama al cliente
        </p>
      ) : (
        !p.en_hoja && (
          <p className="alerta alerta-ambar">
            <AlertTriangle aria-hidden />
            Este pedido no quedó en la hoja de Google.
          </p>
        )
      )}

      <ul className="lineas" aria-label="Lo que pidieron">
        {lineas.length ? (
          lineas.map((l, i) => (
            <li key={i} className="linea">
              <span className="linea-cantidad">{l.cantidad || ''}</span>
              <span className="linea-nombre">
                {l.nombre}
                {l.nota?.trim() && <span className="linea-nota">{l.nota}</span>}
              </span>
            </li>
          ))
        ) : (
          <li className="linea linea-detalle">{p.detalle || 'El pedido no dice qué pidieron. Llama al cliente.'}</li>
        )}
      </ul>

      <div className="secundario">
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
              Falta la dirección: pídesela al cliente.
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
          {esDomicilio && <CampoDomicilio key={`${p.id}-${p.valor_domicilio}`} p={p} acciones={acciones} />}
          <div className="fila-dinero fila-total">
            <span>{esDomicilio && p.valor_domicilio == null ? 'Total sin domicilio' : 'Total'}</span>
            <span className="fila-dinero-valor">{pesos(p.total)}</span>
          </div>
          <p className="pago-forma">Paga con: {p.forma_pago?.trim() || 'no lo dijo'}</p>
          <div className="selector-pago" role="group" aria-label="¿Ya pagó?">
            <button
              className={`selector-pago-opcion es-pendiente ${p.estado_pago === 'Pendiente' ? 'activa' : ''}`}
              aria-pressed={p.estado_pago === 'Pendiente'}
              onClick={() => p.estado_pago !== 'Pendiente' && acciones.cambiarPago(p, 'Pendiente')}
            >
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
      </div>

      {/* "Más opciones" va arriba del paso; el paso queda pegado al borde de abajo
          aunque la tarjeta sea más alta que la pantalla. */}
      <button className="boton boton-fantasma boton-mas" onClick={() => acciones.masOpciones(p)}>
        Más opciones
      </button>
      {!final && (
        <footer className="tarjeta-acciones">
          <SiguientePaso p={p} acciones={acciones} />
        </footer>
      )}
    </motion.article>
  )
}

export const TarjetaPedido = memo(TarjetaPedidoBase)
