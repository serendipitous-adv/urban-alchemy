import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const main = await readFile(new URL("src/main.ts", root), "utf8");
const service = await readFile(new URL("src/services/backgroundRadio.ts", root), "utf8");
const css = await readFile(new URL("src/styles.css", root), "utf8");
const migration = await readFile(new URL("supabase/migrations/202701010001_background_radio.sql", root), "utf8");
const chillhopMigration = await readFile(new URL("supabase/migrations/202701010002_background_radio_chillhop_only.sql", root), "utf8");

test("Background Radio is a Field Console instrument with an accessible speaker toggle", () => {
  assert.match(main, /data-ua-radio-toggle/);
  assert.match(main, /ua-radio-instrument/);
  assert.match(main, /Background Radio/);
  assert.doesNotMatch(main.slice(main.indexOf("function shell("), main.indexOf("function lobby(")), /data-ua-radio-toggle/);
  assert.match(main, /aria-pressed=/);
  assert.match(main, /toggleBackgroundRadio/);
  assert.match(main, /ua:radio-state/);
  assert.match(css, /\.ua-radio-instrument/);
});

test("radio playback reads only active, rights-verified HTTPS audio from the backend", () => {
  assert.match(service, /ua_radio_program_items/);
  assert.match(service, /\.eq\("is_active", true\)/);
  assert.match(service, /\.not\("rights_verified_at", "is", null\)/);
  assert.match(service, /startsWith\("https:\/\/"\)/);
  assert.match(service, /audio\.addEventListener\("ended"/);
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
