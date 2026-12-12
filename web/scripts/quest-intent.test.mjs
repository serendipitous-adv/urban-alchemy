import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../src/quests/intent.ts", import.meta.url), "utf8");
test("intent interpreter has distinct audience, experience, temporary and time-window concepts", () => {
  for (const phrase of ["audience", "social\\s+lounge", "pop\\s*", "after\\s+hours"]) assert.ok(source.includes(phrase));
});
test("bare hours is not a duration trigger", async () => {
  const recognition = await readFile(new URL("../src/quests/recognition.ts", import.meta.url), "utf8");
  const line = recognition.split(/\\r?\\n/).find(value => value.includes('"schedule.duration"'));
  assert.ok(line);
  assert.ok(!/\\bhours\\b/.test(line));
});
test("the live-test sentence is documented as a regression fixture", async () => {
  const docs = await readFile(new URL("../docs/quest-language-recognition.md", import.meta.url), "utf8");
  assert.ok(docs.includes("Players should organize an an after hours pop-up social lounge"));
});
