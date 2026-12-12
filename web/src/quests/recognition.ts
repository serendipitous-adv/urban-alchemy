import { primitiveCatalog, type QuestPrimitive } from "./library";

export type PrimitiveMatch = {
  primitive: QuestPrimitive;
  matchedTerms: string[];
  confidence: "high";
};

export type QuestLanguageCoverage = {
  totalWords: number;
  knownWords: number;
  unknownTerms: string[];
};

const phraseLexicon: Record<string, string[]> = {
  "action.organize": ["organize", "organise", "host", "put on", "arrange", "coordinate", "set up", "run an event", "plan", "facilitate", "produce an event", "stage"],
  "action.screen": ["movie", "movies", "film", "films", "screen a movie", "screen a film", "show a movie", "show a film", "movie night", "film screening", "screening", "cinema"],
  "constraint.free": ["free", "for free", "at no cost", "no cost", "no charge", "free of charge", "gratis", "without charge", "complimentary"],
  "location.public": ["in the park", "at the park", "in a park", "at a park", "public park", "public space", "town square", "outdoors", "outside"],
  "action.walk": ["walk", "walking", "walk around", "stroll", "hike", "trek", "wander", "ramble", "go for a walk"],
  "action.photograph": ["photograph", "photography", "take a photo", "take photos", "take pictures", "snap a picture", "shoot photos"],
  "action.research": ["research", "investigate", "look into", "study", "find out about", "explore a topic", "examine", "survey"],
  "action.help": ["help", "assist", "support", "lend a hand", "volunteer", "aid", "serve", "care for"],
  "action.create": ["create", "make", "craft", "produce", "design", "draw", "paint", "compose", "invent", "build something"],
  "action.clean": ["clean", "tidy", "pick up trash", "remove litter", "clear rubbish", "sweep", "sanitize", "declutter"],
  "action.plant": ["plant", "garden", "grow", "cultivate", "seed", "sow", "water plants", "tend a garden"],
  "action.gather": ["gather", "meet up", "bring people together", "assemble", "convene", "get together", "hold a gathering", "social lounge", "social gathering"],
  "action.attend": ["attend", "participate", "join", "take part", "show up", "take part in"],
  "action.build": ["build", "repair", "fix", "construct", "restore", "assemble", "install", "maintain", "renovate"],
  "action.share": ["share", "give", "offer", "contribute", "exchange", "donate", "distribute", "hand out"],
  "location.online": ["online", "on the internet", "virtual", "remotely", "over the internet", "on the web"],
  "participation.open": ["anyone can join", "open to all", "open to everyone", "public welcome", "everyone is welcome"],
  "participation.invite": ["invite only", "invitation only", "private group", "by invitation"],
  "verification.photo": ["photo proof", "photo evidence", "photographic evidence", "picture proof", "send a photo"],
  "verification.peer": ["witness", "peer confirmation", "another person confirms", "verified by someone"],
  "verification.attestation": ["self report", "self-attest", "confirm completion", "report completion"],
  "schedule.deadline": ["deadline", "due by", "before", "no later than", "by the end of"],
  "schedule.duration": ["for an hour", "for two hours", "minutes", "for a while"],
  "reward.scaf": ["scaf", "points", "reward", "earn a reward", "get rewarded"],
  "outcome.community": ["community benefit", "public benefit", "collective good", "community impact", "benefit the neighborhood"]
};

