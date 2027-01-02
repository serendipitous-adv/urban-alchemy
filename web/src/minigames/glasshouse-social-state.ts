import type { GlasshouseMessage, GlasshouseSeat } from "./glasshouse-session";

export type GlasshouseDoubleAgentStatus = "unapproached" | "offer_pending" | "declined" | "defected";
export type GlasshouseSocialProfile = {
  trust: Record<string, number>;
  suspicion: Record<string, number>;
  memory: number[];
  doubleAgent: GlasshouseDoubleAgentStatus;
  offeredTo: string | null;
  rejectedBy: string[];
  claims: Record<string, string[]>;
};

export function createGlasshouseSocialProfile(seats: readonly GlasshouseSeat[], selfId: string): GlasshouseSocialProfile {
  const trust: Record<string, number> = {};
  const suspicion: Record<string, number> = {};
  for (const seat of seats) if (seat.id !== selfId) {
    trust[seat.id] = 0;
    suspicion[seat.id] = 0;
  }
  return { trust, suspicion, memory: [], doubleAgent: "unapproached", offeredTo: null, rejectedBy: [], claims: {} };
}

const clamp = (value: number) => Math.max(-5, Math.min(5, value));

/** Records only messages this character is entitled to see. Memory stores event IDs, not hidden scenario data. */
export function observeGlasshouseMessage(
  state: GlasshouseSocialProfile,
  message: GlasshouseMessage,
  selfId: string
): GlasshouseSocialProfile {
  if (state.memory.includes(message.id)) return state;
  if (message.kind === "private" && message.from !== selfId && message.to !== selfId) return state;
  const next: GlasshouseSocialProfile = {
    trust: { ...state.trust }, suspicion: { ...state.suspicion },
    memory: [...state.memory, message.id], doubleAgent: state.doubleAgent,
    offeredTo: state.offeredTo, rejectedBy: [...state.rejectedBy], claims: { ...state.claims }
  };
  const other = message.from === selfId ? message.to : message.from;
  if (!other || other === selfId || !(other in next.trust)) return next;
  const text = message.text.toLowerCase();
  if (/exact clue:|exclusion clue:/.test(text)) {
    next.trust[other] = clamp(next.trust[other] + 1);
    const match = text.match(/position\s+(\d+)\s+(is not|is)\s+([◆●▲■★])/i);
    if (match) {
      const kind = match[2] === "is not" ? "exclude" : "exact";
      const claim = match[1] + ":" + match[3] + ":" + kind;
      const prior = next.claims[other] ?? [];
      const contradicted = prior.some(item => {
        const [position, symbol, priorKind] = item.split(":");
        return position === match[1] && symbol === match[3] && priorKind !== kind;
      });
      if (contradicted) {
        next.suspicion[other] = clamp(next.suspicion[other] + 2);
        next.trust[other] = clamp(next.trust[other] - 2);
      }
      next.claims[other] = [...prior, claim];
    }
  }
  if (/i accuse|you're lying|you are lying|doesn't match|contradict/.test(text)) {
    next.suspicion[other] = clamp(next.suspicion[other] + 1);
    next.trust[other] = clamp(next.trust[other] - 1);
  }
  if (/i admit|i was wrong|correction:/.test(text)) {
    next.trust[other] = clamp(next.trust[other] + 1);
    next.suspicion[other] = clamp(next.suspicion[other] - 1);
  }
  return next;
}

export function offerGlasshouseDoubleAgent(state: GlasshouseSocialProfile, targetId: string): GlasshouseSocialProfile {
  if (!["unapproached", "declined"].includes(state.doubleAgent) || !Object.prototype.hasOwnProperty.call(state.trust, targetId) || state.rejectedBy.includes(targetId)) throw new Error("A double-agent offer cannot be made in this state.");
  return { ...state, doubleAgent: "offer_pending", offeredTo: targetId };
}

export function acceptGlasshouseDoubleAgent(state: GlasshouseSocialProfile, acceptingPlayerId: string): GlasshouseSocialProfile {
  if (state.doubleAgent !== "offer_pending" || state.offeredTo !== acceptingPlayerId) throw new Error("There is no double-agent offer for this player.");
  return { ...state, doubleAgent: "defected", offeredTo: null };
}

export function rejectGlasshouseDoubleAgent(state: GlasshouseSocialProfile, rejectingPlayerId: string): GlasshouseSocialProfile {
  if (state.doubleAgent !== "offer_pending" || state.offeredTo !== rejectingPlayerId) throw new Error("There is no double-agent offer for this player.");
  return { ...state, doubleAgent: "declined", offeredTo: null, rejectedBy: [...state.rejectedBy, rejectingPlayerId] };
}
