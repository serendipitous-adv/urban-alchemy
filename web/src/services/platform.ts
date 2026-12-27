import { isSupabaseConfigured, requireSupabase } from "../lib/supabase";
import { ensureGuestSession, getMyAccountLifecycle } from "./auth";
import { getMyProfile, type PlayerProfile } from "./profiles";

export type PlatformBootstrap = {
  status: "LOCAL PREVIEW" | "ONLINE" | "DATABASE SETUP REQUIRED" | "AUTH SETUP REQUIRED" | "ACCOUNT DEACTIVATED";
  profile: PlayerProfile | null;
  playerId: string | null;
  identityKind: "GUEST PLAYER" | "EMAIL-LINKED PLAYER" | null;
  email: string | null;
  canReactivate: boolean;
};

let guestHeartbeatTimer: number | null = null;

async function touchGuestSession(): Promise<void> {
  try {
    const { error } = await requireSupabase().rpc("ua_touch_guest_session");
    if (error) throw error;
  } catch (error) {
    // Keep the application usable during a staged deployment before the
    // cleanup migration has been applied.
    console.warn("Urban Alchemy guest-session heartbeat:", error);
  }
}

export async function initializePlatform(): Promise<PlatformBootstrap> {
  if (!isSupabaseConfigured) {
    return { status: "LOCAL PREVIEW", profile: null, playerId: null, identityKind: null, email: null, canReactivate: false };
  }

  try {
    await ensureGuestSession();

    // Read the authoritative user from Supabase rather than relying on the
    // session snapshot returned before profile loading. Linking an email can
    // change the user's identity status while an earlier snapshot is stale.
    const { data: { user }, error: userError } = await requireSupabase().auth.getUser();
    if (userError) throw userError;
    if (!user) throw new Error("Supabase did not return a signed-in player.");

    // A deactivated account retains its original Auth UUID and can only
    // re-enter the platform through the explicit recovery action.
    const lifecycle = await getMyAccountLifecycle();
    if (lifecycle.status === "deactivated") {
      return {
        status: "ACCOUNT DEACTIVATED",
        profile: null,
        playerId: user.id,
        identityKind: "EMAIL-LINKED PLAYER",
        email: user.email ?? null,
        canReactivate: lifecycle.can_reactivate,
      };
    }

    // Guild membership and other protected actions require a confirmed email,
    // not merely a non-anonymous Supabase account. Keep this classification
    // aligned with the database's ua_is_verified_player() check.
    const isVerifiedEmailPlayer = !user.is_anonymous && Boolean(user.email_confirmed_at);
    const identityKind = isVerifiedEmailPlayer ? "EMAIL-LINKED PLAYER" : "GUEST PLAYER";

    if (user.is_anonymous) {
      await touchGuestSession();
      if (guestHeartbeatTimer !== null) window.clearInterval(guestHeartbeatTimer);
      guestHeartbeatTimer = window.setInterval(() => { void touchGuestSession(); }, 10 * 60 * 1000);
    } else if (guestHeartbeatTimer !== null) {
      window.clearInterval(guestHeartbeatTimer);
      guestHeartbeatTimer = null;
    }

    try {
      const profile = await getMyProfile();
      return {
        status: "ONLINE",
        profile,
        playerId: user.id,
        identityKind,
        email: user.email ?? null,
        canReactivate: false,
      };
    } catch (error) {
      console.error("Urban Alchemy profile setup:", error);
      return { status: "DATABASE SETUP REQUIRED", profile: null, playerId: user.id, identityKind, email: user.email ?? null, canReactivate: false };
    }
  } catch (error) {
    console.error("Urban Alchemy authentication setup:", error);
    return { status: "AUTH SETUP REQUIRED", profile: null, playerId: null, identityKind: null, email: null, canReactivate: false };
  }
}
