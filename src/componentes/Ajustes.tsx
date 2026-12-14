import { useEffect, useState } from 'react'
import { History, LogOut, Maximize, Megaphone, Minimize, RefreshCw, Volume2, VolumeX } from 'lucide-react'
import { anunciador, etiquetaVoz, type OpcionVoz } from '../audio/voz'
import type { Ajustes as TipoAjustes } from '../hooks/useAjustes'
import type { EstadoConexion } from '../hooks/usePedidos'
import { conPunto, horaCorta, pesos } from '../lib/formato'
import { PanelLateral } from './PanelLateral'

function usePantallaCompleta() {
  const [activa, setActiva] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const f = () => setActiva(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const alternar = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      /* el navegador no lo permitió */
    }
  }
  return { activa, disponible: !!document.fullscreenEnabled, alternar }
}

function Opciones<T extends number>({
  etiqueta,
  valor,
  opciones,
  formato,
  alCambiar,
}: {
  etiqueta: string
  valor: T
  opciones: T[]
  formato: (v: T) => string
  alCambiar: (v: T) => void
}) {
  return (
    <fieldset className="ajuste">
      <legend>{etiqueta}</legend>
      <div className="segmentos">
        {opciones.map((o) => (
          <button key={o} className={`segmento ${o === valor ? 'activo' : ''}`} aria-pressed={o === valor} onClick={() => alCambiar(o)}>
            {formato(o)}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

export function Ajustes({
  abierto,
  alCerrar,
  ajustes,
  cambiar,
  alProbarVoz,
  probando,
  alSilenciar,
  alAbrirHistorial,
  alSalir,
  alRecargar,
  conexion,
  ultimaCarga,
  pantallaEncendida,
  ventaHoy,
  entregadosHoy,
}: {
  abierto: boolean
  alCerrar: () => void
  ajustes: TipoAjustes
  cambiar: (c: Partial<TipoAjustes>) => void
  alProbarVoz: () => void
  probando: boolean
  alSilenciar: () => void
  alAbrirHistorial: () => void
  alSalir: () => void
  alRecargar: () => void
  conexion: EstadoConexion
  ultimaCarga: number | null
  pantallaEncendida: boolean
  ventaHoy: number
  entregadosHoy: number
}) {
  const pantalla = usePantallaCompleta()
  const [voces, setVoces] = useState<OpcionVoz[]>(() => anunciador.listarVoces())
  useEffect(() => {
    const quitar = anunciador.alCambiarVoces(() => setVoces(anunciador.listarVoces()))
    return () => {
      quitar()
    }
  }, [])
  useEffect(() => {
    if (abierto) setVoces(anunciador.listarVoces())
  }, [abierto])

  // listarVoces ya trae solo las de español, de la más natural a la menos.
  const enEspanol = voces
  const recomendada = anunciador.vozRecomendada()
  const nombreVoz = (v: OpcionVoz) => {
    const etiqueta = etiquetaVoz(v)
    return `${v.nombre}${etiqueta ? ` · ${etiqueta}` : ''}`
  }

  return (
    <PanelLateral abierto={abierto} titulo="Ajustes" alCerrar={alCerrar}>
      <section className="ajustes-grupo">
        <p className="venta-hoy">
          Venta de hoy (pedidos tomados, sin contar cancelados): <strong>{pesos(ventaHoy)}</strong>
        </p>
        <p className="nota">
          Suma los productos de los pedidos de hoy, estén o no entregados o pagados. No suma los domicilios. Entregados: {entregadosHoy}.
        </p>
        <button className="boton boton-neutro boton-ajuste" onClick={alAbrirHistorial}>
          <History aria-hidden />
          Ver los entregados y cancelados de hoy
        </button>
      </section>

      <section className="ajustes-grupo">
        <button className="boton boton-neutro boton-ajuste" onClick={alProbarVoz} disabled={probando}>
          <Megaphone aria-hidden />
          {probando ? 'Sonando…' : 'Probar la voz'}
        </button>
        <button className={`boton boton-ajuste ${ajustes.silenciado ? 'boton-dorado' : 'boton-neutro'}`} onClick={alSilenciar}>
          {ajustes.silenciado ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
          {ajustes.silenciado ? 'Prender el sonido' : 'Apagar el sonido'}
        </button>
        {pantalla.disponible && (
          <button className="boton boton-neutro boton-ajuste" onClick={pantalla.alternar}>
            {pantalla.activa ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
            {pantalla.activa ? 'Salir de pantalla completa' : 'Pantalla completa'}
          </button>
        )}
      </section>

      <section className="ajustes-grupo">
        <h3>La voz</h3>
        {!anunciador.disponible ? (
          <p className="nota nota-error">Este navegador no tiene voz. Usa Chrome o Edge.</p>
        ) : (
          <label className="ajuste">
            <span className="ajuste-etiqueta">Voz que anuncia los pedidos</span>
            <select value={ajustes.vozURI ?? ''} onChange={(e) => cambiar({ vozURI: e.target.value || null })}>
              <option value="">
                La recomendada ({recomendada ? recomendada.name : 'todavía no hay voces'})
              </option>
              {enEspanol.length > 0 && (
                <optgroup label="Otras voces en español">
                  {enEspanol.map((v) => (
                    <option key={v.uri} value={v.uri}>
                      {nombreVoz(v)}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {anunciador.hayVocesCargadas && enEspanol.length === 0 && (
              <span className="nota nota-error">Este equipo no tiene voces en español. Hay que instalar una en la configuración del equipo.</span>
            )}
            {recomendada && etiquetaVoz({ nombre: recomendada.name, idioma: recomendada.lang }) !== 'muy natural' && (
              <span className="nota">
                Para una voz más natural, abre esta pantalla en Microsoft Edge: trae la voz de Salomé, colombiana.
              </span>
            )}
          </label>
        )}
        <Opciones
          etiqueta="Qué tan rápido habla"
          valor={ajustes.velocidadVoz}
          opciones={[0.8, 0.9, 1]}
          formato={(v) => (v < 0.85 ? 'Más despacio' : v < 0.95 ? 'Normal' : 'Más rápido')}
          alCambiar={(v) => cambiar({ velocidadVoz: v })}
        />
        <Opciones
          etiqueta="Repetir el aviso de pedidos sin ver cada"
          valor={ajustes.repetirCadaSeg}
          opciones={[15, 30, 60]}
          formato={(v) => `${v} segundos`}
          alCambiar={(v) => cambiar({ repetirCadaSeg: v })}
        />
        <Opciones
          etiqueta="Recordar los pedidos programados"
          valor={ajustes.recordatorioMin}
          opciones={[30, 45, 60]}
          formato={(v) => `${v} minutos antes`}
          alCambiar={(v) => cambiar({ recordatorioMin: v })}
        />
      </section>

      <section className="ajustes-grupo">
        <h3>Este equipo</h3>
        <ul className="ajustes-datos">
          <li>{conexion === 'en-linea' ? 'Conectado: los pedidos llegan solos.' : conexion === 'reconectando' ? 'Conectando…' : 'Sin internet: los pedidos nuevos no van a llegar.'}</li>
          <li>{conPunto(`Última revisión de pedidos: ${ultimaCarga ? horaCorta(new Date(ultimaCarga)) : 'todavía no'}`)}</li>
          <li>{pantallaEncendida ? 'La pantalla se mantiene encendida.' : 'Este navegador no puede mantener la pantalla encendida: revisa que el equipo no se apague solo.'}</li>
        </ul>
        <button className="boton boton-neutro boton-ajuste" onClick={alRecargar}>
          <RefreshCw aria-hidden />
          Volver a cargar los pedidos
        </button>
      </section>

      <section className="ajustes-grupo ajustes-salir">
        <button className="boton boton-peligro boton-ajuste" onClick={alSalir}>
          <LogOut aria-hidden />
          Salir de este equipo
        </button>
        <p className="nota">Después de salir hay que escribir otra vez la clave del punto.</p>
      </section>
    </PanelLateral>
  )
}
