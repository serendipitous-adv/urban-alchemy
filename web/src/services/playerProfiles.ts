import { requireSupabase } from "../lib/supabase";

export type PublicPlayerProfile = {
  id: string; handle: string | null; display_name: string; avatar_path: string | null;
  cover_path: string | null; bio: string; created_at: string; updated_at: string;
};
export type PlayerUpdate = {
  id: string; author_id: string; body: string; attachment_paths: string[];
  created_at: string; updated_at: string;
};

const BUCKET = "player-assets";
const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg","image/png","image/webp","image/gif","application/pdf","text/plain"]);

export async function getPublicPlayerProfile(id: string): Promise<PublicPlayerProfile> {
  const { data, error } = await requireSupabase().from("profiles")
    .select("id,handle,display_name,avatar_path,cover_path,bio,created_at,updated_at").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("This player profile is unavailable.");
  return data as PublicPlayerProfile;
}
export async function listPlayerUpdates(id: string): Promise<PlayerUpdate[]> {
  const { data, error } = await requireSupabase().from("player_posts")
    .select("id,author_id,body,attachment_paths,created_at,updated_at")
    .eq("author_id",id).order("created_at",{ascending:false}).limit(50);
  if (error) throw error;
  return (data ?? []) as PlayerUpdate[];
}
export async function createPlayerUpdate(body: string, attachmentPaths: string[]): Promise<PlayerUpdate> {
  const client = requireSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Sign in to publish an update.");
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
  const ext = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g,"") : "bin";
  const path = user.id + "/" + folder + "/" + crypto.randomUUID() + "." + ext;
  const { error } = await client.storage.from(BUCKET).upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
  if (error) throw error;
  return path;
}
export function getPlayerAssetUrl(path: string): string {
  return requireSupabase().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
