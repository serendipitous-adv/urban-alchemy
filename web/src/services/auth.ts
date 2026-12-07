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

/** Send an email-change OTP to upgrade the current guest identity without losing its player ID. */
export async function requestEmailChangeOtp(email: string): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Enter a valid email address.");
  }

  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");
  if (!user.is_anonymous) throw new Error("This player already has a permanent identity.");

  const { error } = await client.auth.updateUser({ email: normalizedEmail });
  if (error) throw error;
  return normalizedEmail;
}

/** Verify the email-change OTP. The existing guest player ID and profile are retained. */
export async function verifyEmailChangeOtp(email: string, token: string): Promise<Session> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedToken = token.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalizedToken)) {
    throw new Error("Enter the six-digit code from your email.");
  }

  const { data, error } = await requireSupabase().auth.verifyOtp({
    email: normalizedEmail,
    token: normalizedToken,
    type: "email_change",
  });
  if (error) throw error;
  if (!data.session) throw new Error("Verification succeeded, but no player session was returned.");
  return data.session;
}
