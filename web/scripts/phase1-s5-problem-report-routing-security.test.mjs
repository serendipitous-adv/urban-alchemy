import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220006_phase1_s5_problem_report_routing_security.sql", import.meta.url), "utf8");

test("problem-report recipient is pinned once to a private UUID", () => {
  assert.match(migration, /ua_private\.platform_recipients/i);
  assert.match(migration, /exactly one @serendipity profile must exist/i);
  assert.match(migration, /on conflict \(recipient_key\) do nothing/i);
  assert.match(migration, /revoke all on table ua_private\.platform_recipients from public, anon, authenticated/i);
});

test("report RPC never resolves its destination from a mutable handle or caller argument", () => {
  assert.match(migration, /select user_id into v_recipient[\s\S]*from ua_private\.platform_recipients/i);
  assert.doesNotMatch(migration, /lower\(handle\)\s*=\s*'serendipity'/i.test(migration.slice(migration.indexOf("create or replace function public.ua_submit_problem_report")) ? migration.slice(migration.indexOf("create or replace function public.ua_submit_problem_report")) : ""));
  assert.doesNotMatch(migration, /p_recipient|recipient_id\s+uuid/i);
});

test("report submission remains authenticated, sender-bound, and rate limited", () => {
  assert.match(migration, /v_sender uuid := auth\.uid\(\)/i);
  assert.match(migration, /v_recent_count >= 5/i);
  assert.match(migration, /revoke all on function public\.ua_submit_problem_report[\s\S]*from public, anon/i);
  assert.match(migration, /grant execute on function public\.ua_submit_problem_report[\s\S]*to authenticated/i);
});
