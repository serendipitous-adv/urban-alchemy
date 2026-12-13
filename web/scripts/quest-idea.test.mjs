import test from "node:test";
import assert from "node:assert/strict";
import { buildQuestIdea, composeQuestIdea } from "../src/quests/quest-idea.ts";
import { analyzeQuestNarrative } from "../src/quests/narrative.ts";

const gamerPrompt = "I've played online RPGs for years, and I'd love to try something like that in real life. I want to create a quest where a small party of people explores our town together, discovers interesting places, and completes little challenges along the way. Maybe one person navigates, someone else documents what we find, and we can earn points for discovering something new or helping someone. I'd like it to feel like an actual adventure, not a boring scavenger hunt. People should be able to join even if they've never played a video game. It would be cool if we could eventually level up, unlock harder quests, and build a party of regular adventurers.";

const scientistPrompt = "I'd like to create a quest where people help us explore how the human brain responds to music. I'd like participants from different places to listen to the same short piece of music, then describe what they noticed: how it made them feel, what memories it brought up, and whether they noticed any changes in their attention or mood. It would be interesting to compare responses across different age groups and cultures. Maybe we could collect the responses into a public interactive exhibit showing how differently people experience the same music. I'd also like the quest to be accessible to people who don't have any scientific background. Nobody should feel like they're taking a test.";

test("online RPG player idea separates IRL activities, optional roles, rewards, experience and future progression",()=>{
  const idea=buildQuestIdea(gamerPrompt);
  const activities=idea.activities.map(item=>item.wording.toLowerCase());
  assert.ok(activities.some(x=>/explore our town together/.test(x)), "town exploration is a participant activity");
  assert.ok(activities.some(x=>/discover interesting places/.test(x)), "discovering places is a participant activity");
  assert.ok(activities.some(x=>/complete little challenges/.test(x)), "challenges are a participant activity");
  assert.ok(!activities.some(x=>/create a quest|build a party/.test(x)), "creator framing and future community goals are not activities");
  assert.ok(idea.roles.some(x=>/navigate/.test(x.wording)), "navigation is preserved as an optional role");
  assert.ok(idea.roles.some(x=>/document/.test(x.wording)), "documentation is preserved as an optional role");
  assert.ok(idea.mechanics.some(x=>/points/.test(x.wording)), "points are preserved as a game mechanic");
  assert.ok(idea.future.some(x=>/level up|unlock harder quests|regular adventurers/i.test(x.wording)), "long-term progression stays separate");
  assert.ok(idea.context.experienceRequirements.some(x=>/actual adventure/i.test(x)), "the desired feeling is preserved");
  assert.ok(idea.participants.participationConstraints.some(x=>/never played a video game/i.test(x)), "newcomer accessibility is preserved");
  assert.ok(idea.participants.audience.some(x=>/party/i.test(x)), "the party audience is preserved");
  const composed=composeQuestIdea(idea).flatMap(node=>node.kind==="activity"?[node]:node.children);
  for(const activity of idea.activities) assert.ok(composed.some(node=>node.intentId===activity.id && node.wording===activity.wording));
});

test("scientist idea keeps purpose separate from participant activities and preserves comparison and accessibility",()=>{
  const idea=buildQuestIdea(scientistPrompt);
  assert.match(idea.purpose.statement,/human brain responds to music/i);
  assert.ok(idea.activities.some(x=>/listen to the same short piece of music/i.test(x.wording)));
  assert.ok(idea.activities.some(x=>/describe what they noticed/i.test(x.wording)));
  assert.ok(!idea.activities.some(x=>/create a quest|explore how the human brain/i.test(x.wording)));
  assert.ok(idea.participants.geographicScope.some(x=>/different places/i.test(x)));
  assert.ok(idea.outcomes.some(x=>/compare responses/i.test(x.wording)));
  assert.ok(idea.outcomes.some(x=>/interactive exhibit/i.test(x.wording)) || idea.possibilities.some(x=>/interactive exhibit/i.test(x.wording)));
  assert.ok(idea.participants.participationConstraints.some(x=>/accessible/i.test(x)));
  assert.ok(idea.participants.participationConstraints.some(x=>/taking a test/i.test(x)));
});

test("the narrative analysis keeps optional party roles out of required activities",()=>{
  const result=analyzeQuestNarrative(gamerPrompt);
  assert.ok(result.roles.length>=2);
  assert.ok(result.roles.every(role=>role.optional));
  assert.ok(result.activities.every(activity=>activity.required));
});
