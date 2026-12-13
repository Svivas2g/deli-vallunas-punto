// Textos que la pantalla dice en voz alta. Se escriben como los diría una persona
// del punto: números en letras, sin "x10" ni "tamaño social", horas a la colombiana
// ("a las 2 y media de la tarde").

import type { LineaPedido, Pedido } from '../tipos'
import { DIAS, MESES, fechaIsoBogota, hoyBogota, partesBogota, sumarDias } from './formato'

const UNIDADES = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve',
  'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete',
  'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés',
  'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
]
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa']
const CENTENAS = [
  '', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos',
  'seiscientos', 'setecientos', 'ochocientos', 'novecientos',
]

/** 60 -> "sesenta", 125 -> "ciento veinticinco". Hasta 999.999. */
export function numeroALetras(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n < 30) return UNIDADES[n]
  if (n < 100) {
    const d = Math.floor(n / 10)
    const u = n % 10
    return u ? `${DECENAS[d]} y ${UNIDADES[u]}` : DECENAS[d]
  }
  if (n === 100) return 'cien'
  if (n < 1000) {
    const resto = n % 100
    return resto ? `${CENTENAS[Math.floor(n / 100)]} ${numeroALetras(resto)}` : CENTENAS[Math.floor(n / 100)]
  }
  if (n < 1_000_000) {
    const miles = Math.floor(n / 1000)
    const resto = n % 1000
    const cabeza = miles === 1 ? 'mil' : `${numeroALetras(miles).replace(/uno$/, 'ún')} mil`
    return resto ? `${cabeza} ${numeroALetras(resto)}` : cabeza
  }
  return n.toString()
}

const PATRON_PAQUETE = /\s*\bx\s?(\d+)\b/i

/** "Empanadas tamaño social x10" -> "empanadas" (para decirlo, no para mostrarlo). */
function nombreHablado(nombre: string): string {
  return nombre
    .replace(PATRON_PAQUETE, '')
    .replace(/\btama[ñn]o\s+social\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .toLowerCase()
}

/** "papas rellenas" -> "papa rellena" */
function singular(frase: string): string {
  return frase
    .split(' ')
    .map((palabra) => {
      if (palabra.length <= 3) return palabra
      if (/[lrndj]es$/.test(palabra)) return palabra.slice(0, -2)
      if (/s$/.test(palabra)) return palabra.slice(0, -1)
      return palabra
    })
    .join(' ')
}

function cantidadConNombre(cantidad: number, nombre: string): string {
  if (cantidad === 1) {
    const s = singular(nombre)
    const primera = s.split(' ')[0]
    return `${/a$/.test(primera) ? 'una' : 'un'} ${s}`
  }
  const letras = numeroALetras(cantidad).replace(/uno$/, /as?\b/.test(nombre.split(' ')[0]) ? 'una' : 'ún')
  return `${letras} ${nombre}`
}

/** Lee "2 x Empanadas x5; 1 x Papas (sin ají)" cuando no vienen `lineas`. */
export function lineasDesdeDetalle(detalle: string | null): LineaPedido[] {
  if (!detalle) return []
  return detalle
    .split(/;|\n/)
    .map((trozo) => trozo.trim())
    .filter(Boolean)
    .map((trozo) => {
      const m = trozo.match(/^(\d+)\s*[x×]\s*(.+?)(?:\s*\(([^)]*)\))?\s*$/i)
      if (!m) return { nombre: trozo, cantidad: 0, nota: null }
      return { cantidad: Number(m[1]), nombre: m[2].trim(), nota: m[3]?.trim() || null }
    })
}

export function lineasDe(p: Pick<Pedido, 'lineas' | 'detalle'>): LineaPedido[] {
  const lineas = Array.isArray(p.lineas) ? p.lineas.filter((l) => l && l.nombre) : []
  return lineas.length ? lineas : lineasDesdeDetalle(p.detalle)
}

