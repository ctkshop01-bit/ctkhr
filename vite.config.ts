import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { VitePWA } from "vite-plugin-pwa";
import { createWebManifest, PWA_ASSET_VERSION } from "./src/pwa/pwaConfig";
import {
  DEFAULT_APP_VERSION,
  DEFAULT_BUILD_ID,
  DEFAULT_DEPLOYED_AT,
} from "./version.constants.mjs";

const versionedManifestHref = `/manifest.webmanifest?v=${PWA_ASSET_VERSION}`;

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || DEFAULT_APP_VERSION),
    __BUILD_ID__: JSON.stringify(process.env.BUILD_ID || DEFAULT_BUILD_ID),
    __DEPLOYED_AT__: JSON.stringify(process.env.DEPLOYED_AT || DEFAULT_DEPLOYED_AT),
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
  build: {
    sourcemap: "hidden",
    rollupOptions: {
      output: {
        entryFileNames: "assets/js/[name]-[hash].js",
        chunkFileNames: "assets/js/[name]-[hash].js",
        assetFileNames: "assets/[ext]/[name]-[hash].[ext]",
      },
    },
  },
  plugins: [
    react({
      babel: {
        plugins: ["react-dev-locator"],
      },
    }),
    tsconfigPaths(),
    VitePWA({
      injectRegister: false,
      registerType: "autoUpdate",
      includeAssets: ["favicon-v2.1.svg", "favicon.png", "apple-touch-icon-v2.1.png", "cthr-logo-v2.1.png"],
      manifest: createWebManifest(),
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: /^\/api\/.*/i,
            handler: "NetworkOnly",
          },
        ],
      },
    }),
    {
      name: "dev-api-server",
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url && (req.url === "/api" || req.url.startsWith("/api/"))) {
            try {
              const { handleApiRequest } = await import("./scripts/server/http-api.mjs");
              const { saveSharedDb, isAutoSeedAllowed } = await import("./scripts/server/app-db-file.mjs");
              const dataFilePath = process.env.APP_DB_FILE
                ? resolve(process.env.APP_DB_FILE)
                : resolve(process.cwd(), "data", "app-db.json");
              if (isAutoSeedAllowed() && !existsSync(dataFilePath)) {
                try {
                  const { createSeedDb } = await import("./src/data/seedDb.ts");
                  await saveSharedDb(dataFilePath, createSeedDb(), { isSeed: true });
                } catch (seedErr) {
                  console.error("[Dev API Auto-Seed Error]:", seedErr);
                }
              }
              const handled = await handleApiRequest(req, res, { dataFilePath });
              if (handled) return;
            } catch (err) {
              console.error("[Dev API Middleware Error]:", err);
              if (!res.headersSent) {
                res.statusCode = 500;
                res.setHeader("Content-Type", "application/json; charset=utf-8");
                res.end(JSON.stringify({ ok: false, message: "Dev API Internal Error" }));
              }
              return;
            }
            if (!res.headersSent) {
              res.statusCode = 404;
              res.setHeader("Content-Type", "application/json; charset=utf-8");
              res.end(JSON.stringify({ ok: false, message: "API Endpoint Not Found" }));
            }
            return;
          }
          next();
        });
      },
    },
    {
      name: "version-pwa-manifest-link",
      transformIndexHtml(html) {
        return html.replace(
          /href="\/manifest\.webmanifest(?:\?v=\d+)?"/g,
          `href="${versionedManifestHref}"`,
        );
      },
      closeBundle() {
        const indexHtmlPath = resolve(process.cwd(), "dist", "index.html");
        if (!existsSync(indexHtmlPath)) {
          return;
        }

        const html = readFileSync(indexHtmlPath, "utf8").replace(
          /href="\/manifest\.webmanifest(?:\?v=\d+)?"/g,
          `href="${versionedManifestHref}"`,
        );
        writeFileSync(indexHtmlPath, html);
      },
    },
  ],
});
