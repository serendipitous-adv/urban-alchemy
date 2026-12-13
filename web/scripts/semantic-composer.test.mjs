import test from "node:test";
import assert from "node:assert/strict";
import { composeQuestFromText, validateQuestSemanticModel } from "../src/quests/semantic-composer.ts";
import { createPublishedQuestDefinition, validatePublishedQuestDefinition } from "../src/quests/published-quest-definition.ts";
import { renderQuestSemanticUnderstanding, renderQuestSemanticPreviewContext } from "../src/quests/understanding.ts";
import { flattenActivities } from "../src/quests/composition.ts";

const treasure = "The Giant Neighborhood Treasure Hunt. I want to make a big treasure hunt for everyone in our neighborhood! We can hide little clues around town and have people work together to find them. Some clues might be easy, and some might be tricky. Maybe we have to solve a riddle, find something funny, take a picture, or ask someone for help. People can play by themselves or make teams with their friends. At the end, everyone who finishes gets a little prize, and maybe we can hide a really special treasure for the whole group to find together. I want it to feel like a real adventure, with surprises along the way. Most importantly, I want everyone to have fun exploring and meeting people!";

test("semantic composer emits a versioned graph with explicit actor assignments and provenance", () => {
  const model = composeQuestFromText(treasure);
  assert.equal(model.schemaVersion, "1.0.0");
  assert.equal(model.source.originalText, treasure);
  assert.ok(model.actors.some(actor => actor.kind === "organizer"));
  assert.ok(model.actors.some(actor => actor.kind === "participant"));
  assert.ok(model.actions.every(action => action.actorId && action.evidence && action.id));
  assert.ok(model.relationships.every(relation => relation.evidence));
  assert.deepEqual(validateQuestSemanticModel(model), []);
  assert.ok(model.possibilities.length > 0);
  const organizerActions = model.actions.filter(action => model.actors.find(actor => actor.id === action.actorId)?.kind === "organizer");
  const participantActions = model.actions.filter(action => model.actors.find(actor => actor.id === action.actorId)?.kind === "participant");
  assert.ok(organizerActions.some(action => /hide little clues/i.test(action.wording)), "hiding clues is organizer preparation");
  assert.ok(participantActions.some(action => /find them/i.test(action.wording)), "finding clues is a participant activity");
  const executableActions = flattenActivities(model.composition);
  assert.ok(!executableActions.some(node => /hide little clues/i.test(node.wording ?? "")), "organizer setup is not an executable player task");
  assert.ok(executableActions.some(node => /find them/i.test(node.wording ?? "")), "participant action is executable");
  assert.equal(model.participation.mode, "either", "solo and team participation is preserved as a choice");
  const understanding = renderQuestSemanticUnderstanding(model);
  assert.match(understanding, /WHAT PARTICIPANTS WILL DO/);
  assert.match(understanding, /WHAT THE ORGANIZER PREPARES/);
  const preview = renderQuestSemanticPreviewContext(model);
  assert.match(preview, /ORGANIZER PREPARATION · NOT PLAYER TASKS/i);
});

test("published definition is an independent versioned downstream contract", () => {
  const semantic = composeQuestFromText(treasure);
  const definition = createPublishedQuestDefinition({
    questId: "quest-example", version: 1, title: "Neighborhood Treasure Hunt",
    summary: "Explore the neighborhood together.", createdAt: "2026-12-13T16:00:00.000Z",
    createdBy: "creator-example", semantic,
    participation: { mode: "either", minimumParticipants: 1, maximumParticipants: null },
    execution: { locationScope: "area", schedule: { startsAt: null, endsAt: null, durationMinutes: null, recurrence: null } },
    completion: { criteria: [], rewards: [] }, extensions: {}
  });
  assert.equal(definition.schemaVersion, "1.0.0");
  assert.equal(definition.composition, semantic.composition);
  assert.deepEqual(validatePublishedQuestDefinition(definition), []);
  assert.ok("completion" in definition && "participation" in definition && "execution" in definition);
});
