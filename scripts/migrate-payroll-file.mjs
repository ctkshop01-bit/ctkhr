import fs from 'fs';

let content = fs.readFileSync('src/pages/admin/Payroll.tsx', 'utf8');

// Replace LINE_ITEM_TYPES definition to use translation keys or a memoized mapping
const oldLineItemTypes = `const LINE_ITEM_TYPES: { type: PayrollLineItemType; label: string; category: PayrollLineItemCategory }[] = [
  { type: "BASE_SALARY", label: "基本工资 (BASE_SALARY)", category: "EARNING" },
  { type: "OVERTIME_PAY", label: "加班费 (OVERTIME_PAY)", category: "EARNING" },
  { type: "UNUSED_LEAVE_ALLOWANCE", label: "未休假折现 (UNUSED_LEAVE_ALLOWANCE)", category: "ALLOWANCE" },
  { type: "ATTENDANCE_ALLOWANCE", label: "全勤奖金 (ATTENDANCE_ALLOWANCE)", category: "ALLOWANCE" },
  { type: "OTHER_ALLOWANCE", label: "其他津贴/奖金 (OTHER_ALLOWANCE)", category: "ALLOWANCE" },
  { type: "LATE_DEDUCTION", label: "迟到扣款 (LATE_DEDUCTION)", category: "DEDUCTION" },
  { type: "EARLY_LEAVE_DEDUCTION", label: "早退扣款 (EARLY_LEAVE_DEDUCTION)", category: "DEDUCTION" },
  { type: "TEMPORARY_LEAVE_DEDUCTION", label: "临时缺勤扣款 (TEMPORARY_LEAVE_DEDUCTION)", category: "DEDUCTION" },
  { type: "UNPAID_LEAVE_DEDUCTION", label: "无薪假扣款 (UNPAID_LEAVE_DEDUCTION)", category: "DEDUCTION" },
  { type: "ABSENCE_DEDUCTION", label: "旷工扣款 (ABSENCE_DEDUCTION)", category: "DEDUCTION" },
  { type: "SOCIAL_SECURITY_EMPLOYEE", label: "泰国社保代扣 (SOCIAL_SECURITY_EMPLOYEE)", category: "DEDUCTION" },
  { type: "PERSONAL_INCOME_TAX_WITHHOLDING", label: "个人所得税代扣 (PERSONAL_INCOME_TAX_WITHHOLDING)", category: "DEDUCTION" },
  { type: "TAX_ADJUSTMENT", label: "个税补退调整 (TAX_ADJUSTMENT)", category: "DEDUCTION" },
  { type: "OTHER_DEDUCTION", label: "其他扣款 (OTHER_DEDUCTION)", category: "DEDUCTION" },
];`;

const newLineItemTypes = `const LINE_ITEM_CONFIGS: { type: PayrollLineItemType; key: string; category: PayrollLineItemCategory }[] = [
  { type: "BASE_SALARY", key: "admin.payroll.lineType.BASE_SALARY", category: "EARNING" },
  { type: "OVERTIME_PAY", key: "admin.payroll.lineType.OVERTIME_PAY", category: "EARNING" },
  { type: "UNUSED_LEAVE_ALLOWANCE", key: "admin.payroll.lineType.UNUSED_LEAVE_ALLOWANCE", category: "ALLOWANCE" },
  { type: "ATTENDANCE_ALLOWANCE", key: "admin.payroll.lineType.ATTENDANCE_ALLOWANCE", category: "ALLOWANCE" },
  { type: "OTHER_ALLOWANCE", key: "admin.payroll.lineType.OTHER_ALLOWANCE", category: "ALLOWANCE" },
  { type: "LATE_DEDUCTION", key: "admin.payroll.lineType.LATE_DEDUCTION", category: "DEDUCTION" },
  { type: "EARLY_LEAVE_DEDUCTION", key: "admin.payroll.lineType.EARLY_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "TEMPORARY_LEAVE_DEDUCTION", key: "admin.payroll.lineType.TEMPORARY_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "UNPAID_LEAVE_DEDUCTION", key: "admin.payroll.lineType.UNPAID_LEAVE_DEDUCTION", category: "DEDUCTION" },
  { type: "ABSENCE_DEDUCTION", key: "admin.payroll.lineType.ABSENCE_DEDUCTION", category: "DEDUCTION" },
  { type: "SOCIAL_SECURITY_EMPLOYEE", key: "admin.payroll.lineType.SOCIAL_SECURITY_EMPLOYEE", category: "DEDUCTION" },
  { type: "PERSONAL_INCOME_TAX_WITHHOLDING", key: "admin.payroll.lineType.PERSONAL_INCOME_TAX_WITHHOLDING", category: "DEDUCTION" },
  { type: "TAX_ADJUSTMENT", key: "admin.payroll.lineType.TAX_ADJUSTMENT", category: "DEDUCTION" },
  { type: "OTHER_DEDUCTION", key: "admin.payroll.lineType.OTHER_DEDUCTION", category: "DEDUCTION" },
];`;

