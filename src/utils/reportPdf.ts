// PDF of a report exactly as its A4 pages look on screen and in Print: every heading box, merged header
// and total is kept. One PDF page per A4 page, fitted to the page and never split.

export async function downloadPagesPdf(root: HTMLElement, orientation: 'portrait' | 'landscape', fileName: string) {
  const pages = Array.from(root.querySelectorAll('.a4-page')) as HTMLElement[]
  if (!pages.length) throw new Error('No report pages to save')
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])

  // html2canvas places text using a tiny gif; Tailwind's img { display: block } pushes every line down
  const textMeasureFix = document.createElement('style')
  textMeasureFix.textContent = 'img[src^="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP"] { display: inline-block !important; }'
  document.head.appendChild(textMeasureFix)
  try {
    const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' })
    const pageW = pdf.internal.pageSize.getWidth()
    const pageH = pdf.internal.pageSize.getHeight()
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        onclone: (doc: Document) => {
          doc.querySelectorAll<HTMLElement>('.a4-page').forEach(p => { p.style.boxShadow = 'none'; p.style.margin = '0' })
          // Sideways headers (vertical writing mode) cannot be drawn by html2canvas: turn them with a rotation instead,
          // keeping each header cell the same size as on screen
          doc.querySelectorAll<HTMLElement>('[class*="vertical"] span, th span').forEach(span => {
            const view = doc.defaultView
            const cs = view ? view.getComputedStyle(span) : null
            if (!cs || !cs.writingMode || !cs.writingMode.startsWith('vertical')) return
            const cell = span.parentElement as HTMLElement
            const box = cell.getBoundingClientRect()
            cell.style.position = 'relative'
            cell.style.height = `${box.height}px`
            cell.style.width = `${box.width}px`
            cell.style.minWidth = `${box.width}px`
            span.style.writingMode = 'horizontal-tb'
            span.style.position = 'absolute'
            span.style.left = '50%'
            span.style.bottom = '3px'
            span.style.whiteSpace = 'nowrap'
            span.style.transformOrigin = 'left bottom'
            span.style.transform = 'rotate(-90deg) translateY(50%)'
          })
        },
      })
      // Fill the page width; a page taller than A4 is scaled down to fit, never cut
      let w = pageW
      let h = (canvas.height / canvas.width) * w
      if (h > pageH) {
        h = pageH
        w = (canvas.width / canvas.height) * h
      }
      if (i > 0) pdf.addPage()
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pageW - w) / 2, 0, w, h)
      canvas.width = 0
      canvas.height = 0
    }
    pdf.save(fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`)
  } finally {
    textMeasureFix.remove()
  }
}
