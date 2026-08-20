import fs from 'fs';

let content = fs.readFileSync('src/pages/admin/Approvals.tsx', 'utf8');

// Replace remaining hardcoded Chinese strings in Approvals.tsx
content = content.replace(
  `{log.decision === "approved" ? "已通过" : "已驳回"}`,
  `{log.decision === "approved" ? t("admin.approvals.logApproved") : t("admin.approvals.logRejected")}`
);

content = content.replace(
  `待审批: {pendingLeave.length} 项 · 批准后自动联动更新考勤与请假台账`,
  `{t("admin.approvals.pendingLeaveDesc", { count: pendingLeave.length })}`
);

content = content.replace(
  `placeholder="搜索员工姓名..."`,
  `placeholder={t("admin.approvals.searchEmpPH")}`
);

content = content.replace(
  `<option value="cancellation_requested">撤销申请待审批</option>`,
  `<option value="cancellation_requested">{t("admin.approvals.filterCancelReq")}</option>`
);

content = content.replace(
  `{mins} 分钟 ({r.hours} 小时)`,
  `{mins} {t("admin.approvals.minsUnit")} ({r.hours} {t("admin.approvals.hoursUnit")})`
);

content = content.replace(
  `理由：{r.reason}`,
  `{t("admin.approvals.reasonPrefix")}{r.reason}`
);

content = content.replace(
  `撤销申请原因：{r.cancellationReason}`,
  `{t("admin.approvals.cancelReasonPrefix")}{r.cancellationReason}`
);

content = content.replace(
  `<span>附件：{r.attachmentName}</span>`,
  `<span>{t("admin.approvals.attachmentPrefix")}{r.attachmentName}</span>`
);

content = content.replace(
  `审批批注：{r.reviewNote}`,
  `{t("admin.approvals.reviewNotePrefix")}{r.reviewNote}`
);

content = content.replace(
  `? "撤销待审批"`,
  `? t("admin.approvals.cancelPendingBadge")`
);

content = content.replace(
  `统一加班费标准：50 THB / 小时 · 仅批准时长计入工资核算`,
  `{t("admin.approvals.otStandardSub")}`
);

content = content.replace(
  `<option value="all">全部状态</option>\n                  <option value="pending">待审批</option>\n                  <option value="approved">已批准</option>\n                  <option value="rejected">已驳回</option>`,
  `<option value="all">{t("admin.approvals.filterAll")}</option>\n                  <option value="pending">{t("admin.approvals.filterPending")}</option>\n                  <option value="approved">{t("admin.approvals.filterApproved")}</option>\n                  <option value="rejected">{t("admin.approvals.filterRejected")}</option>`
);

content = content.replace(
  `申报时长：<span className="font-semibold text-slate-900 dark:text-slate-100">{actualMins} 分钟</span> ({(actualMins / 60).toFixed(2)}h)`,
  `{t("admin.approvals.claimedDuration")}<span className="font-semibold text-slate-900 dark:text-slate-100">{actualMins} {t("admin.approvals.minsUnit")}</span> ({(actualMins / 60).toFixed(2)}h)`
);

content = content.replace(
  `批准时长：<span className="font-bold text-emerald-600 dark:text-emerald-400">{approvedMins} 分钟</span>`,
  `{t("admin.approvals.approvedDuration")}<span className="font-bold text-emerald-600 dark:text-emerald-400">{approvedMins} {t("admin.approvals.minsUnit")}</span>`
);

content = content.replace(
  `<span>\n                            加班费：`,
  `<span>\n                            {t("admin.approvals.otPay")}`
);

content = content.replace(
  `申请理由：{r.reason}`,
  `{t("admin.approvals.otClaimReason")}{r.reason}`
);

content = content.replace(
  `调整说明：{r.adjustmentReason}`,
  `{t("admin.approvals.adjustNote")}{r.adjustmentReason}`
);

content = content.replace(
  `{r.status === "approved" ? "已批准" : r.status === "rejected" ? "已驳回" : "待审批"}`,
  `{r.status === "approved" ? t("admin.approvals.filterApproved") : r.status === "rejected" ? t("admin.approvals.filterRejected") : t("admin.approvals.filterPending")}`
);

