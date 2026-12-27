import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612270001_reversible_account_deactivation.sql", import.meta.url), "utf8");
const auth = readFileSync(new URL("../src/services/auth.ts", import.meta.url), "utf8");
const platform = readFileSync(new URL("../src/services/platform.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("deactivation preserves the original auth UUID and prevents hard deletion of recoverable accounts", () => {
  assert.match(migration, /user_id uuid primary key references auth\.users\(id\) on delete restrict/i);
  assert.doesNotMatch(migration, /delete from\s+(?:auth\.)?users/i);
  assert.match(migration, /ua_deactivate_my_account/);
  assert.match(auth, /rpc\("ua_deactivate_my_account"\)/);
});

test("deactivation retains player history and gates authenticated reads and writes", () => {
  assert.match(migration, /create policy %I on public\.%I as restrictive for all to authenticated using \(public\.ua_is_active_player\(\)\) with check \(public\.ua_is_active_player\(\)\)/);
  assert.match(migration, /before insert or update or delete on public\.%I/);
  assert.match(migration, /ua_player_account_is_active\(id\)/);
});

test("reactivation requires a verified email and a session created after deactivation", () => {
  assert.match(migration, /u\.email_confirmed_at is not null/);
  assert.match(migration, /v_session_created_at <= v_deactivated_at/);
  assert.match(migration, /ua_reactivate_my_account/);
  assert.match(auth, /rpc\("ua_reactivate_my_account"\)/);
});

test("client bootstrap exposes recovery only when the database verifies the new session", () => {
  assert.match(auth, /can_reactivate: boolean/);
  assert.match(platform, /canReactivate: lifecycle\.can_reactivate/);
  assert.match(main, /data-action="reactivate-account"/);
  assert.match(main, /data-action="deactivate-account"/);
  assert.match(main, /accountDeactivated \|\| session\.user\.id !== playerId/);
});

test("deactivated accounts can request a non-creating email sign-in link", () => {
  assert.match(main, /id="login-email-form"/);
  assert.match(auth, /shouldCreateUser: false/);
  assert.match(main, /Sign-in link sent/);
});
