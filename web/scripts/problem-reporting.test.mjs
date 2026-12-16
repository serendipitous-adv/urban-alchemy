import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
const service = await readFile(new URL("../src/services/problemReports.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/202612150002_sitewide_problem_reports.sql", import.meta.url), "utf8");

test("problem reporting is available from every rendered app view", () => {
  assert.match(main, /ua-problem-report-trigger/);
  assert.match(main, /problemReportMarkup\(\)/);
  assert.match(main, /data-ua-report-open/);
  assert.match(main, /rememberProblemError\("APP ACTION", error\)/);
  assert.match(main, /replace\(\/https\?:/);
  assert.doesNotMatch(main, /errorEvent\.error\?\.stack/);
});

test("unexpected script, resource, and rejected-promise errors are captured without auto-sending", () => {
  assert.match(main, /addEventListener\("error"/);
  assert.match(main, /addEventListener\("unhandledrejection"/);
  assert.match(main, /rememberProblemError/);
  assert.match(main, /submitProblemReport\(/);
});

test("reports are sent through a server-resolved owner inbox RPC", () => {
  assert.match(service, /ua_submit_problem_report/);
  assert.match(migration, /lower\(handle\) = 'serendipity'/);
  assert.match(migration, /insert into public\.direct_messages/);
  assert.match(migration, /grant execute .* to authenticated/);
});

test("server route requires a player session, rate-limits, and refuses client-selected recipients", () => {
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /v_recent_count >= 5/);
  assert.doesNotMatch(migration, /p_recipient/i);
});


test("deployment update notice offers a prominent Lobby action and a compact problem-report link", () => {
  assert.match(main, /ua-notice-home/);
  assert.match(main, /data-ua-notice-home/);
  assert.match(main, /activeModule = null/);
  assert.match(main, /ua-notice-actions/);
  assert.match(main, /class="ua-notice-report" data-ua-report-open/);
});
