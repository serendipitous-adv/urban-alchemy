import test from "node:test";
import assert from "node:assert/strict";
import { interpretQuestIntent } from "../src/quests/intent.ts";

test("interprets a pop-up social lounge without confusing after-hours with duration",()=>{
 const result=interpretQuestIntent("Players should organize an an after hours pop-up social lounge");
 const concepts=result.concepts;
 for(const [kind,label] of [["action","Organize"],["audience","Players"],["experience","Social gathering"],["temporary","Temporary"],["time_window","After hours"]])assert.ok(concepts.some(x=>x.kind===kind&&x.label===label));
 assert.ok(result.primitiveIds.includes("action.organize"));
 assert.ok(result.primitiveIds.includes("action.gather"));
 assert.ok(!concepts.some(x=>x.kind==="duration"));
});

test("does not invent a venue from the word lounge alone",()=>{
 const concepts=interpretQuestIntent("Create a lounge").concepts;
 assert.ok(concepts.some(x=>x.kind==="experience"));
 assert.ok(!concepts.some(x=>x.kind==="place"));
});

test("recognizes explicit duration separately from time of day",()=>{
 const concepts=interpretQuestIntent("Host a gathering after hours for two hours").concepts;
 assert.ok(concepts.some(x=>x.kind==="time_window"));
 assert.ok(concepts.some(x=>x.kind==="duration"));
});

test("connects neighbors to the gathering activity and restore to its stream subject",()=>{
 const result=interpretQuestIntent("bring neighbors together to restore a stream");
 assert.ok(result.primitiveIds.includes("action.gather"));
 assert.ok(result.primitiveIds.includes("action.build"));
 const neighbors=result.concepts.find(x=>x.kind==="audience"&&x.label==="Neighbors");
 const gather=result.concepts.find(x=>x.kind==="action"&&x.label==="Gather");
 const restore=result.concepts.find(x=>x.kind==="action"&&x.label==="Restore or repair");
 const stream=result.concepts.find(x=>x.kind==="subject"&&x.label==="Stream");
 assert.ok(neighbors && gather && restore && stream);
 assert.ok(result.relations.some(x=>x.subject===neighbors.id&&x.object===gather.id&&x.relation==="participates in"));
 assert.ok(result.relations.some(x=>x.subject===restore.id&&x.object===stream.id&&x.relation==="acts on"));
});

test("recognizes cleanup as a distinct activity and preserves the environmental subject",()=>{
 const result=interpretQuestIntent("organize a watershed social cleanup");
 assert.ok(result.primitiveIds.includes("action.organize"));
 assert.ok(result.primitiveIds.includes("action.clean"));
 assert.ok(result.primitiveIds.includes("action.gather"));
 assert.ok(result.concepts.some(x=>x.kind==="subject"&&x.label==="Watershed"));
});


test("extracts several complete activities and their objects from a research-to-exhibit quest",()=>{
 const result=interpretQuestIntent("Players should work together to discover the history of an old building in their town. They can interview people who remember it, look through old photographs, and collect stories. Then everyone should create a small public exhibit showing what they discovered so the community can learn about the building's past.");
 const pairs=result.activities.map(item=>[item.primitiveId,item.label]);
 assert.deepEqual(pairs.map(x=>x[0]),["action.research","action.interview","action.observe","action.gather","action.create"]);
 assert.match(pairs[0][1],/Discover the history/);
 assert.match(pairs[1][1],/Interview people/);
 assert.match(pairs[2][1],/Examine old photographs/);
 assert.match(pairs[3][1],/Collect stories/);
 assert.match(pairs[4][1],/Create a small public exhibit/);
 assert.equal(result.suggestedRelation,"sequence");
 assert.ok(result.relations.some(x=>x.relation==="happens before"));
 assert.ok(!result.primitiveIds.includes("action.build"));
 assert.ok(!result.primitiveIds.includes("action.photograph"));
 assert.ok(!result.primitiveIds.includes("participation.open"));
 assert.equal(result.primitiveCandidates.length,0);
});

test("does not treat a noun such as building or photographs as an activity",()=>{
 const result=interpretQuestIntent("Learn about the history of an old building by looking through old photographs.");
 assert.ok(!result.primitiveIds.includes("action.build"));
 assert.ok(!result.primitiveIds.includes("action.photograph"));
 assert.ok(result.primitiveIds.includes("action.observe"));
});

