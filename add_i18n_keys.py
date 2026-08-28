import re

new_keys = {
    "auth.loginHeroTitle": {
        "zh": "让工作更高效 每天在 CTHR",
        "th": "ทำงานง่ายขึ้น ทุกวันกับ CTHR",
        "en": "Work Smarter Every Day with CTHR"
    },
    "auth.loginHeroSub": {
        "zh": "打卡 · 请假 · OT · 工资单 ทุกอย่างอยู่ในที่เดียว",
        "th": "เช็กอิน · ลางาน · OT · เงินเดือน ทุกอย่างอยู่ในที่เดียว",
        "en": "Check-in · Leave · Overtime · Payroll All in One Place"
    },
    "auth.welcomeBack": {
        "zh": "欢迎回来",
        "th": "ยินดีต้อนรับกลับ",
        "en": "Welcome Back"
    },
    "auth.startWorkDay": {
        "zh": "开启您高效的一天",
        "th": "เริ่มต้นวันทำงานของคุณกับ CTHR",
        "en": "Start your workday with CTHR"
    },
    "auth.readyForWork": {
        "zh": "随时高效开工 / Ready for work ✨",
        "th": "พร้อมเริ่มงานวันนี้ / Ready for work ✨",
        "en": "Ready for work today ✨"
    },
    "auth.accountLabel": {
        "zh": "账号 / Account",
        "th": "บัญชีผู้ใช้ / Account",
        "en": "Account / Username"
    },
    "auth.passwordLabel": {
        "zh": "密码 / Password",
        "th": "รหัสผ่าน / Password",
        "en": "Password"
    },
    "auth.langLabel": {
        "zh": "语言 / Language",
        "th": "ภาษา / Language",
        "en": "Language"
    },
    "auth.rememberMe": {
        "zh": "记住账号",
        "th": "จดจำฉัน",
        "en": "Remember me"
    },
    "auth.forgotPasswordLink": {
        "zh": "忘记密码？",
        "th": "ลืมรหัสผ่าน?",
        "en": "Forgot password?"
    },
    "auth.loginBtn": {
        "zh": "登录系统",
        "th": "เข้าสู่ระบบ",
        "en": "Login"
    },
    "auth.fastMobile": {
        "zh": "高效移动端",
        "th": "Fast & Mobile",
        "en": "Fast & Mobile"
    },
    "auth.secureCloud": {
        "zh": "云端加密",
        "th": "Secure Cloud",
        "en": "Secure Cloud"
    },
    "auth.thaiWorkplace": {
        "zh": "泰企合规标准",
        "th": "Thai Workplace",
        "en": "Thai Workplace"
    },
    "auth.checkInToday": {
        "zh": "今日考勤打卡",
        "th": "CHECK IN TODAY",
        "en": "CHECK IN TODAY"
    },
    "auth.checkedIn": {
        "zh": "已打卡 ✓",
        "th": "Checked in ✓",
        "en": "Checked in ✓"
    },
    "auth.leaveApproved": {
        "zh": "已批准 ✨",
        "th": "Approved ✨",
        "en": "Approved ✨"
    },
    "auth.payrollReady": {
        "zh": "工资单已生成",
        "th": "Salary Ready",
        "en": "Salary Ready"
    },
    "auth.happyWork": {
        "zh": "快乐工作",
        "th": "Happy Work",
        "en": "Happy Work"
    },
    "admin.dash.welcomeMorning": {
        "zh": "早上好，{name} 👋",
        "th": "สวัสดีตอนเช้า, {name} 👋",
        "en": "Good morning, {name} 👋"
    },
    "admin.dash.headerAttendanceSummary": {
        "zh": "今日已到岗 {clockedIn}/{total} 人 (未到岗 {notClockedIn} 人，迟到 {late} 人) • 请假 {onLeave} 人",
        "th": "วันนี้มีพนักงานเข้าทำงาน {clockedIn}/{total} คน (ยังไม่เข้า {notClockedIn} คน, สาย {late} คน) • ลา {onLeave} คน",
        "en": "Clocked in today: {clockedIn}/{total} (Absent: {notClockedIn}, Late: {late}) • On Leave: {onLeave}"
    },
    "admin.dash.activeEmployees": {
        "zh": "在职: {count} 人",
        "th": "active: {count} คน",
        "en": "active: {count} active"
    },
    "admin.dash.clockedPercent": {
        "zh": "已到岗 {percent}%",
        "th": "เข้างานแล้ว {percent}%",
        "en": "Clocked in {percent}%"
    },
    "admin.dash.leavesApproved": {
        "zh": "已批准请假",
        "th": "อนุมัติการลาเรียบร้อย",
        "en": "Approved leaves"
    },
    "admin.dash.todayOtReqs": {
        "zh": "今日加班申报",
        "th": "ผู้ขอสิทธิ์ทำ OT วันนี้",
        "en": "Today Overtime Applicants"
    },
    "admin.dash.pendingCounts": {
        "zh": "{leave} 请假 • {ot} OT",
        "th": "{leave} ลา • {ot} OT",
        "en": "{leave} Leaves • {ot} OT"
    },
    "admin.dash.itemsCount": {
        "zh": "{count} 项",
        "th": "{count} รายการ",
        "en": "{count} items"
    },
    "admin.dash.announcementMgmt": {
        "zh": "公告发布与管理",
        "th": "การจัดการประกาศ",
        "en": "Announcement Management"
    },
    "admin.dash.announcementMgmtDesc": {
        "zh": "企业内部通知公告与员工全员确认",
        "th": "ประกาศภายในองค์กร",
        "en": "Internal company announcements"
    },
    "admin.dash.publishBtn": {
        "zh": "+ 发布新公告",
        "th": "+ เผยแพร่ประกาศ",
        "en": "+ Publish Announcement"
    },
    "admin.dash.employeeFallback": {
        "zh": "员工",
        "th": "พนักงาน",
        "en": "Employee"
    },
    "admin.dash.mascotGreeting": {
        "zh": "您好！✨",
        "th": "สวัสดีครับ! ✨",
        "en": "Hello! ✨"
    }
}

with open('src/i18n/translations.ts', 'r', encoding='utf-8') as f:
    content = f.read()

for lang in ['zh', 'th', 'en']:
    # Find position of export const lang: Dict = {
    marker = f"export const {lang}: Dict = {{"
    idx = content.find(marker)
    if idx == -1:
        print(f"Error: {marker} not found")
        continue
    
    insert_str = ""
    for k, v in new_keys.items():
        val = v[lang].replace('"', '\\"')
        insert_str += f'  "{k}": "{val}",\n'
    
    # Insert after marker
    insert_pos = idx + len(marker) + 1
    content = content[:insert_pos] + insert_str + content[insert_pos:]

with open('src/i18n/translations.ts', 'w', encoding='utf-8') as f:
    f.write(content)

print("Successfully injected new keys into translations.ts")
