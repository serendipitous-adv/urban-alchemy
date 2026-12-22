import type { Session } from "@supabase/supabase-js";
import { requireSupabase } from "../lib/supabase";

export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } = await requireSupabase().auth.getSession();
  if (error) throw error;
  return data.session;
}

/** Start a durable guest session without asking the player to register. */
export async function ensureGuestSession(): Promise<Session> {
  const client = requireSupabase();
  const existing = await getCurrentSession();
  if (existing) return existing;

  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  if (!data.session) throw new Error("Supabase did not return a guest session.");
  return data.session;
}

async function sendEmailUpdate(email: string, allowAnonymous: boolean): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address.");
  }

  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");
  if (allowAnonymous && !user.is_anonymous) {
    throw new Error("This player already has a permanent identity.");
  }
  if (!allowAnonymous && user.is_anonymous) {
    throw new Error("Guest players should use the sign-up option to link an email.");
  }
  if (user.email?.toLowerCase() === normalizedEmail) {
    throw new Error("That is already your current email address.");
  }

  const redirectTo = authRedirectUrl();
  const { error } = await client.auth.updateUser(
    { email: normalizedEmail },
    { emailRedirectTo: redirectTo },
  );
  if (error) throw error;
  return normalizedEmail;
}

/** Link a verified email to a guest identity without changing its player ID. */
export async function requestEmailChangeConfirmation(email: string): Promise<string> {
  return sendEmailUpdate(email, true);
}

/** Request a verified email change for an existing permanent player identity. */
export async function requestAccountEmailUpdate(email: string): Promise<string> {
  return sendEmailUpdate(email, false);
}


export type PlayerSession = {
  session_id: string;
  created_at: string;
  last_active_at: string;
  user_agent: string | null;
  is_current: boolean;
};

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error("Enter a valid email address.");
  }
  return normalized;
}

/**
 * Build one canonical auth return URL for sign-in, guest conversion, and
 * email changes. Preserve a pending guild invite across the email round-trip.
 */
function authRedirectUrl(): string {
  const redirectUrl = new URL(`${window.location.origin}${import.meta.env.BASE_URL}`);
  const guildInvite = new URLSearchParams(window.location.search).get("guild_invite");
  if (guildInvite) redirectUrl.searchParams.set("guild_invite", guildInvite);
  return redirectUrl.toString();
}

/** Send a sign-in magic link without creating a new account for unknown emails. */
export async function requestLoginLink(email: string): Promise<string> {
  const normalizedEmail = normalizeEmail(email);
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: authRedirectUrl(),
    },
  });
  if (error) throw error;
  return normalizedEmail;
}

/** Sign out only this browser/device; other device sessions remain active. */
export async function signOutCurrentSession(): Promise<void> {
  const { error } = await requireSupabase().auth.signOut({ scope: "local" });
  if (error) throw error;
}

/** Revoke refresh sessions on every other device while keeping this session. */
export async function signOutOtherSessions(): Promise<void> {
  const { error } = await requireSupabase().auth.signOut({ scope: "others" });
  if (error) throw error;
}

/** Read the caller's session inventory through the narrowly scoped SQL function. */
export async function listMySessions(): Promise<PlayerSession[]> {
  const { data, error } = await requireSupabase().rpc("ua_list_my_auth_sessions");
  if (error) throw error;
  return (data ?? []) as PlayerSession[];
}

/** Revoke one of the caller's other-device sessions by its opaque session ID. */
export async function revokeMySession(sessionId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    throw new Error("Choose a valid device session.");
  }
  const { data, error } = await requireSupabase().rpc("ua_revoke_my_auth_session", {
    p_session_id: sessionId,
  });
  if (error) throw error;
  return Boolean(data);
}
