import fs from "fs";
import { zh as oldZh, th as oldTh } from "../src/i18n/translations.ts";

const knownAcronyms = new Set([
  "THB", "GPS", "PDF", "CSV", "IP", "Wi-Fi", "SSO", "PIT", "ID", "OTP", "QR", "VAT", "KPI", "A4", "URL", "JSON"
]);

function cleanText(str) {
  if (!str) return str;
  return str
    .replace(/\s*\(([A-Za-z0-9\s/_\-%]+)\)/g, (match, p1) => {
      const trimmed = p1.trim();
      if (knownAcronyms.has(trimmed) || /^\d+[\w%]*$/.test(trimmed)) {
        return match;
      }
      return "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

// Build comprehensive English dictionary mapping based on key naming semantics and translation lookup
const enMap = {
  // Common Actions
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
  "action.generate": "Recalculate",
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
};

// Automatic English generator fallback from key structure & known phrases
function generateEnFromKey(key, zhVal, thVal) {
  if (enMap[key]) return enMap[key];

  // Specific high-frequency pattern matches
  if (key.endsWith(".title")) {
    const parts = key.split(".");
    return parts[parts.length - 2].charAt(0).toUpperCase() + parts[parts.length - 2].slice(1);
  }
  if (key.endsWith(".subtitle") || key.endsWith(".desc")) {
    return zhVal;
  }
  return zhVal;
}

console.log("Ready to process dictionary...");
