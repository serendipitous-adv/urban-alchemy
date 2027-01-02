import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const presence = await readFile(new URL("src/services/onlinePresence.ts", root), "utf8");
const main = await readFile(new URL("src/main.ts", root), "utf8");
const party = await readFile(new URL("src/quests/party-lobby.ts", root), "utf8");
const styles = await readFile(new URL("src/styles.css", root), "utf8");

test("online state is driven by Supabase Realtime presence and removed on disconnect", () => {
  assert.match(presence, /client\.channel\("ua:player-presence:v1"/);
  assert.match(presence, /channel\.track\(\{ user_id: playerId, online: true \}\)/);
  assert.match(presence, /presenceState/);
  assert.match(presence, /event: "leave"/);
  assert.match(presence, /removeChannel/);
});

test("player directory and party avatars expose live presence markers", () => {
  assert.match(main, /data-player-presence data-player-id=/);
  assert.match(main, /startPlayerPresence\(playerId\)/);
  assert.match(main, /ua:online-players-updated/);
  assert.match(main, /class="ua-player-presence" data-player-presence data-player-id=/);
  assert.match(main, /getOnlinePlayerIds\(\)\.has\(playerId\)/);
  assert.match(party, /getOnlinePlayerIds\(\)\.has\(playerId\)/);
  assert.match(party, /class="ua-online-dot"/);
});

test("online marker uses a soft blue glow and respects reduced motion", () => {
  assert.match(styles, /\.ua-online-dot/);
  assert.match(styles, /#83caff/i);
  assert.match(styles, /prefers-reduced-motion:reduce/);
});
