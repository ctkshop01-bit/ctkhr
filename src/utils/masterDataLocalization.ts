import type { Lang } from "@/i18n/translations";

export interface MasterDataOption {
  value: string;
  labelTh: string;
  labelZh: string;
  labelEn: string;
}

// 1. NATIONALITY
export const NATIONALITY_OPTIONS: MasterDataOption[] = [
  { value: "TH", labelTh: "ไทย", labelZh: "泰国", labelEn: "Thai" },
  { value: "CN", labelTh: "จีน", labelZh: "中国", labelEn: "Chinese" },
  { value: "MM", labelTh: "เมียนมา", labelZh: "缅甸", labelEn: "Myanmar" },
  { value: "LA", labelTh: "ลาว", labelZh: "老挝", labelEn: "Laos" },
  { value: "KH", labelTh: "กัมพูชา", labelZh: "柬埔寨", labelEn: "Cambodia" },
  { value: "OTHER", labelTh: "อื่นๆ", labelZh: "其他", labelEn: "Other" },
];

export function localizeNationality(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  const val = raw.trim().toLowerCase();
  if (
    val === "th" ||
    val === "thai" ||
    val === "thailand" ||
    val === "thai / 泰国" ||
    val === "泰国" ||
    val === "ไทย" ||
    val.includes("thai") ||
    val.includes("泰国") ||
    val.includes("ไทย")
  ) {
    if (lang === "th") return "ไทย";
    if (lang === "zh") return "泰国";
    return "Thai";
  }
  if (val === "cn" || val === "chinese" || val === "china" || val === "中国" || val === "จีน") {
    if (lang === "th") return "จีน";
    if (lang === "zh") return "中国";
    return "Chinese";
  }
  if (val === "mm" || val === "myanmar" || val === "burma" || val === "缅甸" || val === "เมียนมา") {
    if (lang === "th") return "เมียนมา";
    if (lang === "zh") return "缅甸";
    return "Myanmar";
  }
  if (val === "la" || val === "laos" || val === "老挝" || val === "ลาว") {
    if (lang === "th") return "ลาว";
    if (lang === "zh") return "老挝";
    return "Laos";
  }
  if (val === "kh" || val === "cambodia" || val === "柬埔寨" || val === "กัมพูชา") {
    if (lang === "th") return "กัมพูชา";
    if (lang === "zh") return "柬埔寨";
    return "Cambodia";
  }
  return raw;
}

// 2. DEPARTMENT
export const DEPARTMENT_OPTIONS: MasterDataOption[] = [
  { value: "production", labelTh: "ฝ่ายผลิต", labelZh: "生产部", labelEn: "Production" },
  { value: "hr", labelTh: "ฝ่ายบุคคล", labelZh: "人事部", labelEn: "HR" },
  { value: "finance", labelTh: "ฝ่ายการเงิน", labelZh: "财务部", labelEn: "Finance" },
  { value: "warehouse", labelTh: "ฝ่ายคลังสินค้า", labelZh: "仓储部", labelEn: "Warehouse" },
  { value: "it", labelTh: "ฝ่ายไอที", labelZh: "技术部", labelEn: "IT" },
  { value: "management", labelTh: "ฝ่ายบริหาร", labelZh: "管理部", labelEn: "Management" },
  { value: "quality", labelTh: "ฝ่ายควบคุมคุณภาพ (QC/QA)", labelZh: "品保部", labelEn: "Quality Assurance" },
  { value: "sales", labelTh: "ฝ่ายขายและการตลาด", labelZh: "销售与市场部", labelEn: "Sales & Marketing" },
];

