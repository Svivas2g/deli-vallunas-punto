import { AnimatePresence, MotionConfig } from 'motion/react'
import { useCallback, useMemo, useState } from 'react'
import { BadgeDollarSign, Ban, Truck, VolumeX, WifiOff } from 'lucide-react'
import { desbloquearAudio } from './audio/campana'
import { anunciador } from './audio/voz'
import { ActivarSonido } from './componentes/ActivarSonido'
import { Ajustes } from './componentes/Ajustes'
import { ProveedorAvisos, Recordatorios, useAvisos } from './componentes/Avisos'
import { AvisoNuevoPedido } from './componentes/AvisoNuevoPedido'
import { BarraSuperior } from './componentes/BarraSuperior'
import { Historial } from './componentes/Historial'
import { Ingreso } from './componentes/Ingreso'
import { ProveedorModal, usePreguntar, type OpcionModal } from './componentes/Modal'
import { Tablero } from './componentes/Tablero'
import type { AccionesPedido } from './componentes/TarjetaPedido'
import { useAjustes } from './hooks/useAjustes'
import { useAnuncios } from './hooks/useAnuncios'
import { usePedidos } from './hooks/usePedidos'
import { useSesion } from './hooks/useSesion'
import { useTituloParpadeante } from './hooks/useTitulo'
import { useWakeLock } from './hooks/useWakeLock'
import { COLUMNAS, ESTADOS, esSinRecibir, nombreEstadoMenu, type IdColumna } from './lib/estados'
import { hoyBogota, pesos } from './lib/formato'
import type { Estado, Pedido } from './tipos'

const etiquetaPedido = (p: Pedido) =>
  `${p.consecutivo != null ? `#${p.consecutivo}` : 'sin número'} de ${p.cliente?.trim() || 'cliente sin nombre'}`

