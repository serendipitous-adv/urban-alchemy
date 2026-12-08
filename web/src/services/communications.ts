import { requireSupabase } from "../lib/supabase";

export type ForumAccessMode = "public" | "guild_members" | "invite_only";
export type ForumGuildContext = {
  guild_id: string;
  is_primary: boolean;
  guild: { id: string; name: string; slug: string } | null;
};
export type CommunicationForum = {
  id: string;
  name: string;
  description: string;
  access_mode: ForumAccessMode;
  status: "active" | "archived";
  created_at: string;
  guilds: ForumGuildContext[];
};
export type ForumTopic = {
  id: string;
  forum_id: string;
  author_id: string;
  title: string;
  status: "open" | "locked" | "archived";
  pinned_at: string | null;
  last_activity_at: string;
  created_at: string;
};
export type ForumPost = {
  id: string;
  topic_id: string;
  author_id: string;
  body: string;
  edited_at: string | null;
  created_at: string;
};
export type ForumAuthorProfile = { handle: string | null; display_name: string; avatar_path: string | null };

export async function getForumAuthorProfiles(authorIds: string[]): Promise<Record<string, ForumAuthorProfile>> {
  const ids = [...new Set(authorIds.filter(Boolean))];
  if (!ids.length) return {};
  const { data, error } = await (requireSupabase() as any)
    .from("profiles")
    .select("id,handle,display_name,avatar_path")
    .in("id", ids);
  if (error) {
    console.warn("Forum author profiles:", error);
    return {};
  }
  return Object.fromEntries((data ?? []).map((profile: any) => [profile.id, {
    handle: profile.handle ?? null,
    display_name: profile.display_name || "Player",
    avatar_path: profile.avatar_path ?? null,
  }]));
}

export type GuildForum = {
  forum: CommunicationForum;
  guild_id: string;
  is_primary: boolean;
};

export async function listGuildForums(guildId: string): Promise<GuildForum[]> {
  const { data, error } = await (requireSupabase() as any)
    .from("guild_forums")
    .select("guild_id,is_primary,forum:communication_forums(id,name,description,access_mode,status,created_at)")
    .eq("guild_id", guildId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as any[]).filter(row => row.forum).map(row => ({
    guild_id: row.guild_id,
    is_primary: row.is_primary,
    forum: row.forum as CommunicationForum,
  }));
}

export async function listAccessibleForums(limit = 50): Promise<CommunicationForum[]> {
  const { data, error } = await (requireSupabase() as any)
    .from("communication_forums")
    .select("id,name,description,access_mode,status,created_at,guilds:guild_forums(guild_id,is_primary,guild:guilds(id,name,slug))")
    .eq("status", "active")
    .order("created_at", { ascending: false })
    .limit(Math.max(1, Math.min(limit, 100)));
  if (error) throw error;
  return ((data ?? []) as any[]).map(row => ({
    ...row,
    guilds: (row.guilds ?? []).filter((link: any) => link.guild).map((link: any) => ({
      guild_id: link.guild_id,
      is_primary: Boolean(link.is_primary),
      guild: link.guild,
    })),
  })) as CommunicationForum[];
}

export async function listForumTopics(forumId: string): Promise<ForumTopic[]> {
  const { data, error } = await (requireSupabase() as any)
    .from("forum_topics")
    .select("id,forum_id,author_id,title,status,pinned_at,last_activity_at,created_at")
    .eq("forum_id", forumId)
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .is("deleted_at", null)
    .order("last_activity_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as ForumTopic[];
}

export async function listForumPosts(topicId: string): Promise<ForumPost[]> {
  const { data, error } = await (requireSupabase() as any)
    .from("forum_posts")
    .select("id,topic_id,author_id,body,edited_at,created_at")
    .eq("topic_id", topicId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as ForumPost[];
}

export async function createStandaloneForum(name: string, description: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc("ua_create_standalone_forum", {
    p_name: name.trim(),
    p_description: description.trim(),
  });
  if (error) throw error;
  return data as string;
}

export async function createForumTopic(forumId: string, title: string, body: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc("ua_create_forum_topic", {
    p_forum_id: forumId,
    p_title: title.trim(),
    p_body: body.trim(),
  });
  if (error) throw error;
  return data as string;
}

export async function replyToForumTopic(topicId: string, body: string): Promise<void> {
  const { data: auth, error: authError } = await requireSupabase().auth.getUser();
  if (authError) throw authError;
  if (!auth.user || auth.user.is_anonymous || !auth.user.email_confirmed_at) {
    throw new Error("A verified email-linked player account is required to post.");
  }
  const { error } = await (requireSupabase() as any)
    .from("forum_posts")
    .insert({ topic_id: topicId, author_id: auth.user.id, body: body.trim() });
  if (error) throw error;
}

export async function setForumAccessMode(forumId: string, accessMode: ForumAccessMode): Promise<void> {
  const { error } = await (requireSupabase() as any)
    .from("communication_forums")
    .update({ access_mode: accessMode })
    .eq("id", forumId);
  if (error) throw error;
}

export async function getCurrentPlayerId(): Promise<string> {
  const { data, error } = await requireSupabase().auth.getUser();
  if (error) throw error;
  return data.user?.id ?? "";
}

export async function deleteForumTopic(topicId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("ua_delete_forum_topic", { p_topic_id: topicId });
  if (error) throw error;
}

export async function editForumPost(postId: string, body: string): Promise<void> {
  const nextBody = body.trim();
  if (!nextBody || nextBody.length > 10000) throw new Error("Messages must contain between 1 and 10000 characters.");
  const { error } = await requireSupabase().rpc("ua_edit_forum_post", { p_post_id: postId, p_body: nextBody });
  if (error) throw error;
}


export async function deleteForumPost(postId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("ua_delete_forum_post", { p_post_id: postId });
  if (error) throw error;
}
