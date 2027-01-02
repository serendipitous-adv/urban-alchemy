import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/minigames/glasshouse-engine.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const sandbox = { exports: {}, module: { exports: {} } };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(compiled, sandbox, { filename: "glasshouse-engine.js" });
const engine = sandbox.module.exports;

test("crew sizing supports 1–10 humans and fills to six seats", () => {
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => engine.glasshouseCrewSize(i + 1)), [6, 6, 6, 6, 6, 6, 7, 8, 9, 10]);
  assert.throws(() => engine.glasshouseCrewSize(0), error => error?.name === "RangeError");
  assert.throws(() => engine.glasshouseCrewSize(11), error => error?.name === "RangeError");
});

test("infiltrator count follows the crew-size rules", () => {
  assert.deepEqual([6, 7, 8, 9, 10].map(engine.glasshouseInfiltratorCount), [1, 1, 2, 2, 2]);
});

test("generated scenarios are deterministic, valid, and solvable", () => {
  for (let humans = 1; humans <= 10; humans += 1) {
    for (let seed = 1; seed <= 250; seed += 1) {
      const scenario = engine.createGlasshouseScenario(seed, humans);
      const repeated = engine.createGlasshouseScenario(seed, humans);
      assert.deepEqual(scenario, repeated);
      assert.equal(scenario.players.length, Math.max(6, humans));
      assert.equal(scenario.players.filter(player => player.allegiance === "infiltrator").length, scenario.infiltratorCount);
      const operators = scenario.players.filter(player => player.allegiance === "operator");
      assert.equal(engine.possibleSequences(operators.map(player => player.clue)).length, 1);
      assert.deepEqual(engine.possibleSequences(operators.map(player => player.clue))[0], scenario.solution);
      for (const player of scenario.players) {
        const matches = engine.clueMatches(player.clue, scenario.solution);
        assert.equal(matches, player.allegiance === "operator");
        assert.ok(engine.possibleSequences([player.clue]).length > 1);
      }
    }
  }
});

test("every operator has one truthful clue and each infiltrator has one false clue", () => {
  const scenario = engine.createGlasshouseScenario(923847, 10);
  for (const player of scenario.players) {
    assert.ok(["navigator", "decoder", "engineer", "analyst", "liaison"].includes(player.role));
    assert.equal(engine.clueMatches(player.clue, scenario.solution), player.allegiance === "operator");
  }
});

test("operation resolution handles correct plurality, wrong plurality, ties, and abstentions", () => {
  const solution = ["▲", "◆", "●"];
  assert.equal(engine.resolveGlasshouseOperation([solution, solution, ["★", "★", "★"], null], solution).outcome, "opened");
  assert.equal(engine.resolveGlasshouseOperation([["★", "★", "★"], ["★", "★", "★"], solution], solution).outcome, "failed");
  assert.equal(engine.resolveGlasshouseOperation([solution, solution, ["★", "★", "★"], ["★", "★", "★"]], solution).reason, "tie");
  assert.equal(engine.resolveGlasshouseOperation([null, null], solution).reason, "no_submissions");
});

test("group victory threshold is three opened gates", () => {
  assert.equal(engine.glasshouseGroupWinner(3), "operators");
  assert.equal(engine.glasshouseGroupWinner(4), "operators");
  assert.equal(engine.glasshouseGroupWinner(0), "infiltrators");
  assert.equal(engine.glasshouseGroupWinner(2), "infiltrators");
  assert.throws(() => engine.glasshouseGroupWinner(5), error => error?.name === "RangeError");
});
