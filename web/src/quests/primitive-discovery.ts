export type PrimitiveCandidateStatus =
  | "encountered" | "candidate" | "clustered" | "validated" | "available";

export type PrimitiveCandidate = {
  id: string;
  phrase: string;
  normalizedPhrase: string;
  evidence: string;
  status: PrimitiveCandidateStatus;
  matchedPrimitiveId: string | null;
  confidence: "tentative";
};

export type PrimitiveCandidateCluster = {
  key: string;
  phrase: string;
  occurrences: number;
  examples: string[];
  candidateIds: string[];
};

export type PrimitiveRelationship = {
  source: string;
  relation: string;
  target: string;
};

export type PrimitiveParameterDefinition = {
  id: string;
  label: string;
  type: "text" | "number" | "boolean" | "date" | "choice";
  required: boolean;
};

export type QuestPrimitiveDefinition = {
  id: string;
  canonicalName: string;
  aliases: string[];
  category: string;
  description: string;
  inputs: PrimitiveParameterDefinition[];
  outputs: PrimitiveParameterDefinition[];
  relationships: PrimitiveRelationship[];
  compatibleWith: string[];
  prerequisites: string[];
  execution: { mode: "declarative" | "reviewed-adapter"; adapterId?: string };
  version: number;
  status: "candidate" | "approved" | "deprecated";
};

/**
 * Candidate discovery is deliberately conservative. It only examines explicit
 * action slots ("I want to…", "people should…", etc.); it does not guess that
 * an unfamiliar noun or adjective is an activity.
 */
const actionSlotPatterns = [
  /\b(?:i want (?:people )?to|we want to|people should|players should|participants should|please)\s+([a-z][a-z -]{1,80})/i,
  /\b(?:try to|plan to|hope to|need to)\s+([a-z][a-z -]{1,80})/i
];

const stopWords = new Set([
  "a", "an", "the", "some", "something", "someone", "everyone", "people",
  "with", "for", "at", "in", "on", "by", "from", "through", "together",
  "and", "or", "but", "so", "because", "that", "which", "who", "where",
  "before", "after", "during", "while", "without", "using", "their", "our"
]);

const knownActionTerms = new Set([
  "organize", "organise", "host", "coordinate", "arrange", "plan", "facilitate", "discover", "interview", "examine", "collect", "meet", "play", "present", "document",
  "create", "make", "build", "design", "produce", "research", "investigate",
  "study", "explore", "gather", "meet", "clean", "repair", "restore", "fix",
  "plant", "garden", "grow", "share", "help", "assist", "support", "walk", "practice", "train", "rehearse",
  "photograph", "visit", "observe", "teach", "attend", "write", "screen", "set", "put", "discover", "interview", "examine", "collect", "meet", "play", "present", "document", "find", "climb", "draw", "see", "spot", "look"
]);

function normalize(value: string): string {
  return value.toLocaleLowerCase("en-US").normalize("NFKD")
    .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}

function knownPrimitive(phrase: string, catalog: Array<{ id: string; name: string; aliases: string[] }>): { id: string } | undefined {
  const needle = normalize(phrase);
  return catalog.find(item => [item.name, ...item.aliases].some(alias => {
    const candidate = normalize(alias);
    return candidate === needle || candidate.startsWith(needle + " ") || needle.startsWith(candidate + " ");
  }));
}

function actionPhrase(slot: string): string {
  const words = normalize(slot).split(" ").filter(Boolean);
  while (words.length && ["together", "collaboratively", "collectively"].includes(words[0])) words.shift();
  if (words[0] === "work" && words[1] === "together") words.splice(0, words[2] === "to" ? 3 : 2);
  while (words.length && ["to", "try", "plan", "hope", "need"].includes(words[0])) words.shift();
  const first = words[0] ?? "";
  if (!first || stopWords.has(first)) return "";
  const object = words.slice(1).filter((word, index) => !stopWords.has(word) || index === 0).slice(0, 2);
  return [first, ...object].join(" ");
}

export function discoverPrimitiveCandidates(
  idea: string,
  catalog: Array<{ id: string; name: string; aliases: string[] }> = []
): PrimitiveCandidate[] {
  const candidates: PrimitiveCandidate[] = [];
  for (const pattern of actionSlotPatterns) {
    const match = idea.match(pattern);
    if (!match?.[1]) continue;
    const phrase = actionPhrase(match[1]);
    const firstWord = phrase.split(" ")[0] ?? "";
    if (!firstWord || stopWords.has(firstWord)) continue;
    const known = knownPrimitive(phrase, catalog);
    if (known || knownActionTerms.has(firstWord)) continue;
    const normalizedPhrase = normalize(phrase);
    if (normalizedPhrase.length < 3) continue;
    if (candidates.some(item => item.normalizedPhrase === normalizedPhrase)) continue;
    candidates.push({
      id: "candidate:" + normalizedPhrase.replace(/ /g, "-"),
      phrase,
      normalizedPhrase,
      evidence: match[0].trim(),
      status: "candidate",
      matchedPrimitiveId: null,
      confidence: "tentative"
    });
  }
  return candidates;
}

/** Exact normalized action phrases cluster; related but distinct activities do not. */
export function clusterPrimitiveCandidates(
  candidates: PrimitiveCandidate[]
): PrimitiveCandidateCluster[] {
  const groups = new Map<string, PrimitiveCandidate[]>();
  for (const candidate of candidates) {
    const key = candidate.normalizedPhrase;
    const group = groups.get(key) ?? [];
    group.push(candidate);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, group]) => ({
    key,
    phrase: group[0].phrase,
    occurrences: group.length,
    examples: [...new Set(group.map(item => item.evidence))].slice(0, 5),
    candidateIds: group.map(item => item.id)
  }));
}

/**
 * Only approved definitions enter the runtime registry. Candidate definitions
 * remain descriptive data; arbitrary user text can never become executable code.
 */
export function approvedPrimitiveRegistry(
  definitions: QuestPrimitiveDefinition[]
): QuestPrimitiveDefinition[] {
  const byId = new Map<string, QuestPrimitiveDefinition>();
  for (const definition of definitions) {
    if (definition.status !== "approved") continue;
    if (!definition.id || !definition.canonicalName || !Number.isInteger(definition.version) || definition.version < 1) continue;
    if (definition.execution.mode === "reviewed-adapter" && !definition.execution.adapterId) continue;
    byId.set(definition.id, definition);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}
