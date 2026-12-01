import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from '../components/Layout/Layout'
import Login from '../pages/Login'
import Dashboard from '../pages/Dashboard'
import EmployeesList from '../pages/Employees/EmployeesList'
import AttendancePage from '../pages/Attendance/Attendance'
import BusinessCentersPage from '../pages/masters/BusinessCenters'
import SectionsPage from '../pages/masters/Sections'
import AdditionsPage from '../pages/masters/Additions'
import DeductionsPage from '../pages/masters/Deductions'
import CustomersPage from '../pages/masters/Customers'
import BCardsPage from '../pages/masters/BCardsPage'

// Transaction pages
import EmployeeAdditions from '../pages/Additions/EmployeeAdditions'
import EmployeeDeductions from '../pages/Deductions/EmployeeDeductions'
import DeductionTransactionsPage from '../pages/Deductions/DeductionTransactionsPage'
import LeavesPage from '../pages/Leave/Leaves'
import LoansPage from '../pages/Loans/LoansPage'
import ReportsPage from '../pages/Reports/ReportsPage'
import EmployeeHistoryPage from '../pages/Reports/EmployeeHistoryPage'
import EmployeePaySheetsPage from '../pages/Reports/EmployeePaySheetsPage'
import AttendanceReportPage from '../pages/Reports/AttendanceReportPage'
import AttendanceTotalPage from '../pages/Reports/AttendanceTotalPage'
import SalaryAdvanceTotalPage from '../pages/Reports/SalaryAdvanceTotalPage'
import SalaryAdvanceReportPage from '../pages/Reports/SalaryAdvanceReportPage'
import LoanReportPage from '../pages/Reports/LoanReportPage'
import TelephoneDeductReportPage from '../pages/Reports/TelephoneDeductReportPage'
import EpfCFormPage from '../pages/Reports/EpfCFormPage'
import EtfFormIIPage from '../pages/Reports/EtfFormIIPage'
import EpfEReturnPage from '../pages/Reports/EpfEReturnPage'
import AdvanceRequestSheetPage from '../pages/Reports/AdvanceRequestSheetPage'
import SalarySheetPage from '../pages/Reports/SalarySheetPage'
import SalarySheetTotalPage from '../pages/Reports/SalarySheetTotalPage'
import SalaryBankListPage from '../pages/Reports/SalaryBankListPage'
import BankWisePaymentPage from '../pages/Reports/BankWisePaymentPage'
import AttendanceEmployeeReportPage from '../pages/Reports/AttendanceEmployeeReportPage'
import UniformReportPage from '../pages/Reports/UniformReportPage'
import AuditLogPage from '../pages/Audit/AuditLogPage'
import AdminControlPage from '../pages/Admin/AdminControlPage'
import MonthlyBreakdown from '../pages/Process/MonthlyBreakdown'
import PlantTransfersPage from '../pages/Process/PlantTransfers'
import { getCurrentUser, canViewModule, AdminPermissions } from '../utils/permissions'

type ModKey = keyof AdminPermissions['modules']

// ─── Route Guards ─────────────────────────────────────────────────────────────

/** Must be logged in and not blocked */
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const isAuthenticated = typeof window !== 'undefined' && !!localStorage.getItem('hsb_auth_token')
  const user = typeof window !== 'undefined' ? getCurrentUser() : null
  return isAuthenticated && user && !user.isBlocked ? <>{children}</> : <Navigate to="/login" replace />
}

