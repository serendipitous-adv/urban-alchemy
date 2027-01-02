import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const main = await readFile(new URL("src/main.ts", root), "utf8");
const service = await readFile(new URL("src/services/backgroundRadio.ts", root), "utf8");
const css = await readFile(new URL("src/styles.css", root), "utf8");
const restyle = await readFile(new URL("src/cyberdeck-restyle.css", root), "utf8");
const migration = await readFile(new URL("supabase/migrations/202701010001_background_radio.sql", root), "utf8");
const chillhopMigration = await readFile(new URL("supabase/migrations/202701010002_background_radio_chillhop_only.sql", root), "utf8");
const programMigration = await readFile(new URL("supabase/migrations/202701010003_seed_background_radio_program.sql", root), "utf8");
const expandedMigration = await readFile(new URL("supabase/migrations/202701010004_expand_background_radio_interludes.sql", root), "utf8");
const catalogMigration = await readFile(new URL("supabase/migrations/202701010005_expand_background_radio_catalog.sql", root), "utf8");
const largeCatalogMigration = await readFile(new URL("supabase/migrations/202701010006_expand_background_radio_to_50_tracks.sql", root), "utf8");
const sourceResolver = await readFile(new URL("supabase/functions/background-radio-track-source/index.ts", root), "utf8");

