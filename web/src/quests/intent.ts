import { discoverPrimitiveCandidates, type PrimitiveCandidate } from "./primitive-discovery.ts";
import { extractObjectChoices, isLikelyActionOccurrence, type QuestObjectChoice } from "./activity-roles.ts";

export type QuestIntentKind = "action" | "audience" | "experience" | "temporary" | "time_window" | "duration" | "place" | "subject" | "relationship" | "outcome";
export type QuestIntentConcept = { id: string; kind: QuestIntentKind; label: string; evidence: string; explanation: string; confidence: "explicit" | "inferred" };
export type QuestIntentRelation = { subject: string; relation: string; object: string; evidence: string; confidence: "explicit" | "inferred" };
export type QuestIntentStep = { id: string; label: string; evidence: string; start: number; end: number };
export type QuestIntentPossibility = { id: string; label: string; evidence: string; start: number; end: number };
export type QuestIntentActivity = {
  id: string;
  primitiveId: string;
  label: string;
  evidence: string;
  object: string;
  objects: QuestObjectChoice[];
  start: number;
  end: number;
  optional: boolean;
};
export type QuestIntentInterpretation = {
  concepts: QuestIntentConcept[];
  relations: QuestIntentRelation[];
  activities: QuestIntentActivity[];
  steps: QuestIntentStep[];
  possibilities: QuestIntentPossibility[];
  suggestedRelation: "sequence" | "single";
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

type ActionPattern = { pattern: RegExp; primitiveId: string; verb: string; labelVerb: string };
const actionPatterns: ActionPattern[] = [
  { pattern: /\b(bring (?:the )?(?:neighbors|neighbours|community|people|everyone) together|get (?:the )?(?:neighbors|neighbours|community|people) together)\b/g, primitiveId: "action.gather", verb: "bring together", labelVerb: "Bring together" },
  { pattern: /\b(clean up|cleanup|pick up litter|remove litter|collect trash|clear rubbish|clean)\b/g, primitiveId: "action.clean", verb: "clean", labelVerb: "Clean up" },
  { pattern: /\b(restore|restoration|rehabilitate|revive|repair|fix|construct|build)\b/g, primitiveId: "action.build", verb: "repair", labelVerb: "Build or repair" },
  { pattern: /\b(organize|organise|host|coordinate|arrange|put on|set up)\b/g, primitiveId: "action.organize", verb: "organize", labelVerb: "Organize" },
  { pattern: /\b(create|make|design|produce|craft)\b/g, primitiveId: "action.create", verb: "create", labelVerb: "Create" },
  { pattern: /\b(practice|train|rehearse)\b/g, primitiveId: "action.practice", verb: "practice", labelVerb: "Practice" },
  { pattern: /\b(research|investigate|study|explore|discover|find out)\b/g, primitiveId: "action.research", verb: "discover", labelVerb: "Discover" },
  { pattern: /\b(interview)\b/g, primitiveId: "action.interview", verb: "interview", labelVerb: "Interview" },
  { pattern: /\b(look through|looking through|looks through|examine|inspecting|inspect|review|observe)\b/g, primitiveId: "action.observe", verb: "examine", labelVerb: "Examine" },
  { pattern: /\b(collect|gather)\b/g, primitiveId: "action.gather", verb: "collect", labelVerb: "Collect" },
  { pattern: /\b(bring)(?! people together)\b/g, primitiveId: "action.share", verb: "bring", labelVerb: "Bring" },
  { pattern: /\b(leave)(?=\s+(?:a |some |the )?(?:nice |little |kind )*(?:notes?|messages?|letters?)\b)/g, primitiveId: "action.write", verb: "leave", labelVerb: "Leave" },
  { pattern: /\b(write|write up|document)\b/g, primitiveId: "action.write", verb: "write", labelVerb: "Write" },
  { pattern: /\b(meet)\b/g, primitiveId: "action.meet", verb: "meet", labelVerb: "Meet" },
  { pattern: /\b(play)\b/g, primitiveId: "action.play", verb: "play", labelVerb: "Play" },
  { pattern: /\b(photograph|take (?:a )?photos?|take (?:a )?pictures?|snap (?:a )?pictures?)\b/g, primitiveId: "action.photograph", verb: "photograph", labelVerb: "Take a photo of" },
  { pattern: /\b(screen|movie screening|film screening)\b/g, primitiveId: "action.screen", verb: "screen", labelVerb: "Screen" },
  { pattern: /\b(share|present|publish|display)\b/g, primitiveId: "action.share", verb: "share", labelVerb: "Share" }
];

function extractObject(text: string, start: number, end: number): string {
  const tail = text.slice(end);
  const stop = tail.search(/[,.;!?]|\b(?:and|then|after|before|so|while|but|they can|everyone should|people can|who|that|which|showing|containing|featuring|together|to|for)\b/);
  return (stop >= 0 ? tail.slice(0, stop) : tail).trim().replace(/\s+/g, " ").slice(0, 100).trim();
}
function isOptionalAction(text: string, start: number): boolean {
  const sentenceStart = Math.max(text.lastIndexOf(".", start - 1), text.lastIndexOf("!", start - 1), text.lastIndexOf("?", start - 1)) + 1;
  const sentencePrefix = text.slice(sentenceStart, start);
  return /\b(?:maybe|perhaps|we could|i could|we might|i might)\b/i.test(sentencePrefix);
}
function makeActivity(text: string, match: RegExpExecArray, spec: ActionPattern): QuestIntentActivity {
  const evidence = match[0];
  const object = extractObject(text, match.index, match.index + evidence.length);
  const label = object ? spec.labelVerb + " " + object : spec.labelVerb;
  return {
    id: "activity:" + spec.primitiveId + ":" + match.index,
    primitiveId: spec.primitiveId,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    evidence,
    object,
    objects: extractObjectChoices(object),
    start: match.index,
    end: match.index + evidence.length,
    optional: isOptionalAction(text, match.index)
  };
}

function extractPlainLanguageThoughts(idea: string): { steps: QuestIntentStep[]; possibilities: QuestIntentPossibility[] } {
  const text = idea.toLocaleLowerCase("en-US").normalize("NFKD")
    .replace(/[’']/g, "").replace(/[.!?]+/g, ".").replace(/\s+/g, " ").trim();
  const actionStart = /^(?:go to|go|find|look for|look around|look at|watch|spot|see|carve|leave|place|put|hide|bury|take|bring|make|create|write|collect|gather|interview|visit|walk|climb|paint|draw|build|repair|clean|plant|share|show|teach|learn|explore|discover|photograph|document|ask|meet|play|choose|pick|select|carry|deliver|drop|set)\b/;
  const possibilityStart = /^(?:maybe|perhaps|i wonder if|i wonder whether|we might|i might|we could|i could|it might|there might)\b/;
  const removeLeadIn = (value: string) => value
    .replace(/^(?:then\s+)?(?:i|we|you|they|people|players)\s+(?:really\s+)?(?:want|would like|hope|plan|need)\s+to\s+/, "")
    .replace(/^(?:then\s+)?(?:i|we|you|they)\s+can\s+/, "")
    .replace(/^(?:then\s+)?(?:people|someone|anyone|visitors)\s+can\s+/, "")
    .replace(/^then\s+/, "")
    .trim();
  const rawSentences = text.split(/\s*\.\s*/).filter(Boolean);
  const clauses: string[] = [];
  for (const sentence of rawSentences) {
    // Split "find a tree and climb it", but not "a bird and a squirrel".
    const actionLead = "(?:(?:i|we|you|they)\\s+(?:want|can|might|could)\\s+to\\s+)?(?:go|find|look|watch|spot|see|carve|leave|place|put|hide|bury|take|bring|make|create|write|collect|gather|interview|visit|walk|climb|paint|draw|build|repair|clean|plant|share|show|teach|learn|explore|discover|photograph|document|ask|meet|play|choose|pick|select|carry|deliver|drop|set)\\b";
    const parts = sentence.split(new RegExp("(?:\\s+and\\s+|,\\s*)(?=" + actionLead + ")"));
    // A subordinate action such as "where people can leave notes" is its own thought.
    const expanded = parts.flatMap(part => part.split(/(?=\b(?:people|someone|anyone|visitors)\s+can\s+leave\b)/i));
    clauses.push(...expanded.map(part => part.trim().replace(/\s+where$/, "")));
    continue;
  }
  const steps: QuestIntentStep[] = [];
  const possibilities: QuestIntentPossibility[] = [];
  let searchFrom = 0;
  for (const raw of clauses) {
    const clause = raw.trim().replace(/[,;:]+$/, "");
    const start = text.indexOf(clause, searchFrom);
    if (start < 0) continue;
    searchFrom = start + clause.length;
    const sentenceStart = Math.max(text.lastIndexOf(".", start - 1), text.lastIndexOf("!", start - 1), text.lastIndexOf("?", start - 1)) + 1;
    const sentencePrefix = text.slice(sentenceStart, start);
    if (possibilityStart.test(clause) || /\b(?:maybe|perhaps|we could|i could|we might|i might)\b/i.test(sentencePrefix)) {
      const label = clause.charAt(0).toLocaleUpperCase("en-US") + clause.slice(1);
      possibilities.push({ id: "possibility:" + start, label, evidence: clause, start, end: start + clause.length });
      continue;
    }
    const action = removeLeadIn(clause);
    if (!actionStart.test(action)) continue;
    const label = action.charAt(0).toLocaleUpperCase("en-US") + action.slice(1);
    steps.push({ id: "step:" + start, label, evidence: clause, start, end: start + clause.length });
  }
  return { steps, possibilities };
}

/**
 * Deterministic phrase-first interpretation. It extracts complete action phrases,
 * attaches nearby objects, preserves ordering, and keeps context separate from actions.
 * It never treats a noun merely containing an action stem (e.g. "building") as a verb.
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

  const activities: QuestIntentActivity[] = [];
  for (const spec of actionPatterns) {
    spec.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = spec.pattern.exec(text)) !== null) {
      if (!isLikelyActionOccurrence(text, match.index, match[0])) continue;
      // "collect trash" is cleanup, not a separate gathering activity.
      if (spec.primitiveId === "action.gather" && spec.verb === "collect" && /\b(?:trash|rubbish|litter|garbage)\b/.test(extractObject(text, match.index, match.index + match[0].length))) continue;
      // Do not mistake a verb repeated inside an already captured object for another activity.
      if (activities.some(item => match!.index >= item.start && match!.index < item.end)) continue;
      activities.push(makeActivity(text, match, spec));
    }
  }
  activities.sort((a, b) => a.start - b.start);
  const actionConceptIds = new Map<string, string>();
  for (const activity of activities) {
    if (!activity.optional) primitiveIds.add(activity.primitiveId);
    const conceptLabel = activity.primitiveId === "action.build"
      ? (/\b(?:restore|restoration|rehabilitate|revive)\b/.test(activity.evidence) ? "Restore or repair" : "Build or repair")
      : activity.primitiveId === "action.gather" ? "Gather"
      : activity.primitiveId === "action.research" ? "Explore or research"
      : activity.primitiveId === "action.observe" ? "Examine or observe"
      : activity.primitiveId === "action.create" ? "Create"
      : activity.primitiveId === "action.organize" ? "Organize"
      : activity.primitiveId === "action.write" ? "Write"
      : activity.primitiveId === "action.practice" ? "Practice"
      : activity.primitiveId === "action.clean" ? "Cleanup"
      : activity.primitiveId === "action.interview" ? "Interview"
      : activity.primitiveId === "action.meet" ? "Meet"
      : activity.primitiveId === "action.play" ? "Play"
      : activity.primitiveId === "action.photograph" ? "Photograph"
      : activity.primitiveId === "action.screen" ? "Screen"
      : "Share";
    const conceptId = add("action", conceptLabel, activity.evidence, "A complete activity phrase found in your description.");
    actionConceptIds.set(activity.id, conceptId);
  }

  const audienceMatch = firstMatch(text, [/\bneighbors\b/, /\bneighbours\b/, /\bvolunteers\b/, /\bplayers\b/, /\bresidents\b/, /\bcommunity members\b/, /\bpeople\b/, /\beveryone\b/, /\bfamilies\b/, /\bchildren\b/]);
  let audienceId = "";
  if (audienceMatch) {
    const label = /neighbou?r/.test(audienceMatch) ? "Neighbors" : audienceMatch.charAt(0).toUpperCase() + audienceMatch.slice(1);
    audienceId = add("audience", label, audienceMatch, "Who the idea appears to involve; this does not set a player limit.");
  }

  const socialMatch = firstMatch(text, [/\bsocial(?: gathering| event| meetup| meet up)?\b/, /\bcommunity gathering\b/, /\bmeetup\b/, /\bmeet up\b/, /\bget together\b/, /\blounge\b/]);
  if (socialMatch || activities.some(item => item.primitiveId === "action.gather" && item.evidence.includes("bring"))) {
    primitiveIds.add("action.gather");
    const id = add("experience", "Social gathering", socialMatch || "bring people together", "A communal experience; this describes the social purpose, not a required schedule or venue.", socialMatch ? "explicit" : "inferred");
    if (audienceId) relations.push({ subject: audienceId, relation: "participates in", object: id, evidence: audienceMatch + " + " + (socialMatch || "bring people together"), confidence: "inferred" });
  }

  const streamMatch = firstMatch(text, [/\b(stream|creek|river|watershed|wetland|riverbank|shoreline)\b/]);
  let streamId = "";
  if (streamMatch) streamId = add("subject", streamMatch.charAt(0).toUpperCase() + streamMatch.slice(1), streamMatch, "The subject named in the idea; this is not automatically a geographic location.");
  const gatherConcept = activities.find(item => item.primitiveId === "action.gather");
  const gatherConceptId = gatherConcept ? actionConceptIds.get(gatherConcept.id) : "";
  if (audienceId && gatherConcept && gatherConceptId) relations.push({ subject: audienceId, relation: "participates in", object: gatherConceptId, evidence: audienceMatch + " + " + gatherConcept.evidence, confidence: "explicit" });
  const restoreActivity = activities.find(item => item.primitiveId === "action.build" && /\b(?:restore|restoration|rehabilitate|revive)\b/.test(item.evidence));
  if (restoreActivity && streamId) {
    const restoreId = actionConceptIds.get(restoreActivity.id) ?? "";
    if (restoreId) relations.push({ subject: restoreId, relation: "acts on", object: streamId, evidence: restoreActivity.evidence + " " + streamMatch, confidence: "explicit" });
  }
  const organizeActivity = activities.find(item => item.primitiveId === "action.organize");
  if (organizeActivity && socialMatch) {
    const organizeId = actionConceptIds.get(organizeActivity.id) ?? "";
    const experienceId = concepts.find(item => item.kind === "experience" && item.label === "Social gathering")?.id ?? "";
    if (organizeId && experienceId) relations.push({ subject: organizeId, relation: "coordinates", object: experienceId, evidence: organizeActivity.evidence + " + " + socialMatch, confidence: "explicit" });
  }

  const strangerMatch = text.match(/\b(?:someone|somebody|a person|people)\s+(?:they|you|we)\s+(?:do not|dont)\s+know\b/);
  if (strangerMatch) {
    const recipientId = add("relationship", "Someone they do not know", strangerMatch[0], "The notes are intended for an unknown recipient.");
    const noteActivity = activities.find(item => item.primitiveId === "action.write" && /note/.test(item.object));
    const noteConceptId = noteActivity ? actionConceptIds.get(noteActivity.id) : "";
    if (noteConceptId) relations.push({ subject: noteConceptId, relation: "intended for", object: recipientId, evidence: noteActivity!.evidence + " " + strangerMatch[0], confidence: "explicit" });
  }

  const hasThen = /\bthen\b/.test(text) && activities.length > 1;
  if (hasThen) {
    const thenIndex = text.indexOf(" then ");
    const before = activities.filter(item => item.start < thenIndex);
    const after = activities.filter(item => item.start > thenIndex);
    if (before.length && after.length) {
      const next = after[0];
      for (const prior of before) relations.push({ subject: prior.id, relation: "happens before", object: next.id, evidence: "then", confidence: "explicit" });
    }
  }

  if (hasPhrase(text, "pop up") || hasPhrase(text, "popup")) add("temporary", "Temporary", "pop up", "The experience appears intended to be temporary, not recurring by default.");
  if (hasPhrase(text, "after hours") || hasPhrase(text, "after hour")) add("time_window", "After hours", "after hours", "A time-of-day or operating-window condition, not a duration.");
  else if (hasPhrase(text, "late night") || hasPhrase(text, "at night") || hasPhrase(text, "in the evening")) {
    const evidence = hasPhrase(text, "late night") ? "late night" : hasPhrase(text, "at night") ? "at night" : "in the evening";
    add("time_window", "Evening or nighttime", evidence, "A time-of-day condition; no exact start or end time is assumed.");
  }
  const duration = text.match(/\bfor (?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten) (?:hours?|minutes?|days?|weeks?)\b/);
  if (duration) add("duration", "Duration", duration[0], "An explicit length of time.");
  // Preserve audience, subject, and intended collective outcomes as distinct concepts.
  const townSpan = text.match(/\b(?:people|participants|players|contributors)\s+in\s+(?:different|multiple|many|several)\s+towns?\b|\bfrom\s+(?:different|multiple|many|several)\s+towns?\b/);
  if (townSpan) add("audience", "People in different towns", townSpan[0], "The idea invites contributions across more than one town; it does not require travel between them.");
  const welcomingPlace = text.match(/\b(?:a\s+)?place\s+that\s+(?:makes|made)\s+(?:someone|you|them|people)\s+feel\s+welcome\b|\bwelcoming\s+places?\b/);
  if (welcomingPlace) add("subject", "A place that feels welcoming", welcomingPlace[0], "The photograph is about a place chosen because it makes someone feel welcome.");
  const sharedMap = text.match(/\b(?:put|place|collect|show|bring)\s+(?:all\s+)?(?:the\s+)?photos?\s+on\s+(?:one|a)\s+map\b|\bshared\s+map\b/);
  if (sharedMap) add("outcome", "A shared map", sharedMap[0], "The contributions could be brought together on one map; this is a possible result, not a required participant action.");
  const discoveryOutcome = text.match(/\bdiscover\s+(?:new\s+|welcoming\s+)?places?\b|\bplaces?\s+(?:they|you|people)\s+have\s+never\s+visited\b/);
  if (discoveryOutcome) add("outcome", "Discover welcoming places", discoveryOutcome[0], "The collection could help people discover places they have not visited; this describes a possible benefit.");
  const place = text.match(/\b(in|at|near|around) (the )?(park|library|school|community center|town square)\b/);
  if (place) add("place", place[0].trim(), place[0].trim(), "A possible place reference; confirm the actual location when needed.");

  const { steps, possibilities } = extractPlainLanguageThoughts(idea);
  const primitiveCandidates = discoverPrimitiveCandidates(idea);
  const primitiveIdsList = [...primitiveIds];
  const suggestedRelation = hasThen || steps.length > 1 ? "sequence" : "single";
  const needsClarification = activities.length === 0;
  const summary = activities.length
    ? "We found " + activities.length + " activities in your idea."
    : "We haven't identified an activity yet. Your original idea is still here.";
  return { concepts, relations, activities, steps, possibilities, suggestedRelation, primitiveIds: primitiveIdsList, primitiveCandidates, summary, needsClarification };
}
