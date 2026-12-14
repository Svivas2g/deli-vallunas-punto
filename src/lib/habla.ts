// Textos que la pantalla dice en voz alta, y cómo se muestran las líneas del pedido.
// Se escriben como los diría una persona del punto: números en letras, sin "x10",
// horas a la colombiana ("a las 2 y media de la tarde"). La pantalla y la voz usan
// la misma cifra: "Empanadas tamaño social x10" con cantidad 2 son 20 empanadas.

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

/** "Empanadas tamaño social x10" -> "empanadas tamaño social" (para decirlo). */
function nombreHablado(nombre: string): string {
  return nombre.replace(PATRON_PAQUETE, '').replace(/\s{2,}/g, ' ').trim().toLowerCase()
}

/** Minúscula inicial solo en nombres comunes ("Papas rellenas"), no en marcas ("Coca-Cola"). */
function minusculaInicial(nombre: string): string {
  if (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñü]/.test(nombre) && !/[A-ZÁÉÍÓÚÑ]/.test(nombre.slice(1))) {
    return nombre.charAt(0).toLowerCase() + nombre.slice(1)
  }
  return nombre
}

export interface LineaVisible {
  /** Unidades que hay que preparar (paquetes por su tamaño). Null si la línea no trae cantidad. */
  cantidad: number | null
  nombre: string
  /** "(2 paquetes de 10)" cuando el producto viene por paquete. */
  paquete: string | null
  nota: string | null
}

/** "Empanadas tamaño social x10" con cantidad 2 -> 20 · "empanadas tamaño social" · "(2 paquetes de 10)". */
export function lineaVisible(l: LineaPedido): LineaVisible {
  const nota = l.nota?.trim() || null
  if (!l.cantidad) return { cantidad: null, nombre: l.nombre, paquete: null, nota }
  const m = l.nombre.match(PATRON_PAQUETE)
  const tamano = m ? Number(m[1]) : 1
  const nombre = minusculaInicial(l.nombre.replace(PATRON_PAQUETE, '').replace(/\s{2,}/g, ' ').trim() || l.nombre)
  if (tamano <= 1) return { cantidad: l.cantidad, nombre, paquete: null, nota }
  const paquetes = l.cantidad === 1 ? '1 paquete' : `${l.cantidad} paquetes`
  return { cantidad: l.cantidad * tamano, nombre, paquete: `(${paquetes} de ${tamano})`, nota }
}

