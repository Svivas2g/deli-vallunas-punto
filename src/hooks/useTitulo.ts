import { useEffect } from 'react'

const TITULO = 'Deli Vallunas · Pedidos'

/** Hace parpadear el título de la pestaña mientras haya pedidos sin recibir. */
export function useTituloParpadeante(sinRecibir: number) {
  useEffect(() => {
    if (!sinRecibir) {
      document.title = TITULO
      return
    }
    const aviso = `(${sinRecibir}) ${sinRecibir === 1 ? 'Nuevo pedido' : 'Nuevos pedidos'}`
    let alterno = true
    document.title = aviso
    const t = setInterval(() => {
      alterno = !alterno
      document.title = alterno ? aviso : TITULO
    }, 1000)
    return () => {
      clearInterval(t)
      document.title = TITULO
    }
  }, [sinRecibir])
}
