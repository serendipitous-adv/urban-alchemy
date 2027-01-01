import { requireSupabase } from "../lib/supabase";

export type BloomcraftCanvas = {
  id: string;
  creator_id: string;
  title: string;
  image_path: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  created_at: string;
  image_url: string;
  session?: BloomcraftSession | null;
};
export type BloomcraftSession = {
  id: string;
  canvas_id: string;
  player_id: string;
  engine_version: number;
  complexity: number;
  region_count: number;
  palette_count: number;
  fills: Record<string, number>;
  completed_regions: number;
  progress_percent: number;
  last_played_at: string;
  completed_at: string | null;
};
const BUCKET = "bloomcraft-canvases";
const MAX_BYTES = 18 * 1024 * 1024;

async function currentPlayer() {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!data.user || data.user.is_anonymous || !data.user.email_confirmed_at) {
    throw new Error("Sign in with a verified email to use community canvases.");
  }
  return data.user;
}

export async function listBloomcraftCanvases(): Promise<BloomcraftCanvas[]> {
  await currentPlayer();
  const client = requireSupabase() as any;
  const [{ data: canvases, error }, { data: sessions, error: sessionError }] = await Promise.all([
    client.from("ua_bloomcraft_canvases").select("id,creator_id,title,image_path,mime_type,byte_size,width,height,created_at").order("created_at", { ascending: false }).limit(100),
    client.from("ua_bloomcraft_sessions").select("id,canvas_id,player_id,engine_version,complexity,region_count,palette_count,fills,completed_regions,progress_percent,last_played_at,completed_at"),
  ]);
  if (error) throw error;
  if (sessionError) throw sessionError;
  const ownSessions = new Map<string, BloomcraftSession>((sessions ?? []).map((row: any) => [row.canvas_id as string, row as BloomcraftSession] as [string, BloomcraftSession]));
  // This bucket is intentionally public (see the migration). Use stable public
  // object URLs rather than expiring signed URLs: community cards and canvas
  // sessions can remain open longer than the old one-hour token lifetime.
  const urls = (canvases ?? []).map((row: any) => {
    const { data } = client.storage.from(BUCKET).getPublicUrl(row.image_path);
    return [row.id, data.publicUrl] as const;
  });
  const imageUrls = new Map(urls);
  return (canvases ?? []).map((row: any) => ({ ...row, image_url: imageUrls.get(row.id) ?? "", session: ownSessions.get(row.id) ?? null })) as BloomcraftCanvas[];
}

export async function publishBloomcraftCanvas(file: File, title: string, width: number, height: number): Promise<BloomcraftCanvas> {
  const user = await currentPlayer();
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a PNG, JPG, or WebP image.");
  if (!file.size || file.size > MAX_BYTES) throw new Error("Images must be 18 MB or smaller.");
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 12000 || height > 12000) {
    throw new Error("The image dimensions are not supported.");
  }
  const client = requireSupabase() as any;
  const ext = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
  const path = user.id + "/" + crypto.randomUUID() + "." + ext;
  const { error: uploadError } = await client.storage.from(BUCKET).upload(path, file, {
    contentType: file.type, cacheControl: "3600", upsert: false,
  });
  if (uploadError) throw uploadError;
  const { data, error } = await client.from("ua_bloomcraft_canvases").insert({
    creator_id: user.id, title: title.trim().slice(0, 100) || file.name.slice(0, 100),
    image_path: path, mime_type: file.type, byte_size: file.size, width, height,
  }).select("id,creator_id,title,image_path,mime_type,byte_size,width,height,created_at").single();
  if (error) throw error;
  const { data: signed, error: urlError } = await client.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (urlError) throw urlError;
  return { ...data, image_url: signed.signedUrl, session: null } as BloomcraftCanvas;
}

export async function loadBloomcraftSession(canvasId: string): Promise<BloomcraftSession | null> {
  await currentPlayer();
  const { data, error } = await (requireSupabase() as any).from("ua_bloomcraft_sessions")
    .select("id,canvas_id,player_id,engine_version,complexity,region_count,palette_count,fills,completed_regions,progress_percent,last_played_at,completed_at")
    .eq("canvas_id", canvasId).maybeSingle();
  if (error) throw error;
  return data as unknown as BloomcraftSession | null;
}

export async function saveBloomcraftSession(input: {
  canvasId: string; complexity: number; regionCount: number; paletteCount: number; fills: Record<string, number>;
}): Promise<void> {
  const user = await currentPlayer();
  const completed = Object.keys(input.fills).length;
  const { error } = await (requireSupabase() as any).from("ua_bloomcraft_sessions").upsert({
    canvas_id: input.canvasId, player_id: user.id, engine_version: 1,
    complexity: input.complexity, region_count: input.regionCount,
    palette_count: input.paletteCount, fills: input.fills,
    completed_regions: completed,
  }, { onConflict: "canvas_id,player_id" });
  if (error) throw error;
}

export async function getBloomcraftCanvasImage(canvasId: string): Promise<{ url: string; canvas: BloomcraftCanvas }> {
  const canvas = (await listBloomcraftCanvases()).find(item => item.id === canvasId);
  if (!canvas) throw new Error("This canvas is no longer available.");
  return { url: canvas.image_url, canvas };
}
