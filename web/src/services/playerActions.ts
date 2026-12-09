import { requireSupabase } from "../lib/supabase";

function attr(value: string): string { return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char] || char)); }

export function renderPlayerActionTrigger(playerId: string, displayName: string, handle?: string | null, avatarPath?: string | null): string {
  const name = displayName || "Player";
  const label = handle ? name + " (@" + handle + ")" : name;
  const avatar = avatarPath ? requireSupabase().storage.from("player-assets").getPublicUrl(avatarPath).data.publicUrl : "";
  return `<button type="button" class="player-action-trigger" data-player-actions="${attr(playerId)}" data-player-name="${attr(name)}" data-player-handle="${attr(handle || "")}" data-player-avatar="${attr(avatar)}" aria-haspopup="menu" aria-label="Player actions for ${attr(label)}"><span class="player-action-trigger-avatar">${avatar ? `<img src="${attr(avatar)}" alt="">` : "◉"}</span><span class="player-action-name">${attr(name)}</span>${handle ? `<small class="player-action-handle-inline">@${attr(handle)}</small>` : ""}</button>`;
}

async function getCurrentPlayerId(): Promise<string> {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("Sign in to follow players.");
  return user.id;
}

export async function isFollowingPlayer(targetId: string): Promise<boolean> {
  const client = requireSupabase();
  const followerId = await getCurrentPlayerId();
  if (followerId === targetId) return false;
  const { data, error } = await client.from("player_follows")
    .select("followed_id").eq("follower_id", followerId).eq("followed_id", targetId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function followPlayer(targetId: string): Promise<void> {
  const client = requireSupabase();
  const followerId = await getCurrentPlayerId();
  if (followerId === targetId) throw new Error("You cannot follow yourself.");
  const { error } = await client.from("player_follows").upsert(
    { follower_id: followerId, followed_id: targetId },
    { onConflict: "follower_id,followed_id", ignoreDuplicates: true }
  );
  if (error) throw error;
}

export async function unfollowPlayer(targetId: string): Promise<void> {
  const client = requireSupabase();
  const followerId = await getCurrentPlayerId();
  const { error } = await client.from("player_follows").delete()
    .eq("follower_id", followerId).eq("followed_id", targetId);
  if (error) throw error;
}


/** A profile in the signed-in player's private association lists. */
export type PlayerAssociation = {
  id: string;
  handle: string | null;
  display_name: string;
  avatar_path: string | null;
  followed_at: string;
};

/** Incoming follows are private to the profile owner. */
export async function listMyPlayerFollowers(): Promise<PlayerAssociation[]> {
  const { error: authError } = await requireSupabase().auth.getUser();
  if (authError) throw authError;
  const { data, error } = await requireSupabase().rpc("ua_list_my_player_followers");
  if (error) throw error;
  return (data ?? []) as PlayerAssociation[];
}

/** Outgoing follows are private to the signed-in player. */
export async function listMyPlayerFollowing(): Promise<PlayerAssociation[]> {
  const { error: authError } = await requireSupabase().auth.getUser();
  if (authError) throw authError;
  const { data, error } = await requireSupabase().rpc("ua_list_my_player_following");
  if (error) throw error;
  return (data ?? []) as PlayerAssociation[];
}
