type ActionType =
  | "action.run" | "action.display" | "action.organize" | "action.visit"
  | "action.observe" | "action.photograph" | "action.record" | "action.create"
  | "action.write" | "action.research" | "action.help" | "action.attend"
  | "action.teach" | "action.collect" | "action.build";

type VerificationType = "verify.attestation" | "verify.photo" | "verify.text" | "verify.peer" | "verify.creator" | "verify.location";
type DetailKind = "location" | "reward" | "verification" | "availability";
type ParsedArgument = { type: "quantity"; value: number; unit: string } | { type: "location"; value: string };
type Objective = {
  id: string;
  action: ActionType;
  label: string;
  arguments: ParsedArgument[];
  verification: VerificationType;
  required: boolean;
  confidence: "recognized" | "needs-review";
  original: string;
};
type Detail = { id: string; kind: DetailKind; value: string };
type QuestDraft = {
  title: string; description: string; sentence: string; objective: Objective | null;
  details: Detail[]; advanced: boolean; definitionOpen: boolean; addMenuOpen: boolean; preview: boolean; message: string;
};
type Option = { value: string; label: string };

const verificationOptions: Option[] = [
  { value: "verify.attestation", label: "Participant confirms completion" },
  { value: "verify.photo", label: "Photo evidence" },
  { value: "verify.text", label: "Written response" },
  { value: "verify.peer", label: "Another participant confirms" },
  { value: "verify.creator", label: "Quest creator reviews it" },
  { value: "verify.location", label: "Location check" }
];
const rewardOptions: Option[] = [
  { value: "none", label: "No reward" },
  { value: "participant-10", label: "10 SCAF to the participant" },
  { value: "balanced", label: "10 SCAF participant + 5 SCAF creator royalty" },
  { value: "participant-20", label: "20 SCAF to the participant" }
];
const availabilityOptions: Option[] = [
  { value: "open", label: "Any time" },
  { value: "single-event", label: "One-time event" },
  { value: "recurring", label: "Recurring" }
];
const detailCatalog: Array<{kind: DetailKind; label: string; description: string}> = [
  { kind: "location", label: "Where it happens", description: "Add or change a place requirement." },
  { kind: "verification", label: "How completion is confirmed", description: "Choose how participants show they did it." },
  { kind: "reward", label: "Reward", description: "Choose the SCAF reward model." },
  { kind: "availability", label: "When it can happen", description: "Set the quest's availability." }
];
let sequence = 1;
const draft: QuestDraft = {
  title: "", description: "", sentence: "", objective: null, details: [],
  advanced: false, definitionOpen: false, addMenuOpen: false, preview: false, message: ""
};

