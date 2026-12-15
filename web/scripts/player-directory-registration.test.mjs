import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const service = await readFile(new URL("../src/services/playerProfiles.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/202612150003_registered_player_directory.sql", import.meta.url), "utf8");

test("Players / Explore only queries profiles for verified email-linked players", () => {
  assert.match(service, /rpc\("ua_is_verified_player"\)/);
  assert.match(service, /if \(!isVerifiedPlayer\) return \[\]/);
  assert.match(service, /from\("profiles"\)/);
});

test("database profile visibility excludes guests and anonymous visitors", () => {
  assert.match(migration, /u\.email is not null/);
  assert.match(migration, /u\.email_confirmed_at is not null/);
  assert.match(migration, /coalesce\(u\.is_anonymous, false\) = false/);
  assert.match(migration, /id = auth\.uid\(\)[\s\S]*public\.ua_is_verified_player\(\)[\s\S]*public\.ua_is_registered_player\(id\)/);
  assert.match(migration, /revoke select on public\.profiles from anon/i);
});