content = content.replace(oldLineItemTypes, newLineItemTypes);

// Replace default state string initializers
content = content.replace('useState("年度未休年假折算工资发放")', 'useState(t("admin.payroll.cashOutDefaultReason"))');
content = content.replace('useState("当月工资审核通过并封盘")', 'useState(t("admin.payroll.lockReasonDefault"))');
content = content.replace('useState("管理员重新核算调整")', 'useState(t("admin.payroll.unlockReasonDefault"))');
content = content.replace('useState("财务主管已复核全员考勤与加班明细")', 'useState(t("admin.payroll.reviewNoteDefault"))');
content = content.replace('useState("管理层已正式批准本月工资单")', 'useState(t("admin.payroll.approveNoteDefault"))');
content = content.replace('useState("银行批量转账已完成发薪")', 'useState(t("admin.payroll.payNoteDefault"))');

// Replace handleAddLineItem
content = content.replace(
  'const itemMeta = LINE_ITEM_TYPES.find(t => t.type === lineType);',
  'const itemMeta = LINE_ITEM_CONFIGS.find(cfg => cfg.type === lineType);'
);
content = content.replace(
  'title: lineTitle.trim() || itemMeta?.label.split(" ")[0] || "薪资调整",',
  'title: lineTitle.trim() || (itemMeta ? t(itemMeta.key).split(" ")[0] : t("admin.payroll.lineType.OTHER_ALLOWANCE")),'
);
content = content.replace(
  'adjustmentReason: lineReason.trim() || "手工添加细项",',
  'adjustmentReason: lineReason.trim() || t("admin.payroll.manualAddReason"),'
);
content = content.replace(
  'manualReason: lineReason.trim() || "手工添加细项",',
  'manualReason: lineReason.trim() || t("admin.payroll.manualAddReason"),'
);
content = content.replace(
  'adjustmentReason: editLineReason.trim() || "人工调整细项金额",',
  'adjustmentReason: editLineReason.trim() || t("admin.payroll.manualAdjustReason"),'
);
content = content.replace(
  'reason: cashOutReason.trim() || "未休年假折算津贴发放",',
  'reason: cashOutReason.trim() || t("admin.payroll.cashOutLeaveReason"),'
);

// CSV Headers
const oldHeader = `    const header = [
      "月份 (Month)",
      "工号 (Username)",
      "姓名 (Name)",
      "基本工资 (Base Salary)",
      "审批加班 (Approved OT Min)",
      "加班费 (OT Pay @50฿/h)",
      "津贴奖金 (Allowances)",
      "社保基数 (SSO Wage Base)",
      "社保代扣 (SSO Employee)",
      "社保雇主统筹 (SSO Employer)",
      "缺勤/请假扣款 (Leave Deduct)",
      "迟到/早退扣款 (Attn Deduct)",
      "总扣款 (Total Deduct)",
      "实发工资 (Net Pay)",
      "社保政策 (SSO Policy)",
      "审核标记 (Review Required)",
      "状态 (Status)",
    ];`;

const newHeader = `    const header = [
      \`\${t("admin.payroll.csvMonth")} (Month)\`,
      \`\${t("admin.payroll.csvUsername")} (Username)\`,
      \`\${t("admin.payroll.csvName")} (Name)\`,
      \`\${t("admin.payroll.csvBaseSalary")} (Base Salary)\`,
      \`\${t("admin.payroll.csvApprovedOt")} (Approved OT Min)\`,
      \`\${t("admin.payroll.col.overtime")} (OT Pay @50฿/h)\`,
      \`\${t("admin.payroll.lineType.OTHER_ALLOWANCE")} (Allowances)\`,
      \`\${t("admin.payroll.modal.ssoWageBase")} (SSO Wage Base)\`,
      \`\${t("admin.payroll.modal.ssoEmployeeDeduct")} (SSO Employee)\`,
      \`\${t("admin.payroll.modal.ssoEmployerContrib")} (SSO Employer)\`,
      \`\${t("admin.payroll.stats.deductions")} (Leave Deduct)\`,
      \`\${t("admin.payroll.lineType.LATE_DEDUCTION")} (Attn Deduct)\`,
      \`\${t("admin.payroll.col.totalDeductions")} (Total Deduct)\`,
      \`\${t("admin.payroll.col.netPay")} (Net Pay)\`,
      \`\${t("admin.payroll.ssoBtn")} (SSO Policy)\`,
      \`\${t("admin.payroll.col.statusReview")} (Review Required)\`,
      \`\${t("approvals.status")} (Status)\`,
    ];`;

content = content.replace(oldHeader, newHeader);

content = content.replace(
  'p.reviewRequired ? "需要复核 (Review Required)" : "正常 (OK)",',
  'p.reviewRequired ? `${t("admin.payroll.needReviewBadge")} (Review Required)` : "OK",'
);

