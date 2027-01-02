import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

async function load(path, dependencies = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  const sandbox = { exports: {}, module: { exports: {} }, require: name => dependencies[name] };
  sandbox.exports = sandbox.module.exports;
  vm.runInNewContext(compiled, sandbox, { filename: path });
  return sandbox.module.exports;
}
const engine = await load("../src/minigames/glasshouse-engine.ts");
const dialogue = await load("../src/minigames/glasshouse-dialogue.ts");

test("each operation has a distinct narrative objective and consequence", () => {
  const briefings = [0, 1, 2, 3].map(dialogue.glasshouseOperationBriefing);
  assert.equal(new Set(briefings.map(item => item.title)).size, 4);
  assert.ok(briefings.every(item => item.objective.length > 20 && item.pressure.length > 20 && item.opened.length > 20 && item.sealed.length > 20));
  assert.throws(() => dialogue.glasshouseOperationBriefing(4), error => error?.name === "RangeError");
});
const policy = await load("../src/minigames/glasshouse-character-policy.ts");
const social = await load("../src/minigames/glasshouse-social-state.ts");
const sessionApi = await load("../src/minigames/glasshouse-session.ts", { "./glasshouse-engine": engine, "./glasshouse-dialogue": dialogue, "./glasshouse-character-policy": policy, "./glasshouse-social-state": social });

test("session creates four operations and fills unoccupied seats with simulated players", () => {
  const session = sessionApi.createGlasshouseSession(44, [{ id: "human-1", name: "Player" }]);
  assert.equal(session.operations.length, 4);
  assert.equal(session.seats.length, 6);
  assert.equal(session.seats.filter(seat => seat.human).length, 1);
  assert.equal(session.seats.filter(seat => !seat.human).length, 5);
  assert.match(session.messages[0].text, /no clocks and no deadlines/i);
});

test("player view reveals only that player's clue and infiltrators' solution", () => {
  const session = sessionApi.createGlasshouseSession(77, [{ id: "human-1", name: "Player" }]);
  const view = sessionApi.getGlasshousePlayerView(session, "human-1");
  const hidden = session.operations[0].scenario;
  assert.deepEqual(JSON.parse(JSON.stringify(view.clue)), JSON.parse(JSON.stringify(hidden.players[0].clue)));
  if (view.role === "operator") assert.equal(view.infiltratorSolution, null);
  else assert.deepEqual(Array.from(view.infiltratorSolution), Array.from(hidden.solution));
  assert.equal("solution" in view, false);
  assert.equal("scenario" in view, false);
});

test("private messages are visible only to sender and recipient", () => {
  const session = sessionApi.createGlasshouseSession(13, [
    { id: "one", name: "One" }, { id: "two", name: "Two" }
  ]);
  sessionApi.applyGlasshouseAction(session, { type: "private_message", playerId: "one", targetId: "two", text: "A private clue." });
  assert.equal(sessionApi.getGlasshousePlayerView(session, "one").messages.some(message => message.text === "A private clue."), true);
  assert.equal(sessionApi.getGlasshousePlayerView(session, "two").messages.some(message => message.text === "A private clue."), true);
  assert.equal(sessionApi.getGlasshousePlayerView(session, "glasshouse-bot-3").messages.some(message => message.text === "A private clue."), false);
});

test("human actions are validated and each player submits once per operation", () => {
  const session = sessionApi.createGlasshouseSession(19, [{ id: "human-1", name: "Player" }, { id: "human-2", name: "Second player" }]);
  assert.throws(() => sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: ["◆"] }));
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: ["◆", "●", "▲"] });
  assert.throws(() => sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: ["◆", "●", "▲"] }));
});

test("simulated characters act on demand and complete a solo operation without a clock", () => {
  const session = sessionApi.createGlasshouseSession(31, [{ id: "human-1", name: "Player" }]);
  sessionApi.runGlasshouseCharacters(session);
  assert.equal(session.operations[0].submissions["glasshouse-bot-2"], undefined);
  assert.equal(session.operations[0].resolved, false);
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: session.operations[0].scenario.solution });
  assert.equal(session.operations[0].resolved, true);
  assert.equal(session.currentOperation, 1);
  assert.equal(session.operations[1].resolved, false);
});

