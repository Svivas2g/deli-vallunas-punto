// Voz en español con la Web Speech API y una cola de anuncios.
//
// Cada anuncio es: campanazo (opcional) + frases cortas dichas una por una.
// Las frases cortas evitan el corte de Chrome en frases de más de ~15 s, y el
// temporizador de respaldo evita que la cola se trabe cuando el navegador no
// dispara `onend` (pasa en Chrome y en equipos sin voces instaladas).

import { tocarCampana } from './campana'

export interface OpcionVoz {
  uri: string
  nombre: string
  idioma: string
  local: boolean
}

interface Anuncio {
  frases: string[]
  campana: boolean
  /** Identifica el anuncio para no repetirlo en la cola ("pendientes", "nuevos:7,8"). */
  clave?: string
  /** Pedidos de los que habla: si los marcan como vistos, el anuncio sobra. */
  pedidos?: number[]
}

export interface OpcionesAnuncio {
  campana?: boolean
  clave?: string
  pedidos?: number[]
}

// --- Cómo se elige la voz -------------------------------------------------------
// El dueño pidió una voz femenina y poco robótica. La voz depende del equipo y del
// navegador, así que cada voz disponible recibe un puntaje: calidad primero
// (neuronal > Google > mejorada > normal), luego que sea femenina, luego el acento
// (Colombia antes que el resto de Latinoamérica, y esta antes que España).
// Las voces de juguete de Apple (Eddy, Grandpa, Rocko…) quedan al final: son las
// más robóticas y fue la que se coló en las primeras pruebas.

const ACENTO: Record<string, number> = {
  'es-co': 15, 'es-us': 10, 'es-mx': 10, 'es-419': 10, 'es-ve': 9, 'es-pe': 8,
  'es-ec': 8, 'es-cl': 7, 'es-ar': 6, 'es-es': 3,
}

// Nombres de voces femeninas conocidas: Microsoft neuronales (Edge) y de Windows,
// Apple (macOS/iOS) y Android. Se comparan sin tildes y en minúsculas.
const FEMENINAS = [
  'salome', 'dalia', 'paloma', 'elvira', 'elena', 'paola', 'beatriz', 'candela', 'carlota',
  'larissa', 'marina', 'nuria', 'renata', 'yolanda', 'abril', 'estrella', 'irene', 'laia',
  'lia', 'triana', 'vera', 'ximena', 'catalina', 'camila', 'valentina', 'andrea', 'belkys',
  'karina', 'lorena', 'margarita', 'maria', 'tania', 'sofia', 'teresa', 'sabina', 'helena',
  'laura', 'paulina', 'monica', 'soledad', 'angelica', 'francisca', 'isabela', 'marisol',
  'female', 'mujer', 'femenina',
]
const MASCULINAS = [
  'gonzalo', 'jorge', 'alonso', 'alvaro', 'tomas', 'sebastian', 'cecilio', 'gerardo', 'liberto',
  'luciano', 'pelayo', 'arnau', 'dario', 'elias', 'nil', 'saul', 'teo', 'raul', 'pablo', 'juan',
  'diego', 'carlos', 'emilio', 'andres', 'mateo', 'jose', 'male', 'hombre', 'masculina',
]
// Voces de efectos de Apple: suenan a robot o a caricatura.
const DE_JUGUETE = [
  'eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley', 'albert', 'bahh',
  'bells', 'boing', 'bubbles', 'cellos', 'fred', 'jester', 'junior', 'kathy', 'organ', 'ralph',
  'superstar', 'trinoids', 'whisper', 'wobble', 'zarvox', 'bad news', 'good news',
]

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const contieneNombre = (nombre: string, lista: string[]) =>
  lista.some((n) => new RegExp(`(^|[^a-z])${n}([^a-z]|$)`).test(nombre))
const idiomaDe = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-')

