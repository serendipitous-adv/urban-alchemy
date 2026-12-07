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

  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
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
