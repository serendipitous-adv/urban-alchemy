import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const migration = await readFile(new URL("supabase/migrations/202612170004_progress_event_capture_and_integrity.sql", root), "utf8");
const awardPrompts = await readFile(new URL("supabase/migrations/202612170002_player_award_prompts.sql", root), "utf8");
const opportunity = await readFile(new URL("supabase/migrations/202612170003_opportunity_awards_foundation.sql", root), "utf8");
const smoke = await readFile(new URL("supabase/tests/achievement_progression_smoke.sql", root), "utf8");
const inviteFix = await readFile(new URL("supabase/migrations/202612170005_fix_guild_invite_pgcrypto_search_path.sql", root), "utf8");
const defaultMiniGame = await readFile(new URL("supabase/migrations/202612170006_default_minigame_sidequest.sql", root), "utf8");
const miniGameBackfill = await readFile(new URL("supabase/migrations/202612170007_backfill_default_minigame_sidequests.sql", root), "utf8");

test("progress events are durable, player-scoped, append-only, and idempotent", () => {
  assert.match(migration, /create table if not exists public\.ua_player_progress_events/i);
  assert.match(migration, /unique \(player_id, event_key, source_event\)/i);
  assert.match(migration, /using \(player_id = auth\.uid\(\)\)/i);
  assert.match(migration, /on conflict \(player_id, event_key, source_event\) do nothing/i);
  assert.match(migration, /if v_event_id is null then return false/i);
  assert.match(migration, /pg_advisory_xact_lock\(hashtextextended/i);
  assert.doesNotMatch(migration, /create policy[^;]*(?:for insert|for all)[^;]*ua_player_progress_events/i);
  assert.match(migration, /revoke all on function public\.ua_record_player_progress_event[\s\S]*?from public, anon, authenticated/i);
  const singleDollar = String.fromCharCode(36);
  assert.equal(migration.includes("as " + singleDollar + "\n"), false);
  assert.equal(migration.includes("\n" + singleDollar + ";\n"), false);
});

test("every newly-live milestone is wired to a concrete source event", () => {
  const enabled = migration.match(/where achievement_key in \(([\s\S]*?)\);/i)?.[1] ?? "";
  const keys = [...enabled.matchAll(/'([a-z0-9_]+)'/g)].map(match => match[1]);
  assert.ok(keys.length >= 25, `Expected at least 25 event-backed milestones, found ${keys.length}`);
  for (const key of [
    "first_arrival","claimed_identity","claimed_handle","profile_portrait","profile_story","profile_complete",
    "first_quest_created","quests_created_5","first_quest_join",
    "first_sidequest_proposed","first_sidequest_accepted","first_sidequest_created",
    "first_party_created","first_party_joined","party_host_5","party_sessions_5","first_party_message",
    "first_guild_created","first_guild_joined","guilds_joined_3","guild_steward","guild_invite_accepted",
    "first_direct_message","conversations_5","first_forum_topic","first_forum_reply",
    "first_follow","first_follower","followers_10","first_update","updates_10","first_reaction","first_group_conversation","first_group_message"
  ]) assert.ok(keys.includes(key), `Expected ${key} to be live`);

  for (const table of [
    "auth.users","public.profiles","public.ua_quest_pages","public.ua_quest_sidequest_suggestions",
    "public.ua_quest_party_rooms","public.ua_quest_party_members","public.ua_quest_party_messages",
    "public.guilds","public.guild_memberships","public.guild_invites","public.direct_messages",
    "public.player_posts","public.player_post_reactions",
    "public.group_conversations","public.group_conversation_members","public.group_messages",
    "public.forum_topics","public.forum_posts","public.player_follows"
  ]) assert.ok(migration.includes(table), `Missing source table integration: ${table}`);
});

test("threshold milestones count distinct recorded actions rather than raw UI attempts", () => {
  assert.match(migration, /substring\(v_definition\.trigger_event from length\(p_event_key\) \+ 2\)::integer/i);
  assert.match(migration, /v_event_count >= v_threshold/i);
  assert.match(migration, /party\.hosted/);
  assert.match(migration, /party\.sessions/);
  assert.match(migration, /guild\.joined/);
  assert.match(migration, /communication\.players/);
  assert.match(migration, /social\.followers/);
  assert.match(migration, /player\.updates/);
  assert.match(migration, /communication\.first_group_conversation/);
  assert.match(migration, /communication\.first_group_message/);
  const dmStart = migration.indexOf("create or replace function public.ua_progress_direct_message()");
  const dmEnd = migration.indexOf("revoke all on function public.ua_progress_direct_message()");
  const dmSection = migration.slice(dmStart, dmEnd);
  assert.ok(dmSection.indexOf("v_first_player") < dmSection.indexOf("v_second_player"));
  assert.match(migration, /order by player_id/);
});

test("opportunities subscribe to the same trusted event stream", () => {
  assert.match(migration, /from public\.ua_opportunity_definitions[\s\S]*?is_live = true and trigger_event = p_event_key/i);
  assert.match(migration, /ua_award_opportunity_internal\(/i);
  assert.match(migration, /accepted_invite_id/);
  assert.match(migration, /ua_join_guild_by_invite/);
  assert.match(opportunity, /unique\(player_id, opportunity_key, source_event\)/i);
  assert.match(awardPrompts, /'opportunity'/);
});

test("award side effects have a player-facing integrity audit", () => {
  assert.match(migration, /ua_my_progress_integrity/);
  for (const metric of [
    "achievements_missing_xp","achievements_missing_prompt",
    "opportunities_missing_xp","opportunities_missing_prompt",
    "achievements_xp_mismatch","opportunities_xp_mismatch","duplicate_award_prompts"
  ]) assert.ok(migration.includes(metric), `Missing audit metric ${metric}`);
  assert.match(awardPrompts, /ua_notify_player_award/);
  assert.match(smoke, /ua_my_progress_integrity/);
  assert.match(smoke, /rollback;/i);
});

test("SQL smoke test covers lifecycle events, thresholds, deduplication, XP, and prompts", () => {
  for (const key of [
    "first_arrival","claimed_identity","first_quest_created","quests_created_5",
    "first_sidequest_proposed","first_sidequest_accepted","first_party_created",
    "first_party_joined","party_host_5","party_sessions_5","first_guild_created",
    "first_guild_joined","guilds_joined_3","first_direct_message","conversations_5",
    "first_forum_topic","first_forum_reply","first_follow","first_follower","followers_10",
    "first_update","updates_10","first_reaction","guild_invite_accepted",
    "first_group_conversation","first_group_message"
  ]) assert.ok(smoke.includes(key), `Smoke test does not assert ${key}`);
});


test("guild invite hashing can resolve pgcrypto under the security-definer search path", () => {
  assert.match(inviteFix, /create extension if not exists pgcrypto with schema extensions/i);
  assert.match(inviteFix, /set search_path = public, extensions, pg_temp/i);
  assert.match(inviteFix, /encode\(digest\(p_token, 'sha256'\), 'hex'\)/i);
  assert.match(smoke, /set local search_path = public, extensions, pg_temp/i);
});


test("every newly created Quest automatically receives one approved optional mini-game side quest", () => {
  assert.ok(defaultMiniGame.includes("after insert on public.ua_quest_pages"));
  assert.match(defaultMiniGame, /'Create a mini-game for this quest'/i);
  assert.match(defaultMiniGame, /'approved'/i);
  assert.ok(defaultMiniGame.includes("new.creator_id"));
  assert.match(defaultMiniGame, /for each row/i);
  assert.match(smoke, /Each newly created Quest must receive one immediately available default mini-game side quest/i);
  assert.ok(smoke.includes("name='Create a mini-game for this quest'") && smoke.includes("status='approved'"));
});


test("existing Quest pages receive the default mini-game side quest without duplicates", () => {
  assert.match(miniGameBackfill, /insert into public\\.ua_quest_sidequest_suggestions/i);
  assert.match(miniGameBackfill, /from public\\.ua_quest_pages q/i);
  assert.match(miniGameBackfill, /where q\\.creator_id is not null/i);
  assert.match(miniGameBackfill, /not exists \\([\\s\\S]*?s\\.quest_id = q\\.id[\\s\\S]*?s\\.name = 'Create a mini-game for this quest'/i);
  assert.match(miniGameBackfill, /'approved'/i);
  assert.match(miniGameBackfill, /q\\.creator_id/);
});
