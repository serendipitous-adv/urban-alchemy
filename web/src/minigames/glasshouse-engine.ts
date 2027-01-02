export const GLASSHOUSE_SYMBOLS = ["◆", "●", "▲", "■", "★"] as const;
export type GlasshouseSymbol = typeof GLASSHOUSE_SYMBOLS[number];
export type GlasshouseRole = "navigator" | "decoder" | "engineer" | "analyst" | "liaison";
export type GlasshouseAllegiance = "operator" | "infiltrator";

export type GlasshouseClue =
  | { kind: "exact"; position: 0 | 1 | 2; symbol: GlasshouseSymbol }
  | { kind: "exclude"; position: 0 | 1 | 2; symbol: GlasshouseSymbol };

export type GlasshousePlayer = {
  seat: number;
  role: GlasshouseRole;
  allegiance: GlasshouseAllegiance;
  clue: GlasshouseClue;
};

export type GlasshouseScenario = {
  version: 1;
  seed: number;
  crewSize: number;
  infiltratorCount: number;
  solution: [GlasshouseSymbol, GlasshouseSymbol, GlasshouseSymbol];
  players: GlasshousePlayer[];
};

const ROLES: GlasshouseRole[] = ["navigator", "decoder", "engineer", "analyst", "liaison"];
const SYMBOL_ORDER = new Map<GlasshouseSymbol, number>(GLASSHOUSE_SYMBOLS.map((symbol, index) => [symbol, index] as const));

