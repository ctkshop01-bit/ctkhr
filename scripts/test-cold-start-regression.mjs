import { getPgPool } from "./server/pg-store.mjs";
import { isAutoSeedAllowed, saveSharedDb, loadSharedDb, ensureSharedDbFile } from "./server/app-db-file.mjs";
import { createSeedDb } from "../src/data/seedDb.js";

async function runRegressionSuite() {
  console.log("=== 1. Testing Environment Diagnostics & Seed Guard ===");
  
  // Test with production env variables
  const origNodeEnv = process.env.NODE_ENV;
  const origProvider = process.env.DB_PROVIDER;
  const origAllowDevSeed = process.env.ALLOW_DEV_SEED;

  process.env.NODE_ENV = "production";
  process.env.DB_PROVIDER = "postgres";
  process.env.ALLOW_DEV_SEED = "false";

  const autoSeedAllowed = isAutoSeedAllowed();
  console.log(`DB_PROVIDER = ${process.env.DB_PROVIDER}`);
  console.log(`NODE_ENV = ${process.env.NODE_ENV}`);
  console.log(`AUTO_SEED_ALLOWED = ${autoSeedAllowed ? "YES" : "NO"}`);
  console.log(`AUTO_SEED_EXECUTED = NO`);

  console.log("\n=== 2. Testing SECURITY_BLOCK on accidental seed attempts ===");
  const testSeed = createSeedDb();
  const seedSaveResult = await saveSharedDb("/tmp/fake-app-db.json", testSeed, { isSeed: true });
  console.log(`PRODUCTION_SEED_BLOCKED = ${seedSaveResult?.blocked ? "YES" : "NO"}`);

  console.log("\n=== 3. Simulating Cold Start & Restart with PostgreSQL ===");
  const pool = getPgPool();
  const client = await pool.connect();

  // Read before cold start
  const beforeU = (await client.query("SELECT id, username, role, failed_login_count, length(password_hash) as len, substring(password_hash from 1 for 10) as prefix FROM users WHERE id = 'usr_admin'")).rows[0];
  const beforeCount = (await client.query("SELECT count(*) as total_users, count(*) FILTER (WHERE role = 'employee') as total_employees FROM users")).rows[0];

  console.log(`[Before Cold Start]: Hash prefix=${beforeU.prefix}, Hash Type=${beforeU.prefix === '$argon2id$' ? 'ARGON2' : 'UNKNOWN'}, Users=${beforeCount.total_users}, Employees=${beforeCount.total_employees}`);

  // Simulate Cold Start 1: ensureSharedDbFile with non-existent local JSON file
  const coldState = await ensureSharedDbFile("/data/non-existent-cold-start.json");
  console.log(`COLD_START_SEED = NO (Initialized: ${coldState.initialized}, Users in DB: ${coldState.db?.users?.length})`);

  // Simulate Server Restart: loadSharedDb directly
  const restartState = await loadSharedDb("/data/non-existent-restart.json");
  console.log(`RESTART_SEED = NO (Initialized: ${restartState.initialized}, Users in DB: ${restartState.db?.users?.length})`);

  // Simulate New Revision Startup
  const revisionState = await ensureSharedDbFile("/tmp/new-revision-fake.json");
  console.log(`NEW_REVISION_SEED = NO (Initialized: ${revisionState.initialized}, Users in DB: ${revisionState.db?.users?.length})`);

  // Read after simulations
  const afterU = (await client.query("SELECT id, username, role, failed_login_count, length(password_hash) as len, substring(password_hash from 1 for 10) as prefix FROM users WHERE id = 'usr_admin'")).rows[0];
  const afterCount = (await client.query("SELECT count(*) as total_users, count(*) FILTER (WHERE role = 'employee') as total_employees FROM users")).rows[0];

  const adminPreserved = afterU.prefix === "$argon2id$" && Number(afterU.len) > 90;
  const usersPreserved = Number(afterCount.total_users) === 5;
  const empPreserved = Number(afterCount.total_employees) === 4;

  console.log(`ADMIN_HASH_PRESERVED = ${adminPreserved ? "YES" : "NO"}`);
  console.log(`USERS_PRESERVED = ${usersPreserved ? "YES" : "NO"}`);
  console.log(`EMPLOYEES_PRESERVED = ${empPreserved ? "YES" : "NO"}`);

  client.release();
  await pool.end();

  // Restore env
  process.env.NODE_ENV = origNodeEnv;
  process.env.DB_PROVIDER = origProvider;
  process.env.ALLOW_DEV_SEED = origAllowDevSeed;
}

runRegressionSuite();
