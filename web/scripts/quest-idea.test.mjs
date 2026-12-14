import test from "node:test";
import assert from "node:assert/strict";
import { buildQuestIdea, composeQuestIdea } from "../src/quests/quest-idea.ts";
import { analyzeQuestNarrative } from "../src/quests/narrative.ts";
import { renderQuestIdeaUnderstanding } from "../src/quests/understanding.ts";

const prompts = [
  ["tree", "I want to find a really big tree and climb it. I want to see what I can see from up there. Maybe I can see a bird or a squirrel. Then I want to draw a picture of it.", ["Find a really big tree","Climb it","See what i can see from up there","Draw a picture of it"], ["Maybe i can see a bird or a squirrel"]],
  ["fairy", "I want to make a little fairy house in the garden with sticks and leaves. Then we can leave it there and see if any fairies come to visit.", ["Make a little fairy house in the garden with sticks and leaves","Leave it there","See if any fairies come to visit"], []],
  ["garden", "I want to make a secret garden where people can leave nice little notes for someone they don't know. Maybe someone will find one when they're having a bad day. We could put pretty rocks around it and make a little sign so people know what it's for.", ["Leave nice little notes"], ["Maybe someone will find one when they're having a bad day","pretty rocks","little sign"]],
  ["welcoming", "People in different towns take a photo of a place that makes them feel welcome and say why. Maybe we could put all the photos on one shared map so people can discover welcoming places.", ["take a photo","say why"], ["shared map"]]
];


const loungePrompt = "I want to organize a neighborhood pop-up lounge in a public park. A small group of people will bring chairs, music, and snacks, set up a comfortable gathering space, and invite passersby to stop and talk. People can help with setup or simply hang out. We should leave the park clean when we're done.";

test("pop-up lounge prompt preserves every participant action, including newly recognized verbs", () => {
  const idea = buildQuestIdea(loungePrompt);
  const activities = idea.activities.map(item => item.wording.toLocaleLowerCase("en-US"));
  for (const phrase of [
    "organize a neighborhood pop-up lounge",
    "bring chairs, music, and snacks",
    "set up a comfortable gathering space",
    "invite passersby to stop and talk",
    "help with setup or simply hang out",
    "leave the park clean"
  ]) {
    assert.ok(activities.some(value => value.includes(phrase)), "missing activity: " + phrase);
  }
  assert.equal(idea.source.originalText, loungePrompt);
  const composition = composeQuestIdea(idea).flatMap(node => node.kind === "activity" ? [node] : node.children);
  for (const activity of idea.activities) {
    assert.ok(composition.some(node => node.intentId === activity.id && node.wording === activity.wording),
      "composition must retain " + activity.wording);
  }
});

const scientistPrompt = "I'd like to create a quest where people help us explore how the human brain responds to music. I'd like participants from different places to listen to the same short piece of music, then describe what they noticed: how it made them feel, what memories it brought up, and whether they noticed any changes in their attention or mood. It would be interesting to compare responses across different age groups and cultures. Maybe we could collect the responses into a public interactive exhibit showing how differently people experience the same music. I'd also like the quest to be accessible to people who don't have any scientific background. Nobody should feel like they're taking a test.";

const gamerPrompt = "I've played online RPGs for years, and I'd love to try something like that in real life. I want to create a quest where a small party of people explores our town together, discovers interesting places, and completes little challenges along the way. Maybe one person navigates, someone else documents what we find, and we can earn points for discovering something new or helping someone. I'd like it to feel like an actual adventure, not a boring scavenger hunt. People should be able to join even if they've never played a video game. It would be cool if we could eventually level up, unlock harder quests, and build a party of regular adventurers.";

