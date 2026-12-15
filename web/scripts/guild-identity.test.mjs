import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/services/platform.ts", import.meta.url), "utf8");

test("protected player identity requires a confirmed email, not only a non-anonymous session", () => {
  assert.match(source, /!user\.is_anonymous\s*&&\s*Boolean\(user\.email_confirmed_at\)/);
  assert.match(source, /identityKind\s*=\s*isVerifiedEmailPlayer\s*\?\s*"EMAIL-LINKED PLAYER"\s*:\s*"GUEST PLAYER"/);
  assert.match(source, /ua_is_verified_player\(\)/);
});
