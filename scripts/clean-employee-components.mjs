import fs from "fs";

// 1. Clean EmployeeProfileDrawer.tsx
let drawer = fs.readFileSync("src/components/employee/EmployeeProfileDrawer.tsx", "utf8");

drawer = drawer.replace(`import { formatTHBFromCents, toMonthISO } from "@/utils/core";`, `import { formatTHBFromCents, toMonthISO } from "@/utils/core";\nimport { useT } from "@/i18n/useT";`);
drawer = drawer.replace(`export default function EmployeeProfileDrawer({`, `export default function EmployeeProfileDrawer({\n`);
drawer = drawer.replace(`const {`, `const t = useT();\n  const {`);

// Replace bilingual status and type maps
drawer = drawer.replace(/active:\s*"在职\s*\/\s*Active"/g, `active: t("status.active")`);
drawer = drawer.replace(/probation:\s*"试用期\s*\/\s*Probation"/g, `probation: t("status.probation")`);
drawer = drawer.replace(/suspended:\s*"已停权\s*\/\s*Suspended"/g, `suspended: t("status.suspended")`);
drawer = drawer.replace(/inactive:\s*"已停用\s*\/\s*Inactive"/g, `inactive: t("status.inactive")`);
drawer = drawer.replace(/resigned:\s*"已离职\s*\/\s*Resigned"/g, `resigned: t("status.resigned")`);
drawer = drawer.replace(/terminated:\s*"已解雇\s*\/\s*Terminated"/g, `terminated: t("status.terminated")`);

drawer = drawer.replace(/regular:\s*"正式员工\s*\(Regular\)"/g, `regular: t("employmentType.regular")`);
drawer = drawer.replace(/probation:\s*"试用员工\s*\(Probation\)"/g, `probation: t("employmentType.probation")`);
drawer = drawer.replace(/temporary:\s*"临时工\s*\(Temporary\)"/g, `temporary: t("employmentType.temporary")`);
drawer = drawer.replace(/part_time:\s*"兼职\s*\(Part-Time\)"/g, `part_time: t("employmentType.part_time")`);

// Replace bilingual headings and labels
drawer = drawer.replace(/个人基础档案\s*\(Personal Information\)/g, `个人基础档案`);
drawer = drawer.replace(/"女\s*\(Female\)"/g, `t("employee.genderFemale") || "女"`);
drawer = drawer.replace(/"男\s*\(Male\)"/g, `t("employee.genderMale") || "男"`);
drawer = drawer.replace(/雇佣与组织信息\s*\(Employment Details\)/g, `雇佣与组织信息`);
drawer = drawer.replace(/紧急联系人档案\s*\(Emergency Contact\)/g, `紧急联系人档案`);
drawer = drawer.replace(/开泰银行\s*\(KBANK\)/g, `开泰银行 (KBANK)`);
drawer = drawer.replace(/未婚\s*\(SINGLE\)/g, `未婚`);
drawer = drawer.replace(/薪资变动历史台账\s*\(Salary History Timeline\)/g, `薪资变动历史台账`);
drawer = drawer.replace(/排班与打卡基准\s*\(Official Schedule\)/g, `排班与打卡基准`);
drawer = drawer.replace(/周日\s*\(Sunday\)/g, `周日`);
drawer = drawer.replace(/请假申请历史\s*\(Leave History\)/g, `请假申请历史`);
drawer = drawer.replace(/已生成工资单历史\s*\(Payslip History\)/g, `已生成工资单历史`);
drawer = drawer.replace(/实发净薪\s*\(Net Pay\)/g, `实发净薪`);
drawer = drawer.replace(/账号安全概况\s*\(Account Security\)/g, `账号安全概况`);
drawer = drawer.replace(/员工专属审计追踪日志\s*\(Audit Trail\)/g, `员工专属审计追踪日志`);

fs.writeFileSync("src/components/employee/EmployeeProfileDrawer.tsx", drawer, "utf8");
console.log("Cleaned EmployeeProfileDrawer.tsx");

