import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/quests/guided.ts", import.meta.url), "utf8");

function screen(step, nextStep) {
  const start = source.indexOf(`if (state.step === "${step}")`);
  assert.notEqual(start, -1, `missing ${step} screen`);
  const end = nextStep
    ? source.indexOf(`if (state.step === "${nextStep}")`, start + 1)
    : source.indexOf("async function submitDiscoveredCandidates", start);
  assert.notEqual(end, -1, `could not locate end of ${step} screen`);
  return source.slice(start, end);
}

test("every guided step after the idea screen offers a back action", () => {
  for (const step of ["review", "other", "shape", "details", "people", "place"]) {
    assert.match(screen(step, ({review:"other",other:"shape",shape:"details",details:"people",people:"place",place:null})[step]), /guided-back/,
      `${step} screen should provide a back action`);
  }
  const finish = source.slice(source.indexOf('return shell("Give your quest a name"'), source.indexOf("async function submitDiscoveredCandidates"));
  assert.match(finish, /guided-back/, "finish screen should provide a back action");
});

test("back navigation returns to the previous meaningful screen", () => {
  assert.match(source, /review:\s*"idea"/);
  assert.match(source, /other:\s*"review"/);
  assert.match(source, /shape:\s*"review"/);
  assert.match(source, /details:\s*"shape"/);
  assert.match(source, /people:\s*"details"/);
  assert.match(source, /place:\s*"people"/);
  assert.match(source, /finish:\s*"place"/);
});
