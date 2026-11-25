import React, { useState, useEffect } from 'react'
import A4Report, { A4ReportColumn } from '../../components/reports/A4Report'
import { list as listBC } from '../../mocks/businessCenters'
import { list as listCustomers, Customer } from '../../mocks/customers'
import { list as listEmployees, Employee } from '../../mocks/employees'
import { ClientSearch, defaultReportCenter, plantKey, reportYears } from '../../components/reports/ReportFilters'
import api from '../../api/axios'
import { formatCurrency } from '../../utils/reportHelpers'
import { Settings, X, Save } from 'lucide-react'

export interface EpfCompanySettings {
  companyName: string
  addressLine1: string
  addressLine2: string
  addressLine3: string
  addressLine4: string
  epfRegNo: string
  surcharge: string
  chequeNo: string
  bankName: string
  branchName: string
}

const EMPTY_SETTINGS: EpfCompanySettings = {
  companyName: '',
  addressLine1: '',
  addressLine2: '',
  addressLine3: '',
  addressLine4: 'KENANIYA',
  epfRegNo: '',
  surcharge: '',
  chequeNo: '',
  bankName: 'Commercial Bank',
  branchName: 'Kiribathgoda',
}

export default function EpfCFormPage() {
  const [year, setYear] = useState<string>(String(new Date().getFullYear()))
  const [month, setMonth] = useState<string>(String(new Date().getMonth() + 1).padStart(2, '0'))
  const [businessCenter, setBusinessCenter] = useState<string>(defaultReportCenter)
  const [selectedClient, setSelectedClient] = useState<string>('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])

  const [settings, setSettings] = useState<EpfCompanySettings>(EMPTY_SETTINGS)
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false)
  const [draftSettings, setDraftSettings] = useState<EpfCompanySettings>(settings)

  const [businessCenters, setBusinessCenters] = useState<any[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [epfRows, setEpfRows] = useState<
    Array<{
      name: string
      nic: string
      epfNo: string
      earning: number
    }>
  >([])

  useEffect(() => {
    listBC()
      .then(setBusinessCenters)
      .catch(error => console.error('Business centers could not be loaded', error))
  }, [])

  useEffect(() => {
    const selected = businessCenters.find(center => center.code === businessCenter)
    const businessSettings = {
      ...EMPTY_SETTINGS,
      companyName: selected?.companyName || selected?.name || '',
      addressLine1: selected?.address || selected?.companyAddress || '',
      addressLine4: selected?.address || selected?.companyAddress ? '' : 'KENANIYA',
      epfRegNo: selected?.epfReg || selected?.epfRegNo || '',
    }
    setSettings(current => ({ ...businessSettings, surcharge: current.surcharge, chequeNo: current.chequeNo, bankName: current.bankName, branchName: current.branchName }))
  }, [businessCenters, businessCenter])

  // Clients and employees of the selected business center; a client of another center is cleared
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

  const loadData = async () => {
    setLoading(true)
    try {
      const cleanBc = businessCenter && businessCenter !== 'ALL' ? businessCenter.split(' / ')[0].trim() : ''
      const response = await api.get('/reports/epf-c-form', {
        params: { businessCenter: cleanBc || 'ALL', year, month }
      })
      if (!Array.isArray(response.data)) {
        throw new Error('EPF C Form report returned an invalid response.')
      }
      setEpfRows(response.data.map((row: any) => ({
        name: row.employeeName || row.name || '',
        nic: row.nicNo || row.nic || '',
        epfNo: row.epfNo || '',
        earning: Number(row.earning || 0),
      })))
    } catch (error) {
      setEpfRows([])
      console.error('EPF C Form report could not be loaded', error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [businessCenter, year, month])

  const employeeOf = (epfNo: string) => employees.find(e => (e.epfNo || '').trim().toUpperCase() === (epfNo || '').trim().toUpperCase())
  const plantOf = (epfNo: string) => employeeOf(epfNo)?.plantCode
  // N.I.C from the report row, or from the employee master when the row has none
  const nicOf = (row: { nic: string; epfNo: string }) => (row.nic || String((employeeOf(row.epfNo) as any)?.nicNo || '')).trim()
  const visibleEpfRows = selectedClient ? epfRows.filter(r => plantKey(plantOf(r.epfNo)) === plantKey(selectedClient)) : epfRows

  const totalEarning = visibleEpfRows.reduce((a, b) => a + b.earning, 0)
  const total20 = Math.round(totalEarning * 0.2 * 100) / 100
  const employer12 = Math.round(totalEarning * 0.12 * 100) / 100
  const employee8 = Math.round(totalEarning * 0.08 * 100) / 100

  const surchargeVal = parseFloat(settings.surcharge) || 0
  const grandContributionVal = total20 + surchargeVal

  const columns: A4ReportColumn[] = [
    { header: 'EMPLOYEE NAME', align: 'left' },
    { header: 'N.I.C No', align: 'left' },
    { header: 'EPF NO', align: 'left' },
    { header: 'TOTAL 20%', align: 'right' },
    { header: 'EMPLOYER 12%', align: 'right' },
    { header: 'EMPLOYEE 8%', align: 'right' },
    { header: 'TOTAL EARNING', align: 'right' },
  ]

  const customHeaderRow = (
    <>
      <tr>
        <th rowSpan={2} style={{ verticalAlign: 'middle', textDecoration: 'none', fontWeight: 'bold' }}>
          EMPLOYEE NAME
        </th>
        <th rowSpan={2} style={{ verticalAlign: 'middle', textDecoration: 'none', fontWeight: 'bold' }}>
          N.I.C No
        </th>
        <th rowSpan={2} style={{ verticalAlign: 'middle', textDecoration: 'none', fontWeight: 'bold' }}>
          EPF NO
        </th>
        <th colSpan={3} style={{ textAlign: 'center', textDecoration: 'none', fontWeight: 'bold' }}>
          CONTRIBUTION (RS.)
        </th>
        <th rowSpan={2} style={{ verticalAlign: 'middle', textAlign: 'right', textDecoration: 'none', fontWeight: 'bold' }}>
          TOTAL EARNING
        </th>
      </tr>
      <tr>
        <th className="n" style={{ textDecoration: 'none', fontWeight: 'bold' }}>TOTAL 20%</th>
        <th className="n" style={{ textDecoration: 'none', fontWeight: 'bold' }}>EMPLOYER 12%</th>
        <th className="n" style={{ textDecoration: 'none', fontWeight: 'bold' }}>EMPLOYEE 8%</th>
      </tr>
    </>
  )

  const displayRows = visibleEpfRows.map(r => {
    const r20 = r.earning * 0.2
    const r12 = r.earning * 0.12
    const r8 = r.earning * 0.08
    return [
      r.name,
      nicOf(r),
      r.epfNo.replace(/^\D+/, ''),
      formatCurrency(r20),
      formatCurrency(r12),
      formatCurrency(r8),
      formatCurrency(r.earning),
    ]
  })

  const totalRow = [
    <span key="gt" colSpan={3} style={{ fontWeight: 'bold' }}>Grand Total</span>,
    '',
    '',
    formatCurrency(total20),
    formatCurrency(employer12),
    formatCurrency(employee8),
    formatCurrency(totalEarning),
  ]

  const handleOpenSettings = () => {
    setDraftSettings(settings)
    setIsSettingsOpen(true)
  }

  const handleSaveSettings = () => {
    setSettings(draftSettings)
    setIsSettingsOpen(false)
  }

  const filterControls = (
    <>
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
            return (
              <option key={m} value={m}>
                {m}
              </option>
            )
          })}
        </select>
      </div>

      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Business Center:</label>
        <select
          value={businessCenter}
          onChange={e => setBusinessCenter(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500 max-w-[170px]"
        >
          <option value="ALL">All Business Centers</option>
          {businessCenters.map((b: any) => (
            <option key={b.code || b.id} value={b.code}>
              {b.code} - {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-1.5">
        <label className="text-xs font-semibold text-slate-600">Client:</label>
        <ClientSearch value={selectedClient} onChange={setSelectedClient} customers={customers} />
      </div>

      <button
        onClick={handleOpenSettings}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors border border-slate-300 shadow-sm"
      >
        <Settings className="w-3.5 h-3.5" />
        Company Settings
      </button>
    </>
  )

  const customTopBlock = () => (
    <div className="epf-boxes-container">
      {/* Top Left Company Box */}
      <div className="epf-company-box">
        <b>{settings.companyName}</b>
        <div>{settings.addressLine1}</div>
        <div>{settings.addressLine2}</div>
        <div>{settings.addressLine3}</div>
        <div>{settings.addressLine4}</div>
      </div>

      {/* Top Right EPF Details Table */}
      <table className="epf-kv-table">
        <tbody>
          <tr className="epf-kv-header">
            <td colSpan={2}>C FORM EPF Act NO:15 of 1958</td>
          </tr>
          <tr>
            <td>EPF Registration NO</td>
            <td className="epf-val">{settings.epfRegNo}</td>
          </tr>
          <tr>
            <td>Contribution For the Month of</td>
            <td className="epf-val">
              {year} / {month}
            </td>
          </tr>
          <tr>
            <td>Contribution</td>
            <td className="epf-val">{formatCurrency(total20)}</td>
          </tr>
          <tr>
            <td>Surcharge</td>
            <td className="epf-val">
              {surchargeVal > 0 ? formatCurrency(surchargeVal) : ''}
            </td>
          </tr>
          <tr>
            <td>Total Contribution</td>
            <td className="epf-val">{formatCurrency(grandContributionVal)}</td>
          </tr>
          <tr>
            <td>Chequ No:</td>
            <td className="epf-val">{settings.chequeNo}</td>
          </tr>
          <tr>
            <td>Bank Name : {settings.bankName}</td>
            <td className="epf-val"></td>
          </tr>
          <tr>
            <td>Branch Name : {settings.branchName}</td>
            <td className="epf-val"></td>
          </tr>
        </tbody>
      </table>
    </div>
  )

  return (
    <>
      <A4Report
        orientation="portrait"
        title="" // Top block serves as header
        columns={columns}
        customHeaderRow={customHeaderRow}
        rows={displayRows}
        totalRow={totalRow}
        customTopBlock={customTopBlock}
        rowsPerPage={22}
        isLoading={loading}
        filterControls={filterControls}
        onGenerate={loadData}
      />

      {/* Company identity fields are read from the selected business center. */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-4">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Settings className="w-5 h-5 text-emerald-600" />
                EPF C Form Company Settings
              </h2>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-500">
                Company name, address, and EPF registration are managed in business center settings.
              </p>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Company Name</label>
                <input
                  type="text"
                  value={draftSettings.companyName}
                  readOnly
                  className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Address Line 1</label>
                  <input
                    type="text"
                    value={draftSettings.addressLine1}
                    readOnly
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Address Line 2</label>
                  <input
                    type="text"
                    value={draftSettings.addressLine2}
                    readOnly
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Address Line 3</label>
                  <input
                    type="text"
                    value={draftSettings.addressLine3}
                    readOnly
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">City / Line 4</label>
                  <input
                    type="text"
                    value={draftSettings.addressLine4}
                    readOnly
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">EPF Registration NO</label>
                  <input
                    type="text"
                    value={draftSettings.epfRegNo}
                    readOnly
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 bg-slate-50"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Surcharge (Rs.)</label>
                  <input
                    type="text"
                    placeholder="0.00"
                    value={draftSettings.surcharge}
                    onChange={e => setDraftSettings({ ...draftSettings, surcharge: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Cheque No</label>
                  <input
                    type="text"
                    value={draftSettings.chequeNo}
                    onChange={e => setDraftSettings({ ...draftSettings, chequeNo: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={draftSettings.bankName}
                    onChange={e => setDraftSettings({ ...draftSettings, bankName: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Branch Name</label>
                  <input
                    type="text"
                    value={draftSettings.branchName}
                    onChange={e => setDraftSettings({ ...draftSettings, branchName: e.target.value })}
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-slate-200">
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveSettings}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg shadow-sm"
              >
                <Save className="w-3.5 h-3.5" />
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
