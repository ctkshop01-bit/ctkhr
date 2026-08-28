import express from "express";
import path from "node:path";
import { existsSync } from "node:fs";
// @ts-expect-error - JavaScript ESM server module
import { handleApiRequest } from "./scripts/server/http-api.mjs";
// @ts-expect-error - JavaScript ESM server module
import { saveSharedDb, isAutoSeedAllowed } from "./scripts/server/app-db-file.mjs";

async function startServer() {
  const app = express();
  const PORT = Number(
    process.env.PORT ||
    process.env.DEFAULT_APP_PORT ||
    3000
  );
  const dataFilePath = process.env.APP_DB_FILE
    ? path.resolve(process.env.APP_DB_FILE)
    : path.resolve(process.cwd(), "data", "app-db.json");

  const dbProvider = process.env.DB_PROVIDER === "postgres" ? "postgres" : "json";
  const nodeEnv = process.env.NODE_ENV || "development";
  if (nodeEnv === "production" && dbProvider !== "postgres") {
    console.warn("[Server Boot Warning]: DB_PROVIDER is not set to postgres in production. Running with JSON database file storage.");
  }
  const autoSeedAllowed = isAutoSeedAllowed();
  let autoSeedExecuted = false;

  console.log("[Server Boot Diagnostics]:");
  console.log(`DB_PROVIDER = ${dbProvider}`);
  console.log(`NODE_ENV = ${nodeEnv}`);
  console.log(`AUTO_SEED_ALLOWED = ${autoSeedAllowed ? "YES" : "NO"}`);

  // ONLY execute dev seed if strictly allowed (NODE_ENV !== 'production' && DB_PROVIDER !== 'postgres' && ALLOW_DEV_SEED === 'true')
  if (autoSeedAllowed && !existsSync(dataFilePath)) {
    try {
      const { createSeedDb } = await import("./src/data/seedDb");
      await saveSharedDb(dataFilePath, createSeedDb(), { isSeed: true });
      autoSeedExecuted = true;
      console.log("[Server DB Auto-Seed]: Successfully initialized default dev database");
    } catch (seedErr) {
      console.error("[Server DB Auto-Seed Error]:", seedErr);
    }
  }

  console.log(`AUTO_SEED_EXECUTED = ${autoSeedExecuted ? "YES" : "NO"}`);

  // 1. API Route Middleware: Handles ALL /api/* and /health/* requests with Priority #1
  app.use(async (req, res, next) => {
    if (
      req.url &&
      (req.url === "/api" ||
        req.url.startsWith("/api/") ||
        req.url === "/health" ||
        req.url.startsWith("/health/"))
    ) {
      try {
        const handled = await handleApiRequest(req, res, { dataFilePath });
        if (handled) return;
      } catch (err) {
        console.error("[API Middleware Error]:", err);
        if (!res.headersSent) {
          res.status(500).json({ ok: false, message: "Internal Server Error", error: "SERVER_ERROR" });
        }
        return;
      }
      if (!res.headersSent) {
        res.status(404).json({ ok: false, message: "Endpoint not found", error: "API_NOT_FOUND" });
      }
      return;
    }
    next();
  });

  // 2. Vite dev middleware OR Static serving with SPA fallback
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, host: "0.0.0.0", port: PORT },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), "dist");

    // Static asset serving with cache headers
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith("index.html") || filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
          } else {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );

    // SPA Fallback for all other frontend routes (Explicitly ignoring /api/*)
    app.get("/{*splat}", (req, res) => {
      if (req.path.startsWith("/api")) {
        return res.status(404).json({ ok: false, message: "Endpoint not found", error: "API_NOT_FOUND" });
      }
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[CTHR V2.1 Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
