export const BUSINESS_TIMEZONE = "Asia/Bangkok";

export function createId(prefix: string) {
  const base = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  return `${prefix}_${base}`;
}

export function nowISO() {
  return new Date().toISOString();
}

export function toDateISO(dateOrIso?: Date | string | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!dateOrIso) return "";
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso;
  }
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (isNaN(d.getTime())) return "";
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return formatter.format(d);
  } catch {
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, "0");
    const day = `${d.getDate()}`.padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

export function toMonthISO(dateOrIso?: Date | string | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!dateOrIso) return "";
  if (typeof dateOrIso === "string" && /^\d{4}-\d{2}$/.test(dateOrIso)) {
    return dateOrIso;
  }
  const dIso = toDateISO(dateOrIso, timeZone);
  return dIso ? dIso.slice(0, 7) : "";
}

export function monthISOFromDateTimeISO(iso?: string | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!iso) return "";
  const writtenMonth = iso.match(/^(\d{4}-\d{2})-\d{2}T/);
  if (writtenMonth) return writtenMonth[1];
  return toMonthISO(iso, timeZone);
}

export function formatTimeHM(iso?: string | Date | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!iso) return "--:--";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (isNaN(d.getTime())) return "--:--";
  try {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    return formatter.format(d);
  } catch {
    const hh = `${d.getHours()}`.padStart(2, "0");
    const mm = `${d.getMinutes()}`.padStart(2, "0");
    return `${hh}:${mm}`;
  }
}

export function formatDateCN(isoDateOrDateTime?: string | Date | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!isoDateOrDateTime) return "";
  const iso = toDateISO(isoDateOrDateTime, timeZone);
  if (!iso) return "";
  return iso.replace(/-/g, ".");
}

export function formatDateTimeCN(isoDateOrDateTime?: string | Date | null, timeZone = BUSINESS_TIMEZONE): string {
  if (!isoDateOrDateTime) return "";
  const datePart = formatDateCN(isoDateOrDateTime, timeZone);
  const timePart = formatTimeHM(isoDateOrDateTime, timeZone);
  return `${datePart} ${timePart}`;
}

export function minutesBetween(startISO: string, endISO: string) {
  const start = new Date(startISO).getTime();
  const end = new Date(endISO).getTime();
  return Math.max(0, Math.round((end - start) / 60000));
}

export function roundMoneyCents(value: number) {
  return Math.round(value);
}

const THAI_MONTH_NAMES = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const ENGLISH_MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatLocalizedMonth(monthISO: string, lang: "zh" | "th" | "en" = "zh"): string {
  if (!monthISO) return "";
  const parts = monthISO.split("-");
  if (parts.length < 2) return monthISO;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  if (isNaN(year) || isNaN(month) || month < 1 || month > 12) return monthISO;

  if (lang === "th") {
    const buddhistYear = year + 543;
    return `${THAI_MONTH_NAMES[month - 1]} ${buddhistYear}`;
  }
  if (lang === "en") {
    return `${ENGLISH_MONTH_NAMES[month - 1]} ${year}`;
  }
  return `${year}年${month}月`;
}

export function formatLocalizedDate(
  isoDateOrDateTime: string | Date | undefined | null,
  lang: "zh" | "th" | "en" = "zh",
  timeZone = BUSINESS_TIMEZONE
): string {
  if (!isoDateOrDateTime) return "";
  const iso = toDateISO(isoDateOrDateTime, timeZone);
  if (!iso) return "";
  const [yStr, mStr, dStr] = iso.split("-");
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const day = parseInt(dStr, 10);
  if (isNaN(y) || isNaN(m) || isNaN(day)) return "";

  if (lang === "th") {
    const buddhistYear = y + 543;
    return `${day} ${THAI_MONTH_NAMES[m - 1]} ${buddhistYear}`;
  }
  if (lang === "en") {
    return `${ENGLISH_MONTH_NAMES[m - 1]} ${day}, ${y}`;
  }
  return `${y}年${m}月${day}日`;
}

export function formatLocalizedDateTime(
  isoDateTime: string | Date | undefined | null,
  lang: "zh" | "th" | "en" = "zh",
  timeZone = BUSINESS_TIMEZONE
): string {
  if (!isoDateTime) return "";
  const datePart = formatLocalizedDate(isoDateTime, lang, timeZone);
  const timePart = formatTimeHM(isoDateTime, timeZone);
  return `${datePart} ${timePart}`;
}

