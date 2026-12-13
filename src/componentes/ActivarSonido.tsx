import { motion } from 'motion/react'
import { Hand } from 'lucide-react'

/**
 * Pantalla de arranque. Los navegadores no dejan sonar una página hasta que alguien
 * la toca: este toque prende el sonido y pone la pantalla completa.
 */
export function ActivarSonido({ pendientes, alActivar }: { pendientes: number; alActivar: () => void }) {
  return (
    <motion.div
      className="arranque-capa"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.25 } }}
      onClick={alActivar}
    >
      <img src={`${import.meta.env.BASE_URL}logo-transparente.png`} alt="Deli Vallunas" className="arranque-logo" />
      <p className="arranque-titulo">Pedidos del punto</p>
      <button
        className="boton boton-primario arranque-boton"
        onClick={(e) => {
          e.stopPropagation()
          alActivar()
        }}
        autoFocus
      >
        <Hand aria-hidden />
        Toca aquí para empezar
      </button>
      {pendientes > 0 && (
        <p className="arranque-pendientes">
          {pendientes === 1 ? 'Hay 1 pedido esperando' : `Hay ${pendientes} pedidos esperando`}
        </p>
      )}
      <p className="arranque-texto">Con este toque se prende el sonido para oír los pedidos.</p>
    </motion.div>
  )
}
