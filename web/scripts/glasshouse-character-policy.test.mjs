import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const sandbox = { exports: {}, module: { exports: {} } };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(compiled, sandbox, { filename: path });
  return sandbox.module.exports;
}
const engine = await load("../src/minigames/glasshouse-engine.ts");
const policy = await load("../src/minigames/glasshouse-character-policy.ts");

test("profiles have distinct voices, temperaments, objectives, and bounded risk", () => {
  const profiles = policy.GLASSHOUSE_CHARACTER_PROFILES;
  assert.equal(profiles.length, 9);
  assert.equal(new Set(profiles.map(p => p.name)).size, 9);
  assert.equal(new Set(profiles.map(p => p.voice)).size, 5);
  assert.ok(profiles.every(p => p.riskTolerance >= 1 && p.riskTolerance <= 5));
  assert.ok(profiles.every(p => p.temperament && p.objective));
});

test("a character makes the same decision from the same public state", () => {
  const profile = policy.GLASSHOUSE_CHARACTER_PROFILES[0];
  const context = { seed: 44, operation: 2, seat: 3, role: "analyst", allegiance: "operator", clue: { kind: "exact", position: 1, symbol: "◆" }, publicMessageCount: 4, otherSeatCount: 5, hasSharedClue: true };
  assert.deepEqual(JSON.parse(JSON.stringify(policy.chooseGlasshouseCharacterDecision(profile, context))), JSON.parse(JSON.stringify(policy.chooseGlasshouseCharacterDecision(profile, context))));
});

test("first-turn verification profiles volunteer their clue", () => {
  const profile = policy.GLASSHOUSE_CHARACTER_PROFILES[0];
  const decision = policy.chooseGlasshouseCharacterDecision(profile, { seed: 3, operation: 0, seat: 1, role: "analyst", allegiance: "operator", clue: { kind: "exact", position: 0, symbol: "●" }, publicMessageCount: 0, otherSeatCount: 5, hasSharedClue: false });
  assert.equal(decision.intent, "share_clue");
  assert.equal(decision.shareClue, true);
});

test("infiltrator policy can challenge, deflect, or manufacture an alliance", () => {
  const profile = policy.GLASSHOUSE_CHARACTER_PROFILES[4];
  const decisions = Array.from({ length: 40 }, (_, seed) => policy.chooseGlasshouseCharacterDecision(profile, { seed, operation: 1, seat: 2, role: "engineer", allegiance: "infiltrator", clue: { kind: "exact", position: 0, symbol: "★" }, publicMessageCount: seed % 7, otherSeatCount: 5, hasSharedClue: true }));
  assert.ok(decisions.some(d => d.intent === "challenge"));
  assert.ok(decisions.some(d => d.intent === "deflect"));
  assert.ok(decisions.some(d => d.intent === "ally"));
});

test("policy decisions expose only a character's own clue and public context", () => {
  const source = policy.chooseGlasshouseCharacterDecision.toString();
  assert.equal(source.includes("solution"), false);
  assert.equal(source.includes("scenario"), false);
});


test("every scripted character has a distinct emoji portrait", () => {
  const profiles = policy.GLASSHOUSE_CHARACTER_PROFILES;
  assert.ok(profiles.every(profile => typeof profile.avatar === "string" && profile.avatar.length > 0));
  assert.equal(new Set(profiles.map(profile => profile.avatar)).size, profiles.length);
});
