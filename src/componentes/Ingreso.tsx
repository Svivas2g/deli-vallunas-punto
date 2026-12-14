import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'

/** Ingreso: un solo campo, la clave del punto (el usuario va fijo en la configuración). */
export function Ingreso({
  alIngresar,
  alTocar,
  perdida,
}: {
  alIngresar: (clave: string) => Promise<string | null>
  /** El toque de "Entrar" sirve también para prender el sonido y la pantalla completa. */
  alTocar: () => void
  /** La sesión se cerró sola, sin que nadie tocara "Salir". */
  perdida?: boolean
}) {
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!clave.trim()) {
      setError('Escribe la clave del punto.')
      return
    }
    alTocar()
    setEnviando(true)
    setError(null)
    const fallo = await alIngresar(clave.trim())
    setEnviando(false)
    if (fallo) setError(fallo)
  }

  return (
    <main className={`ingreso ${perdida ? 'ingreso-perdida' : ''}`}>
      {perdida && (
        <div className="franja-perdida" role="alert">
          <AlertTriangle aria-hidden />
          <p>
            <strong>Se cerró la pantalla de pedidos.</strong> Nadie tocó «Salir»: la sesión se venció o se cerró. Mientras no
            escriban la clave, aquí no llegan los pedidos nuevos.
          </p>
        </div>
      )}
      <motion.div
        className="ingreso-caja"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      >
        <img src={`${import.meta.env.BASE_URL}logo-transparente.png`} alt="Deli Vallunas, Deliciosa Tradición" className="ingreso-logo" />
        <h1 className="ingreso-titulo">Pedidos del punto</h1>
        <form onSubmit={enviar} className="ingreso-formulario" noValidate>
          <label htmlFor="clave" className="ingreso-etiqueta">
            Clave del punto
          </label>
          <input
            id="clave"
            name="clave"
            type={ver ? 'text' : 'password'}
            autoComplete="current-password"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? 'clave-error' : 'clave-ayuda'}
            autoFocus
          />
          <button type="button" className="boton boton-neutro ingreso-ver" onClick={() => setVer((v) => !v)} aria-pressed={ver}>
            {ver ? 'Ocultar clave' : 'Mostrar clave'}
          </button>
          {error ? (
            <p id="clave-error" className="campo-error" role="alert">
              {error}
            </p>
          ) : (
            <p id="clave-ayuda" className="ingreso-ayuda">
              Se escribe una sola vez en este equipo.
            </p>
          )}
          <button className="boton boton-primario ingreso-boton" type="submit" disabled={enviando}>
            {enviando && <Loader2 className="girando" aria-hidden />}
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </motion.div>
    </main>
  )
}
