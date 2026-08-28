import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { withPgClient, withPgTransaction } from "./pg-store.mjs";
import { EXTENDED_POSTGRES_V2_COMMANDS, executeExtendedPostgresCommandV2 } from "./postgres-v2-command-extended.mjs";

const PRIVILEGED = new Set(["owner", "admin"]);
const nowId = prefix => `${prefix}_${randomUUID()}`;
const cents = value => {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) throw Object.assign(new Error("INVALID_MONEY"), { code: "INVALID_MONEY" });
  return Math.round(number);
};

function requireRole(session, roles) {
  if (!session || !roles.includes(session.role)) throw Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" });
}

function selfId(session, requested) {
  if (!session) throw Object.assign(new Error("Unauthorized"), { code: "UNAUTHORIZED" });
  if (session.role === "employee" && requested && requested !== session.userId) throw Object.assign(new Error("Employee IDOR blocked"), { code: "EMPLOYEE_IDOR_BLOCKED" });
  return session.role === "employee" ? session.userId : (requested || session.userId);
}

async function audit(client, session, action, entityType, entityId, after = null, reason = "") {
  await client.query(`INSERT INTO audit_logs
    (id,actor_user_id,actor_role,action,entity_type,entity_id,after,reason,created_at_iso)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,CURRENT_TIMESTAMP);`,
  [nowId("aud"), session?.userId || "system", session?.role || "system", action, entityType, entityId || null, JSON.stringify(after), reason]);
}

export const employeeV2 = {
  async upsert(session, input) {
    requireRole(session, ["owner", "admin"]);
    const passwordHash = input.password ? await argon2.hash(input.password, { type: argon2.argon2id }) : null;
    return withPgTransaction("v2:employee-upsert", async client => {
      const existing = await client.query("SELECT id,password_hash,role,status FROM users WHERE id=$1 FOR UPDATE;", [input.id]);
      if (!existing.rowCount && !passwordHash) throw Object.assign(new Error("Initial password required"), { code: "INITIAL_PASSWORD_REQUIRED" });
      if (input.role === "owner" && session.role !== "owner") throw Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" });
      const result = await client.query(`INSERT INTO users
        (id,username,email,password_hash,name,name_th,role,status,employee_no,gender,birth_date,
         nationality,company,department,title,employment_type,employment_start_date,probation_end_date,
         weekly_off_days,primary_attendance_location_id,base_salary_cents,overtime_hourly_rate_cents,
         monthly_paid_leave_days,ot_method,payment_method,bank_name,bank_account_name,bank_account_number,
         social_security_enabled,social_security_section,emergency_contact_relation,
         must_change_password_on_first_login,salary_effective_date,salary_change_reason)
        VALUES($1,$2,$3,COALESCE($4,''),$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34)
        ON CONFLICT(id) DO UPDATE SET username=EXCLUDED.username,
          email=EXCLUDED.email,
          password_hash=CASE WHEN $4 IS NULL THEN users.password_hash ELSE $4 END,name=EXCLUDED.name,name_th=EXCLUDED.name_th,
          role=EXCLUDED.role,status=EXCLUDED.status,employee_no=EXCLUDED.employee_no,gender=EXCLUDED.gender,birth_date=EXCLUDED.birth_date,
          nationality=EXCLUDED.nationality,company=EXCLUDED.company,department=EXCLUDED.department,
          title=EXCLUDED.title,employment_type=EXCLUDED.employment_type,employment_start_date=EXCLUDED.employment_start_date,
          probation_end_date=EXCLUDED.probation_end_date,weekly_off_days=EXCLUDED.weekly_off_days,
          primary_attendance_location_id=EXCLUDED.primary_attendance_location_id,
          base_salary_cents=EXCLUDED.base_salary_cents,overtime_hourly_rate_cents=EXCLUDED.overtime_hourly_rate_cents,
          monthly_paid_leave_days=EXCLUDED.monthly_paid_leave_days,ot_method=EXCLUDED.ot_method,payment_method=EXCLUDED.payment_method,
          bank_name=EXCLUDED.bank_name,bank_account_name=EXCLUDED.bank_account_name,bank_account_number=EXCLUDED.bank_account_number,
          social_security_enabled=EXCLUDED.social_security_enabled,social_security_section=EXCLUDED.social_security_section,
          emergency_contact_relation=EXCLUDED.emergency_contact_relation,
          must_change_password_on_first_login=EXCLUDED.must_change_password_on_first_login,
          salary_effective_date=EXCLUDED.salary_effective_date,salary_change_reason=EXCLUDED.salary_change_reason
        RETURNING id,username,email,name,name_th,role,status,employee_no,department,title;`, [
        input.id, String(input.username || "").trim().toLowerCase(), input.email || null, passwordHash,
        input.name, input.nameTh || null, input.role || "employee", input.status || "active", input.employeeNo || null,
        input.gender || null, input.birthDate || null, input.nationality || null, input.company || null,
        input.department || null, input.title || null, input.employmentType || "FULL_TIME", input.employmentStartDate || null,
        input.probationEndDate || null, input.weeklyOffDays || [0,6], input.primaryAttendanceLocationId || null, cents(input.baseSalaryCents),
        cents(input.overtimeHourlyRateCents), Number(input.monthlyPaidLeaveDays ?? 1), input.otMethod || "STANDARD",
        input.paymentMethod || "BANK_TRANSFER", input.bankName || null, input.bankAccountName || null, input.bankAccountNumber || null,
        input.socialSecurityEnabled !== false, input.socialSecuritySection || "SECTION_33", input.emergencyContactRelation || null,
        Boolean(input.mustChangePasswordOnFirstLogin),
        input.salaryEffectiveDate || input.employmentStartDate || null, input.salaryChangeReason || null,
      ]);
      if (existing.rowCount && (existing.rows[0].role !== input.role || existing.rows[0].status !== input.status || passwordHash)) {
        await client.query("UPDATE sessions SET revoked_at=CURRENT_TIMESTAMP WHERE user_id=$1 AND revoked_at IS NULL;", [input.id]);
      }
      await audit(client, session, existing.rowCount ? "EMPLOYEE_PROFILE_UPDATED" : "EMPLOYEE_CREATED", "user", input.id, result.rows[0]);
      return result.rows[0];
    });
  },
  async list(session) {
    requireRole(session, ["owner", "admin"]);
    return withPgClient("v2:employee-list", async client => (await client.query("SELECT id,username,to_jsonb(users)->>'email' AS email,name,name_th,role,status,employee_no,department,title FROM users ORDER BY created_at_iso;")).rows);
  },
};