// getStatusBadge
const oldGetStatusBadge = `  const getStatusBadge = (status: string) => {
    switch (status) {
      case "DRAFT":
        return <Badge tone="neutral">草稿 (DRAFT)</Badge>;
      case "CALCULATED":
        return <Badge tone="neutral" className="text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800/40 bg-sky-50 dark:bg-sky-950/40">已核算 (CALCULATED)</Badge>;
      case "REVIEWED":
        return <Badge tone="neutral" className="text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/40">已复核 (REVIEWED)</Badge>;
      case "APPROVED":
        return <Badge tone="good" className="text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/40">已审批 (APPROVED)</Badge>;
      case "LOCKED":
        return <Badge tone="good" className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-medium"><Lock className="h-3 w-3" />已封盘 (LOCKED)</Badge>;
      case "PAID":
        return <Badge tone="good" className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 font-medium"><CheckCircle2 className="h-3 w-3" />已发放 (PAID)</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };`;

const newGetStatusBadge = `  const getStatusBadge = (status: string) => {
    switch (status) {
      case "DRAFT":
        return <Badge tone="neutral">{t("admin.payroll.status.DRAFT")}</Badge>;
      case "CALCULATED":
        return <Badge tone="neutral" className="text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-800/40 bg-sky-50 dark:bg-sky-950/40">{t("admin.payroll.status.CALCULATED")}</Badge>;
      case "REVIEWED":
        return <Badge tone="neutral" className="text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/40">{t("admin.payroll.status.REVIEWED")}</Badge>;
      case "APPROVED":
        return <Badge tone="good" className="text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/40">{t("admin.payroll.status.APPROVED")}</Badge>;
      case "LOCKED":
        return <Badge tone="good" className="flex items-center gap-1 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 font-medium"><Lock className="h-3 w-3" />{t("admin.payroll.status.LOCKED")}</Badge>;
      case "PAID":
        return <Badge tone="good" className="flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300 font-medium"><CheckCircle2 className="h-3 w-3" />{t("admin.payroll.status.PAID")}</Badge>;
      default:
        return <Badge tone="neutral">{status}</Badge>;
    }
  };`;

content = content.replace(oldGetStatusBadge, newGetStatusBadge);

// Title & Desc
content = content.replace(
  '薪资计算引擎 (Payroll Detail Engine)',
  '{t("admin.payroll.title")} (Payroll Detail Engine)'
);
content = content.replace(
  '版本 V{currentRun.version}',
  '{t("admin.payroll.versionBadge", { version: currentRun.version })}'
);
content = content.replace(
  '基于排班、考勤、已审批加班 (50฿/h)、请假扣款、泰国社保 (SSO 5%) 与手工细项生成可审计工资条',
  '{t("admin.payroll.desc")}'
);

// Buttons
content = content.replace('>泰国社保 (SSO)<', '>{t("admin.payroll.ssoBtn")}<');
content = content.replace('>个人所得税 (PIT)<', '>{t("admin.payroll.pitBtn")}<');
content = content.replace('>扣款与加班策略<', '>{t("admin.payroll.policyBtn")}<');
content = content.replace('{items.length === 0 ? "生成工资" : "重新核算 (Recalculate)"}', '{items.length === 0 ? t("admin.payroll.generate") : t("admin.payroll.recalculate")}');
content = content.replace('>标记复核 (Review)<', '>{t("admin.payroll.markReview")}<');
content = content.replace('>批准审批 (Approve)<', '>{t("admin.payroll.approve")}<');
content = content.replace('>解除封盘 (Unlock)<', '>{t("admin.payroll.unlock")}<');
content = content.replace('>封盘锁定 (Lock)<', '>{t("admin.payroll.lock")}<');
content = content.replace('>发放确认 (Mark Paid)<', '>{t("admin.payroll.markPaid")}<');
content = content.replace('{batchIssuing ? "正在签发..." : "批量签发工资单"}', '{batchIssuing ? t("admin.payroll.issuingPayslips") : t("admin.payroll.issuePayslips")}');
content = content.replace('>导出 CSV<', '>{t("admin.payroll.exportCsv")}<');

// Negative Net Pay Banner
content = content.replace(
  '发现 {negativeNetPayCount} 位员工实发工资小于 0 或需要人工复核 (Negative Net Pay / Review Required)',
  '{t("admin.payroll.negativeWarning", { count: negativeNetPayCount })}'
);
content = content.replace(
  '请点击对应员工的「明细与调整」查看异常原因并进行手工细项补偿或调整，确保发薪数据合规准确。',
  '{t("admin.payroll.negativeWarningDesc")}'
);

// Overview Summary Cards
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">核算员工数</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.headcount")}</div>');
content = content.replace('{items.length} 人', '{items.length} {t("employees.personUnit")}');
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">应发总额</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.gross")}</div>');
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">社保代扣 (5%)</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.ssoEmployee")}</div>');
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">个税代扣</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.pit")}</div>');
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">扣款总额</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.deductions")}</div>');
content = content.replace('<div className="text-xs font-semibold text-slate-800 dark:text-slate-200">实发总额 (净发)</div>', '<div className="text-xs font-semibold text-slate-800 dark:text-slate-200">{t("admin.payroll.stats.net")}</div>');
content = content.replace('<div className="text-xs font-medium text-slate-600 dark:text-slate-400">雇主社保统筹</div>', '<div className="text-xs font-medium text-slate-600 dark:text-slate-400">{t("admin.payroll.stats.ssoEmployer")}</div>');

