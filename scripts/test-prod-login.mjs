const TARGET_URLS = [
  "https://ais-pre-7j647s55vmnk3bgvxw4c7t-484258511392.asia-southeast1.run.app",
  "https://ais-dev-7j647s55vmnk3bgvxw4c7t-484258511392.asia-southeast1.run.app",
  "http://localhost:3000"
];

const ADMIN_CREDENTIALS = {
  username: process.env.ADMIN_USERNAME,
  password: process.env.NEW_ADMIN_PASSWORD,
};

if (!ADMIN_CREDENTIALS.username || !ADMIN_CREDENTIALS.password) {
  throw new Error("ADMIN_USERNAME and NEW_ADMIN_PASSWORD are required");
}

async function testLoginOnUrl(baseUrl) {
  console.log(`\n========================================`);
  console.log(`Testing Login against: ${baseUrl}`);
  console.log(`========================================`);

  try {
    // 1. Execute POST /api/auth/login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": baseUrl,
      },
      body: JSON.stringify(ADMIN_CREDENTIALS),
    });

    const status = loginRes.status;
    console.log(`HTTP_STATUS = ${status}`);

    const resJson = await loginRes.json().catch(() => null);
    const setCookie = loginRes.headers.get("set-cookie");

    const authPass = status === 200 && resJson && resJson.ok === true && resJson.user?.role === "admin";
    console.log(`AUTH = ${authPass ? "PASS" : "FAIL"}`);

    const token = resJson?.token;
    const sessionCreate = Boolean(token || setCookie);
    console.log(`SESSION_CREATE = ${sessionCreate ? "YES" : "NO"}`);

    let cookieHeader = "";
    if (setCookie) {
      const match = setCookie.match(/session_token=([^;]+)/);
      if (match) {
        cookieHeader = `session_token=${match[1]}`;
      }
    }

    const sessionSave = Boolean(token || cookieHeader);
    console.log(`SESSION_SAVE = ${sessionSave ? "YES" : "NO"}`);

    if (!authPass) {
      console.error(`Login failed on ${baseUrl}:`, resJson);
      return { success: false, baseUrl, status };
    }

    // 2. Test Session Restore via GET /api/db/snapshot (simulating page reload with Bearer & Cookie)
    const restoreHeaders = {
      "Origin": baseUrl,
    };
    if (token) {
      restoreHeaders["Authorization"] = `Bearer ${token}`;
    }
    if (cookieHeader) {
      restoreHeaders["Cookie"] = cookieHeader;
    }

    const restoreRes = await fetch(`${baseUrl}/api/db/snapshot`, {
      method: "GET",
      headers: restoreHeaders,
    });

    const restoreStatus = restoreRes.status;
    const restoreJson = await restoreRes.json().catch(() => null);

    const restorePass = restoreStatus === 200 && restoreJson && restoreJson.ok === true && restoreJson.db?.users?.length > 0;
    console.log(`SESSION_RESTORE = ${restorePass ? "PASS" : "FAIL"} (HTTP ${restoreStatus})`);

    return {
      success: authPass && restorePass,
      baseUrl,
      status,
      authPass,
      sessionCreate,
      sessionSave,
      restorePass,
    };
  } catch (err) {
    console.error(`Error testing ${baseUrl}:`, err.message);
    return { success: false, baseUrl, error: err.message };
  }
}

async function runAll() {
  const results = [];
  for (const url of TARGET_URLS) {
    const res = await testLoginOnUrl(url);
    results.push(res);
  }

  console.log("\n================ SUMMARY ================");
  for (const r of results) {
    console.log(`${r.baseUrl}: ${r.success ? "SUCCESS" : "FAILED"}`);
  }
}

runAll();
