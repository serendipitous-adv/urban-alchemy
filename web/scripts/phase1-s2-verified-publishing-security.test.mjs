import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220004_phase1_s2_verified_publishing_uploads.sql", import.meta.url), "utf8");
const profiles = readFileSync(new URL("../src/services/playerProfiles.ts", import.meta.url), "utf8");
const quest = readFileSync(new URL("../src/quests/page-builder.ts", import.meta.url), "utf8");
const workshop = readFileSync(new URL("../src/quests/workshop.ts", import.meta.url), "utf8");

test("Quest publication requires verified identity at the RLS boundary", () => {
  assert.match(migration, /status <> 'published' or public\.ua_is_verified_player\(\)/i);
  assert.match(migration, /create policy "Creators update their own Quest pages with verified publication"/i);
  assert.match(migration, /create policy "Verified players publish quests"[\\s\\S]*public\\.ua_is_verified_player\\(\\)/i);
  assert.match(migration, /create policy "Verified players add published quest versions"[\\s\\S]*published_at is not null[\\s\\S]*public\\.ua_is_verified_player\\(\\)/i);
});

test("player updates require verified identity for insert and update", () => {
  assert.match(migration, /auth\.uid\(\) = author_id and public\.ua_is_verified_player\(\)/i);
  assert.match(migration, /with check \(auth\.uid\(\) = author_id and public\.ua_is_verified_player\(\)\)/i);
});

test("player asset storage writes require verified identity and owner folder", () => {
  assert.match(migration, /bucket_id = 'player-assets'[\s\S]*storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text[\s\S]*public\.ua_is_verified_player\(\)/i);
  assert.match(migration, /Verified players update their own player assets/i);
});

test("client gives early verified-player feedback for publishing and uploads", () => {
  assert.match(profiles, /verified email-linked player account is required to publish updates/i);
  assert.match(profiles, /verified email-linked player account is required to upload profile media/i);
  assert.match(quest, /status === "published" && \(userData\.user\.is_anonymous \|\| !userData\.user\.email_confirmed_at\)/);
});
