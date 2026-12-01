// Excel download of a report exactly as it is shown on screen: the A4 pages' heading blocks and the report
// table (merged headers, every page's rows, the total row). Amounts become numbers; codes, NIC and account
// numbers stay text so leading zeros are kept.

type Cell = { text: string; colSpan: number; rowSpan: number; bold: boolean }

const MONEY = '#,##0.00;-#,##0.00'
const WHOLE = '#,##0;-#,##0'

/** One look for every report Excel: green title banner, green header, light zebra rows, highlighted totals. */
export const XL = {
  font: 'Calibri',
  title: 'FF1F4E3D',      // banner fill
  header: 'FF2F6F5E',     // header fill (white text)
  zebra: 'FFF2F8F5',      // every other data row
  total: 'FFE2EFDA',      // total rows
  section: 'FFE8F1EE',    // small section headings (company names, boxes)
  label: 'FF475569',      // grey label text
  line: 'FFD0D7DE',       // cell borders
}
const fillOf = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
const lineOf = { style: 'thin' as const, color: { argb: XL.line } }
export const XL_BORDER = { top: lineOf, bottom: lineOf, left: lineOf, right: lineOf }

/** Title banner across the given columns on row `row`. */
export function xlBanner(sheet: any, row: number, text: string, lastCol: number) {
  const cell = sheet.getCell(row, 1)
  cell.value = text
  if (lastCol > 1) sheet.mergeCells(row, 1, row, lastCol)
  cell.font = { name: XL.font, bold: true, size: 15, color: { argb: 'FFFFFFFF' } }
  cell.fill = fillOf(XL.title)
  cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 }
  sheet.getRow(row).height = 28
}

/** Header cell look: green with white bold text, centred and wrapped. */
export function xlHeaderCell(cell: any) {
  cell.font = { name: XL.font, bold: true, size: 10, color: { argb: 'FFFFFFFF' } }
  cell.fill = fillOf(XL.header)
  cell.border = XL_BORDER
  cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
}

/** Total row look on columns 1..lastCol. */
export function xlTotalRow(sheet: any, row: number, lastCol: number) {
  for (let c = 1; c <= lastCol; c++) {
    const cell = sheet.getCell(row, c)
    cell.font = { ...(cell.font || {}), name: XL.font, bold: true, size: 10 }
    cell.fill = fillOf(XL.total)
    cell.border = { ...XL_BORDER, top: { style: 'medium' as const, color: { argb: XL.header } } }
  }
}

/** Calibri on every cell that has no font of its own, no grid lines, page footer, tidy margins. */
export function xlFinish(sheet: any) {
  sheet.eachRow({ includeEmpty: false }, (row: any) => {
    row.eachCell({ includeEmpty: false }, (cell: any) => {
      cell.font = { size: 10, ...(cell.font || {}), name: XL.font }
    })
  })
  sheet.views = [{ ...((sheet.views && sheet.views[0]) || {}), showGridLines: false }]
  sheet.headerFooter = { oddFooter: '&L&8Shinex HRIS&C&8Page &P of &N&R&8&D' }
  sheet.pageSetup.margins = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.3 }
}

