import { isSupabaseConfigured } from "../lib/supabase";
import { ensureGuestSession } from "./auth";
import { getMyProfile, type PlayerProfile } from "./profiles";

export type PlatformBootstrap = {
  status: "LOCAL PREVIEW" | "ONLINE" | "DATABASE SETUP REQUIRED" | "AUTH SETUP REQUIRED";
  profile: PlayerProfile | null;
};

export async function initializePlatform(): Promise<PlatformBootstrap> {
  if (!isSupabaseConfigured) {
    return { status: "LOCAL PREVIEW", profile: null };
  }

  try {
    await ensureGuestSession();
  } catch (error) {
    console.error("Urban Alchemy authentication setup:", error);
    return { status: "AUTH SETUP REQUIRED", profile: null };
  }

  try {
    const profile = await getMyProfile();
    return { status: "ONLINE", profile };
  } catch (error) {
    console.error("Urban Alchemy profile setup:", error);
    return { status: "DATABASE SETUP REQUIRED", profile: null };
  }
}