export const attendanceV2 = {
  async clock(session, input) {
    const userId = selfId(session, input.userId);
    const type = input.type;
    if (!["in", "out", "ot_start", "ot_end"].includes(type)) throw Object.assign(new Error("Invalid clock type"), { code: "INVALID_CLOCK_TYPE" });
    const time = new Date(input.timeISO || Date.now());
    if (Number.isNaN(time.getTime())) throw Object.assign(new Error("Invalid time"), { code: "INVALID_TIME" });
    const date = time.toISOString().slice(0,10);
    return withPgTransaction("v2:clock", async client => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1));", [`clock:${userId}:${date}`]);
      const existing = await client.query("SELECT type FROM clock_events WHERE user_id=$1 AND time_iso::date=$2::date;", [userId,date]);
      if (existing.rows.some(row => row.type === type)) throw Object.assign(new Error("Duplicate clock event"), { code: "DUPLICATE_CLOCK" });
      const id = nowId("clk");
      const event = await client.query(`INSERT INTO clock_events
        (id,user_id,type,time_iso,business_date,attendance_location_id,employee_latitude,employee_longitude,gps_accuracy_meters,server_timestamp)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CURRENT_TIMESTAMP) RETURNING *;`,
      [id,userId,type,time,date,input.attendanceLocationId||null,input.location?.lat??null,input.location?.lng??null,input.location?.accuracy??null]);
      await client.query(`INSERT INTO attendance_daily(id,user_id,date_iso,clock_in_iso,clock_out_iso,status)
        VALUES($1,$2,$3,CASE WHEN $4='in' THEN $5::timestamptz END,CASE WHEN $4='out' THEN $5::timestamptz END,'present')
        ON CONFLICT(user_id,date_iso) DO UPDATE SET
          clock_in_iso=CASE WHEN $4='in' THEN $5::timestamptz ELSE attendance_daily.clock_in_iso END,
          clock_out_iso=CASE WHEN $4='out' THEN $5::timestamptz ELSE attendance_daily.clock_out_iso END;`,
      [`att_${userId}_${date}`,userId,date,type,time]);
      await audit(client, session, `clock_${type}`, "clockEvent", id, { userId,type,timeISO:time.toISOString() });
      return event.rows[0];
    });
  },
};

