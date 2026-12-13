import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef } from 'react'

/** Número que cuenta hasta su nuevo valor (contadores y venta del día). */
export function NumeroAnimado({ valor, formato = (n) => String(n) }: { valor: number; formato?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const anterior = useRef(valor)
  const reducido = useReducedMotion()
  const formatoRef = useRef(formato)
  formatoRef.current = formato

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const desde = anterior.current
    anterior.current = valor
    if (reducido || desde === valor) {
      el.textContent = formatoRef.current(valor)
      return
    }
    const control = animate(desde, valor, {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (n) => {
        el.textContent = formatoRef.current(Math.round(n))
      },
    })
    return () => control.stop()
  }, [valor, reducido])

  return <span ref={ref}>{formato(valor)}</span>
}