export function localizeDepartment(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  const val = raw.trim().toLowerCase();
  if (
    val === "production" ||
    val === "生产部" ||
    val === "ฝ่ายผลิต" ||
    val === "แผนกการผลิต" ||
    val.includes("生产") ||
    val.includes("production")
  ) {
    if (lang === "th") return "ฝ่ายผลิต";
    if (lang === "zh") return "生产部";
    return "Production";
  }
  if (
    val === "hr" ||
    val === "human resources" ||
    val === "人事部" ||
    val === "ฝ่ายบุคคล" ||
    val === "แผนกบุคคล" ||
    val.includes("人事")
  ) {
    if (lang === "th") return "ฝ่ายบุคคล";
    if (lang === "zh") return "人事部";
    return "HR";
  }
  if (
    val === "finance" ||
    val === "accounting" ||
    val === "财务部" ||
    val === "ฝ่ายการเงิน" ||
    val === "แผนกการเงิน" ||
    val.includes("财务")
  ) {
    if (lang === "th") return "ฝ่ายการเงิน";
    if (lang === "zh") return "财务部";
    return "Finance";
  }
  if (
    val === "warehouse" ||
    val === "仓储部" ||
    val === "仓库" ||
    val === "ฝ่ายคลังสินค้า" ||
    val === "แผนกคลังสินค้า" ||
    val.includes("仓储") ||
    val.includes("仓库")
  ) {
    if (lang === "th") return "ฝ่ายคลังสินค้า";
    if (lang === "zh") return "仓储部";
    return "Warehouse";
  }
  if (
    val === "it" ||
    val === "tech" ||
    val === "技术部" ||
    val === "信息技术部" ||
    val === "ฝ่ายไอที" ||
    val === "แผนกไอที" ||
    val.includes("技术")
  ) {
    if (lang === "th") return "ฝ่ายไอที";
    if (lang === "zh") return "技术部";
    return "IT";
  }
  if (
    val === "management" ||
    val === "管理部" ||
    val === "ฝ่ายบริหาร" ||
    val === "แผนกบริหาร" ||
    val.includes("管理")
  ) {
    if (lang === "th") return "ฝ่ายบริหาร";
    if (lang === "zh") return "管理部";
    return "Management";
  }
  if (
    val === "quality" ||
    val === "qc" ||
    val === "qa" ||
    val === "品保部" ||
    val === "ฝ่ายควบคุมคุณภาพ"
  ) {
    if (lang === "th") return "ฝ่ายควบคุมคุณภาพ";
    if (lang === "zh") return "品保部";
    return "Quality Assurance";
  }
  if (
    val === "sales" ||
    val === "marketing" ||
    val === "销售部" ||
    val === "ฝ่ายขาย"
  ) {
    if (lang === "th") return "ฝ่ายขาย";
    if (lang === "zh") return "销售部";
    return "Sales";
  }
  return raw;
}

// 3. POSITION / TITLE
export const POSITION_OPTIONS: MasterDataOption[] = [
  { value: "operator", labelTh: "พนักงานทั่วไป", labelZh: "普工", labelEn: "General Worker" },
  { value: "supervisor", labelTh: "หัวหน้างาน", labelZh: "组长", labelEn: "Supervisor" },
  { value: "manager", labelTh: "ผู้จัดการ", labelZh: "经理", labelEn: "Manager" },
  { value: "technician", labelTh: "ช่างเทคนิค", labelZh: "技术员", labelEn: "Technician" },
  { value: "hr_officer", labelTh: "เจ้าหน้าที่บุคคล", labelZh: "人事专员", labelEn: "HR Officer" },
  { value: "accountant", labelTh: "พนักงานบัญชี", labelZh: "会计", labelEn: "Accountant" },
  { value: "engineer", labelTh: "วิศวกร", labelZh: "工程师", labelEn: "Engineer" },
  { value: "warehouse_keeper", labelTh: "เจ้าหน้าที่คลังสินค้า", labelZh: "仓库管理员", labelEn: "Warehouse Keeper" },
];