function escape(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] ?? char));
}
function detailValue(kind: DetailKind, fallback: string): string {
  return draft.details.find(item => item.kind === kind)?.value ?? fallback;
}
function parseIntent(input: string): Objective | null {
  const source = input.trim();
  if (!source) return null;
  const text = source.toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
  let action: ActionType | null = null;
  let label = "";
  if (/\b(run|jog|walk|hike)\b/.test(text)) { action = "action.run"; label = "Run / travel on foot"; }
  else if (/\b(display|show|screen|project|play)\b/.test(text) && /\b(movie|film|video)\b/.test(text)) { action = "action.display"; label = "Display a movie"; }
  else if (/\b(host|organize|hold|put on)\b/.test(text) && /\b(movie|film|screening|event|gathering|night)\b/.test(text)) { action = "action.organize"; label = "Organize an event"; }
  else if (/\b(visit|go to|stop at)\b/.test(text)) { action = "action.visit"; label = "Visit a place"; }
  else if (/\b(photograph|photo|take pictures|picture)\b/.test(text)) { action = "action.photograph"; label = "Take photographs"; }
  else if (/\b(help|assist|support)\b/.test(text)) { action = "action.help"; label = "Help someone"; }
  else if (/\b(build|repair|fix)\b/.test(text)) { action = "action.build"; label = "Build or repair"; }
  else if (/\b(write|document|record)\b/.test(text)) { action = "action.write"; label = "Create a written record"; }
  else if (/\b(collect|gather|pick up)\b/.test(text)) { action = "action.collect"; label = "Collect something"; }
  else if (/\b(observe|notice|look for)\b/.test(text)) { action = "action.observe"; label = "Observe something"; }
  else if (/\b(create|make|craft)\b/.test(text)) { action = "action.create"; label = "Create something"; }
  if (!action) return {
    id: "objective-" + sequence++, action: "action.observe", label: "Unrecognized activity",
    arguments: [], verification: "verify.attestation", required: true,
    confidence: "needs-review", original: source
  };

  const args: ParsedArgument[] = [];
  const quantity = text.match(/\b(\d+(?:\.\d+)?)\s*(miles?|mi|kilometers?|km|meters?|metres?|minutes?|mins?|hours?|hrs?|steps?|times?|people|items?)\b/);
  if (quantity) {
    const unit = quantity[2].replace(/s$/, "");
    args.push({ type: "quantity", value: Number(quantity[1]), unit });
  }
  const place = text.match(/\b(?:in|at|around|near|within)\s+(?:a\s+|the\s+)?((?:local\s+)?(?:park|community center|library|school|town square|public space|neighborhood|neighbourhood))\b/);
  if (place) args.push({ type: "location", value: place[1].replace(/\b\w/g, char => char.toUpperCase()) });
  return {
    id: "objective-" + sequence++, action, label, arguments: args,
    verification: "verify.attestation", required: true, confidence: "recognized", original: source
  };
}
function definition() {
  const objective = draft.objective;
  const reward = detailValue("reward", "balanced");
  const amount = reward === "balanced" || reward === "participant-10" ? 10 : reward === "participant-20" ? 20 : 0;
  return {
    schema_version: 3,
    title: draft.title,
    description: draft.description,
    objectives: objective ? [{
      id: objective.id, order: 1, title: objective.label, description: objective.original,
      action: { type: objective.action }, arguments: objective.arguments,
      required: objective.required, verification: { type: objective.verification }
    }] : [],
    completion: { rule: "all" },
    reward: { type: "scaf", model: reward, amount, creator_royalty: reward === "balanced" ? 5 : 0 },
    location: objective?.arguments.find(arg => arg.type === "location") ?? null,
    availability: detailValue("availability", "open")
  };
}
function renderDetail(item: Detail): string {
  const options = item.kind === "reward" ? rewardOptions
    : item.kind === "verification" ? verificationOptions
    : item.kind === "availability" ? availabilityOptions
    : [{ value: "participant-choice", label: "Participant chooses a place" }, { value: "community-place", label: "A designated community place" }, { value: "anywhere-public", label: "Any public place" }];
  const label = detailCatalog.find(entry => entry.kind === item.kind)?.label ?? item.kind;
  return '<div class="quest-nl-detail" data-detail-id="' + escape(item.id) + '" data-detail-kind="' + item.kind + '">' +
    '<label class="quest-field-label">' + escape(label) + '<select data-detail-value>' +
    options.map(option => '<option value="' + escape(option.value) + '"' + (option.value === item.value ? " selected" : "") + '>' + escape(option.label) + '</option>').join("") +
    '</select></label><button type="button" class="quest-icon-action" data-quest-action="remove-detail" data-detail-id="' + escape(item.id) + '" aria-label="Remove detail">×</button></div>';
}
function renderAddMenu(): string {
  const available = detailCatalog.filter(item => !draft.details.some(detail => detail.kind === item.kind));
  return '<div class="quest-add-menu"><span class="quest-kicker">ADD A DETAIL</span>' +
    available.map(item => '<button type="button" class="quest-add-option" data-quest-action="add-detail" data-detail-kind="' + item.kind + '"><strong>' + escape(item.label) + '</strong><small>' + escape(item.description) + '</small><span>＋</span></button>').join("") +
    '</div>';
}
function renderEditor(): string {
  const parsed = draft.objective;
  const status = parsed ? (parsed.confidence === "recognized"
    ? '<span class="quest-nl-status quest-nl-good">STRUCTURE RECOGNIZED</span>'
    : '<span class="quest-nl-status quest-nl-review">NEEDS A LITTLE HELP</span>') : "";
  const args = parsed?.arguments.map(arg => arg.type === "quantity"
    ? '<span class="quest-nl-chip"><small>QUANTITY</small>' + escape(arg.value + " " + arg.unit) + '</span>'
    : '<span class="quest-nl-chip"><small>PLACE</small>' + escape(arg.value) + '</span>').join("") ?? "";
  return '<form id="quest-builder-form" class="quest-builder-form quest-natural-builder" autocomplete="off">' +
    '<header class="quest-builder-intro"><div><span class="quest-kicker">CREATOR WORKSHOP</span><h2>What do you want people to do?</h2><p>Write it the way you would say it. We’ll help turn it into a quest.</p></div><span class="quest-draft-stamp">LOCAL DRAFT</span></header>' +
    '<section class="quest-identity-fields">' +
    '<label class="quest-field-label">YOUR IDEA<textarea id="quest-intent-input" name="intent" rows="3" maxlength="1000" placeholder="Run 5 miles&#10;Display a movie in a local park&#10;Help a neighbor repair a fence">' + escape(draft.sentence) + '</textarea></label>' +
    '<label class="quest-field-label">QUEST TITLE <span class="quest-optional">OPTIONAL UNTIL PREVIEW</span><input name="title" maxlength="100" value="' + escape(draft.title) + '" placeholder="Give this experience a name"></label>' +
    '<label class="quest-field-label">DESCRIPTION <span class="quest-optional">OPTIONAL</span><textarea name="description" rows="2" maxlength="1200" placeholder="Add context, if it needs any…">' + escape(draft.description) + '</textarea></label></section>' +
    (parsed ? '<section class="quest-nl-interpretation"><div class="quest-nl-heading"><div><span class="quest-kicker">WHAT THE SYSTEM UNDERSTOOD</span><strong>' + escape(parsed.label) + '</strong></div>' + status + '</div>' +
      (parsed.confidence === "needs-review" ? '<p class="quest-nl-explain">I couldn’t confidently identify the main activity. Try starting with an action, such as “visit”, “make”, “help”, or “build”. Nothing will be treated as executable until it is understood.</p>' : '<div class="quest-nl-chips"><span class="quest-nl-chip"><small>ACTION</small>' + escape(parsed.action.replace("action.", "")) + '</span>' + args + '</div>') +
      (parsed.confidence === "recognized" ? '<label class="quest-field-label quest-nl-verify">HOW SHOULD COMPLETION BE CONFIRMED?<select id="quest-intent-verification">' + verificationOptions.map(option => '<option value="' + option.value + '"' + (parsed.verification === option.value ? " selected" : "") + '>' + escape(option.label) + '</option>').join("") + '</select></label>' : '') +
      '</section>' : '<div class="quest-construction-empty"><span class="quest-empty-mark">✳</span><strong>Your quest starts with an idea.</strong><p>Type naturally. No special syntax or required vocabulary.</p></div>') +
    '<section class="quest-construction"><div class="quest-nl-details">' + draft.details.map(renderDetail).join("") + '</div>' +
      (draft.addMenuOpen ? renderAddMenu() : '') +
      '<div class="quest-add-row"><button type="button" class="quest-add-button" data-quest-action="toggle-add-menu" aria-expanded="' + draft.addMenuOpen + '"><span>' + (draft.addMenuOpen ? "×" : "+") + '</span>' + (draft.addMenuOpen ? "CLOSE" : "ADD A DETAIL") + '</button></div></section>' +
    (draft.advanced ? '<section class="quest-advanced-content"><div class="quest-definition-tools"><div><strong>Quest definition</strong><small>Structured primitives generated from your idea.</small></div><button type="button" data-quest-action="toggle-definition">' + (draft.definitionOpen ? "CLOSE" : "OPEN") + ' DEFINITION ↗</button></div>' +
      (draft.definitionOpen ? '<label class="quest-field-label quest-definition-label">EDITABLE DEFINITION<textarea id="quest-definition-editor" rows="16" spellcheck="false">' + escape(JSON.stringify(definition(), null, 2)) + '</textarea></label><div class="quest-definition-actions"><button type="button" class="quest-secondary-button" data-quest-action="apply-definition">APPLY DEFINITION</button><span>Advanced edits are validated before replacing the draft.</span></div>' : '') + '</section>' : '') +
    (draft.message ? '<p class="quest-builder-message" role="status">' + escape(draft.message) + '</p>' : '') +
    '<footer class="quest-builder-footer"><span>DESCRIBE THE INTENTION. REFINE ONLY WHAT MATTERS.</span><div><button type="button" class="quest-advanced-link" data-quest-action="toggle-advanced">' + (draft.advanced ? "CLOSE ADVANCED" : "ADVANCED") + '</button><button type="button" class="quest-primary-button" data-quest-action="preview"' + (!parsed || parsed.confidence !== "recognized" ? ' disabled title="The activity needs to be recognized first"' : '') + '>PREVIEW QUEST <span>↗</span></button></div></footer>' +
    '<p class="quest-prototype-note">This first version uses local pattern recognition. Publishing, permanent drafts, and a language-model interpretation service are not connected yet.</p></form>';
}
function renderPreview(): string {
  const objective = draft.objective!;
  const reward = rewardOptions.find(option => option.value === detailValue("reward", "balanced"))?.label ?? "Balanced reward";
  return '<section class="quest-preview"><div class="quest-preview-top"><span class="quest-kicker">PARTICIPANT VIEW / PREVIEW</span><span class="quest-preview-state">NOT PUBLISHED</span></div>' +
    '<h2>' + escape(draft.title.trim() || "Untitled quest") + '</h2><p class="quest-preview-description">' + escape(draft.description || objective.original) + '</p>' +
    '<div class="quest-preview-meta"><span>1 OBJECTIVE</span><span>ALL REQUIRED OBJECTIVES</span></div>' +
    '<div class="quest-preview-objectives"><article><span class="quest-preview-index">01</span><div><strong>' + escape(objective.label) + '</strong><p>' + escape(objective.original) + '</p>' +
    '<small>REQUIRED · ' + escape(verificationOptions.find(option => option.value === objective.verification)?.label ?? "Participant confirms") + '</small></div></article></div>' +
    '<div class="quest-preview-reward"><span>REWARD MODEL</span><strong>' + escape(reward) + '</strong></div>' +
    '<div class="quest-preview-actions"><button type="button" class="quest-secondary-button" data-quest-action="edit">← BACK TO BUILDER</button><button type="button" class="quest-publish-disabled" disabled>PUBLISH · COMING LATER</button></div>' +
    '<p class="quest-prototype-note">Preview only. This quest has not been published.</p></section>';
}
function renderEmptyTab(tab: string): string {
  const content: Record<string, {title:string;body:string;action:string}> = {
    Discover:{title:"Find something worth doing.",body:"Published community experiences will appear here. The workshop is ready for its first creators.",action:"CREATE A QUEST"},
    "My quests":{title:"Your next experience starts here.",body:"Quests you join will have a home here, with their objectives and progress.",action:"EXPLORE THE WORKSHOP"},
    Hosted:{title:"Bring something into the world.",body:"Experiences you create and publish will be collected here.",action:"CREATE A QUEST"}
  };
  const item=content[tab]??content.Discover;
  return '<section class="quest-empty-state"><span class="quest-kicker">QUESTS / '+escape(tab.toUpperCase())+'</span><h2>'+item.title+'</h2><p>'+item.body+'</p><button type="button" class="quest-primary-button" data-quest-action="open-builder">'+item.action+' <span>↗</span></button></section>';
}
function syncFromForm(): void {
  const form=document.querySelector<HTMLFormElement>("#quest-builder-form");
  if(!form)return;
  const title=form.querySelector<HTMLInputElement>('[name="title"]');
  const description=form.querySelector<HTMLTextAreaElement>('[name="description"]');
  const sentence=form.querySelector<HTMLTextAreaElement>('[name="intent"]');
  if(title)draft.title=title.value;
  if(description)draft.description=description.value;
  if(sentence && sentence.value!==draft.sentence){
    draft.sentence=sentence.value;
    const previous=draft.objective;
    const next=parseIntent(draft.sentence);
    if(next && previous && next.original===previous.original) next.verification=previous.verification;
    draft.objective=next;
    draft.message="";
  }
  const verification=form.querySelector<HTMLSelectElement>("#quest-intent-verification");
  if(verification && draft.objective)draft.objective.verification=verification.value as VerificationType;
  form.querySelectorAll<HTMLElement>("[data-detail-id]").forEach(element=>{
    const item=draft.details.find(detail=>detail.id===element.dataset.detailId);
    const value=element.querySelector<HTMLSelectElement>("[data-detail-value]");
    if(item&&value)item.value=value.value;
  });
}
function renderWorkspace(tab:string):string { return tab==="Create" ? (draft.preview?renderPreview():renderEditor()) : renderEmptyTab(tab); }

