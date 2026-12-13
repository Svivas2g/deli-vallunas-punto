import { AnimatePresence, MotionConfig } from 'motion/react'
import { useCallback, useMemo, useState } from 'react'
import { BadgeDollarSign, Ban, Truck, VolumeX } from 'lucide-react'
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
import { COLUMNAS, esSinRecibir, nombreEstado, nombrePedido, textoCambio, type IdColumna } from './lib/estados'
import { hoyBogota, pesos } from './lib/formato'
import type { CambioPedido, Estado, Pedido } from './tipos'

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const tituloPedido = (p: Pedido) =>
  `${mayuscula(nombrePedido(p))}${p.consecutivo != null && p.cliente?.trim() ? `, de ${p.cliente.trim()}` : ''}`

/** Pantalla completa dentro de un toque (si el navegador la permite). */
function pedirPantallaCompleta() {
  try {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {})
    }
  } catch {
    /* no disponible (iPhone) */
  }
}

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
  const [pestana, setPestana] = useState<IdColumna>('por-atender')
  const [probando, setProbando] = useState(false)

  const sinRecibir = useMemo(() => pedidos.filter(esSinRecibir), [pedidos])
  useTituloParpadeante(sinRecibir.length)

  const cifras = useMemo(() => {
    const hoy = hoyBogota()
    const deHoy = pedidos.filter((p) => p.fecha === hoy && p.estado !== 'Cancelado')
    return {
      pedidosHoy: deHoy.length,
      ventaHoy: deHoy.reduce((s, p) => s + (p.subtotal ?? 0), 0),
      entregadosHoy: deHoy.filter((p) => p.estado === 'Entregado').length,
    }
  }, [pedidos])

  // ---- Acciones de las tarjetas ----
  const acciones = useMemo<AccionesPedido>(() => {
    /** Guarda el cambio y muestra "Listo: …" con Deshacer (devuelve exactamente lo que cambió). */
    const cambiarConDeshacer = async (p: Pedido, cambios: CambioPedido, texto: string) => {
      const previo: CambioPedido = {}
      for (const clave of Object.keys(cambios) as (keyof CambioPedido)[]) {
        ;(previo as Record<string, unknown>)[clave] = p[clave]
      }
      // Un cambio de estado también marca "visto": deshacerlo lo devuelve a como estaba.
      if (cambios.estado && !p.recibido_en) previo.recibido_en = null
      const ok = await actualizar(p.id, cambios)
      if (!ok) return
      avisos.hecho(`Listo: ${texto}.`, async () => {
        const deshecho = await actualizar(p.id, previo)
        if (deshecho) avisos.hecho(`Se deshizo. ${mayuscula(nombrePedido(p))} quedó como estaba.`)
      })
    }

    const mover = async (p: Pedido, estado: Estado) => {
      // Regla del negocio: un domicilio no sale sin pago.
      if (estado === 'Despachado' && p.tipo === 'Domicilio' && p.estado_pago === 'Pendiente') {
        const r = await preguntar({
          titulo: 'Este domicilio no está pagado',
          mensaje: (
            <p>
              {tituloPedido(p)}. Total: <strong>{pesos(p.total)}</strong>
              {p.valor_domicilio == null ? ' (falta sumar el domicilio)' : ''}.
            </p>
          ),
          opciones: [
            { valor: 'pagado', texto: 'Ya pagó: sale', tono: 'primario', icono: <BadgeDollarSign aria-hidden /> },
            { valor: 'igual', texto: 'Sale sin pagar', tono: 'neutro', icono: <Truck aria-hidden /> },
          ],
          textoCerrar: 'No sale todavía',
        })
        if (r === 'pagado') await cambiarConDeshacer(p, { estado, estado_pago: 'Pagado' }, `${textoCambio(p, estado)} y quedó pagado`)
        else if (r === 'igual') await cambiarConDeshacer(p, { estado }, `${textoCambio(p, estado)} (sin pagar)`)
        return
      }
      await cambiarConDeshacer(p, { estado }, textoCambio(p, estado))
    }

    const cancelar = async (p: Pedido, porConfirmar: boolean) => {
      const r = await preguntar({
        titulo: porConfirmar ? '¿Seguro que no se puede hacer?' : '¿Cancelar este pedido?',
        mensaje: <p>{tituloPedido(p)}. Al cliente le llega un aviso por WhatsApp.</p>,
        opciones: [
          {
            valor: 'si',
            texto: porConfirmar ? 'Sí, no se puede' : 'Sí, cancelarlo',
            tono: 'peligro',
            icono: <Ban aria-hidden />,
          },
        ],
        textoCerrar: 'No, volver',
      })
      if (r === 'si') await cambiarConDeshacer(p, { estado: 'Cancelado' }, textoCambio(p, 'Cancelado'))
    }

    return {
      recibir: (p) => {
        if (!p.recibido_en) cambiarConDeshacer(p, { recibido_en: new Date().toISOString() }, `${nombrePedido(p)} quedó como visto`)
      },
      mover,
      noSePuede: (p) => cancelar(p, true),
      masOpciones: async (p) => {
        const destinos: { estado: Estado; texto: string }[] = [
          { estado: p.por_confirmar ? 'Confirmado' : 'Nuevo', texto: 'Pasarlo a Por atender' },
          { estado: 'En preparacion', texto: 'Pasarlo a Preparando' },
          { estado: 'Despachado', texto: 'Pasarlo a Listos y en camino' },
          { estado: 'Entregado', texto: 'Marcarlo como entregado' },
        ]
        const columnaActual = COLUMNAS.find((c) => c.estados.includes(p.estado))?.id
        const opciones: OpcionModal[] = destinos
          .filter((d) => d.estado !== p.estado && (columnaActual == null || !COLUMNAS.find((c) => c.id === columnaActual)!.estados.includes(d.estado)))
          .map((d) => ({ valor: d.estado, texto: d.texto, tono: 'neutro' }))
        if (p.estado !== 'Cancelado') opciones.push({ valor: 'Cancelado', texto: 'Cancelar el pedido', tono: 'peligro' })
        const r = await preguntar({
          titulo: tituloPedido(p),
          mensaje: <p>Ahora está en: {nombreEstado(p)}. ¿Qué quieres hacer?</p>,
          opciones,
        })
        if (!r) return
        if (r === 'Cancelado') return cancelar(p, false)
        await mover(p, r as Estado)
      },
      guardarDomicilio: async (p, valor) => {
        const previo: CambioPedido = { valor_domicilio: p.valor_domicilio, estado_domicilio: p.estado_domicilio }
        const ok = await actualizar(p.id, { valor_domicilio: valor, estado_domicilio: 'Confirmado' })
        if (ok)
          avisos.hecho(`Listo: el domicilio ${nombrePedido(p).replace(/^el /, "del ")} quedó en ${pesos(valor)}.`, () => {
            actualizar(p.id, previo)
          })
        return ok
      },
      cambiarPago: (p, pago) => {
        cambiarConDeshacer(p, { estado_pago: pago }, `${nombrePedido(p)} quedó ${pago === 'Pagado' ? 'pagado' : 'sin pagar'}`)
      },
    }
  }, [actualizar, preguntar, avisos])

  // ---- Ajustes ----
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

  const verPedido = useCallback(
    (id: number) => {
      const p = pedidos.find((x) => x.id === id)
      if (!p) return
      const col = COLUMNAS.find((c) => c.estados.includes(p.estado))
      if (col) setPestana(col.id)
      requestAnimationFrame(() => {
        const el = document.getElementById(`pedido-${id}`)
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        el?.classList.add('tarjeta-resaltada')
        setTimeout(() => el?.classList.remove('tarjeta-resaltada'), 2200)
      })
    },
    [pedidos],
  )

  const pedirSalida = useCallback(async () => {
    const r = await preguntar({
      titulo: '¿Salir de este equipo?',
      mensaje: <p>La pantalla deja de recibir pedidos hasta que alguien vuelva a escribir la clave del punto.</p>,
      opciones: [{ valor: 'salir', texto: 'Sí, salir', tono: 'peligro' }],
      textoCerrar: 'No, seguir aquí',
    })
    if (r === 'salir') {
      anunciador.detener()
      setPanel(null)
      await salir()
    }
  }, [preguntar, salir])

  // El aviso grande muestra la versión viva del pedido (por si ya lo vieron).
  const avisoActual = anuncios.avisos[0]
  const avisoVivo = avisoActual ? (pedidos.find((p) => p.id === avisoActual.id) ?? avisoActual) : undefined

  return (
    <div className="pantalla">
      <BarraSuperior pedidosHoy={cifras.pedidosHoy} conexion={conexion} alAbrirAjustes={() => setPanel('ajustes')} />

      {ajustes.silenciado && (
        <div className="banda banda-silencio" role="status">
          <VolumeX aria-hidden />
          <span>El sonido está apagado: los pedidos nuevos no se van a oír.</span>
          <button className="boton boton-dorado" onClick={alternarSilencio}>
            Prender el sonido
          </button>
        </div>
      )}

      <Recordatorios
        lista={anuncios.recordatorios}
        alCerrar={anuncios.descartarRecordatorio}
        alVer={(id) => {
          anuncios.descartarRecordatorio(id)
          verPedido(id)
        }}
      />

      {cargado || !errorCarga ? (
        <Tablero pedidos={pedidos} acciones={acciones} pestana={pestana} alCambiarPestana={setPestana} cargado={cargado} />
      ) : (
        <div className="error-carga" role="alert">
          <h2>No se pudieron traer los pedidos</h2>
          <p>Revisa que el internet del punto esté funcionando. La pantalla lo vuelve a intentar sola cada minuto.</p>
          <button className="boton boton-primario boton-paso" onClick={recargar}>
            Intentar otra vez
          </button>
        </div>
      )}

      <Historial abierto={panel === 'historial'} alCerrar={() => setPanel('ajustes')} pedidos={pedidos} acciones={acciones} />
      <Ajustes
        abierto={panel === 'ajustes'}
        alCerrar={() => setPanel(null)}
        ajustes={ajustes}
        cambiar={cambiar}
        alProbarVoz={probarVoz}
        probando={probando}
        alSilenciar={alternarSilencio}
        alAbrirHistorial={() => setPanel('historial')}
        alSalir={pedirSalida}
        alRecargar={() => {
          recargar()
          avisos.hecho('Listo: se volvieron a cargar los pedidos.')
        }}
        conexion={conexion}
        ultimaCarga={ultimaCarga}
        pantallaEncendida={pantallaEncendida}
        ventaHoy={cifras.ventaHoy}
        entregadosHoy={cifras.entregadosHoy}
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
    pedirPantallaCompleta()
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
              <img src={`${import.meta.env.BASE_URL}logo-transparente.png`} alt="Deli Vallunas" />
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