export function localizePosition(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  const val = raw.trim().toLowerCase();
  if (
    val === "operator" ||
    val === "general worker" ||
    val === "general_worker" ||
    val === "worker" ||
    val === "普工" ||
    val === "พนักงานทั่วไป" ||
    val === "พนักงานฝ่ายผลิต" ||
    val.includes("普工") ||
    val.includes("general worker")
  ) {
    if (lang === "th") return "พนักงานทั่วไป";
    if (lang === "zh") return "普工";
    return "General Worker";
  }
  if (
    val === "supervisor" ||
    val === "team leader" ||
    val === "组长" ||
    val === "หัวหน้างาน" ||
    val.includes("组长")
  ) {
    if (lang === "th") return "หัวหน้างาน";
    if (lang === "zh") return "组长";
    return "Supervisor";
  }
  if (
    val === "manager" ||
    val === "经理" ||
    val === "ผู้จัดการ" ||
    val.includes("经理")
  ) {
    if (lang === "th") return "ผู้จัดการ";
    if (lang === "zh") return "经理";
    return "Manager";
  }
  if (
    val === "technician" ||
    val === "技术员" ||
    val === "ช่างเทคนิค" ||
    val.includes("技术员")
  ) {
    if (lang === "th") return "ช่างเทคนิค";
    if (lang === "zh") return "技术员";
    return "Technician";
  }
  if (
    val === "hr_officer" ||
    val === "hr officer" ||
    val === "人事专员" ||
    val === "เจ้าหน้าที่บุคคล"
  ) {
    if (lang === "th") return "เจ้าหน้าที่บุคคล";
    if (lang === "zh") return "人事专员";
    return "HR Officer";
  }
  if (
    val === "accountant" ||
    val === "会计" ||
    val === "พนักงานบัญชี"
  ) {
    if (lang === "th") return "พนักงานบัญชี";
    if (lang === "zh") return "会计";
    return "Accountant";
  }
  if (
    val === "engineer" ||
    val === "工程师" ||
    val === "วิศวกร"
  ) {
    if (lang === "th") return "วิศวกร";
    if (lang === "zh") return "工程师";
    return "Engineer";
  }
  if (
    val === "warehouse_keeper" ||
    val === "仓库管理员" ||
    val === "เจ้าหน้าที่คลังสินค้า"
  ) {
    if (lang === "th") return "เจ้าหน้าที่คลังสินค้า";
    if (lang === "zh") return "仓库管理员";
    return "Warehouse Keeper";
  }
  return raw;
}

// 4. EMPLOYMENT TYPE
export function localizeEmploymentType(type: string | undefined | null, lang: Lang): string {
  if (!type) return "";
  const val = type.toLowerCase();
  if (val === "regular" || val === "permanent" || val === "正式员工" || val === "พนักงานประจำ") {
    if (lang === "th") return "พนักงานประจำ";
    if (lang === "zh") return "正式员工";
    return "Permanent Employee";
  }
  if (val === "probation" || val === "试用期" || val === "พนักงานทดลองงาน") {
    if (lang === "th") return "พนักงานทดลองงาน";
    if (lang === "zh") return "试用期员工";
    return "Probationary Employee";
  }
  if (val === "temporary" || val === "临时员工" || val === "พนักงานชั่วคราว") {
    if (lang === "th") return "พนักงานชั่วคราว";
    if (lang === "zh") return "临时员工";
    return "Temporary Employee";
  }
  if (val === "part_time" || val === "兼职员工" || val === "พนักงานพาร์ทไทม์") {
    if (lang === "th") return "พนักงานพาร์ทไทม์";
    if (lang === "zh") return "兼职员工";
    return "Part-time Employee";
  }
  return type;
}

// 5. SHIFT NAME
export function localizeShiftName(shiftName: string | undefined | null, lang: Lang): string {
  if (!shiftName) return "";
  const val = shiftName.toLowerCase();
  if (
    val.includes("standard") ||
    val.includes("标准") ||
    val.includes("มาตรฐาน") ||
    val.includes("08:00")
  ) {
    if (lang === "th") return "กะมาตรฐาน (08:00–17:00 / พัก 12:00–13:00)";
    if (lang === "zh") return "标准班（08:00–17:00 / 休息 12:00–13:00）";
    return "Standard Shift (08:00–17:00 / Break 12:00–13:00)";
  }
  if (
    val.includes("early") ||
    val.includes("早班") ||
    val.includes("กะเช้า") ||
    val.includes("07:00")
  ) {
    if (lang === "th") return "กะเช้า (07:00–16:00 / พัก 11:30–12:30)";
    if (lang === "zh") return "早班（07:00–16:00 / 休息 11:30–12:30）";
    return "Early Shift (07:00–16:00 / Break 11:30–12:30)";
  }
  if (
    val.includes("late") ||
    val.includes("中班") ||
    val.includes("晚班") ||
    val.includes("กะบ่าย") ||
    val.includes("กะดึก") ||
    val.includes("13:00")
  ) {
    if (lang === "th") return "กะบ่าย (13:00–22:00 / พัก 17:30–18:30)";
    if (lang === "zh") return "中班（13:00–22:00 / 休息 17:30–18:30）";
    return "Late Shift (13:00–22:00 / Break 17:30–18:30)";
  }
  return shiftName;
}

