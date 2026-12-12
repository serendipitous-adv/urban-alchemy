import { primitiveCatalog, type QuestPrimitive } from "./library";

export type PrimitiveMatch = {
  primitive: QuestPrimitive;
  matchedTerms: string[];
  confidence: "high";
};

/**
 * Offline, deterministic quest-language lexicon.
 *
 * This is deliberately a domain lexicon rather than a general-purpose parser:
 * it combines the bundled primitive vocabulary with common English synonyms,
 * inflections, and multi-word phrases. No network or AI service is involved.
 */
const phraseLexicon: Record<string, string[]> = {
  "action.organize": ["organize", "organise", "host", "put on", "arrange", "coordinate", "set up", "run an event"],
  "action.screen": ["movie", "movies", "film", "films", "screen a movie", "screen a film", "show a movie", "show a film", "movie night", "film screening", "screening"],
  "constraint.free": ["free", "for free", "at no cost", "no cost", "no charge", "free of charge", "gratis", "without charge"],
  "location.public": ["in the park", "at the park", "in a park", "at a park", "public park", "public space", "town square", "outdoors"],
  "action.walk": ["walk", "walking", "walk around", "stroll", "hike", "trek", "wander"],
  "action.photograph": ["photograph", "photography", "take a photo", "take photos", "take pictures", "snap a picture"],
  "action.research": ["research", "investigate", "look into", "study", "find out about"],
  "action.help": ["help", "assist", "support", "lend a hand", "volunteer"],
  "action.create": ["create", "make", "craft", "produce", "design"],
  "action.clean": ["clean", "tidy", "pick up trash", "remove litter"],
  "action.plant": ["plant", "garden", "grow", "cultivate"],
  "action.gather": ["gather", "meet up", "bring people together", "assemble", "convene"],
  "action.attend": ["attend", "participate", "join", "take part", "show up"],
  "action.build": ["build", "repair", "fix", "construct", "restore"],
  "action.share": ["share", "give", "offer", "contribute", "exchange"],
  "location.online": ["online", "on the internet", "virtual", "remotely"],
  "participation.open": ["anyone can join", "open to all", "open to everyone", "public welcome"],
  "participation.invite": ["invite only", "invitation only", "private group"],
  "verification.photo": ["photo proof", "photo evidence", "photographic evidence"],
  "verification.peer": ["witness", "peer confirmation", "another person confirms"],
  "verification.attestation": ["self report", "self-attest", "confirm completion"],
  "schedule.deadline": ["deadline", "due by", "before", "no later than"],
  "schedule.duration": ["for an hour", "for two hours", "minutes", "hours"],
  "reward.scaf": ["scaf", "points", "reward", "earn a reward"],
  "outcome.community": ["community benefit", "public benefit", "collective good", "community impact"]
};

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKD").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function englishForms(term: string): string[] {
  const forms = new Set([term]);
  if (!term || term.includes(" ")) return [...forms];
  forms.add(term + "s");
  forms.add(term + "es");
  forms.add(term + "ed");
  forms.add(term + "ing");
  if (term.endsWith("e") && term.length > 2) {
    forms.add(term.slice(0, -1) + "ing");
    forms.add(term.slice(0, -1) + "ed");
  }
  if (term.endsWith("y") && term.length > 2) forms.add(term.slice(0, -1) + "ies");
  return [...forms];
}

function phrasePresent(text: string, phrase: string): boolean {
  const padded = " " + text + " ";
  const candidate = " " + phrase + " ";
  if (!padded.includes(candidate)) return false;
  const index = padded.indexOf(candidate);
  const before = padded.slice(Math.max(0, index - 18), index).trim().split(" ").filter(Boolean);
  return !["not", "no", "never", "without"].includes(before[before.length - 1] ?? "");
}

export function detectQuestPrimitives(idea: string): PrimitiveMatch[] {
  const text = normalize(idea);
  if (!text) return [];
  const matches: PrimitiveMatch[] = [];

  for (const primitive of primitiveCatalog) {
    const terms = [
      ...(phraseLexicon[primitive.id] ?? []),
      primitive.name,
      ...primitive.aliases
    ].flatMap(term => englishForms(normalize(term))).filter(Boolean);
    const found = [...new Set(terms.filter(term => phrasePresent(text, term)))];
    if (found.length) {
      matches.push({
        primitive,
        matchedTerms: found.sort((a, b) => b.length - a.length),
        confidence: "high"
      });
    }
  }

  return matches.sort((a, b) => {
    const aAction = a.primitive.kind === "action" ? 0 : 1;
    const bAction = b.primitive.kind === "action" ? 0 : 1;
    return aAction - bAction || b.matchedTerms[0].length - a.matchedTerms[0].length || a.primitive.name.localeCompare(b.primitive.name);
  });
}
