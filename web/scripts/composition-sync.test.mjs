import test from "node:test";
import assert from "node:assert/strict";
import { syncSemanticComposition } from "../src/quests/composition-sync.ts";

test("the current composition controls participant action inclusion and becomes the semantic composition", () => {
  const composition = [
    { id: "node-create", kind: "activity", primitiveId: "action.create", parameters: {}, children: [] }
  ];
  const semantic = {
    actors: [
      { id: "actor:participant", kind: "participant" },
      { id: "actor:organizer", kind: "organizer" }
    ],
    actions: [
      { id: "create", actorId: "actor:participant", primitiveId: "action.create", includedInComposition: false },
      { id: "visit", actorId: "actor:participant", primitiveId: "action.visit", includedInComposition: true },
      { id: "prepare", actorId: "actor:organizer", primitiveId: "action.prepare", includedInComposition: false }
    ],
    composition: []
  };

  syncSemanticComposition(semantic, composition, ["action.create"]);

  assert.equal(semantic.actions[0].includedInComposition, true, "selected participant action is included");
  assert.equal(semantic.actions[1].includedInComposition, false, "removed participant action is excluded");
  assert.equal(semantic.actions[2].includedInComposition, false, "organizer preparation is not changed into a player task");
  assert.deepEqual(semantic.composition, composition, "semantic model points to the exact composition the editor will preview and publish");
});

test("a missing semantic model is a safe no-op", () => {
  assert.doesNotThrow(() => syncSemanticComposition(null, [], []));
});
