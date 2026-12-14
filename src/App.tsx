import { AnimatePresence, MotionConfig } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BadgeDollarSign, Ban, Clock, Truck, VolumeX } from 'lucide-react'
import { desbloquearAudio } from './audio/campana'
import { anunciador } from './audio/voz'
import { ActivarSonido } from './componentes/ActivarSonido'
import { Ajustes } from './componentes/Ajustes'
import { ProveedorAvisos, Recordatorios, useAvisos } from './componentes/Avisos'
import { AvisoNuevoPedido } from './componentes/AvisoNuevoPedido'
import { BarraSuperior } from './componentes/BarraSuperior'
import { Buscar } from './componentes/Buscar'
import { FormDomicilio } from './componentes/FormDomicilio'
import { Historial } from './componentes/Historial'
import { Ingreso } from './componentes/Ingreso'
import { ProveedorModal, usePreguntar, type OpcionModal } from './componentes/Modal'
import { Tablero, type Reciente } from './componentes/Tablero'
import type { AccionesPedido } from './componentes/TarjetaPedido'
import { QUEDARSE_MS } from './config'
import { useAjustes } from './hooks/useAjustes'
import { useAnuncios } from './hooks/useAnuncios'
import { useAvisoInternet } from './hooks/useAvisoInternet'
import { usePedidos, type Esperado, type Resultado } from './hooks/usePedidos'
import { useSesion } from './hooks/useSesion'
import { useTituloParpadeante } from './hooks/useTitulo'
import { useWakeLock } from './hooks/useWakeLock'
import { COLUMNAS, esSinRecibir, nombreEstado, nombrePedido, textoCambio, textoResultado, type IdColumna } from './lib/estados'
import { hoyBogota, pesos } from './lib/formato'
import type { CambioPedido, Estado, Pedido } from './tipos'

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const tituloPedido = (p: Pedido) =>
  `${mayuscula(nombrePedido(p))}${p.consecutivo != null && p.cliente?.trim() ? `, de ${p.cliente.trim()}` : ''}`