test("existing child, garden and welcoming-place prompts preserve their actions and optional ideas",()=>{
 for(const [name,prompt,required,optional] of prompts){
  const idea=buildQuestIdea(prompt);
  const composed=composeQuestIdea(idea).flatMap(node=>node.kind==="activity"?[node]:node.children);
  const wording=composed.map(node=>node.wording.toLowerCase());
  for(const phrase of required) assert.ok(wording.some(x=>x.includes(phrase.toLowerCase())),name+": missing "+phrase+" in composition");
  for(const phrase of optional) {
   const candidates=[...idea.possibilities.map(x=>x.wording),...idea.outcomes.map(x=>x.wording),...composed.filter(x=>x.optional).map(x=>x.wording)];
   assert.ok(candidates.some(x=>x.toLowerCase().includes(phrase.toLowerCase())),name+": missing optional "+phrase);
  }
  assert.equal(idea.source.originalText,prompt);
  assert.ok(composed.every(node=>node.wording&&node.evidence&&node.intentId));
 }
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

test("online RPG player idea separates IRL activities, optional roles, rewards, experience and future progression",()=>{
  const idea=buildQuestIdea(gamerPrompt);
  const activities=idea.activities.map(item=>item.wording.toLowerCase());
  assert.ok(activities.some(x=>/explore our town together/.test(x)), "town exploration is a participant activity");
  assert.ok(activities.some(x=>/discover interesting places/.test(x)), "discovering places is a participant activity");
  assert.ok(activities.some(x=>/complete little challenges/.test(x)), "challenges are a participant activity");
  assert.ok(!activities.some(x=>/create a quest|build a party/.test(x)), "creator framing and future community goals are not activities");
  assert.ok(idea.roles.some(x=>/navigate/i.test(x.wording)), "navigation is preserved as an optional role");
  assert.ok(idea.roles.some(x=>/document/i.test(x.wording)), "documentation is preserved as an optional role");
  assert.ok(idea.mechanics.some(x=>/points/.test(x.wording)), "points are preserved as a game mechanic");
  assert.ok(idea.future.some(x=>/level up|unlock harder quests|regular adventurers/i.test(x.wording)), "long-term progression stays separate");
  assert.ok(idea.context.experienceRequirements.some(x=>/actual adventure/i.test(x)), "the desired feeling is preserved");
  assert.ok(idea.participants.participationConstraints.some(x=>/never played a video game/i.test(x)), "newcomer accessibility is preserved");
  assert.ok(idea.participants.audience.some(x=>/party/i.test(x)), "the party audience is preserved");
  const composed=composeQuestIdea(idea).flatMap(node=>node.kind==="activity"?[node]:node.children);
  for(const activity of idea.activities) assert.ok(composed.some(node=>node.intentId===activity.id && node.wording===activity.wording));
});

test("optional party roles stay out of required activities",()=>{
  const result=analyzeQuestNarrative(gamerPrompt);
  assert.ok(result.roles.length>=2);
  assert.ok(result.roles.every(role=>role.optional));
  assert.ok(result.activities.every(activity=>activity.required));
});


test("the complete understanding screen renders each canonical classification exactly once", () => {
  const idea = buildQuestIdea(gamerPrompt);
  const html = renderQuestIdeaUnderstanding(idea);
  const section = heading => html.split('>' + heading + '</span>').length - 1;
  for (const heading of ["YOUR IDEA","WHY YOU WANT TO MAKE IT","WHAT WE HEARD PEOPLE WILL DO","PEOPLE AND CONTEXT","OPTIONAL PARTY ROLES","REWARDS AND GAME MECHANICS","THE EXPERIENCE YOU WANT","FUTURE POSSIBILITIES"]) {
    assert.equal(section(heading), 1, heading + " should render once");
  }
  const listText = html.replace(/<[^>]+>/g, " ").toLowerCase();
  for (const phrase of ["explore our town together","discover interesting places","complete little challenges","navigate","document","earn points","level up"]) {
    assert.ok(listText.includes(phrase), "rendered understanding preserves " + phrase);
  }
  const activitySection=html.split("WHAT WE HEARD PEOPLE WILL DO")[1].split("PEOPLE AND CONTEXT")[0];
  const roleSection=html.split("OPTIONAL PARTY ROLES")[1].split("REWARDS AND GAME MECHANICS")[0];
  const futureSection=html.split("FUTURE POSSIBILITIES")[1].split("MAYBE / POSSIBILITIES")[0];
  assert.equal(roleSection.split("<li>Navigate</li>").length - 1, 1, "navigation role renders once");
  assert.equal(roleSection.split("<li>Document</li>").length - 1, 1, "documentation role renders once");
  assert.equal((futureSection.match(/level up/gi) ?? []).length, 1, "future progression renders once");
  assert.ok(!/create a quest where/.test(activitySection), "creator framing is not an activity");
  assert.ok(!/build a party of regular adventurers/i.test(activitySection), "future party-building is not an activity");
});