/** Module-level access guard — redirects to dashboard if the module is hidden for this user */
const ModuleRoute = ({
  children,
  mod,
}: {
  children: React.ReactNode
  mod: ModKey
}) => {
  const user = getCurrentUser()
  // SUPERADMIN always has access
  if (['SUPERADMIN', 'SUPER_ADMIN'].includes(user.role)) return <>{children}</>
  // Must be able to view the site AND the specific module
  if (!user.canViewSite || !canViewModule(mod)) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

/** SUPERADMIN-only route */
const SuperAdminRoute = ({ children }: { children: React.ReactNode }) => {
  const role = typeof window !== 'undefined' ? localStorage.getItem('hsb_user_role') : null
  return role?.toUpperCase() === 'SUPERADMIN' ? <>{children}</> : <Navigate to="/" replace />
}

// ─── Router ───────────────────────────────────────────────────────────────────

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        {/* Dashboard — always accessible */}
        <Route index element={<Dashboard />} />

        {/* ── Transaction Data ── */}
        <Route path="employees"          element={<ModuleRoute mod="employees">    <EmployeesList />       </ModuleRoute>} />
        <Route path="attendance"         element={<ModuleRoute mod="attendance">   <AttendancePage />      </ModuleRoute>} />
        <Route path="employee-additions" element={<ModuleRoute mod="additions">    <EmployeeAdditions />   </ModuleRoute>} />
        <Route path="employee-deductions"element={<ModuleRoute mod="deductions">   <EmployeeDeductions />  </ModuleRoute>} />
        <Route path="deduction-transactions" element={<ModuleRoute mod="deductions"><DeductionTransactionsPage /></ModuleRoute>} />
        <Route path="leaves"             element={<ModuleRoute mod="leaves">       <LeavesPage />          </ModuleRoute>} />
        <Route path="loans"              element={<ModuleRoute mod="loans">        <LoansPage />           </ModuleRoute>} />
        <Route path="plant-transfers"    element={<ModuleRoute mod="plantTransfers"><PlantTransfersPage /> </ModuleRoute>} />

        {/* ── Process ── */}
        <Route path="monthly-breakdown"  element={<ModuleRoute mod="process">      <MonthlyBreakdown />    </ModuleRoute>} />

        {/* ── Reports ── */}
        <Route path="reports"            element={<ModuleRoute mod="reports">      <ReportsPage />         </ModuleRoute>} />
        <Route path="employee-history"   element={<ModuleRoute mod="payAdvice">    <EmployeeHistoryPage /> </ModuleRoute>} />
        <Route path="reports/employee-pay-sheets" element={<ModuleRoute mod="payAdvice"><EmployeePaySheetsPage /></ModuleRoute>} />
        <Route path="reports/attendance" element={<ModuleRoute mod="reports">      <AttendanceReportPage /></ModuleRoute>} />
        <Route path="reports/attendance-employee" element={<ModuleRoute mod="reports"><AttendanceEmployeeReportPage /></ModuleRoute>} />
        <Route path="reports/attendance-total" element={<ModuleRoute mod="reports"><AttendanceTotalPage /></ModuleRoute>} />
        <Route path="reports/salary-advance-total" element={<ModuleRoute mod="reports"><SalaryAdvanceTotalPage /></ModuleRoute>} />
        <Route path="reports/salary-advance"       element={<ModuleRoute mod="reports"><SalaryAdvanceReportPage /></ModuleRoute>} />
        <Route path="reports/loan"       element={<ModuleRoute mod="reports">      <LoanReportPage />      </ModuleRoute>} />
        <Route path="reports/telephone-deduct" element={<ModuleRoute mod="reports"><TelephoneDeductReportPage /></ModuleRoute>} />
        <Route path="reports/advance-request-sheet" element={<ModuleRoute mod="reports"><AdvanceRequestSheetPage /></ModuleRoute>} />
        <Route path="reports/salary-sheet" element={<ModuleRoute mod="reports"><SalarySheetPage /></ModuleRoute>} />
        <Route path="reports/salary-sheet-total" element={<ModuleRoute mod="reports"><SalarySheetTotalPage /></ModuleRoute>} />
        <Route path="reports/salary-bank-list" element={<ModuleRoute mod="reports"><SalaryBankListPage /></ModuleRoute>} />
        <Route path="reports/advance-bank-list" element={<ModuleRoute mod="reports"><SalaryBankListPage key="advance" kind="advance" /></ModuleRoute>} />
        <Route path="reports/bank-wise-payment" element={<ModuleRoute mod="reports"><BankWisePaymentPage /></ModuleRoute>} />
        <Route path="reports/uniform" element={<ModuleRoute mod="reports"><UniformReportPage /></ModuleRoute>} />
        <Route path="reports/epf-c-form" element={<ModuleRoute mod="reports">      <EpfCFormPage />        </ModuleRoute>} />
        <Route path="reports/etf-form-ii" element={<ModuleRoute mod="reports">      <EtfFormIIPage />       </ModuleRoute>} />
        <Route path="reports/epf-e-return" element={<ModuleRoute mod="reports">     <EpfEReturnPage />      </ModuleRoute>} />
        <Route path="audit-logs"         element={<ModuleRoute mod="audit">        <AuditLogPage />        </ModuleRoute>} />

        {/* ── Master Data ── */}
        <Route path="business-centers"   element={<ModuleRoute mod="masterBCenters">  <BusinessCentersPage /> </ModuleRoute>} />
        <Route path="sections"           element={<ModuleRoute mod="masterSections">  <SectionsPage />        </ModuleRoute>} />
        <Route path="bcards"             element={<ModuleRoute mod="masterSections">  <BCardsPage />          </ModuleRoute>} />
        <Route path="additions"          element={<ModuleRoute mod="masterAdditions"> <AdditionsPage />       </ModuleRoute>} />
        <Route path="deductions"         element={<ModuleRoute mod="masterDeductions"><DeductionsPage />      </ModuleRoute>} />
        <Route path="customers"          element={<ModuleRoute mod="masterCustomers"> <CustomersPage />       </ModuleRoute>} />

        {/* ── Superadmin Only ── */}
        <Route
          path="admin-control"
          element={
            <SuperAdminRoute>
              <AdminControlPage />
            </SuperAdminRoute>
          }
        />
      </Route>
    </Routes>
  )
}
