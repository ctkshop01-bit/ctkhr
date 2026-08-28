import { useState, useMemo } from "react";
import {
  Plus,
  Search,
  Users,
  UserCheck,
  UserPlus,
  DollarSign,
  Briefcase,
  Edit3,
  KeyRound,
  Eye,
} from "lucide-react";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import Select from "@/components/ui/Select";
import Badge from "@/components/ui/Badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Table, Th, Tr, Td } from "@/components/ui/Table";
import { useDbStore } from "@/stores/dbStore";
import { formatTHBFromCents, toMonthISO } from "@/utils/core";
import { useT } from "@/i18n/useT";
import type { PublicUser, EmploymentType, UserStatus } from "@/types/domain";

import EmployeeFormDialog from "@/components/employee/EmployeeFormDialog";
import EmployeeProfileDrawer from "@/components/employee/EmployeeProfileDrawer";
import EmployeeSalaryModal from "@/components/employee/EmployeeSalaryModal";
import EmployeePasswordResetModal from "@/components/employee/EmployeePasswordResetModal";
import EmployeeResignModal from "@/components/employee/EmployeeResignModal";

export default function AdminEmployees() {
  const db = useDbStore();
  const { users, leaveBalances, shiftSchedules, companyShiftConfig, loadSharedSnapshot } = db;
  const t = useT();

  const monthISO = toMonthISO(new Date());

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Modals & Drawers state
  const [formOpen, setFormOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [salaryModalOpen, setSalaryModalOpen] = useState(false);
  const [salaryUserId, setSalaryUserId] = useState<string | null>(null);

  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [pwdUserId, setPwdUserId] = useState<string | null>(null);

  const [resignModalOpen, setResignModalOpen] = useState(false);
  const [resignUserId, setResignUserId] = useState<string | null>(null);

  const selectedUser = useMemo(() => (selectedUserId ? users.find(u => u.id === selectedUserId) || null : null), [users, selectedUserId]);
  const editingUser = useMemo(() => (editingUserId ? users.find(u => u.id === editingUserId) || null : null), [users, editingUserId]);
  const salaryUser = useMemo(() => (salaryUserId ? users.find(u => u.id === salaryUserId) || null : null), [users, salaryUserId]);
  const pwdUser = useMemo(() => (pwdUserId ? users.find(u => u.id === pwdUserId) || null : null), [users, pwdUserId]);
  const resignUser = useMemo(() => (resignUserId ? users.find(u => u.id === resignUserId) || null : null), [users, resignUserId]);

  // All non-admin employees list
  const employeeUsers = useMemo(() => {
    return users.filter(u => u.role === "employee");
  }, [users]);

  // Unique departments for filter dropdown
  const departments = useMemo(() => {
    const set = new Set<string>();
    employeeUsers.forEach(u => {
      if (u.department) set.add(u.department);
    });
    return Array.from(set).sort();
  }, [employeeUsers]);

  // Filtered employee list
  const filteredList = useMemo(() => {
    return employeeUsers.filter(u => {
      // Keyword search
      if (searchTerm.trim()) {
        const kw = searchTerm.trim().toLowerCase();
        const matches = [
          u.username,
          u.name,
          u.nameTh || "",
          u.nameZh || "",
          u.nameEn || "",
          u.nickname || "",
          u.employeeNo || "",
          u.department || "",
          u.title || "",
          u.phone || "",
        ].some(field => field.toLowerCase().includes(kw));

        if (!matches) return false;
      }

      // Department filter
      if (departmentFilter !== "ALL" && u.department !== departmentFilter) {
        return false;
      }

      // Status filter
      if (statusFilter !== "ALL") {
        if (statusFilter === "active" && u.status !== "active") return false;
        if (statusFilter === "probation" && u.status !== "probation") return false;
        if (statusFilter === "resigned" && u.status !== "resigned" && u.status !== "terminated") return false;
        if (statusFilter === "inactive" && u.status !== "inactive" && u.status !== "suspended") return false;
      }

      // Employment Type filter
      if (typeFilter !== "ALL" && u.employmentType !== typeFilter) {
        return false;
      }

      return true;
    });
  }, [employeeUsers, searchTerm, departmentFilter, statusFilter, typeFilter]);

  // Overall metrics
  const totalEmployees = employeeUsers.length;
  const activeEmployees = employeeUsers.filter(u => u.status === "active").length;
  const probationEmployees = employeeUsers.filter(u => u.status === "probation" || u.employmentType === "probation").length;
  const totalMonthlyBaseSalaryCents = employeeUsers
    .filter(u => u.status === "active" || u.status === "probation")
    .reduce((sum, u) => sum + (u.baseSalaryCents || 0), 0);

  // Status badge config
  const getStatusBadge = (status: UserStatus) => {
    switch (status) {
      case "active":
        return <Badge tone="good">{t("status.active")}</Badge>;
      case "probation":
        return <Badge tone="warn">{t("status.probation")}</Badge>;
      case "suspended":
        return <Badge tone="danger">{t("status.suspended")}</Badge>;
      case "resigned":
        return <Badge tone="neutral">{t("status.resigned")}</Badge>;
      case "terminated":
        return <Badge tone="danger">{t("status.terminated")}</Badge>;
      case "inactive":
      default:
        return <Badge tone="neutral">{t("status.inactive")}</Badge>;
    }
  };

  const getEmploymentTypeBadge = (type?: EmploymentType) => {
    switch (type) {
      case "probation":
        return (
          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded">
            {t("employmentType.probation")}
          </span>
        );
      case "temporary":
        return (
          <span className="text-[11px] font-medium text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/40 px-1.5 py-0.5 rounded">
            {t("employmentType.temporary")}
          </span>
        );
      case "part_time":
        return (
          <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-1.5 py-0.5 rounded">
            {t("employmentType.part_time")}
          </span>
        );
      case "regular":
      default:
        return (
          <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 rounded">
            {t("employmentType.regular")}
          </span>
        );
    }
  };

  const openViewProfile = (u: PublicUser) => {
    setSelectedUserId(u.id);
    setDrawerOpen(true);
  };

  const openEditDialog = (u: PublicUser) => {
    setEditingUserId(u.id);
    setFormOpen(true);
  };

  const openSalaryDialog = (u: PublicUser) => {
    setSalaryUserId(u.id);
    setSalaryModalOpen(true);
  };

  const openPasswordDialog = (u: PublicUser) => {
    setPwdUserId(u.id);
    setPwdModalOpen(true);
  };

  const openResignDialog = (u: PublicUser) => {
    setResignUserId(u.id);
    setResignModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header with Title and Add Employee Button */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t("admin.employees.pageTitle")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("admin.employees.pageSubtitle")}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingUserId(null);
            setFormOpen(true);
          }}
          className="shadow-sm"
        >
          <Plus className="h-4 w-4" />
          {t("admin.employees.onboardingBtn")}
        </Button>
      </div>

      {/* KPI Stats Overview Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t("admin.employees.statTotal")}
            </span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {totalEmployees}
          </div>
          <span className="mt-1 text-xs text-slate-500">{t("admin.employees.statTotalDesc")}</span>
        </Card>

        <Card className="p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t("admin.employees.statActive")}
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {activeEmployees}
          </div>
          <span className="mt-1 text-xs text-slate-500">{t("admin.employees.statActiveDesc")}</span>
        </Card>

        <Card className="p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t("admin.employees.statProbation")}
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <UserPlus className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {probationEmployees}
          </div>
          <span className="mt-1 text-xs text-slate-500">{t("admin.employees.statProbationDesc")}</span>
        </Card>

        <Card className="p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              {t("admin.employees.statSalaryTotal")}
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatTHBFromCents(totalMonthlyBaseSalaryCents)}
          </div>
          <span className="mt-1 text-xs text-slate-500">{t("admin.employees.statSalaryDesc")}</span>
        </Card>
      </div>

      {/* Main Employee Table Card */}
      <Card className="shadow-2xs">
        <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-blue-600" />
                {t("admin.employees.colEmployee")}
              </CardTitle>
              <CardDescription className="text-xs">
                {t("admin.employees.pageSubtitle")}
              </CardDescription>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder={t("admin.employees.searchPH")}
                className="pl-9 text-xs"
              />
            </div>

            <Select
              value={departmentFilter}
              onChange={e => setDepartmentFilter(e.target.value)}
              className="text-xs"
            >
              <option value="ALL">{t("admin.employees.filterAllDepts")}</option>
              {departments.map(dept => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </Select>

            <Select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="text-xs"
            >
              <option value="ALL">{t("admin.employees.filterAllStatuses")}</option>
              <option value="active">{t("status.active")}</option>
              <option value="probation">{t("status.probation")}</option>
              <option value="resigned">{t("status.resigned")}</option>
              <option value="inactive">{t("status.inactive")}</option>
            </Select>

            <Select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value)}
              className="text-xs"
            >
              <option value="ALL">{t("admin.employees.filterAllTypes")}</option>
              <option value="regular">{t("employmentType.regular")}</option>
              <option value="probation">{t("employmentType.probation")}</option>
              <option value="temporary">{t("employmentType.temporary")}</option>
              <option value="part_time">{t("employmentType.part_time")}</option>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="pt-0 p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr>
                  <Th className="pl-5">{t("admin.employees.colEmployee")}</Th>
                  <Th>{t("admin.employees.colDeptTitle")}</Th>
                  <Th>{t("admin.employees.colStatusType")}</Th>
                  <Th>{t("admin.employees.colShift")}</Th>
                  <Th className="text-right">{t("admin.employees.colSalaryOT")}</Th>
                  <Th className="text-right">{t("admin.employees.colLeaveBalance")}</Th>
                  <Th className="text-right pr-5">{t("admin.employees.colActions")}</Th>
                </tr>
              </thead>
              <tbody>
                {filteredList.length > 0 ? (
                  filteredList.map(u => {
                    const currentLeaveBalance = leaveBalances.find(b => b.userId === u.id && b.month === monthISO);
                    const shift = (shiftSchedules || []).find(s => s.userId === u.id);
                    const defaultShift = companyShiftConfig?.enabled !== false ? companyShiftConfig?.defaultShift : null;
                    const effectiveShiftName = shift ? shift.shiftName : defaultShift ? defaultShift.shiftName : t("schedule.default");
                    const effectiveShiftHours = shift
                      ? `${shift.startTimeHM}-${shift.endTimeHM}`
                      : defaultShift
                      ? `${defaultShift.startTimeHM}-${defaultShift.endTimeHM}`
                      : "08:00-17:00";

                    return (
                      <Tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        {/* Employee Identity */}
                        <Td className="pl-5">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => openViewProfile(u)}
                              className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-blue-600 dark:text-blue-400 font-bold text-xs flex items-center justify-center flex-shrink-0 hover:ring-2 hover:ring-blue-500 transition-all overflow-hidden"
                            >
                              {u.photoUrl ? (
                                <img src={u.photoUrl} alt={u.name} className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                              ) : (
                                <span>{(u.name || u.username).slice(0, 2).toUpperCase()}</span>
                              )}
                            </button>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openViewProfile(u)}
                                  className="font-bold text-slate-900 dark:text-slate-100 text-sm hover:text-blue-600 dark:hover:text-blue-400 transition-colors text-left truncate max-w-[140px]"
                                >
                                  {u.nameTh || u.name}
                                </button>
                                {u.nickname && (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ({u.nickname})
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                                <span>{u.employeeNo || `EMP-${u.id.slice(-4)}`}</span>
                                <span>•</span>
                                <span>@{u.username}</span>
                              </div>
                            </div>
                          </div>
                        </Td>

                        {/* Department & Title */}
                        <Td>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {u.department || "—"}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {u.title || "—"}
                          </div>
                        </Td>

                        {/* Type & Status */}
                        <Td>
                          <div className="flex flex-col gap-1 items-start">
                            {getStatusBadge(u.status)}
                            {getEmploymentTypeBadge(u.employmentType)}
                          </div>
                        </Td>

                        {/* Shift */}
                        <Td>
                          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                            {effectiveShiftName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {effectiveShiftHours}
                          </div>
                        </Td>

                        {/* Base Salary */}
                        <Td className="text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums text-xs">
                          {formatTHBFromCents(u.baseSalaryCents)}
                        </Td>

                        {/* Leave Balance */}
                        <Td className="text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {currentLeaveBalance?.closingBalanceDays ?? u.monthlyPaidLeaveDays ?? 4}
                        </Td>

                        {/* Fast Action Buttons */}
                        <Td className="text-right pr-5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => openViewProfile(u)}
                              title={t("admin.employees.viewProfile")}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">{t("admin.employees.viewProfile")}</span>
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => openEditDialog(u)}
                              title={t("action.edit")}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => openSalaryDialog(u)}
                              title={t("admin.employees.editSalary")}
                            >
                              <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>

                            <Button
                              variant="secondary"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => openPasswordDialog(u)}
                              title={t("admin.employees.resetPwd")}
                            >
                              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                            </Button>
                          </div>
                        </Td>
                      </Tr>
                    );
                  })
                ) : (
                  <Tr>
                    <Td colSpan={7} className="text-center py-12 text-slate-400">
                      {t("admin.employees.emptyDesc")}
                    </Td>
                  </Tr>
                )}
              </tbody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 1. Onboarding & Edit Master Profile Form Dialog */}
      <EmployeeFormDialog
        open={formOpen}
        editingUser={editingUser}
        onClose={() => {
          setFormOpen(false);
          setEditingUserId(null);
        }}
        onSuccess={async () => {
          await loadSharedSnapshot();
        }}
      />

      {/* 2. 360° Employee Master Profile Drawer */}
      <EmployeeProfileDrawer
        open={drawerOpen}
        user={selectedUser}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedUserId(null);
        }}
        onEdit={u => {
          setDrawerOpen(false);
          openEditDialog(u);
        }}
        onAdjustSalary={u => {
          openSalaryDialog(u);
        }}
        onResetPassword={u => {
          openPasswordDialog(u);
        }}
        onResign={u => {
          openResignDialog(u);
        }}
      />

      {/* 3. Dedicated Salary Adjustment Modal */}
      <EmployeeSalaryModal
        open={salaryModalOpen}
        user={salaryUser}
        onClose={() => {
          setSalaryModalOpen(false);
          setSalaryUserId(null);
        }}
        onSuccess={async () => {
          await loadSharedSnapshot();
        }}
      />

      {/* 4. Dedicated Password Reset Modal */}
      <EmployeePasswordResetModal
        open={pwdModalOpen}
        user={pwdUser}
        onClose={() => {
          setPwdModalOpen(false);
          setPwdUserId(null);
        }}
        onSuccess={async () => {
          await loadSharedSnapshot();
        }}
      />

      {/* 5. Dedicated Resignation / Offboarding Modal */}
      <EmployeeResignModal
        open={resignModalOpen}
        user={resignUser}
        onClose={() => {
          setResignModalOpen(false);
          setResignUserId(null);
        }}
        onSuccess={async () => {
          await loadSharedSnapshot();
        }}
      />
    </div>
  );
}
