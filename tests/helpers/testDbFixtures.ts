import { createSeedDb } from "../../src/data/seedDb.js";

export function createLoginTestDb() {
  const db = createSeedDb();
  const admin = db.users.find((user) => user.username === "admin");
  if (!admin) {
    throw new Error("Admin fixture user is missing");
  }
  admin.passwordHash = "admin123";
  return db;
}
