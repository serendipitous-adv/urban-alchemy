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
    "small object", "handwritten note", "photograph", "photo", "picture",
    "drawing", "sketch", "object", "letter", "story", "recording", "keepsake"
  ];
  const matches: Array<{ label: string; index: number; end: number }> = [];
  for (const object of knownObjects) {
    const escaped = object.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
    const match = new RegExp("\\b" + escaped + "\\b").exec(list);
    if (match && !matches.some(item => match!.index < item.end && match!.index + object.length > item.index)) {
      matches.push({ label: object, index: match.index, end: match.index + object.length });
    }
  }
  matches.sort((a, b) => a.index - b.index);
  if (matches.length > 1) {
    return matches.map(item => ({ label: item.label, relation: "alternative" }));
  }

  const alternatives = list.split(/\s+or\s+/).map(part =>
    part.replace(/^(?:a|an|the|some|any|each|every)\s+/, "").trim()
  ).filter(Boolean);
  if (alternatives.length > 1) {
    return alternatives.map(label => ({ label, relation: "alternative" }));
  }
  return list ? [{ label: list, relation: "alternative" }] : [];
}

/** Reject common noun uses that happen to match an action spelling. */
export function isLikelyActionOccurrence(text: string, start: number, evidence: string): boolean {
  const before = text.slice(Math.max(0, start - 36), start).trim();
  const previous = before.split(/\s+/).at(-1) ?? "";
  if (evidence === "photograph" && /^(?:object|small|a|an|the|this|that)$/.test(previous)) return false;
  if (/^(?:photograph|drawing|painting|building|gathering|meeting|screening)$/.test(evidence) &&
      /^(?:a|an|the|small|old|public|community)$/.test(previous)) return false;
  return true;
}
