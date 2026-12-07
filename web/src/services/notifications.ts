import { requireSupabase } from "../lib/supabase";
import type { JsonObject } from "../lib/database.types";

export type PlatformNotification = {
  id: string;
  user_id: string;
  actor_id: string | null;
  module_key: string;
  event_type: string;
  title: string;
  body: string;
  href: string | null;
  payload: JsonObject;
  read_at: string | null;
  created_at: string;
};

export async function listMyNotifications(limit = 30): Promise<PlatformNotification[]> {
  const { data, error } = await requireSupabase()
    .from("platform_notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(limit, 100)));

  if (error) throw error;
  return (data ?? []) as PlatformNotification[];
}

export async function markNotificationRead(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from("platform_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw error;
}