const delPedido = (p: Pedido) => nombrePedido(p).replace(/^el /, 'del ')
const formaPago = (p: Pedido) => p.forma_pago?.trim() || 'no lo dijo'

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
  alSesionRechazada,
}: {
  desbloqueado: boolean
  desbloquear: (conVoz?: boolean) => void
  salir: () => Promise<void>
  alSesionRechazada: () => void
}) {
  const avisos = useAvisos()
  const preguntar = usePreguntar()
  const { ajustes, cambiar } = useAjustes()
  const { pedidos, cargado, errorCarga, conexion, ultimaCarga, recargar, actualizar } = usePedidos(true, {
    alFallar: avisos.error,
    alConflicto: avisos.info,
    alSesionRechazada,
  })
  const anuncios = useAnuncios(pedidos, cargado, desbloqueado, ajustes)
  useAvisoInternet(conexion, recargar)
  const pantallaEncendida = useWakeLock(true)
  const [panel, setPanel] = useState<null | 'historial' | 'ajustes' | 'buscar'>(null)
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

  // ---- La tarjeta que cambió se queda 3 s en su sitio diciendo a dónde pasó ----
  const [recientes, setRecientes] = useState<Map<number, Reciente>>(() => new Map())
  const fichas = useRef(new Map<number, number>())
  const quedarse = useCallback((p: Pedido, texto: string) => {
    const ficha = (fichas.current.get(p.id) ?? 0) + 1
    fichas.current.set(p.id, ficha)
    setRecientes((m) => new Map(m).set(p.id, { previo: m.get(p.id)?.previo ?? p, texto }))
    setTimeout(() => {
      if (fichas.current.get(p.id) !== ficha) return
      setRecientes((m) => {
        if (!m.has(p.id)) return m
        const nuevo = new Map(m)
        nuevo.delete(p.id)
        return nuevo
      })
    }, QUEDARSE_MS)
  }, [])
  const soltar = useCallback((id: number) => {
    fichas.current.set(id, (fichas.current.get(id) ?? 0) + 1)
    setRecientes((m) => {
      if (!m.has(id)) return m
      const nuevo = new Map(m)
      nuevo.delete(id)
      return nuevo
    })
  }, [])

  const pedidoVisto = anuncios.pedidoVisto

  // ---- Acciones de las tarjetas ----
  const acciones = useMemo<AccionesPedido>(() => {
    /**
     * Guarda el cambio solo si el pedido sigue como se vio al tocar, y muestra
     * "Listo: …" con Deshacer. Deshacer tampoco pisa lo que otro equipo haya hecho
     * después: solo aplica si el pedido sigue como lo dejó este toque.
     */
    const cambiarConDeshacer = async (p: Pedido, cambios: CambioPedido, texto: string): Promise<Resultado> => {
      const previo: CambioPedido = {}
      const esperado: Esperado = {}
      const esperadoAlDeshacer: Esperado = {}
      for (const clave of Object.keys(cambios) as (keyof CambioPedido)[]) {
        ;(previo as Record<string, unknown>)[clave] = p[clave]
        ;(esperado as Record<string, unknown>)[clave] = p[clave]
        ;(esperadoAlDeshacer as Record<string, unknown>)[clave] = cambios[clave]
      }
      // Un cambio de estado también marca "visto": deshacerlo lo devuelve a como estaba.
      if (cambios.estado && !p.recibido_en) previo.recibido_en = null
      const mueve = cambios.estado != null || cambios.recibido_en != null
      if (mueve) quedarse(p, textoResultado(p, { ...p, ...cambios }))
      if (esSinRecibir(p) && mueve) pedidoVisto(p.id)
      const r = await actualizar(p.id, cambios, esperado)
      if (r !== 'ok') {
        if (mueve) soltar(p.id)
        return r
      }
      avisos.hecho(`Listo: ${texto}.`, async () => {
        soltar(p.id)
        const deshecho = await actualizar(p.id, previo, esperadoAlDeshacer)
        if (deshecho === 'ok') avisos.hecho(`Se deshizo. ${mayuscula(nombrePedido(p))} quedó como estaba.`)
      })
      return r
    }

    const guardarDomicilio = async (p: Pedido, valor: number): Promise<Resultado> => {
      const previo: CambioPedido = { valor_domicilio: p.valor_domicilio, estado_domicilio: p.estado_domicilio }
      const r = await actualizar(
        p.id,
        { valor_domicilio: valor, estado_domicilio: 'Confirmado' },
        { valor_domicilio: p.valor_domicilio },
      )
      if (r === 'ok')
        avisos.hecho(`Listo: el domicilio ${delPedido(p)} quedó en ${pesos(valor)}.`, async () => {
          const deshecho = await actualizar(p.id, previo, { valor_domicilio: valor })
          if (deshecho === 'ok') avisos.hecho(`Se deshizo. El domicilio ${delPedido(p)} quedó como estaba.`)
        })
      return r
    }

    const mover = async (p: Pedido, estado: Estado) => {
      // Sale un domicilio: primero el valor del domicilio, después el cobro.
      if (estado === 'Despachado' && p.tipo === 'Domicilio' && p.estado !== 'Entregado') {
        let actual = p
        if (actual.valor_domicilio == null) {
          const r = await preguntar({
            titulo: 'Falta el valor del domicilio',
            mensaje: (
              <p>
                {tituloPedido(p)}. Antes de que salga, escriban cuánto vale el domicilio para saber cuánto cobrar.
              </p>
            ),
            opciones: [],
            cuerpo: (responder) => (
              <FormDomicilio
                id={`dom-modal-${p.id}`}
                etiqueta="Valor del domicilio"
                enfocar
                textoGuardar="Guardar y seguir"
                tonoGuardar="primario"
                textoCancelar="Todavía no sale"
                alCancelar={() => responder(null)}
                guardar={(v) => guardarDomicilio(p, v)}
                alGuardado={(v) => responder(String(v))}
              />
            ),
          })
          if (r == null) return
          const v = Number(r)
          actual = { ...actual, valor_domicilio: v, estado_domicilio: 'Confirmado', total: (actual.subtotal ?? 0) + v }
        }
        if (actual.estado_pago === 'Pendiente') {
          const r = await preguntar({
            titulo: '¿El cliente ya pagó?',
            mensaje: (
              <p>
                {tituloPedido(actual)} va a salir. Total a cobrar: <strong>{pesos(actual.total)}</strong>. Paga con:{' '}
                <strong>{formaPago(actual)}</strong>.
              </p>
            ),
            opciones: [
              {
                valor: 'pagado',
                texto: 'Sí, ya pagó: marcarlo pagado y que salga',
                tono: 'neutro',
                icono: <BadgeDollarSign aria-hidden />,
              },
              { valor: 'igual', texto: 'No ha pagado: que salga y pague al recibir', tono: 'neutro', icono: <Truck aria-hidden /> },
            ],
            textoCerrar: 'Todavía no sale',
            foco: 'cerrar',
          })
          if (r === 'pagado') await cambiarConDeshacer(actual, { estado, estado_pago: 'Pagado' }, `${textoCambio(actual, estado)} y quedó pagado`)
          else if (r === 'igual') await cambiarConDeshacer(actual, { estado }, `${textoCambio(actual, estado)} sin pagar: falta cobrar`)
          return
        }
        await cambiarConDeshacer(actual, { estado }, textoCambio(actual, estado))
        return
      }

      // Se entrega un domicilio que dice Sin pagar: preguntar si ya pagó.
      if (estado === 'Entregado' && p.tipo === 'Domicilio' && p.estado_pago === 'Pendiente') {
        const r = await preguntar({
          titulo: '¿El cliente ya pagó?',
          mensaje: (
            <p>
              {tituloPedido(p)} se va a marcar como entregado, pero dice Sin pagar. Total: <strong>{pesos(p.total)}</strong>. Paga con:{' '}
              <strong>{formaPago(p)}</strong>.
            </p>
          ),
          opciones: [
            { valor: 'pagado', texto: 'Sí, ya pagó', tono: 'neutro', icono: <BadgeDollarSign aria-hidden /> },
            { valor: 'debe', texto: 'Todavía no ha pagado', tono: 'neutro', icono: <Clock aria-hidden /> },
          ],
          textoCerrar: 'Volver sin cambiar nada',
          foco: 'cerrar',
        })
        if (r === 'pagado') await cambiarConDeshacer(p, { estado, estado_pago: 'Pagado' }, `${textoCambio(p, estado)} y quedó pagado`)
        else if (r === 'debe') await cambiarConDeshacer(p, { estado }, `${textoCambio(p, estado)}. Ojo: falta cobrarlo`)
        return
      }

      await cambiarConDeshacer(p, { estado }, textoCambio(p, estado))
    }

    const cancelar = async (p: Pedido, porConfirmar: boolean) => {
      const r = await preguntar({
        titulo: porConfirmar ? '¿Le decimos al cliente que no lo podemos hacer?' : '¿Cancelar este pedido?',
        mensaje: (
          <p>
            {tituloPedido(p)}. {porConfirmar ? 'Al cliente le llega la respuesta por WhatsApp.' : 'Al cliente le llega un aviso por WhatsApp.'}
          </p>
        ),
        opciones: [
          {
            valor: 'si',
            texto: porConfirmar ? 'Sí, decirle que no' : 'Sí, cancelarlo',
            tono: 'peligro',
            icono: <Ban aria-hidden />,
          },
        ],
        textoCerrar: 'Volver sin cambiar nada',
        foco: 'cerrar',
      })
      if (r === 'si') await cambiarConDeshacer(p, { estado: 'Cancelado' }, textoCambio(p, 'Cancelado'))
    }

    return {
      recibir: (p) => {
        if (!p.recibido_en) cambiarConDeshacer(p, { recibido_en: new Date().toISOString() }, `${nombrePedido(p)} quedó como visto`)
      },
      mover,
      noSePuede: (p) => cancelar(p, true),
      noEntregado: (p) => {
        cambiarConDeshacer(p, { estado: 'Despachado' }, textoCambio(p, 'Despachado'))
      },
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
          mensaje: <p>Ahora está en: {nombreEstado(p)}. ¿Qué quieren hacer?</p>,
          opciones,
          textoCerrar: 'Volver sin cambiar nada',
          foco: 'cerrar',
        })
        if (!r) return
        if (r === 'Cancelado') return cancelar(p, false)
        await mover(p, r as Estado)
      },
      guardarDomicilio,
      cambiarPago: (p, pago) => {
        cambiarConDeshacer(p, { estado_pago: pago }, `${nombrePedido(p)} quedó ${pago === 'Pagado' ? 'pagado' : 'sin pagar'}`)
      },
    }
  }, [actualizar, preguntar, avisos, quedarse, soltar, pedidoVisto])

  // ---- Ajustes ----
  const probarVoz = useCallback(async () => {
    desbloquearAudio()
    if (!desbloqueado) desbloquear(false)
    setProbando(true)
    await anunciador.probar()
    setProbando(false)
  }, [desbloqueado, desbloquear])

  const alternarSilencio = useCallback(() => {
    desbloquearAudio()
    if (!desbloqueado) desbloquear(false)
    cambiar({ silenciado: !ajustes.silenciado })
  }, [ajustes.silenciado, cambiar, desbloqueado, desbloquear])

  const pedidosRef = useRef(pedidos)
  pedidosRef.current = pedidos
  const verPedido = useCallback((id: number) => {
    const p = pedidosRef.current.find((x) => x.id === id)
    if (!p) return
    const col = COLUMNAS.find((c) => c.estados.includes(p.estado))
    if (col) setPestana(col.id)
    requestAnimationFrame(() => {
      const el = document.getElementById(`pedido-${id}`)
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el?.classList.add('tarjeta-resaltada')
      setTimeout(() => el?.classList.remove('tarjeta-resaltada'), 2200)
    })
  }, [])

  const pedirSalida = useCallback(async () => {
    const r = await preguntar({
      titulo: '¿Salir de este equipo?',
      mensaje: (
        <p>Esta pantalla deja de recibir pedidos hasta que alguien vuelva a escribir la clave del punto. Los demás equipos siguen funcionando.</p>
      ),
      opciones: [{ valor: 'salir', texto: 'Sí, salir de este equipo', tono: 'peligro' }],
      textoCerrar: 'No, seguir aquí',
      foco: 'cerrar',
    })
    if (r === 'salir') {
      anunciador.detener()
      setPanel(null)
      await salir()
    }
  }, [preguntar, salir])

  // El aviso grande muestra la versión viva del pedido (por si ya lo vieron).
  const avisoId = anuncios.avisos.find((id) => pedidos.some((p) => p.id === id))
  const avisoVivo = avisoId != null ? pedidos.find((p) => p.id === avisoId) : undefined
  const descartarAviso = anuncios.descartarAviso
  /** Cerrar a mano lleva a la tarjeta; si se cerró solo, el tablero no se mueve. */
  const cerrarAviso = useCallback(
    (p: Pedido, mirar = true) => {
      descartarAviso(p.id)
      if (mirar) verPedido(p.id)
    },
    [descartarAviso, verPedido],
  )

  return (
    <div className="pantalla">
      <BarraSuperior
        pedidosHoy={cifras.pedidosHoy}
        conexion={conexion}
        alAbrirAjustes={() => setPanel('ajustes')}
        alBuscar={() => setPanel('buscar')}
      />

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
        alCerrarTodos={anuncios.descartarRecordatorios}
        alVer={(id) => {
          anuncios.descartarRecordatorio(id)
          verPedido(id)
        }}
      />

      {cargado || !errorCarga ? (
        <Tablero
          pedidos={pedidos}
          acciones={acciones}
          pestana={pestana}
          alCambiarPestana={setPestana}
          cargado={cargado}
          recientes={recientes}
        />
      ) : (
        <div className="error-carga" role="alert">
          <h2>No se pudieron traer los pedidos</h2>
          <p>Revisen que el internet del punto esté funcionando. La pantalla lo vuelve a intentar sola cada minuto.</p>
          <button className="boton boton-primario boton-paso" onClick={recargar}>
            Intentar otra vez
          </button>
        </div>
      )}

      <Buscar
        abierto={panel === 'buscar'}
        alCerrar={() => setPanel(null)}
        pedidos={pedidos}
        acciones={acciones}
        alIrA={(id) => {
          setPanel(null)
          verPedido(id)
        }}
      />
      <Historial abierto={panel === 'historial'} alCerrar={() => setPanel(null)} pedidos={pedidos} acciones={acciones} />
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
        restantes={Math.max(0, anuncios.avisos.filter((id) => pedidos.some((p) => p.id === id && esSinRecibir(p))).length - 1)}
        alCerrar={cerrarAviso}
        alRecibir={acciones.recibir}
      />

      <AnimatePresence>
        {!desbloqueado && <ActivarSonido pendientes={sinRecibir.length} alActivar={() => desbloquear(true)} />}
      </AnimatePresence>
    </div>
  )
}