function makeRandom(seed: number): () => number {
  let state = (seed >>> 0) || 0x6d2b79f5;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function glasshouseCrewSize(humanPlayers: number): number {
  if (!Number.isInteger(humanPlayers) || humanPlayers < 1 || humanPlayers > 10) {
    throw new RangeError("The Glasshouse supports 1–10 human players.");
  }
  return Math.max(6, humanPlayers);
}

export function glasshouseInfiltratorCount(crewSize: number): number {
  if (!Number.isInteger(crewSize) || crewSize < 6 || crewSize > 10) {
    throw new RangeError("The Glasshouse crew must contain 6–10 players.");
  }
  return crewSize >= 8 ? 2 : 1;
}

export function clueMatches(clue: GlasshouseClue, sequence: readonly GlasshouseSymbol[]): boolean {
  const value = sequence[clue.position];
  return clue.kind === "exact" ? value === clue.symbol : value !== clue.symbol;
}

export function possibleSequences(clues: readonly GlasshouseClue[]): [GlasshouseSymbol, GlasshouseSymbol, GlasshouseSymbol][] {
  const results: [GlasshouseSymbol, GlasshouseSymbol, GlasshouseSymbol][] = [];
  for (const first of GLASSHOUSE_SYMBOLS) {
    for (const second of GLASSHOUSE_SYMBOLS) {
      for (const third of GLASSHOUSE_SYMBOLS) {
        const candidate: [GlasshouseSymbol, GlasshouseSymbol, GlasshouseSymbol] = [first, second, third];
        if (clues.every(clue => clueMatches(clue, candidate))) results.push(candidate);
      }
    }
  }
  return results;
}

/**
 * Creates a reproducible, validated operation scenario.
 * Three distinct loyal players receive one exact position clue each.
 * Remaining loyal players receive one truthful exclusion clue.
 * Each infiltrator receives one false exact clue and the true solution.
 */
export function createGlasshouseScenario(seed: number, humanPlayers = 1): GlasshouseScenario {
  if (!Number.isInteger(seed) || !Number.isFinite(seed)) throw new RangeError("A finite integer seed is required.");
  const crewSize = glasshouseCrewSize(humanPlayers);
  const infiltratorCount = glasshouseInfiltratorCount(crewSize);
  const random = makeRandom(seed);
  const solution = Array.from({ length: 3 }, () => GLASSHOUSE_SYMBOLS[Math.floor(random() * GLASSHOUSE_SYMBOLS.length)]) as [GlasshouseSymbol, GlasshouseSymbol, GlasshouseSymbol];

  const seats = shuffled(Array.from({ length: crewSize }, (_, index) => index), random);
  const infiltrators = new Set(seats.slice(0, infiltratorCount));
  const operatorSeats = seats.slice(infiltratorCount);
  const exactSeats = shuffled(operatorSeats, random).slice(0, 3);
  const exactPositionBySeat = new Map<number, 0 | 1 | 2>();
  shuffled([0, 1, 2] as const, random).forEach((position, index) => exactPositionBySeat.set(exactSeats[index], position));

  const players: GlasshousePlayer[] = Array.from({ length: crewSize }, (_, seat) => {
    const role = ROLES[seat % ROLES.length];
    if (infiltrators.has(seat)) {
      const position = Math.floor(random() * 3) as 0 | 1 | 2;
      const alternatives = GLASSHOUSE_SYMBOLS.filter(symbol => symbol !== solution[position]);
      const falseSymbol = alternatives[Math.floor(random() * alternatives.length)];
      return { seat, role, allegiance: "infiltrator", clue: { kind: "exact", position, symbol: falseSymbol } };
    }
    const exactPosition = exactPositionBySeat.get(seat);
    if (exactPosition !== undefined) {
      return { seat, role, allegiance: "operator", clue: { kind: "exact", position: exactPosition, symbol: solution[exactPosition] } };
    }
    const position = Math.floor(random() * 3) as 0 | 1 | 2;
    const excluded = shuffled(GLASSHOUSE_SYMBOLS.filter(symbol => symbol !== solution[position]), random)[0];
    return { seat, role, allegiance: "operator", clue: { kind: "exclude", position, symbol: excluded } };
  });

  const loyalClues = players.filter(player => player.allegiance === "operator").map(player => player.clue);
  const solutions = possibleSequences(loyalClues);
  if (solutions.length !== 1 || solutions[0].some((symbol, index) => symbol !== solution[index])) {
    throw new Error("Scenario validation failed: loyal clues must identify exactly one sequence.");
  }
  for (const player of players) {
    if (player.allegiance === "operator" && !clueMatches(player.clue, solution)) {
      throw new Error("Scenario validation failed: an Operator clue is not truthful.");
    }
    if (player.allegiance === "infiltrator" && clueMatches(player.clue, solution)) {
      throw new Error("Scenario validation failed: an infiltrator clue must be false.");
    }
    if (possibleSequences([player.clue]).length < 2) {
      throw new Error("Scenario validation failed: an individual clue cannot reveal the full sequence.");
    }
  }

  return { version: 1, seed, crewSize, infiltratorCount, solution, players };
}

export function resolveGlasshouseOperation(
  submissions: readonly (readonly GlasshouseSymbol[] | null)[],
  solution: readonly GlasshouseSymbol[],
): { outcome: "opened" | "failed"; attempted: GlasshouseSymbol[] | null; counts: Record<string, number>; reason: "correct_plurality" | "wrong_plurality" | "tie" | "no_submissions" } {
  const counts: Record<string, number> = {};
  for (const submission of submissions) {
    if (!submission) continue;
    if (submission.length !== 3 || submission.some(symbol => !GLASSHOUSE_SYMBOLS.includes(symbol))) continue;
    const key = submission.join("");
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return { outcome: "failed", attempted: null, counts, reason: "no_submissions" };
  if (entries.length > 1 && entries[0][1] === entries[1][1]) {
    return { outcome: "failed", attempted: null, counts, reason: "tie" };
  }
  const attempted = [...entries[0][0]] as GlasshouseSymbol[];
  const correct = attempted.length === solution.length && attempted.every((symbol, index) => symbol === solution[index]);
  return { outcome: correct ? "opened" : "failed", attempted, counts, reason: correct ? "correct_plurality" : "wrong_plurality" };
}

export function glasshouseGroupWinner(openedGates: number): "operators" | "infiltrators" {
  if (!Number.isInteger(openedGates) || openedGates < 0 || openedGates > 4) {
    throw new RangeError("Opened gate count must be between 0 and 4.");
  }
  return openedGates >= 3 ? "operators" : "infiltrators";
}

export function glasshouseSymbolOrder(symbol: GlasshouseSymbol): number {
  return SYMBOL_ORDER.get(symbol) ?? -1;
}
