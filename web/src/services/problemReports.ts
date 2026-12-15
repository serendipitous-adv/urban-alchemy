import { requireSupabase } from "../lib/supabase";

export type ProblemReport = {
  summary: string;
  details?: string;
  errorKind?: string;
  errorMessage?: string;
  route?: string;
  occurredAt?: string;
};

/** Send a player-submitted report through a restricted server-side inbox route. */
export async function submitProblemReport(report: ProblemReport): Promise<void> {
  const summary = report.summary.trim().slice(0, 160);
  if (!summary) throw new Error("Add a short description before sending.");
  const client = requireSupabase();
  const { data: auth, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  if (!auth.user) throw new Error("Your player session is unavailable. Sign in again and retry.");

  const { error } = await (client as any).rpc("ua_submit_problem_report", {
    p_summary: summary,
    p_details: (report.details ?? "").trim().slice(0, 1000),
    p_error_kind: (report.errorKind ?? "PLAYER SUBMITTED").slice(0, 60),
    p_error_message: (report.errorMessage ?? "").slice(0, 240),
    p_route: (report.route ?? "").slice(0, 180),
    p_occurred_at: report.occurredAt ?? new Date().toISOString(),
  });
  if (error) throw error;
}
