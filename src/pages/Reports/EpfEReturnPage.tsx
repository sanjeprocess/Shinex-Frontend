import React, { useEffect, useState } from 'react'
import A4Report from '../../components/reports/A4Report'
import { list as listBC } from '../../mocks/businessCenters'
import { list as listCustomers, Customer } from '../../mocks/customers'
import { list as listEmployees, Employee } from '../../mocks/employees'
import { ClientSearch, defaultReportCenter, plantKey, reportYears } from '../../components/reports/ReportFilters'
import api from '../../api/axios'
import { formatCurrency } from '../../utils/reportHelpers'

type Line = {
  epfNo: string; nicNo: string; lastName: string; initials: string; memberNumber: number
  totalContribution: number; employerContribution: number; memberContribution: number; earnings: number
  daysWorked: number; occupationGrade: string
}
type Settings = { employerNo: string; zone: string; submission: string }

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const selectClass = 'border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500'
const HEADERS = ['NIC/Passport Number', 'Last Name', 'Initials', 'Member AC Number', 'Total Contribution', "Employer's Contribution",
  "Member's Contribution", 'Total Earnings', 'Member Status E=Extg. N=New V=Vacated', 'Zone code', 'Employer Number',
  'Contribution Year & Month', 'Data Submission Number', 'No of Days Worked', 'Occupation Classification Grade']

// Employer number, zone and submission number are kept per business center on this computer
const settingsKey = (bc: string) => `hsb_epf_ereturn_${bc || 'ALL'}`
function readSettings(bc: string): Settings | null {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey(bc)) || 'null')
    if (saved && typeof saved === 'object') return { employerNo: String(saved.employerNo || ''), zone: String(saved.zone || 'I'), submission: String(saved.submission || '1') }
  } catch { /* not saved yet */ }
  return null
}
const digitsOf = (value?: string) => ((value || '').match(/\d+/) || [''])[0]

