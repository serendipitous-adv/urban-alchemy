import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guided = readFileSync(new URL("../src/quests/guided.ts", import.meta.url), "utf8");
const workshop = readFileSync(new URL("../src/quests/workshop.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

function screen(step, nextStep) {
  const start = guided.indexOf(`if (state.step === "${step}")`);
  assert.notEqual(start, -1, `missing ${step} screen`);
  const end = nextStep
    ? guided.indexOf(`if (state.step === "${nextStep}")`, start + 1)
    : guided.indexOf("async function submitDiscoveredCandidates", start);
  assert.notEqual(end, -1, `could not locate end of ${step} screen`);
  return guided.slice(start, end);
}

test("legacy guided steps expose a back action", () => {
  for (const step of ["review", "other", "shape", "details", "people", "place"]) {
    assert.match(screen(step, ({review:"other",other:"shape",shape:"details",details:"people",people:"place",place:null})[step]), /guided-back/,
      `${step} screen should provide a back action`);
  }
  const finish = guided.slice(guided.indexOf('return shell("Give your quest a name"'), guided.indexOf("async function submitDiscoveredCandidates"));
  assert.match(finish, /guided-back/, "finish screen should provide a back action");
});

test("the live idea-to-composition path has visible back controls", () => {
  const idea = screen("idea", "review");
  assert.match(idea, /back-to-quests/, "idea screen should return to Quests");
  assert.match(main, /back-to-quests.*navigateToTab\("Discover"\)/, "back-to-quests must navigate to Quests Discover");
  assert.match(workshop, /data-quest-action="return-guided">← Back to quest review/,
    "composition studio should return to quest review");
  assert.match(workshop, /data-quest-action="edit">← Back to composition/,
    "participant preview should return to composition");
});

test("back navigation returns to the previous meaningful legacy screen", () => {
  assert.match(guided, /review:\s*"idea"/);
  assert.match(guided, /other:\s*"review"/);
  assert.match(guided, /shape:\s*"review"/);
  assert.match(guided, /details:\s*"shape"/);
  assert.match(guided, /people:\s*"details"/);
  assert.match(guided, /place:\s*"people"/);
  assert.match(guided, /finish:\s*"place"/);
});
