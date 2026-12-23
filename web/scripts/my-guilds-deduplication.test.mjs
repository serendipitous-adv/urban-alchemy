import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/services/guilds.ts", import.meta.url), "utf8");

test("My Guilds query is scoped to the authenticated player", () => {
  assert.match(source, /from\("guild_memberships"\)[\s\S]{0,220}\.eq\("user_id",\s*nextCurrentUserId\)[\s\S]{0,80}\.eq\("status",\s*"active"\)/);
});

test("My Guilds renders each Guild at most once by stable Guild id", () => {
  assert.match(source, /const uniqueGuilds = new Map<string, GuildRow>\(\)/);
  assert.match(source, /guild\?\.id && !uniqueGuilds\.has\(guild\.id\)/);
  assert.match(source, /nextMyGuilds = \[\.\.\.uniqueGuilds\.values\(\)\]/);
  assert.match(source, /myGuilds = nextMyGuilds/);
});

test("My Guilds clears when no authenticated player is present", () => {
  assert.match(source, /let nextMyGuilds: GuildRow\[\] = \[\]/);
  assert.match(source, /if \(generation !== guildSessionGeneration\) return;[\s\S]{0,120}myGuilds = nextMyGuilds/);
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


test("My Guilds labels created Guilds separately from joined Guilds", () => {
  assert.match(source, /function guildCard\(g: GuildRow, relationship: "created" \| "member" \| "explore"/);
  assert.match(source, /guildCard\(g, g\.owner_id === currentUserId \? "created" : "member"\)/);
  assert.match(source, /CREATED BY YOU/);
  assert.match(source, /"MEMBER"/);
});

test("Created and joined Guild labels have distinct visual treatments", async () => {
  const css = await readFile(new URL("../src/services/guilds.css", import.meta.url), "utf8");
  assert.match(css, /\.guild-card-role-created/);
  assert.match(css, /\.guild-card-role-member/);
});