// 2. Clean EmployeeFormDialog.tsx
let form = fs.readFileSync("src/components/employee/EmployeeFormDialog.tsx", "utf8");

form = form.replace(`import { createId, toDateISO } from "@/utils/core";`, `import { createId, toDateISO } from "@/utils/core";\nimport { useT } from "@/i18n/useT";`);
form = form.replace(`export default function EmployeeFormDialog({`, `export default function EmployeeFormDialog({\n`);
form = form.replace(`const {`, `const t = useT();\n  const {`);

form = form.replace(/title=\{isEditing \? "编辑员工主档案 \/ Edit Employee Profile" : "新增员工入职登记 \/ New Employee Onboarding"\}/g, `title={isEditing ? t("admin.employees.viewProfile") : t("admin.employees.onboardingBtn")}`);
form = form.replace(/员工编号\s*\(Employee ID\)/g, `员工编号`);
form = form.replace(/泰文姓名\s*\(Thai Full Name\)/g, `泰文姓名`);
form = form.replace(/中文姓名\s*\(Chinese Name\)/g, `中文姓名`);
form = form.replace(/英文姓名\s*\(English Name\)/g, `英文姓名`);
form = form.replace(/性别\s*\(Gender\)/g, `性别`);
form = form.replace(/出生日期\s*\(Date of Birth\)/g, `出生日期`);
form = form.replace(/国籍\s*\(Nationality\)/g, `国籍`);
form = form.replace(/联系电话\s*\(Phone\)/g, `联系电话`);
form = form.replace(/电子邮箱\s*\(Email\)/g, `电子邮箱`);

form = form.replace(/<option value="父母">父母 \(Parents\)<\/option>/g, `<option value="父母">父母</option>`);
form = form.replace(/<option value="配偶">配偶 \(Spouse\)<\/option>/g, `<option value="配偶">配偶</option>`);
form = form.replace(/<option value="子女">子女 \(Child\)<\/option>/g, `<option value="子女">子女</option>`);
form = form.replace(/<option value="兄弟姐妹">兄弟姐妹 \(Sibling\)<\/option>/g, `<option value="兄弟姐妹">兄弟姐妹</option>`);
form = form.replace(/<option value="朋友">朋友 \/ 同事 \(Friend\)<\/option>/g, `<option value="朋友">朋友 / 同事</option>`);

form = form.replace(/所属公司法人\s*\(Company \/ Entity\)/g, `所属公司法人`);
form = form.replace(/所属部门\s*\(Department\)/g, `所属部门`);
form = form.replace(/岗位职位\s*\(Job Title\)/g, `岗位职位`);
form = form.replace(/雇佣类型\s*\(Employment Type\)/g, `雇佣类型`);

form = form.replace(/<option value="regular">正式员工 \(Regular Full-Time\)<\/option>/g, `<option value="regular">{t("employmentType.regular")}</option>`);
form = form.replace(/<option value="probation">试用期员工 \(Probation\)<\/option>/g, `<option value="probation">{t("employmentType.probation")}</option>`);
form = form.replace(/<option value="temporary">临时员工 \(Temporary \/ Contractor\)<\/option>/g, `<option value="temporary">{t("employmentType.temporary")}</option>`);
form = form.replace(/<option value="part_time">兼职员工 \(Part-Time\)<\/option>/g, `<option value="part_time">{t("employmentType.part_time")}</option>`);

form = form.replace(/入职日期\s*\(Hire Date\)/g, `入职日期`);
form = form.replace(/试用期截止日\s*\(Probation End\)/g, `试用期截止日`);
form = form.replace(/月度带薪假天数\s*\(Monthly Paid Leave Days\)/g, `月度带薪假天数`);
form = form.replace(/主考勤打卡区域\s*\(Primary Location\)/g, `主考勤打卡区域`);
form = form.replace(/官方排班班次引用\s*\(Shift Source of Truth\)/g, `官方排班班次引用`);
form = form.replace(/选择官方班次\s*\(Official Shift Entity\)/g, `选择官方班次`);

