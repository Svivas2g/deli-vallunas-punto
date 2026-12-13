import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react'

/** Pantalla de ingreso: solo la clave del punto (el usuario va fijo en la configuración). */
export function Ingreso({
  alIngresar,
  alTocar,
}: {
  alIngresar: (clave: string) => Promise<string | null>
  /** El toque de "Entrar" sirve también para activar el sonido. */
  alTocar: () => void
}) {
  const [clave, setClave] = useState('')
  const [ver, setVer] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    alTocar()
    if (!clave.trim()) {
      setError('Escribe la clave del punto.')
      return
    }
    setEnviando(true)
    setError(null)
    const fallo = await alIngresar(clave.trim())
    setEnviando(false)
    if (fallo) setError(fallo)
  }

  return (
    <main className="ingreso">
      <motion.div
        className="ingreso-caja"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
      >
        <img src={`${import.meta.env.BASE_URL}logo_delivallunas.png`} alt="Deli Vallunas, Deliciosa Tradición" className="ingreso-logo" />
        <h1 className="ingreso-titulo">Pedidos del punto</h1>
        <form onSubmit={enviar} className="ingreso-formulario" noValidate>
          <label htmlFor="clave" className="ingreso-etiqueta">
            Clave del punto
          </label>
          <div className="ingreso-campo">
            <input
              id="clave"
              name="clave"
              type={ver ? 'text' : 'password'}
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? 'clave-error' : 'clave-ayuda'}
              autoFocus
            />
            <button
              type="button"
              className="boton-icono"
              onClick={() => setVer((v) => !v)}
              aria-label={ver ? 'Ocultar la clave' : 'Mostrar la clave'}
            >
              {ver ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </button>
          </div>
          {error ? (
            <p id="clave-error" className="campo-error" role="alert">
              {error}
            </p>
          ) : (
            <p id="clave-ayuda" className="ingreso-ayuda">
              Se pide una sola vez en este equipo.
            </p>
          )}
          <button className="boton boton-primario boton-grande ingreso-boton" type="submit" disabled={enviando}>
            {enviando ? <Loader2 className="girando" aria-hidden /> : <LogIn aria-hidden />}
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </motion.div>
    </main>
  )
}
