import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const main = readFileSync(new URL("src/main.ts", root), "utf8");
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");
const migration = readFileSync(new URL("supabase/migrations/202612140001_quest_pages_and_sidequest_suggestions.sql", root), "utf8");
test("Quest runtime is independent of the retired Workshop and semantic composer", () => {
  for (const retired of ["handleQuestWorkshopAction", "syncQuestDraftFromForm", "filterQuestAddOptions", "loadQuestLibrary", "quest-builder-form"]) assert.equal(main.includes(retired), false, retired);
  assert.match(main, /from "\.\/quests\/page-builder"/);
});
test("every Quest page includes the five configurable modules", () => {
  for (const module of ["purpose", "participation", "parties", "experiences", "contributions"]) assert.match(pageBuilder, new RegExp('key: "' + module + '"'));
  assert.match(pageBuilder, /PAGE MODULES/);
});
test("player side-quest proposals are plain text and creator-reviewed", () => {
  assert.match(pageBuilder, /SUBMIT SUGGESTION/);
  assert.match(pageBuilder, /renderSideQuestConsole/);
  assert.match(pageBuilder, /quest-sidequest-console/);
  assert.match(pageBuilder, /ADD SIDE QUEST/);
  assert.match(pageBuilder, /REJECT/);
  assert.match(pageBuilder, /PLAYER SUBMITTED · PENDING REVIEW/);
  assert.match(pageBuilder, /quest-sidequest-status is-pending/);
  assert.match(pageBuilder, /<ul class="quest-sidequest-list">/);
  assert.match(pageBuilder, /class="quest-sidequest-submit"/);
  assert.match(pageBuilder, /SUBMIT A SIDE QUEST/);
  assert.doesNotMatch(pageBuilder, /OPTIONAL PATHWAYS \/ COMMUNITY-LED|QUEST NETWORK \/ ONLINE|Optional activities related to this Quest\./);

  assert.match(migration, /ua_review_quest_sidequest/);
  assert.match(migration, /Only the Quest creator can review this suggestion/);
});
test("Quest pages use their own persistent schema, not composition publication", () => {
  assert.match(migration, /ua_quest_pages/);
  assert.match(migration, /ua_quest_sidequest_suggestions/);
  assert.doesNotMatch(migration, /ua_publish_quest_v1/);
});
