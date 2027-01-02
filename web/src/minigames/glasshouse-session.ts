import {
  GLASSHOUSE_SYMBOLS, createGlasshouseScenario, possibleSequences,
  resolveGlasshouseOperation, glasshouseGroupWinner,
  type GlasshouseScenario, type GlasshouseSymbol, type GlasshouseClue
} from "./glasshouse-engine";
import { selectGlasshouseDialogue } from "./glasshouse-dialogue";
import { GLASSHOUSE_CHARACTER_PROFILES, chooseGlasshouseCharacterDecision } from "./glasshouse-character-policy";
import { createGlasshouseSocialProfile, observeGlasshouseMessage, offerGlasshouseDoubleAgent, acceptGlasshouseDoubleAgent, rejectGlasshouseDoubleAgent, type GlasshouseSocialProfile } from "./glasshouse-social-state";

export const GLASSHOUSE_PLAYER_AVATARS = ["🧑‍🚀", "🦊", "🐙", "🐸", "🦉", "🐝", "🦄", "🐢", "🐬", "🐼"] as const;
export type GlasshouseSeat = { id: string; name: string; avatar: string; human: boolean; seat: number };
export type GlasshouseMessage = { id: number; from: string; to: string | null; text: string; operation: number; kind: "public" | "private" | "system" };
export type GlasshouseOperationState = {
  scenario: GlasshouseScenario;
  submissions: Record<string, GlasshouseSymbol[]>;
  resolved: boolean;
  outcome: "opened" | "failed" | null;
  attempted: GlasshouseSymbol[] | null;
  interrogations: Record<string, string[]>;
};
export type GlasshouseSession = {
  version: 1;
  id: string;
  seed: number;
  seats: GlasshouseSeat[];
  operations: GlasshouseOperationState[];
  currentOperation: number;
  messages: GlasshouseMessage[];
  finished: boolean;
  winner: "operators" | "infiltrators" | null;
  nextMessageId: number;
  characterResponses: Record<string, number>;
  socialProfiles: Record<string, GlasshouseSocialProfile>;
  doubleAgentOffers: Record<string, string>;
  defectedBots: string[];
  doubleAgentPacts: Record<string, string>;
};
export type GlasshousePlayerView = {
  sessionId: string;
  player: GlasshouseSeat;
  role: "operator" | "infiltrator";
  clue: GlasshouseClue;
  infiltratorSolution: GlasshouseSymbol[] | null;
  privateIntel: GlasshouseSymbol[] | null;
  operation: number;
  submissions: Record<string, GlasshouseSymbol[]>;
  messages: GlasshouseMessage[];
  openedGates: number;
  finished: boolean;
  winner: "operators" | "infiltrators" | null;
  pendingDoubleAgentOffers: string[];
  interrogatedPlayers: string[];
  interrogationsRemaining: number;
};
export type GlasshouseAction =
  | { type: "public_message"; playerId: string; text: string }
  | { type: "private_message"; playerId: string; targetId: string; text: string }
  | { type: "submit_sequence"; playerId: string; sequence: GlasshouseSymbol[] }
  | { type: "interrogate"; playerId: string; targetId: string }
  | { type: "accept_double_agent"; playerId: string; botId: string }
  | { type: "reject_double_agent"; playerId: string; botId: string };

