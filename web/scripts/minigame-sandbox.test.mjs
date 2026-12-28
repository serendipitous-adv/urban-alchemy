import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { validateGameDirectory, validateGameSource, validateManifest } from "./validate-minigames.mjs";

const root = fileURLToPath(new URL("../minigames/games/first-light/", import.meta.url));
const runtime = await readFile(new URL("../src/minigames/sandbox.ts", import.meta.url), "utf8");
const guide = await readFile(new URL("../src/services/playerGuide.ts", import.meta.url), "utf8");
const edge = await readFile(new URL("../supabase/functions/submit-minigame/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/202612270002_minigame_submissions.sql", import.meta.url), "utf8");

test("the sample mini-game package satisfies the v1 contribution contract", async () => {
  assert.deepEqual(await validateGameDirectory(root), []);
});

test("manifest validation rejects unsupported versions and unsafe identifiers", () => {
  assert.ok(validateManifest({ schema_version: 99, sdk_version: 1, id: "../escape" }, "escape").length > 0);
});

test("static source checks reject direct network, storage, and dynamic-code capabilities", () => {
  assert.ok(validateGameSource("fetch('https://example.com')").length > 0);
  assert.ok(validateGameSource("localStorage.setItem('x','y')").length > 0);
  assert.ok(validateGameSource("new Function('return 1')").length > 0);
  assert.deepEqual(validateGameSource("const answer = 42;"), []);
});

test("sandbox runtime uses an opaque scripts-only iframe and a bounded message bridge", () => {
  assert.match(runtime, /setAttribute\("sandbox",\s*"allow-scripts"\)/);
  assert.match(runtime, /default-src 'none'/);
  assert.match(runtime, /connect-src 'none'/);
  assert.match(runtime, /event\.source !== iframe\.contentWindow/);
  assert.match(runtime, /MAX_MESSAGE_BYTES/);
  assert.doesNotMatch(runtime, /allow-same-origin/);
});

test("submission endpoint requires active verified identity and a published quest", () => {
  assert.match(edge, /ua_is_active_player/);
  assert.match(edge, /ua_is_verified_player/);
  assert.match(edge, /status=eq\.published/);
  assert.match(edge, /GITHUB_APP_PRIVATE_KEY/);
  assert.match(edge, /draft: true/);
});

test("submission records preserve original player attribution and restrict direct writes", () => {
  assert.match(migration, /submitted_by uuid not null references auth\.users\(id\) on delete restrict/);
  assert.match(migration, /revoke all on public\.ua_minigame_submissions from public, anon, authenticated/i);
  assert.match(migration, /ua_block_deactivated_player_writes/);
  assert.match(guide, /Community Mini-Games/);
});