function unirConY(partes: string[]): string {
  if (partes.length <= 1) return partes.join('')
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

/** "sesenta empanadas y diez papas rellenas" (suma paquetes y agrupa productos iguales). */
export function productosHablados(p: Pick<Pedido, 'lineas' | 'detalle'>, maximo = 6): string {
  const grupos = new Map<string, { cantidad: number; notas: string[] }>()
  const sueltos: string[] = []
  for (const l of lineasDe(p)) {
    if (!l.cantidad) {
      sueltos.push(l.nombre)
      continue
    }
    const paquete = l.nombre.match(PATRON_PAQUETE)
    const unidades = l.cantidad * (paquete ? Number(paquete[1]) : 1)
    const nombre = nombreHablado(l.nombre) || l.nombre.toLowerCase()
    const g = grupos.get(nombre) ?? { cantidad: 0, notas: [] }
    g.cantidad += unidades
    if (l.nota?.trim()) g.notas.push(l.nota.trim())
    grupos.set(nombre, g)
  }
  const partes = [...grupos.entries()].map(([nombre, g]) => {
    const base = cantidadConNombre(g.cantidad, nombre)
    return g.notas.length ? `${base}, ${g.notas.join(', ')}` : base
  })
  partes.push(...sueltos)
  if (!partes.length) return ''
  if (partes.length > maximo) {
    const resto = partes.length - maximo + 1
    return `${partes.slice(0, maximo - 1).join(', ')} y ${numeroALetras(resto)} productos más`
  }
  return unirConY(partes)
}

/** "a las 2 y media de la tarde" */
export function horaHablada(iso: string): string {
  const { hora, minuto } = partesBogota(iso)
  const h12 = hora % 12 === 0 ? 12 : hora % 12
  let franja: string
  if (hora === 12 && minuto === 0) return 'a las 12 del mediodía'
  if (hora === 0 && minuto === 0) return 'a las 12 de la noche'
  if (hora < 5) franja = 'de la madrugada'
  else if (hora < 12) franja = 'de la mañana'
  else if (hora < 19) franja = 'de la tarde'
  else franja = 'de la noche'
  const min =
    minuto === 0 ? '' : minuto === 15 ? ' y cuarto' : minuto === 30 ? ' y media' : ` y ${minuto}`
  const articulo = h12 === 1 ? 'a la' : 'a las'
  return `${articulo} ${h12}${min} ${franja}`
}

/** "hoy" / "mañana" / "el sábado 20 de diciembre" */
export function diaHablado(iso: string, ahora: Date = new Date()): string {
  const dia = fechaIsoBogota(iso)
  const hoy = hoyBogota(ahora)
  if (dia === hoy) return 'hoy'
  if (dia === sumarDias(hoy, 1)) return 'mañana'
  const p = partesBogota(iso)
  return `el ${DIAS[p.diaSemana]} ${p.dia} de ${MESES[p.mes - 1].toLowerCase()}`
}

function paraQuien(p: Pedido): string {
  const nombre = (p.cliente ?? '').trim()
  if (p.tipo === 'Domicilio') return nombre ? `Para ${nombre}, a domicilio.` : 'Es a domicilio.'
  return nombre ? `Para ${nombre}, recoge en el punto.` : 'Recoge en el punto.'
}

function numeroHablado(p: Pedido): string {
  return p.consecutivo != null ? `Pedido número ${numeroALetras(p.consecutivo)}.` : 'Pedido sin número.'
}

function frasesProductos(p: Pedido): string[] {
  const productos = productosHablados(p)
  return productos ? [`${capital(productos)}.`] : []
}

/**
 * Anuncio de un pedido que acaba de llegar, en frases cortas que se dicen una por
 * una. Ejemplo: "Llegó un pedido nuevo. Pedido número siete. Para Laura, a
 * domicilio. Sesenta empanadas y diez papas rellenas."
 */
export function anuncioNuevo(p: Pedido, ahora: Date = new Date()): string[] {
  const frases: string[] = []
  frases.push(p.estado === 'Por confirmar' ? 'Llegó un pedido por confirmar.' : 'Llegó un pedido nuevo.')
  frases.push(numeroHablado(p))
  if (p.programado_para) frases.push(`Es para ${diaHablado(p.programado_para, ahora)} ${horaHablada(p.programado_para)}.`)
  frases.push(paraQuien(p))
  frases.push(...frasesProductos(p))
  if (p.consecutivo == null) frases.push('No quedó en la hoja. Llamen al cliente.')
  if (p.estado === 'Por confirmar') frases.push('Hay que confirmar con el cliente.')
  return frases
}

/** Repetición mientras haya pedidos que nadie ha visto. */
export function anuncioPendientes(pendientes: Pedido[]): string[] {
  if (pendientes.length === 1) {
    const p = pendientes[0]
    const cual = p.consecutivo != null ? `el pedido número ${numeroALetras(p.consecutivo)}` : 'un pedido sin número'
    return [`Recuerden: ${cual} no se ha visto.`, paraQuien(p), 'Toquen Ya lo vi en la pantalla.']
  }
  const numeros = pendientes.map((p) => (p.consecutivo != null ? numeroALetras(p.consecutivo) : 'uno sin número'))
  return [
    `Hay ${numeroALetras(pendientes.length)} pedidos sin ver.`,
    `Los números ${unirConY(numeros)}.`,
    'Toquen Ya lo vi en la pantalla.',
  ]
}

/** Recordatorio de un pedido programado, X minutos antes. */
export function anuncioProgramado(p: Pedido, ahora: Date = new Date()): string[] {
  if (!p.programado_para) return []
  const faltan = Math.round((new Date(p.programado_para).getTime() - ahora.getTime()) / 60000)
  const cual = p.consecutivo != null ? `El pedido número ${numeroALetras(p.consecutivo)}` : 'Un pedido sin número'
  return [
    'Recordatorio.',
    `${cual} es para ${diaHablado(p.programado_para, ahora)} ${horaHablada(p.programado_para)}.`,
    faltan > 0 ? `Faltan ${numeroALetras(faltan)} ${faltan === 1 ? 'minuto' : 'minutos'}.` : 'Ya es la hora.',
    paraQuien(p),
    ...frasesProductos(p),
  ]
}

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1)
}
