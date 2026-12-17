import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const pageBuilder = readFileSync(new URL("src/quests/page-builder.ts", root), "utf8");
const lobby = readFileSync(new URL("src/quests/party-lobby.ts", root), "utf8");
const css = readFileSync(new URL("src/quests/party-lobby.css", root), "utf8");
const pageBuilderCss = readFileSync(new URL("src/quests/page-builder.css", root), "utf8");
const main = readFileSync(new URL("src/main.ts", root), "utf8");
const migration = readFileSync(new URL("supabase/migrations/202612150006_quest_party_lobbies.sql", root), "utf8");
const capacityMigration = readFileSync(new URL("supabase/migrations/202612160001_quest_party_capacity_and_console.sql", root), "utf8");
const consensusMigration = readFileSync(new URL("supabase/migrations/202612160002_quest_party_consensus_start.sql", root), "utf8");
const multiRoomMigration = readFileSync(new URL("supabase/migrations/202612160003_quest_party_multi_room_participation.sql", root), "utf8");
const chatMigration = readFileSync(new URL("supabase/migrations/202612160005_quest_party_lobby_chat.sql", root), "utf8");
const centralChatMigration = readFileSync(new URL("supabase/migrations/202612170009_central_quest_party_lobby_chat.sql", root), "utf8");

