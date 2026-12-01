// Excel download of a report exactly as it is shown on screen: the A4 pages' heading blocks and the report
// table (merged headers, every page's rows, the total row). Amounts become numbers; codes, NIC and account
// numbers stay text so leading zeros are kept.

type Cell = { text: string; colSpan: number; rowSpan: number; bold: boolean }

const MONEY = '#,##0.00;-#,##0.00'
const WHOLE = '#,##0;-#,##0'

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
  const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
  const border = { top: thin, bottom: thin, left: thin, right: thin }
  const widths: number[] = []
  let r = 1

  const note = (text: string, bold = false) => {
    const cell = sheet.getCell(r, 1)
    cell.value = text
    if (bold) cell.font = { bold: true, size: 13 }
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
        label.font = { bold: true }
        label.alignment = { horizontal: 'right' }
        sheet.getCell(r, 2).value = next
        sheet.getCell(r, 2).alignment = { horizontal: 'left' }
        r++
        i++
        continue
      }
      note(line)
    }
  }

  let lastCol = 1
  // Writes table rows with their merged cells; returns nothing, advances r
  const writeRows = (rows: Cell[][], withBorder: boolean, startCol = 1) => {
    const taken = new Set<string>()
    rows.forEach((cells, i) => {
      let c = startCol
      cells.forEach(cell => {
        lastCol = Math.max(lastCol, c + cell.colSpan - 1)
        while (taken.has(`${i},${c}`)) c++
        const target = sheet.getCell(r + i, c)
        const { value, numFmt } = cellValue(cell.text)
        target.value = value
        if (numFmt) target.numFmt = numFmt
        target.alignment = { vertical: 'middle', wrapText: true, horizontal: typeof value === 'number' ? 'right' : 'left' }
        if (cell.bold) target.font = { bold: true }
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

  const pages = Array.from(root.querySelectorAll('.a4-page')) as HTMLElement[]
  const containers = pages.length ? pages : [root]
  const mainOf = (page: HTMLElement) =>
    (page.querySelector('table.a4-table') as HTMLTableElement | null) ||
    (Array.from(page.querySelectorAll('table')).find(t => !t.closest('.no-print')) as HTMLTableElement | undefined) || null

  const first = containers[0]
  const firstMain = mainOf(first)

  // Heading blocks above the report table (title, period, company and EPF boxes ...)
  Array.from(first.children).forEach(child => {
    if (!firstMain || child === firstMain || child.contains(firstMain)) return
    if (child.compareDocumentPosition(firstMain) & Node.DOCUMENT_POSITION_PRECEDING) return
    if (child.classList.contains('a4-footer-page') || child.classList.contains('no-print')) return
    if (child.classList.contains('a4-header')) {
      // Title first and bold, then the date / notes beside it
      const title = (child.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim()
      if (title) note(title, true)
      const copy = child.cloneNode(true) as HTMLElement
      copy.querySelectorAll('h1').forEach(n => n.remove())
      writeLines(textLines(copy))
      return
    }
    if (child.tagName === 'TABLE') {
      writeRows(rowsOf(child as HTMLTableElement, 'all'), true)
      return
    }
    writeLines(textLines(child))
    child.querySelectorAll('table').forEach(t => writeRows(rowsOf(t as HTMLTableElement, 'all'), true))
  })
  if (r > 1) r++

  // The report table: header once, then the rows of every page; total rows go below a gap so the filter
  // (search dropdowns on the header) never hides them
  if (firstMain) {
    const headerRows = rowsOf(firstMain, 'thead')
    const headerStart = r
    lastCol = 1
    writeRows(headerRows, true)
    const headerEnd = r - 1
    for (let rr = headerStart; rr <= headerEnd; rr++) {
      sheet.getRow(rr).eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } } })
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
    if (dataRows.length && headerRows.length) {
      sheet.autoFilter = { from: { row: headerEnd, column: 1 }, to: { row: r - 1, column: lastCol } }
    }
    const footTable = mainOf(containers[containers.length - 1]) || firstMain
    const foot = footTable.tFoot ? rowsOf(footTable, 'all').slice(-(footTable.tFoot.rows.length)) : []
    const totals = [...totalRows, ...foot].map(row => row.map(c => ({ ...c, bold: true })))
    if (totals.length) {
      if (r > dataStart) r++
      const totalStart = r
      writeRows(totals, true)
      for (let rr = totalStart; rr < r; rr++) {
        sheet.getRow(rr).eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } } })
      }
    }
  }

  // Blocks below the table on the last page (signatures, notes)
  const last = containers[containers.length - 1]
  const lastMain = mainOf(last)
  if (lastMain) {
    let after = false
    Array.from(last.children).forEach(child => {
      if (child === lastMain || child.contains(lastMain)) { after = true; return }
      if (!after || child.classList.contains('a4-footer-page') || child.classList.contains('no-print')) return
      // A summary table under the report (e.g. salary sheet carder figures) keeps its label / value cells
      const tables = child.tagName === 'TABLE' ? [child as HTMLTableElement] : (Array.from(child.querySelectorAll('table')) as HTMLTableElement[])
      const lines = child.tagName === 'TABLE' ? [] : textLines(child)
      if (lines.length || tables.length) r++
      writeLines(lines)
      tables.forEach(t => writeRows(rowsOf(t, 'all').map(row => row.map(c => ({ ...c, bold: false }))), false))
    })
  }

  widths.forEach((w, c) => { if (w) sheet.getColumn(c).width = w })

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
  const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
  const border = { top: thin, bottom: thin, left: thin, right: thin }
  const widths: number[] = []
  const put = (values: (string | number | null)[], bold: boolean, block?: ExcelBlock, boxed = true) => {
    const row = sheet.addRow(values)
    values.forEach((value, i) => {
      const cell = row.getCell(i + 1)
      if (boxed) cell.border = border
      if (bold) cell.font = { bold: true }
      if (typeof value === 'number') {
        cell.numFmt = block && block.moneyFromCol !== undefined && i >= block.moneyFromCol ? MONEY : '0.##'
        cell.alignment = { horizontal: 'right' }
      }
      widths[i + 1] = Math.max(widths[i + 1] || 8, Math.min(50, String(value ?? '').length + 2))
    })
    return row
  }
  headingLines.forEach((line, i) => { const row = sheet.addRow([line]); if (i === 0) row.getCell(1).font = { bold: true, size: 13 } })
  if (headingLines.length) sheet.addRow([])
  blocks.forEach(block => {
    if (block.title) {
      const row = sheet.addRow([block.title])
      row.getCell(1).font = { bold: true }
      sheet.mergeCells(row.number, 1, row.number, Math.max(1, block.header.length))
    }
    const head = put(block.header, true, block, true)
    head.eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } } })
    block.rows.forEach(values => put(values, false, block))
    if (block.total) put(block.total, true, block)
    sheet.addRow([])
  })
  widths.forEach((w, c) => { if (w) sheet.getColumn(c).width = w })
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
