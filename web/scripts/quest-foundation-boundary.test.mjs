import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
test("Lobby shell does not import or invoke the retired Quest Workshop", () => {
  for (const retiredReference of ["renderQuestWorkspace","handleQuestWorkshopAction","syncQuestDraftFromForm","filterQuestAddOptions","loadQuestLibrary","quest-builder-form","quest-intent-input","data-quest-action","ua:signup-for-quest"]) assert.equal(main.includes(retiredReference), false, retiredReference);
});
test("Quest module remains a shell-only entry point until its replacement is integrated", () => {
  assert.match(main, /function renderQuestFoundationPlaceholder/);
  assert.match(main, /A new Quest foundation is being prepared/);
  assert.match(main, /quests: \{ readout: \["Overview"\], inputs: \[\] \}/);
});
test("build and test scripts do not depend on the retired Quest lexicon or composer", () => {
  assert.equal(packageJson.scripts.prebuild, undefined);
  assert.equal(packageJson.scripts.predev, undefined);
  assert.equal(packageJson.scripts.test.includes("semantic-composer"), false);
  assert.equal(packageJson.scripts.test.includes("quest-publication"), false);
});
