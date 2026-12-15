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

test("Page Quest keyboard submissions are intercepted at the document capture boundary", () => {
  const handlerStart = main.indexOf("// Keyboard / assistive-technology submissions");
  const handlerEnd = main.indexOf('app.addEventListener("submit"', handlerStart);
  assert.notEqual(handlerStart, -1, "keyboard fallback comment exists");
  assert.notEqual(handlerEnd, -1, "app submit handler follows the fallback");
  const handler = main.slice(handlerStart, handlerEnd);
  for (const expected of [
    'document.addEventListener("submit"',
    'target.getAttribute("id") !== "quest-page-builder-form"',
    "event.preventDefault()",
    "event.stopPropagation()",
    "await handlePageQuestSave(target, event.submitter"
  ]) assert.ok(handler.includes(expected), `Expected keyboard fallback to contain: ${expected}`);
});

test("Save Draft and Publish remain distinct explicit save actions", () => {
  assert.ok(pageBuilder.includes('data-quest-save-status="${page?.status === "published" ? "published" : "draft"}"'), "draft/save control explicitly carries its status");
  assert.ok(pageBuilder.includes('data-quest-save-status="published"'), "publish control explicitly carries the published status");
  assert.ok(pageBuilder.includes('submitter?.dataset.questSaveStatus'), "the clicked control explicitly determines the saved status");
});

test("Quest save exposes the exact stage and timing of the database write", () => {
  for (const expected of [
    'data-quest-save-status role="status" aria-live="polite"',
    "Quest save diagnostics v1",
    "Checking sign-in",
    "Uploading banner",
    "Database write starting",
    "Database confirmed save in",
    "Save failed after",
    "console.info(\"[Urban Alchemy Quest save]\""
  ]) assert.ok(pageBuilder.includes(expected), `Expected Quest save diagnostics to include: ${expected}`);
});

test("A text-only Quest save reaches the database without requiring a banner upload", () => {
  const persistStart = pageBuilder.indexOf("async function persistQuestPageForm");
  const persist = pageBuilder.slice(persistStart);
  const uploadStart = persist.indexOf("if (bannerFile)");
  const writeStart = persist.indexOf("updateQuestSaveStatus(`Database write starting");
  assert.ok(uploadStart !== -1 && writeStart > uploadStart, "database write follows optional banner upload");
  assert.ok(persist.includes("const query = id"), "save builds an insert or update query");
  assert.ok(persist.includes("await withQuestTimeout(query"), "database response is awaited");
  assert.ok(persist.includes("if (error) throw error"), "database errors are surfaced");
  assert.ok(persist.includes("Database confirmed save in"), "successful returned row is confirmed");
});


test("The active Quest form receives submit-stage updates even if another status node is stale", () => {
  const updateStart = pageBuilder.indexOf("function updateQuestSaveStatus");
  const updateEnd = pageBuilder.indexOf("function questSaveElapsed", updateStart);
  const update = pageBuilder.slice(updateStart, updateEnd);
  assert.ok(update.includes('form?.querySelectorAll<HTMLElement>("[data-quest-save-status]")'));
  assert.ok(update.includes('document.querySelectorAll<HTMLElement>("[data-quest-save-status]")'));
  assert.ok(update.includes('status.dataset.questSaveState ='));
});

test("Page Quest save acknowledges the form before awaiting persistence", () => {
  const handlerStart = main.indexOf("async function handlePageQuestSave");
  const handlerEnd = main.indexOf("// Keyboard / assistive-technology submissions", handlerStart);
  const handler = main.slice(handlerStart, handlerEnd);
  const acknowledgement = handler.indexOf("direct save handler received");
  const persistence = handler.indexOf("await submitQuestPageForm(form, submitter)");
  assert.ok(acknowledgement !== -1, "active form gets an immediate save acknowledgement");
  assert.ok(persistence > acknowledgement, "acknowledgement happens before persistence is awaited");
  assert.ok(handler.includes('form.querySelector<HTMLElement>("[data-quest-save-status]")'));
});


test("native browser validation cannot bypass the visible Page Quest save diagnostics", () => {
  assert.match(pageBuilder, /<form id="quest-page-builder-form" class="quest-builder-form" novalidate>/);
  assert.match(pageBuilder, /if \(title\.length < 2 \|\| description\.length < 10\) throw new Error/);
});

test("draft saves return to My Quests and remain visible in the owned draft list", () => {
  assert.match(main, /navigateToTab\(savedQuest\.status === "published" \? "Explore" : "My quests"\)/);
  assert.match(pageBuilder, /activeQuest = status === "published" \? savedPage : null/);
  assert.match(pageBuilder, /pages = \[savedPage, \.\.\.pages\.filter\(page => page\.id !== savedPage\.id\)\]/);
});


test("Page Quest save buttons receive direct click handlers after each interface render", () => {
  const renderStart = main.indexOf("function render(): void");
  const renderEnd = main.indexOf("app.addEventListener(\"pointerdown\"", renderStart);
  assert.ok(renderStart >= 0 && renderEnd > renderStart, "render function and following app listeners exist");
  const render = main.slice(renderStart, renderEnd);
  for (const expected of [
    'app!.querySelectorAll<HTMLButtonElement>("#quest-page-builder-form button[data-quest-save]")',
    'button.addEventListener("click"',
    "event.preventDefault()",
    'const form = button.closest<HTMLFormElement>("form#quest-page-builder-form")',
    "void handlePageQuestSave(form, button)"
  ]) assert.ok(render.includes(expected), `Expected direct save binding to contain: ${expected}`);
});