// Payroll Table Headers & Subtitle
content = content.replace('<span>{monthISO} 月度工资条列表</span>', '<span>{t("admin.payroll.table.title", { month: monthISO })}</span>');
content = content.replace(
  '加班基准: 50 ฿/小时 · 泰国社保 (SSO 5%) · 泰国个税年化预扣 (PIT 2026)',
  '{t("admin.payroll.table.rateDesc")}'
);
content = content.replace(
  '基于排班、考勤、已审批加班、请假旷工、社保 (SSO) 与个税预扣 (PIT) 生成完整可审计工资条',
  '{t("admin.payroll.table.subdesc")}'
);

content = content.replace('<Th>员工姓名</Th>', '<Th>{t("admin.payroll.col.name")}</Th>');
content = content.replace('<Th className="text-right">基本工资</Th>', '<Th className="text-right">{t("admin.payroll.col.baseSalary")}</Th>');
content = content.replace('<Th className="text-right">加班费</Th>', '<Th className="text-right">{t("admin.payroll.col.overtime")}</Th>');
content = content.replace('<Th className="text-right">社保代扣</Th>', '<Th className="text-right">{t("admin.payroll.col.sso")}</Th>');
content = content.replace('<Th className="text-right">个税代扣</Th>', '<Th className="text-right">{t("admin.payroll.col.pit")}</Th>');
content = content.replace('<Th className="text-right">扣款合计</Th>', '<Th className="text-right">{t("admin.payroll.col.totalDeductions")}</Th>');
content = content.replace('<Th className="text-right">实发工资</Th>', '<Th className="text-right">{t("admin.payroll.col.netPay")}</Th>');
content = content.replace('<Th className="text-center">状态 / 复核</Th>', '<Th className="text-center">{t("admin.payroll.col.statusReview")}</Th>');
content = content.replace('<Th className="text-right">操作</Th>', '<Th className="text-right">{t("admin.payroll.col.action")}</Th>');

content = content.replace('需人工复核', '{t("admin.payroll.needReviewBadge")}');
content = content.replace('<Receipt className="h-3.5 w-3.5 mr-1 text-emerald-600 dark:text-emerald-400" />\n                          工资单', '<Receipt className="h-3.5 w-3.5 mr-1 text-emerald-600 dark:text-emerald-400" />\n                          {t("admin.payroll.viewPayslip")}');
content = content.replace('明细与调整 ({lineCount})', '{t("admin.payroll.detailsAndAdjust", { count: lineCount })}');
content = content.replace('当前月份暂无核算数据，请点击右上角「生成工资」开始计算。', '{t("admin.payroll.noData")}');

// Drilldown Modal
content = content.replace(
  'title={`工资明细与工程调整 — ${openItem ? nameOf(openItem.userId) : ""}`}',
  'title={openItem ? t("admin.payroll.modal.drilldownTitle", { name: nameOf(openItem.userId) }) : ""}'
);
content = content.replace(
  '`${openItem.monthISO} · 实发总计: ${formatCNYFromCents(openItem.netPayCents)}`',
  '`${openItem.monthISO} · ${t("admin.payroll.col.netPay")}: ${formatCNYFromCents(openItem.netPayCents)}`'
);

content = content.replace('>解锁该员工<', '>{t("admin.payroll.modal.unlockEmployee")}<');
content = content.replace('>单独锁定<', '>{t("admin.payroll.modal.lockEmployee")}<');
content = content.replace('>假期折现 (Cash Out)<', '>{t("admin.payroll.modal.cashOutBtn")}<');
content = content.replace(
  '<span>该工资条已处于锁定状态 ({openItem.lockReason || "已封盘"})。若需修改明细项，请先点击下方解锁。</span>',
  '<span>{t("admin.payroll.modal.lockedNotice", { reason: openItem.lockReason || t("admin.payroll.status.LOCKED") })}</span>'
);

content = content.replace('<span className="text-slate-500 dark:text-slate-400">已审批加班</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.approvedOtMinutes")}</span>');
content = content.replace('{openItem.approvedOtMinutes || 0} 分钟', '{openItem.approvedOtMinutes || 0} {t("approvals.minsUnit")}');
content = content.replace('{openItem?.paidLeaveDays ?? 0} 天', '{openItem?.paidLeaveDays ?? 0} {t("common.dayUnit")}');
content = content.replace('{openItem?.unpaidLeaveDays ?? 0} 天', '{openItem?.unpaidLeaveDays ?? 0} {t("common.dayUnit")}');
content = content.replace('{openItem?.missingDays ?? 0} 天', '{openItem?.missingDays ?? 0} {t("common.dayUnit")}');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">迟到时长</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.lateMinutes")}</span>');
content = content.replace('{openItem.lateMinutes ?? 0} 分钟', '{openItem.lateMinutes ?? 0} {t("approvals.minsUnit")}');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">早退时长</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.earlyMinutes")}</span>');
content = content.replace('{openItem.earlyLeaveMinutes ?? 0} 分钟', '{openItem.earlyLeaveMinutes ?? 0} {t("approvals.minsUnit")}');