export function formatTHBFromCents(cents: number): string {
  if (!cents || isNaN(cents) || cents === 0 || Object.is(cents, -0)) {
    return "฿0.00";
  }
  const amount = cents / 100;
  if (Math.abs(amount) < 0.005) {
    return "฿0.00";
  }
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const formatted = absAmount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return isNegative ? `-฿${formatted}` : `฿${formatted}`;
}

export function formatCNYFromCents(cents: number) {
  return formatTHBFromCents(cents);
}

export const OT_POLICY = {
  rateType: "FIXED_HOURLY" as const,
  ratePerHour: 50,
  ratePerHourCents: 5000,
  currency: "THB" as const,
  calculationUnit: "MINUTE" as const,
  approvalRequired: true,
};

export function calcOtPayCents(minutes: number, ratePerHourCents = OT_POLICY.ratePerHourCents): number {
  if (!minutes || minutes <= 0) return 0;
  return Math.round((minutes / 60) * ratePerHourCents);
}

export function calcOtPayTHB(minutes: number, ratePerHour = OT_POLICY.ratePerHour): number {
  if (!minutes || minutes <= 0) return 0;
  return Math.round(((minutes / 60) * ratePerHour) * 100) / 100;
}

export function formatOtDuration(minutes: number): { hours: number; minutes: number; formattedHM: string; formattedHours: string } {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const remM = m % 60;
  const decimalHours = Math.round((m / 60) * 100) / 100;
  return {
    hours: h,
    minutes: remM,
    formattedHM: `${h > 0 ? `${h}h ` : ""}${remM}m`,
    formattedHours: `${decimalHours.toFixed(2)}h`,
  };
}

