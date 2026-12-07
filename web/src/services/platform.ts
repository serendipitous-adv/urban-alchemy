import { isSupabaseConfigured } from "../lib/supabase";
import { ensureGuestSession } from "./auth";
import { getMyProfile, type PlayerProfile } from "./profiles";

export type PlatformBootstrap = {
  status: "LOCAL PREVIEW" | "ONLINE" | "DATABASE SETUP REQUIRED" | "AUTH SETUP REQUIRED";
  profile: PlayerProfile | null;
  playerId: string | null;
  identityKind: "GUEST PLAYER" | "EMAIL-LINKED PLAYER" | null;
};

export async function initializePlatform(): Promise<PlatformBootstrap> {
  if (!isSupabaseConfigured) {
    return { status: "LOCAL PREVIEW", profile: null, playerId: null, identityKind: null };
  }

  let session;
  try {
    session = await ensureGuestSession();
  } catch (error) {
    console.error("Urban Alchemy authentication setup:", error);
    return { status: "AUTH SETUP REQUIRED", profile: null, playerId: null, identityKind: null };
  }

  try {
    const profile = await getMyProfile();
    return {
      status: "ONLINE",
      profile,
      playerId: session.user.id,
      identityKind: session.user.is_anonymous ? "GUEST PLAYER" : "EMAIL-LINKED PLAYER",
    };
  } catch (error) {
    console.error("Urban Alchemy profile setup:", error);
    return { status: "DATABASE SETUP REQUIRED", profile: null, playerId: session.user.id, identityKind: null };
  }
}