// SSO Snapshot
content = content.replace('<span>泰国社会保险 (SSO / ประกันสังคม) 核算快照</span>', '<span>{t("admin.payroll.modal.ssoSnapshotTitle")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">核算计费基数</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.ssoWageBase")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">员工个人代扣 (5%)</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.ssoEmployeeDeduct")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">雇主法定统筹 (5%)</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.ssoEmployerContrib")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">雇主责任类型</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.ssoLiabilityType")}</span>');
content = content.replace('<div className="font-medium text-slate-700 dark:text-slate-300">法定企业社保负债 (Liability)</div>', '<div className="font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.modal.ssoLiabilityValue")}</div>');

// PIT Snapshot
content = content.replace('<span>泰国个人所得税 (PIT / ภาษีเงินได้) 年化预扣快照</span>', '<span>{t("admin.payroll.modal.pitSnapshotTitle")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">当期应税收入</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitPeriodIncome")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">推算年度应税总额</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitAnnualGross")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">法定费用减免 (50%)</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitExpenseDeduct")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">个人及家庭免税额</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitPersonalAllowance")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">社保扣除 (SSO)</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitSsoDeduct")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">年度净应纳税所得额</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitNetTaxable")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">全年预计应纳个税</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitAnnualTax")}</span>');
content = content.replace('<span className="text-slate-500 dark:text-slate-400">本期实际预扣个税</span>', '<span className="text-slate-500 dark:text-slate-400">{t("admin.payroll.modal.pitPeriodTax")}</span>');
content = content.replace('暂无快照或月度收入在起征点以下 (免税)。实际代扣金额:', '{t("admin.payroll.modal.pitExempt")}');

// Line Items Section
content = content.replace('<span>payroll_line_items (可审计工资细项)</span>', '<span>{t("admin.payroll.lineItems.header")}</span>');
content = content.replace('>添加调整项<', '>{t("admin.payroll.lineItems.addBtn")}<');
content = content.replace('<Th>项目名称 / 来源</Th>', '<Th>{t("admin.payroll.lineItems.colName")}</Th>');
content = content.replace('<Th>分类</Th>', '<Th>{t("admin.payroll.lineItems.colCategory")}</Th>');
content = content.replace('<Th>计算基数 / 数量</Th>', '<Th>{t("admin.payroll.lineItems.colBaseQty")}</Th>');
content = content.replace('<Th className="text-right">金额</Th>', '<Th className="text-right">{t("admin.payroll.lineItems.colAmount")}</Th>');
content = content.replace('<Th className="text-center">属性</Th>', '<Th className="text-center">{t("admin.payroll.lineItems.colAttr")}</Th>');
content = content.replace('<Th className="text-right">操作</Th>', '<Th className="text-right">{t("admin.payroll.lineItems.colActions")}</Th>');

content = content.replace('依据: {li.adjustmentReason}', '{t("admin.payroll.lineItems.basis")}{li.adjustmentReason}');
content = content.replace('手工 (MANUAL)', '{t("admin.payroll.lineItems.manualBadge")}');
content = content.replace('已覆盖 (ADJUSTED)', '{t("admin.payroll.lineItems.adjustedBadge")}');
content = content.replace('系统自动 (AUTO)', '{t("admin.payroll.lineItems.autoBadge")}');
content = content.replace('"管理员删除细项"', 't("common.delete")');

// Add Line Item Sub-Form
content = content.replace('新增手工细项 / 奖惩调整', '{t("admin.payroll.addLineItem.title")}');
content = content.replace('细项类型 (Line Item Type)', '{t("admin.payroll.addLineItem.typeLabel")}');
content = content.replace(
  `{LINE_ITEM_TYPES.map(t => (
                      <option key={t.type} value={t.type}>
                        {t.label}
                      </option>
                    ))}`,
  `{LINE_ITEM_CONFIGS.map(cfg => (
                      <option key={cfg.type} value={cfg.type}>
                        {t(cfg.key)}
                      </option>
                    ))}`
);
content = content.replace('细项标题说明', '{t("admin.payroll.addLineItem.titleLabel")}');
content = content.replace('placeholder="例如：技术项目奖金 / 补扣打卡"', 'placeholder={t("admin.payroll.addLineItem.titlePlaceholder")}');
content = content.replace('调整金额 (元)', '{t("admin.payroll.addLineItem.amountLabel")}');
content = content.replace('调整依据与原因 (Audit Reason Required)', '{t("admin.payroll.addLineItem.reasonLabel")}');
content = content.replace('placeholder="请输入调整审批依据，例如：经总经理特批项目里程碑奖金"', 'placeholder={t("admin.payroll.addLineItem.reasonPlaceholder")}');
content = content.replace('>确认添加<', '>{t("admin.payroll.addLineItem.submit")}<');

