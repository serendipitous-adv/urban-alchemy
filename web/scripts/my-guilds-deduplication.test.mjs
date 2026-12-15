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
