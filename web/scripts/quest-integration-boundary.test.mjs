import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const main = readFileSync(new URL("src/main.ts", root), "utf8");
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");
const pageBuilderCss = readFileSync(new URL("src/quests/page-builder.css", root), "utf8");

test("the page-based Quest builder is the only active Quest creation integration", () => {
  assert.ok(main.includes('from "./quests/page-builder"'));
  assert.doesNotMatch(main, /from ["'][^"']*(?:semantic|workshop|wizard)[^"']*["']/i);
  assert.ok(main.includes('app!.querySelectorAll<HTMLButtonElement>("#quest-page-builder-form button[data-quest-save]")'));
  assert.ok(main.includes('button[data-quest-save]'));
  assert.ok(main.includes('async function handlePageQuestSave'));
  assert.ok(main.includes('document.addEventListener("submit"'));
  assert.ok(main.includes('await handlePageQuestSave(target, event.submitter'));
});

test("the Page Quests form has one canonical form ID and one save status node", () => {
  assert.equal((pageBuilder.match(/id="quest-page-builder-form"/g) ?? []).length, 1);
  assert.equal((pageBuilder.match(/data-quest-save-status role=/g) ?? []).length, 1);
  assert.match(pageBuilder, /export async function submitQuestPageForm/);
  assert.match(pageBuilder, /async function persistQuestPageForm/);
});

test("the Page Quests save handler acknowledges the form before handing off to persistence", () => {
  const start = main.indexOf("async function handlePageQuestSave");
  const end = main.indexOf("// Keyboard / assistive-technology submissions", start);
  assert.ok(start >= 0 && end > start, "shared Page Quest save handler is present");
  const handler = main.slice(start, end);
  const acknowledgement = handler.indexOf("direct save handler received");
  const handoff = handler.indexOf("await submitQuestPageForm(form, submitter)");
  assert.ok(acknowledgement >= 0 && handoff > acknowledgement,
    "the active Page Quests form is acknowledged before persistence starts");
  assert.match(handler, /form\.querySelector<HTMLElement>/);
  assert.match(handler, /direct-page-quest-button-handler/);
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


test("Quest banners use the profile image preparation pipeline and a mobile-friendly upload timeout", () => {
  assert.match(pageBuilder, /preparePlayerImage\(bannerFile, "cover"\)/);
  assert.match(pageBuilder, /Uploading banner ·/);
  assert.match(pageBuilder, /60000/);
  assert.match(pageBuilder, /uploadPlayerAsset\(preparedBanner, "cover"\)/);
});

test("Quest Explorer entries overlay creator text on one full-width clickable banner", () => {
  assert.match(pageBuilder, /class="quest-card-entry" data-quest-action="open"/);
  assert.match(pageBuilder, /class="quest-card-overlay"/);
  assert.match(pageBuilder, /class="quest-card-title"/);
  assert.match(pageBuilder, /class="quest-card-description"/);
  assert.match(pageBuilder, /from\("profiles"\)/);
  assert.match(pageBuilder, /\.select\("id,display_name,handle,avatar_path"\)/);
  assert.match(pageBuilder, /class="quest-card-creator"/);
  assert.match(pageBuilder, /CREATED BY/);
  assert.match(pageBuilder, /creatorName/);

  assert.match(pageBuilder, /quest-banner-list/);
  assert.match(pageBuilder, /quest-card-owner-actions/);
});

test("every Quest page presents its banner, title, description, purpose, and participation as one identity card", () => {
  assert.match(pageBuilder, /class="quest-identity-card"/);
  assert.match(pageBuilder, /class="quest-identity-banner/);
  assert.match(pageBuilder, /class="quest-identity-art"/);
  assert.match(pageBuilder, /class="quest-identity-art-copy"/);
  assert.ok(pageBuilder.includes('<h2>${esc(page.title)}</h2>'));
  assert.doesNotMatch(pageBuilder, /A SHARED PURPOSE/);
  assert.match(pageBuilder, /class="quest-identity-sections"/);
  assert.match(pageBuilder, /identityModules = MODULES\.filter\(module => module\.key === "purpose" \|\| module\.key === "participation"\)/);
  assert.match(pageBuilder, /supportingModules = MODULES\.filter\(module => module\.key !== "purpose" && module\.key !== "participation"\)/);
  assert.match(pageBuilder, /quest-supporting-modules/);
  assert.match(pageBuilder, /quest-sidequest-form/);
  assert.match(pageBuilder, /data-quest-review="approved"/);
});


test("Quest banner bio and module descriptions expand through understated See more text links", () => {
  assert.match(pageBuilder, /function renderExpandableCopy\(value: string, className: string\)/);
  assert.match(pageBuilder, /value\.trim\(\)\.length <= 110/);
  assert.match(pageBuilder, /renderExpandableCopy\(page\.description, "quest-identity-description"\)/);
  assert.match(pageBuilder, /renderExpandableCopy\(moduleConfig\.intro, "quest-module-description"\)/);
  assert.doesNotMatch(pageBuilder, /<p class="quest-identity-description">\$\{esc\(page\.description\)\}<\/p>/);
  assert.match(pageBuilderCss, /content:"See more\.\.\."/);
  assert.match(pageBuilderCss, /content:"See less"/);
  assert.match(pageBuilderCss, /text-decoration:underline/);
  assert.match(pageBuilderCss, /background:none/);
});
