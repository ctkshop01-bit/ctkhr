import fs from 'fs';

let content = fs.readFileSync('src/pages/admin/Payroll.tsx', 'utf8');

// Replace button texts with newlines
content = content.replace(
  '<Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />\n            泰国社保 (SSO)',
  '<Building2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />\n            {t("admin.payroll.ssoBtn")}'
);

content = content.replace(
  '<Receipt className="h-4 w-4 text-sky-600 dark:text-sky-400" />\n            个人所得税 (PIT)',
  '<Receipt className="h-4 w-4 text-sky-600 dark:text-sky-400" />\n            {t("admin.payroll.pitBtn")}'
);

content = content.replace(
  '<Settings2 className="h-4 w-4" />\n            扣款与加班策略',
  '<Settings2 className="h-4 w-4" />\n            {t("admin.payroll.policyBtn")}'
);

content = content.replace(
  '<ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />\n              标记复核 (Review)',
  '<ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />\n              {t("admin.payroll.markReview")}'
);

content = content.replace(
  '<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />\n              批准审批 (Approve)',
  '<CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />\n              {t("admin.payroll.approve")}'
);

content = content.replace(
  '<Unlock className="h-4 w-4" />\n              解除封盘 (Unlock)',
  '<Unlock className="h-4 w-4" />\n              {t("admin.payroll.unlock")}'
);

content = content.replace(
  '<Lock className="h-4 w-4" />\n              封盘锁定 (Lock)',
  '<Lock className="h-4 w-4" />\n              {t("admin.payroll.lock")}'
);

content = content.replace(
  '<Send className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />\n              发放确认 (Mark Paid)',
  '<Send className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />\n              {t("admin.payroll.markPaid")}'
);

content = content.replace(
  '<Download className="h-4 w-4" />\n            导出 CSV',
  '<Download className="h-4 w-4" />\n            {t("admin.payroll.exportCsv")}'
);

content = content.replace(
  'unlockReason: "单独解锁员工工资条"',
  'unlockReason: t("admin.payroll.modal.unlockEmployee")'
);

content = content.replace(
  '<Unlock className="h-4 w-4" />\n                    解锁该员工',
  '<Unlock className="h-4 w-4" />\n                    {t("admin.payroll.modal.unlockEmployee")}'
);

content = content.replace(
  'lockReason: "单独锁定员工工资条"',
  'lockReason: t("admin.payroll.modal.lockEmployee")'
);

content = content.replace(
  '<Lock className="h-4 w-4" />\n                    单独锁定',
  '<Lock className="h-4 w-4" />\n                    {t("admin.payroll.modal.lockEmployee")}'
);

content = content.replace(
  '<Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" />\n                  假期折现 (Cash Out)',
  '<Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" />\n                  {t("admin.payroll.modal.cashOutBtn")}'
);

content = content.replace(
  '<Plus className="h-4 w-4" />\n                  添加调整项',
  '<Plus className="h-4 w-4" />\n                  {t("admin.payroll.lineItems.addBtn")}'
);

content = content.replace(
  '<Plus className="h-4 w-4" />\n                  新建政策版本',
  '<Plus className="h-4 w-4" />\n                  {t("admin.payroll.ssoModal.createVersion")}'
);

content = content.replace(
  '<Plus className="h-4 w-4" />\n                新增个税政策版本',
  '<Plus className="h-4 w-4" />\n                {t("admin.payroll.pitModal.createVersion")}'
);

// Generic button text replacements
content = content.replace(
  '<Button onClick={handleAddLineItem}>\n                    确认添加\n                  </Button>',
  '<Button onClick={handleAddLineItem}>\n                    {t("admin.payroll.addLineItem.submit")}\n                  </Button>'
);

content = content.replace(
  '<Button onClick={handleUpdateLineItem}>\n                    保存修改\n                  </Button>',
  '<Button onClick={handleUpdateLineItem}>\n                    {t("admin.payroll.editLineItem.submit")}\n                  </Button>'
);

content = content.replace(
  '<Button onClick={handleCashOutLeave}>\n              确认折现发放\n            </Button>',
  '<Button onClick={handleCashOutLeave}>\n              {t("admin.payroll.cashOut.submit")}\n            </Button>'
);

