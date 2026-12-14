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
  assert.match(submitHandler, /savingQuestPage\\s*=\\s*true/, "submission lock is acquired");
  assert.match(submitHandler, /button\\.disabled\\s*=\\s*true/, "clicked submit button is disabled while saving");
  assert.match(submitHandler, /button\\.textContent\\s*=\\s*"PLEASE WAIT…"/, "busy state is visible");
  assert.match(submitHandler, /withQuestTimeout\\([\\s\\S]*?25000/, "the persistence operation has a bounded deadline");
  assert.match(submitHandler, /finally\\s*\\{[\\s\\S]*?savingQuestPage\\s*=\\s*false/, "the lock is always released");
  assert.match(submitHandler, /restoreButton\\.disabled\\s*=\\s*false/, "the live button is re-enabled after success or failure");
  assert.match(submitHandler, /restoreButton\\.textContent\\s*=\\s*originalLabel/, "the original button label is restored");
});

test("Quest submission errors return through the app renderer", () => {
  const handlerStart = main.indexOf('app.addEventListener("submit"');
  const handlerEnd = main.indexOf('if (form.id === "player-post-form")', handlerStart);
  assert.notEqual(handlerStart, -1, "application submit listener exists");
  assert.notEqual(handlerEnd, -1, "Quest handler is followed by the next form handler");
  const handler = main.slice(handlerStart, handlerEnd);
  assert.match(handler, /event\\.preventDefault\\(\\)/, "native form navigation is prevented");
  assert.match(handler, /await submitQuestPageForm\\(form, event\\.submitter/, "the clicked Save Draft or Publish button is passed through");
  assert.match(handler, /catch\\s*\\(error\\)[\\s\\S]*?notice\\s*=/, "submission failures become a visible notice");
  assert.match(handler, /render\\(\\);\\s*return;/, "the app rerenders after the submission settles");
});

test("Save Draft and Publish remain distinct submit actions", () => {
  assert.match(pageBuilder, /type="submit" value="\\$\\{page\\?\\.status === "published" \\? "published" : "draft"\\}"/, "draft/save button retains its status-dependent value");
  assert.match(pageBuilder, /type="submit" value="published"/, "publish button submits the published status");
  assert.match(pageBuilder, /\\?\\.value\\s*===\\s*"published"/, "the clicked button determines the saved status");
});
