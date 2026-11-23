import React, { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import DataTable from '../../components/DataTable'
import Modal from '../../components/Modal'
import SearchInput from '../../components/SearchInput'
import ConfirmDialog from '../../components/ConfirmDialog'
import SearchableEmployeeSelect from '../../components/shared/SearchableEmployeeSelect'
import NumericInput from '../../components/NumericInput'
import { list as listEmployees } from '../../mocks/employees'
import { list as listAdditionTypes } from '../../mocks/additions'
import {
 list as listTransactionAdditions,
 create as createTransactionAddition,
 update as updateTransactionAddition,
 remove as removeTransactionAddition,
 type TransactionAddition
} from '../../mocks/transactionAdditions'
import type { Employee } from '../../types/employee'
import { logAuditAction } from '../../utils/auditLogger'

type FormState = {
 epfNo: string
 addCode: string
 businessCenter: string
 addAmount: number
 everyMonth: boolean
 addMonth: number
 addYear: string
 addDays: number
}

const isDayOffType = (type?: { name?: string }) => (type?.name || '').toLowerCase().replace(/[^a-z]/g, '').startsWith('dayoff')

const getActiveBusinessCenter = () => {
 if (typeof window === 'undefined') return '001'
 return localStorage.getItem('hsb_active_bc') || '001'
}

const createEmptyForm = (): FormState => {
 const now = new Date()
 return {
   epfNo: '',
   addCode: '',
   businessCenter: getActiveBusinessCenter(),
   addAmount: 0,
   everyMonth: false,
   addMonth: now.getMonth() + 1,
   addYear: String(now.getFullYear()),
   addDays: 0
 }
}

const rowKey = (row: TransactionAddition) => `${row.epfNo}|${row.addCode}|${row.addMonth}|${row.addYear}`

export default function EmployeeAdditions() {
 const [rows, setRows] = useState<TransactionAddition[]>([])
 const [employees, setEmployees] = useState<Employee[]>([])
 const [types, setTypes] = useState<any[]>([])
 const [q, setQ] = useState('')
 const [open, setOpen] = useState(false)
 const [editingKey, setEditingKey] = useState<string | null>(null)
 const [deleteKey, setDeleteKey] = useState<string | null>(null)
 const [form, setForm] = useState<FormState>(createEmptyForm())
 const [errors, setErrors] = useState<{ epfNo?: string; addCode?: string }>({})

 useEffect(() => {
   refresh()
   listEmployees().then(setEmployees)
   listAdditionTypes().then(setTypes)
 }, [])

 function refresh() {
   listTransactionAdditions().then(setRows)
 }

 function handleAdd() {
   setForm(createEmptyForm())
   setEditingKey(null)
   setOpen(true)
 }

 function handleEdit(id: string) {
   const row = rows.find(item => rowKey(item) === id)
   if (!row) return
   setForm({
     epfNo: row.epfNo,
     addCode: row.addCode,
     businessCenter: row.businessCenter || getActiveBusinessCenter(),
     addAmount: Number(row.addAmount || 0),
     everyMonth: row.everyMonth === true || row.everyMonth === 'Y' || row.everyMonth === 'y',
     addMonth: Number(row.addMonth || 1),
     addYear: row.addYear || String(new Date().getFullYear()),
     addDays: Number(row.addDays || 0)
   })
   setEditingKey(id)
   setOpen(true)
 }

 function validate() {
   const next: { epfNo?: string; addCode?: string } = {}
   if (!String(form.epfNo || '').trim()) next.epfNo = 'Employee is required'
   if (!String(form.addCode || '').trim()) next.addCode = 'Addition type is required'
   setErrors(next)
   return Object.keys(next).length === 0
 }

 async function handleSave() {
   if (!validate()) {
     toast.error('Please complete the required fields')
     return
   }

   const payload: TransactionAddition = {
     epfNo: form.epfNo,
     addCode: form.addCode,
     businessCenter: form.businessCenter || getActiveBusinessCenter(),
     addAmount: Number(form.addAmount || 0),
     everyMonth: form.everyMonth ? 'Y' : 'N',
     addMonth: Number(form.addMonth || 1),
     addYear: form.addYear,
     addDays: isDayOffType(types.find((t: any) => t.code === form.addCode)) ? Number(form.addDays || 0) : null
   }

   const employee = employees.find(e => e.epfNo === form.epfNo)
   const employeeName = employee ? `${employee.firstName} ${employee.lastName || ''}`.trim() : form.epfNo
   const additionType = types.find((t: any) => t.code === form.addCode)
   const additionName = additionType ? `${form.addCode} - ${additionType.name}` : form.addCode

   try {
     if (editingKey) {
       const target = rows.find(item => rowKey(item) === editingKey)
       if (!target) return
       await updateTransactionAddition(target.epfNo, target.addCode, target.addMonth, target.addYear, payload)
       await logAuditAction({
         action: 'UPDATE',
         module: 'TRANSACTION_ADDITION',
         entityId: `${form.epfNo}|${form.addCode}`,
         details: `Transaction Addition updated for ${employeeName} (EPF: ${form.epfNo}). Type: ${additionName}. Amount: LKR ${Number(form.addAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}. Period: ${String(form.addMonth).padStart(2, '0')}/${form.addYear}. BC: ${payload.businessCenter}.`
       })
       toast.success('Addition updated')
     } else {
       await createTransactionAddition(payload)
       await logAuditAction({
         action: 'CREATE',
         module: 'TRANSACTION_ADDITION',
         entityId: `${form.epfNo}|${form.addCode}`,
         details: `Transaction Addition created for ${employeeName} (EPF: ${form.epfNo}). Type: ${additionName}. Amount: LKR ${Number(form.addAmount).toLocaleString('en-LK', { minimumFractionDigits: 2 })}. Period: ${String(form.addMonth).padStart(2, '0')}/${form.addYear}. BC: ${payload.businessCenter}.`
       })
       toast.success('Addition added')
     }
     setOpen(false)
     refresh()
   } catch (error) {
     console.error('Save addition failed', error)
     toast.error('Save failed')
   }
 }

 function handleDeleteConfirm() {
   if (!deleteKey) return
   const row = rows.find(item => rowKey(item) === deleteKey)
   if (!row) {
     setDeleteKey(null)
     return
   }

   const employee = employeeMap.get(row.epfNo)
   const employeeName = employee ? `${employee.firstName} ${employee.lastName || ''}`.trim() : row.epfNo
   const additionType = additionTypeMap.get(row.addCode)
   const additionName = additionType ? `${row.addCode} - ${additionType.name}` : row.addCode

   removeTransactionAddition(row.epfNo, row.addCode, row.addMonth, row.addYear).then(() => {
     logAuditAction({
       action: 'DELETE',
       module: 'TRANSACTION_ADDITION',
       entityId: `${row.epfNo}|${row.addCode}`,
       details: `Transaction Addition deleted for ${employeeName} (EPF: ${row.epfNo}). Type: ${additionName}. Period: ${String(row.addMonth).padStart(2, '0')}/${row.addYear}. BC: ${row.businessCenter || '—'}.`
     }).catch(() => {})
     setDeleteKey(null)
     refresh()
     toast.success('Addition deleted')
   }).catch(() => {
     toast.error('Failed to delete addition — please try again')
   })
 }

 const selectedType = types.find((t: any) => t.code === form.addCode)
 const selectedIsDayOff = isDayOffType(selectedType)
 const selectedRate = Number(selectedType?.value || 0)

 const employeeMap = useMemo(() => new Map(employees.map(emp => [emp.epfNo, emp])), [employees])
 const additionTypeMap = useMemo(() => new Map(types.map(type => [type.code, type])), [types])

 const filteredRows = useMemo(() => {
   const normalized = q.trim().toLowerCase()
   if (!normalized) return rows

   return rows.filter(row => {
     const employee = employeeMap.get(row.epfNo)
     const employeeName = employee ? `${employee.firstName} ${employee.lastName || ''}`.trim() : ''
     const additionType = additionTypeMap.get(row.addCode)?.name || row.addCode
     const searchText = `${employeeName} ${row.epfNo} ${additionType} ${row.addCode}`.toLowerCase()
     return searchText.includes(normalized)
   })
 }, [rows, employeeMap, additionTypeMap, q])

 const tableData = filteredRows.map(row => {
   const employee = employeeMap.get(row.epfNo)
   const employeeName = employee ? `${employee.firstName} ${employee.lastName || ''}`.trim() : 'Unknown'
   const additionType = additionTypeMap.get(row.addCode)
   const additionName = (additionType?.name || row.addCode) + (isDayOffType(additionType) && row.addDays ? ` (${row.addDays} day${row.addDays === 1 ? '' : 's'})` : '')
   const everyMonthBadge = row.everyMonth === true || row.everyMonth === 'Y' || row.everyMonth === 'y' ? (
     <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-emerald-700">
       Every Month
     </span>
   ) : (
     <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
       One-off
     </span>
   )

   return {
     id: rowKey(row),
     employee: employeeName,
     epfNo: row.epfNo,
     additionType: additionName,
     amount: Number(row.addAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
     period: `${String(row.addMonth).padStart(2, '0')}/${row.addYear}`,
     businessCenter: row.businessCenter || '—',
     everyMonth: everyMonthBadge
   }
 })

 
  useEffect(() => {
    const handleBc = () => {
      if (typeof refresh === 'function') refresh();
      if (typeof loadData === 'function') loadData();
      if (typeof fetchEmployees === 'function') fetchEmployees();
      if (typeof listEmployees === 'function' && typeof setEmployees === 'function') {
        listEmployees().then(setEmployees).catch(() => {});
      }
    };
    window.addEventListener('hsb_bc_change', handleBc);
    window.addEventListener('storage', handleBc);
    return () => {
      window.removeEventListener('hsb_bc_change', handleBc);
      window.removeEventListener('storage', handleBc);
    };
  }, []);

  return (
   <div>
     <div className="mb-4 flex items-center justify-between gap-3">
       <h2 className="text-xl font-semibold text-slate-800">Transaction Additions</h2>
       <div className="flex items-center gap-2">
         <SearchInput value={q} onChange={setQ} placeholder="Search by employee name or EPF No..." />
         <button className="rounded-md bg-[#2F6F5E] px-3 py-1.5 text-sm font-medium text-white" onClick={handleAdd}>
           Add Addition
         </button>
       </div>
     </div>

     <div className="overflow-hidden rounded-xl bg-white shadow-flat">
       <DataTable
         columns={[
           { key: 'employee', label: 'Employee' },
           { key: 'epfNo', label: 'EPF No', className: 'mono-numeric' },
           { key: 'additionType', label: 'Addition Type' },
           { key: 'amount', label: 'Amount', className: 'mono-numeric text-right' },
           { key: 'period', label: 'Period', className: 'mono-numeric' },
           { key: 'businessCenter', label: 'Business Center' },
           { key: 'everyMonth', label: 'Every Month' },
           { key: 'id', label: 'Actions' }
         ]}
         data={tableData}
         onEdit={handleEdit}
         onDelete={setDeleteKey}
       />
     </div>

     <Modal title={editingKey ? 'Edit Addition' : 'Add Addition'} open={open} onClose={() => setOpen(false)}>
       <div className="min-h-0 flex flex-col">
         <div className="flex-1 overflow-y-auto px-1 py-1 space-y-4 smooth-scroll overscroll-contain">
         <div className="space-y-2">
           <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Employee</label>
           <SearchableEmployeeSelect employees={employees} value={form.epfNo || undefined} onChange={(epf) => { setForm(prev => ({ ...prev, epfNo: epf || '' })); if (errors.epfNo) setErrors(prev => ({ ...prev, epfNo: undefined })) }} />
           {errors.epfNo && <p className="mt-1 text-xs text-red-500">{errors.epfNo}</p>}
         </div>

         <div className="space-y-2">
           <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Addition Type</label>
           <select
             value={form.addCode}
             onChange={e => {
               const code = e.target.value
               const type = types.find((t: any) => t.code === code)
               const rate = Number(type?.value || 0)
               // Amount comes from the addition master; Day Off is days x the master rate
               setForm(prev => isDayOffType(type)
                 ? { ...prev, addCode: code, addDays: prev.addDays || 1, addAmount: Math.round((prev.addDays || 1) * rate * 100) / 100 }
                 : { ...prev, addCode: code, addDays: 0, addAmount: rate || prev.addAmount })
               if (errors.addCode) setErrors(prev => ({ ...prev, addCode: undefined }))
             }}
             className={`w-full form-input ${errors.addCode ? 'border-red-300 ring-2 ring-red-100' : ''}`}
           >
             <option value="">Select addition type</option>
             {types.map(type => (
               <option key={type.code} value={type.code}>{type.code} - {type.name}</option>
             ))}
           </select>
           {errors.addCode && <p className="mt-1 text-xs text-red-500">{errors.addCode}</p>}
         </div>

         <div className="grid grid-cols-2 gap-3">
           {selectedIsDayOff && (
             <div className="space-y-2 col-span-2">
               <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">
                 Day Off Days <span className="normal-case text-slate-400 font-normal">(rate LKR {selectedRate.toLocaleString('en-US', { minimumFractionDigits: 2 })} per day from master)</span>
               </label>
               <NumericInput
                 step="0.5"
                 min="0"
                 max="31"
                 value={form.addDays}
                 onChange={e => {
                   const days = Math.min(Number(e.target.value || 0), 31)
                   setForm(prev => ({ ...prev, addDays: days, addAmount: Math.round(days * selectedRate * 100) / 100 }))
                 }}
                 className="w-full form-input mono-numeric"
               />
             </div>
           )}
           <div className="space-y-2">
              <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Amount (LKR)</label>
              <NumericInput
                step="0.01"
                min="0"
                max="9999999.99"
                placeholder="0.00"
                value={form.addAmount}
                readOnly={selectedIsDayOff}
                onChange={e => {
                  const val = Math.min(Number(e.target.value || 0), 9999999.99)
                  setForm(prev => ({ ...prev, addAmount: val }))
                }}
                className={`w-full form-input mono-numeric ${selectedIsDayOff ? 'bg-slate-100' : ''}`}
              />
           </div>

           <div className="space-y-2">
             <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Business Center</label>
             <input
               value={form.businessCenter}
               readOnly
               className="w-full form-input bg-slate-100 text-slate-700"
             />
           </div>

           <div className="space-y-2">
             <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Month</label>
             <select
               value={form.addMonth}
               onChange={e => setForm(prev => ({ ...prev, addMonth: Number(e.target.value) }))}
               className="w-full form-input"
             >
               {Array.from({ length: 12 }, (_, index) => (
                 <option key={index + 1} value={index + 1}>{String(index + 1).padStart(2, '0')}</option>
               ))}
             </select>
           </div>

           <div className="space-y-2">
             <label className="block text-xs font-medium uppercase tracking-wide text-slate-600">Year</label>
             <select
               value={form.addYear}
               onChange={e => setForm(prev => ({ ...prev, addYear: e.target.value }))}
               className="w-full form-input"
             >
               {Array.from({ length: 5 }, (_, index) => {
                 const year = String(new Date().getFullYear() - 1 + index)
                 return <option key={year} value={year}>{year}</option>
               })}
             </select>
           </div>
         </div>

         <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
           <span className="text-sm font-medium text-slate-700">Every Month</span>
           <input
             type="checkbox"
             checked={form.everyMonth}
             onChange={e => setForm(prev => ({ ...prev, everyMonth: e.target.checked }))}
             className="h-4 w-4"
           />
         </div>

         </div>
         <div className="flex justify-end gap-3 px-1 pt-4 mt-3 border-t bg-gray-50 rounded-b-lg shrink-0">
           <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm" onClick={() => setOpen(false)}>
             Cancel
           </button>
           <button type="button" className="rounded-md bg-[#2F6F5E] px-3 py-1.5 text-sm text-white" onClick={handleSave}>
             Save
           </button>
         </div>
       </div>
     </Modal>

     <ConfirmDialog
       open={!!deleteKey}
       title="Delete Addition"
       message="Are you sure you want to delete this addition record?"
       onConfirm={handleDeleteConfirm}
       onCancel={() => setDeleteKey(null)}
     />
   </div>
 )
}