test("four operations resolve to exactly one group winner", () => {
  const session = sessionApi.createGlasshouseSession(59, [{ id: "human-1", name: "Player" }]);
  for (let index = 0; index < 4; index += 1) {
    sessionApi.runGlasshouseCharacters(session);
    const solution = session.operations[index].scenario.solution;
    sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: solution });
  }
  assert.equal(session.finished, true);
  assert.ok(["operators", "infiltrators"].includes(session.winner));
  assert.equal(session.operations.every(operation => operation.resolved), true);
});

test("session rejects invalid player counts and duplicate player identities", () => {
  assert.throws(() => sessionApi.createGlasshouseSession(1, []));
  assert.throws(() => sessionApi.createGlasshouseSession(1, [
    { id: "same", name: "One" }, { id: "same", name: "Two" }
  ]));
});

test("simulated characters use distinct deterministic voices and contextual dialogue", () => {
  const session = sessionApi.createGlasshouseSession(84, [{ id: "human-1", name: "Player" }]);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "I have a theory about the evidence." });
  const botMessages = session.messages.filter(message => message.kind === "public" && message.from !== "human-1");
  assert.ok(botMessages.length >= 1 && botMessages.length <= 2, "a player action should invite one or two characters, not a chorus");
  assert.equal(new Set(botMessages.map(message => message.from)).size, botMessages.length);
  assert.ok(botMessages.every(message => message.text.length > 30));
  const firstPass = botMessages.map(message => message.text);
  sessionApi.runGlasshouseCharacters(session);
  assert.deepEqual(session.messages.filter(message => message.kind === "public" && message.from !== "human-1").map(message => message.text), firstPass);
});

test("character dialogue preserves explicit clue facts when volunteering information", () => {
  let clueMessages = [];
  for (let seed = 1; seed < 100 && clueMessages.length === 0; seed += 1) {
    const session = sessionApi.createGlasshouseSession(seed, [{ id: "human-1", name: "Player" }]);
    sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "Let's compare our clues." });
    clueMessages = session.messages.filter(message => message.kind === "public" && /exact clue:|exclusion clue:/i.test(message.text));
  }
  assert.ok(clueMessages.length > 0);
});

test("characters react again to each new player message without repeating on idle calls", () => {
  const session = sessionApi.createGlasshouseSession(221, [{ id: "human-1", name: "Player" }]);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "I have a theory about the first gate." });
  const firstCount = session.messages.filter(message => message.kind === "public" && message.from !== "human-1").length;
  assert.ok(firstCount >= 1 && firstCount <= 2);
  sessionApi.runGlasshouseCharacters(session);
  assert.equal(session.messages.filter(message => message.kind === "public" && message.from !== "human-1").length, firstCount);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "I have reconsidered that theory." });
  const secondCount = session.messages.filter(message => message.kind === "public" && message.from !== "human-1").length;
  assert.ok(secondCount > firstCount && secondCount <= firstCount + 2);
});

test("an operator can accept an infiltrator's private double-agent offer", () => {
  let session;
  let offer;
  for (let seed = 1; seed < 500 && !offer; seed += 1) {
    const candidate = sessionApi.createGlasshouseSession(seed, [{ id: "human-1", name: "Player" }]);
    if (candidate.operations[0].scenario.players[0].allegiance !== "operator") continue;
    sessionApi.applyGlasshouseAction(candidate, { type: "public_message", playerId: "human-1", text: "My exact clue: position 1 is ◆." });
    const candidateOffer = Object.entries(candidate.doubleAgentOffers)[0];
    if (candidateOffer) { session = candidate; offer = candidateOffer; }
  }
  assert.ok(session);
  assert.ok(offer, "an infiltrator should make a private offer after the clue-bearing interaction");
  assert.ok(offer, "an infiltrator should make a private offer after the clue-bearing interaction");
  const [botId, recipient] = offer;
  assert.equal(recipient, "human-1");
  assert.equal(sessionApi.getGlasshousePlayerView(session, "human-1").messages.some(message => message.kind === "private" && message.from === botId), true);
  sessionApi.applyGlasshouseAction(session, { type: "accept_double_agent", playerId: "human-1", botId });
  assert.ok(session.defectedBots.includes(botId));
  assert.equal(session.socialProfiles[botId].doubleAgent, "defected");
  assert.equal(sessionApi.getGlasshousePlayerView(session, botId).role, "operator");
  assert.equal(sessionApi.getGlasshousePlayerView(session, botId).infiltratorSolution, null);
  assert.deepEqual(Array.from(sessionApi.getGlasshousePlayerView(session, "human-1").privateIntel), Array.from(session.operations[0].scenario.solution));
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: session.operations[0].scenario.solution });
  assert.deepEqual(Array.from(session.operations[0].submissions[botId]), Array.from(session.operations[0].scenario.solution));
});


