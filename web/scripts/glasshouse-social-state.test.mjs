import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function load(path, dependencies = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const sandbox = { exports: {}, module: { exports: {} }, require: name => dependencies[name] };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(compiled, sandbox, { filename: path });
  return sandbox.module.exports;
}
const social = await load("../src/minigames/glasshouse-social-state.ts");

const seats = [{ id: "human-a", name: "A", human: true, seat: 0 }, { id: "bot-b", name: "B", human: false, seat: 1 }];
test("social memory is persistent, idempotent, and scoped to visible messages", () => {
  let state = social.createGlasshouseSocialProfile(seats, "bot-b");
  const clue = { id: 1, from: "human-a", to: null, text: "My exact clue: position 1 is star.", operation: 0, kind: "public" };
  state = social.observeGlasshouseMessage(state, clue, "bot-b");
  assert.equal(state.trust["human-a"], 1);
  assert.deepEqual(Array.from(state.memory), [1]);
  state = social.observeGlasshouseMessage(state, clue, "bot-b");
  assert.equal(state.trust["human-a"], 1);
  const privateMessage = { id: 2, from: "human-a", to: "someone-else", text: "My exact clue: position 2 is star.", operation: 0, kind: "private" };
  state = social.observeGlasshouseMessage(state, privateMessage, "bot-b");
  assert.equal(state.memory.includes(2), false);
});
test("contradiction and correction signals change suspicion and trust", () => {
  let state = social.createGlasshouseSocialProfile(seats, "bot-b");
  state = social.observeGlasshouseMessage(state, { id: 3, from: "human-a", to: null, text: "I accuse you. Your account contradicts the clue.", operation: 0, kind: "public" }, "bot-b");
  assert.equal(state.suspicion["human-a"], 1);
  assert.equal(state.trust["human-a"], -1);
  state = social.observeGlasshouseMessage(state, { id: 4, from: "human-a", to: null, text: "Correction: I was wrong.", operation: 0, kind: "public" }, "bot-b");
  assert.equal(state.suspicion["human-a"], 0);
  assert.equal(state.trust["human-a"], 0);
});
test("double-agent offer can only be accepted by its named recipient", () => {
  let state = social.createGlasshouseSocialProfile(seats, "bot-b");
  state = social.offerGlasshouseDoubleAgent(state, "human-a");
  assert.throws(() => social.acceptGlasshouseDoubleAgent(state, "someone-else"));
  state = social.acceptGlasshouseDoubleAgent(state, "human-a");
  assert.equal(state.doubleAgent, "defected");
  assert.equal(state.offeredTo, null);
});

test("characters detect when one speaker reverses a specific clue claim", () => {
  let state = social.createGlasshouseSocialProfile(seats, "bot-b");
  state = social.observeGlasshouseMessage(state, { id: 5, from: "human-a", to: null, text: "My exact clue: position 2 is ◆.", operation: 0, kind: "public" }, "bot-b");
  state = social.observeGlasshouseMessage(state, { id: 6, from: "human-a", to: null, text: "My exclusion clue: position 2 is not ◆.", operation: 0, kind: "public" }, "bot-b");
  assert.equal(state.suspicion["human-a"], 2);
  assert.equal(state.trust["human-a"], 0);
});

test("a declined approach cannot be repeated to the same player but may be redirected", () => {
  let state = social.createGlasshouseSocialProfile(seats, "bot-b");
  state = social.offerGlasshouseDoubleAgent(state, "human-a");
  state = social.rejectGlasshouseDoubleAgent(state, "human-a");
  assert.equal(state.doubleAgent, "declined");
  assert.deepEqual(Array.from(state.rejectedBy), ["human-a"]);
  assert.throws(() => social.offerGlasshouseDoubleAgent(state, "human-a"));
  state.trust["human-c"] = 0;
  assert.equal(social.offerGlasshouseDoubleAgent(state, "human-c").offeredTo, "human-c");
});