// Edit Line Item Sub-Form
content = content.replace('修改细项金额: {editingLineItem.title}', '{t("admin.payroll.editLineItem.title", { title: editingLineItem.title })}');
content = content.replace('修改后金额 (元)', '{t("admin.payroll.editLineItem.newAmount")}');
content = content.replace('修改原因 (Audit Reason)', '{t("admin.payroll.editLineItem.reason")}');
content = content.replace('placeholder="例如：核实排班异常后调整扣款金额"', 'placeholder={t("admin.payroll.editLineItem.reasonPlaceholder")}');
content = content.replace('>保存修改<', '>{t("admin.payroll.editLineItem.submit")}<');

// Cash Out Dialog
content = content.replace('title="折现未休年假 (Cash Out Unused Leave)"', 'title={t("admin.payroll.cashOut.title")}');
content = content.replace('description="折现将核减员工年假账本余额并计入当月工资条作为未休假津贴发放"', 'description={t("admin.payroll.cashOut.desc")}');
content = content.replace('折现天数 (天)', '{t("admin.payroll.cashOut.daysLabel")}');
content = content.replace('折现说明 / 依据', '{t("admin.payroll.cashOut.reasonLabel")}');
content = content.replace('>确认折现发放<', '>{t("admin.payroll.cashOut.submit")}<');

// Policy Settings Modal
content = content.replace('title="考勤扣款与加班规则策略配置 (Payroll Attendance Policy)"', 'title={t("admin.payroll.policyModal.title")}');
content = content.replace('description="统一配置迟到、早退、缺勤旷工扣款公式及加班费计算基准"', 'description={t("admin.payroll.policyModal.desc")}');
content = content.replace('1. 加班费率规则 (Company Overtime Rate)', '{t("admin.payroll.policyModal.otTitle")}');
content = content.replace('固定费率: <span className="font-semibold text-emerald-700 dark:text-emerald-400">50 THB / 小时</span> (5000 泰铢分/小时)', '{t("admin.payroll.policyModal.otRate")}');
content = content.replace('公式: OT_PAY = approvedOtMinutes / 60 × 50 ฿', '{t("admin.payroll.policyModal.otFormula")}');
content = content.replace('2. 迟到扣款策略 (Late Deduction Policy)', '{t("admin.payroll.policyModal.lateTitle")}');
content = content.replace('按迟到分钟扣款 (PER_MINUTE - 推荐)', '{t("admin.payroll.policyModal.latePerMin")}');
content = content.replace('按次固定扣款 (FIXED_PER_OCCURRENCE)', '{t("admin.payroll.policyModal.lateFixed")}');
content = content.replace('<option value="NO_DEDUCTION">不扣款 (NO_DEDUCTION)</option>', '<option value="NO_DEDUCTION">{t("admin.payroll.policyModal.lateNone")}</option>');
content = content.replace('每分钟扣款金额 (泰铢/分钟)', '{t("admin.payroll.policyModal.ratePerMinLabel")}');
content = content.replace('3. 早退扣款策略 (Early Leave Policy)', '{t("admin.payroll.policyModal.earlyTitle")}');
content = content.replace('按早退分钟扣款 (PER_MINUTE)', '{t("admin.payroll.policyModal.earlyPerMin")}');
content = content.replace('4. 缺勤与无薪假扣款公式', '{t("admin.payroll.policyModal.absenceTitle")}');
content = content.replace('日薪基准: <span className="font-mono font-medium text-slate-900 dark:text-slate-200">基本工资 / 26 天</span>', '{t("admin.payroll.policyModal.dailySalaryBase")}');
content = content.replace('缺勤旷工扣款 = 缺勤天数 × 日薪；无薪假扣款 = 无薪天数 × 日薪。', '{t("admin.payroll.policyModal.absenceFormula")}');
content = content.replace('>保存策略配置<', '>{t("admin.payroll.policyModal.saveBtn")}<');

// Lock Dialog
content = content.replace('title={`封盘锁定 ${monthISO} 全月工资`}', 'title={t("admin.payroll.lockModal.title", { month: monthISO })}');
content = content.replace('description="封盘后所有员工工资单与细项将变为只读锁定状态，防止后续误修改。"', 'description={t("admin.payroll.lockModal.desc")}');
content = content.replace('请输入封盘审计原因 (Lock Reason Required):', '{t("admin.payroll.lockModal.reasonLabel")}');
content = content.replace('placeholder="例如：2026年08月全员工资审核完成，入账封盘"', 'placeholder={t("admin.payroll.lockReasonDefault")}');
content = content.replace('>确认封盘锁定<', '>{t("admin.payroll.lockModal.submit")}<');

