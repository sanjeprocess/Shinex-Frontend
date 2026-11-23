import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import A4Report from '../../components/reports/A4Report'
import ReportFilters, { cleanBusinessCenter, employeeFullName, plantKey, useReportFilters } from '../../components/reports/ReportFilters'
import { bankCode } from './SalaryBankListPage'
import api from '../../api/axios'
import { formatCurrency } from '../../utils/reportHelpers'

type PaymentLine = { epfNo: string; amount: number }

/** Salary or advance payments for one bank (e.g. BOC): the bank's employees with account and SWIFT code. */
export default function BankWisePaymentPage() {
  const filters = useReportFilters()
  const { year, month, businessCenter, plant, employees } = filters
  const [kind, setKind] = useState<'salary' | 'advance'>('salary')
  const [bank, setBank] = useState('')
  const [lines, setLines] = useState<PaymentLine[]>([])
  const [loading, setLoading] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const response = await api.get(kind === 'advance' ? '/reports/salary-advance' : '/reports/salary-sheet', {
        params: { businessCenter: cleanBusinessCenter(businessCenter), year, month, plant: plant || undefined }
      })
      const rows: any[] = Array.isArray(response.data) ? response.data : []
      // One line per employee: net salary, or the month's advance
      const byEpf = new Map<string, number>()
      rows.forEach(row => {
        if (plant && plantKey(row.plantCode) !== plantKey(plant)) return
        const epf = String(row.epfNo || '').trim()
        const amount = Number(kind === 'advance' ? row.monthlyCut : row.netSalary) || 0
        byEpf.set(epf, (byEpf.get(epf) || 0) + amount)
      })
      setLines(Array.from(byEpf, ([epfNo, amount]) => ({ epfNo, amount })))
    } catch (error) {
      setLines([])
      console.error('Bank wise payment report could not be loaded', error)
      toast.error('Bank wise payment report could not be loaded')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [businessCenter, year, month, plant, kind])

  const employeeByEpf = useMemo(
    () => new Map(employees.map(e => [(e.epfNo || '').trim().toUpperCase(), e])),
    [employees]
  )

  // Banks in the employee master, grouped by their short code (BOC, COM, PEO ...)
  const banks = useMemo(() => {
    const names = new Map<string, string>()
    employees.forEach(e => {
      const name = (e.bankName || '').trim()
      if (name && !names.has(bankCode(name))) names.set(bankCode(name), name)
    })
    return Array.from(names, ([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [employees])

  const rows = lines
    .map(line => ({ line, employee: employeeByEpf.get(line.epfNo.toUpperCase()) }))
    .filter(({ employee }) => !bank || bankCode(employee?.bankName) === bank)
    .sort((a, b) => employeeFullName(a.employee).localeCompare(employeeFullName(b.employee)))

  const displayRows = rows.map(({ line, employee }) => [
    line.epfNo,
    (employeeFullName(employee) || line.epfNo).toUpperCase(),
    employee?.bankName || '',
    employee?.branchName || '',
    employee?.bankAccountNumber || '',
    employee?.swift || '',
    formatCurrency(line.amount),
  ])

  const total = rows.reduce((sum, { line }) => sum + line.amount, 0)
  const bankName = banks.find(b => b.code === bank)?.name || 'All Banks'

  const filterControls = (
    <>
      <ReportFilters filters={filters} />
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Payment:</label>
        <select
          value={kind}
          onChange={e => setKind(e.target.value as 'salary' | 'advance')}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
        >
          <option value="salary">Salary (Net)</option>
          <option value="advance">Advance</option>
        </select>
      </div>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Bank:</label>
        <select
          value={bank}
          onChange={e => setBank(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-[200px]"
        >
          <option value="">All Banks</option>
          {banks.map(b => <option key={b.code} value={b.code}>{b.code} - {b.name}</option>)}
        </select>
      </div>
    </>
  )

  return (
    <A4Report
      orientation="landscape"
      title={`${kind === 'advance' ? 'Advance' : 'Salary'} Bank Payment - ${bankName}`}
      subtitle={`Month OF ${month} / ${year}`}
      columns={[
        { header: 'EPF No', width: '8%' },
        { header: 'Name', width: '28%' },
        { header: 'Bank', width: '16%' },
        { header: 'Branch', width: '13%' },
        { header: 'Account No', width: '13%' },
        { header: 'SWIFT Code', width: '10%' },
        { header: kind === 'advance' ? 'Advance' : 'Net Salary', align: 'right' },
      ]}
      rows={displayRows}
      totalRow={rows.length > 0 ? ['', `Total (${rows.length} employees)`, '', '', '', '', formatCurrency(total)] : undefined}
      rowsPerPage={26}
      isLoading={loading}
      emptyMessage="No payments for the selected bank and filters."
      filterControls={filterControls}
      onGenerate={loadData}
    />
  )
}
