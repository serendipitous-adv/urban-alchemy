import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220007_phase1_s7_group_typing_presence_security.sql", import.meta.url), "utf8");
const service = readFileSync(new URL("../src/services/groupMessenger.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("typing presence is private and protected by Realtime RLS", () => {
  assert.ok(migration.includes("Realtime message RLS must be enabled"));
  assert.ok(migration.includes("c.relrowsecurity"));
  assert.match(migration, /extension = 'presence'/i);
  assert.match(migration, /for select to authenticated/i);
  assert.match(migration, /for insert to authenticated/i);
});

test("Realtime policies authorize only members of the group encoded in a valid topic", () => {
  assert.match(migration, /group-typing:\[0-9a-fA-F\]/i);
  assert.match(migration, /public\.is_group_conversation_member\(substring\(realtime\.topic\(\) from 14\)::uuid\)/i);
  assert.match(migration, /else false/i);
});

test("client uses verified authenticated identity and private channel mode", () => {
  assert.match(service, /auth\.user/);
  assert.match(service, /user\.is_anonymous \|\| !user\.email_confirmed_at/);
  assert.match(service, /config: \{ private: true, presence: \{ key: user\.id \} \}/);
  assert.match(service, /user_id: user\.id/);
  assert.doesNotMatch(service, /joinGroupTypingPresence\(conversationId: string, userId:/);
});

test("typing channel no longer accepts a caller-selected player ID", () => {
  assert.match(main, /joinGroupTypingPresence\(conversationId, typing =>/);
});
