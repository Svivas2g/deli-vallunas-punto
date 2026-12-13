import { useEffect, useState } from 'react'
import { LogOut, Megaphone, RefreshCw } from 'lucide-react'
import { anunciador, type OpcionVoz } from '../audio/voz'
import type { Ajustes as TipoAjustes } from '../hooks/useAjustes'
import type { EstadoConexion } from '../hooks/usePedidos'
import { horaCorta } from '../lib/formato'
import { PanelLateral } from './PanelLateral'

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
  alSalir,
  alRecargar,
  conexion,
  ultimaCarga,
  pantallaEncendida,
}: {
  abierto: boolean
  alCerrar: () => void
  ajustes: TipoAjustes
  cambiar: (c: Partial<TipoAjustes>) => void
  alProbarVoz: () => void
  alSalir: () => void
  alRecargar: () => void
  conexion: EstadoConexion
  ultimaCarga: number | null
  pantallaEncendida: boolean
}) {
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

  const enEspanol = voces.filter((v) => v.idioma.toLowerCase().startsWith('es'))
  const otras = voces.filter((v) => !v.idioma.toLowerCase().startsWith('es'))
  const actual = anunciador.vozActual()

  return (
    <PanelLateral abierto={abierto} titulo="Ajustes" alCerrar={alCerrar}>
      <section className="ajustes-grupo">
        <h3>Voz</h3>
        {!anunciador.disponible ? (
          <p className="nota nota-error">Este navegador no tiene voz. Usa Chrome o Edge actualizados.</p>
        ) : (
          <label className="ajuste">
            <span className="ajuste-etiqueta">Voz que anuncia los pedidos</span>
            <select
              value={ajustes.vozURI ?? ''}
              onChange={(e) => cambiar({ vozURI: e.target.value || null })}
            >
              <option value="">Automática ({actual ? `${actual.name}, ${actual.lang}` : 'sin voces todavía'})</option>
              {enEspanol.length > 0 && (
                <optgroup label="En español">
                  {enEspanol.map((v) => (
                    <option key={v.uri} value={v.uri}>
                      {v.nombre} ({v.idioma})
                    </option>
                  ))}
                </optgroup>
              )}
              {otras.length > 0 && (
                <optgroup label="Otros idiomas">
                  {otras.map((v) => (
                    <option key={v.uri} value={v.uri}>
                      {v.nombre} ({v.idioma})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {voces.length > 0 && enEspanol.length === 0 && (
              <span className="nota nota-error">
                Este equipo no tiene voces en español. Instala una en la configuración de idioma del sistema.
              </span>
            )}
          </label>
        )}
        <Opciones
          etiqueta="Velocidad de la voz"
          valor={ajustes.velocidadVoz}
          opciones={[0.85, 1, 1.15]}
          formato={(v) => (v < 1 ? 'Despacio' : v > 1 ? 'Rápido' : 'Normal')}
          alCambiar={(v) => cambiar({ velocidadVoz: v })}
        />
        <button className="boton boton-neutro" onClick={alProbarVoz}>
          <Megaphone aria-hidden />
          Probar voz
        </button>
      </section>

      <section className="ajustes-grupo">
        <h3>Avisos</h3>
        <Opciones
          etiqueta="Repetir el anuncio de pedidos sin recibir cada"
          valor={ajustes.repetirCadaSeg}
          opciones={[15, 30, 45, 60, 90]}
          formato={(v) => `${v} s`}
          alCambiar={(v) => cambiar({ repetirCadaSeg: v })}
        />
        <Opciones
          etiqueta="Recordar los pedidos programados antes de su hora"
          valor={ajustes.recordatorioMin}
          opciones={[15, 30, 45, 60, 90]}
          formato={(v) => `${v} min`}
          alCambiar={(v) => cambiar({ recordatorioMin: v })}
        />
      </section>

      <section className="ajustes-grupo">
        <h3>Este equipo</h3>
        <dl className="ajustes-datos">
          <div>
            <dt>Conexión</dt>
            <dd>{conexion === 'en-linea' ? 'En línea, en tiempo real' : conexion === 'reconectando' ? 'Reconectando' : 'Sin conexión'}</dd>
          </div>
          <div>
            <dt>Última recarga</dt>
            <dd>{ultimaCarga ? horaCorta(new Date(ultimaCarga)) : 'Todavía no'}</dd>
          </div>
          <div>
            <dt>Pantalla siempre encendida</dt>
            <dd>{pantallaEncendida ? 'Sí' : 'No disponible en este navegador'}</dd>
          </div>
        </dl>
        <button className="boton boton-neutro" onClick={alRecargar}>
          <RefreshCw aria-hidden />
          Recargar pedidos
        </button>
      </section>

      <section className="ajustes-grupo ajustes-salir">
        <button className="boton boton-peligro" onClick={alSalir}>
          <LogOut aria-hidden />
          Salir de este equipo
        </button>
        <p className="nota">Después de salir, hay que escribir la clave del punto otra vez.</p>
      </section>
    </PanelLateral>
  )
}