content = content.replace(
  `<span>审批</span>`,
  `<span>{t("admin.approvals.reviewBtn")}</span>`
);

content = content.replace(
  `<span>重新审核</span>`,
  `<span>{t("admin.approvals.reReviewBtn")}</span>`
);

content = content.replace(
  `<div className="py-8 text-center text-xs text-slate-400">暂无加班记录</div>`,
  `<div className="py-8 text-center text-xs text-slate-400">{t("admin.approvals.noOtRecords")}</div>`
);

content = content.replace(
  `查看与更正员工每日考勤、迟到、早退及班次记录`,
  `{t("admin.approvals.attSub")}`
);

content = content.replace(
  `placeholder="搜索员工..."`,
  `placeholder={t("admin.approvals.searchEmp")}`
);

content = content.replace(
  `<option value="all">全部考勤</option>\n                  <option value="late">迟到</option>\n                  <option value="early_leave">早退</option>\n                  <option value="missing">缺卡</option>\n                  <option value="normal">正常</option>\n                  <option value="leave">请假</option>`,
  `<option value="all">{t("admin.approvals.attAll")}</option>\n                  <option value="late">{t("admin.approvals.attLate")}</option>\n                  <option value="early_leave">{t("admin.approvals.attEarly")}</option>\n                  <option value="missing">{t("admin.approvals.attMissing")}</option>\n                  <option value="normal">{t("admin.approvals.attNormal")}</option>\n                  <option value="leave">{t("admin.approvals.attLeave")}</option>`
);

content = content.replace(
  `<div className="py-12 text-center text-xs text-slate-400">暂无考勤记录</div>`,
  `<div className="py-12 text-center text-xs text-slate-400">{t("admin.approvals.noAttRecords")}</div>`
);

content = content.replace(
  `<th className="py-2.5 px-4 font-semibold">员工</th>\n                      <th className="py-2.5 px-3 font-semibold">日期</th>\n                      <th className="py-2.5 px-3 font-semibold">班次</th>\n                      <th className="py-2.5 px-3 font-semibold">上班</th>\n                      <th className="py-2.5 px-3 font-semibold">下班</th>\n                      <th className="py-2.5 px-3 font-semibold">迟到/早退</th>\n                      <th className="py-2.5 px-3 font-semibold">状态</th>\n                      <th className="py-2.5 px-4 font-semibold text-right">操作</th>`,
  `<th className="py-2.5 px-4 font-semibold">{t("admin.approvals.thEmp")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thDate")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thShift")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thClockIn")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thClockOut")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thAbnormal")}</th>\n                      <th className="py-2.5 px-3 font-semibold">{t("admin.approvals.thStatus")}</th>\n                      <th className="py-2.5 px-4 font-semibold text-right">{t("admin.approvals.thActions")}</th>`
);

content = content.replace(
  `<span className="text-rose-600 font-medium">迟到 {a.lateMinutes}m </span>`,
  `<span className="text-rose-600 font-medium">{t("admin.approvals.lateMin")} {a.lateMinutes}m </span>`
);

content = content.replace(
  `<span className="text-amber-600 font-medium">早退 {a.earlyLeaveMinutes}m</span>`,
  `<span className="text-amber-600 font-medium">{t("admin.approvals.earlyMin")} {a.earlyLeaveMinutes}m</span>`
);

content = content.replace(
  `<span>更正</span>`,
  `<span>{t("admin.approvals.correctBtn")}</span>`
);

content = content.replace(
  `<Badge tone="warn">{pendingTasks.length} 项待确认</Badge>`,
  `<Badge tone="warn">{pendingTasks.length} {t("admin.approvals.tasksPendingCount")}</Badge>`
);

content = content.replace(
  `<span>{task.taskType === "same_day" ? "当日任务" : "常规任务"}</span>`,
  `<span>{task.taskType === "same_day" ? t("admin.approvals.sameDayTask") : t("admin.approvals.regularTask")}</span>`
);

