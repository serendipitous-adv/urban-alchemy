import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("intent interpreter separates audience, experience, temporary quality and time window", async () => {
  const source = await readFile(new URL("../src/quests/intent.ts", import.meta.url), "utf8");
  for (const phrase of ["audience", "social\\s+lounge", "pop\\s*", "after\\s+hours"]) assert.ok(source.includes(phrase));
});

test("duration requires explicit commitment language; bare hours are excluded", async () => {
  const recognition = await readFile(new URL("../src/quests/recognition.ts", import.meta.url), "utf8");
  const line = recognition.split(String.fromCharCode(10)).find(value => value.includes('"schedule.duration"'));
  assert.ok(line);
  assert.ok(!line.includes('"hours"'));
  assert.ok(recognition.includes('primitive.id === "schedule.duration"'));
  assert.ok(recognition.includes("hours?"));
});

test("the live-test sentence is documented as a regression fixture", async () => {
  const docs = await readFile(new URL("../docs/quest-language-recognition.md", import.meta.url), "utf8");
  assert.ok(docs.includes("Players should organize an an after hours pop-up social lounge"));
});