test("Background Radio opens a dedicated listening console with accessible playback controls", () => {
  assert.match(main, /data-ua-radio-open/);
  assert.match(main, /ua-radio-instrument/);
  assert.match(main, /Background Radio/);
  assert.match(main, /function radioConsoleWorkspace\(/);
  const radioConsole = main.slice(main.indexOf("function radioConsoleWorkspace("), main.indexOf("function workspace("));
  assert.match(radioConsole, /data-ua-radio-toggle/);
  assert.match(radioConsole, /data-ua-radio-previous/);
  assert.match(radioConsole, /data-ua-radio-playback/);
  assert.match(radioConsole, /data-ua-radio-next/);
  assert.match(main, /aria-pressed=/);
  assert.match(main, /toggleBackgroundRadio/);
  assert.match(main, /ua:radio-state/);
  assert.match(main, /initializeRadioVisualizer/);
  assert.match(restyle, /\.ua-radio-deck/);
  assert.match(restyle, /\.ua-radio-visual-stage/);
  assert.match(restyle, /\.ua-radio-instrument-grid/);
});

test("radio playback reads only active, rights-verified music and scripted DJ interludes", () => {
  assert.match(service, /ua_radio_program_items/);
  assert.match(service, /\.eq\("is_active", true\)/);
  assert.match(service, /\.not\("rights_verified_at", "is", null\)/);
  assert.match(service, /startsWith\("https:\/\//);
  assert.match(service, /speechSynthesis\.speak/);
  assert.match(service, /utterance\.volume = 0\.25/);
  assert.match(service, /audio\.addEventListener\("ended"/);
  assert.match(service, /prepareNextRotation/);
  assert.match(service, /Avoid repeating the last song/);
  assert.match(service, /script_text/);
  assert.match(service, /program_category: "chillhop" \| "dj_interlude"/);
  assert.doesNotMatch(service, /childhood/);
});

test("radio catalog cannot be modified by browser roles and requires rights proof before activation", () => {
  assert.match(migration, /revoke all on public\.ua_radio_program_items from public, anon, authenticated/i);
  assert.match(migration, /grant select on public\.ua_radio_program_items to anon, authenticated/i);
  assert.match(migration, /rights_verified_at is not null/i);
  assert.match(migration, /license_code in \('public_domain','cc0','cc_by','cc_by_sa','direct_permission','original'\)/i);
});

test("the station accepts chill-hop music and DJ interludes only", () => {
  assert.match(chillhopMigration, /program_category in \('chillhop',\s*'dj_interlude'\)/i);
  assert.match(chillhopMigration, /kind = 'music' and program_category = 'chillhop'/i);
  assert.match(chillhopMigration, /kind = 'dj' and program_category = 'dj_interlude'/i);
  assert.doesNotMatch(chillhopMigration, /childhood/);
});

test("the station seed includes its original CC0 rotation and the forward migration expands refined DJ interludes", () => {
  assert.match(programMigration, /Peaceful Drift/);
  assert.match(programMigration, /Theta Frequency/);
  assert.match(programMigration, /Before Everything/);
  assert.match(programMigration, /Fractured/);
  assert.equal((programMigration.match(/'dj',/g) ?? []).length, 3);
  assert.equal((programMigration.match(/'music',/g) ?? []).length, 4);
  assert.match(programMigration, /CC0 1\.0 Universal/);
  assert.match(programMigration, /on conflict \(source_url\)/i);
  assert.match(expandedMigration, /A Little Perspective/);
  assert.match(expandedMigration, /The Space Between/);
  assert.match(expandedMigration, /The Living World/);
  assert.match(expandedMigration, /A Wider View/);
  assert.match(expandedMigration, /The Unfinished/);
  assert.match(expandedMigration, /Attention Is a Door/);
  assert.equal((expandedMigration.match(/\(\x27dj\x27,/g) ?? []).length, 3);
  assert.match(expandedMigration, /rights_verified_at/);
  assert.match(expandedMigration, /Original spoken interlude written for Urban Alchemy Background Radio/);
});


test("Background Radio expands to sixteen verified CC0 tracks with a restricted FMA source resolver", () => {
  assert.equal((catalogMigration.match(/\('music',/g) ?? []).length, 12);
  assert.match(catalogMigration, /audio_url is null and source_url is not null/);
  assert.match(catalogMigration, /license_code/);
  assert.match(catalogMigration, /rights_verified_at/);
  assert.match(sourceResolver, /freemusicarchive\.org/);
  assert.match(sourceResolver, /files\.freemusicarchive\.org/);
  assert.match(sourceResolver, /holiznacc0/);
  assert.match(service, /background-radio-track-source/);
  assert.match(service, /functions\.invoke/);
});


test("Background Radio adds 50-plus CC0 tracks and verifies individual source pages", () => {
  assert.equal((largeCatalogMigration.match(/\('music',/g) ?? []).length, 51);
  assert.match(largeCatalogMigration, /holiznacc0\/nature-spirit/);
  assert.match(largeCatalogMigration, /holiznacc0\/winter-lofi/);
  assert.match(largeCatalogMigration, /on conflict \(source_url\)/i);
  assert.match(sourceResolver, /CC0 1[.]0 rights/);
  assert.match(sourceResolver, /startsWith\("\/music\/holiznacc0\/"\)/);
  assert.match(service, /nextDjThreshold/);
  assert.match(service, /Spread short DJ interludes evenly/);
});


test("Background Radio exposes compact previous, play/pause, and next controls", () => {
  assert.match(main, /data-ua-radio-previous/);
  assert.match(main, /data-ua-radio-playback/);
  assert.match(main, /data-ua-radio-next/);
  assert.match(main, /pauseBackgroundRadio/);
  assert.match(main, /resumeBackgroundRadio/);
  assert.match(main, /skipBackgroundRadio/);
  assert.match(service, /export function pauseBackgroundRadio/);
  assert.match(service, /export function resumeBackgroundRadio/);
  assert.match(service, /export function skipBackgroundRadio/);
  assert.match(service, /speechSynthesis\.pause\(\)/);
  assert.match(service, /audio\?\.pause\(\)/);
  assert.match(css, /\.ua-radio-transport/);
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});


test("radio transport buttons clear touch focus after activation and do not retain a pressed appearance", () => {
  assert.match(main, /\(previous \|\| playback \|\| next\)\?\.blur\(\)/);
  assert.match(css, /-webkit-tap-highlight-color:transparent/);
  assert.match(css, /button:focus:not\(:focus-visible\)/);
  assert.match(css, /button:active:not\(:disabled\)/);
  assert.doesNotMatch(css, /button\[data-ua-radio-playback\]\{color:/);
});

test("lobby radio tile opens the dedicated console and exposes compact playback controls", () => {
  const radioTileStart = main.indexOf('<div class="ua-radio-tile"');
  const radioTileEnd = main.indexOf('const facts = modules.map', radioTileStart);
  const radioTile = main.slice(radioTileStart, radioTileEnd);
  const consoleStart = main.indexOf("function radioConsoleWorkspace(");
  const consoleEnd = main.indexOf("function workspace(", consoleStart);
  const radioConsole = main.slice(consoleStart, consoleEnd);
  assert.match(radioTile, /data-ua-radio-open/);
  assert.match(radioTile, /data-ua-radio-previous/);
  assert.match(radioTile, /data-ua-radio-playback/);
  assert.match(radioTile, /data-ua-radio-next/);
  assert.match(radioConsole, /data-ua-radio-toggle/);
  assert.match(radioConsole, /data-ua-radio-previous/);
  assert.match(radioConsole, /data-ua-radio-playback/);
  assert.match(radioConsole, /data-ua-radio-next/);
  assert.match(radioConsole, /ua-radio-instrument-grid/);
  assert.match(restyle, /\.ua-radio-instrument-grid/);
});