export function renderQuestWorkspace(tab:string):string { return renderWorkspace(tab); }
export function syncQuestDraftFromForm():void { syncFromForm(); }
export function filterQuestAddOptions(_input:HTMLInputElement):void {}
export function handleQuestWorkshopAction(action:string,target:HTMLElement,rerender:()=>void):boolean {
  if(!action)return false;
  if(action==="toggle-add-menu"){syncFromForm();draft.addMenuOpen=!draft.addMenuOpen;}
  else if(action==="add-detail"){
    syncFromForm();
    const kind=target.dataset.detailKind as DetailKind;
    if(!detailCatalog.some(item=>item.kind===kind))return false;
    if(draft.details.some(item=>item.kind===kind)){draft.message="That detail is already included.";draft.addMenuOpen=false;}
    else{
      const defaults:Record<DetailKind,string>={location:"participant-choice",reward:"balanced",verification:"verify.attestation",availability:"open"};
      draft.details.push({id:"detail-"+sequence++,kind,value:defaults[kind]});
      draft.addMenuOpen=false;draft.message="";
    }
  } else if(action==="remove-detail"){
    syncFromForm();draft.details=draft.details.filter(item=>item.id!==target.dataset.detailId);draft.message="";
  } else if(action==="toggle-advanced"){syncFromForm();draft.advanced=!draft.advanced;if(!draft.advanced)draft.definitionOpen=false;}
  else if(action==="toggle-definition"){syncFromForm();draft.definitionOpen=!draft.definitionOpen;}
  else if(action==="preview"){
    syncFromForm();
    if(!draft.title.trim()){draft.message="Give your quest a title before previewing it.";rerender();return true;}
    if(!draft.objective || draft.objective.confidence!=="recognized"){draft.message="The main activity needs clarification before this quest can be previewed.";rerender();return true;}
    draft.message="";draft.preview=true;
  } else if(action==="edit"){draft.preview=false;}
  else if(action==="open-builder"){
    draft.preview=false;(window as Window&{uaQuestTab?:string}).uaQuestTab="Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder"));return true;
  } else if(action==="apply-definition"){
    const editor=document.querySelector<HTMLTextAreaElement>("#quest-definition-editor");
    try{
      const parsed=JSON.parse(editor?.value??"");
      if(!parsed||!Array.isArray(parsed.objectives)||parsed.objectives.length!==1)throw new Error("This initial composer supports one clear primary objective.");
      const item=parsed.objectives[0];
      const actionType=String(item.action?.type??"") as ActionType;
      const validActions:ActionType[]=["action.run","action.display","action.organize","action.visit","action.observe","action.photograph","action.record","action.create","action.write","action.research","action.help","action.attend","action.teach","action.collect","action.build"];
      if(!validActions.includes(actionType))throw new Error("The objective contains an unsupported action primitive.");
      const args=Array.isArray(item.arguments)?item.arguments as ParsedArgument[]:[];
      if(args.some(arg=>arg.type==="quantity" && (!Number.isFinite(arg.value)||arg.value<=0)))throw new Error("Quantities must be positive numbers.");
      const label=String(item.title??actionType.replace("action.",""));
      draft.objective={id:String(item.id??"objective-"+sequence++),action:actionType,label,arguments:args,verification:String(item.verification?.type??"verify.attestation") as VerificationType,required:item.required!==false,confidence:"recognized",original:String(item.description??draft.sentence)};
      draft.title=String(parsed.title??draft.title);draft.description=String(parsed.description??draft.description);
      const reward=String(parsed.reward?.model??"balanced");
      if(rewardOptions.some(option=>option.value===reward))draft.details=[{id:"detail-"+sequence++,kind:"reward",value:reward}];
      draft.message="Structured definition applied.";
    }catch(error){draft.message=error instanceof Error?error.message:"The definition could not be applied.";}
  } else return false;
  rerender();return true;
}