// 6. EMERGENCY CONTACT RELATIONSHIP
export const RELATIONSHIP_OPTIONS: MasterDataOption[] = [
  { value: "parents", labelTh: "บิดามารดา", labelZh: "父母", labelEn: "Parents" },
  { value: "spouse", labelTh: "คู่สมรส", labelZh: "配偶", labelEn: "Spouse" },
  { value: "child", labelTh: "บุตร", labelZh: "子女", labelEn: "Child" },
  { value: "sibling", labelTh: "พี่น้อง", labelZh: "兄弟姐妹", labelEn: "Sibling" },
  { value: "friend", labelTh: "เพื่อน / เพื่อนร่วมงาน", labelZh: "朋友 / 同事", labelEn: "Friend / Colleague" },
];

export function localizeRelationship(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  const val = raw.toLowerCase();
  if (val === "parents" || val === "父母" || val === "บิดามารดา") {
    if (lang === "th") return "บิดามารดา";
    if (lang === "zh") return "父母";
    return "Parents";
  }
  if (val === "spouse" || val === "配偶" || val === "คู่สมรส") {
    if (lang === "th") return "คู่สมรส";
    if (lang === "zh") return "配偶";
    return "Spouse";
  }
  if (val === "child" || val === "子女" || val === "บุตร") {
    if (lang === "th") return "บุตร";
    if (lang === "zh") return "子女";
    return "Child";
  }
  if (val === "sibling" || val === "兄弟姐妹" || val === "พี่น้อง") {
    if (lang === "th") return "พี่น้อง";
    if (lang === "zh") return "兄弟姐妹";
    return "Sibling";
  }
  if (val === "friend" || val === "朋友" || val === "เพื่อน / เพื่อนร่วมงาน" || val.includes("朋友")) {
    if (lang === "th") return "เพื่อน / เพื่อนร่วมงาน";
    if (lang === "zh") return "朋友 / 同事";
    return "Friend / Colleague";
  }
  return raw;
}

// 7. BANK OPTIONS
export const BANK_OPTIONS: MasterDataOption[] = [
  { value: "Kasikorn Bank", labelTh: "ธนาคารกสิกรไทย (KBANK)", labelZh: "开泰银行 (KBANK)", labelEn: "Kasikorn Bank (KBANK)" },
  { value: "Siam Commercial Bank", labelTh: "ธนาคารไทยพาณิชย์ (SCB)", labelZh: "汇商银行 (SCB)", labelEn: "Siam Commercial Bank (SCB)" },
  { value: "Bangkok Bank", labelTh: "ธนาคารกรุงเทพ (BBL)", labelZh: "盘谷银行 (BBL)", labelEn: "Bangkok Bank (BBL)" },
  { value: "Krungthai Bank", labelTh: "ธนาคารกรุงไทย (KTB)", labelZh: "泰京银行 (KTB)", labelEn: "Krungthai Bank (KTB)" },
  { value: "TTB Bank", labelTh: "ธนาคารทหารไทยธนชาต (TTB)", labelZh: "TTB 银行 (TTB)", labelEn: "TTB Bank" },
  { value: "Krungsri Bank", labelTh: "ธนาคารกรุงศรีอยุธยา (BAY)", labelZh: "大城银行 (BAY)", labelEn: "Krungsri Bank (BAY)" },
  { value: "Other", labelTh: "ธนาคารอื่นๆ", labelZh: "其他银行", labelEn: "Other Bank" },
];

export function localizeBankName(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  const found = BANK_OPTIONS.find(b => b.value.toLowerCase() === raw.toLowerCase() || raw.includes(b.value));
  if (found) {
    if (lang === "th") return found.labelTh;
    if (lang === "zh") return found.labelZh;
    return found.labelEn;
  }
  return raw;
}

// 8. SALARY CHANGE REASON
export function localizeSalaryReason(raw: string | undefined | null, lang: Lang): string {
  if (!raw) return "";
  if (raw.includes("初始") || raw.includes("initial") || raw.includes("แรกเข้า")) {
    if (lang === "th") return "กำหนดอัตราเงินเดือนแรกเข้า";
    if (lang === "zh") return "初始入职核定薪资";
    return "Initial onboarding salary determination";
  }
  if (raw.includes("更新") || raw.includes("update") || raw.includes("ปรับปรุง")) {
    if (lang === "th") return "ปรับปรุงข้อมูลเงินเดือนในโปรไฟล์";
    if (lang === "zh") return "档案更新调薪";
    return "Profile update salary adjustment";
  }
  return raw;
}
