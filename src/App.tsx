import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import RequireAuth from "@/components/auth/RequireAuth";
import ErrorBoundary from "@/components/common/ErrorBoundary";
import VersionSyncManager from "@/components/common/VersionSyncManager";
import { useAuthStore } from "@/stores/authStore";
import { useT } from "@/i18n/useT";
import Login from "@/pages/Login";
import EmployeeLayout from "@/pages/employee/EmployeeLayout";
import EmployeeDashboard from "@/pages/employee/Dashboard";
import EmployeeClock from "@/pages/employee/Clock";
import EmployeeRequests from "@/pages/employee/Requests";
import EmployeeAttendance from "@/pages/employee/Attendance";
import EmployeePayroll from "@/pages/employee/Payroll";
import EmployeeAnnouncements from "@/pages/employee/Announcements";
import EmployeeHandbook from "@/pages/employee/Handbook";
import EmployeeMe from "@/pages/employee/Me";
import EmployeeTasks from "@/pages/employee/Tasks";
import EmployeeNotifications from "@/pages/employee/Notifications";
import EmployeePerformance from "@/pages/employee/Performance";
import EmployeePayslipPage from "@/pages/employee/Payslip";
import PrintPayslip from "@/pages/PrintPayslip";
import AdminLayout from "@/pages/admin/AdminLayout";
import AdminDashboard from "@/pages/admin/Dashboard";
import AdminEmployees from "@/pages/admin/Employees";
import AdminAttendanceLocations from "@/pages/admin/AttendanceLocations";
import AdminApprovals from "@/pages/admin/Approvals";
import AdminPayroll from "@/pages/admin/Payroll";
import AdminAnnouncements from "@/pages/admin/Announcements";
import AdminHandbook from "@/pages/admin/Handbook";
import AdminAnalytics from "@/pages/admin/Analytics";
import AdminAccount from "@/pages/admin/AdminAccount";
import AdminManagement from "@/pages/admin/AdminManagement";
import AdminCompanyProfile from "@/pages/admin/CompanyProfile";
import ApprovalSettings from "@/pages/admin/ApprovalSettings";
import PerformanceSettings from "@/pages/admin/PerformanceSettings";
import PerformanceDashboard from "@/pages/admin/PerformanceDashboard";
import AuditLog from "@/pages/admin/AuditLog";

function IndexRedirect() {
  const { token, role } = useAuthStore();
  if (!token) return <Navigate to="/login" replace />;
  return <Navigate to={["owner", "admin", "accountant"].includes(role ?? "") ? "/admin" : "/app"} replace />;
}

function NotFound() {
  const t = useT();
  return (
    <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center px-4 text-center">
      <div>
        <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("app.notFound.title")}</div>
        <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t("app.notFound.desc")}</div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VersionSyncManager />
      <Router>
        <Routes>
          <Route path="/" element={<IndexRedirect />} />
          <Route path="/login" element={<Login />} />

          {/* Employee Portal */}
          <Route element={<RequireAuth role="employee" />}>
            <Route path="/app" element={<EmployeeLayout />}>
              <Route index element={<EmployeeDashboard />} />
              <Route path="clock" element={<EmployeeClock />} />
              <Route path="requests" element={<EmployeeRequests />} />
              <Route path="attendance" element={<EmployeeAttendance />} />
              <Route path="payroll" element={<EmployeePayroll />} />
              <Route path="payslip" element={<EmployeePayslipPage />} />
              <Route path="announcements" element={<EmployeeAnnouncements />} />
              <Route path="handbook" element={<EmployeeHandbook />} />
              <Route path="me" element={<EmployeeMe />} />
              <Route path="notifications" element={<EmployeeNotifications />} />
              <Route path="tasks" element={<EmployeeTasks />} />
              <Route path="performance" element={<EmployeePerformance />} />
            </Route>
          </Route>

          {/* Admin & Accountant Portal */}
          <Route element={<RequireAuth allowedRoles={["owner", "admin", "accountant"]} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboard />} />
              <Route path="payroll" element={<AdminPayroll />} />
              <Route path="employees" element={<AdminEmployees />} />

              {/* Admin & Owner Only Routes */}
              <Route element={<RequireAuth allowedRoles={["owner", "admin"]} />}>
                <Route path="locations" element={<AdminAttendanceLocations />} />
                <Route path="approvals" element={<AdminApprovals />} />
                <Route path="leave" element={<AdminApprovals />} />
                <Route path="announcements" element={<AdminAnnouncements />} />
                <Route path="handbook" element={<AdminHandbook />} />
                <Route path="admin-account" element={<AdminAccount />} />
                <Route path="settings" element={<AdminAccount />} />
                <Route path="settings/company" element={<AdminCompanyProfile />} />
                <Route path="company" element={<AdminCompanyProfile />} />
                <Route path="approval-settings" element={<ApprovalSettings />} />
                <Route path="performance-settings" element={<PerformanceSettings />} />
                <Route path="performance-dashboard" element={<PerformanceDashboard />} />
                <Route path="analytics" element={<AdminAnalytics />} />
              </Route>

              {/* Owner Only Routes */}
              <Route element={<RequireAuth role="owner" />}>
                <Route path="admin-management" element={<AdminManagement />} />
                <Route path="audit-log" element={<AuditLog />} />
              </Route>
            </Route>
          </Route>

          {/* Dedicated Standalone Printable Payslip Route */}
          <Route path="/print/payslip/:id" element={<PrintPayslip />} />
          <Route path="/print/payslip" element={<PrintPayslip />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Router>
    </ErrorBoundary>
  );
}