content = content.replace(
  '<Button onClick={handleSavePolicy}>\n              保存策略配置\n            </Button>',
  '<Button onClick={handleSavePolicy}>\n              {t("admin.payroll.policyModal.saveBtn")}\n            </Button>'
);

content = content.replace(
  '确认封盘锁定\n            </Button>',
  '{t("admin.payroll.lockModal.submit")}\n            </Button>'
);

content = content.replace(
  '确认解除封盘\n            </Button>',
  '{t("admin.payroll.unlockModal.submit")}\n            </Button>'
);

content = content.replace(
  '确认复核完成\n            </Button>',
  '{t("admin.payroll.reviewModal.submit")}\n            </Button>'
);

content = content.replace(
  '确认审批通过\n            </Button>',
  '{t("admin.payroll.approveModal.submit")}\n            </Button>'
);

content = content.replace(
  '确认发薪完成\n            </Button>',
  '{t("admin.payroll.payModal.submit")}\n            </Button>'
);

content = content.replace(
  '保存并生效政策\n                </Button>',
  '{t("admin.payroll.ssoModal.savePolicy")}\n                </Button>'
);

content = content.replace(
  '保存个税政策\n                </Button>',
  '{t("admin.payroll.pitModal.save")}\n                </Button>'
);

// Replace any remaining >\s*取消\s*<
content = content.replace(/>\s*取消\s*</g, '>{t("action.cancel")}<');
content = content.replace(/>\s*关闭\s*</g, '>{t("action.close")}<');

// Options in SSO & Policies
content = content.replace(
  '<option value="NO_DEDUCTION">不扣款 (NO_DEDUCTION)</option>',
  '<option value="NO_DEDUCTION">{t("admin.payroll.policyModal.earlyNone")}</option>'
);

content = content.replace(
  '<label className="text-xs font-medium text-slate-700 dark:text-slate-300">每分钟扣款金额 (泰铢/分钟)</label>',
  '<label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t("admin.payroll.policyModal.ratePerMinLabel")}</label>'
);

content = content.replace(
  '<option value="SECTION_33">Section 33 (普通雇员)</option>',
  '<option value="SECTION_33">Section 33</option>'
);
content = content.replace(
  '<option value="SECTION_39">Section 39 (自愿参保)</option>',
  '<option value="SECTION_39">Section 39</option>'
);
content = content.replace(
  '<option value="SECTION_40">Section 40 (自由职业)</option>',
  '<option value="SECTION_40">Section 40</option>'
);

content = content.replace(
  'setSsoError(err instanceof Error ? err.message : "保存政策失败");',
  'setSsoError(err instanceof Error ? err.message : t("errors.GENERIC"));'
);

content = content.replace(
  'setTaxError(err instanceof Error ? err.message : "保存个税政策失败");',
  'setTaxError(err instanceof Error ? err.message : t("errors.GENERIC"));'
);

content = content.replace(
  '<label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">政策备注与说明</label>',
  '<label className="text-slate-700 dark:text-slate-400 font-medium block mb-1">{t("admin.payroll.pitModal.notes")}</label>'
);

content = content.replace(
  '{ minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (免税 / Exempt)" }',
  '{ minNetIncomeCents: 0, maxNetIncomeCents: 15000000, rate: 0.0, label: "0 – 150,000 THB (Exempt)" }'
);

content = content.replace(
  '{pol.taxYear} 年度',
  '{pol.taxYear}'
);

content = content.replace(
  '{Math.round((pol.expenseDeductionRate || pol.standardExpenseRate || 0.5) * 100)}% (最高 {formatCNYFromCents(pol.expenseDeductionMaximumCents || pol.standardExpenseMaxCents || 10000000)})',
  '{Math.round((pol.expenseDeductionRate || pol.standardExpenseRate || 0.5) * 100)}% (Max {formatCNYFromCents(pol.expenseDeductionMaximumCents || pol.standardExpenseMaxCents || 10000000)})'
);

content = content.replace(
  'reason: "管理员作废重开"',
  'reason: "Void and reissue"'
);

fs.writeFileSync('src/pages/admin/Payroll.tsx', content, 'utf8');
console.log('Cleaned remaining payroll strings in src/pages/admin/Payroll.tsx!');
