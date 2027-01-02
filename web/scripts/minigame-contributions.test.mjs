import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const ui = read("../src/minigames/quest-contribution-ui.ts");
const sandbox = read("../src/minigames/sandbox.ts");
const service = read("../src/minigames/quest-contributions.ts");
const migration = read("../supabase/migrations/202612280001_minigame_creator_review.sql");
const lifecycle = read("../supabase/migrations/202701010001_minigame_global_lifecycle.sql");
const identityMigration = read("../supabase/migrations/202612300001_minigame_backend_game_ids.sql");
const edge = read("../supabase/functions/submit-minigame/index.ts");
const pageBuilder = read("../src/quests/page-builder.ts");
const catalog = read("../src/minigames/catalog.ts");

test("mini-game contribution controls are mounted inside the Quest contributions module", () => {
  assert.match(pageBuilder, /renderQuestMiniGameContributions\(page\.id, own, currentUserId\)/);
  assert.match(pageBuilder, /loadQuestMiniGameContributions\(page\.id\)/);
  assert.match(catalog, /listPublishedMiniGames/);
  assert.match(catalog, /listPublishedQuestMiniGames/);
  assert.match(catalog, /import\\.meta\\.glob/);
  assert.match(catalog, /manifestPath\\.slice/);
  assert.match(catalog, /manifest\.quest_id !== questId/);
  assert.match(catalog, /import\.meta\.glob/);
  assert.match(catalog, /manifestPath\.replace/);
});

test("submission payload is bound to the Quest and validates the package before invoking the Edge Function", () => {
  assert.match(service, /quest_id: questId/);
  assert.match(service, /quest_id: questId,/);
  assert.match(service, /schema_version: 1/);
  assert.match(service, /content_base64: encodeBase64Utf8/);
  assert.doesNotMatch(service, /crypto\.randomUUID\(\)/);
  assert.doesNotMatch(service, /game_id/);
  assert.doesNotMatch(ui, /GAME ID|name="slug"/);
  assert.match(edge, /const gameId = crypto\.randomUUID\(\)/);
  assert.match(edge, /game_id: gameId/);
  assert.match(identityMigration, /add column if not exists game_id uuid not null default gen_random_uuid\(\)/i);
  assert.match(identityMigration, /unique index.*game_id/is);
  assert.match(ui, /submitMiniGameForReview\(payload\)/);
  assert.match(ui, /mountMiniGameSandbox\(iframe, source\.value/);
  assert.match(ui, /data-quest-minigame-preview/);
  assert.match(ui, /activePreviewOverlay/);
  assert.match(ui, /quest-minigame-preview-close/);
  assert.match(ui, /data-quest-minigame-play/);
  assert.match(ui, /mountMiniGameSandbox\(iframe, game\.source,/);
  assert.match(ui, /initialState: readSavedGameState\(gameId\)/);
  assert.match(ui, /saveGameState\(gameId, event\.payload\.state\)/);
  assert.match(sandbox, /getState\(\)/);
  assert.match(sandbox, /setState\(nextState\)/);
});

test("creator review is server-authorized and binds approval to the exact submitted commit", () => {
  assert.match(migration, /security definer/i);
  assert.match(migration, /v_creator_id is distinct from v_user_id/i);
  assert.match(migration, /approved_head_sha = case when p_decision = 'approved' then v_submission\.head_sha else null end/i);
  assert.match(migration, /grant execute on function public\.ua_review_minigame_submission/);
  assert.match(ui, /data-quest-minigame-review="approved"/);
  assert.match(ui, /!user\.is_anonymous && user\.email_confirmed_at/);
});

test("Edge Function restricts browser origin and requires an active verified player", () => {
  assert.match(edge, /env\("APP_ORIGIN"\) \|\| "https:\/\/serendipitous-adv\.github\.io"/);
  assert.match(edge, /ua_is_active_player/);
  assert.match(edge, /ua_is_verified_player/);
  assert.match(edge, /manifest\.quest_id !== questId/);
});


test("global mini-game lifecycle separates game ownership from reusable Quest placements", () => {
  assert.ok(lifecycle.includes("create table if not exists public.ua_minigames"));
  assert.match(lifecycle, /originator_id uuid not null/i);
  assert.ok(lifecycle.includes("create table if not exists public.ua_minigame_quest_placements"));
  assert.match(lifecycle, /ua_add_minigame_to_my_quest/i);
  assert.match(lifecycle, /ua_set_minigame_placement_enabled/i);
  assert.match(lifecycle, /Only the Quest creator can change this game placement/i);
  assert.match(lifecycle, /ua_notify_minigame_lifecycle/i);
  assert.match(lifecycle, /minigame_creator_approved/i);
  assert.match(lifecycle, /minigame_published/i);
});
