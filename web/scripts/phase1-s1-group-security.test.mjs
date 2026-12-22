import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220002_phase1_s1_group_membership_security.sql", import.meta.url), "utf8");
const service = readFileSync(new URL("../src/services/groupMessenger.ts", import.meta.url), "utf8");

test("group membership tables cannot be modified directly by API clients", () => {
  assert.match(migration, /revoke insert, delete on public\.group_conversation_members from public, anon, authenticated/i);
  assert.match(migration, /revoke update on public\.group_conversation_members from public, anon, authenticated/i);
  assert.match(migration, /revoke insert, update, delete on public\.group_conversations from public, anon, authenticated/i);
});

test("group creation RPC requires a verified creator and verified invitees", () => {
  assert.match(migration, /not public\.ua_is_verified_player\(\)/i);
  assert.match(migration, /u\.email_confirmed_at is not null/i);
  assert.match(migration, /coalesce\(u\.is_anonymous, false\) = false/i);
  assert.match(migration, /grant execute on function public\.ua_create_group_conversation\(text,uuid\[\]\) to authenticated/i);
});

test("group message insert requires current membership and verified identity", () => {
  assert.match(migration, /sender_id = auth\.uid\(\)[\s\S]*public\.ua_is_verified_player\(\)[\s\S]*public\.is_group_conversation_member\(conversation_id\)/i);
});

test("client group creation uses the authorized RPC rather than direct membership inserts", () => {
  assert.match(service, /rpc\("ua_create_group_conversation"/);
  assert.doesNotMatch(service, /from\("group_conversation_members"\)\.insert/);
  assert.doesNotMatch(service, /from\("group_conversations"\)\s*\.insert/);
});

test("group creator identity probe is not callable by clients", () => {
  assert.match(migration, /is_group_conversation_creator/);
  assert.match(migration, /revoke all on function public\\.is_group_conversation_creator\\(uuid,uuid\\) from public, anon, authenticated/i);
});
