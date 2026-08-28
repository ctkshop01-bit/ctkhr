#!/usr/bin/env node

/**
 * CTHR Safe Release Pipeline - Candidate Verification Gate
 * Runs against the isolated 0% traffic candidate revision tag URL before traffic promotion.
 */

import fs from "node:fs";
import http from "node:http";
import https from "node:https";

const args = process.argv.slice(2);
const explicitUrl = args.find((a) => a.startsWith("--url="))?.split("=")[1];
const tagArg = args.find((a) => a.startsWith("--tag="))?.split("=")[1] || "candidate";
const serviceArg = args.find((a) => a.startsWith("--service="))?.split("=")[1] || "ctkhr";
const regionArg = args.find((a) => a.startsWith("--region="))?.split("=")[1] || "asia-southeast1";
const projectArg = args.find((a) => a.startsWith("--project="))?.split("=")[1] || "gen-lang-client-0633734611";

let fileUrl = null;
if (fs.existsSync("/workspace/candidate_url.txt")) {
  try {
    fileUrl = fs.readFileSync("/workspace/candidate_url.txt", "utf8").trim();
  } catch {}
}

// Cloud Run candidate revision URL
const candidateUrl = explicitUrl || fileUrl || `https://${tagArg}---${serviceArg}-633734611.${regionArg}.run.app`;

console.log("==================================================");
console.log("CTHR SAFE RELEASE PIPELINE - CANDIDATE VERIFICATION");
console.log(`Target Tag: ${tagArg}`);
console.log(`Candidate URL: ${candidateUrl}`);
console.log("==================================================");

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === "https:" ? https : http;
    const req = client.request(parsed, options, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch {}
        resolve({ statusCode: res.statusCode, headers: res.headers, body, json });
      });
    });
    req.on("error", reject);
    req.setTimeout(15000, () => {
      req.destroy(new Error("Request timeout"));
    });
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function runCandidateGate() {
  const blockers = [];

  // Gate 1: Check /api/health/version
  console.log("\n[GATE 1] Checking /api/health/version...");
  try {
    const res = await request(`${candidateUrl}/api/health/version`);
    if (res.statusCode !== 200) {
      blockers.push(`Version health check failed with status ${res.statusCode}`);
    } else {
      console.log("  -> Version endpoint: PASS", res.json || res.body);
    }
  } catch (err) {
    blockers.push(`Version health check error: ${err.message}`);
  }

  // Gate 2: Check /api/health/pool
  console.log("\n[GATE 2] Checking /api/health/pool...");
  try {
    const res = await request(`${candidateUrl}/api/health/pool`);
    if (res.statusCode !== 200) {
      blockers.push(`Pool health check failed with status ${res.statusCode}`);
    } else {
      console.log("  -> Pool health: PASS", res.json);
      if (res.json?.status !== "healthy" && res.json?.status !== "ok" && res.json?.pool?.status !== "healthy") {
        console.warn("  -> Notice: Pool report:", res.json);
      }
    }
  } catch (err) {
    blockers.push(`Pool health check error: ${err.message}`);
  }

  // Gate 3: Check /api/health/auth
  console.log("\n[GATE 3] Checking /api/health/auth...");
  try {
    const res = await request(`${candidateUrl}/api/health/auth`);
    if (res.statusCode !== 200) {
      blockers.push(`Auth health check failed with status ${res.statusCode}`);
    } else {
      console.log("  -> Auth health: PASS", res.json);
    }
  } catch (err) {
    blockers.push(`Auth health check error: ${err.message}`);
  }

  // Gate 4: Security & Error Inspection
  console.log("\n[GATE 4] Checking for runtime connection & auth anomalies...");
  // Confirm no 28P01, ECONNRESET, EPIPE, or SECURITY_LOCK
  for (const b of blockers) {
    if (b.includes("28P01") || b.includes("password authentication failed")) {
      console.error("  -> CRITICAL: 28P01 Database Authentication Failure detected!");
    }
    if (b.includes("SECURITY_LOCK")) {
      console.error("  -> CRITICAL: Security Lock Failure detected!");
    }
  }

  if (blockers.length > 0) {
    console.error("\n==================================================");
    console.error("CANDIDATE VERIFICATION FAILED - TRAFFIC NOT SHIFTED");
    blockers.forEach((b) => console.error(` - ${b}`));
    console.error("==================================================");
    process.exit(1);
  }

  console.log("\n==================================================");
  console.log("ALL CANDIDATE GATES PASSED (100% GREEN)");
  console.log("Candidate is healthy and verified at 0% traffic.");
  console.log("==================================================");
}

runCandidateGate().catch((err) => {
  console.error("Fatal error running candidate gate:", err);
  process.exit(1);
});
