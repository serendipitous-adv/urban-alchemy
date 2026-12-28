import { requireSupabase } from "../lib/supabase";

export type MiniGameManifest = {
  schema_version: 1;
  sdk_version: 1;
  id: string;
  title: string;
  description: string;
  entrypoint: "game.js";
  instructions: string[];
};

export type MiniGameSubmissionFile = {
  path: string;
  content_base64: string;
};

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

/** Submit a player-authored package through the server-side GitHub App pipeline. */
export async function submitMiniGameForReview(
  submission: MiniGameSubmissionRequest,
): Promise<MiniGameSubmissionResult> {
  const { data, error } = await requireSupabase().functions.invoke("submit-minigame", {
    body: submission,
  });
  if (error) throw error;
  if (!data || typeof data.pull_request_url !== "string" || typeof data.head_sha !== "string") {
    throw new Error(data?.error ?? "The mini-game contribution service returned an incomplete response.");
  }
  return data as MiniGameSubmissionResult;
}
