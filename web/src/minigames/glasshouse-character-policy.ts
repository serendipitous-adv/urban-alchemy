import type { GlasshouseAllegiance, GlasshouseClue, GlasshouseRole } from "./glasshouse-engine";
import type { GlasshouseMoment, GlasshouseVoice } from "./glasshouse-dialogue";

export type GlasshouseCharacterProfile = {
  name: string;
  avatar: string;
  voice: GlasshouseVoice;
  temperament: "methodical" | "dry" | "warm" | "grandiose" | "skeptical" | "diplomatic" | "blunt" | "curious" | "wary";
  objective: "verify" | "connect" | "lead" | "disrupt" | "protect" | "observe";
  riskTolerance: number;
};

export type GlasshouseCharacterDecision = {
  intent: "share_clue" | "ask" | "challenge" | "propose" | "ally" | "deflect";
  moment: GlasshouseMoment;
  targetSeat: number | null;
  shareClue: boolean;
};

export const GLASSHOUSE_CHARACTER_PROFILES: readonly GlasshouseCharacterProfile[] = [
  { name: "Mara Venn", avatar: "🗂️", voice: "procedural", temperament: "methodical", objective: "verify", riskTolerance: 2 },
  { name: "Ivo Bell", avatar: "🫥", voice: "understated", temperament: "dry", objective: "observe", riskTolerance: 1 },
  { name: "June Mercer", avatar: "🌼", voice: "earnest", temperament: "warm", objective: "connect", riskTolerance: 3 },
  { name: "Kit Rowan", avatar: "🎩", voice: "theatrical", temperament: "grandiose", objective: "lead", riskTolerance: 4 },
  { name: "Dr. Vale", avatar: "🧐", voice: "contrarian", temperament: "skeptical", objective: "disrupt", riskTolerance: 5 },
  { name: "Pip Sloane", avatar: "🧷", voice: "procedural", temperament: "diplomatic", objective: "protect", riskTolerance: 2 },
  { name: "Ari North", avatar: "🪨", voice: "understated", temperament: "blunt", objective: "verify", riskTolerance: 3 },
  { name: "Sol Finch", avatar: "🐦", voice: "earnest", temperament: "curious", objective: "connect", riskTolerance: 4 },
  { name: "Nell Grey", avatar: "🦇", voice: "theatrical", temperament: "wary", objective: "observe", riskTolerance: 1 }
];

export type GlasshousePolicyContext = {
  seed: number;
  operation: number;
  seat: number;
  role: GlasshouseRole;
  allegiance: GlasshouseAllegiance;
  clue: GlasshouseClue;
  publicMessageCount: number;
  otherSeatCount: number;
  hasSharedClue: boolean;
  trust?: Record<string, number>;
  suspicion?: Record<string, number>;
  doubleAgent?: "unapproached" | "offer_pending" | "declined" | "defected";
  trustScore?: number;
  suspicionScore?: number;
};

function stableRoll(context: GlasshousePolicyContext): number {
  const raw = Math.imul(context.seed ^ (context.operation + 17), 31) +
    Math.imul(context.seat + 11, 131) + context.publicMessageCount * 19 +
    context.role.length * 7 + (context.allegiance === "infiltrator" ? 23 : 0);
  return (raw >>> 0) % 100;
}

/** Deterministic, event-driven policy. It never reads wall-clock time or hidden data it is not entitled to know. */
export function chooseGlasshouseCharacterDecision(
  profile: GlasshouseCharacterProfile,
  context: GlasshousePolicyContext
): GlasshouseCharacterDecision {
  const temperamentBias: Record<GlasshouseCharacterProfile["temperament"], number> = {
    methodical: 3, dry: 11, warm: 17, grandiose: 23, skeptical: 29,
    diplomatic: 7, blunt: 31, curious: 13, wary: 19
  };
  const socialPressure = (context.suspicionScore ?? 0) * 9 - (context.trustScore ?? 0) * 5;
  const roll = (stableRoll(context) + profile.riskTolerance * 7 + temperamentBias[profile.temperament] + socialPressure) % 100;
  const targetSeat = context.otherSeatCount > 0
    ? (context.seat + 1 + (roll % context.otherSeatCount)) % (context.otherSeatCount + 1)
    : null;
  const volunteerThreshold = profile.objective === "connect" ? 18 : 28;
  if (!context.hasSharedClue && (profile.objective === "verify" || profile.objective === "protect" || roll < volunteerThreshold)) {
    return { intent: "share_clue", moment: "proposal", targetSeat: null, shareClue: true };
  }
  if (context.allegiance === "infiltrator") {
    const challengeThreshold = profile.objective === "disrupt" ? 52 : 38 + profile.riskTolerance * 2;
    const deflectThreshold = profile.objective === "observe" ? 82 : 72;
    if (context.doubleAgent === "offer_pending") return { intent: "deflect", moment: "deflection", targetSeat, shareClue: false };
    if (roll < challengeThreshold) return { intent: "challenge", moment: "disagreement", targetSeat, shareClue: false };
    if (roll < deflectThreshold) return { intent: "deflect", moment: "deflection", targetSeat, shareClue: false };
    return { intent: "ally", moment: "alliance", targetSeat, shareClue: false };
  }
  const askThreshold = profile.temperament === "curious" ? 48 : 38;
  const proposalThreshold = profile.objective === "lead" ? 72 : 64;
  const allianceThreshold = profile.objective === "connect" || profile.temperament === "diplomatic" || profile.temperament === "warm" ? 94 : 84;
  if (roll < askThreshold) return { intent: "ask", moment: "uncertainty", targetSeat, shareClue: false };
  if (roll < proposalThreshold) return { intent: "propose", moment: "proposal", targetSeat: null, shareClue: false };
  if (roll < allianceThreshold) return { intent: "ally", moment: "alliance", targetSeat, shareClue: false };
  return { intent: "challenge", moment: "suspicion", targetSeat, shareClue: false };
}