/** EPF e-Return (online Form C): one line per member for the month, in the upload file's column order. */
export default function EpfEReturnPage() {
  const now = new Date()
  const [year, setYear] = useState(String(now.getFullYear()))
  const [month, setMonth] = useState(String(now.getMonth() + 1).padStart(2, '0'))
  const [businessCenter, setBusinessCenter] = useState<string>(defaultReportCenter)
  const [selectedClient, setSelectedClient] = useState('')
  const [businessCenters, setBusinessCenters] = useState<any[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [lines, setLines] = useState<Line[]>([])
  const [loading, setLoading] = useState(false)
  const [settings, setSettings] = useState<Settings>({ employerNo: '', zone: 'I', submission: '1' })

  useEffect(() => {
    listBC().then(setBusinessCenters).catch(() => setBusinessCenters([]))
  }, [])

  // Saved values for this business center; the employer number defaults to the digits of its EPF registration
  useEffect(() => {
    const saved = readSettings(businessCenter)
    const center = businessCenters.find((b: any) => b.code === businessCenter)
    setSettings(saved || { employerNo: digitsOf(center?.epfReg || center?.epfRegNo), zone: 'I', submission: '1' })
  }, [businessCenter, businessCenters])

  useEffect(() => {
    Promise.all([
      listCustomers(businessCenter).catch(() => [] as Customer[]),
      listEmployees(businessCenter).catch(() => [] as Employee[]),
    ]).then(([custs, emps]) => {
      setCustomers(custs)
      setEmployees(emps)
      setSelectedClient(current => custs.some(c => c.code === current) ? current : '')
    })
  }, [businessCenter])

  const saveSettings = (next: Settings) => {
    setSettings(next)
    try { localStorage.setItem(settingsKey(businessCenter), JSON.stringify(next)) } catch { /* private window */ }
  }

  const loadData = async () => {
    setLoading(true)
    try {
      const cleanBc = businessCenter && businessCenter !== 'ALL' ? businessCenter.split(' / ')[0].trim() : 'ALL'
      const response = await api.get('/reports/epf-e-return', { params: { businessCenter: cleanBc, year, month } })
      if (!Array.isArray(response.data)) throw new Error('EPF e-Return returned an invalid response.')
      setLines(response.data.map((r: any) => ({
        epfNo: String(r.epfNo || ''), nicNo: String(r.nicNo || ''), lastName: String(r.lastName || ''), initials: String(r.initials || ''),
        memberNumber: Number(r.memberNumber), totalContribution: Number(r.totalContribution || 0),
        employerContribution: Number(r.employerContribution || 0), memberContribution: Number(r.memberContribution || 0),
        earnings: Number(r.earnings || 0), daysWorked: Number(r.daysWorked || 0), occupationGrade: String(r.occupationGrade || '91'),
      })))
    } catch (error) {
      setLines([])
      console.error('EPF e-Return could not be loaded', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [businessCenter, year, month])

  const plantOf = (epfNo: string) => employees.find(e => (e.epfNo || '').trim().toUpperCase() === epfNo.trim().toUpperCase())?.plantCode
  const visible = selectedClient ? lines.filter(l => plantKey(plantOf(l.epfNo)) === plantKey(selectedClient)) : lines
  const sum = (pick: (l: Line) => number) => Math.round(visible.reduce((s, l) => s + pick(l), 0) * 100) / 100
  const yearMonth = `${year}${month}`
  const memberNo = (l: Line) => (Number.isFinite(l.memberNumber) && l.memberNumber < 1e15 ? l.memberNumber : l.epfNo)

  const rows = visible.map(l => [
    l.nicNo, l.lastName, l.initials, String(memberNo(l)),
    formatCurrency(l.totalContribution), formatCurrency(l.employerContribution), formatCurrency(l.memberContribution),
    formatCurrency(l.earnings), 'E', settings.zone, settings.employerNo, yearMonth, settings.submission,
    l.daysWorked.toFixed(2), l.occupationGrade,
  ])
  const totalRow = ['Total', `${visible.length} members`, '', '',
    formatCurrency(sum(l => l.totalContribution)), formatCurrency(sum(l => l.employerContribution)),
    formatCurrency(sum(l => l.memberContribution)), formatCurrency(sum(l => l.earnings)), '', '', '', '', '', '', '']

  // Excel in the e-Return layout: headers on row 5 (green), one row per member from row 6
  const exportExcel = async () => {
    const { default: ExcelJS } = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('EPF e-Return', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    ws.columns = [16, 26, 12, 12, 14, 14, 13, 13, 12, 9, 11, 12, 11, 9, 13].map(width => ({ width }))
    const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
    const border = { top: thin, bottom: thin, left: thin, right: thin }
    const head = ws.getRow(5)
    HEADERS.forEach((h, i) => {
      const c = head.getCell(i + 1)
      c.value = h
      c.font = { bold: true }
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC4D79B' } }
      c.border = border
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
    })
    head.height = 75
    const money = '0.00'
    visible.forEach((l, i) => {
      const r = ws.getRow(6 + i)
      const values: (string | number)[] = [
        l.nicNo, l.lastName, l.initials, memberNo(l), l.totalContribution, l.employerContribution, l.memberContribution,
        l.earnings, 'E', settings.zone, Number(settings.employerNo) || settings.employerNo, Number(yearMonth),
        Number(settings.submission) || 1, Math.round(l.daysWorked * 100) / 100, Number(l.occupationGrade) || l.occupationGrade,
      ]
      values.forEach((v, c) => {
        const cell = r.getCell(c + 1)
        cell.value = v
        if ([4, 5, 6, 7, 13].includes(c)) cell.numFmt = money
      })
      r.getCell(1).numFmt = '@'   // NIC stays text
    })
    const buffer = await wb.xlsx.writeBuffer()
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `EPF_e_Return_${yearMonth}${selectedClient ? `_${plantKey(selectedClient)}` : ''}.xlsx`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const centerName = businessCenters.find((b: any) => b.code === businessCenter)?.name || ''
  const filterControls = (
    <>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Year:</label>
        <select value={year} onChange={e => setYear(e.target.value)} className={selectClass}>
          {reportYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Month:</label>
        <select value={month} onChange={e => setMonth(e.target.value)} className={selectClass}>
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
        <label className="text-xs font-semibold text-slate-600">Employer No:</label>
        <input value={settings.employerNo} placeholder="30466" maxLength={10}
          onChange={e => saveSettings({ ...settings, employerNo: e.target.value.replace(/\D/g, '') })} className={`${selectClass} w-20`} />
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Zone:</label>
        <input value={settings.zone} maxLength={2}
          onChange={e => saveSettings({ ...settings, zone: e.target.value.toUpperCase() })} className={`${selectClass} w-12 text-center`} />
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Submission No:</label>
        <input value={settings.submission} maxLength={3}
          onChange={e => saveSettings({ ...settings, submission: e.target.value.replace(/\D/g, '') || '1' })} className={`${selectClass} w-12 text-center`} />
      </div>
    </>
  )

  return (
    <A4Report
      orientation="landscape"
      title="EPF e-Return"
      subtitle={`Contribution Year & Month ${yearMonth}${centerName ? `   ${centerName}` : ''}${settings.employerNo ? `   Employer No ${settings.employerNo}` : ''}`}
      columns={HEADERS}
      numericFromColIndex={4}
      rows={rows}
      totalRow={totalRow}
      rowsPerPage={18}
      tableClassName="compact"
      isLoading={loading}
      filterControls={filterControls}
      onGenerate={loadData}
      onExportExcel={exportExcel}
      emptyMessage="No EPF earnings for the selected month."
    />
  )
}
