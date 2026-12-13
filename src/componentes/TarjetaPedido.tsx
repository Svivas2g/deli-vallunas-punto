import { motion } from 'motion/react'
import { memo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Bike,
  CalendarClock,
  Check,
  CheckCheck,
  ChefHat,
  CircleHelp,
  Clock,
  Hand,
  Loader2,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  PackageCheck,
  Pencil,
  Phone,
  PhoneCall,
  Store,
  ThumbsUp,
  Truck,
  XCircle,
} from 'lucide-react'
import { useAhora } from '../hooks/useAhora'
import { avisandoAlCliente, esSinRecibir, nombreEstado } from '../lib/estados'
import {
  duracion,
  enlaceMapa,
  fechaProgramada,
  horaCorta,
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
  rechazar: (p: Pedido) => void
  masOpciones: (p: Pedido) => void
  guardarDomicilio: (p: Pedido, valor: number) => Promise<boolean>
  cambiarPago: (p: Pedido, pago: Pedido['estado_pago']) => void
}

/** Reloj vivo: cuánto lleva el pedido esperando. */
function RelojPedido({ p }: { p: Pedido }) {
  const ahora = new Date(useAhora())
  const programado = p.programado_para ? new Date(p.programado_para) : null

  if (programado && programado.getTime() > ahora.getTime() && p.estado !== 'Despachado') {
    const faltan = Math.ceil((programado.getTime() - ahora.getTime()) / 60000)
    return (
      <span className="reloj reloj-programado" title="Tiempo que falta para la hora programada">
        <CalendarClock aria-hidden />
        <span>Faltan {duracion(faltan)}</span>
      </span>
    )
  }

  // Para un programado que ya llegó a su hora, se cuenta desde la hora programada.
  const desde = programado && programado.getTime() > new Date(p.creado_en).getTime() ? programado : new Date(p.creado_en)
  const min = minutosEntre(desde, ahora)
  const conColor = p.estado === 'Nuevo' || p.estado === 'Confirmado' || p.estado === 'En preparacion'
  const tono = !conColor ? 'neutro' : min < 10 ? 'verde' : min < 20 ? 'ambar' : 'rojo'
  return (
    <span className={`reloj reloj-${tono}`} title={`Llegó a las ${horaCorta(p.creado_en)}`}>
      <Clock aria-hidden />
      <span>{duracion(min)}</span>
    </span>
  )
}

function CampoDomicilio({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  const sinValor = p.valor_domicilio == null
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(p.valor_domicilio != null ? String(p.valor_domicilio) : '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    const limpio = texto.replace(/\D/g, '')
    if (!limpio) {
      setError('Escribe el valor del domicilio en pesos.')
      return
    }
    const valor = Number(limpio)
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
          <button
            className="boton-icono boton-icono-chico"
            onClick={() => {
              setTexto(String(p.valor_domicilio ?? ''))
              setEditando(true)
            }}
            aria-label="Cambiar el valor del domicilio"
            title="Cambiar el valor del domicilio"
          >
            <Pencil aria-hidden />
          </button>
          {pesos(p.valor_domicilio)}
        </span>
      </div>
    )
  }

  const visible = texto ? Number(texto.replace(/\D/g, '')).toLocaleString('es-CO') : ''
  return (
    <form className="campo-domicilio" onSubmit={guardar}>
      <label htmlFor={`dom-${p.id}`}>
        Domicilio {sinValor && <span className="etiqueta-por-cotizar">por cotizar</span>}
      </label>
      <div className="campo-domicilio-fila">
        <span className="campo-prefijo" aria-hidden>
          $
        </span>
        <input
          id={`dom-${p.id}`}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Valor"
          value={visible}
          onChange={(e) => setTexto(e.target.value.replace(/\D/g, '').slice(0, 7))}
          aria-invalid={!!error}
          aria-describedby={error ? `dom-err-${p.id}` : undefined}
        />
        <button className="boton boton-primario boton-chico" type="submit" disabled={guardando}>
          {guardando ? <Loader2 className="girando" aria-hidden /> : <Check aria-hidden />}
          Guardar
        </button>
        {editando && (
          <button type="button" className="boton boton-fantasma boton-chico" onClick={() => setEditando(false)}>
            Volver
          </button>
        )}
      </div>
      {error && (
        <p className="campo-error" id={`dom-err-${p.id}`}>
          {error}
        </p>
      )}
    </form>
  )
}

