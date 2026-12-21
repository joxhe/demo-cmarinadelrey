// Un libro de Excel (.xlsx) armado a mano, sin librerías. Un .xlsx es un .zip
// con unos XML adentro. Solo trae lo que usa el panel: texto, números, pesos y
// fechas, con la primera fila de títulos fija y con filtros.

export type TipoColumna = 'texto' | 'numero' | 'pesos' | 'fecha' | 'fechaHora'
export type Columna = { titulo: string; ancho: number; tipo?: TipoColumna }
/**
 * Texto o número. En las columnas de fecha va AAAA-MM-DD, y en las de fecha y
 * hora un momento ISO, que se muestra en hora de Colombia. Null deja la celda vacía.
 */
export type Valor = string | number | null
export type Hoja = { nombre: string; columnas: Columna[]; filas: Valor[][] }

/** Posición de cada estilo en `cellXfs` de ESTILOS. */
const ESTILO = { texto: 0, titulo: 1, fecha: 2, fechaHora: 3, pesos: 4, numero: 5 } as const

const ESTILOS = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="166" formatCode="&quot;$&quot;#,##0"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Arial"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/><family val="2"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

const RELACIONES = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PAQUETE = 'http://schemas.openxmlformats.org/package/2006'
const HOJA_DE_CALCULO = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const TIPO = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

export const TIPO_EXCEL = `${TIPO}.sheet`

