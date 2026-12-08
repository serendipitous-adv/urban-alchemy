import type { RealtimeChannel } from "@supabase/supabase-js";
import { requireSupabase } from "../lib/supabase";
import type { PlatformNotification } from "./notifications";

export function subscribeToMyNotifications(
  onNotification: (notification: PlatformNotification) => void,
): RealtimeChannel {
  const client = requireSupabase();
  return client
    .channel("my-platform-notifications")
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "platform_notifications",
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