content = content.replace(
  `alert("根据合规要求，管理员不能审批自己的撤销申请");`,
  `alert(t("admin.approvals.selfReviewErr"));`
);
content = content.replace(
  `alert("根据合规要求，管理员不能审批自己的撤销申请");`,
  `alert(t("admin.approvals.selfReviewErr"));`
);

content = content.replace(
  `驳回撤销申请\n                  </Button>`,
  `{t("admin.approvals.rejectCancelBtn")}\n                  </Button>`
);

content = content.replace(
  `批准撤销并执行冲正\n                  </Button>`,
  `{t("admin.approvals.approveCancelBtn")}\n                  </Button>`
);

content = content.replace(
  `alert("请填写驳回原因");`,
  `alert(t("admin.approvals.rejectReasonReq"));`
);

content = content.replace(
  `alert("根据合规要求，管理员不能审批自己的请假申请");`,
  `alert(t("admin.approvals.selfLeaveErr"));`
);

content = content.replace(
  `if (window.confirm("确定强制作废此已批准请假并执行考勤/额度冲正吗？")) {`,
  `if (window.confirm(t("admin.approvals.forceCancelConfirm"))) {`
);

content = content.replace(
  `db.cancelLeave(openLeave.id, note.trim() || "管理员直接作废并冲正");`,
  `db.cancelLeave(openLeave.id, note.trim() || t("admin.approvals.forceCancelDefault"));`
);

content = content.replace(
  `作废并冲正此请假\n                </Button>`,
  `{t("admin.approvals.forceCancelBtn")}\n                </Button>`
);

content = content.replace(
  `⚠️ 提示：您正在查看自己提交的记录。根据权限隔离规范，无法自批。`,
  `{t("admin.approvals.selfViewWarning")}`
);

content = content.replace(
  `🔔 员工申请撤销已批准请假`,
  `{t("admin.approvals.cancelReqBanner")}`
);

content = content.replace(
  `申请撤销原因：<span className="font-medium text-amber-800 dark:text-amber-300">{openLeave.cancellationReason || "未填写"}</span>`,
  `{t("admin.approvals.cancelReasonTitle")}<span className="font-medium text-amber-800 dark:text-amber-300">{openLeave.cancellationReason || t("admin.approvals.notFilled")}</span>`
);

content = content.replace(
  `提交时间：{formatDateCN(openLeave.cancellationRequestedAt)}`,
  `{t("admin.approvals.submitTimeTitle")}{formatDateCN(openLeave.cancellationRequestedAt)}`
);

content = content.replace(
  `若批准撤销，系统将写入 REVERSAL 冲正流水，并恢复相应考勤状态与请假额度。`,
  `{t("admin.approvals.reversalNote")}`
);

content = content.replace(
  `{openLeave.durationMinutes ?? Math.round(openLeave.hours * 60)} 分钟 ({openLeave.hours} 小时)`,
  `{openLeave.durationMinutes ?? Math.round(openLeave.hours * 60)} {t("admin.approvals.minsUnit")} ({openLeave.hours} {t("admin.approvals.hoursUnit")})`
);

content = content.replace(
  `<span className="text-slate-500 font-semibold">申请时间：</span>`,
  `<span className="text-slate-500 font-semibold">{t("admin.approvals.applyTimeTitle")}</span>`
);

content = content.replace(
  `alert("请填写驳回原因");`,
  `alert(t("admin.approvals.rejectReasonReq"));`
);

content = content.replace(
  `alert("请输入有效的批准分钟数");`,
  `alert(t("admin.approvals.otApprovedMinReq"));`
);

content = content.replace(
  `alert("调整时长时必须填写调整原因");`,
  `alert(t("admin.approvals.otAdjustReasonReq"));`
);

content = content.replace(
  `<span>确认调整并批准</span>`,
  `<span>{t("admin.approvals.confirmAdjustApprove")}</span>`
);

content = content.replace(
  `<span>{t("admin.ot.approve")}（直接按原时长）</span>`,
  `<span>{t("admin.ot.approve")}{t("admin.approvals.approveOriginal")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">申报时间：</span>`,
  `<span className="text-slate-500">{t("admin.approvals.claimTimeTitle")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">实际申报时长：</span>`,
  `<span className="text-slate-500">{t("admin.approvals.claimActualTitle")}</span>`
);