export function libroDeExcel(hojas: Hoja[]): Uint8Array<ArrayBuffer> {
  const nombres = nombresDeHojas(hojas)
  const texto = new TextEncoder()
  const xml = (contenido: string) =>
    texto.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${contenido}`)
  const numeros = hojas.map((_, i) => i + 1)

  return zip([
    {
      nombre: '[Content_Types].xml',
      datos: xml(
        `<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TIPO}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${TIPO}.styles+xml"/>${numeros.map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${TIPO}.worksheet+xml"/>`).join('')}</Types>`,
      ),
    },
    {
      nombre: '_rels/.rels',
      datos: xml(
        `<Relationships xmlns="${PAQUETE}/relationships"><Relationship Id="rId1" Type="${RELACIONES}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      ),
    },
    {
      nombre: 'xl/workbook.xml',
      datos: xml(
        `<workbook xmlns="${HOJA_DE_CALCULO}" xmlns:r="${RELACIONES}"><sheets>${numeros.map((n, i) => `<sheet name="${escapar(nombres[i])}" sheetId="${n}" r:id="rId${n}"/>`).join('')}</sheets><definedNames>${hojas.map((h, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${escapar(nombres[i].replaceAll("'", "''"))}'!${rangoDeFiltro(h, true)}</definedName>`).join('')}</definedNames></workbook>`,
      ),
    },
    {
      nombre: 'xl/_rels/workbook.xml.rels',
      datos: xml(
        `<Relationships xmlns="${PAQUETE}/relationships">${numeros.map((n) => `<Relationship Id="rId${n}" Type="${RELACIONES}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${RELACIONES}/styles" Target="styles.xml"/></Relationships>`,
      ),
    },
    { nombre: 'xl/styles.xml', datos: xml(ESTILOS) },
    ...hojas.map((h, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, datos: xml(hoja(h)) })),
  ])
}

function hoja({ columnas, filas }: Hoja): string {
  const titulos = columnas
    .map((c, i) => `<c r="${columna(i)}1" s="${ESTILO.titulo}" t="inlineStr"><is><t>${escapar(c.titulo)}</t></is></c>`)
    .join('')
  const datos = filas.map((fila, f) => {
    const celdas = columnas.map((c, i) => celda(`${columna(i)}${f + 2}`, fila[i] ?? null, c.tipo ?? 'texto'))
    return `<row r="${f + 2}">${celdas.join('')}</row>`
  })
  return `<worksheet xmlns="${HOJA_DE_CALCULO}" xmlns:r="${RELACIONES}"><dimension ref="A1:${columna(columnas.length - 1)}${filas.length + 1}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${columnas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${titulos}</row>${datos.join('')}</sheetData><autoFilter ref="${rangoDeFiltro({ columnas, filas })}"/></worksheet>`
}

function celda(ref: string, valor: Valor, tipo: TipoColumna): string {
  if (valor === null || valor === '') return ''
  if (tipo === 'texto' || (typeof valor === 'string' && (tipo === 'numero' || tipo === 'pesos'))) {
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapar(String(valor))}</t></is></c>`
  }
  const numero =
    typeof valor === 'number' ? valor : tipo === 'fecha' ? serialDeFecha(valor) : serialDeMomento(valor)
  if (!Number.isFinite(numero)) return ''
  return `<c r="${ref}" s="${ESTILO[tipo]}"><v>${numero}</v></c>`
}

/** Excel guarda las fechas como días desde el 30 de diciembre de 1899. */
const DIA_MS = 86_400_000
const EPOCA_EXCEL = Date.UTC(1899, 11, 30)
/** Colombia está siempre 5 horas detrás de UTC: no cambia de horario. */
const COLOMBIA_MS = -5 * 3_600_000

const serialDeFecha = (fecha: string) => (Date.parse(`${fecha}T00:00:00Z`) - EPOCA_EXCEL) / DIA_MS
const serialDeMomento = (iso: string) => (Date.parse(iso) + COLOMBIA_MS - EPOCA_EXCEL) / DIA_MS

/** 0 → A, 25 → Z, 26 → AA. */
function columna(i: number): string {
  let letras = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    letras = String.fromCharCode(65 + ((n - 1) % 26)) + letras
  }
  return letras
}

function rangoDeFiltro({ columnas, filas }: Pick<Hoja, 'columnas' | 'filas'>, fijo = false): string {
  const $ = fijo ? '$' : ''
  return `${$}A${$}1:${$}${columna(columnas.length - 1)}${$}${filas.length + 1}`
}

/** Excel no deja nombres de más de 31 letras, con []:*?/\ ni repetidos. */
function nombresDeHojas(hojas: Hoja[]): string[] {
  const usados = new Set<string>()
  return hojas.map((h, i) => {
    let nombre = h.nombre.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Hoja ${i + 1}`
    if (usados.has(nombre.toLowerCase())) nombre = `${nombre.slice(0, 27)} (${i + 1})`
    usados.add(nombre.toLowerCase())
    return nombre
  })
}

/** Lo que no puede ir tal cual dentro de un XML, incluidos los caracteres de control. */
const escapar = (texto: string) =>
  texto
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

// ---------------------------------------------------------------------------
// El .zip, sin comprimir: Excel lo abre igual y son pocos datos.
// ---------------------------------------------------------------------------

const TABLA_CRC = (() => {
  const tabla = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tabla[n] = c >>> 0
  }
  return tabla
})()

function crc32(datos: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of datos) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** Fecha de los archivos dentro del .zip, en el formato de MS-DOS: 1 de enero de 1980. */
const FECHA_DOS = (1 << 5) | 1

function zip(archivos: { nombre: string; datos: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const partes: Uint8Array[] = []
  const indice: Uint8Array[] = []
  let posicion = 0

  for (const { nombre, datos } of archivos) {
    const bytesNombre = new TextEncoder().encode(nombre)
    const crc = crc32(datos)

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(12, FECHA_DOS, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, datos.length, true)
    local.setUint32(22, datos.length, true)
    local.setUint16(26, bytesNombre.length, true)
    partes.push(new Uint8Array(local.buffer), bytesNombre, datos)

    const central = new DataView(new ArrayBuffer(46))
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(4, 20, true)
    central.setUint16(6, 20, true)
    central.setUint16(14, FECHA_DOS, true)
    central.setUint32(16, crc, true)
    central.setUint32(20, datos.length, true)
    central.setUint32(24, datos.length, true)
    central.setUint16(28, bytesNombre.length, true)
    central.setUint32(42, posicion, true)
    indice.push(new Uint8Array(central.buffer), bytesNombre)

    posicion += 30 + bytesNombre.length + datos.length
  }

  const tamanoIndice = indice.reduce((suma, p) => suma + p.length, 0)
  const fin = new DataView(new ArrayBuffer(22))
  fin.setUint32(0, 0x06054b50, true)
  fin.setUint16(8, archivos.length, true)
  fin.setUint16(10, archivos.length, true)
  fin.setUint32(12, tamanoIndice, true)
  fin.setUint32(16, posicion, true)

  const todo = [...partes, ...indice, new Uint8Array(fin.buffer)]
  const salida = new Uint8Array(todo.reduce((suma, p) => suma + p.length, 0))
  let i = 0
  for (const p of todo) {
    salida.set(p, i)
    i += p.length
  }
  return salida
}
