import { requireSupabase } from "../lib/supabase";

export type AchievementDefinition = {
  achievement_key: string;
  category: string;
  title: string;
  description: string;
  icon: string;
  tier: "common" | "uncommon" | "rare" | "epic" | "legendary";
  xp_reward: number;
  trigger_event: string;
  display_order: number;
  is_secret: boolean;
  is_live: boolean;
};

export type PlayerAchievement = {
  id: string;
  player_id: string;
  achievement_key: string;
  occurrence: number;
  source_event: string;
  metadata: Record<string, unknown>;
  earned_at: string;
};

export type PlayerXpEntry = {
  id: string;
  amount: number;
  reason: string;
  achievement_key: string | null;
  source_event: string;
  created_at: string;
};

export type PlayerAchievementSnapshot = {
  definitions: AchievementDefinition[];
  earned: PlayerAchievement[];
  xpEntries: PlayerXpEntry[];
  xpTotal: number;
};

export async function loadPlayerAchievementSnapshot(): Promise<PlayerAchievementSnapshot> {
  const client = requireSupabase();
  const [definitions, earned, xpEntries, total] = await Promise.all([
    client.from("ua_achievement_definitions")
      .select("achievement_key,category,title,description,icon,tier,xp_reward,trigger_event,display_order,is_secret,is_live")
      .order("display_order", { ascending: true }),
    client.from("ua_player_achievements")
      .select("id,player_id,achievement_key,occurrence,source_event,metadata,earned_at")
      .order("earned_at", { ascending: false }),
    client.from("ua_xp_ledger")
      .select("id,amount,reason,achievement_key,source_event,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    client.rpc("ua_my_xp_total"),
  ]);
  if (definitions.error) throw definitions.error;
  if (earned.error) throw earned.error;
  if (xpEntries.error) throw xpEntries.error;
  if (total.error) throw total.error;
  const entries = (xpEntries.data ?? []) as PlayerXpEntry[];
  return {
    definitions: (definitions.data ?? []) as AchievementDefinition[],
    earned: (earned.data ?? []) as PlayerAchievement[],
    xpEntries: entries,
    xpTotal: Number(total.data ?? 0),
  };
}


export type HallOfFameEntry = {
  leaderboard_rank: number;
  player_id: string;
  display_name: string;
  handle: string | null;
  avatar_path: string | null;
  xp_total: number;
  achievements_earned: number;
};

export async function loadHallOfFameLeaderboard(): Promise<HallOfFameEntry[]> {
  const client = requireSupabase();
  const { data, error } = await client.rpc("ua_xp_leaderboard", { p_limit: 100 });
  if (error) throw error;
  return (data ?? []).map((entry: Record<string, unknown>) => ({
    leaderboard_rank: Number(entry.leaderboard_rank),
    player_id: String(entry.player_id),
    display_name: String(entry.display_name || "Player"),
    handle: typeof entry.handle === "string" ? entry.handle : null,
    avatar_path: typeof entry.avatar_path === "string" ? entry.avatar_path : null,
    xp_total: Number(entry.xp_total ?? 0),
    achievements_earned: Number(entry.achievements_earned ?? 0),
  })) as HallOfFameEntry[];
}
