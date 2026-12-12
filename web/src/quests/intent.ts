export type QuestIntentKind = "action" | "audience" | "experience" | "temporary" | "time_window" | "duration" | "place" | "relationship";
export type QuestIntentConcept = { kind: QuestIntentKind; label: string; evidence: string; explanation: string };
export type QuestIntentInterpretation = { concepts: QuestIntentConcept[]; summary: string; needsClarification: boolean };
function normalizeIntent(value: string): string {
  return value.toLocaleLowerCase("en-US").normalize("NFKD").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
function hasPhrase(text: string, phrase: string): boolean { return (" " + text + " ").includes(" " + phrase + " "); }
/** Offline, deterministic interpretation. Concepts never silently become executable primitives. */
export function interpretQuestIntent(idea: string): QuestIntentInterpretation {
  const text=normalizeIntent(idea), concepts:QuestIntentConcept[]=[];
  const add=(kind:QuestIntentKind,label:string,evidence:string,explanation:string)=>{if(!concepts.some(x=>x.kind===kind&&x.label===label))concepts.push({kind,label,evidence,explanation});};
  const actions:[RegExp,string,string][]=[
    [/\b(organize|organise|host|coordinate|arrange|put on|set up)\b/,"Organize","Coordinate an event or collective activity."],
    [/\b(create|make|build|design|produce)\b/,"Create","Make or bring something into being."],
    [/\b(research|investigate|study|explore)\b/,"Explore or research","Investigate a subject or place."]
  ];
  for(const [pattern,label,explanation] of actions){const m=text.match(pattern);if(m)add("action",label,m[0],explanation);}
  const audiences:[RegExp,string][]=[[/\bplayers\b/,"Players"],[/\bneighbors\b/,"Neighbors"],[/\bvolunteers\b/,"Volunteers"],[/\b(people|everyone|anyone|participants|members)\b/,"People"]];
  for(const [pattern,label] of audiences){const m=text.match(pattern);if(m)add("audience",label,m[0],"Who the idea appears to involve; this does not set a player limit.");}
  const experiences:[RegExp,string,string][]=[
    [/\bsocial lounge\b/,"Social lounge","A social gathering or lounge-style experience."],
    [/\b(pop up|popup)\b/,"Pop-up","A temporary or occasional experience."],
    [/\b(movie night|film screening)\b/,"Movie screening","A shared film-viewing experience."],
    [/\b(workshop|class|lesson)\b/,"Workshop","A guided learning or making experience."],
    [/\b(gathering|meetup|meet up|party|festival|event)\b/,"Gathering or event","A shared event or gathering."]
  ];
  for(const [pattern,label,explanation] of experiences){const m=text.match(pattern);if(m)add("experience",label,m[0],explanation);}
  if(hasPhrase(text,"lounge")&&!concepts.some(x=>x.kind==="experience"))add("experience","Lounge","lounge","A lounge-style experience; the wording alone does not prove a physical venue.");
  if(hasPhrase(text,"pop up")||hasPhrase(text,"popup"))add("temporary","Temporary","pop up","The experience appears intended to be temporary, not recurring by default.");
  if(hasPhrase(text,"after hours")||hasPhrase(text,"after hour"))add("time_window","After hours","after hours","A time-of-day or operating-window condition, not a duration.");
  else if(hasPhrase(text,"late night")||hasPhrase(text,"at night")||hasPhrase(text,"in the evening")){
    const evidence=hasPhrase(text,"late night")?"late night":hasPhrase(text,"at night")?"at night":"in the evening";
    add("time_window","Evening or nighttime",evidence,"A time-of-day condition; no exact start or end time is assumed.");
  }
  const duration=text.match(/\bfor (?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten) (?:hours?|minutes?|days?|weeks?)\b/);
  if(duration)add("duration","Duration",duration[0],"An explicit length of time.");
  else if(hasPhrase(text,"for a while")||hasPhrase(text,"for some time"))add("duration","Unspecified duration",hasPhrase(text,"for a while")?"for a while":"for some time","A general duration without an exact length.");
  const place=text.match(/\b(in|at|near|around) (the )?(park|library|school|community center|town square)\b/);
  if(place)add("place",place[0].trim(),place[0].trim(),"A possible place reference; confirm the actual location when needed.");
  if(concepts.some(x=>x.kind==="audience")&&concepts.some(x=>x.kind==="action")&&concepts.some(x=>x.kind==="experience"))add("relationship","People organize an experience","audience + action + experience","The sentence connects the audience, organizing action, and intended experience.");
  const needsClarification=concepts.length===0||concepts.some(x=>x.kind==="experience"&&x.label==="Lounge");
  return {concepts,summary:concepts.length?"These are the ideas we can currently identify. Please confirm them before they shape the quest.":"We haven't identified enough meaning to make a reliable suggestion yet.",needsClarification};
}