// Unlock Dialog
content = content.replace('title={`解除封盘 ${monthISO} 工资`}', 'title={t("admin.payroll.unlockModal.title", { month: monthISO })}');
content = content.replace('description="解除封盘将允许对该月份的工资条和明细进行重新核算或手工微调。"', 'description={t("admin.payroll.unlockModal.desc")}');
content = content.replace('请输入解锁原因 (Unlock Reason Required):', '{t("admin.payroll.unlockModal.reasonLabel")}');
content = content.replace('placeholder="例如：核实补发员工加班津贴，需要重新核算"', 'placeholder={t("admin.payroll.unlockReasonDefault")}');
content = content.replace('>确认解除封盘<', '>{t("admin.payroll.unlockModal.submit")}<');

// Review Dialog
content = content.replace('title={`工资复核确认 ${monthISO}`}', 'title={t("admin.payroll.reviewModal.title", { month: monthISO })}');
content = content.replace('description="将该月薪资运行状态标记为已复核 (REVIEWED)"', 'description={t("admin.payroll.reviewModal.desc")}');
content = content.replace('复核意见与说明 (Review Note):', '{t("admin.payroll.reviewModal.noteLabel")}');
content = content.replace('>确认复核完成<', '>{t("admin.payroll.reviewModal.submit")}<');

// Approve Dialog
content = content.replace('title={`工资审批确认 ${monthISO}`}', 'title={t("admin.payroll.approveModal.title", { month: monthISO })}');
content = content.replace('description="将该月薪资运行状态标记为已审批生效 (APPROVED)"', 'description={t("admin.payroll.approveModal.desc")}');
content = content.replace('审批意见与批注 (Approval Note):', '{t("admin.payroll.approveModal.noteLabel")}');
content = content.replace('>确认审批通过<', '>{t("admin.payroll.approveModal.submit")}<');

// Pay Dialog
content = content.replace('title={`全员薪资发放确认 ${monthISO}`}', 'title={t("admin.payroll.payModal.title", { month: monthISO })}');
content = content.replace('description="将该月薪资标记为已发放完毕 (PAID) 并永久封存"', 'description={t("admin.payroll.payModal.desc")}');
content = content.replace('发放凭证/批注 (Payment Note):', '{t("admin.payroll.payModal.noteLabel")}');
content = content.replace('>确认发薪完成<', '>{t("admin.payroll.payModal.submit")}<');

// SSO Engine Dialog
content = content.replace('title="泰国社会保险政策配置 (Thailand Social Security Policy Engine)"', 'title={t("admin.payroll.ssoModal.title")}');
content = content.replace('description="支持多版本生效区间、法定费率及基数上下限阶梯配置（如2026年上限调整至17,500 THB）"', 'description={t("admin.payroll.ssoModal.desc")}');
content = content.replace('>新建政策版本<', '>{t("admin.payroll.ssoModal.createVersion")}<');
content = content.replace('<span>添加新版本政策规则 (Versioned SSO Policy)</span>', '<span>{t("admin.payroll.ssoModal.addVersionTitle")}</span>');
content = content.replace('政策唯一 ID (Policy ID)', '{t("admin.payroll.ssoModal.policyIdLabel")}');
content = content.replace('政策名称 (Name)', '{t("admin.payroll.ssoModal.policyNameLabel")}');
content = content.replace('社保条款分类 (Section)', '{t("admin.payroll.ssoModal.sectionLabel")}');
content = content.replace('员工缴费率 (%)', '{t("admin.payroll.ssoModal.employeeRateLabel")}');
content = content.replace('雇主统筹率 (%)', '{t("admin.payroll.ssoModal.employerRateLabel")}');
content = content.replace('计费基数下限 (最低 THB)', '{t("admin.payroll.ssoModal.minBaseLabel")}');
content = content.replace('计费基数上限 (封顶 THB，如 17500)', '{t("admin.payroll.ssoModal.maxBaseLabel")}');
content = content.replace('生效起始日期 (Effective From)', '{t("admin.payroll.ssoModal.effectiveFromLabel")}');
content = content.replace('生效终止日期 (留空表示持续有效)', '{t("admin.payroll.ssoModal.effectiveToLabel")}');
content = content.replace('属于政府特别阶段性降费减免政策 (Temporary Reduction)', '{t("admin.payroll.ssoModal.isTempReduction")}');
content = content.replace('政策备注与说明', '{t("admin.payroll.ssoModal.notesLabel")}');
content = content.replace('placeholder="例如：2026年泰国社保最高计税基数提升至 17,500 泰铢"', 'placeholder={t("admin.payroll.ssoModal.notesLabel")}');
content = content.replace('>保存并生效政策<', '>{t("admin.payroll.ssoModal.savePolicy")}<');
content = content.replace('现有社保政策版本清单 (Policy Versions)', '{t("admin.payroll.ssoModal.versionListTitle")}');
content = content.replace('阶段减免', '{t("admin.payroll.ssoModal.tempReductionBadge")}');
content = content.replace('<span>员工费率: </span>', '<span>{t("admin.payroll.ssoModal.rateEmployee")}</span>');
content = content.replace('<span>雇主费率: </span>', '<span>{t("admin.payroll.ssoModal.rateEmployer")}</span>');
content = content.replace('<span>计费基数区间: </span>', '<span>{t("admin.payroll.ssoModal.baseRange")}</span>');
content = content.replace('<span>生效周期: </span>', '<span>{t("admin.payroll.ssoModal.effectivePeriod")}</span>');
content = content.replace('pol.effectiveTo || "长期有效"', 'pol.effectiveTo || t("admin.payroll.ssoModal.permanent")');

