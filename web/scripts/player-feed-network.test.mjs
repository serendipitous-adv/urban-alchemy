import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
const service = await readFile(new URL("../src/services/playerProfiles.ts", import.meta.url), "utf8");
const guide = await readFile(new URL("../src/services/playerGuide.ts", import.meta.url), "utf8");

test("Players navigation replaces Following with Feed", () => {
  assert.match(main, /const primaryTabs = owner \? \["Profile", "Feed"\] : \[\]/);
  assert.match(main, /if \(selectedTab === "Feed"\) return renderPlayerFeed\(\)/);
  assert.doesNotMatch(main, /const primaryTabs = owner \? \["Profile", "Following", "Followers"\]/);
});

test("the private Followers HUD appears on the owner's profile and links to profiles", () => {
  assert.match(main, /renderFollowersHud\(\)/);
  assert.match(main, /data-player-profile=.*person\.id/);
  assert.match(main, /YOUR NETWORK \/ FOLLOWERS/);
});

test("the feed reads chronological posts from the followed player IDs", () => {
  assert.match(service, /export async function listPlayerFeed\(authorIds: string\[\]\)/);
  assert.match(service, /\.in\("author_id", uniqueIds\)/);
  assert.match(service, /\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(main, /listPlayerFeed\(playerAssociations\.following\.map\(person => person\.id\)\)/);
});

test("the Player Guide describes the new Feed and Followers HUD", () => {
  assert.match(guide, /Followers HUD is private to you/);
  assert.match(guide, /Feed shows recent updates from players you follow/);
});

test("reacting to a post in Feed refreshes feed counts instead of profile updates", () => {
  assert.match(main, /if \(activeModule === "player" && selectedTab === "Feed"\) \{[\s\S]*?playerFeed = await listPlayerFeed\(playerAssociations\.following\.map\(person => person\.id\)\);[\s\S]*?\} else \{\s*playerUpdates = await listPlayerUpdates/);
});
 
test("the Player Guide covers current quest participation and progression", () => {
  assert.match(guide, /reusable activity page/);
  assert.match(guide, /Party Lobby is the shared waiting-room conversation/);
  assert.match(guide, /Side Quests appear as a simple list/);
  assert.match(guide, /Achievements, XP & Hall of Fame/);
  assert.match(guide, /Report a Problem/);
  assert.match(guide, /playerGuide.css/);
});