function normalize(value: string): string {
  return value.toLocaleLowerCase("en-US").normalize("NFKD")
    .replace(/[’']/g, "")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

const irregularForms: Record<string, string[]> = {
  be: ["am", "is", "are", "was", "were", "been", "being"],
  go: ["goes", "going", "went", "gone"],
  do: ["does", "doing", "did", "done"],
  have: ["has", "having", "had"],
  make: ["makes", "making", "made"],
  take: ["takes", "taking", "took", "taken"],
  give: ["gives", "giving", "gave", "given"],
  get: ["gets", "getting", "got", "gotten"],
  run: ["runs", "running", "ran"],
  write: ["writes", "writing", "wrote", "written"],
  teach: ["teaches", "teaching", "taught"],
  bring: ["brings", "bringing", "brought"],
  build: ["builds", "building", "built"],
  buy: ["buys", "buying", "bought"],
  find: ["finds", "finding", "found"],
  think: ["thinks", "thinking", "thought"],
  meet: ["meets", "meeting", "met"],
  hold: ["holds", "holding", "held"],
  speak: ["speaks", "speaking", "spoke", "spoken"],
  eat: ["eats", "eating", "ate", "eaten"],
  see: ["sees", "seeing", "saw", "seen"],
  draw: ["draws", "drawing", "drew", "drawn"],
  fly: ["flies", "flying", "flew", "flown"],
  choose: ["chooses", "choosing", "chose", "chosen"]
};

function englishForms(term: string): string[] {
  const forms = new Set([term]);
  if (!term || term.includes(" ")) return [...forms];
  for (const [root, variants] of Object.entries(irregularForms)) {
    if (term === root || variants.includes(term)) {
      forms.add(root);
      variants.forEach(value => forms.add(value));
    }
  }
  forms.add(term + "s");
  forms.add(term + "es");
  forms.add(term + "ed");
  forms.add(term + "ing");
  if (term.endsWith("e") && term.length > 2) {
    forms.add(term.slice(0, -1) + "ing");
    forms.add(term.slice(0, -1) + "ed");
  }
  if (term.endsWith("y") && term.length > 2) {
    forms.add(term.slice(0, -1) + "ies");
    forms.add(term.slice(0, -1) + "ied");
  }
  if (term.length > 3 && !term.endsWith("e")) {
    forms.add(term + term.slice(-1) + "ing");
    forms.add(term + term.slice(-1) + "ed");
  }
  return [...forms];
}

function phrasePresent(text: string, phrase: string): boolean {
  const padded = " " + text + " ";
  const candidate = " " + phrase + " ";
  const index = padded.indexOf(candidate);
  if (index < 0) return false;
  const before = padded.slice(Math.max(0, index - 24), index).trim().split(" ").filter(Boolean);
  return !["not", "no", "never", "without", "hardly"].includes(before[before.length - 1] ?? "");
}

let englishVocabulary: Set<string> | null = null;
let vocabularyPromise: Promise<boolean> | null = null;

export async function loadEnglishVocabulary(): Promise<boolean> {
  if (englishVocabulary) return true;
  if (!vocabularyPromise) {
    vocabularyPromise = (async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}data/quest-english-core.txt.gz`);
        if (!response.ok || !response.body || typeof DecompressionStream === "undefined") return false;
        const decompressed = response.body.pipeThrough(new DecompressionStream("gzip"));
        const content = await new Response(decompressed).text();
        const words = content.split("\n").map(word => word.trim()).filter(Boolean);
        if (words.length < 100000) return false;
        englishVocabulary = new Set(words);
        return true;
      } catch {
        return false;
      }
    })();
  }
  return vocabularyPromise;
}

export function getQuestLanguageCoverage(idea: string): QuestLanguageCoverage | null {
  if (!englishVocabulary) return null;
  const tokens = normalize(idea).split(" ").filter(token => token.length > 1);
  const unique = [...new Set(tokens)];
  const known = unique.filter(token => englishVocabulary?.has(token));
  const ignored = new Set(["a", "an", "the", "and", "or", "but", "to", "of", "in", "on", "at", "by", "for", "from", "with", "without", "as", "is", "are", "was", "were", "be", "been", "being", "it", "its", "this", "that", "these", "those", "i", "we", "you", "they", "he", "she", "them", "our", "their", "my", "your", "who", "what", "where", "when", "how"]);
  return {
    totalWords: unique.length,
    knownWords: known.length,
    unknownTerms: unique.filter(token => !englishVocabulary?.has(token) && !ignored.has(token)).slice(0, 10)
  };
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
    if (primitive.id === "schedule.duration" && !/(?:\\bfor\\s+)?\\b\\d+\\s*(?:minutes?|hours?)\\b|\\bfor\\s+(?:an?|a few)\\s+(?:minutes?|hours?)\\b|\\bfor a while\\b/.test(text)) continue;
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
