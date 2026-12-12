import { primitiveCatalog } from "./library";

export type IntentRole = "action" | "audience" | "experience" | "temporary" | "time_window" | "place" | "condition";
export type IntentConcept = { role: IntentRole; label: string; explanation: string; evidence: string[]; primitiveIds: string[] };
export type QuestIntentInterpretation = { original: string; concepts: IntentConcept[]; unresolved: string[] };
type Rule = { role: IntentRole; label: string; explanation: string; patterns: RegExp[]; primitiveIds?: string[] };
const rules: Rule[] = [
  { role:"action", label:"Organize or coordinate", explanation:"Someone is arranging an activity or event.", patterns:[/\borganis(?:e|es|ed|ing)\b/,/\borganize(?:s|d|ing)?\b/,/\bhost(?:s|ed|ing)?\b/,/\bput on\b/,/\bcoordinate(?:s|d|ing)?\b/], primitiveIds:["action.organize"] },
  { role:"audience", label:"Players are involved", explanation:"The idea names players as the people taking part.", patterns:[/\bplayers?\b/] },
  { role:"experience", label:"A social gathering or lounge", explanation:"The intended experience is a place or occasion for people to socialize; this does not assume a physical venue.", patterns:[/\bsocial\s+lounge\b/,/\blounge\b/,/\bsocial\s+gathering\b/,/\bget[- ]together\b/], primitiveIds:["action.gather"] },
  { role:"temporary", label:"Pop-up or temporary", explanation:"The experience is described as temporary or appearing for a limited occasion.", patterns:[/\bpop\s*[- ]?up\b/,/\btemporary\b/,/\bfor\s+one\s+night\b/] },
  { role:"time_window", label:"After-hours time window", explanation:"This describes when the experience happens, not how long it lasts.", patterns:[/\bafter\s+hours\b/,/\bafter[- ]hours\b/,/\bafter\s+work\b/,/\blate\s+night\b/] },
  { role:"place", label:"A place is mentioned", explanation:"A possible physical place is mentioned, but its exact role may need confirmation.", patterns:[/\b(at|in|near)\s+(the\s+)?(park|building|hall|square|venue)\b/], primitiveIds:["location.public"] }
];
export function interpretQuestIntent(idea: string): QuestIntentInterpretation {
  const original = String(idea ?? "").trim();
  const normalized = original.toLocaleLowerCase("en-US").normalize("NFKC").replace(/[’]/g,"'");
  const concepts: IntentConcept[] = [];
  for (const rule of rules) {
    const evidence = rule.patterns.flatMap(pattern => [...normalized.matchAll(new RegExp(pattern.source, "g"))].map(match => match[0]));
    if (evidence.length) concepts.push({ role:rule.role, label:rule.label, explanation:rule.explanation, evidence:[...new Set(evidence)], primitiveIds:(rule.primitiveIds ?? []).filter(id => primitiveCatalog.some(item => item.id === id)) });
  }
  return { original, concepts, unresolved: concepts.length ? [] : (original ? [original] : []) };
}
