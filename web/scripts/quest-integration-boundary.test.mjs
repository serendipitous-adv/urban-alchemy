import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const main = readFileSync(new URL("src/main.ts", root), "utf8");
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");

test("the page-based Quest builder is the only active Quest creation integration", () => {
  assert.match(main, /from ["']\.\/quests\/page-builder["']/);
  assert.doesNotMatch(main, /from ["'][^"']*(?:semantic|workshop|wizard)[^"']*["']/i);
  assert.equal((main.match(/app\.addEventListener\(["']submit["']/g) ?? []).length, 1,
    "the app has one delegated submit owner");
  assert.match(main, /#quest-page-builder-form/);
  assert.match(main, /await submitQuestPageForm\(form, event\.submitter/);
});

test("the Page Quests form has one canonical form ID and one save status node", () => {
  assert.equal((pageBuilder.match(/id="quest-page-builder-form"/g) ?? []).length, 1);
  assert.equal((pageBuilder.match(/data-quest-save-status role=/g) ?? []).length, 1);
  assert.match(pageBuilder, /export async function submitQuestPageForm/);
  assert.match(pageBuilder, /async function persistQuestPageForm/);
});

test("the active app handler marks the form before handing off to persistence", () => {
  const start = main.indexOf('app.addEventListener("submit"');
  const end = main.indexOf('if (form.id === "player-post-form")', start);
  assert.ok(start >= 0 && end > start, "delegated submit handler is present");
  const handler = main.slice(start, end);
  const acknowledgement = handler.indexOf("Submission received · entering save handler");
  const handoff = handler.indexOf("await submitQuestPageForm(form, event.submitter");
  assert.ok(acknowledgement >= 0 && handoff > acknowledgement,
    "the active Page Quests form is acknowledged before persistence starts");
  assert.match(handler, /form\.querySelector<HTMLElement>\("\[data-quest-save-status\]"\)/);
  assert.match(handler, /form\.dataset\.questSubmitOwner\s*=\s*["']main-page-quest-handler["']/);
});

test("Page Quests owns auth and database persistence; the deprecated wizard is not required", () => {
  const start = pageBuilder.indexOf("async function persistQuestPageForm");
  const persist = pageBuilder.slice(start);
  assert.ok(start >= 0);
  assert.match(persist, /client\(\)\.auth\.getUser\(\)/);
  assert.match(persist, /from\("ua_quest_pages"\)\.insert\(payload\)/);
  assert.match(persist, /from\("ua_quest_pages"\)\.update\(/);
  assert.match(persist, /await withQuestTimeout\(query/);
});