function requestService({ table, prefix, submitAction, reviewAction }) {
  return {
    async submit(session, input) {
      const userId = selfId(session, input.userId || input.employeeId);
      return withPgTransaction(`v2:${table}-submit`, async client => {
        const id = input.id || nowId(prefix);
        let result;
        if (table === "leave_requests") result = await client.query(`INSERT INTO leave_requests
          (id,user_id,leave_type,start_iso,end_iso,duration_days,duration_minutes,duration_mode,reason,status,reviewer_user_id,created_at_iso)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',(SELECT leave_reviewer_user_id FROM approval_settings LIMIT 1),CURRENT_TIMESTAMP) RETURNING *;`,
        [id,userId,input.leaveType||input.type||"annual",input.startISO,input.endISO,input.durationDays||0,input.durationMinutes||0,input.durationMode||"FULL_DAY",input.reason||""]);
        else result = await client.query(`INSERT INTO overtime_requests
          (id,user_id,start_iso,end_iso,duration_minutes,reason,status,reviewer_user_id,created_at_iso)
          VALUES($1,$2,$3,$4,$5,$6,'pending',(SELECT overtime_reviewer_user_id FROM approval_settings LIMIT 1),CURRENT_TIMESTAMP) RETURNING *;`,
        [id,userId,input.startISO,input.endISO,input.durationMinutes||0,input.reason||""]);
        await audit(client, session, submitAction, table, id, { userId,status:"pending" });
        return result.rows[0];
      });
    },
    async review(session, input) {
      requireRole(session, ["owner", "admin"]);
      return withPgTransaction(`v2:${table}-review`, async client => {
        const id = input.id;
        const result = await client.query(`UPDATE ${table} SET status=$1,reviewer_user_id=$2,reviewed_at_iso=CURRENT_TIMESTAMP,review_comment=$3 WHERE id=$4 AND status IN ('pending','cancellation_requested') RETURNING *;`,
        [input.status,session.userId,input.note||null,id]);
        if (!result.rowCount) throw Object.assign(new Error("Request not reviewable"), { code: "REQUEST_NOT_REVIEWABLE" });
        await audit(client, session, reviewAction, table, id, { status:input.status });
        return result.rows[0];
      });
    },
  };
}

export const leaveV2 = requestService({ table:"leave_requests",prefix:"leave",submitAction:"leave_submitted",reviewAction:"leave_reviewed" });
export const overtimeV2 = requestService({ table:"overtime_requests",prefix:"ot",submitAction:"overtime_submitted",reviewAction:"overtime_reviewed" });

export const approvalV2 = {
  async update(session, input) {
    requireRole(session, ["owner", "admin"]);
    return withPgTransaction("v2:approval-settings", async client => {
      const result = await client.query(`INSERT INTO approval_settings(id,leave_reviewer_user_id,overtime_reviewer_user_id,attendance_reviewer_user_id,updated_at_iso)
        VALUES('approval_cfg_default',$1,$2,$3,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET
        leave_reviewer_user_id=EXCLUDED.leave_reviewer_user_id,overtime_reviewer_user_id=EXCLUDED.overtime_reviewer_user_id,
        attendance_reviewer_user_id=EXCLUDED.attendance_reviewer_user_id,updated_at_iso=CURRENT_TIMESTAMP RETURNING *;`,
      [input.leaveReviewerUserId||null,input.overtimeReviewerUserId||null,input.attendanceReviewerUserId||null]);
      await audit(client,session,"APPROVAL_SETTINGS_UPDATED","approvalSettings","approval_cfg_default",result.rows[0]); return result.rows[0];
    });
  },
};