test("Find a party is the only Quest page surface for matchmaking", () => {
  assert.match(pageBuilder, /renderQuestPartyLobby\(page\.id,/);
  assert.match(lobby, /AUTO PARTY/);
  assert.match(main, /handleQuestPartyAction/);
  assert.match(main, /submitQuestPartyForm/);
  assert.match(lobby, /quest-party-console-content/);
  assert.match(lobby, /AUTO PARTY/);
  const renderedLobby = lobby.slice(lobby.indexOf("export function renderQuestPartyLobby"), lobby.indexOf("export async function handleQuestPartyAction"));
  assert.match(renderedLobby, /<details class="quest-party-create-panel quest-party-create-collapsible">/);
  assert.ok(renderedLobby.includes('<summary class="quest-party-create-trigger">＋ CREATE PARTY</summary>'));
  assert.doesNotMatch(renderedLobby, /quest-party-create-collapsible[^>]*open/);
  assert.match(renderedLobby, /quest-party-create-content/);
  assert.match(renderedLobby, /quest-party-create-form/);
  assert.match(renderedLobby, /hostedRoom=rooms\.find\(r=>r\.host_id===s!\.userId&&\(r\.status==="waiting"\|\|r\.status==="started"\)\)/);
  assert.match(renderedLobby, /\$\{!hostedRoom\?`<details class="quest-party-create-panel quest-party-create-collapsible">/);
  assert.match(renderedLobby, /AUTO PARTY/);
  assert.match(renderedLobby, /CUSTOM PARTIES/);
  assert.match(renderedLobby, /customRooms\.map\(renderRoom\)/);
  assert.match(renderedLobby, /const customRooms=rooms\.filter\(r=>r\.room_type!=="auto"\)/);
  assert.doesNotMatch(renderedLobby, /YOUR ROOMS|openCustomRooms|myRooms/);
  assert.ok(renderedLobby.indexOf("quest-party-auto-section") < renderedLobby.indexOf("quest-party-create-panel"));
  assert.ok(renderedLobby.indexOf("quest-party-create-panel") < renderedLobby.indexOf("quest-party-custom-section"));
  assert.match(renderedLobby, /PLAYER-CREATED PARTY/);
  assert.match(renderedLobby, /length:Math.min\(r.capacity,count\+1,12\)/);
  assert.match(renderedLobby, /Open slot/);
  assert.doesNotMatch(renderedLobby, /AUTO MATCH|OPEN ROOMS|INVITE CODE/);
});

test("Quest creator controls minimum and maximum party size", () => {
  assert.match(pageBuilder, /name="minimumPlayers" min="1" max="100"/);
  assert.match(pageBuilder, /name="maximumPlayers" min="1" max="100"/);
  assert.match(pageBuilder, /const minimumPlayers = Number\(values\.get\("minimumPlayers"\)/);
  assert.match(pageBuilder, /maximumPlayers < minimumPlayers/);
  assert.match(pageBuilder, /renderQuestPartyLobby\(page\.id, page\.banner_path/);
});

test("each party console uses its own Quest cover rather than a shared landscape", () => {
  assert.match(lobby, /class="quest-party-console-cover" src="\$\{esc\(coverUrl\)\}"/);
  assert.doesNotMatch(lobby, /quest-valley\.webp/);
  assert.match(pageBuilder, /page\.banner_path \? getPlayerAssetUrl\(page\.banner_path\)/);
});

test("published Quests receive configured Auto Start Rooms and waiting rooms follow configuration", () => {
  assert.match(migration, /room_type = 'auto' and status = 'waiting'/);
  assert.match(capacityMigration, /ua_quest_party_capacity/);
  assert.match(capacityMigration, /capacity between 1 and 100/);
  assert.match(capacityMigration, /after insert or update of status, module_config/);
  assert.match(capacityMigration, /coalesce\(public\.ua_quest_party_capacity\(new\.quest_id\), 3\)/);
  assert.match(capacityMigration, /set capacity = coalesce\(public\.ua_quest_party_capacity\(r\.quest_id\), 3\)/);
});

test("custom rooms enforce the configured capacity and minimum start size", () => {
  assert.match(migration, /admission in \('open','approval','invite'\)/);
  assert.match(capacityMigration, /v_capacity := coalesce\(public\.ua_quest_party_capacity\(p_quest_id\), 3\)/);
  assert.match(capacityMigration, /ua_quest_party_minimum/);
  assert.match(capacityMigration, /v_count < v_minimum/);
  assert.match(migration, /ua_quest_party_decide/);
  assert.match(migration, /Only the room host can review requests/);
  assert.match(migration, /ua_quest_party_join/);
  assert.match(lobby, /REQUEST TO JOIN/);
  assert.match(lobby, /ua_quest_party_create/);
  assert.match(lobby, /ACCEPT/);
  assert.match(lobby, /DECLINE/);
  assert.match(lobby, /START QUEST/);
  assert.match(lobby, /ua_quest_party_request_start/);
});

test("room membership and host operations remain transactional server functions", () => {
  for (const fn of ["ua_quest_party_create", "ua_quest_party_join", "ua_quest_party_decide", "ua_quest_party_start", "ua_quest_party_leave"]) {
    assert.match(migration, new RegExp("function public\\." + fn));
  }
  assert.match(capacityMigration, /grant execute on function public\.ua_quest_party_create/);
  assert.match(capacityMigration, /grant execute on function public\.ua_quest_party_start/);
  assert.match(migration, /ua_is_quest_party_member/);
});

test("party start requires unanimous current-lobby consent after minimum, or auto-starts at capacity", () => {
  assert.match(lobby, /start_requested_at/);
  assert.match(consensusMigration, /ua_quest_party_request_start/);
  assert.match(consensusMigration, /v_votes=v_count/);
  assert.match(consensusMigration, /v_count >= v_room\.capacity/);
  assert.match(consensusMigration, /set start_requested_at=null/);
});

test("party notices never offer Return to Lobby, including failed actions", () => {
  const partySubmit = main.slice(main.indexOf('if (form.id === "quest-party-create-form"'), main.indexOf('if (form.id === "quest-sidequest-form")'));
  assert.match(partySubmit, /catch \(error\)[\s\S]*noticeHomeAction = false/);
  const partyAction = main.slice(main.indexOf('if (target.dataset.questPartyAction)'), main.indexOf('if (target.dataset.contextTab)'));
  assert.match(partyAction, /noticeHomeAction = false/);
  assert.match(partyAction, /\.catch\(error =>[\s\S]*noticeHomeAction = false/);
});

test("a player may host one custom party and also join an Auto Start Room", () => {
  assert.match(lobby, /const hostedRoom=rooms\.find/);
  assert.match(multiRoomMigration, /r\.host_id=auth\.uid\(\) and r\.room_type='custom'/);
  assert.match(multiRoomMigration, /ua_quest_party_capacity\(p_quest_id\)/);
  assert.doesNotMatch(multiRoomMigration, /You already have an active room for this Quest/);
});

test("optional locations are exposed only on custom parties and Auto Start Rooms explain their neutral status",()=>{
  assert.match(lobby,/PARTY LOCATION/);
  assert.match(lobby,/quest-party-location-form-/);
  assert.match(lobby,/ua_quest_party_set_location/);
  assert.match(lobby,/LOCATION INDEPENDENT/);
  assert.match(lobby,/Players can coordinate together/);
  assert.match(lobby,/p_location_city/);
  assert.match(main,/renderLocationFields/);
  assert.match(main,/profile-location-field/);
});

test("party rosters and join requests use each player profile image with an initials fallback",()=>{
  assert.match(lobby,/getPlayerAssetUrl/);
  assert.match(lobby,/select\("id,display_name,avatar_path"\)/);
  assert.match(lobby,/state\.avatars=Object\.fromEntries/);
  assert.match(lobby,/renderPartyAvatar\(s!,member\.player_id,playerName\)/);
  assert.match(lobby,/renderPartyAvatar\(s!,m\.player_id/);
  assert.match(lobby,/quest-party-avatar-open/);
});

test("party chat is one central Quest lobby conversation, never a party recipient selector",()=>{
  assert.match(lobby,/ua_quest_party_messages/);
  assert.match(lobby,/quest-party-chat-form/);
  assert.match(lobby,/PARTY LOBBY CHAT/);
  assert.match(lobby,/ONE SHARED GATHERING SPACE/);
  assert.match(lobby,/submitQuestPartyChatForm/);
  assert.match(main,/submitQuestPartyChatForm/);
  assert.match(chatMigration,/supabase_realtime/);
  assert.match(lobby,/\.eq\("quest_id",questId\)\.is\("room_id",null\)/);
  assert.match(lobby,/insert\(\{room_id:null,quest_id:questId,sender_id:data\.user\.id,body\}\)/);
  assert.doesNotMatch(lobby,/SEND TO|name="room_id"|new FormData\(form\)\.get\("room_id"\)|roomName/);
  assert.match(centralChatMigration,/alter column room_id drop not null/);
  assert.match(centralChatMigration,/room_id is null/);
  assert.match(centralChatMigration,/q\.status = 'published'/);
  assert.match(centralChatMigration,/Players can post in central Quest party lobby chat/);
});

test("party module uses one centralized chat and collapsible custom party list",()=>{
  const renderedLobby=lobby.slice(lobby.indexOf("export function renderQuestPartyLobby"),lobby.indexOf("export async function handleQuestPartyAction"));
  assert.equal((renderedLobby.match(/renderCentralPartyChat\(s,questId\)/g)||[]).length,1);
  assert.doesNotMatch(renderedLobby,/chatHtml|quest-party-chat-form/);
  assert.match(lobby,/function renderCentralPartyChat/);
  assert.doesNotMatch(lobby,/name="room_id"|new FormData\(form\)\.get\("room_id"\)/);
  assert.match(renderedLobby,/<details class="quest-party-section quest-party-custom-section quest-party-custom-list">/);
  assert.doesNotMatch(renderedLobby,/<details[^>]*open/);
});
test("party console layout prevents narrow-screen clipping and text overflow",()=>{
  assert.match(css,/\.quest-party-console-content\{overflow:visible/);
  assert.match(css,/\.quest-party-room-head\{align-items:flex-start;flex-wrap:wrap/);
  assert.match(css,/overflow-wrap:anywhere/);
  assert.match(css,/\.quest-party-chat-compose input\{width:100%;min-width:0/);
});
test("Quest workspace copy describes the page or removes generic filler",()=>{
  assert.match(pageBuilder,/: "Explore Quests"/);
  assert.match(pageBuilder,/Browse published Quests and open one/);
  assert.doesNotMatch(pageBuilder,/What do you want to bring into the world/);
  assert.doesNotMatch(pageBuilder,/All five modules are included on every Quest page/);
});

test("central party lobby chat supports targeted mentions and actionable notification navigation", () => {
  const mentionMigration = readFileSync(new URL("supabase/migrations/202612170010_party_lobby_mentions_and_notification_sources.sql", root), "utf8");
  assert.match(mentionMigration, /regexp_matches/);
  assert.match(mentionMigration, /party_lobby_mention/);
  assert.match(mentionMigration, /new\.quest_id/);
  assert.match(mentionMigration, /new\.id/);
  assert.match(mentionMigration, /p\.id <> new\.sender_id/);
  assert.match(mentionMigration, /platform_notifications/);
  assert.match(lobby, /Use @handle to notify a player/);
  assert.match(main, /notificationSourceActionMarkup/);
  assert.match(main, /data-notification-quest/);
  assert.match(main, /data-notification-href/);
  assert.match(main, /handleQuestPageAction\("open", questEntry\)/);
});

test("party lobby chat composer keeps a usable input separate from its helper text",()=>{
  assert.match(lobby,/class="quest-party-chat-compose"><input name="body" type="text"[^>]*placeholder="Write a message…"/);
  assert.match(lobby,/<small class="quest-party-chat-hint">Use @handle to notify a player\.<\/small><\/form>/);
  assert.match(css,/\.quest-party-chat-compose input\{[\s\S]*?flex:1 1 0%/);
});
test("Quest party console follows the shared Lobby instrument treatment",()=>{
  assert.match(pageBuilderCss,/Quest instruments share the Lobby's restrained bezel/);
  assert.match(pageBuilderCss,/\.quest-page \.quest-party-console-content/);
});
