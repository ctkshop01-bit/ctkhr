import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const FAVICON_PATH = resolve(process.cwd(), "public", "favicon-v2.1.svg");

test("favicon source uses the official CTHR calendar checkmark and ctk/ssd typography", () => {
  const svg = readFileSync(FAVICON_PATH, "utf8");

  assert.match(svg, /linearGradient/);
  assert.match(svg, /ctk/);
  assert.match(svg, /ssd/);
  assert.match(svg, /checkGrad/);
});
