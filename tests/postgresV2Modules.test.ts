import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import pg from "pg";
import {
  approvalV2, attendanceV2, auditV2, communicationsV2, employeeV2, handbookV2,
  leaveV2, overtimeV2, payrollV2, payslipV2, tasksPerformanceV2, executePostgresCommandV2,
} from "../scripts/server/postgres-v2-modules.mjs";
import { closePgPool } from "../scripts/server/pg-store.mjs";

if (process.env.RUN_POSTGRES_INTEGRATION_TESTS !== "true" || !String(process.env.SQL_DB_NAME || "").startsWith("cthr_v2_modules_test")) {
  throw new Error("V2 module integration requires an isolated cthr_v2_modules_test* database");
}
const connection = { host: process.env.SQL_HOST, port: Number(process.env.SQL_PORT), database: process.env.SQL_DB_NAME, user: process.env.SQL_USER, password: process.env.SQL_PASSWORD, ssl: false };
const schemaSql = await readFile(new URL("../artifacts/cthr-production-schema.sql", import.meta.url), "utf8");
const owner = { userId:"v2_owner",role:"owner" };
const employee = { userId:"v2_employee",role:"employee" };

test("all Production V2 modules persist directly through PostgreSQL transactions", async () => {
  const client = new pg.Client(connection); await client.connect();
  await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"); await client.query(schemaSql); await client.end();

  await employeeV2.upsert(owner,{id:"v2_owner",username:"v2_owner",email:"owner@v2.test",password:"Owner-Integration!2026",name:"V2 Owner",role:"owner",status:"active"});
  await employeeV2.upsert(owner,{id:"v2_admin",username:"v2_admin",email:"admin@v2.test",password:"Admin-Integration!2026",name:"V2 Admin",role:"admin",status:"active"});
  await employeeV2.upsert(owner,{id:"v2_employee",username:"v2_employee",email:"employee@v2.test",password:"Employee-Integration!2026",name:"V2 Employee",role:"employee",status:"active",baseSalaryCents:100000,overtimeHourlyRateCents:5000});
  assert.equal((await employeeV2.list(owner)).length,3);
  await assert.rejects(()=>employeeV2.list(employee),(error:any)=>error.code==="FORBIDDEN");

  await approvalV2.update(owner,{leaveReviewerUserId:"v2_owner",overtimeReviewerUserId:"v2_owner",attendanceReviewerUserId:"v2_owner"});
  const clock=await attendanceV2.clock(employee,{type:"in",timeISO:"2026-08-23T01:00:00.000Z"}); assert.equal(clock.user_id,"v2_employee");
  const leave=await leaveV2.submit(employee,{leaveType:"annual",startISO:"2026-09-01T01:00:00Z",endISO:"2026-09-01T09:00:00Z",durationDays:1,reason:"integration"});
  assert.equal((await leaveV2.review(owner,{id:leave.id,status:"approved"})).status,"approved");
  const ot=await overtimeV2.submit(employee,{startISO:"2026-09-02T10:00:00Z",endISO:"2026-09-02T11:00:00Z",durationMinutes:60,reason:"integration"});
  assert.equal((await overtimeV2.review(owner,{id:ot.id,status:"approved"})).status,"approved");
  await assert.rejects(()=>leaveV2.submit(employee,{userId:"v2_admin",startISO:"2026-09-03T01:00:00Z",endISO:"2026-09-03T02:00:00Z",reason:"idor"}),(error:any)=>error.code==="EMPLOYEE_IDOR_BLOCKED");

  const run=await payrollV2.persistCalculation(owner,{monthISO:"2026-08",version:1,totalGrossCents:105000.4,totalDeductionsCents:5000.4,totalNetPayCents:100000,items:[{id:"pay_v2",userId:"v2_employee",baseSalaryCents:100000,otPayCents:5000.4,grossEarningsCents:105000.4,deductionsCents:5000.4,netPayCents:100000}]});
  assert.equal(run.total_gross_cents,"105000");
  const slip=await payslipV2.issue(owner,{id:"slip_v2",payrollItemId:"pay_v2",userId:"v2_employee",monthISO:"2026-08",grossEarningsCents:105000,totalDeductionsCents:5000,netPayCents:100000,snapshot:{kind:"integration"}}); assert.equal(slip.status,"ISSUED");

  const announcement=await communicationsV2.announce(owner,{title:"V2",content:"Direct PostgreSQL"});
  await communicationsV2.notifyUser(owner,{userId:"v2_employee",type:"system",title:"V2",content:"Direct"});
  const task=await tasksPerformanceV2.upsertTask(owner,{title:"V2 task",description:"Direct"});
  await tasksPerformanceV2.recordPerformance(owner,{userId:"v2_employee",type:"task",points:5,reason:"integration"});
  const handbook=await handbookV2.publish(owner,{version:"V2.0",effectiveDate:"2026-09-01",changeSummary:"V2",sections:[{id:"one",title:"One"}]});
  await handbookV2.acknowledge(employee,handbook.id);
  assert.ok(announcement.id && task.id && handbook.id);

  const location = (await executePostgresCommandV2({type:"createAttendanceLocation",payload:{name:"V2 Office",latitude:13.75,longitude:100.5}},owner)).result;
  await executePostgresCommandV2({type:"setEmployeeLocationAssignment",payload:{userId:"v2_employee",locationId:location.id}},owner);
  await executePostgresCommandV2({type:"setUserWeeklyOffDays",payload:{userId:"v2_employee",weeklyOffDays:[0]}},owner);
  await executePostgresCommandV2({type:"updateCompanyProfile",payload:{companyNameTh:"CTHR V2"}},owner);
  await executePostgresCommandV2({type:"updateCompanyShiftConfig",payload:{enabled:true,defaultShift:{start:"09:00",end:"18:00"}}},owner);
  const shift=(await executePostgresCommandV2({type:"upsertShiftSchedule",payload:{userId:"v2_employee",shiftName:"Day",startTimeHM:"09:00",endTimeHM:"18:00"}},owner)).result;
  await executePostgresCommandV2({type:"deleteShiftSchedule",payload:{id:shift.id}},owner);
  await executePostgresCommandV2({type:"updateLeavePolicySettings",payload:{carryoverMode:"capped",carryoverCapDays:2,monthlyGrantMode:"employee_field"}},owner);
  const deduction=(await executePostgresCommandV2({type:"upsertDeductionRule",payload:{name:"V2 fixed",reason:"integration",amountCents:100,enabled:true}},owner)).result;
  await executePostgresCommandV2({type:"updatePerformanceSettings",payload:{enabled:true,scoreBase:100}},owner);
  await executePostgresCommandV2({type:"generatePerformanceMonthlySummary",payload:{month:"2026-08"}},owner);
  await executePostgresCommandV2({type:"loadPerformanceSummary",payload:{month:"2026-08"}},owner);
  await executePostgresCommandV2({type:"markAnnouncementRead",payload:{announcementId:announcement.id,userId:"v2_employee"}},employee);
  const generated=(await executePostgresCommandV2({type:"generatePayroll",payload:{monthISO:"2026-09"}},owner)).result;
  assert.equal(generated.length,1);
  await executePostgresCommandV2({type:"lockPayroll",payload:{monthISO:"2026-09"}},owner);
  await executePostgresCommandV2({type:"batchIssuePayslips",payload:{monthISO:"2026-09"}},owner);
  await executePostgresCommandV2({type:"deleteDeductionRule",payload:{id:deduction.id}},owner);
  const audit=await auditV2.page(owner,{page:1,pageSize:100}); assert.ok(audit.total>=10);
  await assert.rejects(()=>auditV2.page(employee),(error:any)=>error.code==="FORBIDDEN");

  const verify = new pg.Client(connection); await verify.connect();
  const counts = await verify.query(`SELECT
    (SELECT count(*)::int FROM users) users,(SELECT count(*)::int FROM clock_events) attendance,
    (SELECT count(*)::int FROM leave_requests) leaves,(SELECT count(*)::int FROM overtime_requests) ot,
    (SELECT count(*)::int FROM payroll_items) payroll,(SELECT count(*)::int FROM payslips) payslips,
    (SELECT count(*)::int FROM notifications) notifications,(SELECT count(*)::int FROM tasks) tasks,
    (SELECT count(*)::int FROM performance_events) performance,(SELECT count(*)::int FROM app_state_documents WHERE collection_name='handbookVersions') handbook,
    (SELECT count(*)::int FROM audit_logs) audit;`);
  assert.deepEqual(Object.values(counts.rows[0]).every((value:any)=>value>0),true); await verify.end();
});

test.after(async()=>closePgPool());
