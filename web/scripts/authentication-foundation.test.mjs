import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const auth = await readFile(new URL("../src/services/auth.ts", import.meta.url), "utf8");
const main = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
const sessionMigration = await readFile(new URL("../supabase/migrations/202612220001_revoke_my_auth_session.sql", import.meta.url), "utf8");

test("sign-in links never silently create a second account", () => {
  assert.match(auth, /signInWithOtp\([\s\S]*?shouldCreateUser:\s*false/);
});

test("all auth email flows share the canonical redirect and preserve guild invites", () => {
  assert.match(auth, /function authRedirectUrl\(\): string/);
  assert.match(auth, /get\("guild_invite"\)/);
  assert.match(auth, /emailRedirectTo:\s*authRedirectUrl\(\)/);
  assert.match(auth, /const redirectTo = authRedirectUrl\(\)/);
});

test("guest conversion and permanent email changes remain separate operations", () => {
  assert.match(auth, /requestEmailChangeConfirmation[\s\S]*?sendEmailUpdate\(email, true\)/);
  assert.match(auth, /requestAccountEmailUpdate[\s\S]*?sendEmailUpdate\(email, false\)/);
});

test("local sign-out and other-device revocation remain distinct", () => {
  assert.match(auth, /signOut\(\{ scope: "local" \}\)/);
  assert.match(auth, /signOut\(\{ scope: "others" \}\)/);
});

test("auth state changes refresh the active player after cross-tab sign-out", () => {
  assert.match(main, /event === "SIGNED_OUT"/);
  assert.match(main, /let localSignOutInProgress = false/);
  assert.match(main, /if \(!localSignOutInProgress && identityKind !== "GUEST PLAYER"\) void applyPlatformState\(\)/);
});

test("guest account switching warns that identities are not merged", () => {
  assert.match(main, /This does not merge guest progress/);
  assert.match(main, /To keep this guest player's progress, use Sign Up instead/);
});

test("device management keeps its explicit all-other-devices action", () => {
  assert.match(main, /SIGN OUT ALL OTHER DEVICES/);
  assert.match(main, /await signOutOtherSessions\(\)/);
});

test("per-device revocation is limited to the caller and excludes the current session", () => {
  assert.match(auth, /ua_revoke_my_auth_session/);
  assert.match(sessionMigration, /security definer/i);
  assert.match(sessionMigration, /s\.user_id = auth\.uid\(\)/);
  assert.match(sessionMigration, /p_session_id = current_session_id/);
  assert.match(sessionMigration, /grant execute on function public\.ua_revoke_my_auth_session\(uuid\) to authenticated/i);
  assert.match(main, /data-action='revoke-session'/);
});
