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
  // PostgREST does not consistently receive the originating client IP in
  // request.headers. Ask an IP-echo endpoint, then send the address directly
  // to our RPC, which hashes it immediately and never stores the raw value.
  // If the lookup is unavailable, the RPC can still use trusted proxy headers.
  let visitorIp: string | null = null;
  try {
    const response = await fetch("https://api.ipify.org?format=json", {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (response.ok) {
      const payload = await response.json() as { ip?: unknown };
      if (typeof payload.ip === "string") visitorIp = payload.ip;
    }
  } catch (error) {
    console.warn("Urban Alchemy visitor IP lookup:", error);
  }

  const { error } = await requireSupabase().rpc("record_site_visit", {
    visitor_ip: visitorIp ?? "",
  });
  if (error) throw error;
}
