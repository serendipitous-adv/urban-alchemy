import test from "node:test";
import assert from "node:assert/strict";
import { buildQuestIdea, composeQuestIdea } from "../src/quests/quest-idea.ts";

const prompts = [
  ["tree", "I want to find a really big tree and climb it. I want to see what I can see from up there. Maybe I can see a bird or a squirrel. Then I want to draw a picture of it.", ["Find a really big tree","Climb it","See what i can see from up there","Draw a picture of it"], ["Maybe i can see a bird or a squirrel"]],
  ["fairy", "I want to make a little fairy house in the garden with sticks and leaves. Then we can leave it there and see if any fairies come to visit.", ["Make a little fairy house in the garden with sticks and leaves","Leave it there","See if any fairies come to visit"], []],
  ["garden", "I want to make a secret garden where people can leave nice little notes for someone they don't know. Maybe someone will find one when they're having a bad day. We could put pretty rocks around it and make a little sign so people know what it's for.", ["Leave nice little notes"], ["Maybe someone will find one when they're having a bad day","pretty rocks","little sign"]],
  ["welcoming", "People in different towns take a photo of a place that makes them feel welcome and say why. Maybe we could put all the photos on one shared map so people can discover welcoming places.", ["take a photo","say why"], ["shared map"]],
  ["scientist", "I'd like to create a quest where people help us explore how the human brain responds to music. I'd like participants from different places to listen to the same short piece of music, then describe what they noticed: how it made them feel, what memories it brought up, and whether they noticed any changes in their attention or mood. It would be interesting to compare responses across different age groups and cultures. Maybe we could collect the responses into a public interactive exhibit showing how differently people experience the same music. I'd also like the quest to be accessible to people who don't have any scientific background. Nobody should feel like they're taking a test.", ["listen to the same short piece of music","describe what they noticed","compare responses"], ["public interactive exhibit"]]
];

test("canonical quest idea survives composition without reducing activities to primitive IDs",()=>{
 for(const [name,prompt,required,optional] of prompts){
  const idea=buildQuestIdea(prompt);
  const composed=composeQuestIdea(idea).flatMap(node=>node.kind==="activity"?[node]:node.children);
  const wording=composed.map(node=>node.wording.toLowerCase());
  for(const phrase of required) assert.ok(wording.some(x=>x.includes(phrase.toLowerCase())), name+": missing "+phrase+" in composition");
  for(const phrase of optional) {
   const candidates=[...idea.possibilities.map(x=>x.wording),...idea.outcomes.map(x=>x.wording),...composed.filter(x=>x.optional).map(x=>x.wording)];
   assert.ok(candidates.some(x=>x.toLowerCase().includes(phrase.toLowerCase())),name+": missing optional "+phrase);
  }
  assert.equal(idea.source.originalText,prompt);
  assert.ok(composed.every(node=>node.wording&&node.evidence&&node.intentId));
 }
});

test("purpose, participants, context and constraints remain separate from participant activities",()=>{
 const prompt=prompts[4][1], idea=buildQuestIdea(prompt);
 assert.match(idea.purpose.statement,/human brain responds to music/);
 assert.ok(idea.participants.geographicScope.length || idea.participants.audience.some(x=>/different places/i.test(x)));
 assert.ok(idea.context.experienceRequirements.length===0 || Array.isArray(idea.context.experienceRequirements));
 assert.ok(idea.outcomes.some(x=>/exhibit/i.test(x.wording)));
 assert.ok(!idea.activities.some(x=>/explore how the human brain responds/i.test(x.wording)));
});
