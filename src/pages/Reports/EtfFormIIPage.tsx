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

  const box: React.CSSProperties = { border: '1px solid #000', padding: '2mm 3mm', fontSize: '9.5pt', lineHeight: 1.6 }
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
      emptyMessage="No ETF contribution for the selected period."
    />
  )
}
