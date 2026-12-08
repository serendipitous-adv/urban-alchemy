import { requireSupabase } from "../lib/supabase";

export type WorldMetrics = {
  patches: number | null;
  guilds: number | null;
  quests: number | null;
  players: number;
  nodes: number;
  uniqueVisitors: number;
};

export async function fetchWorldMetrics(): Promise<WorldMetrics | null> {
  const { data, error } = await requireSupabase().rpc("get_world_metrics");
  if (error) throw error;
  const row = data?.[0];
  if (!row) return null;
  return {
    patches: row.patch_count === null ? null : Number(row.patch_count),
    guilds: row.guild_count === null ? null : Number(row.guild_count),
    quests: row.quest_count === null ? null : Number(row.quest_count),
    players: Number(row.player_count),
    nodes: Number(row.node_count),
    uniqueVisitors: Number(row.unique_visitor_count),
  };
}

export async function recordSiteVisit(): Promise<void> {
  const { error } = await requireSupabase().rpc("record_site_visit");
  if (error) throw error;
}
