import { discoverPrimitiveCandidates, type PrimitiveCandidate } from "./primitive-discovery.ts";

export type QuestIntentKind = "action" | "audience" | "experience" | "temporary" | "time_window" | "duration" | "place" | "subject" | "relationship";
export type QuestIntentConcept = { id: string; kind: QuestIntentKind; label: string; evidence: string; explanation: string; confidence: "explicit" | "inferred" };
export type QuestIntentRelation = { subject: string; relation: string; object: string; evidence: string; confidence: "explicit" | "inferred" };
export type QuestIntentInterpretation = {
  concepts: QuestIntentConcept[];
  relations: QuestIntentRelation[];
  primitiveIds: string[];
  primitiveCandidates: PrimitiveCandidate[];
  summary: string;
  needsClarification: boolean;
};

function normalizeIntent(value: string): string {
  return value.toLocaleLowerCase("en-US").normalize("NFKD").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function hasPhrase(text: string, phrase: string): boolean { return (" " + text + " ").includes(" " + phrase + " "); }
function firstMatch(text: string, patterns: RegExp[]): string {
  for (const pattern of patterns) { const match = text.match(pattern); if (match) return match[0]; }
  return "";
}

/**
 * Deterministic, local compositional interpretation.
 * It records concepts and semantic links separately; neither is silently treated
 * as a complete executable quest. Original creator wording remains untouched.
 */
export function interpretQuestIntent(idea: string): QuestIntentInterpretation {
  const text = normalizeIntent(idea);
  const concepts: QuestIntentConcept[] = [];
  const relations: QuestIntentRelation[] = [];
  const primitiveIds = new Set<string>();
  const add = (kind: QuestIntentKind, label: string, evidence: string, explanation: string, confidence: "explicit" | "inferred" = "explicit") => {
    const id = kind + ":" + label.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, "-");
    if (!concepts.some(item => item.id === id)) concepts.push({ id, kind, label, evidence, explanation, confidence });
    return id;
  };
  const link = (subject: string, relation: string, object: string, evidence: string, confidence: "explicit" | "inferred" = "inferred") => {
    if (!relations.some(item => item.subject === subject && item.relation === relation && item.object === object))
      relations.push({ subject, relation, object, evidence, confidence });
  };

  const actionPatterns: [RegExp, string, string, string][] = [
    [/\b(bring (?:the )?(?:neighbors|neighbours|community|people|everyone) together|get (?:the )?(?:neighbors|neighbours|community|people) together|gather)\b/, "Gather", "action.gather", "Bring people together for a shared activity."],
    [/\b(clean ?up|cleanup|clean|pick up litter|remove litter|collect trash|clear rubbish)\b/, "Clean", "action.clean", "Remove litter or improve the condition of a shared place."],
    [/\b(restore|restoration|rehabilitate|revive|repair|fix)\b/, "Restore or repair", "action.build", "Improve or bring something back into good condition."],
    [/\b(organize|organise|host|coordinate|arrange|put on|set up)\b/, "Organize", "action.organize", "Coordinate an event or collective activity."],
    [/\b(create|make|build|design|produce)\b/, "Create", "action.create", "Make or bring something into being."],
    [/\b(practice|train|rehearse)\b/, "Practice", "action.practice", "Practice a skill or activity."],
    [/\b(research|investigate|study|explore)\b/, "Explore or research", "action.research", "Investigate a subject or place."]
  ];
  for (const [pattern, label, primitive, explanation] of actionPatterns) {
    const match = text.match(pattern);
    if (match) { add("action", label, match[0], explanation); primitiveIds.add(primitive); }
  }

  const audienceMatch = firstMatch(text, [/\bneighbors\b/, /\bneighbours\b/, /\bvolunteers\b/, /\bplayers\b/, /\bresidents\b/, /\bcommunity members\b/, /\bpeople\b/, /\beveryone\b/]);
  let audienceId = "";
  if (audienceMatch) {
    const label = /neighbou?r/.test(audienceMatch) ? "Neighbors" : audienceMatch.charAt(0).toUpperCase() + audienceMatch.slice(1);
    audienceId = add("audience", label, audienceMatch, "Who the idea appears to involve; this does not set a player limit.");
  }

  const socialMatch = firstMatch(text, [/\bsocial(?: gathering| event| meetup| meet up)?\b/, /\bcommunity gathering\b/, /\bmeetup\b/, /\bmeet up\b/, /\bget together\b/]);
  if (audienceId && primitiveIds.has("action.gather")) {
    const gatherAction = concepts.find(item => item.kind === "action" && item.label === "Gather");
    if (gatherAction) link(audienceId, "participates in", gatherAction.id, audienceMatch + " + bring together", "explicit");
  }

  if (socialMatch || primitiveIds.has("action.gather")) {
    const id = add("experience", "Social gathering", socialMatch || "bring people together", "A communal experience; this describes the social purpose, not a required schedule or venue.", socialMatch ? "explicit" : "inferred");
    primitiveIds.add("action.gather");
    if (audienceId) link(audienceId, "participates in", id, audienceMatch + " + " + (socialMatch || "bring together"));
  }

  const cleanupMatch = firstMatch(text, [/\bcleanup\b/, /\bclean up\b/, /\bcleaning\b/, /\bremove litter\b/, /\bpick up (?:the )?trash\b/]);
  if (cleanupMatch) {
    const id = add("action", "Cleanup", cleanupMatch, "A practical activity to remove litter or improve an environment.");
    primitiveIds.add("action.clean");
    if (audienceId) link(audienceId, "takes part in", id, audienceMatch + " + " + cleanupMatch);
  }

  const restoreMatch = firstMatch(text, [/\brestore\b/, /\brestoration\b/, /\brehabilitate\b/, /\brevive\b/]);
  const streamMatch = firstMatch(text, [/\b(stream|creek|river|watershed|wetland|riverbank|shoreline)\b/]);
  if (streamMatch) {
    const subjectId = add("subject", streamMatch.charAt(0).toUpperCase() + streamMatch.slice(1), streamMatch, "The environmental subject or setting named in the idea; this is not automatically a geographic location.");
    if (restoreMatch) {
      const actionId = add("action", "Restore or repair", restoreMatch, "Improve or bring the named natural feature back into good condition.");
      link(actionId, "acts on", subjectId, restoreMatch + " " + streamMatch, "explicit");
      primitiveIds.add("action.build");
    } else if (cleanupMatch) {
      const actionId = add("action", "Cleanup", cleanupMatch, "A practical activity to remove litter or improve an environment.");
      link(actionId, "takes place at or benefits", subjectId, cleanupMatch + " " + streamMatch);
    }
  }

  if (hasPhrase(text, "lounge") && !concepts.some(item => item.kind === "experience")) add("experience", "Lounge", "lounge", "A lounge-style experience; the wording alone does not prove a physical venue.");

  if (hasPhrase(text, "pop up") || hasPhrase(text, "popup")) add("temporary", "Temporary", "pop up", "The experience appears intended to be temporary, not recurring by default.");
  if (hasPhrase(text, "after hours") || hasPhrase(text, "after hour")) add("time_window", "After hours", "after hours", "A time-of-day or operating-window condition, not a duration.");
  else if (hasPhrase(text, "late night") || hasPhrase(text, "at night") || hasPhrase(text, "in the evening")) {
    const evidence = hasPhrase(text, "late night") ? "late night" : hasPhrase(text, "at night") ? "at night" : "in the evening";
    add("time_window", "Evening or nighttime", evidence, "A time-of-day condition; no exact start or end time is assumed.");
  }
  const duration = text.match(/\bfor (?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten) (?:hours?|minutes?|days?|weeks?)\b/);
  if (duration) add("duration", "Duration", duration[0], "An explicit length of time.");
  const place = text.match(/\b(in|at|near|around) (the )?(park|library|school|community center|town square)\b/);
  if (place) add("place", place[0].trim(), place[0].trim(), "A possible place reference; confirm the actual location when needed.");

  if (audienceId && primitiveIds.has("action.gather") && !relations.some(item => item.subject === audienceId)) {
    const gathering = concepts.find(item => item.kind === "experience" && item.label === "Social gathering");
    if (gathering) link(audienceId, "participates in", gathering.id, audienceMatch + " + gathering");
  }
  if (primitiveIds.has("action.organize") && concepts.some(item => item.kind === "experience")) {
    const experience = concepts.find(item => item.kind === "experience")!;
    const action = concepts.find(item => item.kind === "action" && item.label === "Organize");
    if (action) link(action.id, "coordinates", experience.id, action.evidence + " + " + experience.evidence, "explicit");
  }

  const primitiveCandidates = discoverPrimitiveCandidates(idea);
  const needsClarification = primitiveIds.size === 0 || (concepts.some(item => item.kind === "action") && !concepts.some(item => item.kind === "subject" || item.kind === "experience"));
  const summary = concepts.length
    ? "We found " + concepts.length + " parts of your idea and " + relations.length + " connection" + (relations.length === 1 ? "" : "s") + ". Review how they fit together before building the quest."
    : "We haven't identified enough meaning to make a reliable suggestion yet.";
  return { concepts, relations, primitiveIds: [...primitiveIds], primitiveCandidates, summary, needsClarification };
}