export const payrollV2 = {
  roundingPolicy: "ROUND_HALF_AWAY_FROM_ZERO_TO_INTEGER_CENTS",
  async persistCalculation(session, calculation) {
    requireRole(session,["owner","admin"]);
    return withPgTransaction("v2:payroll", async client => {
      await client.query("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;");
      const runId = calculation.id || nowId("payrun");
      const version = Number(calculation.version || 1);
      const run = await client.query(`INSERT INTO payroll_runs
        (id,month_iso,version,status,calculated_by_user_id,total_employees,total_gross_cents,total_deductions_cents,total_net_pay_cents,created_at_iso)
        VALUES($1,$2,$3,'CALCULATED',$4,$5,$6,$7,$8,CURRENT_TIMESTAMP) RETURNING *;`,
      [runId,calculation.monthISO,version,session.userId,calculation.items.length,cents(calculation.totalGrossCents),cents(calculation.totalDeductionsCents),cents(calculation.totalNetPayCents)]);
      for (const item of calculation.items) {
        await client.query(`INSERT INTO payroll_items
          (id,payroll_run_id,user_id,month_iso,base_salary_cents,base_salary_snapshot,overtime_pay_cents,gross_earnings_cents,deductions_cents,net_pay_cents,is_locked)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,FALSE);`,
        [item.id||nowId("pay"),runId,item.userId,calculation.monthISO,cents(item.baseSalaryCents),cents(item.regularSalaryCents??item.baseSalaryCents),cents(item.otPayCents),cents(item.grossEarningsCents),cents(item.deductionsCents),cents(item.netPayCents)]);
      }
      await audit(client,session,"generate_payroll","payrollRun",runId,{monthISO:calculation.monthISO,version,roundingPolicy:this.roundingPolicy});
      return run.rows[0];
    });
  },
};

export const payslipV2 = {
  async issue(session,input) {
    requireRole(session,["owner","admin"]);
    return withPgTransaction("v2:payslip",async client=>{
      const id=input.id||nowId("slip");
      const result=await client.query(`INSERT INTO payslips
        (id,payroll_item_id,user_id,month_iso,status,gross_earnings_cents,total_deductions_cents,net_pay_cents,
         sso_employee_cents,sso_employer_cents,tax_withheld_cents,snapshot_json,issued_at_iso,issued_by_user_id)
        VALUES($1,$2,$3,$4,'ISSUED',$5,$6,$7,$8,$9,$10,$11::jsonb,CURRENT_TIMESTAMP,$12) RETURNING *;`,
      [id,input.payrollItemId,input.userId,input.monthISO,cents(input.grossEarningsCents),cents(input.totalDeductionsCents),cents(input.netPayCents),cents(input.ssoEmployeeCents),cents(input.ssoEmployerCents),cents(input.taxWithheldCents),JSON.stringify(input.snapshot||input),session.userId]);
      await audit(client,session,"issue_official_payslip","payslip",id,{userId:input.userId,monthISO:input.monthISO}); return result.rows[0];
    });
  },
};

export const communicationsV2 = {
  async announce(session,input) { requireRole(session,["owner","admin"]); return withPgTransaction("v2:announcement",async client=>{ const id=input.id||nowId("ann"); const r=await client.query(`INSERT INTO announcements(id,title,content,pinned,created_at_iso) VALUES($1,$2,$3,$4,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,content=EXCLUDED.content,pinned=EXCLUDED.pinned RETURNING *;`,[id,input.title,input.content,Boolean(input.pinned)]); await audit(client,session,"announcement_published","announcement",id); return r.rows[0]; }); },
  async notify(client,userId,type,title,content) { const id=nowId("note"); await client.query(`INSERT INTO notifications(id,user_id,type,title,content,is_read,created_at_iso) VALUES($1,$2,$3,$4,$5,FALSE,CURRENT_TIMESTAMP);`,[id,userId,type,title,content]); return id; },
  async notifyUser(session,input) { requireRole(session,["owner","admin"]); return withPgTransaction("v2:notification",async client=>this.notify(client,input.userId,input.type||"system",input.title,input.content||input.body||"",input.relatedType||null,input.relatedId||null)); },
};

