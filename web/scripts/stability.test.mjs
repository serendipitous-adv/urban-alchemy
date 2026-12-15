import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
const styles = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
const supabase = await readFile(new URL("../src/lib/supabase.ts", import.meta.url), "utf8");

test("player notices use one centered, dismissible presentation and never auto-expire", () => {
  assert.match(main, /ua-notice-backdrop/);
  assert.match(main, /data-ua-notice-close/);
  assert.match(main, /event\.key === "Escape" && notice/);
  assert.match(styles, /#app>\.ua-notice-backdrop[\s\S]*place-items:center/);
  assert.match(styles, /\.ua-notice-close/);
  assert.doesNotMatch(main, /setTimeout\([^\n]*notice/);
});

test("Supabase keeps a stable project-derived auth storage key across builds", () => {
  assert.match(supabase, /persistSession:\s*true/);
  assert.match(supabase, /autoRefreshToken:\s*true/);
  assert.match(supabase, /sb-\$\{new URL\(supabaseUrl\)\.hostname\.split\("\."\)\[0\]\}-auth-token/);
  assert.match(supabase, /storageKey:\s*authStorageKey/);
});

test("new app assets are detected without interrupting active modules", () => {
  assert.match(main, /cache:\s*"no-store"/);
  assert.match(main, /deploymentUpdateAvailable/);
  assert.match(main, /activeModule === null && !document\.hidden/);
  assert.match(main, /if \(deploymentUpdateAvailable\) \{ window\.location\.reload\(\); return; \}/);
  assert.match(main, /visibilitychange/);
});
