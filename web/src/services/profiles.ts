import { requireSupabase } from "../lib/supabase";

export type PlayerProfile = {
  id: string;
  handle: string | null;
  display_name: string;
  avatar_path: string | null;
  cover_path: string | null;
  bio: string;
  location_city: string | null;
  location_state: string | null;
  created_at: string;
  updated_at: string;
};

export async function getMyProfile(): Promise<PlayerProfile> {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const { data, error } = await client
    .from("profiles") as any
    .select("id, handle, display_name, avatar_path, cover_path, bio, location_city, location_state, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (data) return data as PlayerProfile;

  const { data: created, error: createError } = await client
    .from("profiles") as any
    .insert({ id: user.id, display_name: "Player" })
    .select("id, handle, display_name, avatar_path, cover_path, bio, location_city, location_state, created_at, updated_at")
    .single();

  if (createError) throw createError;
  return created as PlayerProfile;
}

export async function updateMyProfile(
  changes: Partial<Pick<PlayerProfile, "handle" | "display_name" | "avatar_path" | "cover_path" | "bio" | "location_city" | "location_state">>,
): Promise<PlayerProfile> {
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const { data, error } = await client
    .from("profiles") as any
    .update(changes)
    .eq("id", user.id)
    .select("id, handle, display_name, avatar_path, cover_path, bio, location_city, location_state, created_at, updated_at")
    .single();

  if (error?.code === "23505") {
    throw new Error("That handle is already in use. Choose another one.");
  }
  if (error) throw error;
  return data as PlayerProfile;
}
