import test from "node:test";
import assert from "node:assert/strict";
import { interpretQuestIntent } from "../src/quests/intent.ts";
import { detectQuestPrimitives } from "../src/quests/recognition.ts";
test("interprets a pop-up social lounge without confusing after-hours with duration",()=>{
 const concepts=interpretQuestIntent("Players should organize an an after hours pop-up social lounge").concepts;
 for(const [kind,label] of [["action","Organize"],["audience","Players"],["experience","Social lounge"],["temporary","Temporary"],["time_window","After hours"]])assert.ok(concepts.some(x=>x.kind===kind&&x.label===label));
 assert.ok(!concepts.some(x=>x.kind==="duration"));
});
test("does not invent a venue from the word lounge alone",()=>{
 const concepts=interpretQuestIntent("Create a lounge").concepts;
 assert.ok(concepts.some(x=>x.kind==="experience"&&x.label==="Lounge"));
 assert.ok(!concepts.some(x=>x.kind==="place"));
});
test("recognizes explicit duration separately from time of day",()=>{
 const concepts=interpretQuestIntent("Host a gathering after hours for two hours").concepts;
 assert.ok(concepts.some(x=>x.kind==="time_window"));
 assert.ok(concepts.some(x=>x.kind==="duration"));
});

test("does not map after-hours to the duration primitive", () => {
 const matches = detectQuestPrimitives("Players organize an after hours pop-up social lounge");
 assert.ok(!matches.some(match => match.primitive.id === "schedule.duration"));
});
