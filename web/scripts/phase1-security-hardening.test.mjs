import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220001_phase1_security_hardening.sql", import.meta.url), "utf8");
const worldMetrics = readFileSync(new URL("../src/services/worldMetrics.ts", import.meta.url), "utf8");
const guilds = readFileSync(new URL("../src/services/guilds.ts", import.meta.url), "utf8");

test("group membership inserts are creator-only and group creation requires verified email", () => {
  assert.match(migration, /Only group creators can add members[\s\S]*?is_group_conversation_creator\(conversation_id, auth\.uid\(\)\)/i);
  assert.match(migration, /created_by = auth\.uid\(\) and public\.ua_is_verified_player\(\)/i);
  assert.doesNotMatch(migration, /user_id\s*=\s*auth\.uid\(\)\s+or/i);
});

test("public publishing and storage uploads require verified players", () => {
  assert.match(migration, /Verified players create their own updates[\s\S]*?ua_is_verified_player\(\)/i);
  for (const bucket of ["player-assets", "guild-assets", "avatars"]) {
    assert.match(migration, new RegExp("bucket_id = '" + bucket + "'[\\s\\S]*?ua_is_verified_player\\(\\)", "i"));
  }
});

test("visitor metric ignores client-supplied IP and client does not call an IP echo service", () => {
  assert.match(migration, /candidate_ip := coalesce\([\s\S]*?request_headers ->> 'cf-connecting-ip'[\s\S]*?request_headers ->> 'x-real-ip'/i);
  assert.doesNotMatch(migration, /candidate_ip\s*:=\s*coalesce\([\s\S]*?visitor_ip/i);
  assert.doesNotMatch(worldMetrics, /api\.ipify\.org|visitorIp/i);
  assert.match(worldMetrics, /visitor_ip:\s*""/);
});

test("message and proposal notification sources have concurrency-safe rate limits", () => {
  for (const table of ["group_messages", "direct_messages", "ua_quest_party_messages", "ua_quest_sidequest_suggestions"]) {
    assert.match(migration, new RegExp("ua_rate_limit_[a-z_]+\\s+before insert on public\\." + table, "i"));
  }
  assert.match(migration, /pg_advisory_xact_lock\(hashtextextended\('problem-report:'/i);
});

test("Guild cover image URLs are serialized before entering CSS url()", () => {
  assert.match(guilds, /function cssImageUrl\(value: string\)/);
  assert.match(guilds, /url\('\$\{url\.href\.replace\(\/'.*%27/);
  assert.doesNotMatch(guilds, /url\('\$\{esc\(cover\)\}'\)/);
});
