// Formatos para Colombia: pesos con punto de miles, fechas en español con el mes
// en mayúscula inicial ("13 de Diciembre, 2026") y horas en America/Bogota.

import { CIUDAD_MAPAS, ZONA_HORARIA } from '../config'

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

/** 145000 -> "$ 145.000" */
export function pesos(valor: number | null | undefined): string {
  const n = Math.round(Number(valor ?? 0))
  const signo = n < 0 ? '-' : ''
  const cuerpo = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${signo}$ ${cuerpo}`
}

export interface PartesFecha {
  anio: number
  mes: number // 1-12
  dia: number
  hora: number // 0-23
  minuto: number
  segundo: number
  diaSemana: number // 0 = domingo
}

const formateadorPartes = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  weekday: 'short',
  hourCycle: 'h23',
})
const SEMANA_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Descompone un instante en la hora de Colombia. */
export function partesBogota(fecha: Date | string | number = new Date()): PartesFecha {
  const d = fecha instanceof Date ? fecha : new Date(fecha)
  const partes: Record<string, string> = {}
  for (const p of formateadorPartes.formatToParts(d)) partes[p.type] = p.value
  return {
    anio: Number(partes.year),
    mes: Number(partes.month),
    dia: Number(partes.day),
    hora: Number(partes.hour) % 24,
    minuto: Number(partes.minute),
    segundo: Number(partes.second),
    diaSemana: SEMANA_EN.indexOf(partes.weekday),
  }
}

const dos = (n: number) => n.toString().padStart(2, '0')

/** Fecha de hoy en Colombia como 'YYYY-MM-DD' (mismo formato de la columna `fecha`). */
export function hoyBogota(ahora: Date = new Date()): string {
  const p = partesBogota(ahora)
  return `${p.anio}-${dos(p.mes)}-${dos(p.dia)}`
}

/** Suma días a una fecha 'YYYY-MM-DD' sin pasar por zonas horarias. */
export function sumarDias(fechaIso: string, dias: number): string {
  const [a, m, d] = fechaIso.split('-').map(Number)
  const t = new Date(Date.UTC(a, m - 1, d + dias))
  return `${t.getUTCFullYear()}-${dos(t.getUTCMonth() + 1)}-${dos(t.getUTCDate())}`
}

/** "13 de Diciembre, 2026" */
export function fechaLarga(fecha: Date = new Date()): string {
  const p = partesBogota(fecha)
  return `${p.dia} de ${MESES[p.mes - 1]}, ${p.anio}`
}

/** "3:42 p. m." */
export function horaCorta(fecha: Date | string = new Date()): string {
  const p = partesBogota(fecha)
  const h12 = p.hora % 12 === 0 ? 12 : p.hora % 12
  return `${h12}:${dos(p.minuto)} ${p.hora < 12 ? 'a. m.' : 'p. m.'}`
}

/** Hora con segundos separada, para el reloj de la barra. */
export function horaReloj(fecha: Date = new Date()) {
  const p = partesBogota(fecha)
  const h12 = p.hora % 12 === 0 ? 12 : p.hora % 12
  return { hm: `${h12}:${dos(p.minuto)}`, sufijo: p.hora < 12 ? 'a. m.' : 'p. m.' }
}

/** Fecha 'YYYY-MM-DD' de un instante en Colombia. */
export function fechaIsoBogota(fecha: Date | string): string {
  return hoyBogota(fecha instanceof Date ? fecha : new Date(fecha))
}

/** "Hoy, 2:30 p. m." / "Mañana, 10:00 a. m." / "Sáb 20 de Diciembre, 10:00 a. m." */
export function fechaProgramada(iso: string, ahora: Date = new Date()): string {
  const p = partesBogota(iso)
  const dia = fechaIsoBogota(iso)
  const hoy = hoyBogota(ahora)
  const hora = horaCorta(iso)
  if (dia === hoy) return `Hoy, ${hora}`
  if (dia === sumarDias(hoy, 1)) return `Mañana, ${hora}`
  if (dia === sumarDias(hoy, -1)) return `Ayer, ${hora}`
  return `${DIAS_CORTOS[p.diaSemana]} ${p.dia} de ${MESES[p.mes - 1]}, ${hora}`
}

/** Minutos completos transcurridos entre dos instantes. */
export function minutosEntre(desde: string | Date, hasta: Date = new Date()): number {
  const t = desde instanceof Date ? desde.getTime() : new Date(desde).getTime()
  return Math.max(0, Math.floor((hasta.getTime() - t) / 60000))
}

/** 7 -> "7 min", 75 -> "1 h 15 min", 3000 -> "2 d 2 h" */
export function duracion(minutos: number): string {
  if (minutos < 60) return `${minutos} min`
  const h = Math.floor(minutos / 60)
  const m = minutos % 60
  if (h < 24) return m ? `${h} h ${m} min` : `${h} h`
  const d = Math.floor(h / 24)
  const hr = h % 24
  return hr ? `${d} d ${hr} h` : `${d} d`
}

/** Teléfono de WhatsApp: solo cuenta si son dígitos (a veces llega un usuario sin número). */
export function telefonoDigitos(telefono: string | null | undefined): string | null {
  const t = (telefono ?? '').trim()
  return /^\d{7,15}$/.test(t) ? t : null
}

/** 573001234567 -> "300 123 4567" para leer en la tarjeta. */
export function telefonoLegible(telefono: string): string {
  const t = telefono.trim()
  if (/^57\d{10}$/.test(t)) {
    const n = t.slice(2)
    return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`
  }
  return t
}

export function enlaceMapa(direccion: string): string {
  const consulta = /cali/i.test(direccion) ? direccion : `${direccion}, ${CIUDAD_MAPAS}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`
}

/** Quita tildes y pasa a minúsculas, para buscar. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/** 12 -> "12 minutos", 65 -> "1 hora y 5 minutos", 3000 -> "2 días". */
export function duracionEnPalabras(minutos: number): string {
  const m = Math.max(0, Math.round(minutos))
  if (m < 60) return m === 1 ? '1 minuto' : `${m} minutos`
  const h = Math.floor(m / 60)
  const resto = m % 60
  if (h < 24) {
    const horas = h === 1 ? '1 hora' : `${h} horas`
    return resto ? `${horas} y ${resto === 1 ? '1 minuto' : `${resto} minutos`}` : horas
  }
  const d = Math.floor(h / 24)
  return d === 1 ? '1 día' : `${d} días`
}

/** "hoy, 6:13 p. m." / "mañana, 10:00 a. m." / "el sábado 19 de Diciembre, 10:00 a. m." */
export function cuandoEs(iso: string, ahora: Date = new Date()): string {
  const p = partesBogota(iso)
  const dia = fechaIsoBogota(iso)
  const hoy = hoyBogota(ahora)
  const hora = horaCorta(iso)
  if (dia === hoy) return `hoy, ${hora}`
  if (dia === sumarDias(hoy, 1)) return `mañana, ${hora}`
  if (dia === sumarDias(hoy, -1)) return `ayer, ${hora}`
  return `el ${DIAS[p.diaSemana]} ${p.dia} de ${MESES[p.mes - 1]}, ${hora}`
}
