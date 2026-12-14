import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");
const main = readFileSync(new URL("src/main.ts", root), "utf8");

test("Quest page submissions cannot silently remain in the busy state", () => {
  const submitStart = pageBuilder.indexOf("export async function submitQuestPageForm");
  const persistStart = pageBuilder.indexOf("async function persistQuestPageForm", submitStart);
  assert.notEqual(submitStart, -1, "Quest submit handler exists");
  assert.notEqual(persistStart, -1, "Quest persistence handler exists");
  const submitHandler = pageBuilder.slice(submitStart, persistStart);
  for (const expected of [
    "savingQuestPage = true",
    "button.disabled = true",
    'button.textContent = "PLEASE WAIT…"',
    "withQuestTimeout(",
    "25000",
    "finally {",
    "savingQuestPage = false",
    "restoreButton.disabled = false",
    "restoreButton.textContent = originalLabel"
  ]) assert.ok(submitHandler.includes(expected), `Expected submit handler to contain: ${expected}`);
});

test("Quest submission errors return through the app renderer", () => {
  const handlerStart = main.indexOf('app.addEventListener("submit"');
  const handlerEnd = main.indexOf('if (form.id === "player-post-form")', handlerStart);
  assert.notEqual(handlerStart, -1, "application submit listener exists");
  assert.notEqual(handlerEnd, -1, "Quest handler is followed by the next form handler");
  const handler = main.slice(handlerStart, handlerEnd);
  for (const expected of [
    "event.preventDefault()",
    "await submitQuestPageForm(form, event.submitter",
    "catch (error)",
    "notice =",
    "render(); return;"
  ]) assert.ok(handler.includes(expected), `Expected app submit handler to contain: ${expected}`);
});

test("Save Draft and Publish remain distinct submit actions", () => {
  assert.ok(pageBuilder.includes('type="submit" value="${page?.status === "published" ? "published" : "draft"}"'), "draft/save button retains its status-dependent value");
  assert.ok(pageBuilder.includes('type="submit" value="published"'), "publish button submits the published status");
  assert.ok(pageBuilder.includes('?.value === "published"'), "the clicked button determines the saved status");
});
