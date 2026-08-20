if (process.platform === "win32") {
  const os = require("node:os");
  const originalUserInfo = os.userInfo;

  os.userInfo = (...args) => {
    try {
      return originalUserInfo(...args);
    } catch (error) {
      if (error?.code !== "ERR_SYSTEM_ERROR") throw error;

      const username = process.env.USERNAME || "local-test-user";
      const homedir = process.env.USERPROFILE || os.homedir();
      return { username, uid: -1, gid: -1, shell: null, homedir };
    }
  };
}