export const handbookV2 = {
  async publish(session,input) { requireRole(session,["owner","admin"]); return withPgTransaction("v2:handbook",async client=>{ const current=await client.query("SELECT document FROM app_state_documents WHERE collection_name='handbookVersions' FOR UPDATE;"); const versions=(current.rows[0]?.document||[]).map(v=>v.status==="ACTIVE"?{...v,status:"ARCHIVED"}:v); const handbookId=input.id||nowId("hb"); const item={id:handbookId,version:input.version,status:"ACTIVE",effectiveDate:input.effectiveDate,changeSummary:input.changeSummary,changeSummaryTh:input.changeSummaryTh||null,sections:input.sections||[],publishedByUserId:session.userId,publishedAtISO:new Date().toISOString()}; versions.push(item); await client.query("INSERT INTO app_state_documents(collection_name,document,updated_at_iso) VALUES('handbookVersions',$1::jsonb,CURRENT_TIMESTAMP) ON CONFLICT(collection_name) DO UPDATE SET document=EXCLUDED.document,updated_at_iso=CURRENT_TIMESTAMP",[JSON.stringify(versions)]); await audit(client,session,"HANDBOOK_VERSION_PUBLISHED","handbookVersion",handbookId); return item; }); },
  async acknowledge(session,versionId) { const userId=selfId(session); return withPgTransaction("v2:handbook-ack",async client=>{ const current=await client.query("SELECT document FROM app_state_documents WHERE collection_name='handbookAcknowledgements' FOR UPDATE;"); const acknowledgements=current.rows[0]?.document||[]; const existing=acknowledgements.find(x=>x.userId===userId&&x.handbookVersionId===versionId); const item=existing||{id:nowId("hback"),userId,handbookVersionId:versionId,acknowledgedAtISO:new Date().toISOString()}; if(!existing) acknowledgements.push(item); await client.query("INSERT INTO app_state_documents(collection_name,document,updated_at_iso) VALUES('handbookAcknowledgements',$1::jsonb,CURRENT_TIMESTAMP) ON CONFLICT(collection_name) DO UPDATE SET document=EXCLUDED.document,updated_at_iso=CURRENT_TIMESTAMP",[JSON.stringify(acknowledgements)]); await audit(client,session,"HANDBOOK_ACKNOWLEDGED","handbookAcknowledgement",item.id); return item; }); },
};

export const tasksPerformanceV2 = {
  async upsertTask(session,input) { requireRole(session,["owner","admin"]); return withPgTransaction("v2:task",async client=>{ const id=input.id||nowId("task"); const r=await client.query(`INSERT INTO tasks(id,title,description,status,created_at_iso) VALUES($1,$2,$3,$4,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,description=EXCLUDED.description,status=EXCLUDED.status RETURNING *;`,[id,input.title,input.description||null,input.status||"pending"]); await audit(client,session,"task_upserted","task",id); return r.rows[0]; }); },
  async recordPerformance(session,input) { requireRole(session,["owner","admin"]); return withPgTransaction("v2:performance",async client=>{ const id=input.id||nowId("perf"); const r=await client.query(`INSERT INTO performance_events(id,user_id,event_type,score_delta,reason,event_time_iso) VALUES($1,$2,$3,$4,$5,CURRENT_TIMESTAMP) RETURNING *;`,[id,input.userId,input.type,Number(input.points),input.reason||null]); await audit(client,session,"performance_event_created","performanceEvent",id); return r.rows[0]; }); },
};

