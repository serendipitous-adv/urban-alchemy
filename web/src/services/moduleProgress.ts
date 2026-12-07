import { requireSupabase } from "../lib/supabase";

export type ModuleProgressStatus = "not_started" | "in_progress" | "completed";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue | undefined };
type JsonObject = { [key: string]: JsonValue | undefined };

export type ModuleProgress = {
  id: string;
  user_id: string;
  module_key: string;
  item_key: string;
  status: ModuleProgressStatus;
  progress: Record<string, unknown>;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type SaveModuleProgress = {
  moduleKey: string;
  itemKey: string;
  status: ModuleProgressStatus;
  progress?: JsonObject;
};

function validateKey(value: string, label: string): string {
  const key = value.trim();
  if (!key) throw new Error(`${label} is required.`);
  if (key.length > 120) throw new Error(`${label} must be 120 characters or fewer.`);
  return key;
}

async function getCurrentPlayerId(): Promise<string> {
  const { data: { user }, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  if (!user) throw new Error("No signed-in player.");
  return user.id;
}

/** Return all progress records for one module belonging to the current player. */
export async function getModuleProgress(moduleKey: string): Promise<ModuleProgress[]> {
  const key = validateKey(moduleKey, "Module key");
  const client = requireSupabase();
  const userId = await getCurrentPlayerId();

  const { data, error } = await client
    .from("module_progress")
    .select("id, user_id, module_key, item_key, status, progress, completed_at, created_at, updated_at")
    .eq("user_id", userId)
    .eq("module_key", key)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as ModuleProgress[];
}

/** Return one progress record, or null when the player has not started that item. */
export async function getModuleItemProgress(
  moduleKey: string,
  itemKey: string,
): Promise<ModuleProgress | null> {
  const module = validateKey(moduleKey, "Module key");
  const item = validateKey(itemKey, "Item key");
  const client = requireSupabase();
  const userId = await getCurrentPlayerId();

  const { data, error } = await client
    .from("module_progress")
    .select("id, user_id, module_key, item_key, status, progress, completed_at, created_at, updated_at")
    .eq("user_id", userId)
    .eq("module_key", module)
    .eq("item_key", item)
    .maybeSingle();

  if (error) throw error;
  return data as ModuleProgress | null;
}

/**
 * Insert or update a player's progress. The player ID is always taken from
 * the authenticated session, never accepted from module input.
 */
export async function saveModuleProgress(input: SaveModuleProgress): Promise<ModuleProgress> {
  const moduleKey = validateKey(input.moduleKey, "Module key");
  const itemKey = validateKey(input.itemKey, "Item key");
  if (!["not_started", "in_progress", "completed"].includes(input.status)) {
    throw new Error("Invalid module progress status.");
  }
  if (input.progress !== undefined &&
      (input.progress === null || typeof input.progress !== "object" || Array.isArray(input.progress))) {
    throw new Error("Progress data must be an object.");
  }

  const client = requireSupabase();
  const userId = await getCurrentPlayerId();
  const { data: existing, error: existingError } = await client
    .from("module_progress")
    .select("progress, completed_at")
    .eq("user_id", userId)
    .eq("module_key", moduleKey)
    .eq("item_key", itemKey)
    .maybeSingle();

  if (existingError) throw existingError;
  const completedAt = input.status === "completed"
    ? existing?.completed_at ?? new Date().toISOString()
    : null;

  const { data, error } = await client
    .from("module_progress")
    .upsert({
      user_id: userId,
      module_key: moduleKey,
      item_key: itemKey,
      status: input.status,
      progress: input.progress ?? existing?.progress ?? {},
      completed_at: completedAt,
    }, { onConflict: "user_id,module_key,item_key" })
    .select("id, user_id, module_key, item_key, status, progress, completed_at, created_at, updated_at")
    .single();

  if (error) throw error;
  return data as ModuleProgress;
}