test("accepted defection remains private and does not reveal the agent publicly", () => {
  let session;
  for (let seed = 1; seed < 100; seed += 1) {
    const candidate = sessionApi.createGlasshouseSession(seed, [
      { id: "human-1", name: "Player" }, { id: "human-2", name: "Second player" }
    ]);
    if (candidate.operations[0].scenario.players[0].allegiance === "operator") { session = candidate; break; }
  }
  assert.ok(session);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "My exact clue: position 1 is ◆." });
  const [botId, recipient] = Object.entries(session.doubleAgentOffers)[0] ?? [];
  assert.equal(recipient, "human-1");
  const publicBefore = session.messages.filter(message => message.kind !== "private").length;
  sessionApi.applyGlasshouseAction(session, { type: "accept_double_agent", playerId: "human-1", botId });
  assert.equal(session.messages.filter(message => message.kind !== "private").length, publicBefore);
  assert.equal(session.messages.some(message => message.kind === "private" && message.from === botId && message.to === "human-1" && /agreement is accepted/i.test(message.text)), true);
  assert.equal(sessionApi.getGlasshousePlayerView(session, "human-2").messages.some(message => message.kind === "private" && message.from === botId && /agreement is accepted/i.test(message.text)), false);
});


test("a double-agent pact is honored only when its recipient submits the true sequence", () => {
  let session;
  for (let seed = 1; seed < 100; seed += 1) {
    const candidate = sessionApi.createGlasshouseSession(seed, [
      { id: "human-1", name: "Recruiter" }, { id: "human-2", name: "Other operator" }
    ]);
    if (candidate.operations[0].scenario.players[0].allegiance === "operator") { session = candidate; break; }
  }
  assert.ok(session);
  const solution = session.operations[0].scenario.solution;
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "My exact clue: position 1 is ◆." });
  const [botId, recipient] = Object.entries(session.doubleAgentOffers)[0] ?? [];
  assert.equal(recipient, "human-1");
  sessionApi.applyGlasshouseAction(session, { type: "accept_double_agent", playerId: "human-1", botId });
  assert.deepEqual(Array.from(sessionApi.getGlasshousePlayerView(session, "human-1").privateIntel), Array.from(solution));
  const betrayal = [...solution];
  betrayal[0] = ["◆", "●", "▲", "■", "★"].find(symbol => symbol !== betrayal[0]);
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: betrayal });
  assert.equal(session.operations[0].submissions[botId], undefined, "bots wait for all human commitments");
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-2", sequence: solution });
  assert.notDeepEqual(Array.from(session.operations[0].submissions[botId]), Array.from(solution));
});

test("simulated seats wait for all human commitments before submitting", () => {
  const session = sessionApi.createGlasshouseSession(333, [
    { id: "human-1", name: "One" }, { id: "human-2", name: "Two" }
  ]);
  const solution = session.operations[0].scenario.solution;
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-1", sequence: solution });
  assert.equal(Object.keys(session.operations[0].submissions).length, 1);
  sessionApi.applyGlasshouseAction(session, { type: "submit_sequence", playerId: "human-2", sequence: solution });
  assert.equal(Object.keys(session.operations[0].submissions).length, session.seats.length);
});


test("every human and simulated seat uses an emoji avatar, with human avatar choices supported", () => {
  const session = sessionApi.createGlasshouseSession(901, [
    { id: "human-1", name: "Player", avatar: "🦋" },
    { id: "human-2", name: "Second player" }
  ]);
  assert.equal(session.seats[0].avatar, "🦋");
  assert.match(session.seats[1].avatar, /\p{Extended_Pictographic}/u);
  assert.ok(session.seats.every(seat => /\p{Extended_Pictographic}/u.test(seat.avatar)));
  assert.equal(session.seats.some(seat => seat.avatar === "🎭"), false);
});


