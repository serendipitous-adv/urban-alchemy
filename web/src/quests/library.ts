import { supabase } from "../lib/supabase";

export type PrimitiveKind =
  | "action" | "objective" | "condition" | "constraint" | "location"
  | "schedule" | "participation" | "verification" | "reward" | "outcome";

export type QuestPrimitive = {
  id: string;
  name: string;
  kind: PrimitiveKind;
  category: string;
  description: string;
  aliases: string[];
  parameters: { id: string; label: string; type: "text" | "number" | "choice"; required?: boolean; options?: string[] }[];
  compatibleWith: PrimitiveKind[];
};

export type QuestPattern = {
  id: string;
  title: string;
  description: string;
  primitiveIds: string[];
  tags: string[];
  minutes: number;
  participation: "solo" | "group" | "either";
  impact: string;
};

export let primitiveCatalog: QuestPrimitive[] = [
  { id:"action.walk", name:"Walk", kind:"action", category:"Movement", description:"Travel on foot along a route or to a destination.", aliases:["hike","stroll","trek","walk to"], parameters:[{id:"distance",label:"Distance",type:"number"},{id:"destination",label:"Destination",type:"text"}], compatibleWith:["objective","location","schedule","verification","constraint"] },
  { id:"action.cycle", name:"Cycle", kind:"action", category:"Movement", description:"Travel by bicycle.", aliases:["bike","bicycle","ride"], parameters:[{id:"distance",label:"Distance",type:"number"},{id:"destination",label:"Destination",type:"text"}], compatibleWith:["objective","location","schedule","verification","constraint"] },
  { id:"action.visit", name:"Visit", kind:"action", category:"Explore", description:"Go to a place, person, or point of interest.", aliases:["go to","stop at","drop by","explore"], parameters:[{id:"destination",label:"Destination",type:"text",required:true}], compatibleWith:["objective","location","schedule","verification"] },
  { id:"action.observe", name:"Observe", kind:"action", category:"Explore", description:"Notice, inspect, or document something in the world.", aliases:["notice","look for","inspect","watch"], parameters:[{id:"subject",label:"What to observe",type:"text"}], compatibleWith:["objective","location","verification"] },
  { id:"action.photograph", name:"Photograph", kind:"action", category:"Create", description:"Capture a photograph of a subject or place.", aliases:["take a photo","take pictures","photograph","snap a picture"], parameters:[{id:"subject",label:"Subject",type:"text"}], compatibleWith:["objective","location","verification","outcome"] },
  { id:"action.create", name:"Create", kind:"action", category:"Create", description:"Make an original object, artwork, resource, or experience.", aliases:["make","craft","produce","design"], parameters:[{id:"artifact",label:"What to create",type:"text",required:true}], compatibleWith:["objective","schedule","verification","outcome","reward"] },
  { id:"action.write", name:"Write", kind:"action", category:"Create", description:"Produce a written contribution or record.", aliases:["document","compose","author","write up"], parameters:[{id:"subject",label:"Subject",type:"text"}], compatibleWith:["objective","verification","outcome"] },
  { id:"action.research", name:"Research", kind:"action", category:"Learn", description:"Investigate a question, topic, or local need.", aliases:["investigate","look into","study"], parameters:[{id:"question",label:"Research question",type:"text"}], compatibleWith:["objective","verification","outcome"] },
  { id:"action.help", name:"Help", kind:"action", category:"Contribute", description:"Offer practical assistance to a person or group.", aliases:["assist","support","lend a hand","volunteer"], parameters:[{id:"need",label:"What help is needed",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.gather", name:"Gather", kind:"action", category:"Connect", description:"Bring people, materials, or resources together.", aliases:["assemble","meet up","convene","collect"], parameters:[{id:"purpose",label:"Purpose",type:"text"}], compatibleWith:["objective","location","schedule","participation","constraint","verification"] },
  { id:"action.organize", name:"Organize", kind:"action", category:"Connect", description:"Coordinate an event, activity, or collective effort.", aliases:["host","arrange","put on","coordinate"], parameters:[{id:"event",label:"What to organize",type:"text",required:true}], compatibleWith:["objective","location","schedule","participation","constraint","verification","reward"] },
  { id:"action.screen", name:"Screen a film", kind:"action", category:"Events", description:"Show a film or movie for an audience.", aliases:["movie","movies","film","films","movie night","film screening","show a movie","show a film","screen a movie"], parameters:[{id:"film",label:"Film (optional)",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.attend", name:"Attend", kind:"action", category:"Connect", description:"Take part in an event or shared activity.", aliases:["participate","join","show up"], parameters:[{id:"event",label:"Event",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification"] },
  { id:"action.teach", name:"Teach", kind:"action", category:"Learn", description:"Share a skill or knowledge with another person.", aliases:["instruct","demonstrate","show someone how"], parameters:[{id:"skill",label:"Skill or knowledge",type:"text",required:true}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.interview", name:"Interview", kind:"action", category:"Learn", description:"Ask someone questions and record what they know or remember.", aliases:["interview people","ask people questions","conduct an interview"], parameters:[{id:"subject",label:"Who or what to ask about",type:"text"}], compatibleWith:["objective","location","schedule","verification","outcome"] },
  { id:"action.meet", name:"Meet people", kind:"action", category:"Connect", description:"Meet and get to know other people.", aliases:["meet new people","make new friends","get to know people"], parameters:[{id:"group",label:"Who to meet",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification"] },
  { id:"action.play", name:"Play", kind:"action", category:"Play", description:"Play a game, sport, or shared activity.", aliases:["play games","play outdoor games","play sports"], parameters:[{id:"game",label:"What to play",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification"] },
  { id:"action.practice", name:"Practice", kind:"action", category:"Learn", description:"Practice a skill, discipline, or activity, alone or with others.", aliases:["train","rehearse","practice a skill"], parameters:[{id:"skill",label:"What to practice",type:"text",required:true}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.build", name:"Build or repair", kind:"action", category:"Make", description:"Construct, maintain, or repair something useful.", aliases:["repair","fix","construct","restore"], parameters:[{id:"thing",label:"What to build or repair",type:"text",required:true}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.clean", name:"Clean", kind:"action", category:"Contribute", description:"Clean or restore a shared space or object.", aliases:["tidy","remove litter","pick up trash","clear"], parameters:[{id:"place",label:"What to clean",type:"text"}], compatibleWith:["objective","location","schedule","participation","verification","outcome"] },
  { id:"action.plant", name:"Plant", kind:"action", category:"Nature", description:"Plant, tend, or propagate living things.", aliases:["garden","grow","seed","cultivate"], parameters:[{id:"species",label:"What to plant",type:"text"}], compatibleWith:["objective","location","schedule","verification","outcome"] },
  { id:"action.share", name:"Share", kind:"action", category:"Contribute", description:"Share an item, resource, story, or useful knowledge.", aliases:["give","offer","contribute","exchange"], parameters:[{id:"resource",label:"What to share",type:"text"}], compatibleWith:["objective","location","participation","verification","outcome"] },
  { id:"objective.complete", name:"Complete an objective", kind:"objective", category:"Structure", description:"Define the result that must be achieved.", aliases:["accomplish","finish","complete"], parameters:[{id:"result",label:"Desired result",type:"text",required:true}], compatibleWith:["action","condition","constraint","verification","reward"] },
  { id:"condition.minimum_people", name:"Minimum participants", kind:"condition", category:"Participation", description:"Require a minimum number of participants.", aliases:["at least","minimum people","group size"], parameters:[{id:"count",label:"Number of people",type:"number",required:true}], compatibleWith:["participation","action"] },
  { id:"constraint.free", name:"Free to participate", kind:"constraint", category:"Access", description:"Participation must not require payment.", aliases:["free","no cost","no charge"], parameters:[], compatibleWith:["participation","action","objective"] },
  { id:"location.public", name:"Public location", kind:"location", category:"Place", description:"The activity takes place in a publicly accessible location.", aliases:["public park","public space","town square"], parameters:[{id:"place",label:"Place",type:"text"}], compatibleWith:["action","schedule","participation"] },
  { id:"location.online", name:"Online", kind:"location", category:"Place", description:"The activity takes place online.", aliases:["remote","virtual","on the internet"], parameters:[{id:"platform",label:"Platform (optional)",type:"text"}], compatibleWith:["action","schedule","participation"] },
  { id:"schedule.deadline", name:"Deadline", kind:"schedule", category:"Time", description:"Set the latest time by which the objective should be completed.", aliases:["by","before","deadline","due"], parameters:[{id:"date",label:"Due date",type:"text",required:true}], compatibleWith:["action","objective","participation"] },
  { id:"schedule.duration", name:"Duration", kind:"schedule", category:"Time", description:"Set an expected time commitment.", aliases:["time commitment"], parameters:[{id:"minutes",label:"Minutes",type:"number"}], compatibleWith:["action","objective","participation"] },
  { id:"participation.open", name:"Open participation", kind:"participation", category:"Access", description:"Anyone who meets the stated requirements can participate.", aliases:["anyone","open to all","public"], parameters:[], compatibleWith:["action","constraint","condition"] },
  { id:"participation.invite", name:"Invitation only", kind:"participation", category:"Access", description:"Participation is limited to invited people.", aliases:["invite only","private group"], parameters:[], compatibleWith:["action","constraint","condition"] },
  { id:"verification.attestation", name:"Self-attestation", kind:"verification", category:"Completion", description:"The participant confirms that they completed the quest.", aliases:["confirm","attest","self report"], parameters:[], compatibleWith:["action","objective","outcome"] },
  { id:"verification.photo", name:"Photo evidence", kind:"verification", category:"Completion", description:"A photograph can be submitted as optional or required evidence.", aliases:["photo proof","photographic evidence","picture"], parameters:[], compatibleWith:["action","objective","outcome"] },
  { id:"verification.peer", name:"Peer confirmation", kind:"verification", category:"Completion", description:"Another participant confirms completion.", aliases:["witness","peer review","another person confirms"], parameters:[], compatibleWith:["action","objective","participation"] },
  { id:"reward.scaf", name:"SCAF reward", kind:"reward", category:"Rewards", description:"Attach a configured SCAF reward to completion.", aliases:["reward","scaf","points"], parameters:[{id:"amount",label:"Amount",type:"number"}], compatibleWith:["objective","outcome"] },
  { id:"outcome.community", name:"Community benefit", kind:"outcome", category:"Impact", description:"Describe a benefit produced for a community.", aliases:["community impact","public benefit","collective good"], parameters:[{id:"benefit",label:"Expected benefit",type:"text"}], compatibleWith:["action","objective","verification"] }
];

const localRecognitionPrimitives = primitiveCatalog.filter(item => item.id === "action.screen");

export let questPatterns: QuestPattern[] = [
  { id:"pattern.community-gathering", title:"Bring people together", description:"Create a shared gathering around a purpose, place, and time.", primitiveIds:["action.organize","location.public","schedule.deadline","participation.open","verification.attestation"], tags:["community","social","event"], minutes:120, participation:"group", impact:"Connection and shared experience" },
  { id:"pattern.neighborhood-cleanup", title:"Care for a shared place", description:"Coordinate a small effort to clean or restore a public space.", primitiveIds:["action.clean","location.public","participation.open","condition.minimum_people","verification.photo","outcome.community"], tags:["community","nature","volunteer","environment"], minutes:90, participation:"group", impact:"A cleaner shared environment" },
  { id:"pattern.skill-exchange", title:"Exchange a useful skill", description:"Teach something you know and learn something from another person.", primitiveIds:["action.teach","action.attend","location.public","participation.open","verification.peer"], tags:["learning","community","skills","social"], minutes:60, participation:"group", impact:"Knowledge shared between people" },
  { id:"pattern.local-exploration", title:"Discover somewhere nearby", description:"Explore a place and document something worth noticing.", primitiveIds:["action.visit","action.observe","action.photograph","location.public","verification.photo"], tags:["explore","nature","art","solo"], minutes:45, participation:"either", impact:"A new perspective on a familiar place" },
  { id:"pattern.community-garden", title:"Grow something together", description:"Plant or tend something that can benefit others.", primitiveIds:["action.plant","location.public","participation.open","schedule.duration","verification.photo","outcome.community"], tags:["nature","community","food","environment"], minutes:75, participation:"group", impact:"Living things and shared resources" },
  { id:"pattern.repair-help", title:"Make something useful again", description:"Offer a repair or practical helping hand.", primitiveIds:["action.build","action.help","participation.open","verification.attestation","outcome.community"], tags:["skills","repair","volunteer","community"], minutes:90, participation:"either", impact:"Useful things kept in service" },
  { id:"pattern.creative-contribution", title:"Leave a creative contribution", description:"Make and share something that adds to a common place or conversation.", primitiveIds:["action.create","action.share","participation.open","verification.photo","outcome.community"], tags:["art","create","community","expression"], minutes:60, participation:"either", impact:"A new shared cultural artifact" },
  { id:"pattern.knowledge-trail", title:"Follow a question", description:"Research a local question and publish what you discover.", primitiveIds:["action.research","action.write","action.share","verification.attestation"], tags:["learning","research","explore","solo"], minutes:120, participation:"solo", impact:"Useful knowledge made available" }
];

export function searchPrimitives(query: string, kind?: PrimitiveKind): QuestPrimitive[] {
  const needle = query.trim().toLocaleLowerCase();
  return primitiveCatalog.filter(item => (!kind || item.kind === kind) &&
    (!needle || [item.name,item.description,item.category,...item.aliases].some(value => value.toLocaleLowerCase().includes(needle))));
}

export function getPrimitive(id: string): QuestPrimitive | undefined {
  return primitiveCatalog.find(item => item.id === id);
}

export function compatiblePrimitives(selectedIds: string[]): QuestPrimitive[] {
  const selected = selectedIds.map(getPrimitive).filter((item): item is QuestPrimitive => Boolean(item));
  if (!selected.length) return primitiveCatalog.filter(item => item.kind === "action");
  const allowed = new Set(selected.flatMap(item => item.compatibleWith));
  return primitiveCatalog.filter(item => !selectedIds.includes(item.id) && allowed.has(item.kind));
}

export function discoverLatentQuests(filters: {
  query?: string; category?: string; maxMinutes?: number; participation?: string;
} = {}): QuestPattern[] {
  // Curated patterns are starting archetypes. The latent layer expands every
  // compatible action across optional context facets at request time.
  const facets = [
    { id:"location.public", phrase:"in a public place" },
    { id:"location.online", phrase:"online" },
    { id:"participation.open", phrase:"with open participation" },
    { id:"verification.photo", phrase:"with photo evidence" },
    { id:"outcome.community", phrase:"for community benefit" },
    { id:"schedule.duration", phrase:"with a defined time commitment" }
  ];
  const generated: QuestPattern[] = [];
  for (const action of primitiveCatalog.filter(item => item.kind === "action")) {
    const compatible = facets.filter(facet => {
      const primitive = getPrimitive(facet.id);
      return Boolean(primitive && action.compatibleWith.includes(primitive.kind));
    });
    const combinations = 1 << compatible.length;
    for (let mask = 1; mask < combinations; mask++) {
      const chosen = compatible.filter((_, index) => (mask & (1 << index)) !== 0);
      const ids = [action.id, ...chosen.map(item => item.id)];
      const suffix = chosen.map(item => item.phrase).join(" ");
      const tags = [action.category.toLowerCase(), ...chosen.map(item => {
        const primitive = getPrimitive(item.id);
        return primitive?.category.toLowerCase() ?? "";
      })].filter(Boolean);
      generated.push({
        id: "latent:" + action.id + ":" + mask,
        title: action.name + " " + suffix,
        description: action.description + (suffix ? " This possibility adds " + chosen.map(item => item.phrase).join(", ") + "." : ""),
        primitiveIds: ids,
        tags: [...new Set(tags)],
        minutes: action.category === "Movement" ? 45 : action.category === "Connect" ? 90 : 60,
        participation: chosen.some(item => item.id === "participation.open") ? "either" : "solo",
        impact: chosen.some(item => item.id === "outcome.community") ? "Potential community benefit" : "A self-directed or shared experience"
      });
    }
  }
  const candidates = [...questPatterns, ...generated];
  return candidates
    .map(pattern => {
      const haystack = [pattern.title,pattern.description,pattern.impact,...pattern.tags].join(" ").toLowerCase();
      let score = 0;
      const query = filters.query?.trim().toLowerCase();
      if (query) for (const word of query.split(/\s+/)) if (word.length > 1 && haystack.includes(word)) score += 3;
      if (filters.category && filters.category !== "all" && pattern.tags.includes(filters.category)) score += 4;
      if (filters.participation && filters.participation !== "any" && pattern.participation !== "either" && pattern.participation !== filters.participation) score -= 8;
      if (filters.maxMinutes && pattern.minutes > filters.maxMinutes) score -= 5;
      return { pattern, score };
    })
    .filter(item => item.score >= 0)
    .sort((a,b) => b.score - a.score || a.pattern.minutes - b.pattern.minutes)
    .slice(0, 60)
    .map(item => item.pattern);
}

/** Load the shared catalog when Supabase is configured; retain the bundled seed as an offline fallback. */
export async function loadQuestLibrary(): Promise<boolean> {
  if (!supabase) return false;
  const client = supabase as unknown as {
    from: (table: string) => { select: (columns: string) => { eq: (column: string, value: string) => Promise<{ data: Record<string, unknown>[] | null; error: unknown }> } };
  };
  try {
    const [primitiveResult, patternResult] = await Promise.all([
      client.from("quest_primitives").select("id,name,kind,category,description,aliases,parameters,compatible_with").eq("status","active"),
      client.from("quest_patterns").select("id,title,description,primitive_ids,tags,estimated_minutes,participation,impact").eq("status","published")
    ]);
    if (primitiveResult.error || patternResult.error) throw primitiveResult.error ?? patternResult.error;
    if (primitiveResult.data?.length) {
      const remotePrimitives = primitiveResult.data.map(row => ({
        id:String(row.id), name:String(row.name), kind:String(row.kind) as PrimitiveKind,
        category:String(row.category), description:String(row.description ?? ""),
        aliases:Array.isArray(row.aliases) ? row.aliases.map(String) : [],
        parameters:Array.isArray(row.parameters) ? row.parameters as QuestPrimitive["parameters"] : [],
        compatibleWith:Array.isArray(row.compatible_with) ? row.compatible_with.map(String) as PrimitiveKind[] : []
      }));
      const remoteIds = new Set(remotePrimitives.map(item => item.id));
      primitiveCatalog = [...remotePrimitives, ...localRecognitionPrimitives.filter(item => !remoteIds.has(item.id))];
    }
    if (patternResult.data?.length) {
      questPatterns = patternResult.data.map(row => ({
        id:String(row.id), title:String(row.title), description:String(row.description ?? ""),
        primitiveIds:Array.isArray(row.primitive_ids) ? row.primitive_ids.map(String) : [],
        tags:Array.isArray(row.tags) ? row.tags.map(String) : [],
        minutes:Number(row.estimated_minutes ?? 60),
        participation:String(row.participation ?? "either") as QuestPattern["participation"],
        impact:String(row.impact ?? "")
      }));
    }
    return Boolean(primitiveResult.data?.length || patternResult.data?.length);
  } catch (error) {
    console.warn("Quest library is using its bundled offline catalog:", error);
    return false;
  }
}
