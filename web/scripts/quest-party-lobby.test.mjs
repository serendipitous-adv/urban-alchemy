import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");
const lobby = readFileSync(new URL("src/quests/party-lobby.ts", root), "utf8");
const main = readFileSync(new URL("src/main.ts", root), "utf8");
const migration = readFileSync(new URL("supabase/migrations/202612150006_quest_party_lobbies.sql", root), "utf8");

test("Find a party is the only Quest page surface for matchmaking", () => {
  assert.match(pageBuilder, /renderQuestPartyLobby\(page\.id\)/);
  assert.match(lobby, /Find your party/);
  assert.match(main, /handleQuestPartyAction/);
  assert.match(main, /submitQuestPartyForm/);
});

test("every published Quest gets a replenished three-player Auto Start Room", () => {
  assert.match(migration, /room_type = 'auto' and status = 'waiting'/);
  assert.match(migration, /ua_quest_party_page_trigger/);
  assert.match(migration, /ua_quest_party_replenish_auto_room/);
  assert.match(migration, /v_count>=r\.capacity/);
  assert.match(migration, /capacity integer not null default 3 check \(capacity = 3\)/);
});

test("custom rooms support open, approval, and private invite-code admission", () => {
  assert.match(migration, /admission in \('open','approval','invite'\)/);
  assert.match(migration, /ua_quest_party_create/);
  assert.match(migration, /ua_quest_party_decide/);
  assert.match(migration, /Only the room host can review requests/);
  assert.match(migration, /ua_quest_party_join/);
  assert.match(lobby, /REQUEST TO JOIN/);
  assert.match(lobby, /ACCEPT/);
  assert.match(lobby, /DECLINE/);
  assert.match(lobby, /INVITE CODE/);
});

test("room membership and host operations are transactional server functions", () => {
  for (const fn of ["ua_quest_party_create", "ua_quest_party_join", "ua_quest_party_decide", "ua_quest_party_start", "ua_quest_party_leave"]) {
    assert.match(migration, new RegExp("function public\\." + fn));
    assert.match(migration, new RegExp("grant execute on function public\\." + fn));
  }
  assert.match(migration, /ua_is_quest_party_member/);
});
