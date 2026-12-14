import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workshop = readFileSync(new URL("../src/quests/workshop.ts", import.meta.url), "utf8");
const guided = readFileSync(new URL("../src/quests/guided.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const types = readFileSync(new URL("../src/lib/database.types.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/migrations/202612130001_atomic_quest_submission.sql", import.meta.url), "utf8");

test("submission builds and validates the immutable published definition", () => {
  assert.ok(workshop.includes("createPublishedQuestDefinition"));
  assert.ok(workshop.includes("validatePublishedQuestDefinition"));
  assert.ok(workshop.includes("validateComposition(draft.composition, primitiveCatalog)"));
  assert.ok(workshop.includes('supabase.rpc("ua_publish_quest_v1"'));
  assert.ok(workshop.includes("p_definition: definition as unknown as Json"));
});


test("submission errors expose PostgREST message, details, hint, and code", () => {
  assert.ok(workshop.includes("function submissionErrorMessage(error: unknown)"));
  assert.ok(workshop.includes("value.message"));
  assert.ok(workshop.includes("value.details"));
  assert.ok(workshop.includes("value.hint"));
  assert.ok(workshop.includes("value.code"));
  assert.ok(workshop.includes("draft.message=submissionErrorMessage(error)"));
});

test("preview renders the creator-shaped draft composition, not a stale semantic copy", () => {
  assert.ok(workshop.includes("renderPreviewTree(draft.composition)"));
  assert.ok(!workshop.includes("renderPreviewTree(draft.semantic?.composition ?? draft.composition)"));
});

test("publication is atomic and restricted to email-linked authenticated creators", () => {
  assert.ok(migration.includes("security invoker"));
  assert.ok(migration.includes("auth.uid()"));
  assert.ok(migration.includes("auth.jwt() ->> 'email'"));
  assert.ok(migration.includes("insert into public.quests"));
  assert.ok(migration.includes("insert into public.quest_versions"));
  assert.ok(migration.includes("grant execute on function public.ua_publish_quest_v1"));
  assert.ok(!migration.includes("security definer"));
  assert.ok(migration.includes("'published'"));
  assert.ok(migration.includes("published_at"));
});

test("the quest and its immutable version are saved in one RPC call", () => {
  assert.ok(migration.includes("p_quest_id"));
  assert.ok(migration.includes("p_definition"));
  assert.ok(workshop.includes("version: 1"));
  assert.ok(workshop.includes("createdBy: user.id"));
});

test("guest creators are sent to account linking without losing their preview", () => {
  assert.ok(workshop.includes("persistPendingQuestDraft()"));
  assert.ok(workshop.includes("restorePendingQuestDraft()"));
  assert.ok(workshop.includes("restoreGuidedQuestBuilder(originalIdea"));
  assert.ok(main.includes('ua:signup-for-quest'));
  assert.ok(main.includes("Your draft is saved in this browser."));
  assert.ok(workshop.includes("window.localStorage.setItem"));
  assert.ok(workshop.includes("window.localStorage.getItem"));
  assert.ok(workshop.includes("7 * 24 * 60 * 60 * 1000"));
  assert.ok(guided.includes("export function restoreGuidedQuestBuilder"));
});

test("successful submission has a confirmation screen and can start a fresh draft", () => {
  assert.ok(workshop.includes("function renderSubmissionSuccess()"));
  assert.ok(workshop.includes("Quest submitted."));
  assert.ok(workshop.includes('data-quest-action="submit"'));
  assert.ok(workshop.includes('data-quest-action="reset-draft">Create another quest'));
  assert.ok(workshop.includes("clearPendingQuestDraft()"));
});

test("the typed Supabase RPC matches the SQL function contract", () => {
  assert.ok(types.includes("ua_publish_quest_v1:"));
  for (const field of ["p_quest_id", "p_title", "p_description", "p_quest_type", "p_participation_config", "p_location_config", "p_definition"]) {
    assert.ok(types.includes(field), "missing typed RPC argument " + field);
  }
});


test("start over resets the workshop before any form values can be synchronized back into the draft", () => {
  const dispatch = main.indexOf('if (target.dataset.questAction === "reset-draft")');
  const openBuilder = main.indexOf('if (target.dataset.questAction === "open-builder")', dispatch);
  assert.notEqual(dispatch, -1, "reset has a dedicated click path");
  assert.ok(main.slice(dispatch, openBuilder).includes("event.preventDefault()"));
  assert.ok(dispatch < openBuilder, "reset is handled before generic form synchronization");
  assert.ok(workshop.includes('else if(action==="reset-draft")'));
  assert.ok(workshop.includes("resetGuidedQuestBuilder()"));
});
