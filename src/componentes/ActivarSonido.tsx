import { motion } from 'motion/react'
import { Volume2 } from 'lucide-react'

/**
 * Los navegadores no dejan sonar una página hasta que alguien la toca.
 * Esta capa aparece al abrir y se quita con el primer toque.
 */
export function ActivarSonido({ pendientes, alActivar }: { pendientes: number; alActivar: () => void }) {
  return (
    <motion.button
      className="activar-sonido"
      onClick={alActivar}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
      autoFocus
    >
      <img src={`${import.meta.env.BASE_URL}logo_delivallunas.png`} alt="" className="activar-logo" />
      <span className="activar-titulo">Toca para activar el sonido</span>
      <span className="activar-texto">
        Así la pantalla puede anunciar los pedidos en voz alta. El navegador no deja sonar nada hasta que alguien toca.
      </span>
      {pendientes > 0 && (
        <span className="activar-pendientes">
          {pendientes === 1 ? 'Hay 1 pedido esperando' : `Hay ${pendientes} pedidos esperando`}
        </span>
      )}
      <span className="boton boton-primario boton-enorme activar-boton">
        <Volume2 aria-hidden />
        Activar sonido
      </span>
    </motion.button>
  )
}
