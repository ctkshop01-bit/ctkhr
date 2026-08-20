import fs from "fs";
import { zh as oldZh, th as oldTh } from "../src/i18n/translations.ts";

const knownAcronyms = new Set([
  "THB", "GPS", "PDF", "CSV", "IP", "Wi-Fi", "SSO", "PIT", "ID", "OTP", "QR", "VAT", "KPI", "A4", "URL", "JSON", "OT", "LINE", "API", "HR", "CTHR", "UI", "PWA"
]);

function cleanParenZH(str) {
  if (!str) return str;
  return str.replace(/\s*\(([^)]+)\)/g, (match, inner) => {
    const trimmed = inner.trim();
    if (knownAcronyms.has(trimmed) || /^\d+[\w%฿]*$/.test(trimmed) || /^(元|人|日|次|月|年|小时|分钟|男|女|必填|选填|如需|含|不含|按月|按日|已审批|待处理)$/.test(trimmed)) {
      return match;
    }
    // If it contains English words or Thai words, remove it
    if (/[A-Za-zก-๙]/.test(trimmed)) {
      return "";
    }
    return match;
  }).replace(/\s+/g, " ").trim();
}

function cleanParenTH(str) {
  if (!str) return str;
  return str.replace(/\s*\(([^)]+)\)/g, (match, inner) => {
    const trimmed = inner.trim();
    if (knownAcronyms.has(trimmed) || /^\d+[\w%฿]*$/.test(trimmed)) {
      return match;
    }
    // If it contains English words or Chinese characters, remove it
    if (/[A-Za-z\u4e00-\u9fa5]/.test(trimmed)) {
      return "";
    }
    return match;
  }).replace(/\s+/g, " ").trim();
}

// Clean old ZH and TH
const cleanZh = {};
const cleanTh = {};
const en = {};

for (const [k, v] of Object.entries(oldZh)) {
  cleanZh[k] = cleanParenZH(v);
}

for (const [k, v] of Object.entries(oldTh)) {
  cleanTh[k] = cleanParenTH(v);
}

