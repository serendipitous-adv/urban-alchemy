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
