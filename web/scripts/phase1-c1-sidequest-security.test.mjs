import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220001_phase1_c1_sidequest_review_security.sql", import.meta.url), "utf8");

test("side-quest review cannot be changed directly by API roles", () => {
  assert.match(migration, /revoke all privileges on table public\.ua_quest_sidequest_suggestions from public, anon, authenticated/i);
  assert.match(migration, /grant select, insert on table public\.ua_quest_sidequest_suggestions to authenticated/i);
});

test("side-quest review RPC requires a verified player and the owning creator", () => {
  assert.match(migration, /not public\.ua_is_verified_player\(\)/i);
  assert.match(migration, /v_creator is distinct from auth\.uid\(\)/i);
  assert.match(migration, /Only the owning Quest creator can review this suggestion/i);
});

test("side-quest review locks pending suggestion and rejects repeat transitions", () => {
  assert.match(migration, /for update of s/i);
  assert.match(migration, /v_status <> 'pending'/i);
  assert.match(migration, /and status = 'pending'/i);
  assert.match(migration, /already been reviewed/i);
});

test("side-quest review RPC is not executable by anonymous or public roles", () => {
  assert.match(migration, /revoke all on function public\.ua_review_quest_sidequest\(uuid,text\) from public, anon/i);
  assert.match(migration, /grant execute on function public\.ua_review_quest_sidequest\(uuid,text\) to authenticated/i);
});

test("approved side-quest edits also require verified creator status", () => {
  assert.ok(migration.includes("ua_update_quest_sidequest"));
  assert.ok(migration.includes("A verified email-linked player account is required to edit a published side quest."));
  assert.ok(migration.includes("revoke all on function public.ua_update_quest_sidequest(uuid,text,text) from public, anon"));
});
