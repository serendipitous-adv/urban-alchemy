import { requireSupabase } from "../lib/supabase";

export type PublicPlayerProfile = {
  id: string; handle: string | null; display_name: string; avatar_path: string | null;
  cover_path: string | null; bio: string; location_city: string | null; location_state: string | null; created_at: string; updated_at: string;
};
export type PlayerUpdate = {
  id: string; author_id: string; body: string; attachment_paths: string[];
  created_at: string; updated_at: string;
  thumbs_up_count: number; thumbs_down_count: number; my_reaction: "up" | "down" | null;
};

const BUCKET = "player-assets";
const MAX_BYTES = 10 * 1024 * 1024;

type ImagePreset = "avatar" | "cover" | "attachment";
const IMAGE_LIMITS: Record<ImagePreset, { maxDimension: number; quality: number }> = {
  avatar: { maxDimension: 512, quality: 0.84 },
  cover: { maxDimension: 1800, quality: 0.82 },
  attachment: { maxDimension: 1920, quality: 0.82 }
};

/** Resize and encode still images locally before uploading. Animated GIFs and
 * non-image attachments pass through unchanged. Browser failures fall back
 * to the original file so uploads remain available on older devices. */
export async function preparePlayerImage(file: File, preset: ImagePreset): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const limit = IMAGE_LIMITS[preset];
    const scale = Math.min(1, limit.maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    if (scale === 1 && file.type === "image/webp" && file.size <= 350 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) { bitmap.close(); return file; }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", limit.quality));
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\\.[^.]+$/, "") || "image";
    return new File([blob], baseName + ".webp", { type: "image/webp", lastModified: Date.now() });
  } catch {
    return file;
  }
}
const ALLOWED = new Set(["image/jpeg","image/png","image/webp","image/gif","application/pdf","text/plain"]);

/** Return only profiles belonging to confirmed, non-anonymous email accounts.
 * RLS independently enforces the same rule, so client-side checks are not the
 * security boundary. Guests simply see an empty Explore directory. */
export async function listDiscoverablePlayers(excludeId = ""): Promise<PublicPlayerProfile[]> {
  const client = requireSupabase() as any;
  const { data: isVerifiedPlayer, error: verificationError } = await client.rpc("ua_is_verified_player");
  if (verificationError) throw verificationError;
  if (!isVerifiedPlayer) return [];

  const { data, error } = await client.from("profiles")
    .select("id,handle,display_name,avatar_path,cover_path,bio,location_city,location_state,created_at,updated_at")
    .neq("id", excludeId || "00000000-0000-0000-0000-000000000000")
    .order("display_name", { ascending: true }).limit(100);
  if (error) throw error;
  return (data ?? []) as PublicPlayerProfile[];
}