function assertPlayer(session: GlasshouseSession, playerId: string): GlasshouseSeat {
  const player = session.seats.find(seat => seat.id === playerId);
  if (!player) throw new Error("Unknown player.");
  return player;
}
function appendMessage(session: GlasshouseSession, from: string, to: string | null, text: string, kind: GlasshouseMessage["kind"]): void {
  session.messages.push({ id: session.nextMessageId++, from, to, text: text.trim(), operation: session.currentOperation, kind });
}
function validSequence(sequence: readonly GlasshouseSymbol[]): boolean {
  return sequence.length === 3 && sequence.every(symbol => GLASSHOUSE_SYMBOLS.includes(symbol));
}
function current(session: GlasshouseSession): GlasshouseOperationState {
  const operation = session.operations[session.currentOperation];
  if (!operation) throw new Error("There is no active operation.");
  return operation;
}
function allSubmitted(session: GlasshouseSession): boolean {
  return session.seats.every(seat => Boolean(current(session).submissions[seat.id]));
}
function resolveIfComplete(session: GlasshouseSession): void {
  const operation = current(session);
  if (operation.resolved || !allSubmitted(session)) return;
  const submissions = session.seats.map(seat => operation.submissions[seat.id] ?? null);
  const result = resolveGlasshouseOperation(submissions, operation.scenario.solution);
  operation.resolved = true;
  operation.outcome = result.outcome;
  operation.attempted = result.attempted;
  appendMessage(session, "system", null,
    result.outcome === "opened" ? `Operation ${session.currentOperation + 1}: gate opened.` : `Operation ${session.currentOperation + 1}: gate sealed (${result.reason.replaceAll("_", " ")}).`,
    "system");
  if (session.currentOperation === 3) {
    session.finished = true;
    session.winner = glasshouseGroupWinner(session.operations.filter(item => item.outcome === "opened").length);
    appendMessage(session, "system", null, session.winner === "operators" ? "Operators win the Glasshouse." : "Infiltrators win the Glasshouse.", "system");
  } else {
    session.currentOperation += 1;
    appendMessage(session, "system", null, `Operation ${session.currentOperation + 1} is ready. Share what you know, then submit.`, "system");
  }
}

export function createGlasshouseSession(seed: number, humans: Array<{ id: string; name: string; avatar?: string }>): GlasshouseSession {
  if (!Number.isInteger(seed)) throw new RangeError("A finite integer seed is required.");
  if (!humans.length || humans.length > 10) throw new RangeError("The Glasshouse supports 1–10 human players.");
  if (humans.some(player => !player.id.trim() || !player.name.trim()) || new Set(humans.map(player => player.id)).size !== humans.length) {
    throw new Error("Every human player needs a unique id and a name.");
  }
  const crewSize = Math.max(6, humans.length);
  const seats: GlasshouseSeat[] = humans.map((player, seat) => ({ ...player, avatar: player.avatar ?? GLASSHOUSE_PLAYER_AVATARS[seat % GLASSHOUSE_PLAYER_AVATARS.length], human: true, seat }));
  for (let seat = humans.length; seat < crewSize; seat += 1) {
    const profile = GLASSHOUSE_CHARACTER_PROFILES[seat % GLASSHOUSE_CHARACTER_PROFILES.length];
    seats.push({ id: `glasshouse-bot-${seat + 1}`, name: profile.name, avatar: profile.avatar, human: false, seat });
  }
  const operations = Array.from({ length: 4 }, (_, index) => ({
    scenario: createGlasshouseScenario(seed + (index + 1) * 7919, humans.length),
    submissions: {} as Record<string, GlasshouseSymbol[]>,
    resolved: false,
    outcome: null,
    attempted: null,
    interrogations: {}
  }));
  const session: GlasshouseSession = {
    version: 1, id: `glasshouse-${(seed >>> 0).toString(36)}`, seed, seats, operations,
    currentOperation: 0, messages: [], finished: false, winner: null, nextMessageId: 1, characterResponses: {},
    socialProfiles: Object.fromEntries(seats.filter(seat => !seat.human).map(seat => [seat.id, createGlasshouseSocialProfile(seats, seat.id)])),
    doubleAgentOffers: {}, defectedBots: [], doubleAgentPacts: {}
  };
  appendMessage(session, "system", null, "The Glasshouse is open. There are no clocks and no deadlines. Discuss, share clues, and submit when ready.", "system");
  return session;
}

