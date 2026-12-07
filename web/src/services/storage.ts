import { requireSupabase } from "../lib/supabase";
import { updateMyProfile } from "./profiles";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function uploadMyAvatar(file: File): Promise<{ path: string; url: string }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Avatar must be a JPEG, PNG, or WebP image.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("Avatar must be 5 MB or smaller.");
  }

  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "3600", upsert: false });

  if (error) throw error;
  const { data } = client.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  await updateMyProfile({ avatar_path: path });
  return { path, url: data.publicUrl };
}

export async function getAvatarUrl(path: string): Promise<string> {
  const { data } = requireSupabase().storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}