export async function getPublicPlayerProfile(id: string): Promise<PublicPlayerProfile> {
  const { data, error } = await (requireSupabase() as any).from("profiles")
    .select("id,handle,display_name,avatar_path,cover_path,bio,location_city,location_state,created_at,updated_at").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This player profile is unavailable.");
  return data as PublicPlayerProfile;
}
export async function listPlayerUpdates(id: string): Promise<PlayerUpdate[]> {
  const { data, error } = await requireSupabase().from("player_posts")
    .select("id,author_id,body,attachment_paths,created_at,updated_at")
    .eq("author_id",id).order("created_at",{ascending:false}).limit(50);
  if (error) throw error;
  const posts = (data ?? []) as PlayerUpdate[];
  if (!posts.length) return posts;
  const { data: reactions, error: reactionsError } = await requireSupabase().rpc("ua_list_player_post_reactions", {
    p_post_ids: posts.map(post => post.id)
  });
  if (reactionsError) throw reactionsError;
  const byPost = new Map((reactions ?? []).map((row: { post_id: string; thumbs_up_count: number; thumbs_down_count: number; my_reaction: string | null }) => [row.post_id, row]));
  return posts.map(post => {
    const reaction = byPost.get(post.id);
    return { ...post, thumbs_up_count: Number(reaction?.thumbs_up_count ?? 0), thumbs_down_count: Number(reaction?.thumbs_down_count ?? 0), my_reaction: (reaction?.my_reaction === "up" || reaction?.my_reaction === "down" ? reaction.my_reaction : null) };
  });
}
export async function togglePlayerUpdateReaction(postId: string, reaction: "up" | "down"): Promise<void> {
  const { error } = await requireSupabase().rpc("ua_toggle_player_post_reaction", {
    p_post_id: postId,
    p_reaction: reaction
  });
  if (error) throw error;
}
export async function createPlayerUpdate(body: string, attachmentPaths: string[]): Promise<PlayerUpdate> {
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Sign in to publish an update.");
  if (user.is_anonymous || !user.email_confirmed_at) throw new Error("A verified email-linked player account is required to publish updates.");
  const clean = body.trim();
  if (!clean && !attachmentPaths.length) throw new Error("Write an update or attach a file.");
  if (clean.length > 5000 || attachmentPaths.length > 8) throw new Error("Update is over the allowed limits.");
  const { data, error } = await client.from("player_posts")
    .insert({author_id:user.id,body:clean,attachment_paths:attachmentPaths})
    .select("id,author_id,body,attachment_paths,created_at,updated_at").single();
  if (error) throw error;
  return data as PlayerUpdate;
}
export async function deletePlayerUpdate(id: string): Promise<void> {
  const { error } = await requireSupabase().from("player_posts").delete().eq("id",id);
  if (error) throw error;
}
export async function uploadPlayerAsset(file: File, folder: "avatar"|"cover"|"updates"): Promise<string> {
  if (!ALLOWED.has(file.type)) throw new Error("Use JPEG, PNG, WebP, GIF, PDF, or plain text files.");
  if (file.size > MAX_BYTES) throw new Error("Each file must be 10 MB or smaller.");
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Sign in to upload profile media.");
  if (user.is_anonymous || !user.email_confirmed_at) throw new Error("A verified email-linked player account is required to upload profile media.");
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g,"") : "bin";
  const path = user.id + "/" + folder + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await client.storage.from(BUCKET).upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
  if (error) throw error;
  return path;
}
export function getPlayerAssetUrl(path: string): string {
  return requireSupabase().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
export async function deletePlayerAssets(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const { error } = await requireSupabase().storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

export async function uploadPlayerAssets(
  requests: Array<{ file: File; folder: "avatar" | "cover" | "updates"; preset: ImagePreset }>
): Promise<string[]> {
  if (!requests.length) return [];
  const prepared = await Promise.all(requests.map(async request => ({
    ...request,
    file: await preparePlayerImage(request.file, request.preset)
  })));
  const results = await Promise.allSettled(
    prepared.map(request => uploadPlayerAsset(request.file, request.folder))
  );
  const uploaded = results.filter((result): result is PromiseFulfilledResult<string> => result.status === "fulfilled").map(result => result.value);
  const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
  if (failure) {
    await deletePlayerAssets(uploaded).catch(() => undefined);
    throw failure.reason;
  }
  return results.map(result => (result as PromiseFulfilledResult<string>).value);
}

export async function listPlayerFeed(authorIds: string[]): Promise<PlayerUpdate[]> {
  const uniqueIds = [...new Set(authorIds)].filter(Boolean);
  if (!uniqueIds.length) return [];
  const client = requireSupabase();
  const { data, error } = await client.from("player_posts")
    .select("id,author_id,body,attachment_paths,created_at,updated_at")
    .in("author_id", uniqueIds)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const posts = (data ?? []) as PlayerUpdate[];
  if (!posts.length) return posts;
  const { data: reactions, error: reactionsError } = await client.rpc("ua_list_player_post_reactions", {
    p_post_ids: posts.map(post => post.id)
  });
  if (reactionsError) throw reactionsError;
  const byPost = new Map((reactions ?? []).map((row: { post_id: string; thumbs_up_count: number; thumbs_down_count: number; my_reaction: string | null }) => [row.post_id, row]));
  return posts.map(post => {
    const reaction = byPost.get(post.id);
    return { ...post, thumbs_up_count: Number(reaction?.thumbs_up_count ?? 0), thumbs_down_count: Number(reaction?.thumbs_down_count ?? 0), my_reaction: (reaction?.my_reaction === "up" || reaction?.my_reaction === "down" ? reaction.my_reaction : null) };
  });
}