export const auditV2 = {
  async page(session,{page=1,pageSize=50}={}) { requireRole(session,["owner"]); const size=Math.min(100,Math.max(1,Number(pageSize))); const offset=(Math.max(1,Number(page))-1)*size; return withPgClient("v2:audit-page",async client=>{ const [items,total]=await Promise.all([client.query("SELECT * FROM audit_logs ORDER BY created_at_iso DESC,id DESC LIMIT $1 OFFSET $2;",[size,offset]),client.query("SELECT count(*)::int count FROM audit_logs;")]); return {items:items.rows,total:total.rows[0].count,page:Number(page),pageSize:size}; }); },
};

// Production command adapter. Every supported mutation is executed by a
// module-scoped transaction; it never hydrates or saves the whole AppDb.
export async function executePostgresCommandV2(command, session) {
  const payload = command?.payload || {};
  let result;
  switch (command?.type) {
    case "upsertEmployee": result = await employeeV2.upsert(session, { ...payload, id: payload.id || nowId("usr"), role: "employee" }); break;
    case "upsertAdminAccount": result = await employeeV2.upsert(session, { ...payload, id: payload.id || nowId("usr"), role: "admin", status: payload.status || "active" }); break;
    case "clock": result = await attendanceV2.clock(session, { ...(payload.payload || {}), userId: payload.userId, type: payload.type }); break;
    case "submitLeave": result = await leaveV2.submit(session, payload); break;
    case "reviewLeave": result = await leaveV2.review(session, payload); break;
    case "submitOvertime": result = await overtimeV2.submit(session, payload); break;
    case "reviewOvertime": result = await overtimeV2.review(session, payload); break;
    case "updateApprovalSettings": result = await approvalV2.update(session, payload); break;
    case "issueOfficialPayslip": result = await payslipV2.issue(session, payload); break;
    case "upsertAnnouncement": result = await communicationsV2.announce(session, payload); break;
    case "upsertTask": result = await tasksPerformanceV2.upsertTask(session, payload); break;
    case "publishHandbookVersion": result = await handbookV2.publish(session, payload); break;
    case "acknowledgeHandbook": result = await handbookV2.acknowledge(session, payload.versionId || payload.handbookVersionId); break;
    case "setUserStatus":
    case "setPrivilegedAccountStatus":
      requireRole(session, command.type === "setPrivilegedAccountStatus" ? ["owner"] : ["owner", "admin"]);
      result = await withPgTransaction("v2:user-status", async client => {
        const row = await client.query("UPDATE users SET status=$2 WHERE id=$1 RETURNING id,username,name,role,status;", [payload.userId, payload.status]);
        if (!row.rowCount) throw Object.assign(new Error("USER_NOT_FOUND"), { code: "USER_NOT_FOUND" });
        await audit(client, session, "user_status_changed", "user", payload.userId, { status: payload.status });
        return row.rows[0];
      });
      break;
    case "markNotificationRead":
    case "markAllNotificationsRead":
      result = await withPgTransaction("v2:notification-read", async client => {
        const userId = selfId(session, payload.userId);
        if (command.type === "markNotificationRead") await client.query("UPDATE notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2;", [payload.id, userId]);
        else await client.query("UPDATE notifications SET is_read=TRUE WHERE user_id=$1;", [userId]);
        return null;
      });
      break;
    default:
      result = await executeExtendedPostgresCommandV2(command, session);
  }
  if (result && result.ok === false && result.code) return result;
  return { ok: true, result };
}

export const POSTGRES_V2_COMMANDS = Object.freeze([
  "upsertEmployee","upsertAdminAccount","clock","submitLeave","reviewLeave","submitOvertime","reviewOvertime",
  "updateApprovalSettings","issueOfficialPayslip","upsertAnnouncement","upsertTask","publishHandbookVersion",
  "acknowledgeHandbook","setUserStatus","setPrivilegedAccountStatus","markNotificationRead","markAllNotificationsRead",
  ...EXTENDED_POSTGRES_V2_COMMANDS,
]);

export const postgresV2Modules = Object.freeze({ employeeV2, attendanceV2, leaveV2, overtimeV2, approvalV2, payrollV2, payslipV2, communicationsV2, handbookV2, tasksPerformanceV2, auditV2 });
