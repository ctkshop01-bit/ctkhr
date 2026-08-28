import { existsSync } from "node:fs";
import { readFile, copyFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, "..");
const PUBLIC_DIR = resolve(PROJECT_ROOT, "public");
const SOURCE_ICON = existsSync(resolve(PUBLIC_DIR, "favicon-v2.1.svg"))
  ? resolve(PUBLIC_DIR, "favicon-v2.1.svg")
  : existsSync(resolve(PUBLIC_DIR, "favicon-v2.svg"))
  ? resolve(PUBLIC_DIR, "favicon-v2.svg")
  : resolve(PUBLIC_DIR, "cthr-logo-v2.1.svg");
const MASKABLE_SOURCE = existsSync(resolve(PUBLIC_DIR, "maskable-icon-source.svg"))
  ? resolve(PUBLIC_DIR, "maskable-icon-source.svg")
  : SOURCE_ICON;

const standardTargets = [
  { file: "cthr-icon-48-v2.1.png", size: 48 },
  { file: "cthr-icon-72-v2.1.png", size: 72 },
  { file: "cthr-icon-96-v2.1.png", size: 96 },
  { file: "cthr-icon-128-v2.1.png", size: 128 },
  { file: "cthr-icon-144-v2.1.png", size: 144 },
  { file: "cthr-icon-152-v2.1.png", size: 152 },
  { file: "apple-touch-icon-v2.1.png", size: 180 },
  { file: "pwa-192x192-v2.1.png", size: 192 },
  { file: "pwa-384x384-v2.1.png", size: 384 },
  { file: "pwa-512x512-v2.1.png", size: 512 },
  { file: "favicon.png", size: 64 },
  { file: "cthr-logo-v2.1.png", size: 512 },
];

async function generate() {
  const svgBuffer = await readFile(SOURCE_ICON);
  const maskableSvgBuffer = await readFile(MASKABLE_SOURCE);

  // Generate standard icons
  await Promise.all(
    standardTargets.map(({ file, size }) =>
      sharp(svgBuffer, { density: size >= 384 ? 384 : 144 })
        .resize(size, size)
        .png({ quality: 100, compressionLevel: 9 })
        .toFile(resolve(PUBLIC_DIR, file)),
    ),
  );

  // Generate Maskable 512x512
  await sharp(maskableSvgBuffer, { density: 384 })
    .resize(512, 512)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(resolve(PUBLIC_DIR, "maskable-512x512-v2.1.png"));

  // Also copy SVG as cthr-logo-v2.1.svg, favicon-v2.1.svg and favicon.svg
  await copyFile(SOURCE_ICON, resolve(PUBLIC_DIR, "cthr-logo-v2.1.svg"));
  await copyFile(SOURCE_ICON, resolve(PUBLIC_DIR, "favicon-v2.1.svg"));
  await copyFile(SOURCE_ICON, resolve(PUBLIC_DIR, "favicon.svg"));

  // Also produce favicon.ico (using 32x32 / 48x48 png inside ico)
  const icoBuffer = await sharp(svgBuffer, { density: 144 })
    .resize(48, 48)
    .png()
    .toBuffer();
  await sharp(icoBuffer).toFile(resolve(PUBLIC_DIR, "favicon.ico"));

  console.log(`Generated all CTHR V2.1 brand & PWA icons successfully!`);
}

generate().catch(err => {
  console.error("Error generating icons:", err);
  process.exit(1);
});