function Pantalla({
  desbloqueado,
  desbloquear,
  salir,
}: {
  desbloqueado: boolean
  desbloquear: () => void
  salir: () => Promise<void>
}) {
  const avisos = useAvisos()
  const preguntar = usePreguntar()
  const { ajustes, cambiar } = useAjustes()
  const { pedidos, cargado, errorCarga, conexion, ultimaCarga, recargar, actualizar } = usePedidos(true, avisos.error)
  const anuncios = useAnuncios(pedidos, cargado, desbloqueado, ajustes)
  const pantallaEncendida = useWakeLock(true)
  const [panel, setPanel] = useState<null | 'historial' | 'ajustes'>(null)
  const [pestana, setPestana] = useState<IdColumna>('nuevos')
  const [probando, setProbando] = useState(false)

  const sinRecibir = useMemo(() => pedidos.filter(esSinRecibir), [pedidos])
  useTituloParpadeante(sinRecibir.length)

  const cifras = useMemo(() => {
    const hoy = hoyBogota()
    const deHoy = pedidos.filter((p) => p.fecha === hoy && p.estado !== 'Cancelado')
    return {
      pedidosHoy: deHoy.length,
      ventaHoy: deHoy.reduce((s, p) => s + (p.subtotal ?? 0), 0),
      pendientes: pedidos.filter((p) => p.estado !== 'Entregado' && p.estado !== 'Cancelado').length,
    }
  }, [pedidos])

  // ---- Acciones de las tarjetas ----
  const acciones = useMemo<AccionesPedido>(() => {
    const mover = async (p: Pedido, estado: Estado) => {
      if (estado === 'Despachado' && p.tipo === 'Domicilio' && p.estado_pago === 'Pendiente') {
        const r = await preguntar({
          titulo: 'Este domicilio no está pagado',
          mensaje: (
            <p>
              El pedido {etiquetaPedido(p)} sale por <strong>{pesos(p.total)}</strong>
              {p.valor_domicilio == null ? ' (sin el domicilio, que sigue por cotizar)' : ''}. ¿Marcar como pagado y
              despachar?
            </p>
          ),
          opciones: [
            { valor: 'pagado', texto: 'Marcar pagado y despachar', tono: 'primario', icono: <BadgeDollarSign aria-hidden /> },
            { valor: 'igual', texto: 'Despachar igual', tono: 'neutro', icono: <Truck aria-hidden /> },
          ],
          textoCerrar: 'Cancelar',
        })
        if (r === 'pagado') await actualizar(p.id, { estado, estado_pago: 'Pagado' })
        else if (r === 'igual') await actualizar(p.id, { estado })
        return
      }
      await actualizar(p.id, { estado })
    }

    const cancelar = async (p: Pedido, verbo: 'Rechazar' | 'Cancelar') => {
      const r = await preguntar({
        titulo: `¿${verbo} el pedido ${etiquetaPedido(p)}?`,
        mensaje: <p>El bot le avisará al cliente por WhatsApp que su pedido no sigue.</p>,
        opciones: [{ valor: 'si', texto: `Sí, ${verbo.toLowerCase()} pedido`, tono: 'peligro', icono: <Ban aria-hidden /> }],
        textoCerrar: 'No, dejarlo',
      })
      if (r === 'si') {
        const ok = await actualizar(p.id, { estado: 'Cancelado' })
        if (ok) avisos.ok(`Pedido ${etiquetaPedido(p)} ${verbo === 'Rechazar' ? 'rechazado' : 'cancelado'}.`)
      }
    }

    return {
      recibir: (p) => {
        if (!p.recibido_en) actualizar(p.id, { recibido_en: new Date().toISOString() })
      },
      mover,
      rechazar: (p) => cancelar(p, 'Rechazar'),
      masOpciones: async (p) => {
        const opciones: OpcionModal[] = ESTADOS.filter((e) => e !== p.estado && e !== 'Cancelado').map((e) => ({
          valor: e,
          texto: `Pasar a ${nombreEstadoMenu(e, p.tipo)}`,
          tono: 'neutro',
        }))
        if (p.estado !== 'Cancelado') opciones.push({ valor: 'Cancelado', texto: 'Cancelar pedido', tono: 'peligro' })
        const r = await preguntar({
          titulo: `Pedido ${etiquetaPedido(p)}`,
          mensaje: <p>Está en «{nombreEstadoMenu(p.estado, p.tipo)}». Elige a qué estado corregirlo.</p>,
          opciones,
        })
        if (!r) return
        if (r === 'Cancelado') return cancelar(p, 'Cancelar')
        await mover(p, r as Estado)
      },
      guardarDomicilio: (p, valor) => actualizar(p.id, { valor_domicilio: valor, estado_domicilio: 'Confirmado' }),
      cambiarPago: (p, pago) => {
        actualizar(p.id, { estado_pago: pago })
      },
    }
  }, [actualizar, preguntar, avisos])

  // ---- Barra ----
  const probarVoz = useCallback(async () => {
    desbloquearAudio()
    if (!desbloqueado) desbloquear()
    setProbando(true)
    await anunciador.probar()
    setProbando(false)
  }, [desbloqueado, desbloquear])

  const alternarSilencio = useCallback(() => {
    desbloquearAudio()
    if (!desbloqueado) desbloquear()
    cambiar({ silenciado: !ajustes.silenciado })
  }, [ajustes.silenciado, cambiar, desbloqueado, desbloquear])

  const verPedido = useCallback((id: number) => {
    const p = pedidos.find((x) => x.id === id)
    if (!p) return
    const col = COLUMNAS.find((c) => c.estados.includes(p.estado))
    if (col) setPestana(col.id)
    requestAnimationFrame(() => {
      const el = document.getElementById(`pedido-${id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
      el?.classList.add('tarjeta-resaltada')
      setTimeout(() => el?.classList.remove('tarjeta-resaltada'), 2200)
    })
  }, [pedidos])

  const pedirSalida = useCallback(async () => {
    const r = await preguntar({
      titulo: '¿Salir de este equipo?',
      mensaje: <p>La pantalla deja de recibir pedidos hasta que alguien vuelva a escribir la clave del punto.</p>,
      opciones: [{ valor: 'salir', texto: 'Sí, salir', tono: 'peligro' }],
      textoCerrar: 'No, seguir aquí',
    })
    if (r === 'salir') {
      anunciador.detener()
      await salir()
    }
  }, [preguntar, salir])

  // El aviso grande muestra la versión viva del pedido (por si ya lo recibieron).
  const avisoActual = anuncios.avisos[0]
  const avisoVivo = avisoActual ? (pedidos.find((p) => p.id === avisoActual.id) ?? avisoActual) : undefined

  return (
    <div className="pantalla">
      <BarraSuperior
        {...cifras}
        conexion={conexion}
        silenciado={ajustes.silenciado}
        alProbarVoz={probarVoz}
        alSilenciar={alternarSilencio}
        alAbrirHistorial={() => setPanel('historial')}
        alAbrirAjustes={() => setPanel('ajustes')}
        probando={probando}
      />

      {ajustes.silenciado && (
        <button className="banda banda-silencio" onClick={alternarSilencio}>
          <VolumeX aria-hidden />
          <span>Sonido apagado: los pedidos nuevos no se anuncian en voz alta.</span>
          <span className="banda-accion">Activar sonido</span>
        </button>
      )}
      {conexion === 'sin-conexion' && (
        <div className="banda banda-conexion" role="alert">
          <WifiOff aria-hidden />
          <span>
            Sin conexión. Los pedidos nuevos no están llegando; la pantalla reintenta sola.
            {errorCarga ? ` (${errorCarga})` : ''}
          </span>
        </div>
      )}

      <Recordatorios lista={anuncios.recordatorios} alCerrar={anuncios.descartarRecordatorio} alVer={(id) => {
        anuncios.descartarRecordatorio(id)
        verPedido(id)
      }} />

      {cargado || !errorCarga ? (
        <Tablero pedidos={pedidos} acciones={acciones} pestana={pestana} alCambiarPestana={setPestana} cargado={cargado} />
      ) : (
        <div className="error-carga" role="alert">
          <WifiOff aria-hidden />
          <h2>No se pudieron cargar los pedidos</h2>
          <p>{errorCarga}</p>
          <p>Revisa el internet del punto. La pantalla vuelve a intentar sola cada minuto.</p>
          <button className="boton boton-primario boton-grande" onClick={recargar}>
            Intentar de nuevo
          </button>
        </div>
      )}

      <Historial abierto={panel === 'historial'} alCerrar={() => setPanel(null)} pedidos={pedidos} acciones={acciones} />
      <Ajustes
        abierto={panel === 'ajustes'}
        alCerrar={() => setPanel(null)}
        ajustes={ajustes}
        cambiar={cambiar}
        alProbarVoz={probarVoz}
        alSalir={pedirSalida}
        alRecargar={() => {
          recargar()
          avisos.info('Recargando pedidos…')
        }}
        conexion={conexion}
        ultimaCarga={ultimaCarga}
        pantallaEncendida={pantallaEncendida}
      />

      <AvisoNuevoPedido
        pedido={desbloqueado ? avisoVivo : undefined}
        restantes={Math.max(0, anuncios.avisos.length - 1)}
        alCerrar={(p) => {
          anuncios.descartarAviso(p.id)
          verPedido(p.id)
        }}
        alRecibir={acciones.recibir}
      />

      <AnimatePresence>
        {!desbloqueado && <ActivarSonido pendientes={sinRecibir.length} alActivar={desbloquear} />}
      </AnimatePresence>
    </div>
  )
}

export default function App() {
  const { sesion, revisada, ingresar, salir } = useSesion()
  const [desbloqueado, setDesbloqueado] = useState(false)

  const desbloquear = useCallback(() => {
    desbloquearAudio()
    anunciador.desbloquear()
    setDesbloqueado(true)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <ProveedorAvisos>
        <ProveedorModal>
          {!revisada ? (
            <div className="arranque" aria-label="Cargando">
              <img src={`${import.meta.env.BASE_URL}logo_delivallunas.png`} alt="Deli Vallunas" />
            </div>
          ) : sesion ? (
            <Pantalla desbloqueado={desbloqueado} desbloquear={desbloquear} salir={salir} />
          ) : (
            <Ingreso alIngresar={ingresar} alTocar={desbloquear} />
          )}
        </ProveedorModal>
      </ProveedorAvisos>
    </MotionConfig>
  )
}