export async function sha256Hex(input: string) {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  return [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function calculateHaversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function getLocalizedLineItemTitle(
  item: { type?: string; title?: string; itemKey?: string; key?: string },
  lang: "zh" | "th" | "en" = "zh"
): string {
  const typeOrKey = (item.type || item.itemKey || item.key || "").toUpperCase();
  const rawTitle = item.title || "";

  // Check known types & strings
  if (typeOrKey === "BASE_SALARY" || rawTitle.includes("BASE_SALARY") || rawTitle.includes("基本工资") || rawTitle.includes("เงินเดือนพื้นฐาน")) {
    return lang === "en" ? "Base Salary" : lang === "th" ? "เงินเดือนพื้นฐาน" : "基本工资";
  }
  if (typeOrKey === "OVERTIME_PAY" || rawTitle.includes("OVERTIME_PAY") || rawTitle.includes("加班费") || rawTitle.includes("ค่าล่วงเวลา")) {
    return lang === "en" ? "Overtime Pay" : lang === "th" ? "ค่าล่วงเวลา" : "加班费";
  }
  if (typeOrKey === "UNUSED_LEAVE_ALLOWANCE" || rawTitle.includes("UNUSED_LEAVE_ALLOWANCE") || rawTitle.includes("未休假") || rawTitle.includes("วันลาคงเหลือ")) {
    return lang === "en" ? "Unused Leave Allowance" : lang === "th" ? "เงินชดเชยวันลาคงเหลือ" : "未休假折现津贴";
  }
  if (typeOrKey === "ATTENDANCE_ALLOWANCE" || rawTitle.includes("ATTENDANCE_ALLOWANCE") || rawTitle.includes("全勤") || rawTitle.includes("เบี้ยขยัน")) {
    return lang === "en" ? "Attendance Allowance" : lang === "th" ? "เบี้ยขยัน" : "全勤奖金";
  }
  if (typeOrKey === "BONUS" || rawTitle.includes("BONUS") || rawTitle.includes("奖金") || rawTitle.includes("โบนัส")) {
    return lang === "en" ? "Performance Bonus" : lang === "th" ? "โบนัสผลงาน" : "绩效奖金";
  }
  if (typeOrKey === "OTHER_ALLOWANCE" || rawTitle.includes("OTHER_ALLOWANCE") || rawTitle.includes("其他津贴") || rawTitle.includes("เบี้ยเลี้ยง")) {
    return lang === "en" ? "Other Allowance" : lang === "th" ? "เบี้ยเลี้ยงและเงินเพิ่มอื่นๆ" : "其他津贴与补助";
  }
  if (typeOrKey === "OTHER_EARNING" || rawTitle.includes("OTHER_EARNING") || rawTitle.includes("其他收入") || rawTitle.includes("เงินได้อื่นๆ")) {
    return lang === "en" ? "Other Earnings" : lang === "th" ? "เงินได้อื่นๆ" : "其他收入";
  }
  if (typeOrKey === "LATE_DEDUCTION" || rawTitle.includes("LATE_DEDUCTION") || rawTitle.includes("迟到") || rawTitle.includes("มาสาย")) {
    return lang === "en" ? "Late Deduction" : lang === "th" ? "หักเงินมาสาย" : "迟到扣款";
  }
  if (typeOrKey === "EARLY_LEAVE_DEDUCTION" || rawTitle.includes("EARLY_LEAVE_DEDUCTION") || rawTitle.includes("早退") || rawTitle.includes("ออกก่อน")) {
    return lang === "en" ? "Early Leave Deduction" : lang === "th" ? "หักเงินออกก่อนเวลา" : "早退扣款";
  }
  if (typeOrKey === "TEMPORARY_LEAVE_DEDUCTION" || rawTitle.includes("TEMPORARY_LEAVE_DEDUCTION") || rawTitle.includes("临时缺勤") || rawTitle.includes("ลาชั่วคราว")) {
    return lang === "en" ? "Temporary Absence Deduction" : lang === "th" ? "หักเงินลาชั่วคราว" : "临时缺勤扣款";
  }
  if (typeOrKey === "UNPAID_LEAVE_DEDUCTION" || rawTitle.includes("UNPAID_LEAVE_DEDUCTION") || rawTitle.includes("无薪假") || rawTitle.includes("ลาไม่รับค่าจ้าง")) {
    return lang === "en" ? "Unpaid Leave Deduction" : lang === "th" ? "หักเงินลาไม่รับค่าจ้าง" : "无薪假扣款";
  }
  if (typeOrKey === "ABSENCE_DEDUCTION" || rawTitle.includes("ABSENCE_DEDUCTION") || rawTitle.includes("旷工") || rawTitle.includes("ขาดงาน") || rawTitle.includes("缺卡")) {
    return lang === "en" ? "Missing Clock / Absence Deduction" : lang === "th" ? "หักเงินขาดตอกบัตร/ขาดงาน" : "缺卡/旷工扣款";
  }
  if (typeOrKey === "SOCIAL_SECURITY_EMPLOYEE" || rawTitle.includes("SOCIAL_SECURITY") || rawTitle.includes("社保") || rawTitle.includes("ประกันสังคม")) {
    return lang === "en" ? "Social Security (5%)" : lang === "th" ? "ประกันสังคม (5%)" : "泰国社会保险 (个人 5%)";
  }
  if (typeOrKey === "PERSONAL_INCOME_TAX_WITHHOLDING" || rawTitle.includes("PERSONAL_INCOME_TAX") || rawTitle.includes("个税") || rawTitle.includes("ภาษีหัก ณ ที่จ่าย")) {
    return lang === "en" ? "Withholding Tax (PIT)" : lang === "th" ? "ภาษีเงินได้หัก ณ ที่จ่าย (PIT)" : "个人所得税代扣";
  }
  if (typeOrKey === "TAX_ADJUSTMENT" || rawTitle.includes("TAX_ADJUSTMENT") || rawTitle.includes("税额调整") || rawTitle.includes("ปรับปรุงภาษี")) {
    return lang === "en" ? "Tax Adjustment" : lang === "th" ? "ปรับปรุงภาษีเงินได้" : "个税补退调整";
  }
  if (typeOrKey === "OTHER_DEDUCTION" || rawTitle.includes("OTHER_DEDUCTION") || rawTitle.includes("其他扣款") || rawTitle.includes("รายการหักอื่นๆ")) {
    return lang === "en" ? "Other Deduction" : lang === "th" ? "รายการหักอื่นๆ" : "其他扣款";
  }

  return rawTitle.replace(/\s*\([A-Z_0-9a-z\s/_-]+\)\s*$/, "").trim() || rawTitle;
}

