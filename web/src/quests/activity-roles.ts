export type QuestObjectChoice = {
  label: string;
  relation: "alternative";
};

/**
 * Keeps object choices separate from the action that uses them.
 * This is deliberately a small deterministic helper, not a general NLP parser.
 */
export function extractObjectChoices(value: string): QuestObjectChoice[] {
  const text = value.toLocaleLowerCase("en-US").replace(/\s+/g, " ").trim();
  if (!text) return [];

  const list = text
    .replace(/^(?:a|an|the|some|any|each|every)\s+/, "")
    .replace(/\b(?:that|which|who|representing|represent|showing|containing|featuring)\b.*$/, "")
    .trim();

  const knownObjects = [
    "handwritten note", "photograph", "photo", "picture", "drawing", "sketch",
    "small object", "object", "letter", "story", "recording", "keepsake"
  ];
  const found: string[] = [];
  for (const object of knownObjects) {
    const escaped = object.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp("\\b" + escaped + "\\b").test(list) && !found.includes(object)) found.push(object);
  }

  if (found.length > 1) {
    return found.map(label => ({ label, relation: "alternative" }));
  }

  const alternatives = list.split(/\\s+or\\s+/).map(part =>
    part.replace(/^(?:a|an|the|some|any|each|every)\\s+/, "").trim()
  ).filter(Boolean);
  if (alternatives.length > 1) {
    return alternatives.map(label => ({ label, relation: "alternative" }));
  }
  return list ? [{ label: list, relation: "alternative" }] : [];
}

/** Reject common noun uses that happen to match an action spelling. */
export function isLikelyActionOccurrence(text: string, start: number, evidence: string): boolean {
  const before = text.slice(Math.max(0, start - 36), start).trim();
  const previous = before.split(/\\s+/).at(-1) ?? "";
  if (evidence === "photograph" && /^(?:object|small|a|an|the|this|that)$/.test(previous)) return false;
  if (/^(?:photograph|drawing|painting|building|gathering|meeting|screening)$/.test(evidence) &&
      /^(?:a|an|the|small|old|public|community)$/.test(previous)) return false;
  return true;
}