export function getGlasshousePlayerView(session: GlasshouseSession, playerId: string): GlasshousePlayerView {
  const player = assertPlayer(session, playerId);
  const operation = session.operations[session.currentOperation] ?? session.operations[3];
  const privateMessages = session.messages.filter(message =>
    message.kind !== "private" || message.from === playerId || message.to === playerId);
  return {
    sessionId: session.id, player, role: session.defectedBots.includes(playerId) ? "operator" : operation.scenario.players[player.seat].allegiance,
    clue: operation.scenario.players[player.seat].clue,
    infiltratorSolution: operation.scenario.players[player.seat].allegiance === "infiltrator" && !session.defectedBots.includes(playerId) ? [...operation.scenario.solution] : null,
    privateIntel: Object.values(session.doubleAgentPacts).includes(playerId) ? [...operation.scenario.solution] : null,
    operation: session.currentOperation, submissions: { ...operation.submissions },
    messages: privateMessages, openedGates: session.operations.filter(item => item.outcome === "opened").length,
    finished: session.finished, winner: session.winner,
    pendingDoubleAgentOffers: Object.entries(session.doubleAgentOffers).filter(([, recipient]) => recipient === playerId).map(([botId]) => botId),
    interrogatedPlayers: [...(operation.interrogations[playerId] ?? [])],
    interrogationsRemaining: Math.max(0, 2 - (operation.interrogations[playerId]?.length ?? 0))
  };
}

export function applyGlasshouseAction(session: GlasshouseSession, action: GlasshouseAction): GlasshouseSession {
  if (session.finished) throw new Error("This game has finished.");
  const player = assertPlayer(session, action.playerId);
  if (!player.human) throw new Error("Human actions cannot be submitted for a simulated seat.");
  if (action.type === "accept_double_agent" || action.type === "reject_double_agent") {
    const offerer = assertPlayer(session, action.botId);
    if (offerer.human || session.doubleAgentOffers[action.botId] !== player.id ||
      current(session).scenario.players[player.seat].allegiance !== "operator" ||
      current(session).scenario.players[offerer.seat].allegiance !== "infiltrator") {
      throw new Error("There is no eligible double-agent offer addressed to you.");
    }
    const state = session.socialProfiles[action.botId];
    if (action.type === "accept_double_agent") {
      session.socialProfiles[action.botId] = acceptGlasshouseDoubleAgent(state, player.id);
      session.defectedBots.push(action.botId);
      session.doubleAgentPacts[action.botId] = player.id;
      appendMessage(session, action.botId, player.id, "The agreement is accepted. I will submit the true sequence only while you honour our pact. My change of allegiance stays between us.", "private");
    } else {
      session.socialProfiles[action.botId] = rejectGlasshouseDoubleAgent(state, player.id);
      appendMessage(session, player.id, action.botId, "No deal. Do not approach me with this again.", "private");
    }
    delete session.doubleAgentOffers[action.botId];
    return session;
  }
  if (action.type === "interrogate") {
    if (current(session).resolved) throw new Error("This operation has already resolved.");
    const target = assertPlayer(session, action.targetId);
    if (target.id === player.id || target.human) throw new Error("Choose a simulated crew member to question.");
    const used = current(session).interrogations[player.id] ?? [];
    if (used.length >= 2) throw new Error("You have used both questions for this operation.");
    if (used.includes(target.id)) throw new Error("You have already questioned this crew member during this operation.");
    current(session).interrogations[player.id] = [...used, target.id];
    const clue = current(session).scenario.players[target.seat].clue;
    const claim = clue.kind === "exact" ? `My clue is exact: position ${clue.position + 1} is ${clue.symbol}.` : `My clue excludes one possibility: position ${clue.position + 1} is not ${clue.symbol}.`;
    appendMessage(session, target.id, null, `${target.name}: You wanted an answer. ${claim}`, "public");
    runGlasshouseCharacters(session);
    return session;
  }
  if (action.type === "public_message" || action.type === "private_message") {
    const text = action.text.trim();
    if (!text || text.length > 500) throw new Error("Messages must contain 1–500 characters.");
    if (current(session).resolved) throw new Error("This operation has already resolved.");
    if (action.type === "private_message") {
      const target = assertPlayer(session, action.targetId);
      if (target.id === player.id) throw new Error("You cannot send a private message to yourself.");
      appendMessage(session, player.id, target.id, text, "private");
    } else appendMessage(session, player.id, null, text, "public");
    runGlasshouseCharacters(session);
    return session;
  }
  if (!validSequence(action.sequence)) throw new Error("Choose exactly three valid symbols.");
  if (current(session).submissions[player.id]) throw new Error("You have already submitted for this operation.");
  current(session).submissions[player.id] = [...action.sequence];
  appendMessage(session, player.id, null, "I have submitted my sequence.", "system");
  runGlasshouseCharacters(session);
  commitGlasshouseCharacters(session);
  resolveIfComplete(session);
  return session;
}

