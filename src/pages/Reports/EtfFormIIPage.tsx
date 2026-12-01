import React, { useEffect, useState } from 'react'
import A4Report, { A4ReportColumn } from '../../components/reports/A4Report'
import { list as listBC } from '../../mocks/businessCenters'
import { list as listCustomers, Customer } from '../../mocks/customers'
import { list as listEmployees, Employee } from '../../mocks/employees'
import { ClientSearch, defaultReportCenter, plantKey, reportYears } from '../../components/reports/ReportFilters'
import api from '../../api/axios'
import { formatCurrency } from '../../utils/reportHelpers'

type EtfLine = { epfNo: string; memberNumber: number; initials: string; surname: string; nicNo: string; contribution: number }

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const selectClass = 'border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500'

// ETF employer number (e.g. H / 006979) is kept per business center on this computer
const employerKey = (bc: string) => `hsb_etf_employer_${bc || 'ALL'}`
function readEmployer(bc: string): { prefix: string; digits: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(employerKey(bc)) || 'null')
    if (saved && typeof saved === 'object') return { prefix: String(saved.prefix || ''), digits: String(saved.digits || '') }
  } catch { /* not saved yet */ }
  return { prefix: '', digits: '' }
}

/** Employee's Trust Fund - Form II: member number, initials, surname, NIC and ETF 3% contribution for the period. */
export default function EtfFormIIPage() {
  const now = new Date()
  const [fromYear, setFromYear] = useState(String(now.getFullYear()))
  const [fromMonth, setFromMonth] = useState(String(now.getMonth() + 1).padStart(2, '0'))
  const [toYear, setToYear] = useState(String(now.getFullYear()))
  const [toMonth, setToMonth] = useState(String(now.getMonth() + 1).padStart(2, '0'))
  const [businessCenter, setBusinessCenter] = useState<string>(defaultReportCenter)
  const [selectedClient, setSelectedClient] = useState('')
  const [businessCenters, setBusinessCenters] = useState<any[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [lines, setLines] = useState<EtfLine[]>([])
  const [loading, setLoading] = useState(false)
  const [employer, setEmployer] = useState(() => readEmployer(defaultReportCenter()))

  useEffect(() => {
    listBC().then(setBusinessCenters).catch(() => setBusinessCenters([]))
  }, [])

  useEffect(() => {
    setEmployer(readEmployer(businessCenter))
    Promise.all([
      listCustomers(businessCenter).catch(() => [] as Customer[]),
      listEmployees(businessCenter).catch(() => [] as Employee[]),
    ]).then(([custs, emps]) => {
      setCustomers(custs)
      setEmployees(emps)
      setSelectedClient(current => custs.some(c => c.code === current) ? current : '')
    })
  }, [businessCenter])

  const saveEmployer = (next: { prefix: string; digits: string }) => {
    setEmployer(next)
    try { localStorage.setItem(employerKey(businessCenter), JSON.stringify(next)) } catch { /* private window */ }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const cleanBc = businessCenter && businessCenter !== 'ALL' ? businessCenter.split(' / ')[0].trim() : 'ALL'
      const response = await api.get('/reports/etf-form-ii', { params: { businessCenter: cleanBc, fromYear, fromMonth, toYear, toMonth } })
      if (!Array.isArray(response.data)) throw new Error('ETF Form II returned an invalid response.')
      setLines(response.data.map((r: any) => ({
        epfNo: String(r.epfNo || ''),
        memberNumber: Number(r.memberNumber),
        initials: String(r.initials || ''),
        surname: String(r.surname || ''),
        nicNo: String(r.nicNo || ''),
        contribution: Number(r.contribution || 0),
      })))
    } catch (error) {
      setLines([])
      console.error('ETF Form II could not be loaded', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [businessCenter, fromYear, fromMonth, toYear, toMonth])

  const plantOf = (epfNo: string) => employees.find(e => (e.epfNo || '').trim().toUpperCase() === epfNo.trim().toUpperCase())?.plantCode
  const visible = selectedClient ? lines.filter(l => plantKey(plantOf(l.epfNo)) === plantKey(selectedClient)) : lines
  const total = Math.round(visible.reduce((sum, l) => sum + l.contribution, 0) * 100) / 100

  const columns: A4ReportColumn[] = [
    { header: 'Member Number', align: 'right' },
    { header: 'Members Initials', align: 'left' },
    { header: 'Members Surname', align: 'left' },
    { header: 'NIC Number', align: 'left' },
    { header: 'Contribution', align: 'right' },
  ]
  const rows = visible.map(l => [
    Number.isFinite(l.memberNumber) && l.memberNumber < 1e15 ? String(l.memberNumber) : l.epfNo,
    l.initials,
    l.surname,
    l.nicNo,
    formatCurrency(l.contribution),
  ])
  const totalRow = ['Total', '', '', `${visible.length} members`, formatCurrency(total)]

  const filterControls = (
    <>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">From:</label>
        <select value={fromYear} onChange={e => setFromYear(e.target.value)} className={selectClass}>
          {reportYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={fromMonth} onChange={e => setFromMonth(e.target.value)} className={selectClass}>
          {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">To:</label>
        <select value={toYear} onChange={e => setToYear(e.target.value)} className={selectClass}>
          {reportYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={toMonth} onChange={e => setToMonth(e.target.value)} className={selectClass}>
          {MONTHS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Business Center:</label>
        <select value={businessCenter} onChange={e => setBusinessCenter(e.target.value)} className={`${selectClass} max-w-[170px]`}>
          <option value="ALL">All Business Centers</option>
          {businessCenters.map((b: any) => <option key={b.code || b.id} value={b.code}>{b.code} - {b.name}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Client:</label>
        <ClientSearch value={selectedClient} onChange={setSelectedClient} customers={customers} />
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600" title="ETF employer number, e.g. H 006979">Employer No:</label>
        <input value={employer.prefix} maxLength={2} placeholder="H"
          onChange={e => saveEmployer({ ...employer, prefix: e.target.value.toUpperCase() })}
          className={`${selectClass} w-12 text-center`} />
        <input value={employer.digits} maxLength={6} placeholder="006979"
          onChange={e => saveEmployer({ ...employer, digits: e.target.value.replace(/\D/g, '') })}
          className={`${selectClass} w-20`} />
      </div>
    </>
  )

  // Excel: heading values beside their labels, then the member table with filter / search on every column
  const exportExcel = async () => {
    const { default: ExcelJS } = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('ETF Form II', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    ws.columns = [{ width: 16 }, { width: 18 }, { width: 34 }, { width: 18 }, { width: 16 }]
    const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
    const border = { top: thin, bottom: thin, left: thin, right: thin }
    const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })
    const money = '#,##0.00;-#,##0.00'

    ws.getCell('A1').value = "Employee's Trust Fund - Form II"
    ws.getCell('A1').font = { bold: true, size: 14 }
    ws.getCell('A2').value = centerName || businessCenter
    ws.getCell('A2').font = { bold: true }

    // label | value pairs; the employer number stays text so leading zeros are kept
    const pair = (row: number, label: string, value: string | number | { formula: string }, numFmt?: string) => {
      const l = ws.getCell(row, 1); const v = ws.getCell(row, 2)
      l.value = label; l.font = { bold: true }; l.alignment = { horizontal: 'right' }
      v.value = value as any; v.alignment = { horizontal: 'left' }
      if (numFmt) v.numFmt = numFmt
    }
    const section = (row: number, text: string) => {
      const c = ws.getCell(row, 1); c.value = text; c.font = { bold: true, color: { argb: 'FF1F4E3D' } }
    }
    section(4, 'Employer Number')
    pair(5, 'First 2 Characters', employer.prefix)
    pair(6, 'Last 6 Digits', employer.digits)
    section(8, 'Form II Period')
    pair(9, 'From', `${fromYear} / ${fromMonth}`)
    pair(10, 'To', `${toYear} / ${toMonth}`)

    const headRow = 16
    const firstData = headRow + 1
    const lastData = headRow + Math.max(visible.length, 1)
    section(12, 'Report Totals')
    pair(13, 'Members', { formula: `COUNTA(A${firstData}:A${lastData})` }, '0')
    pair(14, 'Contribution', { formula: `SUM(E${firstData}:E${lastData})` }, money)

    const headers = ['Member Number', 'Members Initials', 'Members Surname', 'NIC Number', 'Contribution']
    headers.forEach((h, i) => {
      const c = ws.getCell(headRow, i + 1)
      c.value = h; c.font = { bold: true }; c.fill = fill('FFDDEBF7'); c.border = border
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    })
    visible.forEach((l, i) => {
      const r = firstData + i
      const member = Number.isFinite(l.memberNumber) && l.memberNumber < 1e15 ? l.memberNumber : l.epfNo
      const values: (string | number)[] = [member, l.initials, l.surname, l.nicNo, l.contribution]
      values.forEach((v, c) => {
        const cell = ws.getCell(r, c + 1)
        cell.value = v; cell.border = border
        if (c === 4) cell.numFmt = money
        if (c === 0 || c === 4) cell.alignment = { horizontal: 'right' }
      })
      ws.getCell(r, 4).numFmt = '@'
    })
    // Total of the rows shown: follows the filter / search
    const totalRow = lastData + 2   // one empty row between, so the filter never hides the total
    ws.getCell(totalRow, 1).value = 'Total (shown rows)'
    ws.getCell(totalRow, 4).value = { formula: `SUBTOTAL(103,A${firstData}:A${lastData})` } as any
    ws.getCell(totalRow, 4).numFmt = '0" members"'
    ws.getCell(totalRow, 5).value = { formula: `SUBTOTAL(109,E${firstData}:E${lastData})` } as any
    ws.getCell(totalRow, 5).numFmt = money
    for (let c = 1; c <= 5; c++) {
      const cell = ws.getCell(totalRow, c)
      cell.font = { bold: true }; cell.border = border; cell.fill = fill('FFF1F5F9')
    }
    ws.autoFilter = { from: { row: headRow, column: 1 }, to: { row: lastData, column: 5 } }
    ws.views = [{ state: 'frozen', ySplit: headRow }]

    const buffer = await wb.xlsx.writeBuffer()
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `ETF_Form_II_${fromYear}_${fromMonth}_to_${toYear}_${toMonth}${selectedClient ? `_${plantKey(selectedClient)}` : ''}.xlsx`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const box: React.CSSProperties ={ border: '1px solid #000', padding: '2mm 3mm', fontSize: '9.5pt', lineHeight: 1.6 }
  const head: React.CSSProperties = { fontWeight: 'bold', textAlign: 'center', borderBottom: '1px solid #000', marginBottom: '1mm' }
  const kv = (label: string, value: React.ReactNode) => (
    <div style={{ display: 'flex', gap: '2mm' }}><span style={{ width: '45mm', textAlign: 'right', fontWeight: 'bold' }}>{label} :</span><span>{value}</span></div>
  )
  const centerName = businessCenters.find((b: any) => b.code === businessCenter)?.name || ''

  const customTopBlock = () => (
    <div style={{ marginBottom: '4mm' }}>
      <div style={{ textAlign: 'center', marginBottom: '3mm' }}>
        <div style={{ fontSize: '15pt', fontWeight: 'bold' }}>Employee&apos;s Trust Fund</div>
        <div style={{ fontSize: '11pt', fontWeight: 'bold' }}>Form II</div>
        {centerName && <div style={{ fontSize: '9.5pt' }}>{centerName}</div>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4mm' }}>
        <div style={{ display: 'grid', gap: '3mm' }}>
          <div style={box}>
            <div style={head}>Employer Number</div>
            {kv('First 2 Characters', employer.prefix)}
            {kv('Last 6 Digits', employer.digits)}
          </div>
          <div style={box}>
            <div style={head}>Form II Period</div>
            {kv('From Year', fromYear)}
            {kv('Month', fromMonth)}
            {kv('To Year', toYear)}
            {kv('Month', toMonth)}
          </div>
        </div>
        <div style={{ alignSelf: 'end' }}>
          <div style={box}>
            <div style={head}>Report Totals</div>
            {kv('Members', visible.length)}
            {kv('Contribution', formatCurrency(total))}
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <A4Report
      orientation="portrait"
      title=""
      subtitle={undefined}
      columns={columns}
      rows={rows}
      totalRow={totalRow}
      customTopBlock={(pageIdx: number) => pageIdx === 0 ? customTopBlock() : null}
      rowsPerPage={24}
      isLoading={loading}
      filterControls={filterControls}
      onGenerate={loadData}
      onExportExcel={exportExcel}
      emptyMessage="No ETF contribution for the selected period."
    />
  )
}
