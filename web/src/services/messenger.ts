import { requireSupabase } from "../lib/supabase";

export type DirectMessage = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
};
export type MessagePlayer = { id: string; display_name: string; handle: string | null; avatar_path: string | null };

export async function findMessageRecipient(handle: string): Promise<MessagePlayer> {
  const normalized = handle.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) throw new Error("Enter a player handle.");
  const { data, error } = await (requireSupabase() as any)
    .from("profiles").select("id,display_name,handle,avatar_path")
    .ilike("handle", normalized).limit(2);
  if (error) throw error;
  if (!data?.length) throw new Error("No player found with that handle.");
  if (data.length > 1) throw new Error("That handle is not unique. Try the exact player handle.");
  const { data: auth } = await requireSupabase().auth.getUser();
  if (data[0].id === auth.user?.id) throw new Error("You cannot message yourself.");
  return data[0] as MessagePlayer;
}

export async function searchMessagePlayers(query: string): Promise<MessagePlayer[]> {
  const normalized = query.trim().replace(/^@/, "").toLowerCase();
  if (!normalized) return [];
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Sign in to search for players.");
  const { data, error } = await (client as any).from("profiles")
    .select("id,display_name,handle,avatar_path").ilike("handle", normalized + "%")
    .neq("id", auth.user.id).order("handle", { ascending: true }).limit(6);
  if (error) throw error;
  return (data ?? []) as MessagePlayer[];
}

export async function listDirectMessages(otherPlayerId?: string): Promise<DirectMessage[]> {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Sign in to use messages.");
  let query = (client as any).from("direct_messages").select("id,sender_id,recipient_id,body,created_at,read_at")
    .or(`sender_id.eq.${auth.user.id},recipient_id.eq.${auth.user.id}`)
    .order("created_at", { ascending: false }).limit(250);
  const { data, error } = await query;
  if (error) throw error;
  const messages = ((data ?? []) as DirectMessage[]).reverse();
  return otherPlayerId ? messages.filter(message =>
    message.sender_id === otherPlayerId || message.recipient_id === otherPlayerId
  ) : messages;
}

export async function listMessagePlayers(ids: string[]): Promise<Record<string, MessagePlayer>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await (requireSupabase() as any).from("profiles")
    .select("id,display_name,handle,avatar_path").in("id", unique);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((player: MessagePlayer) => [player.id, player]));
}

export async function sendDirectMessage(recipientId: string, body: string): Promise<void> {
  const text = body.trim();
  if (!text || text.length > 4000) throw new Error("Messages must contain 1–4000 characters.");
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user || auth.user.is_anonymous || !auth.user.email_confirmed_at) {
    throw new Error("An email-linked player account is required to send messages.");
  }
  const { error } = await (client as any).from("direct_messages")
    .insert({ sender_id: auth.user.id, recipient_id: recipientId, body: text });
  if (error) throw error;
}

export async function markDirectMessagesRead(otherPlayerId: string): Promise<void> {
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) return;
  const { error } = await (client as any).from("direct_messages")
    .update({ read_at: new Date().toISOString() })
    .eq("sender_id", otherPlayerId).eq("recipient_id", auth.user.id).is("read_at", null);
  if (error) throw error;
}
