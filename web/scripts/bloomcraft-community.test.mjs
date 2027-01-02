import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [migration, service, ui, sandbox, game] = await Promise.all([
  read("../supabase/migrations/202701010001_bloomcraft_community_canvases.sql"),
  read("../src/minigames/bloomcraft-community.ts"),
  read("../src/minigames/quest-contribution-ui.ts"),
  read("../src/minigames/sandbox.ts"),
  read("../minigames/games/bloomcraft/game.js"),
]);

test("community canvases are immediately visible and source artwork is stored separately", () => {
  assert.match(migration, /create table if not exists public\.ua_bloomcraft_canvases/i);
  assert.match(migration, /create policy "Bloomcraft canvases are public"/);
  assert.match(migration, /create policy "Verified players upload Bloomcraft canvases"/);
  assert.match(migration, /bloomcraft-canvases/);
  assert.match(service, /storage\.from\(BUCKET\)\.upload/);
  assert.match(service, /ua_bloomcraft_canvases/);
  assert.doesNotMatch(migration, /approval|moderation/i);
});

test("each player has an independent persistent canvas session", () => {
  assert.match(migration, /unique\(canvas_id, player_id\)/);
  assert.match(migration, /player_id = auth\.uid\(\)/);
  assert.match(migration, /fills jsonb not null/);
  assert.match(service, /onConflict: "canvas_id,player_id"/);
  assert.match(service, /ua_bloomcraft_sessions/);
  assert.match(game, /bloomcraft_save/);
});

test("the game gallery exposes every community canvas and each canvas progress", () => {
  assert.match(game, /bloomcraft_list/);
  assert.match(game, /data-canvas-id/);
  assert.match(game, /canvas-card-title/);
  assert.match(game, /bloomcraft_load/);
  assert.match(game, /bloomcraft_publish/);
  assert.match(game, /data-share/);
  assert.ok(game.includes('const share=$("[data-share]")?.checked??true'));
  assert.doesNotMatch(game, /data-mode|displayMode|sepia\(\.72\)/);
  assert.match(game, /selected=right\?\?live\.filter/);
  assert.doesNotMatch(game, /bloomcraft-tap-pulse|showTapRadius/);
  assert.match(game, /Math\.min\(work\.w,work\.h\)\*\.0065\/zoom/);
  assert.match(service, /getPublicUrl/);
  assert.doesNotMatch(service, /createSignedUrl/);
  assert.match(ui, /onRequest: async \(name, payload\)/);
});

test("sandbox request bridge remains bounded and does not grant game code network access", () => {
  assert.match(sandbox, /MAX_MESSAGE_BYTES/);
  assert.match(sandbox, /onRequest\?/);
  assert.match(sandbox, /setAttribute\("sandbox",\s*"allow-scripts"\)/);
  assert.match(sandbox, /connect-src 'none'/);
  assert.doesNotMatch(sandbox, /allow-same-origin/);
});

test("Bloomcraft keeps its 100-color segmentation and removes promotional filler", () => {
  assert.match(game, /segment\(img,100\)/);
  assert.doesNotMatch(game, /paletteUse|Keep all 100 sampled palette slots represented/);
  assert.match(game, /Community canvases/);
  assert.doesNotMatch(game, /Every image can become a masterpiece|YOUR PERSONAL COLORING STUDIO|Finding the natural color regions/);
  assert.match(game, /nearestCoherentColor/);
  assert.match(game, /delta>58/);
  assert.match(game, /if\(chroma<22\)return fallback/);
  assert.match(game, /sourceScale=Math\.min\(sourceImage\.naturalWidth\/w,sourceImage\.naturalHeight\/h\)/);
  assert.match(game, /Math\.min\(4,2560\/Math\.max\(w,h\),sourceScale\)/);
  assert.match(game, /ctx\.drawImage\(sourceImage,0,0,outW,outH\)/);
  assert.match(game, /ctx\.imageSmoothingEnabled=false/);
  assert.match(game, /ctx\.drawImage\(mask,0,0,outW,outH\)/);
});

test("new canvas uploads are shared with the community by default", () => {
  assert.match(game, /data-share checked/);
  assert.ok(game.includes('const share=$("[data-share]")?.checked??true'));
  assert.ok(game.includes('if(share)canvas=await api.request("bloomcraft_publish"'));
});

test("community gallery tiles open the selected submitted canvas directly", () => {
  assert.match(sandbox, /img-src https: data: blob:/);
  assert.match(game, /data-canvas-id/);
  assert.match(game, /openCommunityCanvas\(button\.dataset\.canvasId\)/);
  assert.doesNotMatch(game, /data-canvas-preview|previewCommunityCanvas|data-add-community/);
});

test("community gallery uses full-width banner cards and shows color as soon as a player has saved any fills", () => {
  assert.match(game, /canvas-unstarted/);
  assert.match(game, /canvas-started/);
  assert.match(game, /canvas-card-title/);
  assert.match(game, /Object\.keys\(fills\)\.length>0/);
  assert.match(game, /async function renderGalleryPreview\(item,image\)/);
  assert.match(game, /segment\(img,Number\(item\.session\?\.complexity\)\|\|100\)/);
  assert.match(game, /if\(fills\[id\]!==undefined\)\{data\[p\+3\]=0;continue;\}/);
  assert.match(game, /canvas-progress-pending/);
  assert.match(game, /image\.src=preview\.toDataURL/);
  assert.match(game, /grid-template-columns:minmax\(0,1fr\)/);
  assert.match(game, /aspect-ratio:16\/5/);
  assert.match(game, /filter:grayscale\(1\)/);
  assert.doesNotMatch(game, /data-canvas-preview|canvas-card-info|canvas-card-progress|VIEW CANVAS|ADD TO COMMUNITY/);
});

test("a player's most recent community canvas resumes and newly submitted canvases open directly", () => {
  assert.match(game, /if\(saved\.canvasId\)\{openCommunityCanvas\(saved\.canvasId\);\}/);
  assert.match(game, /makeWork\(img,data,title,100,canvas,\{\}\)/);
  assert.match(game, /bloomcraft_load/);
});

test("finishing all regions displays a compact Hooray prompt with one Okay action", () => {
  assert.match(game, /showCompletionPrompt\(\)/);
  assert.match(game, /Hooray!/);
  assert.match(game, /data-completion-ok/);
  assert.match(game, /previousDone<work\.regions\.length/);
});


test("community canvas progress snapshots are serialized, visible, retryable, and flushed before leaving", () => {
  assert.match(game, /JSON\.parse\(JSON\.stringify\(work\?\.fills\|\|\{\}\)\)/);
  assert.match(game, /saveSequence=0/);
  assert.match(game, /setSaveStatus\("saving"\)/);
  assert.match(game, /setSaveStatus\("failed"\)/);
  assert.match(game, /SAVE FAILED · TAP TO RETRY/);
  assert.match(game, /\$\("\.save-status"\)\.onclick=\(\)=>\{if\(saveStatus==="failed"\)emitProgress\(\);\}/);
  assert.match(game, /\$\("\[data-home\]"\)\.onclick=async\(\)=>\{if\(canvasId\)await emitProgress\(\);gallery\(\);\}/);
});