/** "epf-c-form" -> "EPF C Form": a readable name for reports without a title. */
export function prettyReportName(path = window.location.pathname) {
  const slug = path.split('/').filter(Boolean).pop() || 'Report'
  return slug.split('-').map(w => (w.length <= 3 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ')
}

function cellValue(raw: string): { value: string | number; numFmt?: string } {
  const text = raw.replace(/\s+/g, ' ').trim()
  const bare = text.replace(/^(LKR|Rs\.?)\s*/i, '')
  if (/^-?[\d,]*\d\.\d+$/.test(bare) && !/,,/.test(bare)) return { value: Number(bare.replace(/,/g, '')), numFmt: MONEY }
  if (/^-?\d{1,3}(,\d{3})+$/.test(bare)) return { value: Number(bare.replace(/,/g, '')), numFmt: WHOLE }
  return { value: text }
}

function rowsOf(table: HTMLTableElement, section: 'thead' | 'tbody' | 'all'): Cell[][] {
  const trs = section === 'all'
    ? Array.from(table.rows)
    : Array.from(table.querySelectorAll(`:scope > ${section} > tr`)) as HTMLTableRowElement[]
  return trs.map(tr => {
    const total = tr.classList.contains('total-row') || tr.classList.contains('t')
    const bold = total || section === 'thead'
    const row: Cell[] & { total?: boolean } = Array.from(tr.cells).map(td => ({
      text: (td as HTMLElement).innerText ?? td.textContent ?? '',
      colSpan: Math.max(1, (td as HTMLTableCellElement).colSpan || 1),
      rowSpan: Math.max(1, (td as HTMLTableCellElement).rowSpan || 1),
      bold: bold || td.tagName === 'TH',
    }))
    if (total) row.total = true
    return row
  })
}

/** Text of a heading block without the tables inside it, one entry per line. */
function textLines(el: Element): string[] {
  const copy = el.cloneNode(true) as HTMLElement
  copy.querySelectorAll('table, .no-print, .a4-footer-page').forEach(n => n.remove())
  // innerText of a detached node has no layout, so lines come from block children
  const lines: string[] = []
  const walk = (node: Element) => {
    const blocks = Array.from(node.children).filter(c => /^(DIV|P|H1|H2|H3|H4|B|STRONG|SPAN)$/.test(c.tagName))
    const own = Array.from(node.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.textContent || '').join(' ').trim()
    if (!blocks.length || (own && blocks.every(b => /^(B|STRONG|SPAN)$/.test(b.tagName)))) {
      const t = (node.textContent || '').replace(/\s+/g, ' ').trim()
      if (t) lines.push(t)
      return
    }
    if (own) lines.push(own.replace(/\s+/g, ' '))
    blocks.forEach(walk)
  }
  walk(copy)
  return lines
}

export async function downloadReportExcel(root: HTMLElement, fileName: string, sheetName = 'Report') {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const border = XL_BORDER
  const widths: number[] = []
  const pages = Array.from(root.querySelectorAll('.a4-page')) as HTMLElement[]
  const containers = pages.length ? pages : [root]
  const mainOf = (page: HTMLElement) =>
    (page.querySelector('table.a4-table') as HTMLTableElement | null) ||
    (Array.from(page.querySelectorAll('table')).find(t => !t.closest('.no-print')) as HTMLTableElement | undefined) || null
  const first = containers[0]
  const firstMain = mainOf(first)

  // Row 1: title banner (the report title, or a name from the page address); merged across the table at the end
  const heading = (first.querySelector('.a4-header h1')?.textContent || '').replace(/\s+/g, ' ').trim()
  const bannerText = heading || (sheetName && sheetName !== 'Report' ? sheetName : prettyReportName())
  let r = 3

  const labelFont = { name: XL.font, size: 10, color: { argb: XL.label } }
  const note = (text: string) => {
    const cell = sheet.getCell(r, 1)
    cell.value = text
    cell.font = labelFont
    r++
  }

  // "Label :" followed by its value on the next line -> label and value on one row (value kept as text)
  const writeLines = (lines: string[]) => {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const next = lines[i + 1]
      if (/:\s*$/.test(line) && next !== undefined && !/:\s*$/.test(next)) {
        const label = sheet.getCell(r, 1)
        label.value = line.replace(/\s*:\s*$/, '')
        label.font = { ...labelFont, bold: true }
        label.alignment = { horizontal: 'right' }
        sheet.getCell(r, 2).value = next
        sheet.getCell(r, 2).font = { name: XL.font, bold: true, size: 10 }
        sheet.getCell(r, 2).alignment = { horizontal: 'left' }
        r++
        i++
        continue
      }
      note(line)
    }
  }

  let lastCol = 1
  // Writes table rows with their merged cells; advances r
  const writeRows = (rows: Cell[][], withBorder: boolean, startCol = 1) => {
    const taken = new Set<string>()
    rows.forEach((cells, i) => {
      let c = startCol
      cells.forEach(cell => {
        while (taken.has(`${i},${c}`)) c++
        lastCol = Math.max(lastCol, c + cell.colSpan - 1)
        const target = sheet.getCell(r + i, c)
        const { value, numFmt } = cellValue(cell.text)
        target.value = value
        if (numFmt) target.numFmt = numFmt
        target.alignment = { vertical: 'middle', wrapText: true, horizontal: typeof value === 'number' ? 'right' : 'left' }
        if (cell.bold) target.font = { name: XL.font, bold: true, size: 10 }
        if (withBorder) target.border = border
        if (cell.colSpan > 1 || cell.rowSpan > 1) {
          sheet.mergeCells(r + i, c, r + i + cell.rowSpan - 1, c + cell.colSpan - 1)
          for (let dr = 0; dr < cell.rowSpan; dr++) for (let dc = 0; dc < cell.colSpan; dc++) {
            taken.add(`${i + dr},${c + dc}`)
            if (withBorder) sheet.getCell(r + i + dr, c + dc).border = border
          }
        }
        if (cell.colSpan === 1) {
          const len = Math.min(45, Math.max(...cell.text.split('\n').map(s => s.trim().length)) + 2)
          widths[c] = Math.max(widths[c] || 8, len)
        }
        c += cell.colSpan
      })
    })
    r += rows.length
  }
  const labelFirstColumn = (start: number) => {
    for (let rr = start; rr < r; rr++) sheet.getCell(rr, 1).font = { ...labelFont }
  }

  // Heading blocks above the report table (date, period, company and EPF boxes ...)
  Array.from(first.children).forEach(child => {
    if (!firstMain || child === firstMain || child.contains(firstMain)) return
    if (child.compareDocumentPosition(firstMain) & Node.DOCUMENT_POSITION_PRECEDING) return
    if (child.classList.contains('a4-footer-page') || child.classList.contains('no-print')) return
    if (child.classList.contains('a4-header')) {
      const copy = child.cloneNode(true) as HTMLElement
      copy.querySelectorAll('h1').forEach(n => n.remove())
      writeLines(textLines(copy))
      return
    }
    if (child.tagName === 'TABLE') {
      const start = r
      writeRows(rowsOf(child as HTMLTableElement, 'all'), true)
      labelFirstColumn(start)
      return
    }
    writeLines(textLines(child))
    child.querySelectorAll('table').forEach(t => {
      const start = r
      writeRows(rowsOf(t as HTMLTableElement, 'all'), true)
      labelFirstColumn(start)
    })
  })
  if (r > 3) r++
  const headingLastCol = lastCol

  // The report table: header once, then the rows of every page; total rows go below a gap so the filter
  // (search dropdowns on the header) never hides them
  let tableLastCol = 1
  if (firstMain) {
    const headerRows = rowsOf(firstMain, 'thead')
    const headerStart = r
    lastCol = 1
    writeRows(headerRows, true)
    const headerEnd = r - 1
    tableLastCol = lastCol
    for (let rr = headerStart; rr <= headerEnd; rr++) {
      for (let c = 1; c <= tableLastCol; c++) xlHeaderCell(sheet.getCell(rr, c))
    }
    sheet.views = [{ state: 'frozen', ySplit: headerEnd }]
    sheet.pageSetup.printTitlesRow = `${headerStart}:${headerEnd}`

    const dataRows: Cell[][] = []
    const totalRows: Cell[][] = []
    containers.forEach(page => {
      const table = mainOf(page)
      if (!table) return
      const body = table.tBodies.length ? rowsOf(table, 'tbody') : rowsOf(table, 'all').slice(headerRows.length)
      body.forEach(row => ((row as any).total ? totalRows : dataRows).push(row))
    })
    const dataStart = r
    writeRows(dataRows, true)
    // light shading on every other row
    for (let rr = dataStart; rr < r; rr++) {
      if ((rr - dataStart) % 2 === 1) for (let c = 1; c <= tableLastCol; c++) sheet.getCell(rr, c).fill = fillOf(XL.zebra)
    }
    if (dataRows.length && headerRows.length) {
      sheet.autoFilter = { from: { row: headerEnd, column: 1 }, to: { row: r - 1, column: tableLastCol } }
    }
    const footTable = mainOf(containers[containers.length - 1]) || firstMain
    const foot = footTable.tFoot ? rowsOf(footTable, 'all').slice(-(footTable.tFoot.rows.length)) : []
    const totals = [...totalRows, ...foot].map(row => row.map(c => ({ ...c, bold: true })))
    if (totals.length) {
      if (r > dataStart) r++
      const totalStart = r
      writeRows(totals, true)
      for (let rr = totalStart; rr < r; rr++) xlTotalRow(sheet, rr, tableLastCol)
    }
  }

  // Blocks below the table on the last page (signatures, notes, salary sheet carder figures)
  const last = containers[containers.length - 1]
  const lastMain = mainOf(last)
  if (lastMain) {
    let after = false
    Array.from(last.children).forEach(child => {
      if (child === lastMain || child.contains(lastMain)) { after = true; return }
      if (!after || child.classList.contains('a4-footer-page') || child.classList.contains('no-print')) return
      const tables = child.tagName === 'TABLE' ? [child as HTMLTableElement] : (Array.from(child.querySelectorAll('table')) as HTMLTableElement[])
      const lines = child.tagName === 'TABLE' ? [] : textLines(child)
      if (lines.length || tables.length) r++
      writeLines(lines)
      tables.forEach(t => {
        const start = r
        writeRows(rowsOf(t, 'all').map(row => row.map(c => ({ ...c, bold: false }))), true)
        for (let rr = start; rr < r; rr++) {
          sheet.getRow(rr).eachCell((cell: any) => {
            if (typeof cell.value === 'string') cell.font = { ...labelFont, bold: true }
            else cell.fill = fillOf(XL.total)
          })
        }
      })
    })
  }

  widths.forEach((w, c) => { if (w) sheet.getColumn(c).width = w })
  xlBanner(sheet, 1, bannerText, Math.max(tableLastCol, headingLastCol, 4))
  xlFinish(sheet)

  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export type ExcelBlock = {
  title?: string
  header: string[]
  rows: (string | number | null)[][]
  total?: (string | number | null)[]
  moneyFromCol?: number // 0-based: numbers from this column on get the 0.00 format
}

/** Excel with heading lines and one or more tables, written from report data (not from the screen). */
export async function downloadBlocksExcel(fileName: string, sheetName: string, headingLines: string[], blocks: ExcelBlock[]) {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Report', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const widths: number[] = []
  const lastCol = Math.max(4, ...blocks.map(b => b.header.length))
  const put = (values: (string | number | null)[], bold: boolean, block?: ExcelBlock) => {
    const row = sheet.addRow(values)
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1)
      cell.border = XL_BORDER
      if (bold) cell.font = { name: XL.font, bold: true, size: 10 }
      if (typeof value === 'number') {
        cell.numFmt = block && block.moneyFromCol !== undefined && i >= block.moneyFromCol ? MONEY : '0.##'
        cell.alignment = { horizontal: 'right' }
      }
      widths[i + 1] = Math.max(widths[i + 1] || 8, Math.min(50, String(value ?? '').length + 2))
    })
    return row
  }
  // Row 1 banner, then the other heading lines in grey
  sheet.addRow([headingLines[0] || sheetName])
  xlBanner(sheet, 1, headingLines[0] || sheetName, lastCol)
  headingLines.slice(1).forEach(line => {
    const row = sheet.addRow([line])
    row.getCell(1).font = { name: XL.font, bold: true, size: 10, color: { argb: XL.label } }
  })
  sheet.addRow([])
  let firstHeader = 0
  let lastData = 0
  blocks.forEach(block => {
    const width = Math.max(1, block.header.length)
    if (block.title) {
      const row = sheet.addRow([block.title])
      sheet.mergeCells(row.number, 1, row.number, width)
      const cell = row.getCell(1)
      cell.font = { name: XL.font, bold: true, size: 11, color: { argb: XL.title } }
      cell.fill = fillOf(XL.section)
      cell.alignment = { vertical: 'middle', indent: 1 }
      row.height = 20
    }
    const head = put(block.header, true, block)
    for (let c = 1; c <= width; c++) xlHeaderCell(head.getCell(c))
    head.height = 30
    if (!firstHeader) firstHeader = head.number
    block.rows.forEach((values, i) => {
      const row = put(values, false, block)
      if (i % 2 === 1) for (let c = 1; c <= width; c++) row.getCell(c).fill = fillOf(XL.zebra)
      lastData = row.number
    })
    if (block.total) {
      const row = put(block.total, true, block)
      xlTotalRow(sheet, row.number, width)
    }
    sheet.addRow([])
  })
  widths.forEach((w, c) => { if (w) sheet.getColumn(c).width = w })
  // One table: header frozen and search dropdowns on it
  if (blocks.length === 1 && firstHeader && lastData) {
    sheet.views = [{ state: 'frozen', ySplit: firstHeader }]
    sheet.autoFilter = { from: { row: firstHeader, column: 1 }, to: { row: lastData, column: blocks[0].header.length } }
  }
  xlFinish(sheet)
  const buffer = await workbook.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/** File name from the report title, or from the page address when the report has no title. */
export function reportFileName(title?: string) {
  const base = (title || '').trim() || window.location.pathname.split('/').filter(Boolean).pop() || 'report'
  const stamp = new Date().toISOString().slice(0, 10)
  return `${base.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}_${stamp}.xlsx`
}
