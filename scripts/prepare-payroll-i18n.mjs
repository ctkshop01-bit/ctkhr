import fs from "fs";

const newPayrollTranslations = {
  // Payroll Header & Actions
  "admin.payroll.title": {
    zh: "薪资计算引擎",
    th: "เครื่องมือคำนวณเงินเดือน",
  },
  "admin.payroll.desc": {
    zh: "基于排班、考勤、已审批加班 (50฿/h)、请假扣款、泰国社保 (SSO 5%) 与手工细项生成可审计工资条",
    th: "คำนวณเงินเดือนจากกะเวลา เข้างาน ล่วงหน้าที่อนุมัติ (50฿/ชม.) หักลา ประกันสังคม (SSO 5%) และรายการปรับปรุง",
  },
  "admin.payroll.versionBadge": {
    zh: "版本 V{version}",
    th: "เวอร์ชัน V{version}",
  },
  "admin.payroll.ssoBtn": {
    zh: "泰国社保 (SSO)",
    th: "ประกันสังคม (SSO)",
  },
  "admin.payroll.pitBtn": {
    zh: "个人所得税 (PIT)",
    th: "ภาษีเงินได้บุคคล (PIT)",
  },
  "admin.payroll.policyBtn": {
    zh: "扣款与加班策略",
    th: "นโยบายการหักและล่วงเวลา",
  },
  "admin.payroll.generate": {
    zh: "生成工资",
    th: "สร้างรายการเงินเดือน",
  },
  "admin.payroll.recalculate": {
    zh: "重新核算 (Recalculate)",
    th: "คำนวณใหม่ (Recalculate)",
  },
  "admin.payroll.markReview": {
    zh: "标记复核 (Review)",
    th: "ทำเครื่องหมายตรวจสอบ (Review)",
  },
  "admin.payroll.approve": {
    zh: "批准审批 (Approve)",
    th: "อนุมัติเงินเดือน (Approve)",
  },
  "admin.payroll.unlock": {
    zh: "解除封盘 (Unlock)",
    th: "ปลดล็อกงวด (Unlock)",
  },
  "admin.payroll.lock": {
    zh: "封盘锁定 (Lock)",
    th: "ล็อกปิดงวด (Lock)",
  },
  "admin.payroll.markPaid": {
    zh: "发放确认 (Mark Paid)",
    th: "ยืนยันการจ่ายเงิน (Mark Paid)",
  },
  "admin.payroll.issuePayslips": {
    zh: "批量签发工资单",
    th: "ออกสลิปเงินเดือนทั้งหมด",
  },
  "admin.payroll.issuingPayslips": {
    zh: "正在签发...",
    th: "กำลังออกสลิป...",
  },
  "admin.payroll.exportCsv": {
    zh: "导出 CSV",
    th: "ส่งออก CSV",
  },

  // Warnings & Stats
  "admin.payroll.negativeWarning": {
    zh: "发现 {count} 位员工实发工资小于 0 或需要人工复核",
    th: "พบพนักงาน {count} คนที่เงินเดือนสุทธิ < 0 หรือต้องตรวจสอบพิเศษ",
  },
  "admin.payroll.negativeWarningDesc": {
    zh: "请点击对应员工的「明细与调整」查看异常原因并进行手工细项补偿或调整，确保发薪数据合规准确。",
    th: "โปรดคลิก 'รายละเอียดและปรับปรุง' เพื่อตรวจหาสาเหตุและปรับปรุงยอดให้ถูกต้องตามระเบียบ",
  },
  "admin.payroll.stats.headcount": {
    zh: "核算员工数",
    th: "จำนวนพนักงานคำนวณ",
  },
  "admin.payroll.stats.gross": {
    zh: "应发总额",
    th: "ยอดรวมเงินได้",
  },
  "admin.payroll.stats.ssoEmployee": {
    zh: "社保代扣 (5%)",
    th: "หักประกันสังคม (5%)",
  },
  "admin.payroll.stats.pit": {
    zh: "个税代扣",
    th: "หักภาษี ณ ที่จ่าย",
  },
  "admin.payroll.stats.deductions": {
    zh: "扣款总额",
    th: "ยอดรวมรายการหัก",
  },
  "admin.payroll.stats.net": {
    zh: "实发总额 (净发)",
    th: "ยอดรวมเงินได้สุทธิ",
  },
  "admin.payroll.stats.ssoEmployer": {
    zh: "雇主社保统筹",
    th: "สมทบประกันสังคมนายจ้าง",
  },

  // Table
  "admin.payroll.table.title": {
    zh: "{month} 月度工资条列表",
    th: "รายการเงินเดือนประจำเดือน {month}",
  },
  "admin.payroll.table.rateDesc": {
    zh: "加班基准: 50 ฿/小时 · 泰国社保 (SSO 5%) · 泰国个税年化预扣 (PIT 2026)",
    th: "เกณฑ์ล่วงเวลา: 50 ฿/ชม. · ประกันสังคม (SSO 5%) · ภาษีหัก ณ ที่จ่ายคำนวณรายปี (PIT 2026)",
  },
  "admin.payroll.table.subdesc": {
    zh: "基于排班、考勤、已审批加班、请假旷工、社保 (SSO) 与个税预扣 (PIT) 生成完整可审计工资条",
    th: "สร้างสลิปเงินเดือนแบบตรวจสอบได้จากข้อมูลกะ การเข้างาน ล่วงหน้า การลา ประกันสังคม และภาษี",
  },
  "admin.payroll.col.name": {
    zh: "员工姓名",
    th: "ชื่อพนักงาน",
  },
  "admin.payroll.col.baseSalary": {
    zh: "基本工资",
    th: "เงินเดือนพื้นฐาน",
  },
  "admin.payroll.col.overtime": {
    zh: "加班费",
    th: "ค่าล่วงเวลา",
  },
  "admin.payroll.col.sso": {
    zh: "社保代扣",
    th: "หักประกันสังคม",
  },
  "admin.payroll.col.pit": {
    zh: "个税代扣",
    th: "หักภาษี",
  },
  "admin.payroll.col.totalDeductions": {
    zh: "扣款合计",
    th: "รวมรายการหัก",
  },
  "admin.payroll.col.netPay": {
    zh: "实发工资",
    th: "เงินเดือนสุทธิ",
  },
  "admin.payroll.col.statusReview": {
    zh: "状态 / 复核",
    th: "สถานะ / ตรวจสอบ",
  },
  "admin.payroll.col.action": {
    zh: "操作",
    th: "การดำเนินการ",
  },
  "admin.payroll.needReviewBadge": {
    zh: "需人工复核",
    th: "ต้องตรวจสอบพิเศษ",
  },
  "admin.payroll.viewPayslip": {
    zh: "工资单",
    th: "สลิปเงินเดือน",
  },
  "admin.payroll.detailsAndAdjust": {
    zh: "明细与调整 ({count})",
    th: "รายละเอียดและปรับปรุง ({count})",
  },
  "admin.payroll.noData": {
    zh: "当前月份暂无核算数据，请点击右上角「生成工资」开始计算。",
    th: "ยังไม่มีข้อมูลคำนวณเงินเดือนในงวดนี้ คลิก 'สร้างรายการเงินเดือน' เพื่อเริ่มต้น",
  },

  // Modal: Details & Adjustments
  "admin.payroll.modal.drilldownTitle": {
    zh: "工资明细与工程调整 — {name}",
    th: "รายละเอียดเงินเดือนและการปรับปรุง — {name}",
  },
  "admin.payroll.modal.lockedNotice": {
    zh: "该工资条已处于锁定状态 ({reason})。若需修改明细项，请先点击下方解锁。",
    th: "รายการเงินเดือนนี้ถูกล็อกอยู่ ({reason}) หากต้องการแก้ไขรายการ โปรดคลิกปลดล็อกด้านล่าง",
  },
  "admin.payroll.modal.unlockEmployee": {
    zh: "解锁该员工",
    th: "ปลดล็อกพนักงานนี้",
  },
  "admin.payroll.modal.lockEmployee": {
    zh: "单独锁定",
    th: "ล็อกเฉพาะพนักงานนี้",
  },
  "admin.payroll.modal.cashOutBtn": {
    zh: "假期折现 (Cash Out)",
    th: "จ่ายชดเชยวันลา (Cash Out)",
  },
  "admin.payroll.modal.approvedOtMinutes": {
    zh: "已审批加班",
    th: "ล่วงเวลาที่อนุมัติ",
  },
  "admin.payroll.modal.lateMinutes": {
    zh: "迟到时长",
    th: "เวลามาสาย",
  },
  "admin.payroll.modal.earlyMinutes": {
    zh: "早退时长",
    th: "เวลากลับก่อน",
  },
  "admin.payroll.modal.ssoSnapshotTitle": {
    zh: "泰国社会保险 (SSO / ประกันสังคม) 核算快照",
    th: "ภาพรวมการคำนวณประกันสังคม (SSO)",
  },
  "admin.payroll.modal.ssoWageBase": {
    zh: "核算计费基数",
    th: "ฐานค่าจ้างคำนวณ",
  },
  "admin.payroll.modal.ssoEmployeeDeduct": {
    zh: "员工个人代扣 (5%)",
    th: "หักส่วนพนักงาน (5%)",
  },
  "admin.payroll.modal.ssoEmployerContrib": {
    zh: "雇主法定统筹 (5%)",
    th: "สมทบนายจ้าง (5%)",
  },
  "admin.payroll.modal.ssoLiabilityType": {
    zh: "雇主责任类型",
    th: "ประเภทความรับผิดชอบนายจ้าง",
  },
  "admin.payroll.modal.ssoLiabilityValue": {
    zh: "法定企业社保负债 (Liability)",
    th: "ภาระหนี้ประกันสังคมองค์กรตามกฎหมาย",
  },

  // PIT Snapshot in Modal
  "admin.payroll.modal.pitSnapshotTitle": {
    zh: "泰国个人所得税 (PIT / ภาษีเงินได้) 年化预扣快照",
    th: "ภาพรวมการคำนวณภาษีเงินได้บุคคลธรรมดา (PIT)",
  },
  "admin.payroll.modal.pitPeriodIncome": {
    zh: "当期应税收入",
    th: "เงินได้พึงประเมินงวดนี้",
  },
  "admin.payroll.modal.pitAnnualGross": {
    zh: "推算年度应税总额",
    th: "ประมาณการเงินได้ทั้งปี",
  },
  "admin.payroll.modal.pitExpenseDeduct": {
    zh: "法定费用减免 (50%)",
    th: "หักค่าใช้จ่ายตามกฎหมาย (50%)",
  },
  "admin.payroll.modal.pitPersonalAllowance": {
    zh: "个人及家庭免税额",
    th: "ค่าลดหย่อนส่วนตัวและครอบครัว",
  },
  "admin.payroll.modal.pitSsoDeduct": {
    zh: "社保扣除 (SSO)",
    th: "หักประกันสังคม (SSO)",
  },
  "admin.payroll.modal.pitNetTaxable": {
    zh: "年度净应纳税所得额",
    th: "เงินได้สุทธิต้องเสียภาษีทั้งปี",
  },
  "admin.payroll.modal.pitAnnualTax": {
    zh: "全年预计应纳个税",
    th: "ประมาณการภาษีทั้งปี",
  },
  "admin.payroll.modal.pitPeriodTax": {
    zh: "本期实际预扣个税",
    th: "ภาษีหัก ณ ที่จ่ายงวดนี้",
  },
  "admin.payroll.modal.pitExempt": {
    zh: "暂无快照或月度收入在起征点以下 (免税)。实际代扣金额: ",
    th: "ยังไม่มีภาพรวมหรือเงินได้ไม่ถึงเกณฑ์ (ยกเว้นภาษี) ยอดหักจริง: ",
  },

  // Line Items Section
  "admin.payroll.lineItems.header": {
    zh: "payroll_line_items (可审计工资细项)",
    th: "payroll_line_items (รายการเงินเดือนตรวจสอบได้)",
  },
  "admin.payroll.lineItems.addBtn": {
    zh: "添加调整项",
    th: "เพิ่มรายการปรับปรุง",
  },
  "admin.payroll.lineItems.colName": {
    zh: "项目名称 / 来源",
    th: "ชื่อรายการ / แหล่งที่มา",
  },
  "admin.payroll.lineItems.colCategory": {
    zh: "分类",
    th: "หมวดหมู่",
  },
  "admin.payroll.lineItems.colBaseQty": {
    zh: "计算基数 / 数量",
    th: "ฐานคำนวณ / จำนวน",
  },
  "admin.payroll.lineItems.colAmount": {
    zh: "金额",
    th: "จำนวนเงิน",
  },
  "admin.payroll.lineItems.colAttr": {
    zh: "属性",
    th: "ประเภทการสร้าง",
  },
  "admin.payroll.lineItems.colActions": {
    zh: "操作",
    th: "การดำเนินการ",
  },
  "admin.payroll.lineItems.manualBadge": {
    zh: "手工 (MANUAL)",
    th: "กำหนดเอง (MANUAL)",
  },
  "admin.payroll.lineItems.adjustedBadge": {
    zh: "已覆盖 (ADJUSTED)",
    th: "ปรับเปลี่ยนแล้ว (ADJUSTED)",
  },
  "admin.payroll.lineItems.autoBadge": {
    zh: "系统自动 (AUTO)",
    th: "ระบบอัตโนมัติ (AUTO)",
  },
  "admin.payroll.lineItems.basis": {
    zh: "依据: ",
    th: "เหตุผล: ",
  },

  // Add/Edit Line Item sub-forms
  "admin.payroll.addLineItem.title": {
    zh: "新增手工细项 / 奖惩调整",
    th: "เพิ่มรายการปรับปรุงเงินเดือน / รางวัลหรือหักเงิน",
  },
  "admin.payroll.addLineItem.typeLabel": {
    zh: "细项类型 (Line Item Type)",
    th: "ประเภทรายการ (Line Item Type)",
  },
  "admin.payroll.addLineItem.titleLabel": {
    zh: "细项标题说明",
    th: "ชื่อหัวข้อรายการ",
  },
  "admin.payroll.addLineItem.titlePlaceholder": {
    zh: "例如：技术项目奖金 / 补扣打卡",
    th: "เช่น: โบนัสโครงการ / หักย้อนหลังการลืมสแกน",
  },
  "admin.payroll.addLineItem.amountLabel": {
    zh: "调整金额 (泰铢 ฿)",
    th: "จำนวนเงินปรับปรุง (บาท ฿)",
  },
  "admin.payroll.addLineItem.reasonLabel": {
    zh: "调整依据与原因 (Audit Reason Required)",
    th: "เหตุผลและหลักฐานการปรับปรุง (จำเป็น)",
  },
  "admin.payroll.addLineItem.reasonPlaceholder": {
    zh: "请输入调整审批依据，例如：经总经理特批项目里程碑奖金",
    th: "กรุณาระบุเหตุผล เช่น: ได้รับอนุมัติโบนัสพิเศษจากผู้บริหาร",
  },
  "admin.payroll.addLineItem.submit": {
    zh: "确认添加",
    th: "ยืนยันเพิ่มรายการ",
  },

  "admin.payroll.editLineItem.title": {
    zh: "修改细项金额: {title}",
    th: "แก้ไขจำนวนเงินรายการ: {title}",
  },
  "admin.payroll.editLineItem.newAmount": {
    zh: "修改后金额 (泰铢 ฿)",
    th: "จำนวนเงินใหม่ (บาท ฿)",
  },
  "admin.payroll.editLineItem.reason": {
    zh: "修改原因 (Audit Reason)",
    th: "เหตุผลการแก้ไข (Audit Reason)",
  },
  "admin.payroll.editLineItem.reasonPlaceholder": {
    zh: "例如：核实排班异常后调整扣款金额",
    th: "เช่น: ปรับปรุงยอดหักหลังตรวจสอบบันทึกกะการทำงาน",
  },
  "admin.payroll.editLineItem.submit": {
    zh: "保存修改",
    th: "บันทึกการแก้ไข",
  },

  // Cash Out Dialog
  "admin.payroll.cashOut.title": {
    zh: "折现未休年假 (Cash Out Unused Leave)",
    th: "จ่ายชดเชยวันลาพักร้อนคงเหลือ (Cash Out Unused Leave)",
  },
  "admin.payroll.cashOut.desc": {
    zh: "折现将核减员工年假账本余额并计入当月工资条作为未休假津贴发放",
    th: "การจ่ายชดเชยจะตัดยอดวันลาพักร้อนสะสมและจ่ายเป็นเงินได้ในงวดเดือนนี้",
  },
  "admin.payroll.cashOut.daysLabel": {
    zh: "折现天数 (天)",
    th: "จำนวนวันที่ต้องการจ่ายชดเชย (วัน)",
  },
  "admin.payroll.cashOut.reasonLabel": {
    zh: "折现说明 / 依据",
    th: "เหตุผล / หลักฐานการจ่ายชดเชย",
  },
  "admin.payroll.cashOut.submit": {
    zh: "确认折现发放",
    th: "ยืนยันการจ่ายชดเชย",
  },

  // Attendance & Overtime Policy Dialog
  "admin.payroll.policyModal.title": {
    zh: "考勤扣款与加班规则策略配置 (Payroll Attendance Policy)",
    th: "ตั้งค่านโยบายหักเวลาและการคำนวณล่วงเวลา (Payroll Attendance Policy)",
  },
  "admin.payroll.policyModal.desc": {
    zh: "统一配置迟到、早退、缺勤旷工扣款公式及加班费计算基准",
    th: "กำหนดสูตรการหักเงินมาสาย กลับก่อน ขาดงาน และอัตราค่าล่วงเวลา",
  },
  "admin.payroll.policyModal.otTitle": {
    zh: "1. 加班费率规则 (Company Overtime Rate)",
    th: "1. กฎอัตราค่าล่วงเวลา (Company Overtime Rate)",
  },
  "admin.payroll.policyModal.otRate": {
    zh: "固定费率: 50 THB / 小时 (5000 泰铢分/小时)",
    th: "อัตราคงที่: 50 บาท / ชั่วโมง (5,000 สตางค์/ชม.)",
  },
  "admin.payroll.policyModal.otFormula": {
    zh: "公式: OT_PAY = approvedOtMinutes / 60 × 50 ฿",
    th: "สูตร: ค่าล่วงเวลา = นาทีที่อนุมัติ / 60 × 50 ฿",
  },
  "admin.payroll.policyModal.lateTitle": {
    zh: "2. 迟到扣款策略 (Late Deduction Policy)",
    th: "2. นโยบายหักเงินมาสาย (Late Deduction Policy)",
  },
  "admin.payroll.policyModal.latePerMin": {
    zh: "按迟到分钟扣款 (PER_MINUTE - 推荐)",
    th: "หักตามนาทีที่มาสาย (PER_MINUTE - แนะนำ)",
  },
  "admin.payroll.policyModal.lateFixed": {
    zh: "按次固定扣款 (FIXED_PER_OCCURRENCE)",
    th: "หักคงที่ต่อครั้ง (FIXED_PER_OCCURRENCE)",
  },
  "admin.payroll.policyModal.lateNone": {
    zh: "不扣款 (NO_DEDUCTION)",
    th: "ไม่หักเงิน (NO_DEDUCTION)",
  },
  "admin.payroll.policyModal.ratePerMinLabel": {
    zh: "每分钟扣款金额 (泰铢/分钟)",
    th: "จำนวนเงินหักต่อนาที (บาท/นาที)",
  },
  "admin.payroll.policyModal.earlyTitle": {
    zh: "3. 早退扣款策略 (Early Leave Policy)",
    th: "3. นโยบายหักเงินกลับก่อนเวลา (Early Leave Policy)",
  },
  "admin.payroll.policyModal.earlyPerMin": {
    zh: "按早退分钟扣款 (PER_MINUTE)",
    th: "หักตามนาทีที่กลับก่อน (PER_MINUTE)",
  },
  "admin.payroll.policyModal.earlyNone": {
    zh: "不扣款 (NO_DEDUCTION)",
    th: "ไม่หักเงิน (NO_DEDUCTION)",
  },
  "admin.payroll.policyModal.absenceTitle": {
    zh: "4. 缺勤与无薪假扣款公式",
    th: "4. สูตรการหักขาดงานและลากิจไม่รับค่าจ้าง",
  },
  "admin.payroll.policyModal.dailySalaryBase": {
    zh: "日薪基准: 基本工资 / 26 天",
    th: "เกณฑ์ค่าจ้างรายวัน: เงินเดือนพื้นฐาน / 26 วัน",
  },
  "admin.payroll.policyModal.absenceFormula": {
    zh: "缺勤旷工扣款 = 缺勤天数 × 日薪；无薪假扣款 = 无薪天数 × 日薪。",
    th: "หักขาดงาน = วันที่ขาด × ค่าจ้างรายวัน; หักลากิจไม่รับเงิน = วันที่ลา × ค่าจ้างรายวัน",
  },
  "admin.payroll.policyModal.saveBtn": {
    zh: "保存策略配置",
    th: "บันทึกการตั้งค่านโยบาย",
  },

  // Lock Dialog
  "admin.payroll.lockModal.title": {
    zh: "封盘锁定 {month} 全月工资",
    th: "ล็อกปิดงวดเงินเดือน {month}",
  },
  "admin.payroll.lockModal.desc": {
    zh: "封盘后所有员工工资单与细项将变为只读锁定状态，防止后续误修改。",
    th: "หลังจากล็อกแล้ว รายการเงินเดือนทั้งหมดจะเปลี่ยนเป็นสถานะอ่านอย่างเดียวเพื่อป้องกันการแก้ไขผิดพลาด",
  },
  "admin.payroll.lockModal.reasonLabel": {
    zh: "请输入封盘审计原因 (Lock Reason Required):",
    th: "ระบุเหตุผลการล็อกปิดงวด (จำเป็น):",
  },
  "admin.payroll.lockModal.submit": {
    zh: "确认封盘锁定",
    th: "ยืนยันการล็อกปิดงวด",
  },

  // Unlock Dialog
  "admin.payroll.unlockModal.title": {
    zh: "解除封盘 {month} 工资",
    th: "ปลดล็อกงวดเงินเดือน {month}",
  },
  "admin.payroll.unlockModal.desc": {
    zh: "解除封盘将允许对该月份的工资条和明细进行重新核算或手工微调。",
    th: "การปลดล็อกจะอนุญาตให้ทำการคำนวณใหม่หรือปรับปรุงรายการเงินเดือนในงวดนี้ได้",
  },
  "admin.payroll.unlockModal.reasonLabel": {
    zh: "请输入解锁原因 (Unlock Reason Required):",
    th: "ระบุเหตุผลการปลดล็อก (จำเป็น):",
  },
  "admin.payroll.unlockModal.submit": {
    zh: "确认解除封盘",
    th: "ยืนยันการปลดล็อก",
  },

  // Review Dialog
  "admin.payroll.reviewModal.title": {
    zh: "工资复核确认 {month}",
    th: "ยืนยันการตรวจสอบเงินเดือน {month}",
  },
  "admin.payroll.reviewModal.desc": {
    zh: "将该月薪资运行状态标记为已复核 (REVIEWED)",
    th: "เปลี่ยนสถานะงวดเงินเดือนเป็นตรวจสอบแล้ว (REVIEWED)",
  },
  "admin.payroll.reviewModal.noteLabel": {
    zh: "复核意见与说明 (Review Note):",
    th: "บันทึกและข้อคิดเห็นการตรวจสอบ (Review Note):",
  },
  "admin.payroll.reviewModal.submit": {
    zh: "确认复核完成",
    th: "ยืนยันผลการตรวจสอบ",
  },

  // Approve Dialog
  "admin.payroll.approveModal.title": {
    zh: "工资审批确认 {month}",
    th: "ยืนยันการอนุมัติเงินเดือน {month}",
  },
  "admin.payroll.approveModal.desc": {
    zh: "将该月薪资运行状态标记为已审批生效 (APPROVED)",
    th: "เปลี่ยนสถานะงวดเงินเดือนเป็นอนุมัติแล้ว (APPROVED)",
  },
  "admin.payroll.approveModal.noteLabel": {
    zh: "审批意见与批注 (Approval Note):",
    th: "ความเห็นการอนุมัติ (Approval Note):",
  },
  "admin.payroll.approveModal.submit": {
    zh: "确认审批通过",
    th: "ยืนยันอนุมัติผ่าน",
  },

  // Pay Dialog
  "admin.payroll.payModal.title": {
    zh: "全员薪资发放确认 {month}",
    th: "ยืนยันการจ่ายเงินเดือนทั้งองค์กร {month}",
  },
  "admin.payroll.payModal.desc": {
    zh: "将该月薪资标记为已发放完毕 (PAID) 并永久封存",
    th: "เปลี่ยนสถานะงวดเงินเดือนเป็นจ่ายแล้ว (PAID) และจัดเก็บถาวร",
  },
  "admin.payroll.payModal.noteLabel": {
    zh: "发放凭证/批注 (Payment Note):",
    th: "หลักฐานการโอน / บันทึกการจ่าย (Payment Note):",
  },
  "admin.payroll.payModal.submit": {
    zh: "确认发薪完成",
    th: "ยืนยันจ่ายเงินสำเร็จ",
  },

  // SSO Engine Dialog
  "admin.payroll.ssoModal.title": {
    zh: "泰国社会保险政策配置 (Thailand Social Security Policy Engine)",
    th: "กำหนดนโยบายประกันสังคมแห่งประเทศไทย (Thailand Social Security Policy Engine)",
  },
  "admin.payroll.ssoModal.desc": {
    zh: "支持多版本生效区间、法定费率及基数上下限阶梯配置（如2026年上限调整至17,500 THB）",
    th: "รองรับเวอร์ชันตามช่วงเวลา อัตรากฎหมาย และเพดานฐานค่าจ้าง (เช่น ปรับเป็น 17,500 บาท ในปี 2026)",
  },
  "admin.payroll.ssoModal.createVersion": {
    zh: "新建政策版本",
    th: "สร้างเวอร์ชันนโยบายใหม่",
  },
  "admin.payroll.ssoModal.addVersionTitle": {
    zh: "添加新版本政策规则 (Versioned SSO Policy)",
    th: "เพิ่มกฎนโยบายประกันสังคมเวอร์ชันใหม่",
  },
  "admin.payroll.ssoModal.policyIdLabel": {
    zh: "政策唯一 ID (Policy ID)",
    th: "รหัสนโยบาย (Policy ID)",
  },
  "admin.payroll.ssoModal.policyNameLabel": {
    zh: "政策名称 (Name)",
    th: "ชื่อนโยบาย (Name)",
  },
  "admin.payroll.ssoModal.sectionLabel": {
    zh: "社保条款分类 (Section)",
    th: "มาตราประกันสังคม (Section)",
  },
  "admin.payroll.ssoModal.employeeRateLabel": {
    zh: "员工缴费率 (%)",
    th: "อัตราส่วนพนักงาน (%)",
  },
  "admin.payroll.ssoModal.employerRateLabel": {
    zh: "雇主统筹率 (%)",
    th: "อัตราส่วนนายจ้าง (%)",
  },
  "admin.payroll.ssoModal.minBaseLabel": {
    zh: "计费基数下限 (最低 THB)",
    th: "ฐานค่าจ้างขั้นต่ำ (บาท)",
  },
  "admin.payroll.ssoModal.maxBaseLabel": {
    zh: "计费基数上限 (封顶 THB，如 17500)",
    th: "ฐานค่าจ้างสูงสุด (เพดาน บาท เช่น 17,500)",
  },
  "admin.payroll.ssoModal.effectiveFromLabel": {
    zh: "生效起始日期 (Effective From)",
    th: "วันที่มีผลบังคับใช้ (Effective From)",
  },
  "admin.payroll.ssoModal.effectiveToLabel": {
    zh: "生效终止日期 (留空表示持续有效)",
    th: "วันที่สิ้นสุดผลบังคับใช้ (เว้นว่างหากมีผลต่อเนื่อง)",
  },
  "admin.payroll.ssoModal.isTempReduction": {
    zh: "属于政府特别阶段性降费减免政策 (Temporary Reduction)",
    th: "เป็นมาตรการลดหย่อนอัตราพิเศษชั่วคราวของรัฐบาล (Temporary Reduction)",
  },
  "admin.payroll.ssoModal.notesLabel": {
    zh: "政策备注与说明",
    th: "หมายเหตุและคำอธิบาย",
  },
  "admin.payroll.ssoModal.savePolicy": {
    zh: "保存并生效政策",
    th: "บันทึกและเปิดใช้นโยบาย",
  },
  "admin.payroll.ssoModal.versionListTitle": {
    zh: "现有社保政策版本清单 (Policy Versions)",
    th: "รายการเวอร์ชันนโยบายประกันสังคมที่มีอยู่ (Policy Versions)",
  },
  "admin.payroll.ssoModal.tempReductionBadge": {
    zh: "阶段减免",
    th: "ลดหย่อนชั่วคราว",
  },
  "admin.payroll.ssoModal.rateEmployee": {
    zh: "员工费率: ",
    th: "อัตราพนักงาน: ",
  },
  "admin.payroll.ssoModal.rateEmployer": {
    zh: "雇主费率: ",
    th: "อัตรานายจ้าง: ",
  },
  "admin.payroll.ssoModal.baseRange": {
    zh: "计费基数区间: ",
    th: "ช่วงฐานค่าจ้าง: ",
  },
  "admin.payroll.ssoModal.effectivePeriod": {
    zh: "生效周期: ",
    th: "ระยะเวลาที่มีผล: ",
  },
  "admin.payroll.ssoModal.permanent": {
    zh: "长期有效",
    th: "มีผลต่อเนื่อง",
  },

  // PIT Engine Dialog
  "admin.payroll.pitModal.title": {
    zh: "泰国个人所得税政策版本与起征阶梯 (Thailand PIT Policy & Brackets)",
    th: "นโยบายภาษีเงินได้บุคคลธรรมดาและขั้นบันไดอัตราภาษี (Thailand PIT Policy & Brackets)",
  },
  "admin.payroll.pitModal.desc": {
    zh: "查看与维护泰国个人所得税预扣法案参数（50%费用扣除最高10万、个人6万免税额、35%超额累进税率表）",
    th: "ดูและปรับปรุงพารามิเตอร์คำนวณภาษีหัก ณ ที่จ่าย (หักค่าใช้จ่าย 50% สูงสุด 1 แสน, ลดหย่อนส่วนตัว 6 หมื่น, อัตราก้าวหน้าสูงสุด 35%)",
  },
  "admin.payroll.pitModal.activePolicyDesc": {
    zh: "当前启用的泰国税务局 (Revenue Department) 累计年化个税政策",
    th: "นโยบายภาษีเงินได้สะสมรายปีของกรมสรรพากรที่เปิดใช้งานอยู่ในปัจจุบัน",
  },
  "admin.payroll.pitModal.createVersion": {
    zh: "新增个税政策版本",
    th: "เพิ่มเวอร์ชันนโยบายภาษีใหม่",
  },
  "admin.payroll.pitModal.formTitle": {
    zh: "新建/配置个税政策版本",
    th: "สร้าง / กำหนดค่านโยบายภาษีใหม่",
  },
  "admin.payroll.pitModal.policyName": {
    zh: "政策名称",
    th: "ชื่อนโยบาย",
  },
  "admin.payroll.pitModal.taxYear": {
    zh: "适用税务年度 (Tax Year)",
    th: "ปีภาษีที่บังคับใช้ (Tax Year)",
  },
  "admin.payroll.pitModal.effectiveFrom": {
    zh: "生效起始日期 (Effective From)",
    th: "วันที่มีผลบังคับใช้ (Effective From)",
  },
  "admin.payroll.pitModal.expenseRate": {
    zh: "法定费用扣除比例 (标准 50%)",
    th: "อัตราหักค่าใช้จ่ายตามกฎหมาย (มาตรฐาน 50%)",
  },
  "admin.payroll.pitModal.expenseMax": {
    zh: "费用扣除上限 (THB, 标准 100,000)",
    th: "เพดานหักค่าใช้จ่าย (บาท, มาตรฐาน 100,000)",
  },
  "admin.payroll.pitModal.personalAllowance": {
    zh: "纳税人个人免税额 (THB, 60,000)",
    th: "ค่าลดหย่อนผู้มีเงินได้ (บาท, 60,000)",
  },
  "admin.payroll.pitModal.spouseAllowance": {
    zh: "配偶免税额 (THB, 60,000)",
    th: "ค่าลดหย่อนคู่สมรส (บาท, 60,000)",
  },
  "admin.payroll.pitModal.childAllowance": {
    zh: "子女抚养免税额 (THB/人, 30,000)",
    th: "ค่าลดหย่อนบุตร (บาท/คน, 30,000)",
  },
  "admin.payroll.pitModal.parentAllowance": {
    zh: "父母赡养免税额 (THB/人, 30,000)",
    th: "ค่าลดหย่อนบิดามารดา (บาท/คน, 30,000)",
  },
  "admin.payroll.pitModal.notes": {
    zh: "政策备注与说明",
    th: "หมายเหตุและคำอธิบาย",
  },
  "admin.payroll.pitModal.save": {
    zh: "保存个税政策",
    th: "บันทึกนโยบายภาษี",
  },
  "admin.payroll.pitModal.bracketsListTitle": {
    zh: "现行法定税率阶梯 (Progressive PIT Tax Brackets)",
    th: "ขั้นบันไดอัตราภาษีเงินได้บุคคลธรรมดาตามกฎหมาย (Progressive PIT Tax Brackets)",
  },
  "admin.payroll.pitModal.expenseDeductSummary": {
    zh: "法定费用减除: ",
    th: "หักค่าใช้จ่ายตามกฎหมาย: ",
  },
  "admin.payroll.pitModal.personalAllowanceSummary": {
    zh: "个人免税额: ",
    th: "ค่าลดหย่อนส่วนตัว: ",
  },
  "admin.payroll.pitModal.spouseChildSummary": {
    zh: "配偶/子女免税额: ",
    th: "ค่าลดหย่อนคู่สมรส/บุตร: ",
  },
  "admin.payroll.pitModal.methodSummary": {
    zh: "预扣算法: ",
    th: "วิธีคำนวณหัก ณ ที่จ่าย: ",
  },
  "admin.payroll.pitModal.colBracketLevel": {
    zh: "级数",
    th: "ขั้นที่",
  },
  "admin.payroll.pitModal.colBracketRange": {
    zh: "净年应纳税所得额区间 (THB)",
    th: "ช่วงเงินได้สุทธิต่อปี (บาท)",
  },
  "admin.payroll.pitModal.colBracketRate": {
    zh: "税率",
    th: "อัตราภาษี",
  },
  "admin.payroll.pitModal.levelAbove": {
    zh: "以上",
    th: "ขึ้นไป",
  },
  "admin.payroll.pitModal.levelPrefix": {
    zh: "第 {level} 级",
    th: "ขั้นที่ {level}",
  },
  "admin.payroll.payslipPreviewTitle": {
    zh: "官方工资单预览 — {name} ({month})",
    th: "ตัวอย่างสลิปเงินเดือนฉบับทางการ — {name} ({month})",
  },
};

fs.writeFileSync("scripts/payroll-extra-translations.json", JSON.stringify(newPayrollTranslations, null, 2), "utf8");
console.log(`Saved ${Object.keys(newPayrollTranslations).length} extra payroll translation keys!`);
