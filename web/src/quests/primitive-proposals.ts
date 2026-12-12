import type { PrimitiveCandidate } from "./primitive-discovery.ts";

export type PrimitiveProposalStatus =
  | "received" | "under_review" | "accepted" | "in_development" | "available" | "declined";

export type PrimitiveProposalInput = {
  submitted_by: string;
  name: string;
  normalized_name: string;
  description: string;
  example_quest: string;
  status: "received";
};

export type ExistingPrimitiveProposal = {
  id: string;
  status: PrimitiveProposalStatus;
};

export type PrimitiveProposalDisposition =
  | { kind: "submit" }
  | { kind: "already-submitted"; proposalId: string; status: PrimitiveProposalStatus }
  | { kind: "previously-declined"; proposalId: string };

/** Normalize only for exact duplicate detection; never infer semantic equivalence. */
export function normalizePrimitiveProposalName(value: string): string {
  return value.toLocaleLowerCase("en-US").normalize("NFKD")
    .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

export function buildPrimitiveProposalInput(
  candidate: PrimitiveCandidate,
  originalQuest: string,
  userId: string
): PrimitiveProposalInput {
  const name = candidate.phrase.trim();
  return {
    submitted_by: userId,
    name,
    normalized_name: normalizePrimitiveProposalName(name),
    description: "A possible new quest activity identified from the creator's wording: " +
      name + ". This is an unvalidated suggestion, not an executable building block.",
    example_quest: originalQuest,
    status: "received"
  };
}

/** Existing active submissions are reused; declined ideas are never silently resubmitted. */
export function getPrimitiveProposalDisposition(
  existing: ExistingPrimitiveProposal | null
): PrimitiveProposalDisposition {
  if (!existing) return { kind: "submit" };
  if (existing.status === "declined") {
    return { kind: "previously-declined", proposalId: existing.id };
  }
  return {
    kind: "already-submitted",
    proposalId: existing.id,
    status: existing.status
  };
}

/** Exact normalized matches only. Related wording is left for human review. */
export function findExactPrimitiveProposalMatch(
  candidate: PrimitiveCandidate,
  existing: Array<ExistingPrimitiveProposal & { normalized_name: string }>
): ExistingPrimitiveProposal | null {
  const normalized = normalizePrimitiveProposalName(candidate.phrase);
  return existing.find(item => item.normalized_name === normalized) ?? null;
}
