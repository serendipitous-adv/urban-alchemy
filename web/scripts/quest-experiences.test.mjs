import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root=new URL("../",import.meta.url);
const pageBuilder=readFileSync(new URL("src/quests/page-builder.ts",root),"utf8");
const experience=readFileSync(new URL("src/quests/quest-experiences.ts",root),"utf8");
const main=readFileSync(new URL("src/main.ts",root),"utf8");
const migration=readFileSync(new URL("supabase/migrations/202612230001_quest_experience_sharing.sql",root),"utf8");

test("Quest Experiences module renders party attempts and community stories",()=>{
 assert.match(pageBuilder,/renderQuestExperiences\(page, moduleConfig\.settings, currentUserId\)/);
 assert.match(experience,/YOUR PARTY HISTORY/);
 assert.match(experience,/COMMUNITY EXPERIENCES/);
 assert.match(experience,/sidequest_description/);
});
test("completed attempt members can submit story and photo contributions through the app",()=>{
 assert.match(main,/submitQuestExperienceForm/);
 assert.match(main,/#quest-experience-form/);
 assert.match(main,/loadQuestExperiences\(partyQuestId\)/);
 assert.match(experience,/ua_quest_experiences/);
 assert.match(experience,/uploadPlayerAsset\(prepared,"updates"\)/);
 assert.match(experience,/deletePlayerAssets\(\[photoPath\]\)/);
});
test("database policies restrict experience submissions to completed attempts and Quest settings",()=>{
 assert.match(migration,/a\.outcome in \('success','failure'\)/);
 assert.ok(migration.includes("m.status in ('accepted','left')"));
 assert.match(migration,/allowStories/);
 assert.match(migration,/allowPhotos/);
 assert.match(migration,/photo_path like auth\.uid\(\)::text/);
 assert.match(migration,/enable row level security/i);
 assert.ok(migration.includes("m.status in ('accepted','left')"));
});
test("each player can share at most one experience per party attempt",()=>{
 assert.match(migration,/unique \(attempt_id, author_id\)/i);
 assert.match(experience,/submittable=completed\.filter/);
});