content = content.replace(
  `{openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)} 分钟 (\n                  {((openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)) / 60).toFixed(2)} 小时)`,
  `{openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)} {t("admin.approvals.minsUnit")} (\n                  {((openOvertime.actualMinutes ?? Math.round(openOvertime.hours * 60)) / 60).toFixed(2)} {t("admin.approvals.hoursUnit")})`
);

content = content.replace(
  `<span className="text-slate-500">加班费率标准：</span>\n                <span className="font-semibold text-blue-600">50 THB / 小时</span>`,
  `<span className="text-slate-500">{t("admin.approvals.otRateTitle")}</span>\n                <span className="font-semibold text-blue-600">{t("admin.approvals.otRateVal")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">预计加班费：</span>`,
  `<span className="text-slate-500">{t("admin.approvals.estOtPayTitle")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">申报理由：</span>`,
  `<span className="text-slate-500">{t("admin.approvals.otClaimReason")}</span>`
);

content = content.replace(
  `<span className="font-medium text-slate-700 dark:text-slate-300">是否调整批准时长？</span>`,
  `<span className="font-medium text-slate-700 dark:text-slate-300">{t("admin.approvals.isAdjustTitle")}</span>`
);

content = content.replace(
  `{otAdjustMode ? "取消调整（按申报时长）" : "调整批准时长"}`,
  `{otAdjustMode ? t("admin.approvals.cancelAdjust") : t("admin.approvals.enableAdjust")}`
);

content = content.replace(
  `<span className="text-xs text-slate-500">分钟</span>`,
  `<span className="text-xs text-slate-500">{t("admin.approvals.minsUnit")}</span>`
);

content = content.replace(
  `计算金额：{approvedMinutesInput || 0} / 60 × 50 ={" "}`,
  `{t("admin.approvals.calcFormula")}{approvedMinutesInput || 0} / 60 × 50 ={" "}`
);

content = content.replace(
  `placeholder="如：扣除休息时间、核实任务进度等..."`,
  `placeholder={t("admin.approvals.otAdjustPH")}`
);

content = content.replace(
  `审核备注 / 驳回原因（驳回时必填）：`,
  `{t("admin.approvals.reviewNoteOrReject")}`
);

content = content.replace(
  `placeholder="填写审核批注..."`,
  `placeholder={t("admin.approvals.reviewNotePH")}`
);

content = content.replace(
  `alert("更正考勤时必须填写更正原因");`,
  `alert(t("admin.approvals.attFixReasonReq"));`
);

content = content.replace(
  `<span>确认更正记录</span>`,
  `<span>{t("admin.approvals.confirmFixAtt")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">当前打卡状态：</span>`,
  `<span className="text-slate-500">{t("admin.approvals.currClockStatus")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">原上班打卡：</span>\n                <span className="font-mono">{openAttendance.clockInISO ? formatTimeHM(openAttendance.clockInISO) : "无"}</span>`,
  `<span className="text-slate-500">{t("admin.approvals.origClockIn")}</span>\n                <span className="font-mono">{openAttendance.clockInISO ? formatTimeHM(openAttendance.clockInISO) : t("admin.approvals.none")}</span>`
);

content = content.replace(
  `<span className="text-slate-500">原下班打卡：</span>\n                <span className="font-mono">{openAttendance.clockOutISO ? formatTimeHM(openAttendance.clockOutISO) : "无"}</span>`,
  `<span className="text-slate-500">{t("admin.approvals.origClockOut")}</span>\n                <span className="font-mono">{openAttendance.clockOutISO ? formatTimeHM(openAttendance.clockOutISO) : t("admin.approvals.none")}</span>`
);

content = content.replace(
  `placeholder="例如：员工下班时设备故障漏打卡，主管核实出勤情况后手动补录..."`,
  `placeholder={t("admin.approvals.attFixPH")}`
);

fs.writeFileSync('src/pages/admin/Approvals.tsx', content, 'utf8');
console.log("Successfully updated Approvals.tsx");