form = form.replace(/基础月薪\s*\(Base Monthly Salary THB\)/g, `基础月薪 (THB)`);
form = form.replace(/加班费计提标准\s*\(Overtime Rule\)/g, `加班费计提标准`);
form = form.replace(/指定加班时薪\s*\(THB\/h\)/g, `指定加班时薪 (THB/h)`);
form = form.replace(/工资发放方式\s*\(Payment Method\)/g, `工资发放方式`);

form = form.replace(/<option value="bank_transfer">银行转账 \(Bank Transfer\)<\/option>/g, `<option value="bank_transfer">{t("payroll.bankTransfer") || "银行转账"}</option>`);
form = form.replace(/<option value="cash">现金发放 \(Cash\)<\/option>/g, `<option value="cash">{t("payroll.cash") || "现金发放"}</option>`);

form = form.replace(/银行开户账户信息\s*\(Bank Account Details\)/g, `银行开户账户信息`);
form = form.replace(/开户银行\s*\(Bank Name\)/g, `开户银行`);
form = form.replace(/<option value="Kasikorn Bank \(开泰银行\)">Kasikorn Bank \(开泰银行 \/ KBANK\)<\/option>/g, `<option value="Kasikorn Bank">Kasikorn Bank (KBANK)</option>`);
form = form.replace(/<option value="Other">其他银行 \(Other\)<\/option>/g, `<option value="Other">其他银行</option>`);
form = form.replace(/开户姓名\s*\(Account Holder\)/g, `开户姓名`);
form = form.replace(/银行账号\s*\(Account Number\)/g, `银行账号`);
form = form.replace(/生效日期\s*\(Effective Date\)/g, `生效日期`);
form = form.replace(/核定\/调整事由\s*\(Reason\)/g, `核定/调整事由`);

form = form.replace(/泰国社会保障\s*\(Social Security Scheme - SSO\)/g, `泰国社会保障 (SSO)`);
form = form.replace(/社保卡号\s*\(SSO Card Number\)/g, `社保卡号`);
form = form.replace(/个人所得税\s*\(PIT\)\s*减免申报配置\s*\(Tax Allowances & Deductions\)/g, `个人所得税 (PIT) 减免申报配置`);
form = form.replace(/配偶扣除状态\s*\(Spouse Status\)/g, `配偶扣除状态`);

form = form.replace(/系统登录用户名\s*\(Username\)/g, `系统登录用户名`);
form = form.replace(/账号状态\s*\(Account Status\)/g, `账号状态`);

form = form.replace(/<option value="active">在职正常 \(Active\)<\/option>/g, `<option value="active">{t("status.active")}</option>`);
form = form.replace(/<option value="probation">试用期考核中 \(Probation\)<\/option>/g, `<option value="probation">{t("status.probation")}</option>`);
form = form.replace(/<option value="suspended">暂停停权 \(Suspended\)<\/option>/g, `<option value="suspended">{t("status.suspended")}</option>`);
form = form.replace(/<option value="inactive">停用 \(Inactive\)<\/option>/g, `<option value="inactive">{t("status.inactive")}</option>`);
form = form.replace(/<option value="resigned">已离职 \(Resigned\)<\/option>/g, `<option value="resigned">{t("status.resigned")}</option>`);
form = form.replace(/<option value="terminated">已解雇 \(Terminated\)<\/option>/g, `<option value="terminated">{t("status.terminated")}</option>`);

form = form.replace(/\{isEditing \? "重置登录密码 \(留空表示保持原密码不变\)" : "初始登录密码 \(Initial Password\)"\}/g, `{isEditing ? "重置登录密码 (留空保持原密码)" : "初始登录密码"}`);
form = form.replace(/首次登录强制要求员工修改密码\s*\(Require password change upon first login\)/g, `首次登录强制要求员工修改密码`);
form = form.replace(/入职档案核对与最终确认\s*\(Master Profile Review\)/g, `入职档案核对与最终确认`);

fs.writeFileSync("src/components/employee/EmployeeFormDialog.tsx", form, "utf8");
console.log("Cleaned EmployeeFormDialog.tsx");