/** Puntaje de una voz: más alto = más natural, femenina y cercana. */
export function puntajeVoz(v: SpeechSynthesisVoice): number {
  const idioma = idiomaDe(v)
  if (!idioma.startsWith('es')) return -1000
  const nombre = sinTildes(v.name)
  let puntos = ACENTO[idioma] ?? 5
  if (contieneNombre(nombre, DE_JUGUETE)) return puntos - 500
  if (/natural|neural|online/.test(nombre)) puntos += 100
  else if (/google/.test(nombre)) puntos += 80
  else if (/premium|enhanced|mejorad|siri/.test(nombre)) puntos += 70
  else puntos += 20
  if (contieneNombre(nombre, FEMENINAS)) puntos += 40
  else if (contieneNombre(nombre, MASCULINAS)) puntos -= 60
  // "Google español" y "Google español de Estados Unidos" son voces de mujer.
  else if (/google/.test(nombre)) puntos += 40
  return puntos
}

/** Lo que se muestra en Ajustes al lado del nombre de la voz. */
export function etiquetaVoz(v: { nombre: string; idioma: string }): string {
  const nombre = sinTildes(v.nombre)
  if (contieneNombre(nombre, DE_JUGUETE)) return 'suena a robot'
  if (/natural|neural|online/.test(nombre)) return 'muy natural'
  if (/google|premium|enhanced|mejorad/.test(nombre)) return 'natural'
  return ''
}

const hayVoz = () => typeof window !== 'undefined' && 'speechSynthesis' in window

class Anunciador {
  private cola: Anuncio[] = []
  private trabajando = false
  private vivas = new Set<SpeechSynthesisUtterance>()
  private oyentes = new Set<() => void>()
  private voces: SpeechSynthesisVoice[] = []

  vozElegida: string | null = null
  velocidad = 0.9
  silenciado = false
  desbloqueado = false

  constructor() {
    if (!hayVoz()) return
    this.cargarVoces()
    speechSynthesis.addEventListener?.('voiceschanged', () => this.cargarVoces())
  }

  get disponible() {
    return hayVoz()
  }

  /** El navegador ya entregó su lista de voces (en Chrome llega tarde). */
  get hayVocesCargadas() {
    return this.voces.length > 0
  }

  get ocupado() {
    return this.trabajando || this.cola.length > 0
  }

  /** Cuándo terminó de hablar por última vez (la repetición cuenta desde aquí). */
  ultimoFin = 0

  private actual: Anuncio | null = null

  private cargarVoces() {
    this.voces = speechSynthesis.getVoices()
    this.oyentes.forEach((f) => f())
  }

  /** Avisa cuando cambian las voces disponibles (llegan tarde en Chrome). */
  alCambiarVoces(f: () => void) {
    this.oyentes.add(f)
    return () => this.oyentes.delete(f)
  }

  /** Voces en español, de la más recomendada a la menos (ver puntajeVoz). */
  listarVoces(): OpcionVoz[] {
    return [...this.voces]
      .filter((v) => idiomaDe(v).startsWith('es'))
      .sort((a, b) => puntajeVoz(b) - puntajeVoz(a) || a.name.localeCompare(b.name))
      .map((v) => ({ uri: v.voiceURI, nombre: v.name, idioma: v.lang, local: v.localService }))
  }

  /** La mejor voz del equipo: femenina y natural si la hay. */
  vozRecomendada(): SpeechSynthesisVoice | null {
    const enEspanol = this.voces.filter((v) => idiomaDe(v).startsWith('es'))
    if (!enEspanol.length) return null
    return enEspanol.reduce((mejor, v) => (puntajeVoz(v) > puntajeVoz(mejor) ? v : mejor))
  }

  /** La voz que se usará: la elegida en ajustes o la recomendada. */
  vozActual(): SpeechSynthesisVoice | null {
    if (!this.voces.length) return null
    if (this.vozElegida) {
      const elegida = this.voces.find((v) => v.voiceURI === this.vozElegida)
      if (elegida) return elegida
    }
    return this.vozRecomendada()
  }

