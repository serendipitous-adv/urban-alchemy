import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/services/guilds.ts", import.meta.url), "utf8");

test("My Guilds query is scoped to the authenticated player", () => {
  assert.match(source, /from\("guild_memberships"\)[\s\S]{0,180}\.eq\("user_id",\s*currentUserId\)[\s\S]{0,80}\.eq\("status",\s*"active"\)/);
});

test("My Guilds renders each Guild at most once by stable Guild id", () => {
  assert.match(source, /const uniqueGuilds = new Map<string, GuildRow>\(\)/);
  assert.match(source, /guild\?\.id && !uniqueGuilds\.has\(guild\.id\)/);
  assert.match(source, /myGuilds = \[\.\.\.uniqueGuilds\.values\(\)\]/);
});

test("My Guilds clears when no authenticated player is present", () => {
  assert.match(source, /\} else \{\s*myGuilds = \[\];\s*\}/);
});


test("Explore excludes Guilds where the authenticated player is already an active member", () => {
  assert.match(source, /const publicGuilds = \(publicRows \|\| \[\]\) as GuildRow\[\]/);
  assert.match(source, /guilds = publicGuilds\.filter\(guild => guildMembershipStatuses\[guild\.id\] !== "active"\)/);
  assert.ok(source.indexOf("guildMembershipStatuses = Object.fromEntries") < source.indexOf("guilds = publicGuilds.filter"));
});

test("Explore keeps pending requests discoverable instead of treating them as memberships", () => {
  assert.match(source, /guildMembershipStatuses\[guild\.id\] !== "active"/);
});


test("Explore empty state tells players there is nothing new and to check back later", () => {
  const explore = source.slice(source.indexOf('GUILDS / EXPLORE'));
  assert.match(explore, /Nothing new to see here\./);
  assert.match(explore, /Check back later as new Guilds appear\./);
});
