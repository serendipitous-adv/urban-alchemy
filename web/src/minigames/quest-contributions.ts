import { requireSupabase } from "../lib/supabase";

export type MiniGameManifest = {
  schema_version: 1;
  quest_id: string;
  sdk_version: 1;
  id: string;
  title: string;
  description: string;
  entrypoint: "game.js";
  instructions: string[];
};

export type MiniGameSubmissionFile = { path: string; content_base64: string };
export type MiniGameSubmissionRequest = {
  submission_id: string;
  quest_id: string;
  manifest: MiniGameManifest;
  files: MiniGameSubmissionFile[];
};
export type MiniGameSubmissionResult = {
  submission_id: string;
  status: "submitted";
  pull_request_number: number;
  pull_request_url: string;
  branch: string;
  head_sha: string;
};
export type QuestMiniGameSubmission = {
  id: string;
  quest_id: string;
  submitted_by: string;
  game_slug: string;
  game_title: string;
  game_description: string;
  status: "submitting" | "submitted" | "changes_requested" | "creator_approved" | "declined" | "merged" | "failed" | "archived";
  github_pr_number: number | null;
  github_pr_url: string | null;
  github_branch: string | null;
  head_sha: string | null;
  approved_head_sha: string | null;
  review_note: string | null;
  created_at: string;
};

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

/** Submit a player-authored package through the server-side GitHub pipeline. */
export async function submitMiniGameForReview(
  submission: MiniGameSubmissionRequest,
): Promise<MiniGameSubmissionResult> {
  const { data, error } = await requireSupabase().functions.invoke("submit-minigame", { body: submission });
  if (error) throw error;
  if (!data || typeof data.pull_request_url !== "string" || typeof data.head_sha !== "string") {
    throw new Error(data?.error ?? "The mini-game contribution service returned an incomplete response.");
  }
  return data as MiniGameSubmissionResult;
}

export async function listQuestMiniGameSubmissions(questId: string): Promise<QuestMiniGameSubmission[]> {
  const { data, error } = await requireSupabase()
    .from("ua_minigame_submissions")
    .select("id,quest_id,submitted_by,game_slug,game_title,game_description,status,github_pr_number,github_pr_url,github_branch,head_sha,approved_head_sha,review_note,created_at")
    .eq("quest_id", questId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as QuestMiniGameSubmission[];
}

export async function reviewQuestMiniGameSubmission(
  submissionId: string,
  decision: "approved" | "changes_requested" | "declined",
  note = "",
): Promise<void> {
  const { error } = await (requireSupabase() as any).rpc("ua_review_minigame_submission", {
    p_submission_id: submissionId,
    p_decision: decision,
    p_review_note: note.trim() || null,
  });
  if (error) throw error;
}

export function buildMiniGameSubmission(
  questId: string,
  title: string,
  slug: string,
  description: string,
  instructions: string[],
  source: string,
): MiniGameSubmissionRequest {
  const normalizedTitle = title.trim();
  const normalizedSlug = slug.trim().toLowerCase();
  const normalizedDescription = description.trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
    throw new Error("Use a game ID with lowercase letters, numbers, and hyphens.");
  }
  if (normalizedTitle.length < 2 || normalizedTitle.length > 80) throw new Error("Game title must be 2–80 characters.");
  if (normalizedDescription.length < 10 || normalizedDescription.length > 500) throw new Error("Description must be 10–500 characters.");
  if (!instructions.length || instructions.length > 12 || instructions.some(line => line.trim().length < 2 || line.length > 240)) {
    throw new Error("Add 1–12 clear instructions, one per line.");
  }
  if (!source.trim() || new TextEncoder().encode(source).length > 500_000) throw new Error("The game script must be between 1 byte and 500 KB.");
  return {
    submission_id: crypto.randomUUID(),
    quest_id: questId,
    manifest: {
      schema_version: 1,
      quest_id: questId,
      sdk_version: 1,
      id: normalizedSlug,
      title: normalizedTitle,
      description: normalizedDescription,
      entrypoint: "game.js",
      instructions: instructions.map(line => line.trim()),
    },
    files: [{ path: "game.js", content_base64: encodeBase64Utf8(source) }],
  };
}
