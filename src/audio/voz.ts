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
}

const PRIORIDAD_IDIOMAS = ['es-co', 'es-us', 'es-mx', 'es-419']

const hayVoz = () => typeof window !== 'undefined' && 'speechSynthesis' in window

class Anunciador {
  private cola: Anuncio[] = []
  private trabajando = false
  private vivas = new Set<SpeechSynthesisUtterance>()
  private oyentes = new Set<() => void>()
  private voces: SpeechSynthesisVoice[] = []

  vozElegida: string | null = null
  velocidad = 1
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

  get ocupado() {
    return this.trabajando || this.cola.length > 0
  }

  private cargarVoces() {
    this.voces = speechSynthesis.getVoices()
    this.oyentes.forEach((f) => f())
  }

  /** Avisa cuando cambian las voces disponibles (llegan tarde en Chrome). */
  alCambiarVoces(f: () => void) {
    this.oyentes.add(f)
    return () => this.oyentes.delete(f)
  }

  /** Voces en español primero (Colombia, EE. UU., México, Latinoamérica), luego el resto. */
  listarVoces(): OpcionVoz[] {
    const puntaje = (v: SpeechSynthesisVoice) => {
      const idioma = v.lang.toLowerCase().replace('_', '-')
      const i = PRIORIDAD_IDIOMAS.indexOf(idioma)
      if (i >= 0) return i
      if (idioma.startsWith('es')) return 10
      return 100
    }
    return [...this.voces]
      .sort((a, b) => puntaje(a) - puntaje(b) || a.name.localeCompare(b.name))
      .map((v) => ({ uri: v.voiceURI, nombre: v.name, idioma: v.lang, local: v.localService }))
  }

  /** La voz que se usará: la elegida en ajustes o la mejor en español. */
  vozActual(): SpeechSynthesisVoice | null {
    if (!this.voces.length) return null
    if (this.vozElegida) {
      const elegida = this.voces.find((v) => v.voiceURI === this.vozElegida)
      if (elegida) return elegida
    }
    const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-')
    for (const idioma of PRIORIDAD_IDIOMAS) {
      const candidatas = this.voces.filter((v) => norm(v) === idioma)
      // Entre varias del mismo país, preferir las de mejor calidad (Google/naturales).
      const mejor =
        candidatas.find((v) => /google|natural|online|premium|enhanced|mejorad/i.test(v.name)) ??
        candidatas[0]
      if (mejor) return mejor
    }
    return this.voces.find((v) => norm(v).startsWith('es')) ?? null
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

  anunciar(frases: string[], opciones: { campana?: boolean } = {}): Promise<void> {
    if (this.silenciado || !this.desbloqueado) return Promise.resolve()
    this.cola.push({ frases: frases.filter(Boolean), campana: opciones.campana ?? true })
    return this.procesar()
  }

  /** Prueba de voz desde la barra o los ajustes (suena aunque esté silenciado). */
  async probar(texto = 'Hola, así sonarán los pedidos de Deli Vallunas. ¡Nuevo pedido! Número 7. Domicilio para Laura: sesenta empanadas y diez papas rellenas.') {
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
          const gen = this.generacion
          if (anuncio.campana) await tocarCampana()
          for (const frase of anuncio.frases) {
            if (gen !== this.generacion) break
            await this.decir(frase)
          }
        }
      } finally {
        this.trabajando = false
        this.esperaActual = null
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
