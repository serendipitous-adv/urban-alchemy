import { requireSupabase } from "../lib/supabase";

let presenceChannel: any = null;
let currentPlayerId = "";
let onlinePlayerIds = new Set<string>();
let presenceGeneration = 0;

export function getOnlinePlayerIds(): ReadonlySet<string> {
  return onlinePlayerIds;
}

function publishOnlinePlayers(): void {
  window.dispatchEvent(new CustomEvent("ua:online-players-updated", {
    detail: [...onlinePlayerIds]
  }));
}

export function stopPlayerPresence(): void {
  presenceGeneration++;
  const channel = presenceChannel;
  presenceChannel = null;
  currentPlayerId = "";
  onlinePlayerIds = new Set();
  publishOnlinePlayers();
  if (channel) void requireSupabase().removeChannel(channel).catch((error: unknown) => {
    console.warn("Player presence cleanup:", error);
  });
}

export function startPlayerPresence(playerId: string): void {
  if (!playerId || currentPlayerId === playerId && presenceChannel) return;
  stopPlayerPresence();
  const generation = ++presenceGeneration;
  currentPlayerId = playerId;
  const client = requireSupabase();
  const channel = client.channel("ua:player-presence:v1", {
    config: { presence: { key: playerId } }
  });
  presenceChannel = channel;

  const sync = () => {
    if (generation !== presenceGeneration) return;
    const state = channel.presenceState<{ user_id?: string }>();
    onlinePlayerIds = new Set(Object.entries(state)
      .filter(([, entries]) => entries.length > 0)
      .map(([key, entries]) => entries[0]?.user_id || key));
    publishOnlinePlayers();
  };

  channel.on("presence", { event: "sync" }, sync);
  channel.on("presence", { event: "join" }, sync);
  channel.on("presence", { event: "leave" }, sync);
  channel.subscribe(async (status: string) => {
    if (generation !== presenceGeneration) return;
    if (status === "SUBSCRIBED") {
      try {
        await channel.track({ user_id: playerId, online: true });
        sync();
      } catch (error) {
        console.warn("Player presence tracking unavailable:", error);
      }
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      console.warn("Player presence channel unavailable:", status);
    }
  });
}
