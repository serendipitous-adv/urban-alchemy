import {
  GLASSHOUSE_SYMBOLS, createGlasshouseScenario, possibleSequences,
  resolveGlasshouseOperation, glasshouseGroupWinner,
  type GlasshouseScenario, type GlasshouseSymbol, type GlasshouseClue
} from "./glasshouse-engine";

export type GlasshouseSeat = { id: string; name: string; human: boolean; seat: number };
export type GlasshouseMessage = { id: number; from: string; to: string | null; text: string; operation: number; kind: "public" | "private" | "system" };
export type GlasshouseOperationState = {
  scenario: GlasshouseScenario;
  submissions: Record<string, GlasshouseSymbol[]>;
  resolved: boolean;
  outcome: "opened" | "failed" | null;
  attempted: GlasshouseSymbol[] | null;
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
};
export type GlasshousePlayerView = {
  sessionId: string;
  player: GlasshouseSeat;
  role: "operator" | "infiltrator";
  clue: GlasshouseClue;
  infiltratorSolution: GlasshouseSymbol[] | null;
  operation: number;
  submissions: Record<string, GlasshouseSymbol[]>;
  messages: GlasshouseMessage[];
  openedGates: number;
  finished: boolean;
  winner: "operators" | "infiltrators" | null;
};
export type GlasshouseAction =
  | { type: "public_message"; playerId: string; text: string }
  | { type: "private_message"; playerId: string; targetId: string; text: string }
  | { type: "submit_sequence"; playerId: string; sequence: GlasshouseSymbol[] };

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

export function createGlasshouseSession(seed: number, humans: Array<{ id: string; name: string }>): GlasshouseSession {
  if (!Number.isInteger(seed)) throw new RangeError("A finite integer seed is required.");
  if (!humans.length || humans.length > 10) throw new RangeError("The Glasshouse supports 1–10 human players.");
  if (humans.some(player => !player.id.trim() || !player.name.trim()) || new Set(humans.map(player => player.id)).size !== humans.length) {
    throw new Error("Every human player needs a unique id and a name.");
  }
  const crewSize = Math.max(6, humans.length);
  const seats: GlasshouseSeat[] = humans.map((player, seat) => ({ ...player, human: true, seat }));
  for (let seat = humans.length; seat < crewSize; seat += 1) {
    seats.push({ id: `glasshouse-bot-${seat + 1}`, name: ["Mara Venn", "Ivo Bell", "June Mercer", "Kit Rowan", "Dr. Vale", "Pip Sloane", "Ari North", "Sol Finch", "Nell Grey"][seat % 9], human: false, seat });
  }
  const operations = Array.from({ length: 4 }, (_, index) => ({
    scenario: createGlasshouseScenario(seed + (index + 1) * 7919, humans.length),
    submissions: {} as Record<string, GlasshouseSymbol[]>,
    resolved: false,
    outcome: null,
    attempted: null
  }));
  const session: GlasshouseSession = {
    version: 1, id: `glasshouse-${(seed >>> 0).toString(36)}`, seed, seats, operations,
    currentOperation: 0, messages: [], finished: false, winner: null, nextMessageId: 1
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
    sessionId: session.id, player, role: operation.scenario.players[player.seat].allegiance,
    clue: operation.scenario.players[player.seat].clue,
    infiltratorSolution: operation.scenario.players[player.seat].allegiance === "infiltrator" ? [...operation.scenario.solution] : null,
    operation: session.currentOperation, submissions: { ...operation.submissions },
    messages: privateMessages, openedGates: session.operations.filter(item => item.outcome === "opened").length,
    finished: session.finished, winner: session.winner
  };
}

export function applyGlasshouseAction(session: GlasshouseSession, action: GlasshouseAction): GlasshouseSession {
  if (session.finished) throw new Error("This game has finished.");
  const player = assertPlayer(session, action.playerId);
  if (!player.human) throw new Error("Human actions cannot be submitted for a simulated seat.");
  if (action.type === "public_message" || action.type === "private_message") {
    const text = action.text.trim();
    if (!text || text.length > 500) throw new Error("Messages must contain 1–500 characters.");
    if (current(session).resolved) throw new Error("This operation has already resolved.");
    if (action.type === "private_message") {
      const target = assertPlayer(session, action.targetId);
      if (target.id === player.id) throw new Error("You cannot send a private message to yourself.");
      appendMessage(session, player.id, target.id, text, "private");
    } else appendMessage(session, player.id, null, text, "public");
    return session;
  }
  if (!validSequence(action.sequence)) throw new Error("Choose exactly three valid symbols.");
  if (current(session).submissions[player.id]) throw new Error("You have already submitted for this operation.");
  current(session).submissions[player.id] = [...action.sequence];
  appendMessage(session, player.id, null, "I have submitted my sequence.", "system");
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
  for (const bot of session.seats.filter(seat => !seat.human)) {
    if (operation.submissions[bot.id]) continue;
    const player = operation.scenario.players[bot.seat];
    const publicAlreadyShared = session.messages.some(message => message.operation === session.currentOperation && message.from === bot.id && message.kind === "public");
    if (!publicAlreadyShared) {
      const clue = player.clue;
      const line = clue.kind === "exact"
        ? `${bot.name}: I have an exact reading for position ${clue.position + 1}: ${clue.symbol}. I would be delighted if reality cooperated.`
        : `${bot.name}: Position ${clue.position + 1} is not ${clue.symbol}. I realise this is not glamorous information, but neither is plumbing.`;
      appendMessage(session, bot.id, null, line, "public");
    }
  }
  for (const bot of session.seats.filter(seat => !seat.human)) {
    if (operation.submissions[bot.id]) continue;
    const player = operation.scenario.players[bot.seat];
  }
  return session;
}

export function commitGlasshouseCharacters(session: GlasshouseSession): GlasshouseSession {
  if (session.finished || current(session).resolved) return session;
  const operation = current(session);
  for (const bot of session.seats.filter(seat => !seat.human)) {
    if (operation.submissions[bot.id]) continue;
    const player = operation.scenario.players[bot.seat];
    const sequence = player.allegiance === "operator"
      ? bestOperatorSequence(operation.scenario, session.seats)
      : botAlternative(operation.scenario.solution, session.seed + session.currentOperation, bot.seat);
    operation.submissions[bot.id] = sequence;
    appendMessage(session, bot.id, null, `${bot.name} has submitted a sequence.`, "system");
  }
  resolveIfComplete(session);
  return session;
}