const FRASES_SESION_PERDIDA = ['Se cerró la pantalla de pedidos.', 'Hay que volver a entrar con la clave.']

export default function App() {
  const { sesion, revisada, perdida, ingresar, salir, sesionRechazada } = useSesion()
  const [desbloqueado, setDesbloqueado] = useState(false)

  const desbloquear = useCallback((conVoz = true) => {
    pedirPantallaCompleta()
    desbloquearAudio()
    anunciador.desbloquear()
    setDesbloqueado(true)
    // Confirma de una que el sonido funciona (si la TV está en silencio, se nota ya).
    if (conVoz) anunciador.anunciar(['Listo, el sonido está prendido.'], { campana: true, clave: 'arranque' })
  }, [])

  // La sesión se cerró sola: alarma en voz cada 30 s hasta que escriban la clave.
  useEffect(() => {
    if (!perdida || sesion) return
    const decir = () => anunciador.anunciar(FRASES_SESION_PERDIDA, { campana: true, clave: 'sesion-perdida' })
    decir()
    const t = setInterval(decir, 30_000)
    return () => {
      clearInterval(t)
      anunciador.quitar((a) => a.clave === 'sesion-perdida')
    }
  }, [perdida, sesion])

  return (
    <MotionConfig reducedMotion="user">
      <ProveedorAvisos>
        <ProveedorModal>
          {!revisada ? (
            <div className="arranque" aria-label="Cargando">
              <img src={`${import.meta.env.BASE_URL}logo-transparente.png`} alt="Deli Vallunas" />
            </div>
          ) : sesion ? (
            <Pantalla desbloqueado={desbloqueado} desbloquear={desbloquear} salir={salir} alSesionRechazada={sesionRechazada} />
          ) : (
            <Ingreso alIngresar={ingresar} alTocar={() => desbloquear(true)} perdida={perdida} />
          )}
        </ProveedorModal>
      </ProveedorAvisos>
    </MotionConfig>
  )
}
