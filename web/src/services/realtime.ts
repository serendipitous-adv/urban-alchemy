import type { RealtimeChannel } from "@supabase/supabase-js";
import { requireSupabase } from "../lib/supabase";
import type { PlatformNotification } from "./notifications";

export function subscribeToMyNotifications(
  userId: string,
  onNotification: (notification: PlatformNotification) => void,
): RealtimeChannel {
  if (!userId) throw new Error("A signed-in player is required for notification updates.");
  const client = requireSupabase();
  return client
    .channel("my-platform-notifications")
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "platform_notifications",
        filter: `user_id=eq.${userId}`,
      },
      (payload) => {
        const notification = payload.new as PlatformNotification;
        onNotification(notification);
      },
    )
    .subscribe();
}

export async function unsubscribeFromChannel(channel: RealtimeChannel): Promise<void> {
  await requireSupabase().removeChannel(channel);
}

export function subscribeToForumTopicPosts(
  topicId: string,
  onPost: (post: { id: string; topic_id: string; author_id: string; body: string; edited_at: string | null; created_at: string }) => void,
): RealtimeChannel {
  const client = requireSupabase();
  return client
    .channel(`forum-topic-${topicId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "forum_posts",
        filter: `topic_id=eq.${topicId}`,
      },
      (payload) => onPost(payload.new as { id: string; topic_id: string; author_id: string; body: string; edited_at: string | null; created_at: string }),
    )
    .subscribe();
}

export function subscribeToDirectMessages(userId: string, onMessage: (message: { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null }) => void): RealtimeChannel {
  if (!userId) throw new Error("A signed-in player is required for direct-message updates.");
  return requireSupabase().channel(`direct-messages-${userId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: `recipient_id=eq.${userId}` },
      payload => onMessage(payload.new as { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null }))
    .subscribe();
}
