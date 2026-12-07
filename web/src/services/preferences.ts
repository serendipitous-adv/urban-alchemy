import { requireSupabase } from "../lib/supabase";
import type { JsonObject } from "../lib/database.types";

export type PlayerPreferences = JsonObject;

export async function getMyPreferences(): Promise<PlayerPreferences> {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const { data, error } = await client
    .from("user_preferences")
    .select("preferences")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw error;
  return (data?.preferences ?? {}) as PlayerPreferences;
}

export async function saveMyPreferences(
  preferences: PlayerPreferences,
): Promise<PlayerPreferences> {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const { data, error } = await client
    .from("user_preferences")
    .upsert({ user_id: user.id, preferences }, { onConflict: "user_id" })
    .select("preferences")
    .single();

  if (error) throw error;
  return data.preferences as PlayerPreferences;
}