/** "20 empanadas tamaño social (2 paquetes de 10)": una sola cifra, nunca "2 × … x10". */
export function textoLinea(l: LineaPedido): string {
  const v = lineaVisible(l)
  const base = v.cantidad != null ? `${v.cantidad} ${v.nombre}` : v.nombre
  const conPaquete = v.paquete ? `${base} ${v.paquete}` : base
  return v.nota ? `${conPaquete}, ${v.nota}` : conPaquete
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

/**
 * Productos en palabras, uno por parte: ["sesenta empanadas tamaño social",
 * "cinco papas rellenas, sin ají"]. Suma paquetes y junta productos iguales solo si
 * tienen la misma nota (2 papas sin ají y 3 normales no son "5 papas, sin ají").
 */
export function partesProductos(p: Pick<Pedido, 'lineas' | 'detalle'>, maximo = 6): string[] {
  const grupos = new Map<string, { nombre: string; cantidad: number; nota: string }>()
  const sueltos: string[] = []
  for (const l of lineasDe(p)) {
    if (!l.cantidad) {
      sueltos.push(l.nombre)
      continue
    }
    const paquete = l.nombre.match(PATRON_PAQUETE)
    const unidades = l.cantidad * (paquete ? Number(paquete[1]) : 1)
    const nombre = nombreHablado(l.nombre) || l.nombre.toLowerCase()
    const nota = l.nota?.trim() ?? ''
    const clave = `${nombre}|${nota.toLowerCase()}`
    const g = grupos.get(clave) ?? { nombre, cantidad: 0, nota }
    g.cantidad += unidades
    grupos.set(clave, g)
  }
  const partes = [...grupos.values()].map((g) => {
    const base = cantidadConNombre(g.cantidad, g.nombre)
    return g.nota ? `${base}, ${g.nota}` : base
  })
  partes.push(...sueltos)
  if (partes.length > maximo) {
    const resto = partes.length - maximo + 1
    return [...partes.slice(0, maximo - 1), `y ${numeroALetras(resto)} productos más`]
  }
  return partes
}

/** "sesenta empanadas tamaño social y diez papas rellenas" en una sola frase. */
export function productosHablados(p: Pick<Pedido, 'lineas' | 'detalle'>, maximo = 6): string {
  const partes = partesProductos(p, maximo)
  if (partes.length && partes[partes.length - 1].startsWith('y ')) {
    return `${partes.slice(0, -1).join(', ')} ${partes[partes.length - 1]}`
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

/** "el siete", y para los que no quedaron anotados, "otro sin anotar". */
function cualesSon(pedidos: Pedido[]): string {
  const numerados = pedidos.filter((p) => p.consecutivo != null).map((p) => `el ${numeroALetras(p.consecutivo!)}`)
  const sinAnotar = pedidos.length - numerados.length
  if (sinAnotar === 1) numerados.push(numerados.length ? 'otro sin anotar' : 'uno sin anotar')
  else if (sinAnotar > 1) numerados.push(`${numerados.length ? 'otros ' : ''}${numeroALetras(sinAnotar)} sin anotar`)
  return unirConY(numerados)
}

/**
 * Los productos en frases cortas. Si son pocos y sin notas, van juntos ("Sesenta
 * empanadas y diez papas rellenas."); si no, uno por frase, para que "sin ají" se
 * oiga pegado a su producto y ninguna frase pase de ~15 s (Chrome corta las largas).
 */
function frasesProductos(p: Pedido): string[] {
  const partes = partesProductos(p)
  if (!partes.length) return []
  const conNotas = partes.some((x) => x.includes(','))
  if (!conNotas && partes.length <= 3) return [`${capital(unirConY(partes))}.`]
  return partes.map((x) => `${capital(x)}.`)
}

const FRASE_POR_CONFIRMAR = 'Hay que decidir si lo podemos hacer.'
const FRASE_SIN_ANOTAR = 'Este pedido no quedó anotado. Llamen al cliente para confirmarlo.'

/** El programado ya pasó su hora (y no ha salido). */
export function programadoVencido(p: Pedido, ahora: number = Date.now()): boolean {
  if (!p.programado_para) return false
  if (!['Por confirmar', 'Nuevo', 'Confirmado', 'En preparacion'].includes(p.estado)) return false
  return new Date(p.programado_para).getTime() <= ahora
}

/**
 * Anuncio de un pedido que acaba de llegar, en frases cortas que se dicen una por
 * una. Ejemplo: "Llegó un pedido nuevo. Pedido número siete. Para Laura, a
 * domicilio. Sesenta empanadas tamaño social y diez papas rellenas."
 */
export function anuncioNuevo(p: Pedido, ahora: Date = new Date()): string[] {
  const frases: string[] = []
  frases.push(p.estado === 'Por confirmar' ? 'Llegó un pedido por confirmar.' : 'Llegó un pedido nuevo.')
  if (p.consecutivo != null) frases.push(`Pedido número ${numeroALetras(p.consecutivo)}.`)
  if (p.programado_para) {
    const cuando = `${diaHablado(p.programado_para, ahora)} ${horaHablada(p.programado_para)}`
    frases.push(
      programadoVencido(p, ahora.getTime()) ? `Era para ${cuando}. Ya pasó la hora.` : `Es para ${cuando}.`,
    )
  }
  frases.push(paraQuien(p))
  frases.push(...frasesProductos(p))
  if (p.consecutivo == null) frases.push(FRASE_SIN_ANOTAR)
  if (p.estado === 'Por confirmar') frases.push(FRASE_POR_CONFIRMAR)
  return frases
}

/** Varios pedidos que llegaron juntos: un solo anuncio corto. */
export function anuncioVarios(pedidos: Pedido[]): string[] {
  if (pedidos.length === 1) return anuncioNuevo(pedidos[0])
  const frases = [`Llegaron ${numeroALetras(pedidos.length)} pedidos nuevos: ${cualesSon(pedidos)}.`]
  const porConfirmar = pedidos.filter((p) => p.estado === 'Por confirmar')
  if (porConfirmar.length) frases.push(`Hay que decidir si podemos hacer ${cualesSon(porConfirmar)}.`)
  const sinAnotar = pedidos.filter((p) => p.consecutivo == null).length
  if (sinAnotar === 1) frases.push('Uno no quedó anotado: llamen al cliente para confirmarlo.')
  else if (sinAnotar > 1) frases.push(`${capital(numeroALetras(sinAnotar))} no quedaron anotados: llamen a los clientes para confirmarlos.`)
  frases.push('Miren la pantalla.')
  return frases
}

/** Repetición mientras haya pedidos que nadie ha visto. */
export function anuncioPendientes(pendientes: Pedido[]): string[] {
  if (pendientes.length === 1) {
    const p = pendientes[0]
    const cual = p.consecutivo != null ? `el pedido número ${numeroALetras(p.consecutivo)}` : 'un pedido sin anotar'
    return [
      `Recuerden: ${cual} no se ha visto.`,
      paraQuien(p),
      p.estado === 'Por confirmar' ? FRASE_POR_CONFIRMAR : 'Toquen Ya lo vi en la pantalla.',
    ]
  }
  if (pendientes.length > 3) return [`Hay ${numeroALetras(pendientes.length)} pedidos sin ver.`, 'Miren la pantalla.']
  return [`Hay ${numeroALetras(pendientes.length)} pedidos sin ver: ${cualesSon(pendientes)}.`, 'Miren la pantalla.']
}

/** Recordatorio de un pedido programado, X minutos antes. */
export function anuncioProgramado(p: Pedido, ahora: Date = new Date()): string[] {
  if (!p.programado_para) return []
  const faltan = Math.round((new Date(p.programado_para).getTime() - ahora.getTime()) / 60000)
  const cual = p.consecutivo != null ? `El pedido número ${numeroALetras(p.consecutivo)}` : 'Un pedido sin anotar'
  return [
    'Recordatorio.',
    `${cual} es para ${diaHablado(p.programado_para, ahora)} ${horaHablada(p.programado_para)}.`,
    faltan > 0 ? `Faltan ${numeroALetras(faltan)} ${faltan === 1 ? 'minuto' : 'minutos'}.` : 'Ya es la hora.',
    paraQuien(p),
    ...frasesProductos(p),
  ]
}

/** Programados cuya hora ya pasó y no han salido: se dice una vez (juntos si son varios). */
export function anuncioVencido(pedidos: Pedido[], ahora: Date = new Date()): string[] {
  if (!pedidos.length) return []
  if (pedidos.length > 1) {
    return [
      'Atención.',
      `Hay ${numeroALetras(pedidos.length)} pedidos programados que ya pasaron su hora: ${cualesSon(pedidos)}.`,
      'Miren la pantalla.',
    ]
  }
  const p = pedidos[0]
  if (!p.programado_para) return []
  const cual = p.consecutivo != null ? `El pedido número ${numeroALetras(p.consecutivo)}` : 'Un pedido sin anotar'
  return [
    'Atención.',
    `${cual} era para ${diaHablado(p.programado_para, ahora)} ${horaHablada(p.programado_para)}.`,
    'Ya pasó la hora.',
    paraQuien(p),
  ]
}

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1)
}