// PIT Modal
content = content.replace('title="泰国个人所得税政策版本与起征阶梯 (Thailand PIT Policy & Brackets)"', 'title={t("admin.payroll.pitModal.title")}');
content = content.replace('description="查看与维护泰国个人所得税预扣法案参数（50%费用扣除最高10万、个人6万免税额、35%超额累进税率表）"', 'description={t("admin.payroll.pitModal.desc")}');
content = content.replace('当前启用的泰国税务局 (Revenue Department) 累计年化个税政策', '{t("admin.payroll.pitModal.activePolicyDesc")}');
content = content.replace('>新增个税政策版本<', '>{t("admin.payroll.pitModal.createVersion")}<');
content = content.replace('新建/配置个税政策版本', '{t("admin.payroll.pitModal.formTitle")}');
content = content.replace('政策名称', '{t("admin.payroll.pitModal.policyName")}');
content = content.replace('适用税务年度 (Tax Year)', '{t("admin.payroll.pitModal.taxYear")}');
content = content.replace('生效起始日期 (Effective From)', '{t("admin.payroll.pitModal.effectiveFrom")}');
content = content.replace('法定费用扣除比例 (标准 50%)', '{t("admin.payroll.pitModal.expenseRate")}');
content = content.replace('费用扣除上限 (THB, 标准 100,000)', '{t("admin.payroll.pitModal.expenseMax")}');
content = content.replace('纳税人个人免税额 (THB, 60,000)', '{t("admin.payroll.pitModal.personalAllowance")}');
content = content.replace('配偶免税额 (THB, 60,000)', '{t("admin.payroll.pitModal.spouseAllowance")}');
content = content.replace('子女抚养免税额 (THB/人, 30,000)', '{t("admin.payroll.pitModal.childAllowance")}');
content = content.replace('父母赡养免税额 (THB/人, 30,000)', '{t("admin.payroll.pitModal.parentAllowance")}');
content = content.replace('placeholder="例如：泰国税务局 2026 年度标准个人所得税政策"', 'placeholder={t("admin.payroll.pitModal.notes")}');
content = content.replace('>保存个税政策<', '>{t("admin.payroll.pitModal.save")}<');
content = content.replace('现行法定税率阶梯 (Progressive PIT Tax Brackets)', '{t("admin.payroll.pitModal.bracketsListTitle")}');
content = content.replace('<span>法定费用减除: </span>', '<span>{t("admin.payroll.pitModal.expenseDeductSummary")}</span>');
content = content.replace('<span>个人免税额: </span>', '<span>{t("admin.payroll.pitModal.personalAllowanceSummary")}</span>');
content = content.replace('<span>配偶/子女免税额: </span>', '<span>{t("admin.payroll.pitModal.spouseChildSummary")}</span>');
content = content.replace('<span>预扣算法: </span>', '<span>{t("admin.payroll.pitModal.methodSummary")}</span>');
content = content.replace('<th className="p-2 font-medium">级数</th>', '<th className="p-2 font-medium">{t("admin.payroll.pitModal.colBracketLevel")}</th>');
content = content.replace('<th className="p-2 font-medium">净年应纳税所得额区间 (THB)</th>', '<th className="p-2 font-medium">{t("admin.payroll.pitModal.colBracketRange")}</th>');
content = content.replace('<th className="p-2 text-right font-medium">税率</th>', '<th className="p-2 text-right font-medium">{t("admin.payroll.pitModal.colBracketRate")}</th>');
content = content.replace('formatCNYFromCents(b.maxNetIncomeCents) : "以上"', 'formatCNYFromCents(b.maxNetIncomeCents) : t("admin.payroll.pitModal.levelAbove")');
content = content.replace('`第 ${bIdx + 1} 级`', 't("admin.payroll.pitModal.levelPrefix", { level: bIdx + 1 })');

// Payslip Modal Title
content = content.replace(
  'title={previewPayslipItem ? `官方工资单预览 — ${previewPayslipItem.employeeSnapshot.name} (${previewPayslipItem.monthISO})` : "工资单"}',
  'title={previewPayslipItem ? t("admin.payroll.payslipPreviewTitle", { name: previewPayslipItem.employeeSnapshot.name, month: previewPayslipItem.monthISO }) : t("admin.payroll.viewPayslip")}'
);

// Any leftover standard buttons like 取消 / 关闭
content = content.replaceAll('>取消<', '>{t("action.cancel")}<');
content = content.replaceAll('>关闭<', '>{t("action.close")}<');

fs.writeFileSync('src/pages/admin/Payroll.tsx', content, 'utf8');
console.log('Successfully updated src/pages/admin/Payroll.tsx with full i18n support!');