test("does not infer a deadline from before we leave",()=>{
 const result=interpretQuestIntent("Everyone should clean up together before we leave.");
 assert.ok(!result.concepts.some(x=>x.kind==="duration"));
 assert.ok(!result.concepts.some(x=>x.kind==="time_window"));
});

test("keeps alternative contribution objects separate from actions",()=>{
 const result=interpretQuestIntent("Everyone can bring a small object, photograph, drawing, or handwritten note that represents life in the neighborhood today.");
 const bring=result.activities.find(item=>item.primitiveId==="action.share");
 assert.ok(bring);
 assert.deepEqual(bring.objects.map(item=>item.label),["small object","photograph","drawing","handwritten note"]);
 assert.ok(!result.activities.some(item=>item.primitiveId==="action.photograph"));
});

test("recognizes writing as a separate activity and does not promote object nouns to actions",()=>{
 const result=interpretQuestIntent("We should gather the contributions, write a short explanation of why each item matters, and place everything in a weatherproof container.");
 assert.ok(result.activities.some(item=>item.primitiveId==="action.gather" && /contributions/.test(item.label)));
 assert.ok(result.activities.some(item=>item.primitiveId==="action.write" && /short explanation/.test(item.label)));
 assert.ok(!result.activities.some(item=>item.primitiveId==="action.photograph"));
});


test("preserves simple imperative quest steps before requiring activity categories",()=>{
 const result=interpretQuestIntent("Go to the highest place you can find around you, find a rock, carve eyes into it, and leave it for other players to find");
 assert.deepEqual(result.steps.map(step=>step.label),[
  "Go to the highest place you can find around you",
  "Find a rock",
  "Carve eyes into it",
  "Leave it for other players to find"
 ]);
 assert.equal(result.suggestedRelation,"sequence");
});


test("understands a childlike tree idea as separate thoughts and keeps maybe-thoughts out of the activity list",()=>{
 const idea="I want to find a really big tree and climb it. I want to see what I can see from up there. Maybe I can see a bird or a squirrel. Then I want to draw a picture of it.";
 const result=interpretQuestIntent(idea);
 assert.deepEqual(result.steps.map(step=>step.label),[
  "Find a really big tree",
  "Climb it",
  "See what i can see from up there",
  "Draw a picture of it"
 ]);
 assert.deepEqual(result.possibilities.map(item=>item.label),[
  "Maybe i can see a bird or a squirrel"
 ]);
 assert.equal(result.primitiveCandidates.length,0);
 assert.equal(result.suggestedRelation,"sequence");
});

test("keeps a second child's imaginative quest in natural action-sized thoughts",()=>{
 const idea="I want to make a little fairy house in the garden with sticks and leaves. Then we can leave it there and see if any fairies come to visit.";
 const result=interpretQuestIntent(idea);
 assert.deepEqual(result.steps.map(step=>step.label),[
  "Make a little fairy house in the garden with sticks and leaves",
  "Leave it there",
  "See if any fairies come to visit"
 ]);
 assert.equal(result.possibilities.length,0);
 assert.equal(result.primitiveCandidates.length,0);
});


test("keeps note-leaving as a required activity and both garden embellishments optional",()=>{
 const idea="I want to make a secret garden where people can leave nice little notes for someone they don't know. Maybe someone will find one when they're having a bad day. We could put pretty rocks around it and make a little sign so people know what it's for.";
 const result=interpretQuestIntent(idea);
 const notes=result.activities.find(item=>item.primitiveId==="action.write" && /nice little notes/.test(item.label));
 assert.ok(notes, "leaving notes must be recognized as an activity");
 assert.equal(notes.optional,false);
 assert.match(notes.label,/Leave nice little notes/);
 const sign=result.activities.find(item=>item.primitiveId==="action.create" && /little sign/.test(item.label));
 assert.ok(sign, "the optional sign should remain recognizable");
 assert.equal(sign.optional,true);
 assert.ok(result.possibilities.some(item=>/pretty rocks/.test(item.label)));
 assert.ok(result.possibilities.some(item=>/little sign/.test(item.label)));
 assert.ok(!result.steps.some(item=>/little sign/.test(item.label)), "optional sign must not become a required step");
 assert.ok(result.relations.some(item=>item.relation==="intended for" && item.object==="relationship:someone-they-do-not-know"));
});
