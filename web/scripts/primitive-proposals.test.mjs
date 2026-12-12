import test from "node:test";
import assert from "node:assert/strict";
import { discoverPrimitiveCandidates } from "../src/quests/primitive-discovery.ts";
import {
  buildPrimitiveProposalInput,
  findExactPrimitiveProposalMatch,
  getPrimitiveProposalDisposition,
  normalizePrimitiveProposalName
} from "../src/quests/primitive-proposals.ts";

const candidate = discoverPrimitiveCandidates("I want people to practice tai chi together")[0];

test("normalizes equivalent spelling for exact duplicate checks", () => {
  assert.equal(normalizePrimitiveProposalName("  Practice  Tai-Chi "), "practice tai chi");
});

test("builds a non-executable proposal from the original quest wording", () => {
  const proposal = buildPrimitiveProposalInput(candidate, "I want people to practice tai chi together", "user-1");
  assert.equal(proposal.name, "practice tai chi");
  assert.equal(proposal.normalized_name, "practice tai chi");
  assert.match(proposal.description, /unvalidated suggestion/);
  assert.equal(proposal.example_quest, "I want people to practice tai chi together");
  assert.equal(proposal.status, "received");
});

test("matches exact normalized proposal names but not merely related activities", () => {
  const existing = [
    { id: "p1", status: "received", normalized_name: "practice tai chi" },
    { id: "p2", status: "received", normalized_name: "teach tai chi" }
  ];
  assert.equal(findExactPrimitiveProposalMatch(candidate, existing)?.id, "p1");
  assert.equal(findExactPrimitiveProposalMatch(candidate, existing.slice(1)), null);
});

test("reuses active proposals and does not silently resubmit declined proposals", () => {
  assert.deepEqual(getPrimitiveProposalDisposition(null), { kind: "submit" });
  assert.deepEqual(getPrimitiveProposalDisposition({ id: "p1", status: "under_review" }), {
    kind: "already-submitted", proposalId: "p1", status: "under_review"
  });
  assert.deepEqual(getPrimitiveProposalDisposition({ id: "p2", status: "declined" }), {
    kind: "previously-declined", proposalId: "p2"
  });
});