test("a human can privately reject a double-agent offer and the agent may approach another operator", () => {
  let session;
  for (let seed = 1; seed < 500; seed += 1) {
    const candidate = sessionApi.createGlasshouseSession(seed, [
      { id: "human-1", name: "First operator" }, { id: "human-2", name: "Second operator" }
    ]);
    if (candidate.operations[0].scenario.players[0].allegiance === "operator" &&
        candidate.operations[0].scenario.players[1].allegiance === "operator") { session = candidate; break; }
  }
  assert.ok(session, "a scenario with two human operators should be generated");
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-1", text: "My exact clue: position 1 is ◆." });
  const [botId, recipient] = Object.entries(session.doubleAgentOffers)[0] ?? [];
  assert.equal(recipient, "human-1");
  assert.deepEqual(Array.from(sessionApi.getGlasshousePlayerView(session, "human-1").pendingDoubleAgentOffers), [botId]);
  assert.equal(sessionApi.getGlasshousePlayerView(session, "human-2").pendingDoubleAgentOffers.length, 0);
  sessionApi.applyGlasshouseAction(session, { type: "reject_double_agent", playerId: "human-1", botId });
  assert.equal(session.doubleAgentOffers[botId], undefined);
  assert.equal(session.socialProfiles[botId].doubleAgent, "declined");
  assert.equal(session.socialProfiles[botId].rejectedBy.includes("human-1"), true);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-2", text: "My exclusion clue: position 2 is not ★." });
  assert.equal(session.doubleAgentOffers[botId], "human-2");
  assert.equal(sessionApi.getGlasshousePlayerView(session, "human-2").pendingDoubleAgentOffers.includes(botId), true);
});

test("an infiltrator cannot recruit a human infiltrator", () => {
  let session;
  for (let seed = 1; seed < 500; seed += 1) {
    const candidate = sessionApi.createGlasshouseSession(seed, [
      { id: "human-1", name: "Player one" }, { id: "human-2", name: "Player two" }
    ]);
    if (candidate.operations[0].scenario.players[0].allegiance === "infiltrator" &&
        candidate.operations[0].scenario.players[1].allegiance === "operator") { session = candidate; break; }
  }
  assert.ok(session);
  sessionApi.applyGlasshouseAction(session, { type: "public_message", playerId: "human-2", text: "My exact clue: position 1 is ◆." });
  for (const [botId, recipient] of Object.entries(session.doubleAgentOffers)) {
    assert.equal(recipient, "human-2");
    assert.equal(session.operations[0].scenario.players[session.seats.find(seat => seat.id === recipient).seat].allegiance, "operator");
  }
});


test("players can interrogate two distinct simulated crew members per operation and receive public clue evidence", () => {
  const session = sessionApi.createGlasshouseSession(741, [{ id: "human-1", name: "Player" }]);
  const bots = session.seats.filter(seat => !seat.human).slice(0, 3);
  let view = sessionApi.getGlasshousePlayerView(session, "human-1");
  assert.equal(view.interrogationsRemaining, 2);
  sessionApi.applyGlasshouseAction(session, { type: "interrogate", playerId: "human-1", targetId: bots[0].id });
  view = sessionApi.getGlasshousePlayerView(session, "human-1");
  assert.equal(view.interrogationsRemaining, 1);
  assert.deepEqual(Array.from(view.interrogatedPlayers), [bots[0].id]);
  assert.ok(view.messages.some(message => message.from === bots[0].id && /My clue is exact:|My clue excludes one possibility:/i.test(message.text)));
  assert.throws(() => sessionApi.applyGlasshouseAction(session, { type: "interrogate", playerId: "human-1", targetId: bots[0].id }), /already questioned/);
  sessionApi.applyGlasshouseAction(session, { type: "interrogate", playerId: "human-1", targetId: bots[1].id });
  assert.equal(sessionApi.getGlasshousePlayerView(session, "human-1").interrogationsRemaining, 0);
  assert.throws(() => sessionApi.applyGlasshouseAction(session, { type: "interrogate", playerId: "human-1", targetId: bots[2].id }), /both questions/);
});
