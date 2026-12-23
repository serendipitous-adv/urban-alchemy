import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const realtime = readFileSync(new URL("../src/services/realtime.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

test("notification realtime is filtered to the signed-in recipient", () => {
  assert.match(realtime, /table:\s*"platform_notifications"[\s\S]*?filter:\s*`user_id=eq\.\$\{userId\}`/);
  assert.match(realtime, /if \(!userId\) throw new Error\("A signed-in player is required for notification updates\."\)/);
  assert.match(main, /subscribeToMyNotifications\(playerId,/);
});

test("direct-message realtime only streams messages addressed to the signed-in player", () => {
  assert.match(realtime, /table:\s*"direct_messages",\s*filter:\s*`recipient_id=eq\.\$\{userId\}`/);
  assert.ok(realtime.includes("channel(`direct-messages-${userId}`)"));
  assert.match(main, /subscribeToDirectMessages\((?:playerId|requestedPlayerId),/);
});

test("player-scoped realtime channels are removed when the active identity changes", () => {
  assert.match(main, /async function clearPlayerRealtime\(\): Promise<void>/);
  assert.match(main, /await clearPlayerRealtime\(\)/);
  assert.match(main, /unsubscribeFromChannel\(channel\)/);
});