  /** Se llama dentro del toque que activa el sonido. */
  desbloquear() {
    this.desbloqueado = true
    if (!hayVoz()) return
    try {
      speechSynthesis.cancel()
      // Algunas versiones exigen que el primer speak ocurra dentro del gesto.
      const u = new SpeechSynthesisUtterance(' ')
      u.volume = 0
      speechSynthesis.speak(u)
    } catch {
      /* sin voz: queda solo el campanazo */
    }
  }

  anunciar(frases: string[], opciones: OpcionesAnuncio = {}): Promise<void> {
    if (this.silenciado || !this.desbloqueado) return Promise.resolve()
    const { clave, pedidos } = opciones
    // Sin duplicados: si ese mismo anuncio ya está en la cola o sonando, no se repite.
    if (clave && (this.actual?.clave === clave || this.cola.some((a) => a.clave === clave))) {
      return this.esperaActual ?? Promise.resolve()
    }
    this.cola.push({ frases: frases.filter(Boolean), campana: opciones.campana ?? true, clave, pedidos })
    return this.procesar()
  }

  /**
   * Saca de la cola lo que ya sobra (por ejemplo, los anuncios de un pedido que
   * acaban de marcar como visto) y corta la frase en curso si también sobra.
   */
  quitar(sobra: (a: { clave?: string; pedidos?: number[] }) => boolean) {
    this.cola = this.cola.filter((a) => !sobra(a))
    if (this.actual && sobra(this.actual)) {
      this.generacion++
      if (hayVoz()) speechSynthesis.cancel()
    }
  }

  /** Hay algo en la cola o sonando con esta clave. */
  tiene(clave: string) {
    return this.actual?.clave === clave || this.cola.some((a) => a.clave === clave)
  }

  /** Prueba de voz desde la barra o los ajustes (suena aunque esté silenciado). */
  async probar(texto = 'Así suena la voz. Llegó un pedido nuevo. Pedido número siete. Para Laura, a domicilio. Sesenta empanadas y diez papas rellenas.') {
    const antes = this.silenciado
    this.silenciado = false
    this.desbloqueado = true
    const frases = texto.split(/(?<=[.!?])\s+/)
    const promesa = this.anunciar(frases, { campana: true })
    this.silenciado = antes
    return promesa
  }

  private generacion = 0

  detener() {
    this.generacion++
    this.cola = []
    if (hayVoz()) speechSynthesis.cancel()
  }

  private esperaActual: Promise<void> | null = null

  private procesar(): Promise<void> {
    if (this.esperaActual) return this.esperaActual
    this.esperaActual = (async () => {
      this.trabajando = true
      try {
        while (this.cola.length) {
          const anuncio = this.cola.shift()!
          this.actual = anuncio
          const gen = this.generacion
          if (anuncio.campana) await tocarCampana()
          for (const frase of anuncio.frases) {
            if (gen !== this.generacion) break
            await this.decir(frase)
          }
          this.actual = null
          this.ultimoFin = Date.now()
        }
      } finally {
        this.actual = null
        this.trabajando = false
        this.esperaActual = null
        this.ultimoFin = Date.now()
      }
    })()
    return this.esperaActual
  }

  private decir(frase: string): Promise<void> {
    if (!hayVoz() || !frase.trim()) return Promise.resolve()
    return new Promise((resolver) => {
      const u = new SpeechSynthesisUtterance(frase)
      const voz = this.vozActual()
      if (voz) u.voice = voz
      u.lang = voz?.lang ?? 'es-CO'
      u.volume = 1
      u.rate = this.velocidad
      u.pitch = 1
      this.vivas.add(u) // si no se guarda la referencia, Chrome a veces no dispara onend

      let listo = false
      const terminar = () => {
        if (listo) return
        listo = true
        clearTimeout(respaldo)
        this.vivas.delete(u)
        resolver()
      }
      // Respaldo: ~85 ms por letra a velocidad normal, más 2,5 s de margen.
      const respaldo = setTimeout(terminar, (frase.length * 85) / this.velocidad + 2500)
      u.onend = terminar
      u.onerror = terminar
      if (speechSynthesis.paused) speechSynthesis.resume()
      speechSynthesis.speak(u)
    })
  }
}

export const anunciador = new Anunciador()
