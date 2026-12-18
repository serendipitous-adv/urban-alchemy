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

test("Lobby adds Hall of Fame as the first slot in a new row and reserves two future slots", () => {
  assert.match(main, /id: "hall-of-fame"/);
  assert.match(main, /"hall-of-fame": \{ readout: \["Leaderboard"\], inputs: \[\] \}/);
  assert.match(main, /data-module="hall-of-fame"/);
  assert.match(main, /instrument-control-reserved/);
  assert.match(main, /\[1,2\]\.map\(slot/);
  assert.match(main, /XP leaderboard/);
  assert.match(main, /hallOfFameWorkspace/);
  assert.match(main, /refreshHallOfFameLeaderboard/);
  assert.match(main, /data-action="refresh-hall-of-fame"/);
  assert.doesNotMatch(main, /Leaderboard data is not live yet/);
});


test("Hall of Fame reads the canonical XP ledger through a bounded public leaderboard RPC", async () => {
  const service = await readFile(new URL("../src/services/achievements.ts", import.meta.url), "utf8");
  const migration = await readFile(new URL("../supabase/migrations/202612170006_xp_leaderboard.sql", import.meta.url), "utf8");
  assert.match(service, /rpc\("ua_xp_leaderboard"/);
  assert.match(migration, /sum\(ledger\.amount\)/i);
  assert.match(migration, /email_confirmed_at is not null/i);
  assert.match(migration, /grant execute on function public\.ua_xp_leaderboard\(integer\) to authenticated/i);
  assert.match(migration, /limit least\(greatest\(coalesce\(p_limit, 100\), 1\), 100\)/i);
  assert.doesNotMatch(migration, /email\s*,/i);
});


test("guest players receive one dismissible sign-in reminder after 90 seconds", () => {
  assert.match(main, /GUEST_REMINDER_SESSION_KEY/);
  assert.match(main, /window\.setTimeout\([\s\S]*120_000\)/);
  assert.match(main, /identityKind !== "GUEST PLAYER" \|\| guestReminderShown/);
  assert.match(main, /guestSignInReminderMarkup/);
  assert.ok(main.includes("Hey, we noticed you aren\\'t signed in. You might lose data."));
  assert.match(main, /data-ua-guest-reminder-signup/);
  assert.match(main, /navigateToModule\("player", "Settings"\);\s*signupOpen = true/);
  assert.match(main, /data-ua-guest-reminder-dismiss/);
  const guestCloseHandler = main.indexOf('[data-ua-guest-reminder-close]');
  const reportOpenHandler = main.indexOf('if (target.closest("[data-ua-report-open]"))');
  assert.ok(guestCloseHandler >= 0 && reportOpenHandler > guestCloseHandler, "guest reminder actions must be handled before the report button branch");
  assert.match(main, /if \\(target\\.closest\\("\\[data-ua-guest-reminder-signup\\]"\\)\\)[\\s\\S]*navigateToModule\\("player", "Settings"\\)[\\s\\S]*signupOpen = true/);
  assert.match(styles, /\.ua-guest-reminder-backdrop[\s\S]*place-items:center/);
  assert.match(styles, /\.ua-guest-reminder-dialog/);
});
