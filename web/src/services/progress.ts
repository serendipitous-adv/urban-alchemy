import { requireSupabase } from "../lib/supabase";
import type { JsonObject } from "../lib/database.types";

export type ModuleProgress = {
  id: string;
  user_id: string;
  module_key: string;
  item_key: string;
  status: "not_started" | "in_progress" | "completed";
  progress: JsonObject;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export async function listModuleProgress(moduleKey: string): Promise<ModuleProgress[]> {
  const { data, error } = await requireSupabase()
    .from("module_progress")
    .select("*")
    .eq("module_key", moduleKey)
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as ModuleProgress[];
}

export async function saveModuleProgress(input: {
  moduleKey: string;
  itemKey: string;
  status?: ModuleProgress["status"];
  progress?: JsonObject;
}): Promise<ModuleProgress> {
  const status = input.status ?? "in_progress";
  const client = requireSupabase();
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("No signed-in player.");

  const { data, error } = await client
    .from("module_progress")
    .upsert(
      {
        user_id: user.id,
        module_key: input.moduleKey,
        item_key: input.itemKey,
        status,
        progress: input.progress ?? {},
        completed_at: status === "completed" ? new Date().toISOString() : null,
      },
      { onConflict: "user_id,module_key,item_key" },
    )
    .select("*")
    .single();

  if (error) throw error;
  return data as ModuleProgress;
}
