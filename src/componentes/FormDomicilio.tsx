import { useState, type FormEvent } from 'react'
import { Check, Loader2 } from 'lucide-react'
import { DOMICILIO_CONFIRMAR, DOMICILIO_TOPE } from '../config'
import type { Resultado } from '../hooks/usePedidos'
import { leerPesos, pesos } from '../lib/formato'

/**
 * Campo del valor del domicilio, el mismo en la tarjeta y en la pregunta de "Ya
 * salió". Entiende "5000", "5.000", "5,000", "5000.00" y "$ 5.000"; muestra cuánto
 * va a guardar antes de guardarlo; pide confirmación por encima de $ 30.000 y no
 * acepta más de $ 50.000. Mientras guarda dice "Guardando…" y, si falla, conserva
 * lo escrito.
 */
export function FormDomicilio({
  id,
  etiqueta,
  valorInicial,
  textoGuardar = 'Guardar',
  tonoGuardar = 'neutro',
  textoCancelar,
  alCancelar,
  guardar,
  alGuardado,
  enfocar,
}: {
  id: string
  etiqueta: string
  valorInicial?: number | null
  textoGuardar?: string
  tonoGuardar?: 'neutro' | 'primario'
  textoCancelar?: string
  alCancelar?: () => void
  guardar: (valor: number) => Promise<Resultado>
  alGuardado?: (valor: number) => void
  enfocar?: boolean
}) {
  const [texto, setTexto] = useState(valorInicial != null ? String(valorInicial) : '')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [confirmar, setConfirmar] = useState<number | null>(null)

  const lectura = texto.trim() ? leerPesos(texto) : null
  const vistaPrevia = lectura?.valor != null && lectura.valor <= DOMICILIO_TOPE ? lectura.valor : null

  const enviar = async (e?: FormEvent) => {
    e?.preventDefault()
    if (guardando) return
    const l = leerPesos(texto)
    if (l.error != null) {
      setError(l.error)
      return
    }
    if (l.valor > DOMICILIO_TOPE) {
      setError(`Ese valor es muy alto para un domicilio (más de ${pesos(DOMICILIO_TOPE)}). Revísenlo.`)
      return
    }
    if (l.valor > DOMICILIO_CONFIRMAR && confirmar !== l.valor) {
      setError(null)
      setConfirmar(l.valor)
      return
    }
    setError(null)
    setGuardando(true)
    const r = await guardar(l.valor)
    setGuardando(false)
    setConfirmar(null)
    if (r === 'ok') alGuardado?.(l.valor)
    else if (r === 'error') setError('No se guardó. Lo escrito sigue aquí: intenten otra vez.')
  }

  const ayudaId = `${id}-ayuda`
  const errorId = `${id}-error`

  return (
    <form className="campo-domicilio" onSubmit={enviar} noValidate>
      <label htmlFor={id}>{etiqueta}</label>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={texto}
        autoFocus={enfocar}
        onChange={(e) => {
          setTexto(e.target.value.slice(0, 16))
          setError(null)
          setConfirmar(null)
        }}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : ayudaId}
      />
      {error ? (
        <p className="campo-error" id={errorId} role="alert">
          {error}
        </p>
      ) : (
        <p className="campo-vista" id={ayudaId}>
          {vistaPrevia != null ? (
            <>
              Se va a guardar: <strong>{pesos(vistaPrevia)}</strong>
            </>
          ) : (
            'Escriban el valor en pesos, por ejemplo 5000.'
          )}
        </p>
      )}
      {confirmar != null ? (
        <div className="campo-confirmar" role="alertdialog" aria-label="Confirmar el valor del domicilio">
          <p>
            ¿El domicilio vale <strong>{pesos(confirmar)}</strong>? Es más de lo normal.
          </p>
          <div className="campo-domicilio-botones">
            <button className="boton boton-primario boton-grande" type="submit" disabled={guardando} autoFocus>
              {guardando ? <Loader2 className="girando" aria-hidden /> : <Check aria-hidden />}
              {guardando ? 'Guardando…' : `Sí, vale ${pesos(confirmar)}`}
            </button>
            <button type="button" className="boton boton-neutro boton-grande" onClick={() => setConfirmar(null)}>
              Corregir el valor
            </button>
          </div>
        </div>
      ) : (
        <div className="campo-domicilio-botones">
          <button
            className={`boton boton-${tonoGuardar} boton-grande boton-guardar ${guardando ? 'cargando' : ''}`}
            type="submit"
            aria-disabled={guardando}
          >
            {guardando ? <Loader2 className="girando" aria-hidden /> : <Check aria-hidden />}
            {guardando ? 'Guardando…' : textoGuardar}
          </button>
          {alCancelar && (
            <button type="button" className="boton boton-neutro boton-grande" onClick={alCancelar}>
              {textoCancelar ?? 'No cambiar'}
            </button>
          )}
        </div>
      )}
    </form>
  )
}