function AvisoBot({ p }: { p: Pedido }) {
  const ahora = useAhora()
  if (avisandoAlCliente(p)) {
    const desde = p.actualizado_en ? new Date(p.actualizado_en).getTime() : ahora
    const tarde = ahora - desde > 120_000
    return tarde ? (
      <p className="aviso-bot aviso-bot-tarde">
        <AlertTriangle aria-hidden />
        El bot no ha confirmado el aviso al cliente. Si es urgente, escríbele tú.
      </p>
    ) : (
      <p className="aviso-bot aviso-bot-enviando">
        <Loader2 className="girando" aria-hidden />
        Avisando al cliente…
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

function BotonesPrincipales({ p, acciones }: { p: Pedido; acciones: AccionesPedido }) {
  const recibido = !!p.recibido_en
  const botonRecibido = !recibido && (p.estado === 'Nuevo' || p.estado === 'Por confirmar') && (
    <button className="boton boton-dorado boton-grande boton-recibido" onClick={() => acciones.recibir(p)}>
      <Hand aria-hidden />
      Recibido
    </button>
  )
  switch (p.estado) {
    case 'Por confirmar':
      return (
        <>
          {botonRecibido}
          <button className="boton boton-primario boton-grande" onClick={() => acciones.mover(p, 'Confirmado')}>
            <ThumbsUp aria-hidden />
            Confirmar
          </button>
          <button className="boton boton-peligro" onClick={() => acciones.rechazar(p)}>
            <XCircle aria-hidden />
            Rechazar
          </button>
        </>
      )
    case 'Nuevo':
    case 'Confirmado':
      return (
        <>
          {botonRecibido}
          <button className="boton boton-primario boton-grande" onClick={() => acciones.mover(p, 'En preparacion')}>
            <ChefHat aria-hidden />
            Empezar a preparar
          </button>
        </>
      )
    case 'En preparacion':
      return p.tipo === 'Domicilio' ? (
        <button className="boton boton-primario boton-grande" onClick={() => acciones.mover(p, 'Despachado')}>
          <Truck aria-hidden />
          Despachar
        </button>
      ) : (
        <button className="boton boton-primario boton-grande" onClick={() => acciones.mover(p, 'Despachado')}>
          <PackageCheck aria-hidden />
          Listo para recoger
        </button>
      )
    case 'Despachado':
      return (
        <button className="boton boton-verde boton-grande" onClick={() => acciones.mover(p, 'Entregado')}>
          <CheckCheck aria-hidden />
          Entregado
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

  return (
    <motion.article
      id={`pedido-${p.id}`}
      layout="position"
      initial={{ opacity: 0, y: 28, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.9 }}
      className={`tarjeta ${sinRecibir ? 'tarjeta-sin-recibir' : ''} ${p.estado === 'Cancelado' ? 'tarjeta-cancelada' : ''}`}
      aria-label={`Pedido ${p.consecutivo ?? 'sin número'} de ${p.cliente ?? 'cliente sin nombre'}`}
    >
      <header className="tarjeta-cabeza">
        {p.consecutivo != null ? (
          <span className="tarjeta-numero">
            <span className="tarjeta-numeral" aria-hidden>
              #
            </span>
            {p.consecutivo}
          </span>
        ) : (
          <span className="tarjeta-numero tarjeta-sin-numero">Sin número</span>
        )}
        <div className="tarjeta-quien">
          <h3 className="tarjeta-cliente">{p.cliente?.trim() || 'Cliente sin nombre'}</h3>
          <span className="tarjeta-hora">Llegó {horaCorta(p.creado_en)}</span>
        </div>
        {!final && <RelojPedido p={p} />}
      </header>

      <div className="insignias">
        {esDomicilio ? (
          <span className="insignia insignia-domicilio">
            <Bike aria-hidden />
            Domicilio
          </span>
        ) : (
          <span className="insignia insignia-punto">
            <Store aria-hidden />
            Recoge en el punto
          </span>
        )}
        {p.programado_para && (
          <span className="insignia insignia-programado">
            <CalendarClock aria-hidden />
            {fechaProgramada(p.programado_para)}
          </span>
        )}
        {p.estado === 'Por confirmar' && (
          <span className="insignia insignia-confirmar">
            <CircleHelp aria-hidden />
            Por confirmar
          </span>
        )}
        {(p.estado === 'Despachado' || final) && (
          <span className={`insignia insignia-estado insignia-${p.estado.toLowerCase()}`}>{nombreEstado(p)}</span>
        )}
        {sinRecibir && <span className="insignia insignia-nuevo">Sin recibir</span>}
      </div>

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

      <ul className="lineas">
        {lineas.length ? (
          lineas.map((l, i) => (
            <li key={i} className="linea">
              <span className="linea-cantidad">{l.cantidad || ''}</span>
              <span className="linea-por" aria-hidden>
                {l.cantidad ? '×' : ''}
              </span>
              <span className="linea-nombre">
                {l.nombre}
                {l.nota?.trim() && <span className="linea-nota">{l.nota}</span>}
              </span>
            </li>
          ))
        ) : (
          <li className="linea linea-detalle">{p.detalle || 'El pedido no trae detalle.'}</li>
        )}
      </ul>

      {observaciones && (
        <p className="observaciones">
          <span className="observaciones-titulo">Observaciones</span>
          {observaciones}
        </p>
      )}

      <div className="contacto">
        {esDomicilio && p.direccion?.trim() && (
          <a className="contacto-direccion" href={enlaceMapa(p.direccion)} target="_blank" rel="noreferrer">
            <MapPin aria-hidden />
            <span>{p.direccion}</span>
          </a>
        )}
        {esDomicilio && !p.direccion?.trim() && (
          <p className="contacto-direccion contacto-falta">
            <MapPin aria-hidden />
            Sin dirección: pídesela al cliente.
          </p>
        )}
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
      </div>

      <div className="dinero">
        <div className="fila-dinero">
          <span>Subtotal</span>
          <span className="fila-dinero-valor">{pesos(p.subtotal)}</span>
        </div>
        {esDomicilio && <CampoDomicilio key={`${p.id}-${p.valor_domicilio}`} p={p} acciones={acciones} />}
        <div className="fila-dinero fila-total">
          <span>Total{esDomicilio && p.valor_domicilio == null ? ' sin domicilio' : ''}</span>
          <span className="fila-dinero-valor">{pesos(p.total)}</span>
        </div>
        <div className="pago">
          <span className="pago-forma">{p.forma_pago?.trim() || 'Forma de pago sin definir'}</span>
          <div className="selector-pago" role="group" aria-label="Estado del pago">
            {(['Pendiente', 'Pagado'] as const).map((opcion) => (
              <button
                key={opcion}
                className={`selector-pago-opcion ${p.estado_pago === opcion ? 'activa' : ''} ${opcion === 'Pagado' ? 'es-pagado' : 'es-pendiente'}`}
                aria-pressed={p.estado_pago === opcion}
                onClick={() => p.estado_pago !== opcion && acciones.cambiarPago(p, opcion)}
              >
                {opcion === 'Pagado' && <Check aria-hidden />}
                {opcion}
              </button>
            ))}
          </div>
        </div>
      </div>

      <AvisoBot p={p} />

      <footer className="tarjeta-acciones">
        <BotonesPrincipales p={p} acciones={acciones} />
        <button
          className="boton-icono boton-mas"
          onClick={() => acciones.masOpciones(p)}
          aria-label={`Corregir estado o cancelar el pedido ${p.consecutivo ?? ''}`}
          title="Corregir estado o cancelar"
        >
          <MoreHorizontal aria-hidden />
        </button>
      </footer>
    </motion.article>
  )
}

export const TarjetaPedido = memo(TarjetaPedidoBase)
