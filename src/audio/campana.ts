// Campanazo sintetizado con Web Audio: tres notas de campana (arpegio mayor) que
// suben y una última que se sostiene. Sin archivos de audio: funciona sin red.

let contexto: AudioContext | null = null

function obtenerContexto(): AudioContext | null {
  if (contexto) return contexto
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  contexto = new Ctor()
  return contexto
}

/** Debe llamarse dentro de un toque del usuario (los navegadores lo exigen). */
export async function desbloquearAudio(): Promise<boolean> {
  const ctx = obtenerContexto()
  if (!ctx) return false
  try {
    if (ctx.state !== 'running') await ctx.resume()
    // Un buffer en silencio termina de "abrir" el audio en Safari/iOS.
    const buffer = ctx.createBuffer(1, 1, 22050)
    const fuente = ctx.createBufferSource()
    fuente.buffer = buffer
    fuente.connect(ctx.destination)
    fuente.start(0)
  } catch {
    return false
  }
  return ctx.state === 'running'
}

export function audioListo(): boolean {
  return contexto?.state === 'running'
}

// Parciales de una campana pequeña: relación de frecuencia, volumen y caída.
const PARCIALES = [
  { r: 1, g: 1, caida: 1.6 },
  { r: 2, g: 0.42, caida: 1.0 },
  { r: 2.76, g: 0.3, caida: 0.7 },
  { r: 4.07, g: 0.14, caida: 0.45 },
  { r: 5.4, g: 0.08, caida: 0.3 },
]

function nota(ctx: AudioContext, destino: AudioNode, frecuencia: number, inicio: number, volumen: number, largo = 1) {
  for (const p of PARCIALES) {
    const osc = ctx.createOscillator()
    const ganancia = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = frecuencia * p.r
    const pico = volumen * p.g
    const fin = inicio + p.caida * largo
    ganancia.gain.setValueAtTime(0.0001, inicio)
    ganancia.gain.exponentialRampToValueAtTime(pico, inicio + 0.008)
    ganancia.gain.exponentialRampToValueAtTime(0.0001, fin)
    osc.connect(ganancia).connect(destino)
    osc.start(inicio)
    osc.stop(fin + 0.05)
  }
}

/** Toca el campanazo y resuelve cuando termina (≈1,8 s). */
export function tocarCampana(): Promise<void> {
  const ctx = obtenerContexto()
  if (!ctx || ctx.state !== 'running') return Promise.resolve()
  const ahora = ctx.currentTime + 0.03

  // Compresor + ganancia: suena fuerte sin distorsionar.
  const compresor = ctx.createDynamicsCompressor()
  compresor.threshold.value = -18
  compresor.knee.value = 8
  compresor.ratio.value = 6
  compresor.attack.value = 0.002
  compresor.release.value = 0.25
  const maestro = ctx.createGain()
  maestro.gain.value = 1.6
  compresor.connect(maestro).connect(ctx.destination)

  // Mi mayor: Mi5, Sol#5, Si5 y vuelve a Mi6 sostenido.
  nota(ctx, compresor, 659.25, ahora, 0.55)
  nota(ctx, compresor, 830.61, ahora + 0.16, 0.55)
  nota(ctx, compresor, 987.77, ahora + 0.32, 0.55)
  nota(ctx, compresor, 1318.51, ahora + 0.52, 0.6, 1.3)

  return new Promise((resolver) => setTimeout(resolver, 1900))
}