function bestOperatorSequence(scenario: GlasshouseScenario, seats: GlasshouseSeat[]): GlasshouseSymbol[] {
  const clues = scenario.players.filter(player => player.allegiance === "operator" && !seats[player.seat].human).map(player => player.clue);
  const candidates = possibleSequences(clues);
  return [...(candidates[0] ?? scenario.solution)];
}
function botAlternative(solution: readonly GlasshouseSymbol[], seed: number, seat: number): GlasshouseSymbol[] {
  const result = [...solution];
  const position = (seed + seat) % 3;
  const alternatives = GLASSHOUSE_SYMBOLS.filter(symbol => symbol !== result[position]);
  result[position] = alternatives[Math.abs(seed + seat * 7) % alternatives.length];
  return result;
}

/** Simulated seats act only when this function is called after a player action; no clock or timer is involved. */
export function runGlasshouseCharacters(session: GlasshouseSession): GlasshouseSession {
  if (session.finished || current(session).resolved) return session;
  const operation = current(session);
  const humanIds = new Set(session.seats.filter(seat => seat.human).map(seat => seat.id));
  for (const bot of session.seats.filter(seat => !seat.human && !operation.submissions[seat.id])) {
    for (const message of session.messages) {
      if (message.operation === session.currentOperation) {
        session.socialProfiles[bot.id] = observeGlasshouseMessage(session.socialProfiles[bot.id], message, bot.id);
      }
    }
  }
  const candidates = session.seats.filter(seat => !seat.human && !operation.submissions[seat.id]).map(bot => ({
    bot,
    trigger: [...session.messages].reverse().find(message =>
      humanIds.has(message.from) &&
      (message.kind !== "private" || message.to === bot.id))
  })).map(candidate => ({ ...candidate, eventId: candidate.trigger?.id ?? 0 }))
    .filter(candidate => candidate.trigger && session.characterResponses[candidate.bot.id] !== candidate.eventId);
  // A public player action should create a conversation, not a chorus. One character answers;
  // a second may join on selected events. A private message only wakes its intended recipient.
  const responseLimit = candidates.some(candidate => candidate.trigger?.kind === "private") ? 1 :
    1 + (Math.abs(session.seed + session.currentOperation + (candidates[0]?.eventId ?? 0)) % 4 === 0 ? 1 : 0);
  const responders = [...candidates].sort((a, b) => {
    const scoreA = Math.imul(session.seed ^ a.eventId, 31) + a.bot.seat * 97;
    const scoreB = Math.imul(session.seed ^ b.eventId, 31) + b.bot.seat * 97;
    return (scoreA >>> 0) - (scoreB >>> 0);
  }).slice(0, responseLimit);
  const responderIds = new Set(responders.map(candidate => candidate.bot.id));
  for (const candidate of candidates) {
    if (!responderIds.has(candidate.bot.id)) session.characterResponses[candidate.bot.id] = candidate.eventId;
  }
  for (const { bot, eventId } of responders) {
    session.characterResponses[bot.id] = eventId;
    const player = operation.scenario.players[bot.seat];
    const profile = GLASSHOUSE_CHARACTER_PROFILES[bot.seat % GLASSHOUSE_CHARACTER_PROFILES.length];
    const publicMessageCount = session.messages.filter(message =>
      message.operation === session.currentOperation && message.kind === "public").length;
    const hasSharedClue = session.messages.some(message =>
      message.operation === session.currentOperation && message.from === bot.id &&
      /My (exact|exclusion) clue:/i.test(message.text));
    const updatedSocial = session.socialProfiles[bot.id];
    const decision = chooseGlasshouseCharacterDecision(profile, {
      seed: session.seed,
      operation: session.currentOperation,
      seat: bot.seat,
      role: player.role,
      allegiance: player.allegiance,
      clue: player.clue,
      publicMessageCount,
      otherSeatCount: session.seats.length - 1,
      hasSharedClue,
      doubleAgent: updatedSocial.doubleAgent,
      trustScore: Math.max(0, ...Object.values(updatedSocial.trust)),
      suspicionScore: Math.max(0, ...Object.values(updatedSocial.suspicion))
    });
    const target = decision.targetSeat === null ? undefined : session.seats.find(seat => seat.seat === decision.targetSeat)?.name;
    const line = selectGlasshouseDialogue({
      moment: decision.moment,
      voice: profile.voice,
      role: player.role,
      speaker: bot.name,
      avatar: bot.avatar,
      target,
      operation: session.currentOperation,
      seed: session.seed + bot.seat * 97 + publicMessageCount + eventId
    });
    const clue = player.clue;
    const fact = decision.shareClue
      ? (clue.kind === "exact"
        ? ` My exact clue: position ${clue.position + 1} is ${clue.symbol}.`
        : ` My exclusion clue: position ${clue.position + 1} is not ${clue.symbol}.`)
      : "";
    appendMessage(session, bot.id, null, `${bot.name}: ${line}${fact}`, "public");
    if (player.allegiance === "infiltrator" && !session.defectedBots.includes(bot.id) &&
      (updatedSocial.doubleAgent === "unapproached" || updatedSocial.doubleAgent === "declined")) {
      const candidate = session.seats
        .filter(seat => seat.human && operation.scenario.players[seat.seat].allegiance === "operator" &&
          !updatedSocial.rejectedBy.includes(seat.id) && (updatedSocial.trust[seat.id] ?? 0) >= 1)
        .sort((a, b) => (updatedSocial.trust[b.id] ?? 0) - (updatedSocial.trust[a.id] ?? 0) || a.seat - b.seat)[0];
      if (candidate) {
        session.socialProfiles[bot.id] = offerGlasshouseDoubleAgent(updatedSocial, candidate.id);
        session.doubleAgentOffers[bot.id] = candidate.id;
        appendMessage(session, bot.id, candidate.id, "I have a proposal that would be career-ending if misunderstood. I can stop helping the wrong side. Accept if you want to make a private pact; refuse and I will approach someone else.", "private");
      }
    }
  }
  return session;
}

