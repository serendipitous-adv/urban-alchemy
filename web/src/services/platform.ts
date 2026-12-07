import { isSupabaseConfigured, requireSupabase } from "../lib/supabase";
import { ensureGuestSession } from "./auth";
import { getMyProfile, type PlayerProfile } from "./profiles";

export type PlatformBootstrap = {
  status: "LOCAL PREVIEW" | "ONLINE" | "DATABASE SETUP REQUIRED" | "AUTH SETUP REQUIRED";
  profile: PlayerProfile | null;
  playerId: string | null;
  identityKind: "GUEST PLAYER" | "EMAIL-LINKED PLAYER" | null;
  email: string | null;
};

export async function initializePlatform(): Promise<PlatformBootstrap> {
  if (!isSupabaseConfigured) {
    return { status: "LOCAL PREVIEW", profile: null, playerId: null, identityKind: null, email: null };
  }

  try {
    await ensureGuestSession();

    // Read the authoritative user from Supabase rather than relying on the
    // session snapshot returned before profile loading. Linking an email can
    // change the user's identity status while an earlier snapshot is stale.
    const { data: { user }, error: userError } = await requireSupabase().auth.getUser();
    if (userError) throw userError;
    if (!user) throw new Error("Supabase did not return a signed-in player.");

    try {
      const profile = await getMyProfile();
      return {
        status: "ONLINE",
        profile,
        playerId: user.id,
        identityKind: user.is_anonymous ? "GUEST PLAYER" : "EMAIL-LINKED PLAYER",
        email: user.email ?? null,
      };
    } catch (error) {
      console.error("Urban Alchemy profile setup:", error);
      return { status: "DATABASE SETUP REQUIRED", profile: null, playerId: user.id, identityKind: null, email: user.email ?? null };
    }
  } catch (error) {
    console.error("Urban Alchemy authentication setup:", error);
    return { status: "AUTH SETUP REQUIRED", profile: null, playerId: null, identityKind: null, email: null };
  }
}
