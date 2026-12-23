import { requireSupabase } from "../lib/supabase";
import type { MessagePlayer } from "./messenger";

export type GroupConversation = { id: string; name: string; created_by: string; created_at: string; updated_at: string };
export type GroupMessage = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };
export type GroupMember = { conversation_id: string; user_id: string; role: string; joined_at: string };

export async function listMyGroupConversations(): Promise<GroupConversation[]> {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) return [];
  const { data: memberships, error } = await (client as any).from("group_conversation_members")
    .select("conversation_id").eq("user_id", auth.user.id);
  if (error) throw error;
  const ids = (memberships ?? []).map((item: { conversation_id: string }) => item.conversation_id);
  if (!ids.length) return [];
  const { data, error: groupsError } = await (client as any).from("group_conversations")
    .select("id,name,created_by,created_at,updated_at").in("id", ids).order("updated_at", { ascending: false });
  if (groupsError) throw groupsError;
  return (data ?? []) as GroupConversation[];
}
export async function listGroupMessages(conversationId: string): Promise<GroupMessage[]> {
  const { data, error } = await (requireSupabase() as any).from("group_messages")
    .select("id,conversation_id,sender_id,body,created_at").eq("conversation_id", conversationId)
    .order("created_at", { ascending: false }).limit(250);
  if (error) throw error;
  return ((data ?? []) as GroupMessage[]).reverse();
}
export async function listGroupMembers(conversationId: string): Promise<{ players: MessagePlayer[]; members: GroupMember[] }> {
  const client = requireSupabase();
  const { data: members, error } = await (client as any).from("group_conversation_members")
    .select("conversation_id,user_id,role,joined_at").eq("conversation_id", conversationId);
  if (error) throw error;
  const ids = (members ?? []).map((member: GroupMember) => member.user_id);
  const { data: players, error: playersError } = ids.length
    ? await (client as any).from("profiles").select("id,display_name,handle,avatar_path").in("id", ids)
    : { data: [], error: null };
  if (playersError) throw playersError;
  return { players: (players ?? []) as MessagePlayer[], members: (members ?? []) as GroupMember[] };
}
export async function createGroupConversation(name: string, handles: string[]): Promise<string> {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user || auth.user.is_anonymous || !auth.user.email_confirmed_at) throw new Error("A verified email-linked player account is required to create a group.");
  const uniqueHandles = [...new Set(handles.map(h => h.trim().replace(/^@/, "").toLowerCase()).filter(Boolean))];
  if (!uniqueHandles.length) throw new Error("Add at least one other player.");
  const { data: profiles, error: lookupError } = await (client as any).from("profiles")
    .select("id,display_name,handle").in("handle", uniqueHandles);
  if (lookupError) throw lookupError;
  if ((profiles ?? []).length !== uniqueHandles.length) throw new Error("One or more player handles could not be found.");
  if ((profiles ?? []).some((p: MessagePlayer) => p.id === auth.user!.id)) throw new Error("You are already included automatically; add other players.");
  const { data: groupId, error } = await (client as any).rpc("ua_create_group_conversation", {
    p_name: name.trim() || "New group",
    p_member_ids: (profiles ?? []).map((profile: MessagePlayer) => profile.id)
  });
  if (error) throw error;
  if (typeof groupId !== "string" || !groupId) throw new Error("The group could not be created.");
  return groupId;
}
export async function sendGroupMessage(conversationId: string, body: string): Promise<void> {
  const text = body.trim();
  if (!text || text.length > 4000) throw new Error("Messages must contain 1–4000 characters.");
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user || auth.user.is_anonymous || !auth.user.email_confirmed_at) throw new Error("A verified email-linked player account is required to send messages.");
  const { error } = await (client as any).from("group_messages").insert({ conversation_id: conversationId, sender_id: auth.user.id, body: text });
  if (error) throw error;
}

export async function subscribeToGroupMessages(conversationId: string, onMessage: (message: GroupMessage) => void) {
  const client = requireSupabase();
  const channel = client.channel(`group-messages:${conversationId}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages", filter: `conversation_id=eq.${conversationId}` },
      payload => onMessage(payload.new as GroupMessage))
    .subscribe();
  return channel;
}
export async function joinGroupTypingPresence(conversationId: string, onTyping: (typing: boolean) => void) {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  const user = auth.user;
  if (!user || user.is_anonymous || !user.email_confirmed_at) {
    throw new Error("A verified group member account is required for typing presence.");
  }

  const { data: membership, error: membershipError } = await (client as any).from("group_conversation_members")
    .select("user_id").eq("conversation_id", conversationId).eq("user_id", user.id).maybeSingle();
  if (membershipError) throw membershipError;
  if (!membership) throw new Error("Only current group members can join typing presence.");

  const topic = `group-typing:${conversationId}`;
  const existing = client.getChannels().filter(item => item.topic === `realtime:${topic}`);
  if (existing.length) await Promise.all(existing.map(item => client.removeChannel(item)));

  const channel = client.channel(topic, {
    config: { private: true, presence: { key: user.id } }
  });
  const update = () => {
    const state = channel.presenceState<{ typing?: boolean }>();
    onTyping(Object.entries(state).some(([key, entries]) => key !== user.id && entries.some(entry => entry.typing === true)));
  };

  channel.on("presence", { event: "sync" }, update);
  channel.on("presence", { event: "join" }, update);
  channel.on("presence", { event: "leave" }, update);

  await new Promise<void>((resolve, reject) => {
    channel.subscribe(async status => {
      if (status === "SUBSCRIBED") {
        try {
          await channel.track({ typing: false, user_id: user.id });
          update();
          resolve();
        } catch (error) {
          reject(error);
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        reject(new Error(`Typing presence channel failed: ${status}`));
      }
    });
  });

  return {
    setTyping: (typing: boolean) => channel.track({ typing, user_id: user.id }),
    leave: async () => {
      try { await channel.untrack(); } finally { await client.removeChannel(channel); }
    }
  };
}