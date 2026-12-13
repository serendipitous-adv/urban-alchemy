import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("telemetry panorama overlays use the GitHub Pages base path", () => {
  assert.equal(css.includes('background-image:url("/urban-alchemy/assets/telemetry-valley.png")'), true);
  assert.equal(css.includes('background-image:url("/assets/telemetry-valley.png")'), false);
});
