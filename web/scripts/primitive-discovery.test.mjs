import test from "node:test";
import assert from "node:assert/strict";
import { discoverPrimitiveCandidates, clusterPrimitiveCandidates, approvedPrimitiveRegistry } from "../src/quests/primitive-discovery.ts";
import { interpretQuestIntent } from "../src/quests/intent.ts";

test("does not propose an already-known activity", () => {
  assert.deepEqual(discoverPrimitiveCandidates("Players should organize an after-hours lounge"), []);
});

test("recognizes practice as a supported activity instead of sending it to review", () => {
  assert.deepEqual(discoverPrimitiveCandidates("Players should practice tai chi together"), []);
  const result = interpretQuestIntent("Players should practice tai chi together");
  assert.ok(result.primitiveIds.includes("action.practice"));
  assert.equal(result.primitiveCandidates.length, 0);
});

test("finds a genuinely unfamiliar action in an explicit action slot without promoting it", () => {
  const found = discoverPrimitiveCandidates("I want people to perform tai chi together");
  assert.equal(found.length, 1);
  assert.equal(found[0].phrase, "perform tai chi");
  assert.equal(found[0].status, "candidate");
  assert.equal(found[0].matchedPrimitiveId, null);
  assert.equal(found[0].confidence, "tentative");
});

test("interpretation exposes candidate discoveries separately from executable primitive ids", () => {
  const result = interpretQuestIntent("People should perform tai chi together");
  assert.ok(result.primitiveCandidates.some(candidate => candidate.phrase === "perform tai chi"));
  assert.equal(result.primitiveIds.length, 0);
});

test("clusters repeated exact phrases but keeps related activities distinct", () => {
  const candidates = [
    ...discoverPrimitiveCandidates("I want people to perform tai chi"),
    ...discoverPrimitiveCandidates("People should perform tai chi together"),
    ...discoverPrimitiveCandidates("I want people to demonstrate tai chi")
  ];
  const clusters = clusterPrimitiveCandidates(candidates);
  assert.equal(clusters.length, 2);
  assert.ok(clusters.some(cluster => cluster.phrase === "perform tai chi" && cluster.occurrences === 2));
  assert.ok(clusters.some(cluster => cluster.phrase === "demonstrate tai chi" && cluster.occurrences === 1));
});

test("only approved, well-formed definitions enter the runtime registry", () => {
  const base = {
    id: "action.example", canonicalName: "Example", aliases: [], category: "action",
    description: "A reviewed activity.", inputs: [], outputs: [], relationships: [],
    compatibleWith: ["objective"], prerequisites: [], execution: { mode: "declarative" },
    version: 1
  };
  const registry = approvedPrimitiveRegistry([
    { ...base, status: "candidate" },
    { ...base, id: "action.approved", status: "approved" },
    { ...base, id: "action.invalid-adapter", status: "approved", execution: { mode: "reviewed-adapter" } }
  ]);
  assert.deepEqual(registry.map(item => item.id), ["action.approved"]);
});


test("does not submit collaboration scaffolding or incomplete fragments as new activities",()=>{
 assert.deepEqual(discoverPrimitiveCandidates("Players should work together to discover the history of an old building"),[]);
 assert.deepEqual(discoverPrimitiveCandidates("Players should interview people who remember it"),[]);
});

test("still proposes a complete unfamiliar verb phrase",()=>{
 const found=discoverPrimitiveCandidates("Players should perform tai chi together");
 assert.equal(found.length,1);
 assert.equal(found[0].phrase,"perform tai chi");
});