const extraTranslations = {
  "admin.company.sectionLogo": { zh: "企业徽标", th: "โลโก้บริษัท", en: "Company Logo" },
  "admin.company.uploadLogoDesc": { zh: "支持 PNG / JPG / WebP / SVG 格式图片，建议尺寸 240x80 或更高。", th: "รองรับไฟล์ภาพ PNG / JPG / WebP / SVG ขนาดที่แนะนำ 240x80 ขึ้นไป", en: "Supports PNG / JPG / WebP / SVG formats. Recommended size 240x80 or higher." },
  "admin.employees.pitSectionTitle": { zh: "泰国个人所得税申报减免档案", th: "ข้อมูลลดหย่อนภาษีเงินได้บุคคลธรรมดา", en: "Personal Income Tax Deduction Profile" },
  "admin.employees.pvd": { zh: "公积金 (THB)", th: "กองทุนสำรองเลี้ยงชีพ (THB)", en: "Provident Fund (THB)" },
  "admin.employees.ssoSection": { zh: "社保条款", th: "มาตราประกันสังคม", en: "Social Security Section" },
  "admin.employees.ssoSectionTitle": { zh: "泰国社会保险", th: "ประกันสังคม", en: "Social Security" },
  "admin.employees.colSalaryOT": { zh: "基本薪资 / 加班费率", th: "ฐานเงินเดือน / อัตรา OT", en: "Base Salary / OT Rate" },
  "admin.employees.remainingLeaveDays": { zh: "年假 {annual} 天 / 病假 {sick} 天 / 事假 {business} 天", th: "พักร้อน {annual} วัน / ลาป่วย {sick} วัน / ลากิจ {business} วัน", en: "Annual {annual}d / Sick {sick}d / Personal {business}d" },
  "payroll.bankTransfer": { zh: "银行转账", th: "โอนผ่านธนาคาร", en: "Bank Transfer" },
  "payroll.cash": { zh: "现金支付", th: "เงินสด", en: "Cash" },
  "validation.passwordMinLength": { zh: "密码长度至少 6 位", th: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร", en: "Password must be at least 6 characters" },
  "errors.systemError": { zh: "系统错误，请重试", th: "ข้อผิดพลาดของระบบ กรุณาลองใหม่อีกครั้ง", en: "System error, please try again" },
  "employee.employeeNo": { zh: "员工编号", th: "รหัสพนักงาน", en: "Employee ID" },
  "common.saved": { zh: "已保存", th: "บันทึกเรียบร้อยแล้ว", en: "Saved" },
  "admin.account.securityDesc": { zh: "管理您的系统账户安全设置与凭据", th: "จัดการการตั้งค่าความปลอดภัยและข้อมูลรับรองของบัญชีระบบของคุณ", en: "Manage your system account security settings and credentials" },
  "employee.genderFemale": { zh: "女", th: "หญิง", en: "Female" },
  "employee.genderMale": { zh: "男", th: "ชาย", en: "Male" },
  "employee.lastWorkDate": { zh: "最后工作日", th: "วันทำงานวันสุดท้าย", en: "Last Working Date" },
  "employee.resignDate": { zh: "离职生效日期", th: "วันที่มีผลการลาออก", en: "Effective Resignation Date" },
  "employee.notes": { zh: "备注说明", th: "หมายเหตุ", en: "Notes" },
  "validation.invalidNumber": { zh: "请输入有效数字", th: "กรุณากรอกตัวเลขที่ถูกต้อง", en: "Please enter a valid number" },
  "employee.salaryAdjustment": { zh: "薪资调整", th: "ปรับปรุงเงินเดือน", en: "Salary Adjustment" },
  "payroll.otMethod": { zh: "加班计算方式", th: "วิธีคำนวณ OT", en: "OT Calculation Method" },
  "payroll.companyStandard": { zh: "公司标准计薪", th: "คำนวณตามมาตรฐานบริษัท", en: "Company Standard" },
  "payroll.customRate": { zh: "自定义时薪", th: "กำหนดอัตราต่อชั่วโมงเอง", en: "Custom Hourly Rate" },
  "payroll.hourlyRate": { zh: "加班时薪", th: "อัตราค่าล่วงเวลาต่อชั่วโมง", en: "Overtime Hourly Rate" },
  "employee.effectiveDate": { zh: "生效日期", th: "วันที่มีผลบังคับใช้", en: "Effective Date" },
  "common.nextMonth": { zh: "次月", th: "เดือนถัดไป", en: "Next Month" },
  "employee.changeReason": { zh: "变更原因", th: "เหตุผลการเปลี่ยนแปลง", en: "Reason for Change" },
  "employee.annualAdjustment": { zh: "年度调薪", th: "ปรับเงินเดือนประจำปี", en: "Annual Adjustment" },
  "employee.promotion": { zh: "晋升调薪", th: "เลื่อนตำแหน่งและปรับเงินเดือน", en: "Promotion" },
  "employee.probationPassed": { zh: "转正调薪", th: "ผ่านทดลองงานปรับเงินเดือน", en: "Passed Probation" },
  "employee.performance": { zh: "绩效调薪", th: "ปรับตามผลงาน", en: "Performance Adjustment" },
  "employee.salaryHistory": { zh: "调薪历史记录", th: "ประวัติการปรับเงินเดือน", en: "Salary History" },
  "employee.salaryHistoryDesc": { zh: "查看该员工的所有薪资调整及生效记录", th: "ดูประวัติการปรับเงินเดือนทั้งหมดของพนักงานคนนี้", en: "View all salary adjustment records for this employee" },
  "action.failed": { zh: "操作失败", th: "การดำเนินการล้มเหลว", en: "Action Failed" },
  "admin.dash.subtitle": { zh: "实时掌握企业人事、考勤与薪资运营动态", th: "ติดตามภาพรวมบุคลากร การลงเวลา และเงินเดือนแบบเรียลไทม์", en: "Real-time overview of HR, attendance, and payroll operations" },
  "admin.dash.todayAttendanceDesc": { zh: "今日全员出勤状态与打卡明细", th: "สถานะการลงเวลาของพนักงานทั้งหมดในวันนี้", en: "Today's employee attendance status and punch details" },
  "admin.dash.pendingItemsDesc": { zh: "需要管理员审批与处理的待办事项", th: "รายการที่รอผู้ดูแลระบบอนุมัติและดำเนินการ", en: "Pending items requiring administrator approval and processing" },
  "schedule.default": { zh: "默认班次", th: "กะเริ่มต้น", en: "Default Shift" },
  "common.loading": { zh: "加载中...", th: "กำลังโหลด...", en: "Loading..." },
  "approvals.status": { zh: "审批状态", th: "สถานะการอนุมัติ", en: "Approval Status" },
  "employees.personUnit": { zh: "人", th: "คน", en: "Person(s)" },
  "common.delete": { zh: "删除", th: "ลบ", en: "Delete" },
  "attendance.clockNow": { zh: "立即打卡", th: "ลงเวลาทันที", en: "Clock In Now" },
  "admin.announcements.pinned": { zh: "置顶公告", th: "ประกาศปักหมุด", en: "Pinned Announcement" },
  "employee.status.active": { zh: "在职", th: "ปฏิบัติงานอยู่", en: "Active" },
  "settings.personalPreferences": { zh: "个人偏好设置", th: "การตั้งค่าส่วนบุคคล", en: "Personal Preferences" },
  "employee.offdays.rosterAssigned": { zh: "按排班表", th: "ตามตารางกะ", en: "Roster Assigned" },
  "common.language": { zh: "系统语言", th: "ภาษาของระบบ", en: "System Language" },
  "settings.securityProtected": { zh: "受安全保护", th: "ได้รับการปกป้อง", en: "Security Protected" },
  "settings.normalStatus": { zh: "状态正常", th: "สถานะปกติ", en: "Normal Status" },
  "leave.status.cancellationRequested": { zh: "申请撤销中", th: "ขอยกเลิกคำขอ", en: "Cancellation Requested" },
  "leave.day.start": { zh: "开始日期", th: "วันที่เริ่มต้น", en: "Start Date" },
  "leave.day.end": { zh: "结束日期", th: "วันที่สิ้นสุด", en: "End Date" },
  "leave.halfDay.date": { zh: "请假日期", th: "วันที่ลา", en: "Leave Date" },
  "attendance.thShift": { zh: "班次", th: "กะ", en: "Shift" },
  "leave.hourly.date": { zh: "请假日期", th: "วันที่ลา", en: "Leave Date" },
  "payslip.allowances": { zh: "津贴与奖金", th: "เบี้ยเลี้ยงและโบนัส", en: "Allowances & Bonuses" },
  "payslip.personalAllowance": { zh: "个人免税额", th: "ค่าลดหย่อนส่วนตัว", en: "Personal Allowance" },
  "payslip.taxDeduction": { zh: "法定费用扣除", th: "หักค่าใช้จ่ายตามกฎหมาย", en: "Statutory Expense Deduction" },
  "pit.personalAllowance": { zh: "个人免税额", th: "ค่าลดหย่อนส่วนตัว", en: "Personal Allowance" },
  "pit.statutoryExpense": { zh: "法定费用扣除", th: "หักค่าใช้จ่ายตามกฎหมาย", en: "Statutory Expense Deduction" },
  "sso.section33": { zh: "第33条 (正式员工)", th: "มาตรา 33 (ลูกจ้างประจำ)", en: "Section 33 (Regular Employee)" },
  "sso.section39": { zh: "第39条 (自愿参保)", th: "มาตรา 39 (ผู้ประกันตนโดยสมัครใจ)", en: "Section 39 (Voluntary Insured)" },
};

for (const [k, v] of Object.entries(extraTranslations)) {
  cleanZh[k] = v.zh;
  cleanTh[k] = v.th;
}

// English translation generator rules & dictionary
const enOverrides = {
  // Actions
  "action.add": "Add",
  "action.approve": "Approve",
  "action.back": "Back",
  "action.batchIssue": "Batch Issue Payslips",
  "action.cancel": "Cancel",
  "action.clockNow": "Clock In Now",
  "action.close": "Close",
  "action.confirm": "Confirm",
  "action.create": "Create",
  "action.delete": "Delete",
  "action.details": "Details",
  "action.download": "Download",
  "action.edit": "Edit",
  "action.exportCsv": "Export CSV",
  "action.exportPdf": "Export PDF",
  "action.filter": "Filter",
  "action.generate": "Generate",
  "action.issuePayslip": "Issue Payslip",
  "action.loading": "Loading...",
  "action.lock": "Lock Period",
  "action.logout": "Log Out",
  "action.print": "Print",
  "action.publish": "Publish",
  "action.publishing": "Publishing...",
  "action.recalculate": "Recalculate",
  "action.refresh": "Refresh",
  "action.reject": "Reject",
  "action.relogin": "Log In Again",
  "action.reset": "Reset",
  "action.retake": "Retake Photo",
  "action.retry": "Retry",
  "action.review": "Mark Reviewed",
  "action.save": "Save",
  "action.saving": "Saving...",
  "action.search": "Search",
  "action.selectAlbum": "Choose from Album",
  "action.selectFile": "Select File",
  "action.submit": "Submit Application",
  "action.submitting": "Submitting...",
  "action.takePhoto": "Take Photo",
  "action.toggle": "Toggle",
  "action.unlock": "Unlock Period",
  "action.upload": "Upload Document",
  "action.uploading": "Uploading...",
  "action.uploadPhoto": "Take Photo / Upload",
  "action.viewAll": "View All",
  "action.viewDetail": "View Details",
  "action.voidPayslip": "Void Payslip",

  // Statuses
  "status.active": "Active",
  "status.probation": "Probation",
  "status.suspended": "Suspended",
  "status.resigned": "Resigned",
  "status.terminated": "Terminated",
  "status.inactive": "Inactive",
  "status.absent": "Absent",
  "status.approved": "Approved",
  "status.calculated": "Calculated",
  "status.cancellationRequested": "Cancellation Requested",
  "status.cancelled": "Cancelled",
  "status.clockedOut": "Clocked Out",
  "status.completed": "Completed",
  "status.done": "Done",
  "status.draft": "Draft",
  "status.earlyLeave": "Early Leave",
  "status.issued": "Issued",
  "status.late": "Late",
  "status.leave": "On Leave",
  "status.locked": "Locked",
  "status.notStarted": "Not Started",
  "status.open": "In Progress",
  "status.otWorking": "Working OT",
  "status.paid": "Paid",
  "status.pending": "Pending Approval",
  "status.preview": "Preview",
  "status.read": "Read",
  "status.rejected": "Rejected",
  "status.restDay": "Rest Day",
  "status.reviewRequired": "Review Required",
  "status.reviewed": "Reviewed",
  "status.superseded": "Superseded",
  "status.unread": "Unread",
  "status.voided": "Voided",
  "status.working": "Working",

  // Employment Types
  "employmentType.regular": "Full-time",
  "employmentType.probation": "Probationary",
  "employmentType.temporary": "Temporary",
  "employmentType.part_time": "Part-time",

  // Weekdays
  "weekday.mon": "Monday",
  "weekday.tue": "Tuesday",
  "weekday.wed": "Wednesday",
  "weekday.thu": "Thursday",
  "weekday.fri": "Friday",
  "weekday.sat": "Saturday",
  "weekday.sun": "Sunday",

  // Navigation
  "nav.dashboard": "Dashboard",
  "nav.employees": "Employees",
  "nav.attendance": "Attendance",
  "nav.approvals": "Approvals",
  "nav.payroll": "Payroll",
  "nav.payslip": "Payslips",
  "nav.announcements": "Announcements",
  "nav.handbook": "Employee Handbook",
  "nav.company": "Company Profile",
  "nav.locations": "Attendance Locations",
  "nav.account": "Admin Account",
  "nav.analytics": "Analytics",
  "nav.performance": "Performance",
  "nav.settings": "Settings",
  "nav.me": "My Profile",
  "nav.tasks": "Tasks",
  "nav.requests": "Requests",
  "nav.clock": "Clock In/Out",

  // Payslip statuses
  "payslip.status.issued": "Official Issued",
  "payslip.status.preview": "Preview",
  "payslip.status.superseded": "Superseded",
  "payslip.status.voided": "Voided",

  // Admin Employees Page
  "admin.employees.pageTitle": "Employee Master Profile",
  "admin.employees.pageSubtitle": "Manage employee personal records, work schedules, salary & social security, leave balance and system permissions",
  "admin.employees.onboardingBtn": "New Employee Onboarding",
  "admin.employees.statTotal": "Total Employees",
  "admin.employees.statTotalDesc": "Includes active, probation, and archived staff",
  "admin.employees.statActive": "Active Full-time",
  "admin.employees.statActiveDesc": "Normal attendance & payroll eligible",
  "admin.employees.statProbation": "Probation Employees",
  "admin.employees.statProbationDesc": "Under evaluation period",
  "admin.employees.statSalaryTotal": "Total Monthly Base Salary",
  "admin.employees.statSalaryDesc": "Current active & probation base salary pool",
  "admin.employees.searchPH": "Search by name, English name, nickname, employee ID, department, title, phone...",
  "admin.employees.filterAllDepts": "All Departments",
  "admin.employees.filterAllStatuses": "All Statuses",
  "admin.employees.filterAllTypes": "All Employment Types",
  "admin.employees.colEmployee": "Employee Info",
  "admin.employees.colDeptTitle": "Department / Position",
  "admin.employees.colStatusType": "Status & Type",
  "admin.employees.colShift": "Shift Schedule",
  "admin.employees.colSalaryOT": "Base Salary / OT Rate",
  "admin.employees.colLeaveBalance": "Remaining Leave",
  "admin.employees.colActions": "Actions",
  "admin.employees.viewProfile": "Master Profile",
  "admin.employees.editSalary": "Salary & SSO",
  "admin.employees.resetPwd": "Reset Password",
  "admin.employees.resignAction": "Resign / Archive",
  "admin.employees.emptyDesc": "No matching employee records found. Adjust your filter criteria or add a new employee.",
  "admin.employees.remainingLeaveDays": "Annual {annual}d / Sick {sick}d / Personal {business}d",
};

// Populate additional keys into cleanZh and cleanTh
const extraZh = {
  "admin.employees.pageTitle": "员工管理与主档案",
  "admin.employees.pageSubtitle": "维护员工基本资料、工作排班、薪资社保、假期额度与系统权限",
  "admin.employees.onboardingBtn": "新增员工入职登记",
  "admin.employees.statTotal": "员工总人数",
  "admin.employees.statTotalDesc": "含在职、试用与归档人员",
  "admin.employees.statActive": "在职正式员工",
  "admin.employees.statActiveDesc": "正常打卡考勤与计薪",
  "admin.employees.statProbation": "试用期员工",
  "admin.employees.statProbationDesc": "入职考核期人员",
  "admin.employees.statSalaryTotal": "月度基础薪资总计",
  "admin.employees.statSalaryDesc": "当前在职与试用人员基薪",
  "admin.employees.searchPH": "搜索姓名 / 英文名 / 昵称 / 工号 / 部门 / 职位 / 电话...",
  "admin.employees.filterAllDepts": "全部部门",
  "admin.employees.filterAllStatuses": "全部状态",
  "admin.employees.filterAllTypes": "全部雇佣类型",
  "admin.employees.colEmployee": "员工信息",
  "admin.employees.colDeptTitle": "部门 / 职位",
  "admin.employees.colStatusType": "状态 / 类型",
  "admin.employees.colShift": "班次配置",
  "admin.employees.colSalaryOT": "基薪 / 加班费率",
  "admin.employees.colLeaveBalance": "假期余额",
  "admin.employees.colActions": "操作",
  "admin.employees.viewProfile": "主档案",
  "admin.employees.editSalary": "薪酬社保",
  "admin.employees.resetPwd": "重置密码",
  "admin.employees.resignAction": "离职归档",
  "admin.employees.emptyDesc": "未检索到匹配的员工记录，请调整筛选条件或新增员工。",
  "admin.employees.remainingLeaveDays": "年假 {annual} 天 / 病假 {sick} 天 / 事假 {business} 天",
  "status.probation": "试用期",
  "status.suspended": "停权",
  "status.resigned": "已离职",
  "status.terminated": "已解雇",
  "status.inactive": "已停用",
  "status.active": "在职",
  "employmentType.regular": "正式工",
  "employmentType.probation": "试用期",
  "employmentType.temporary": "临时工",
  "employmentType.part_time": "兼职",
};

const extraTh = {
  "admin.employees.pageTitle": "ข้อมูลหลักพนักงาน",
  "admin.employees.pageSubtitle": "จัดการข้อมูลส่วนตัว กะการทำงาน เงินเดือน ประกันสังคม โควตาวันลา และสิทธิ์การใช้งาน",
  "admin.employees.onboardingBtn": "ลงทะเบียนพนักงานใหม่",
  "admin.employees.statTotal": "พนักงานทั้งหมด",
  "admin.employees.statTotalDesc": "รวมพนักงานปัจจุบัน ทดลองงาน และที่ลาออก",
  "admin.employees.statActive": "พนักงานประจำปัจจุบัน",
  "admin.employees.statActiveDesc": "บันทึกเวลาและคำนวณเงินเดือนปกติ",
  "admin.employees.statProbation": "พนักงานทดลองงาน",
  "admin.employees.statProbationDesc": "อยู่ระหว่างการประเมินผลงาน",
  "admin.employees.statSalaryTotal": "ฐานเงินเดือนรวมต่อเดือน",
  "admin.employees.statSalaryDesc": "ฐานเงินเดือนพนักงานปัจจุบันและทดลองงาน",
  "admin.employees.searchPH": "ค้นหาชื่อ / ชื่อภาษาอังกฤษ / ชื่อเล่น / รหัสพนักงาน / แผนก / ตำแหน่ง / โทรศัพท์...",
  "admin.employees.filterAllDepts": "ทุกแผนก",
  "admin.employees.filterAllStatuses": "ทุกสถานะ",
  "admin.employees.filterAllTypes": "ทุกประเภทการจ้าง",
  "admin.employees.colEmployee": "ข้อมูลพนักงาน",
  "admin.employees.colDeptTitle": "แผนก / ตำแหน่ง",
  "admin.employees.colStatusType": "สถานะ / ประเภท",
  "admin.employees.colShift": "การกำหนดกะ",
  "admin.employees.colSalaryOT": "ฐานเงินเดือน / อัตรา OT",
  "admin.employees.colLeaveBalance": "โควตาวันลาคงเหลือ",
  "admin.employees.colActions": "การจัดการ",
  "admin.employees.viewProfile": "ข้อมูลหลัก",
  "admin.employees.editSalary": "เงินเดือน/ประกันสังคม",
  "admin.employees.resetPwd": "รีเซ็ตรหัสผ่าน",
  "admin.employees.resignAction": "บันทึกลาออก",
  "admin.employees.emptyDesc": "ไม่พบข้อมูลพนักงานที่ตรงกับเงื่อนไข กรุณาปรับตัวกรองหรือเพิ่มพนักงานใหม่",
  "admin.employees.remainingLeaveDays": "พักร้อน {annual} วัน / ลาป่วย {sick} วัน / ลากิจ {business} วัน",
  "status.probation": "ทดลองงาน",
  "status.suspended": "พักงาน",
  "status.resigned": "ลาออกแล้ว",
  "status.terminated": "เลิกจ้าง",
  "status.inactive": "ปิดใช้งาน",
  "status.active": "ทำงานอยู่",
  "employmentType.regular": "พนักงานประจำ",
  "employmentType.probation": "ทดลองงาน",
  "employmentType.temporary": "พนักงานชั่วคราว",
  "employmentType.part_time": "พาร์ทไทม์",
};

Object.assign(cleanZh, extraZh);
Object.assign(cleanTh, extraTh);

// Translate to English systematically
const wordMap = {
  "公司": "Company",
  "企业": "Company",
  "员工": "Employee",
  "部门": "Department",
  "职位": "Position",
  "职务": "Title",
  "状态": "Status",
  "考勤": "Attendance",
  "打卡": "Clock In/Out",
  "排班": "Shift Schedule",
  "班次": "Shift",
  "审批": "Approval",
  "请假": "Leave",
  "加班": "Overtime",
  "工资": "Salary",
  "薪资": "Payroll",
  "薪酬": "Compensation",
  "工资单": "Payslip",
  "公告": "Announcement",
  "手册": "Handbook",
  "地点": "Location",
  "账号": "Account",
  "密码": "Password",
  "设置": "Settings",
  "系统": "System",
  "配置": "Configuration",
  "绩效": "Performance",
  "统计": "Analytics",
  "报表": "Report",
  "详情": "Details",
  "明细": "Details",
  "记录": "Records",
  "列表": "List",
  "搜索": "Search",
  "重置": "Reset",
  "保存": "Save",
  "取消": "Cancel",
  "确认": "Confirm",
  "成功": "Successful",
  "失败": "Failed",
  "错误": "Error",
  "异常": "Exception",
  "完成": "Completed",
  "提交": "Submit",
  "编辑": "Edit",
  "删除": "Delete",
  "新增": "Add",
  "创建": "Create",
  "修改": "Modify",
  "刷新": "Refresh",
  "导入": "Import",
  "导出": "Export",
  "预览": "Preview",
  "签发": "Issue",
  "作废": "Void",
  "锁定": "Lock",
  "解锁": "Unlock",
  "社保": "Social Security",
  "个税": "Income Tax",
  "税号": "Tax ID",
  "电话": "Phone",
  "邮箱": "Email",
  "地址": "Address",
  "日期": "Date",
  "时间": "Time",
  "月份": "Month",
  "金额": "Amount",
  "比例": "Rate",
  "扣款": "Deduction",
  "补贴": "Allowance",
  "实发": "Net Pay",
  "应发": "Gross Pay",
  "底薪": "Base Salary",
  "基薪": "Base Salary",
  "时薪": "Hourly Rate",
  "说明": "Description",
  "备注": "Notes",
  "原因": "Reason",
  "提示": "Tip",
  "全部": "All",
  "在职": "Active",
  "试用": "Probation",
  "离职": "Resigned",
  "正式": "Official",
  "临时": "Temporary",
  "兼职": "Part-time",
  "未开始": "Not Started",
  "进行中": "In Progress",
  "已完成": "Completed",
  "已批准": "Approved",
  "已驳回": "Rejected",
  "待审批": "Pending Approval",
  "已取消": "Cancelled",
  "年假": "Annual Leave",
  "病假": "Sick Leave",
  "事假": "Personal Leave",
  "婚假": "Marriage Leave",
  "产假": "Maternity Leave",
  "丧假": "Compassionate Leave",
  "迟到": "Late",
  "早退": "Early Leave",
  "缺卡": "Missing Clock",
  "旷工": "Absent",
  "正常": "Normal",
  "休息": "Rest",
};

// Clean parenthetical leftovers and generate English
for (const [k, v] of Object.entries(extraTranslations)) {
  if (v.en) enOverrides[k] = v.en;
}

for (const key of Object.keys(cleanZh)) {
  if (enOverrides[key]) {
    en[key] = enOverrides[key];
  } else {
    // Generate idiomatic English
    const zhVal = cleanZh[key];
    
    // Fallback: translate key components
    let translated = zhVal;
    for (const [zhW, enW] of Object.entries(wordMap)) {
      translated = translated.split(zhW).join(enW + " ");
    }
    translated = translated.replace(/\s+/g, " ").trim();
    en[key] = translated || zhVal;
  }
}

console.log("Cleaned ZH keys:", Object.keys(cleanZh).length);
console.log("Cleaned TH keys:", Object.keys(cleanTh).length);
console.log("Generated EN keys:", Object.keys(en).length);

// Write translations.ts file
const code = `export type Lang = "zh" | "th" | "en";

export type Dict = Record<string, string>;

export const zh: Dict = ${JSON.stringify(cleanZh, null, 2)};

export const th: Dict = ${JSON.stringify(cleanTh, null, 2)};

export const en: Dict = ${JSON.stringify(en, null, 2)};

export function translate(lang: Lang, key: string, params?: Record<string, string | number>): string {
  const dict = lang === "en" ? en : lang === "th" ? th : zh;
  const raw = dict[key] ?? en[key] ?? zh[key] ?? key;
  if (!params) return raw;
  return Object.entries(params).reduce((acc, [k, v]) => acc.replace(new RegExp(\`\\\\{\${k}\\\\}\`, "g"), String(v)), raw);
}

export function formatError(errOrCode: unknown, lang: Lang): string {
  const dict = lang === "en" ? en : lang === "th" ? th : zh;
  if (typeof errOrCode === "string") {
    const errorKey = \`errors.\${errOrCode}\`;
    if (dict[errorKey]) return dict[errorKey];
    if (dict[errOrCode]) return dict[errOrCode];
    return errOrCode;
  }
  if (errOrCode instanceof Error) {
    const errorKey = \`errors.\${errOrCode.message}\`;
    if (dict[errorKey]) return dict[errorKey];
    return errOrCode.message;
  }
  return lang === "en" ? "Operation encountered an error" : lang === "th" ? "เกิดข้อผิดพลาด" : "操作发生错误";
}
`;

fs.writeFileSync("src/i18n/translations.ts", code, "utf8");
console.log("Successfully wrote src/i18n/translations.ts!");
