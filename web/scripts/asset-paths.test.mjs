import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("telemetry panorama overlays use the GitHub Pages base path", () => {
  assert.equal((css.match(/url\\("\\/urban-alchemy\\/assets\\/telemetry-valley\\.png"\\)/g) ?? []).length, 1);
  assert.doesNotMatch(css, /url\\("\\/assets\\/telemetry-valley\\.png"\\)/);
});
