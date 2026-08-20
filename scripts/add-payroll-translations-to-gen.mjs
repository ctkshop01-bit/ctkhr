import fs from 'fs';

const extra = JSON.parse(fs.readFileSync('scripts/payroll-extra-translations.json', 'utf8'));

let genScript = fs.readFileSync('scripts/generate-full-i18n.mjs', 'utf8');

const linesToAdd = [];
linesToAdd.push('\n// 13. EXTRA PAYROLL DETAILED KEYS');
for (const [k, v] of Object.entries(extra)) {
  const zhStr = JSON.stringify(v.zh);
  const thStr = JSON.stringify(v.th);
  linesToAdd.push(`add(${JSON.stringify(k)}, ${zhStr}, ${thStr});`);
}

// Also add domain line item type names and statuses
const domainItems = {
  "admin.payroll.lineType.BASE_SALARY": { zh: "基本工资 (BASE_SALARY)", th: "เงินเดือนพื้นฐาน (BASE_SALARY)" },
  "admin.payroll.lineType.OVERTIME_PAY": { zh: "加班费 (OVERTIME_PAY)", th: "ค่าล่วงเวลา (OVERTIME_PAY)" },
  "admin.payroll.lineType.UNUSED_LEAVE_ALLOWANCE": { zh: "未休假折现 (UNUSED_LEAVE_ALLOWANCE)", th: "เงินชดเชยวันลาพักร้อน (UNUSED_LEAVE_ALLOWANCE)" },
  "admin.payroll.lineType.ATTENDANCE_ALLOWANCE": { zh: "全勤奖金 (ATTENDANCE_ALLOWANCE)", th: "เบี้ยขยัน (ATTENDANCE_ALLOWANCE)" },
  "admin.payroll.lineType.OTHER_ALLOWANCE": { zh: "其他津贴/奖金 (OTHER_ALLOWANCE)", th: "เบี้ยเลี้ยง/โบนัสอื่นๆ (OTHER_ALLOWANCE)" },
  "admin.payroll.lineType.LATE_DEDUCTION": { zh: "迟到扣款 (LATE_DEDUCTION)", th: "หักเงินมาสาย (LATE_DEDUCTION)" },
  "admin.payroll.lineType.EARLY_LEAVE_DEDUCTION": { zh: "早退扣款 (EARLY_LEAVE_DEDUCTION)", th: "หักเงินออกก่อนเวลา (EARLY_LEAVE_DEDUCTION)" },
  "admin.payroll.lineType.TEMPORARY_LEAVE_DEDUCTION": { zh: "临时缺勤扣款 (TEMPORARY_LEAVE_DEDUCTION)", th: "หักเงินขาดงานชั่วคราว (TEMPORARY_LEAVE_DEDUCTION)" },
  "admin.payroll.lineType.UNPAID_LEAVE_DEDUCTION": { zh: "无薪假扣款 (UNPAID_LEAVE_DEDUCTION)", th: "หักเงินลากิจไม่รับค่าจ้าง (UNPAID_LEAVE_DEDUCTION)" },
  "admin.payroll.lineType.ABSENCE_DEDUCTION": { zh: "旷工扣款 (ABSENCE_DEDUCTION)", th: "หักเงินขาดงาน (ABSENCE_DEDUCTION)" },
  "admin.payroll.lineType.SOCIAL_SECURITY_EMPLOYEE": { zh: "泰国社保代扣 (SOCIAL_SECURITY_EMPLOYEE)", th: "หักประกันสังคมพนักงาน (SOCIAL_SECURITY_EMPLOYEE)" },
  "admin.payroll.lineType.PERSONAL_INCOME_TAX_WITHHOLDING": { zh: "个人所得税代扣 (PERSONAL_INCOME_TAX_WITHHOLDING)", th: "หักภาษี ณ ที่จ่าย (PERSONAL_INCOME_TAX_WITHHOLDING)" },
  "admin.payroll.lineType.TAX_ADJUSTMENT": { zh: "个税补退调整 (TAX_ADJUSTMENT)", th: "ปรับปรุงคืน/เพิ่มภาษี (TAX_ADJUSTMENT)" },
  "admin.payroll.lineType.OTHER_DEDUCTION": { zh: "其他扣款 (OTHER_DEDUCTION)", th: "รายการหักอื่นๆ (OTHER_DEDUCTION)" },

  // Status badges
  "admin.payroll.status.DRAFT": { zh: "草稿 (DRAFT)", th: "ฉบับร่าง (DRAFT)" },
  "admin.payroll.status.CALCULATED": { zh: "已核算 (CALCULATED)", th: "คำนวณแล้ว (CALCULATED)" },
  "admin.payroll.status.REVIEWED": { zh: "已复核 (REVIEWED)", th: "ตรวจสอบแล้ว (REVIEWED)" },
  "admin.payroll.status.APPROVED": { zh: "已审批 (APPROVED)", th: "อนุมัติแล้ว (APPROVED)" },
  "admin.payroll.status.LOCKED": { zh: "已封盘 (LOCKED)", th: "ปิดงวดแล้ว (LOCKED)" },
  "admin.payroll.status.PAID": { zh: "已发放 (PAID)", th: "จ่ายเงินแล้ว (PAID)" },
};

for (const [k, v] of Object.entries(domainItems)) {
  const zhStr = JSON.stringify(v.zh);
  const thStr = JSON.stringify(v.th);
  linesToAdd.push(`add(${JSON.stringify(k)}, ${zhStr}, ${thStr});`);
}

const insertionPoint = "const outKeys = Object.keys(zh).sort();";
if (genScript.includes(insertionPoint)) {
  genScript = genScript.replace(insertionPoint, linesToAdd.join('\n') + '\n\n' + insertionPoint);
  fs.writeFileSync('scripts/generate-full-i18n.mjs', genScript, 'utf8');
  console.log(`Successfully added ${linesToAdd.length} lines to scripts/generate-full-i18n.mjs!`);
} else {
  console.error("Could not find insertion point in generate-full-i18n.mjs");
}
