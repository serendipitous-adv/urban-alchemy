import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220004_phase1_s2_verified_publishing_uploads.sql", import.meta.url), "utf8");
const profiles = readFileSync(new URL("../src/services/playerProfiles.ts", import.meta.url), "utf8");
const quest = readFileSync(new URL("../src/quests/page-builder.ts", import.meta.url), "utf8");
const workshop = readFileSync(new URL("../src/quests/workshop.ts", import.meta.url), "utf8");

test("Quest publication requires verified identity at each RLS boundary", () => {
  assert.ok(migration.includes("status <> 'published' or public.ua_is_verified_player()"));
  assert.ok(migration.includes('create policy "Creators update their own Quest pages with verified publication"'));
  const questInsert = migration.slice(migration.indexOf('create policy "Verified players publish quests"'), migration.indexOf('create policy "Verified players update their own quests"'));
  assert.ok(questInsert.includes("public.ua_is_verified_player()"));
  const versionInsert = migration.slice(migration.indexOf('create policy "Verified players add published quest versions"'));
  assert.ok(versionInsert.includes("published_at is not null"));
  assert.ok(versionInsert.includes("public.ua_is_verified_player()"));
});

test("player updates require verified identity for insert and update", () => {
  assert.ok(migration.includes("auth.uid() = author_id and public.ua_is_verified_player()"));
  assert.ok(migration.includes("with check (auth.uid() = author_id and public.ua_is_verified_player())"));
});

test("player asset storage writes require verified identity and owner folder", () => {
  assert.ok(migration.includes("bucket_id = 'player-assets'"));
  assert.ok(migration.includes("public.ua_is_verified_player()"));
  assert.ok(migration.includes("Verified players update their own player assets"));
  assert.ok(migration.includes("Verified Guild owners upload guild assets"));
  assert.ok(migration.includes("Verified Guild owners update guild assets"));
  assert.ok(migration.includes("Verified players upload their own avatars"));
  assert.ok(migration.includes("Verified players update their own avatars"));
  assert.ok(migration.includes("bucket_id = 'guild-assets'"));
});

test("client gives early verified-player feedback for publishing and uploads", () => {
  assert.ok(profiles.includes("verified email-linked player account is required to publish updates"));
  assert.ok(profiles.includes("verified email-linked player account is required to upload profile media"));
  assert.ok(quest.includes('status === "published" && (userData.user.is_anonymous || !userData.user.email_confirmed_at)'));
  assert.ok(workshop.includes("!user.email_confirmed_at"));
});


test("legacy composition Quest policies are conditional for page-only databases", () => {
  assert.match(migration, /if to_regclass\('public\.quests'\) is not null then/i);
  assert.match(migration, /if to_regclass\('public\.quests'\) is not null[\s\S]*?to_regclass\('public\.quest_versions'\) is not null/i);
});
