import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const guilds = readFileSync(new URL("../src/services/guilds.ts", import.meta.url), "utf8");
const questPages = readFileSync(new URL("../src/quests/page-builder.ts", import.meta.url), "utf8");
const experiences = readFileSync(new URL("../src/quests/quest-experiences.ts", import.meta.url), "utf8");
const parties = readFileSync(new URL("../src/quests/party-lobby.ts", import.meta.url), "utf8");

test("external Supabase sign-outs trigger a clean player-session bootstrap", () => {
  assert.match(main, /if \(event === "SIGNED_OUT"\)[\s\S]*?rebootstrapAfterAuthTransition\(\)/);
  assert.match(main, /async function rebootstrapAfterAuthTransition\(\): Promise<void>/);
  assert.match(main, /await clearPlayerScopedState\(\);\s*await applyPlatformState\(\);/);
});

test("auth transitions remove all player-scoped realtime channels and typing presence", () => {
  assert.match(main, /stopMessengerTypingPresence\(\);\s*const channels = \[[\s\S]*?groupRealtimeChannel,[\s\S]*?forumRealtimeChannel/);
  assert.match(main, /groupRealtimeChannel = null;\s*forumRealtimeChannel = null;/);
});

test("player identity changes clear cached private profile, communications, and progression state", () => {
  for (const field of [
    "playerAssociations = null",
    "playerFeed = []",
    "playerSessions = []",
    "directMessages = []",
    "groupMessages = []",
    "communicationsPosts = []",
    "notificationFeed = []",
    "playerAchievementSnapshot = null",
    "activeAwardPrompt = null",
  ]) assert.ok(main.includes(field), `Missing reset: ${field}`);
});

test("guild account transitions clear cached memberships and selected private guild data", () => {
  assert.match(guilds, /export function resetGuildPlayerState\(\): void/);
  assert.match(guilds, /currentUserId = "";\s*myGuilds = \[\];\s*guildMembershipStatuses = \{\};/);
  assert.match(main, /resetGuildPlayerState\(\)/);
});

test("manual sign-out suppresses duplicate SIGNED_OUT handling while the guest session is restored", () => {
  assert.match(main, /localSignOutInProgress = true;\s*authTransitionInFlight = true;/);
  assert.match(main, /if \(localSignOutInProgress \|\| authTransitionInFlight\) return;/);
});

test("in-flight private reads cannot repopulate the prior player's state after a transition", () => {
  assert.match(main, /let playerStateGeneration = 0/);
  assert.match(main, /playerStateGeneration\+\+;\s*const realtimeCleanup = clearPlayerRealtime\(\)/);
  assert.match(main, /generation !== playerStateGeneration \|\| requestedPlayerId !== playerId/);
  assert.match(main, /if \(generation === playerStateGeneration\) notificationSyncInFlight = false/);
});

test("in-flight guild directory and detail reads are invalidated on identity changes", () => {
  assert.match(guilds, /let guildSessionGeneration = 0/);
  assert.match(guilds, /if \(generation !== guildSessionGeneration\) return/);
  assert.match(guilds, /guildSessionGeneration\+\+;\s*currentUserId = ""/);
});

test("private quest drafts, suggestions, and experience history are reset between player identities", () => {
  assert.match(questPages, /export function resetQuestPlayerState\(\): void/);
  assert.match(questPages, /questSessionGeneration\+\+;[\s\S]*?pages = \[\];[\s\S]*?currentUserId = ""/);
  assert.match(experiences, /export function resetQuestExperienceState\(\):void\{states\.clear\(\);\}/);
  assert.match(main, /resetQuestPlayerState\(\);\s*resetQuestExperienceState\(\);/);
});

test("party lobby caches and realtime channels are cleared on account changes", () => {
  assert.match(parties, /export function resetQuestPartyPlayerState\(\):void/);
  assert.match(parties, /partySessionGeneration\+\+;\s*states\.clear\(\)/);
  assert.match(parties, /chatChannels\.clear\(\)/);
  assert.match(main, /resetQuestPartyPlayerState\(\)/);
});