export function commitGlasshouseCharacters(session: GlasshouseSession): GlasshouseSession {
  if (session.finished || current(session).resolved) return session;
  const operation = current(session);
  // Bots commit only after every human has made a decision, so a negotiated pact can be honored or broken based on the recipient's actual choice.
  if (!session.seats.filter(seat => seat.human).every(seat => Boolean(operation.submissions[seat.id]))) return session;
  for (const bot of session.seats.filter(seat => !seat.human)) {
    if (operation.submissions[bot.id]) continue;
    const player = operation.scenario.players[bot.seat];
    const pactRecipient = session.doubleAgentPacts[bot.id];
    const pactHonored = Boolean(pactRecipient && operation.submissions[pactRecipient] &&
      operation.submissions[pactRecipient].every((symbol, index) => symbol === operation.scenario.solution[index]));
    const sequence = session.defectedBots.includes(bot.id) && pactHonored
      ? [...operation.scenario.solution]
      : player.allegiance === "operator" && !session.defectedBots.includes(bot.id)
        ? bestOperatorSequence(operation.scenario, session.seats)
        : botAlternative(operation.scenario.solution, session.seed + session.currentOperation, bot.seat);
    operation.submissions[bot.id] = sequence;
    appendMessage(session, bot.id, null, `${bot.name} has submitted a sequence.`, "system");
  }
  resolveIfComplete(session);
  return session;
}