test("Page Quest keyboard submissions retain a document-level submit fallback", () => {
  const handlerStart = main.indexOf("// Keyboard / assistive-technology submissions");
  const handlerEnd = main.indexOf('app.addEventListener("submit"', handlerStart);
  assert.notEqual(handlerStart, -1);
  assert.notEqual(handlerEnd, -1);
  const handler = main.slice(handlerStart, handlerEnd);
  assert.ok(handler.includes('document.addEventListener("submit"'));
  assert.ok(handler.includes("await handlePageQuestSave(target, event.submitter"));
});


test("Page Quest save controls cannot trigger native form navigation", () => {
  assert.match(pageBuilder, /<button class="quest-secondary" type="button" data-quest-save data-quest-save-status=/);
  assert.match(pageBuilder, /<button(?=[^>]*class="quest-primary")(?=[^>]*type="button")(?=[^>]*data-quest-save)(?=[^>]*data-quest-save-status="published")[^>]*>/);
  assert.match(main, /app!\.querySelectorAll<HTMLButtonElement>\("#quest-page-builder-form button\[data-quest-save\]"\)/);
  assert.match(main, /button\.addEventListener\("click"/);
  assert.ok(!main.includes('document.addEventListener("click"'), "save action does not depend on a document-level delegated click interceptor");
});


test("the Quest builder offers a direct saved-drafts route when drafts exist", () => {
  assert.ok(pageBuilder.includes('data-tab="My quests"'));
  assert.ok(pageBuilder.includes("data-quest-draft-alert"));
  assert.ok(pageBuilder.includes('item.status === "draft"'));
});


test("successful save trusts the returned database row and does not discard it with a second list fetch", () => {
  const handlerStart = main.indexOf("async function handlePageQuestSave");
  const handlerEnd = main.indexOf("// Keyboard / assistive-technology submissions", handlerStart);
  const handler = main.slice(handlerStart, handlerEnd);
  assert.ok(handler.includes("if (!savedQuest) throw new Error("));
  assert.ok(handler.includes("savedQuest.status !== requestedStatus"));
  assert.ok(handler.includes("The INSERT/UPDATE uses .select(\"*\").single()"));
  assert.ok(!handler.includes("await loadQuestPages()"), "save does not immediately overwrite the confirmed row with a second query");
});

test("button restoration targets the actual non-submit Quest save controls", () => {
  assert.ok(pageBuilder.includes('button[data-quest-save][value="${submitValue}"]'));
});


test("unexpected Quest form IDs fail with a diagnostic instead of returning a silent null", () => {
  assert.ok(pageBuilder.includes('if (form.getAttribute("id") !== "quest-page-builder-form") throw new Error('));
  assert.ok(pageBuilder.includes('Expected "quest-page-builder-form". No database write was attempted.'));
});


test("Quest save diagnostics identify the exact deployed build and form at runtime", () => {
  const handlerStart = main.indexOf("async function handlePageQuestSave");
  const handlerEnd = main.indexOf("// Keyboard / assistive-technology submissions", handlerStart);
  const handler = main.slice(handlerStart, handlerEnd);
  assert.ok(handler.includes('import.meta.env.VITE_BUILD_SHA?.slice(0, 12)'));
  assert.ok(handler.includes('form id="${form.getAttribute("id")}"'));
  assert.ok(handler.includes('Build ${buildId}'));
});


test("the hidden Quest record ID cannot shadow the form element ID", () => {
  assert.match(pageBuilder, /<input type="hidden" name="id"/);
  assert.ok(pageBuilder.includes('form.getAttribute("id")'), "form identity is read from the id attribute, not the named-property lookup");
  assert.ok(!pageBuilder.includes("form.id"), "Quest persistence never reads the shadowable form.id property");
  assert.ok(main.includes('target.getAttribute("id") !== "quest-page-builder-form"'), "keyboard submission checks the literal form attribute");
  assert.ok(!main.includes("form.id}"), "save diagnostics never stringify the shadowing input element");
});


test("Quest banner uploads support larger optimized sources and shared rectangular crop positions", () => {
  assert.match(pageBuilder, /up to 25 MB original/);
  assert.match(pageBuilder, /preparePlayerImage\(bannerFile, "banner"\)/);
  assert.match(pageBuilder, /name="banner_position_x"/);
  assert.match(pageBuilder, /name="banner_position_y"/);
  assert.match(pageBuilder, /data-quest-banner-preview/);
  assert.match(pageBuilder, /object-position:\$\{bannerPosition\(page\)\}/);
  assert.match(pageBuilder, /banner_position_x: bannerPositionX, banner_position_y: bannerPositionY/);
});

test("Quest banner focal position is applied consistently in Explorer and the Quest page", () => {
  const cardMarkup = pageBuilder.slice(pageBuilder.indexOf("function renderQuestList"), pageBuilder.indexOf("function renderBuilder"));
  const pageMarkup = pageBuilder.slice(pageBuilder.indexOf("function renderQuestPage"), pageBuilder.indexOf("export function startNewQuest"));
  assert.match(cardMarkup, /quest-card-banner[^>]*object-position:/);
  assert.match(pageMarkup, /quest-page-banner[^>]*object-position:/);
  assert.match(main, /handleQuestBannerInput\(target\)/);
});
