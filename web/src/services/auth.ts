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

/** Upgrade a guest identity by attaching and verifying an email address. */
export async function attachEmailToCurrentPlayer(email: string): Promise<void> {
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
}
