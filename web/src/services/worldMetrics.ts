import { requireSupabase } from "../lib/supabase";

export type WorldMetrics = {
  patches: number | null;
  guilds: number | null;
  quests: number | null;
  players: number;
  nodes: number;
  uniqueVisitors: number;
  patchesAdded24h: number | null;
  guildsAdded24h: number | null;
  questsAdded24h: number | null;
  playersAdded24h: number;
  nodesAdded24h: number;
  visitorsAdded24h: number;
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
    patchesAdded24h: row.patch_additions_24h === null ? null : Number(row.patch_additions_24h),
    guildsAdded24h: row.guild_additions_24h === null ? null : Number(row.guild_additions_24h),
    questsAdded24h: row.quest_additions_24h === null ? null : Number(row.quest_additions_24h),
    playersAdded24h: Number(row.player_additions_24h),
    nodesAdded24h: Number(row.node_additions_24h),
    visitorsAdded24h: Number(row.visitor_additions_24h),
  };
}

export async function recordSiteVisit(): Promise<void> {
  // The RPC ignores caller-supplied addresses and derives identity only from
  // ingress headers. No third-party IP-echo request or client IP disclosure.
  const { error } = await requireSupabase().rpc("record_site_visit", {
    visitor_ip: "",
  });
  if (error) throw error;
}
