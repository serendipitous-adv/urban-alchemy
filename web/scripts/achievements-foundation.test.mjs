import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const migration = await readFile(new URL("supabase/migrations/202612170001_achievements_xp_foundation.sql", root), "utf8");
const service = await readFile(new URL("src/services/achievements.ts", root), "utf8");
const app = await readFile(new URL("src/main.ts", root), "utf8");

test("achievement catalog covers the player journey from first arrival onward", () => {
  const seed = migration.slice(migration.indexOf("insert into public.ua_achievement_definitions"), migration.indexOf("on conflict (achievement_key)"));
  const keys = [...seed.matchAll(/^\('([a-z0-9_]+)'/gm)].map(match => match[1]);
  assert.ok(keys.length >= 60, `Expected a broad achievement catalog; found ${keys.length}`);
  assert.ok(keys.includes("first_arrival"));
  for (const category of ["Arrival", "Identity", "Discovery", "Quests", "Parties", "Guilds", "Connection", "Contribution", "Marketplace", "Collection", "World", "Serendipity", "Network", "Milestones"]) {
    assert.ok(seed.includes(`'${category}'`), `Missing achievement category: ${category}`);
  }
});

test("first arrival is awarded automatically and safely for new and existing players", () => {
  assert.match(migration, /after insert on auth\.users[\s\S]*?execute function public\.ua_award_first_arrival\(\)/i);
  assert.match(migration, /insert into public\.ua_player_achievements[\s\S]*?from auth\.users u/i);
  assert.match(migration, /unique\(player_id, achievement_key, occurrence\)/i);
});

test("XP and achievement history are append-only to browser clients", () => {
  assert.match(migration, /create table if not exists public\.ua_xp_ledger/i);
  assert.match(migration, /revoke all on function public\.ua_award_achievement_internal[\s\S]*?from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /create policy[^;]*(?:for insert|for all)[^;]*ua_player_achievements/i);
  assert.doesNotMatch(migration, /create policy[^;]*(?:for insert|for all)[^;]*ua_xp_ledger/i);
  assert.match(migration, /ua_my_xp_total/);
});

test("Inventory reads the catalog, earned milestones, and authoritative XP total", () => {
  assert.match(service, /ua_achievement_definitions/);
  assert.match(service, /ua_player_achievements/);
  assert.match(service, /ua_xp_ledger/);
  assert.match(service, /rpc\("ua_my_xp_total"\)/);
  assert.match(app, /renderAchievementsWorkspace/);
  assert.match(app, /TRACKING NOT YET CONNECTED/);
});
