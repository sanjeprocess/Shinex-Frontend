import React, { useState, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import A4Report from '../../components/reports/A4Report'
import { Attendance } from '../../mocks/attendance'
import { list as listEmployees } from '../../mocks/employees'
import { list as listCustomers, Customer } from '../../mocks/customers'
import { ClientSearch, plantKey, reportYears } from '../../components/reports/ReportFilters'
import SearchableEmployeeSelect from '../../components/shared/SearchableEmployeeSelect'
import api from '../../api/axios'
import { formatDateDdMmmYyyy, formatTimeAmPm, decimalToHmm, formatCurrency } from '../../utils/reportHelpers'

// Actual time between In and Off (7:16 am - 6:30 pm = 11.23)
function clockHours(a: Attendance): number {
  if (!a.timeIn || !a.timeOut) return 0
  const minutes = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m }
  let diff = minutes(a.timeOut) - minutes(a.timeIn)
  if (diff < 0) diff += 24 * 60
  return diff / 60
}

const hoursDotMinutes = (hours: number) => decimalToHmm(hours).replace(':', '.')
const isHalfDay = (a: Attendance) => a.halfDay === 0.5 || a.halfDay === 1

function dayTypeOf(a: Attendance): string {
  if ((a.statutoryHolidays || 0) > 0) return 'Statutory'
  if (a.saturdayPoya === 'Y') return 'Sun/Poya'
  if (a.specialDay === 'Y') return 'Special'
  return 'Normal'
}

// One employee's attendance for a month, across every plant they worked at
export default function AttendanceEmployeeReportPage() {
  const [year, setYear] = useState<string>(String(new Date().getFullYear()))
  const [month, setMonth] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'))
  const [epfNo, setEpfNo] = useState<string>('')
  const [plant, setPlant] = useState<string>('')   // '' = all plants

  const [customers, setCustomers] = useState<Customer[]>([])
  const [employees, setEmployees] = useState<any[]>([])
  const [rows, setRows] = useState<Attendance[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const requestId = useRef(0)

  useEffect(() => {
    Promise.all([listCustomers(), listEmployees()]).then(([custs, emps]) => {
      setCustomers(custs)
      setEmployees(emps)
    })
  }, [])

  const loadData = async () => {
    if (!epfNo) {
      setRows([])
      return
    }
    const thisRequest = ++requestId.current
    setLoading(true)
    try {
      const response = await api.get('/reports/attendance-employee', { params: { epfNo, year, month } })
      if (thisRequest !== requestId.current) return
      setRows(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      if (thisRequest !== requestId.current) return
      setRows([])
      console.error('Employee attendance report could not be loaded', error)
      toast.error('Employee attendance report could not be loaded')
    } finally {
      if (thisRequest === requestId.current) setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [epfNo, year, month])

  const employee = employees.find(e => (e.epfNo || '').trim() === epfNo.trim())
  const employeeName = employee ? `${employee.firstName || ''} ${employee.lastName || ''}`.trim() : (rows[0]?.employeeName || '')
  const plantName = (code?: string) => {
    const key = (code || '').trim().toUpperCase()
    const name = customers.find(c => (c.code || '').trim().toUpperCase() === key)?.name
    return name ? `${key} - ${name}` : key
  }

  const columns = [
    'Plant',
    'In Date',
    'In Time',
    'Off Date',
    'Off Time',
    'Day',
    'Day Type',
    'Total Hours',
    'Total Hours In H:MM',
    'OT Hours',
    'OT Hours H:MM',
    'Meal',
    'Meal Value',
  ]

  const displayRows: any[][] = rows.map(a => {
    const totalHours = clockHours(a)
    const otHours = a.totalOt || 0
    const hasOut = !!a.timeOut
    return [
      plantName(a.plantCode || a.customerCode),
      formatDateDdMmmYyyy(a.dayIn),
      formatTimeAmPm(a.timeIn),
      hasOut ? formatDateDdMmmYyyy(a.dayOut || a.dayIn) : '—',
      hasOut ? formatTimeAmPm(a.timeOut) : '—',
      isHalfDay(a) ? 'Half' : 'Full',
      dayTypeOf(a),
      totalHours.toFixed(2),
      hoursDotMinutes(totalHours),
      otHours.toFixed(2),
      hoursDotMinutes(otHours),
      (a.noOfMeal || 0).toFixed(2),
      formatCurrency(a.totalMealValue || 0),
    ]
  })

  const totalDays = rows.reduce((sum, a) => sum + (isHalfDay(a) ? 0.5 : 1), 0)
  const totalHours = rows.reduce((sum, a) => sum + clockHours(a), 0)
  const totalOt = rows.reduce((sum, a) => sum + (a.totalOt || 0), 0)

  const totalRow = rows.length > 0 ? [
    'Total',
    `${totalDays.toFixed(1)} Days`,
    '',
    '',
    '',
    `${rows.filter(isHalfDay).length} Half`,
    '',
    totalHours.toFixed(2),
    hoursDotMinutes(totalHours),
    totalOt.toFixed(2),
    hoursDotMinutes(totalOt),
    rows.reduce((sum, a) => sum + (a.noOfMeal || 0), 0).toFixed(2),
    formatCurrency(rows.reduce((sum, a) => sum + (a.totalMealValue || 0), 0)),
  ] : undefined

  // The plant only narrows the Employee list; the report still shows the employee's days at every plant
  const plantEmployees = plant ? employees.filter(e => plantKey(e.plantCode) === plantKey(plant)) : employees
  const choosePlant = (code: string) => {
    setPlant(code)
    if (code && epfNo && !employees.some(e => (e.epfNo || '').trim() === epfNo.trim() && plantKey(e.plantCode) === plantKey(code))) setEpfNo('')
  }

  const filterControls = (
    <>
      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Plant:</label>
        <ClientSearch value={plant} onChange={choosePlant} customers={customers} />
      </div>

      <div className="flex items-center gap-1.5 min-w-[280px]">
        <label className="text-xs font-semibold text-slate-600">Employee:</label>
        <SearchableEmployeeSelect
          className="flex-1"
          employees={plantEmployees}
          customers={customers}
          value={epfNo}
          onChange={epf => setEpfNo(epf || '')}
        />
      </div>

      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Year:</label>
        <select
          value={year}
          onChange={e => setYear(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
        >
          {reportYears.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Month:</label>
        <select
          value={month}
          onChange={e => setMonth(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
        >
          {Array.from({ length: 12 }, (_, i) => {
            const m = String(i + 1).padStart(2, '0')
            return <option key={m} value={m}>{m}</option>
          })}
        </select>
      </div>
    </>
  )

  return (
    <A4Report
      orientation="landscape"
      title={epfNo ? `${employeeName} - ${epfNo}` : 'Employee Attendance Report'}
      metaLeft={<strong>{employee?.plantCode ? `Home plant: ${plantName(employee.plantCode)}` : ''}</strong>}
      metaRight={<div>Year : {year} &nbsp;&nbsp; Month : {month}</div>}
      columns={columns}
      rows={displayRows}
      totalRow={totalRow}
      numericFromColIndex={7}
      rowsPerPage={22}
      tableClassName="compact"
      isLoading={loading}
      emptyMessage={epfNo ? 'No attendance for this employee in the selected month.' : 'Select an employee to see their attendance.'}
      filterControls={filterControls}
      onGenerate={loadData}
    />
  )
}
