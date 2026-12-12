import "./latent.css";
import { compatiblePrimitives, discoverLatentQuests, getPrimitive, primitiveCatalog, questPatterns, searchPrimitives, type PrimitiveKind } from "./library";

type Draft = { title: string; description: string; idea: string; questType: "side_quest" | "quest"; primitiveIds: string[]; primitiveParameters: Record<string, Record<string, string | number>>; message: string; advanced: boolean; definitionOpen: boolean; preview: boolean; category: string; locationScope: "anywhere" | "online" | "place" | "route" | "area"; participationMode: "solo" | "group" | "teams" | "open"; minimumParticipants: number; maximumParticipants: number | null; teamCount: number; playersPerTeam: number };
const draft: Draft = { title:"", description:"", idea:"", questType:"side_quest", primitiveIds:[], primitiveParameters:{}, message:"", advanced:false, definitionOpen:false, preview:false, category:"all", locationScope:"anywhere", participationMode:"solo", minimumParticipants:2, maximumParticipants:null, teamCount:2, playersPerTeam:5 };
let discoveryCategory = "all";
let primitiveCategory = "all";
let primitiveLibraryOpen = false;

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[char] ?? char));
}
function primitiveCard(id: string, selected: boolean): string {
  const item = getPrimitive(id);
  if (!item) return "";
  return '<article class="latent-card latent-primitive-option" data-primitive-search="' + esc([item.name,item.description,item.category,...item.aliases].join(" ").toLowerCase()) + '">' +
    '<div class="latent-section-head"><span class="latent-kicker">' + esc(item.category) + ' / ' + esc(item.kind) + '</span><span class="latent-tag">' + (selected ? "ADDED" : "LIBRARY") + '</span></div>' +
    '<h3>' + esc(item.name) + '</h3><p>' + esc(item.description) + '</p>' +
    '<div class="latent-tags">' + item.aliases.slice(0,3).map(alias => '<span class="latent-tag">' + esc(alias) + '</span>').join("") + '</div>' +
    '<button type="button" class="latent-action" data-quest-action="' + (selected ? "remove-primitive" : "add-primitive") + '" data-primitive-id="' + esc(item.id) + '">' + (selected ? "Remove from quest" : "Add to quest") + '</button></article>';
}
function renderDiscovery(): string {
  const patterns = discoverLatentQuests({ category:discoveryCategory });
  const categories = ["all",...new Set([...questPatterns.flatMap(pattern=>pattern.tags),...primitiveCatalog.map(item=>item.category.toLowerCase())])];
  return '<section class="latent-quest">' +
    '<header class="latent-hero"><div><span class="latent-kicker">03 / QUEST DISCOVERY ENGINE</span><h2>Find something worth doing.</h2><p class="latent-muted">Explore experiences assembled from the shared primitive library.</p></div><button type="button" class="latent-action" data-quest-action="open-builder">Create a quest ↗</button></header>' +
    '<input id="quest-discovery-search" class="latent-input" type="search" placeholder="Search activities, interests, and possibilities…">' +
    '<div class="latent-note">These are generated possibilities, not published community quests. Each one is a reusable composition that can be adapted, expanded, and made your own.</div>' +
    '<div class="latent-toolbar">' + categories.map(category => '<button type="button" class="latent-action" data-quest-action="filter-category" data-category="' + category + '" aria-pressed="' + (category===discoveryCategory) + '" style="' + (category===discoveryCategory ? "border-color:var(--telemetry-label);background:#20382b" : "") + '">' + (category==="all" ? "All possibilities" : esc(category)) + '</button>').join("") + '</div>' +
    '<div class="latent-grid">' + patterns.map(pattern => '<article class="latent-card" data-discovery-card="' + esc([pattern.title,pattern.description,...pattern.tags,pattern.impact].join(" ").toLowerCase()) + '">' +
      '<div class="latent-section-head"><span class="latent-kicker">LATENT COMPOSITION</span><span class="latent-tag">' + pattern.minutes + ' MIN</span></div>' +
      '<h3>' + esc(pattern.title) + '</h3><p>' + esc(pattern.description) + '</p>' +
      '<div class="latent-tags">' + pattern.tags.map(tag => '<span class="latent-tag">' + esc(tag) + '</span>').join("") + '</div>' +
      '<small>' + esc(pattern.impact) + ' · ' + esc(pattern.participation) + '</small>' +
      '<button type="button" class="latent-action" data-quest-action="start-pattern" data-pattern-id="' + esc(pattern.id) + '">Explore this possibility ↗</button></article>').join("") + '</div>' +
    '<section class="latent-section"><div class="latent-section-head"><strong>Published quests</strong><span class="latent-kicker">COMMUNITY OFFERINGS</span></div><div class="latent-empty">No published quests are connected yet. Generated possibilities above are starting points, not claims that an event or organizer exists.</div></section>' +
    '<section class="latent-section"><div class="latent-section-head"><strong>Grow the library</strong><span class="latent-kicker">' + primitiveCatalog.length + ' SEED PRIMITIVES</span></div><p class="latent-muted">Every new primitive expands the combinations this engine can express. Browse the library in the composer or propose a missing building block.</p></section></section>';
}
function renderStep(id: string, index: number, editable = false): string {
  const item = getPrimitive(id);
  if (!item) return "";
  const values = draft.primitiveParameters[id] ?? {};
  const fields = item.parameters.map(parameter => {
    const value = values[parameter.id] ?? "";
    const common = 'data-primitive-param="true" data-primitive-id="' + esc(id) + '" data-parameter-id="' + esc(parameter.id) + '" ' + (parameter.required ? "required" : "");
    if (editable && parameter.type === "choice") return '<label class="latent-param-field"><span>' + esc(parameter.label) + '</span><select class="latent-input" ' + common + '><option value="">Choose…</option>' + (parameter.options ?? []).map(option=>'<option value="' + esc(option) + '" ' + (value===option ? "selected" : "") + '>' + esc(option) + '</option>').join("") + '</select></label>';
    if (editable) return '<label class="latent-param-field"><span>' + esc(parameter.label) + (parameter.required ? " *" : "") + '</span><input class="latent-input" type="' + (parameter.type === "number" ? "number" : "text") + '" ' + common + ' value="' + esc(value) + '" placeholder="' + esc(parameter.label) + '"></label>';
    return value !== "" ? '<small class="latent-param-value">' + esc(parameter.label) + ': ' + esc(value) + '</small>' : "";
  }).join("");
  return '<div class="latent-step"><span class="latent-step-index">' + String(index+1).padStart(2,"0") + '</span><div class="latent-step-content"><strong>' + esc(item.name) + '</strong><small>' + esc(item.category) + ' · ' + esc(item.description) + '</small>' + (fields ? '<div class="latent-param-grid">' + fields + '</div>' : '') + '</div>' + (editable ? '<div class="latent-step-tools"><button type="button" data-quest-action="move-up" data-index="' + index + '" aria-label="Move up" ' + (index===0 ? "disabled" : "") + '>↑</button><button type="button" data-quest-action="move-down" data-index="' + index + '" aria-label="Move down" ' + (index===draft.primitiveIds.length-1 ? "disabled" : "") + '>↓</button><button type="button" data-quest-action="remove-primitive" data-primitive-id="' + esc(id) + '" aria-label="Remove">×</button></div>' : '') + '</div>';
}
function definition(): object {
  const participantCount = draft.participationMode === "solo" ? 1 : draft.participationMode === "teams" ? draft.teamCount * draft.playersPerTeam : draft.minimumParticipants;
  return { schema_version:3, quest_type:draft.participationMode === "solo" ? "side_quest" : "quest", participant_count:participantCount, participation:{mode:draft.participationMode,minimum:draft.participationMode === "solo" ? 1 : participantCount,maximum:draft.maximumParticipants,team_count:draft.participationMode === "teams" ? draft.teamCount : null,players_per_team:draft.participationMode === "teams" ? draft.playersPerTeam : null}, location:{scope:draft.locationScope}, title:draft.title, description:draft.description, composition:draft.primitiveIds.map((id,index)=>({id:"step-"+(index+1),order:index+1,primitive_id:id,parameters:draft.primitiveParameters[id] ?? {}})), completion:{rule:"all"}, publication:{status:"draft"} };
}
function renderAdvancedComposer(): string {
  const selected = new Set(draft.primitiveIds);
  const suggested = compatiblePrimitives(draft.primitiveIds);
  const categories = [...new Set(primitiveCatalog.map(item=>item.category))].sort();
  return '<form id="quest-builder-form" class="latent-quest latent-builder" autocomplete="off">' +
    '<button type="button" class="latent-action" data-quest-action="return-guided">← Guided builder</button>' +
    '<header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / CREATOR STUDIO</span><h2>Make something happen.</h2><p class="latent-muted">Start with what you imagine. Shape it into an experience someone can actually take part in.</p></div><span class="latent-tag">DRAFT · PRIVATE</span></header>' +
    '<section class="latent-builder-basics">' +
      '<label class="latent-section"><span class="latent-kicker">GIVE IT A NAME</span><input class="latent-input latent-title-input" name="title" maxlength="120" placeholder="A name people will remember" value="' + esc(draft.title) + '"></label>' +
      '<label class="latent-section"><span class="latent-kicker">WHAT IS THE EXPERIENCE?</span><textarea class="latent-textarea" name="description" rows="3" maxlength="1200" placeholder="Describe what happens, why it matters, or what someone can expect…">' + esc(draft.description || draft.idea) + '</textarea></label>' +
    '</section>' +
    '<section class="latent-section latent-participation"><div class="latent-section-head"><div><span class="latent-kicker">01 / PARTICIPATION</span><h3>Who takes part?</h3></div><span class="latent-muted">Choose the shape of this experience.</span></div><div class="latent-grid latent-type-grid">' +
      '<button type="button" class="latent-card latent-type-option" data-quest-action="set-quest-type" data-quest-type="side_quest" aria-pressed="' + (draft.questType === "side_quest") + '"><span class="latent-type-count">01 <small>PLAYER</small></span><h3>Side Quest</h3><p>A complete experience for one player.</p><span class="latent-type-mark">' + (draft.questType === "side_quest" ? "SELECTED" : "CHOOSE SIDE QUEST") + '</span></button>' +
      '<button type="button" class="latent-card latent-type-option" data-quest-action="set-quest-type" data-quest-type="quest" aria-pressed="' + (draft.questType === "quest") + '"><span class="latent-type-count">03 <small>PLAYERS</small></span><h3>Quest</h3><p>A coordinated experience undertaken by a three-player team.</p><span class="latent-type-mark">' + (draft.questType === "quest" ? "SELECTED" : "CHOOSE QUEST") + '</span></button>' +
    '</div></section>' +
    '<section class="latent-section latent-composition"><div class="latent-section-head"><div><span class="latent-kicker">02 / COMPOSITION</span><h3>What happens?</h3></div><span class="latent-tag">' + draft.primitiveIds.length + ' ' + (draft.primitiveIds.length === 1 ? "BUILDING BLOCK" : "BUILDING BLOCKS") + '</span></div>' +
      (draft.primitiveIds.length ? '<div class="latent-flow">' + draft.primitiveIds.map((id,index)=>renderStep(id,index,true)).join("") + '</div>' : '<div class="latent-empty latent-canvas-empty"><span class="latent-empty-symbol">✳</span><strong>Your experience starts here.</strong><p>Add a building block to describe an action, objective, condition, or outcome. There is no required recipe.</p></div>') +
      '<button type="button" class="latent-add-block" data-quest-action="browse-primitives"><span class="latent-add-symbol">＋</span><span><strong>' + (primitiveLibraryOpen ? "Building block library" : "Add a building block") + '</strong><small>' + (primitiveLibraryOpen ? "Choose from the available primitives below." : "Explore actions, objectives, places, resources, and more.") + '</small></span><span class="latent-add-chevron">' + (primitiveLibraryOpen ? "−" : "↗") + '</span></button>' +
    '</section>' +
    (primitiveLibraryOpen ? '<section class="latent-library-panel"><div class="latent-section-head"><div><span class="latent-kicker">PRIMITIVE LIBRARY</span><h3>Find a building block.</h3></div><button type="button" class="latent-action" data-quest-action="browse-primitives">Close</button></div>' +
      '<input id="quest-parameter-search" class="latent-input" type="search" placeholder="Search by action, idea, or synonym…">' +
      '<div class="latent-toolbar latent-category-toolbar">' + ["all",...categories].map(category=>'<button type="button" class="latent-action" data-quest-action="filter-primitive-category" data-category="' + esc(category) + '" aria-pressed="' + (category===primitiveCategory) + '">' + (category==="all" ? "Everything" : esc(category)) + '</button>').join("") + '</div>' +
      '<div class="latent-grid latent-primitive-grid" id="quest-primitive-results">' + primitiveCatalog.map(item=>primitiveCard(item.id,selected.has(item.id))).join("") + '</div>' +
      (suggested.length ? '<div class="latent-section latent-suggestions"><span class="latent-kicker">POSSIBLE NEXT BUILDING BLOCKS</span><div class="latent-tags">' + suggested.slice(0,10).map(item=>'<button type="button" class="latent-action" data-quest-action="add-primitive" data-primitive-id="' + esc(item.id) + '">' + esc(item.name) + ' ＋</button>').join("") + '</div></div>' : '') +
    '</section>' : '') +
    '<section class="latent-advanced"><button type="button" class="latent-advanced-toggle" data-quest-action="toggle-definition"><span><span class="latent-kicker">ADVANCED</span><strong>Inspect the quest definition</strong></span><span>' + (draft.definitionOpen ? "−" : "+") + '</span></button>' +
      (draft.definitionOpen ? '<div class="latent-advanced-body"><p class="latent-muted">For creators who want to work directly with the structured definition.</p><textarea class="latent-textarea" id="quest-definition-editor" rows="14" spellcheck="false">' + esc(JSON.stringify(definition(),null,2)) + '</textarea><button type="button" class="latent-action" data-quest-action="apply-definition">Apply definition</button></div>' : '') +
    '</section>' +
    (draft.message ? '<p role="status" class="latent-note">' + esc(draft.message) + '</p>' : '') +
    '<footer class="latent-builder-footer"><button type="button" class="latent-action latent-preview-action" data-quest-action="preview">Preview experience ↗</button><button type="button" class="latent-text-action" data-quest-action="reset-draft">Start over</button></footer>' +
    '<p class="latent-builder-footnote">Your draft is private. Nothing is published or offered to other players until publishing is implemented.</p></form>';
}
const activityChoices = [
  {id:"research",title:"Find something out",description:"Investigate a question, gather evidence, and share what you learn.",primitives:["action.research","action.write","action.share","verification.attestation"]},
  {id:"sport",title:"Play a game together",description:"Organize a game, bring players together, and record what happens.",primitives:["action.organize","action.attend","action.observe","action.write","condition.minimum_people","verification.peer"]},
  {id:"create",title:"Make something",description:"Create an object, artwork, resource, or experience.",primitives:["action.create","action.share","verification.attestation"]},
  {id:"explore",title:"Explore somewhere",description:"Visit a place, notice things, and document what you discover.",primitives:["action.visit","action.observe","action.photograph","verification.photo"]},
  {id:"help",title:"Help or improve something",description:"Meet a need, repair something, or make a shared place better.",primitives:["action.help","action.build","outcome.community","verification.attestation"]},
  {id:"gather",title:"Bring people together",description:"Organize a gathering, event, or shared experience.",primitives:["action.gather","action.organize","action.attend","verification.attestation"]}
];
function renderSimpleComposer(): string {
  const selected = new Set(draft.primitiveIds);
  const participantCount = draft.participationMode === "solo" ? 1 : draft.participationMode === "teams" ? draft.teamCount * draft.playersPerTeam : draft.minimumParticipants;
  const activities = activityChoices.map(choice => {
    const active = choice.primitives.every(id => selected.has(id));
    return '<button type="button" class="latent-card latent-activity-option" data-quest-action="add-activity" data-activity-id="' + choice.id + '" aria-pressed="' + active + '"><h3>' + choice.title + '</h3><p>' + choice.description + '</p><span class="latent-type-mark">' + (active ? "IN YOUR QUEST ✓" : "ADD THIS IDEA ＋") + '</span></button>';
  }).join("");
  const locations = [["anywhere","Anywhere","No particular place required."],["online","Online","On the internet or remotely."],["place","At a place","One specific destination or venue."],["route","Along a route","Move between places."],["area","Within an area","A neighborhood, park, or region."]];
  const participation = [["solo","Just one person","A complete solo experience."],["group","A group together","People work or participate together."],["teams","Teams","Set the number of teams and players per team."],["open","Open participation","Let participation grow; set a starting minimum."]];
  return '<form id="quest-builder-form" class="latent-quest latent-builder latent-simple-builder" autocomplete="off">' +
    '<header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / CREATOR STUDIO</span><h2>What would you like to make happen?</h2><p class="latent-muted">Start with an idea. We will help shape the details as you go.</p></div><span class="latent-tag">PRIVATE DRAFT</span></header>' +
    '<section class="latent-builder-basics"><label class="latent-section"><span class="latent-kicker">GIVE IT A NAME</span><input class="latent-input latent-title-input" name="title" maxlength="120" placeholder="A name people will remember" value="' + esc(draft.title) + '"></label><label class="latent-section"><span class="latent-kicker">TELL US THE IDEA</span><textarea class="latent-textarea" name="description" rows="3" maxlength="1200" placeholder="What do you imagine happening?">' + esc(draft.description || draft.idea) + '</textarea></label></section>' +
    '<section class="latent-section"><div class="latent-section-head"><div><span class="latent-kicker">01 / START WITH AN ACTIVITY</span><h3>What will people do?</h3></div><span class="latent-muted">Choose one or more. Change them later.</span></div><div class="latent-grid latent-activity-grid">' + activities +
    '<button type="button" class="latent-card latent-activity-option" data-quest-action="open-advanced"><h3>Something different</h3><p>Explore the full activity and building-block library.</p><span class="latent-type-mark">ADVANCED CONSTRUCTION ↗</span></button></div></section>' +
    '<section class="latent-section"><div class="latent-section-head"><div><span class="latent-kicker">02 / WHERE?</span><h3>Where can it happen?</h3></div><span class="latent-muted">A place is optional.</span></div><div class="latent-grid latent-context-grid">' +
    locations.map(([id,label,desc]) => '<button type="button" class="latent-card latent-context-option" data-quest-action="set-location-scope" data-scope="' + id + '" aria-pressed="' + (draft.locationScope===id) + '"><strong>' + label + '</strong><small>' + desc + '</small></button>').join("") +
    '</div></section>' +
    '<section class="latent-section"><div class="latent-section-head"><div><span class="latent-kicker">03 / WHO?</span><h3>Who takes part?</h3></div><span class="latent-muted">Set the shape, not a ceiling.</span></div><div class="latent-grid latent-context-grid">' +
    participation.map(([id,label,desc]) => '<button type="button" class="latent-card latent-context-option" data-quest-action="set-participation-mode" data-mode="' + id + '" aria-pressed="' + (draft.participationMode===id) + '"><strong>' + label + '</strong><small>' + desc + '</small></button>').join("") +
    '</div>' +
    (draft.participationMode === "teams" ? '<div class="latent-config-row"><label>Number of teams<input class="latent-input" type="number" name="teamCount" min="2" max="100" value="' + draft.teamCount + '"></label><label>Players per team<input class="latent-input" type="number" name="playersPerTeam" min="1" max="1000" value="' + draft.playersPerTeam + '"></label><p class="latent-note">That makes ' + participantCount + ' players in total. Team structure is not limited to three players.</p></div>' : draft.participationMode !== "solo" ? '<div class="latent-config-row"><label>Minimum participants<input class="latent-input" type="number" name="minimumParticipants" min="2" max="10000" value="' + draft.minimumParticipants + '"></label><label>Maximum participants (optional)<input class="latent-input" type="number" name="maximumParticipants" min="2" max="10000" value="' + (draft.maximumParticipants ?? "") + '" placeholder="No fixed maximum"></label></div>' : '') +
    '</section>' +
    '<section class="latent-section latent-composition"><div class="latent-section-head"><div><span class="latent-kicker">04 / YOUR QUEST</span><h3>What happens?</h3></div><span class="latent-tag">' + draft.primitiveIds.length + ' ACTIVITIES</span></div>' +
    (draft.primitiveIds.length ? '<div class="latent-flow">' + draft.primitiveIds.map((id,index)=>renderStep(id,index,true)).join("") + '</div>' : '<div class="latent-empty latent-canvas-empty"><strong>Your quest is taking shape.</strong><p>Choose an activity above. You can reveal more detail whenever you need it.</p></div>') +
    '<button type="button" class="latent-add-block" data-quest-action="open-advanced"><span class="latent-add-symbol">＋</span><span><strong>More ways to build</strong><small>Open the complete library of actions, objectives, conditions, and more.</small></span><span class="latent-add-chevron">↗</span></button></section>' +
    (draft.message ? '<p role="status" class="latent-note">' + esc(draft.message) + '</p>' : '') +
    '<footer class="latent-builder-footer"><button type="button" class="latent-action latent-preview-action" data-quest-action="preview">Preview experience ↗</button><button type="button" class="latent-text-action" data-quest-action="reset-draft">Start over</button></footer>' +
    '<p class="latent-builder-footnote">Your draft is private. Nothing is published or offered to other players yet.</p></form>';
}
function renderComposer(): string { return draft.advanced ? renderAdvancedComposer() : renderSimpleComposer(); }
function renderPreview(): string {
  const participantSummary = draft.participationMode === "solo" ? "1 PLAYER" : draft.participationMode === "teams" ? draft.teamCount + " TEAMS · " + draft.playersPerTeam + " PER TEAM · " + (draft.teamCount * draft.playersPerTeam) + " PLAYERS" : (draft.participationMode === "open" ? "OPEN GROUP · " : "GROUP · ") + "MINIMUM " + draft.minimumParticipants + (draft.maximumParticipants ? " · MAXIMUM " + draft.maximumParticipants : "");
  const locationSummary = ({anywhere:"ANYWHERE",online:"ONLINE",place:"ONE PLACE",route:"ROUTE",area:"DEFINED AREA"} as Record<string,string>)[draft.locationScope];
  return '<section class="latent-quest"><header class="latent-hero"><div><span class="latent-kicker">PARTICIPANT PREVIEW / NOT PUBLISHED</span><h2>' + esc(draft.title || "Untitled quest") + '</h2><p class="latent-muted">' + esc(draft.description || draft.idea || "No description yet.") + '</p><span class="latent-tag">' + (draft.questType === "side_quest" ? "SIDE QUEST" : "QUEST") + '</span> <span class="latent-tag">' + esc(participantSummary) + '</span> <span class="latent-tag">' + esc(locationSummary) + '</span></div></header>' +
    '<div class="latent-section"><strong>What happens</strong>' + draft.primitiveIds.map((id,index)=>renderStep(id,index,false)).join("") + '</div>' +
    '<div class="latent-note">This is a draft preview. A generated composition is not a published quest, and no participation or reward is being offered yet.</div>' +
    '<button type="button" class="latent-action" data-quest-action="edit">← Return to composer</button></section>';
}
function renderEmpty(tab: string): string {
  const hosted = tab === "Hosted";
  return '<section class="latent-quest"><span class="latent-kicker">QUESTS / ' + esc(tab.toUpperCase()) + '</span><h2>' + (hosted ? "Your hosted quests" : "Your quest activity") + '</h2><p class="latent-muted">' + (hosted ? "Published quests you create will appear here once publishing is connected." : "Quests you join and your progress will appear here once participation is connected.") + '</p><div class="latent-empty">This view is reserved for real saved records. We will not fill it with generated placeholders.</div><button type="button" class="latent-action" data-quest-action="open-builder">Create a quest ↗</button></section>';
}
export function renderQuestWorkspace(tab: string): string {
  if (tab === "Create") return draft.preview ? renderPreview() : renderComposer();
  if (tab === "My quests" || tab === "Hosted") return renderEmpty(tab);
  return renderDiscovery();
}
export function syncQuestDraftFromForm(): void {
  const form = document.querySelector<HTMLFormElement>("#quest-builder-form");
  if (!form) return;
  const title = form.querySelector<HTMLInputElement>('[name="title"]');
  const description = form.querySelector<HTMLTextAreaElement>('[name="description"]');
  const idea = form.querySelector<HTMLTextAreaElement>('[name="idea"]');
  if (title) draft.title = title.value;
  if (description) draft.description = description.value;
  if (idea) draft.idea = idea.value;
  const selectedLocation = form.querySelector<HTMLButtonElement>("[data-scope][aria-pressed=true]");
  if (selectedLocation?.dataset.scope) draft.locationScope = selectedLocation.dataset.scope as Draft["locationScope"];
  const selectedMode = form.querySelector<HTMLButtonElement>("[data-mode][aria-pressed=true]");
  if (selectedMode?.dataset.mode) draft.participationMode = selectedMode.dataset.mode as Draft["participationMode"];
  const teamCount = form.querySelector<HTMLInputElement>('[name="teamCount"]'); if (teamCount && Number(teamCount.value) >= 2) draft.teamCount = Math.min(100,Math.floor(Number(teamCount.value)));
  const playersPerTeam = form.querySelector<HTMLInputElement>('[name="playersPerTeam"]'); if (playersPerTeam && Number(playersPerTeam.value) >= 1) draft.playersPerTeam = Math.min(1000,Math.floor(Number(playersPerTeam.value)));
  const minimum = form.querySelector<HTMLInputElement>('[name="minimumParticipants"]'); if (minimum && Number(minimum.value) >= 2) draft.minimumParticipants = Math.min(10000,Math.floor(Number(minimum.value)));
  const maximum = form.querySelector<HTMLInputElement>('[name="maximumParticipants"]'); if (maximum) draft.maximumParticipants = maximum.value.trim() && Number(maximum.value) >= 2 ? Math.min(10000,Math.floor(Number(maximum.value))) : null;
  form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-primitive-param]").forEach(input => {
    const primitiveId = input.dataset.primitiveId ?? "";
    const parameterId = input.dataset.parameterId ?? "";
    if (!primitiveId || !parameterId) return;
    const primitive = getPrimitive(primitiveId);
    const parameter = primitive?.parameters.find(item => item.id === parameterId);
    if (!parameter) return;
    const value = parameter.type === "number" && input.value.trim() !== "" ? Number(input.value) : input.value;
    draft.primitiveParameters[primitiveId] ??= {};
    draft.primitiveParameters[primitiveId][parameterId] = value;
  });
}
export function filterQuestAddOptions(input: HTMLInputElement): void {
  const query = input.value.trim().toLowerCase();
  if (input.id === "quest-parameter-search") {
    document.querySelectorAll<HTMLElement>(".latent-primitive-option").forEach(card => {
      const matches = (card.dataset.primitiveSearch ?? "").includes(query);
      const categoryMatches = primitiveCategory === "all" || card.querySelector(".latent-kicker")?.textContent?.toLowerCase().includes(primitiveCategory.toLowerCase());
      card.hidden = !(matches && categoryMatches);
    });
  }
  if (input.id === "quest-discovery-search") {
    document.querySelectorAll<HTMLElement>("[data-discovery-card]").forEach(card => { card.hidden = !(card.dataset.discoveryCard ?? "").includes(query); });
  }
}
export function handleQuestWorkshopAction(action: string, target: HTMLElement, rerender: () => void): boolean {
  if (!action) return false;
  if (action === "open-advanced") { syncQuestDraftFromForm(); draft.advanced = true; draft.message = ""; rerender(); return true; }
  if (action === "return-guided") { syncQuestDraftFromForm(); draft.advanced = false; draft.message = ""; rerender(); return true; }
  if (action === "set-location-scope") { syncQuestDraftFromForm(); draft.locationScope = (target.dataset.scope ?? "anywhere") as Draft["locationScope"]; rerender(); return true; }
  if (action === "set-participation-mode") { syncQuestDraftFromForm(); draft.participationMode = (target.dataset.mode ?? "solo") as Draft["participationMode"]; draft.questType = draft.participationMode === "solo" ? "side_quest" : "quest"; rerender(); return true; }
  if (action === "add-activity") {
    syncQuestDraftFromForm();
    const choice = activityChoices.find(item => item.id === target.dataset.activityId);
    if (!choice) return false;
    for (const id of choice.primitives) if (!draft.primitiveIds.includes(id) && getPrimitive(id)) draft.primitiveIds.push(id);
    draft.questType = draft.participationMode === "solo" ? "side_quest" : "quest";
    draft.message = choice.title + " added. You can add another activity or adjust the details below.";
    rerender(); return true;
  }
  if (action === "open-builder") {
    draft.preview = false; draft.advanced = false;
    (window as Window & { uaQuestTab?: string }).uaQuestTab = "Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder"));
    return true;
  }
  if (action === "filter-category") { discoveryCategory = target.dataset.category ?? "all"; }
  else if (action === "filter-primitive-category") { primitiveCategory = target.dataset.category ?? "all"; }
  else if (action === "start-pattern") {
    const pattern = discoverLatentQuests({ category:discoveryCategory }).find(item => item.id === target.dataset.patternId) ?? questPatterns.find(item => item.id === target.dataset.patternId);
    if (!pattern) return false;
    draft.primitiveIds = [...pattern.primitiveIds]; draft.primitiveParameters = {}; draft.title = pattern.title; draft.description = pattern.description;
    draft.idea = ""; draft.preview = false; draft.advanced = false; primitiveLibraryOpen = false; draft.message = "A starting composition has been loaded. Make it your own."; if (pattern.participation === "solo") { draft.questType = "side_quest"; draft.participationMode = "solo"; } else if (pattern.participation === "group") { draft.questType = "quest"; draft.participationMode = "group"; draft.minimumParticipants = Math.max(3,draft.minimumParticipants); }
    (window as Window & { uaQuestTab?: string }).uaQuestTab = "Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder")); return true;
  } else if (action === "browse-primitives") {
    syncQuestDraftFromForm(); primitiveLibraryOpen = !primitiveLibraryOpen;
  } else if (action === "set-quest-type") {
    syncQuestDraftFromForm();
    const questType = target.dataset.questType;
    if (questType !== "side_quest" && questType !== "quest") return false;
    draft.questType = questType;
    draft.participationMode = questType === "side_quest" ? "solo" : "group";
    if (questType === "quest" && draft.minimumParticipants < 3) draft.minimumParticipants = 3;
  } else if (action === "add-primitive") {
    const id = target.dataset.primitiveId ?? "";
    if (!getPrimitive(id)) return false;
    if (!draft.primitiveIds.includes(id)) draft.primitiveIds.push(id);
    draft.primitiveParameters[id] ??= {};
    primitiveLibraryOpen = true;
    draft.message = "";
  } else if (action === "remove-primitive") {
    draft.primitiveIds = draft.primitiveIds.filter(id => id !== target.dataset.primitiveId);
    delete draft.primitiveParameters[target.dataset.primitiveId ?? ""];
  } else if (action === "move-up" || action === "move-down") {
    const index = Number(target.dataset.index);
    const next = action === "move-up" ? index - 1 : index + 1;
    if (!Number.isInteger(index) || next < 0 || next >= draft.primitiveIds.length) return false;
    [draft.primitiveIds[index],draft.primitiveIds[next]] = [draft.primitiveIds[next],draft.primitiveIds[index]];
  } else if (action === "toggle-definition") {
    syncQuestDraftFromForm(); draft.definitionOpen = !draft.definitionOpen;
  } else if (action === "apply-definition") {
    syncQuestDraftFromForm();
    try {
      const parsed = JSON.parse(document.querySelector<HTMLTextAreaElement>("#quest-definition-editor")?.value ?? "");
      if (!Array.isArray(parsed.composition)) throw new Error("Definition must contain a composition array.");
      const ids = parsed.composition.map((step: {primitive_id?:unknown}) => String(step.primitive_id ?? ""));
      if (ids.some((id:string) => !getPrimitive(id))) throw new Error("The definition contains an unknown primitive.");
      const parameters: Record<string, Record<string, string | number>> = {};
      parsed.composition.forEach((step: {primitive_id?:unknown;parameters?:unknown}) => {
        const id = String(step.primitive_id ?? "");
        const primitive = getPrimitive(id);
        if (!primitive) return;
        const source = step.parameters && typeof step.parameters === "object" && !Array.isArray(step.parameters) ? step.parameters as Record<string, unknown> : {};
        parameters[id] = {};
        for (const parameter of primitive.parameters) {
          const value = source[parameter.id];
          if (value === undefined || value === null || value === "") continue;
          if (parameter.type === "number") {
            const numberValue = Number(value);
            if (!Number.isFinite(numberValue)) throw new Error(parameter.label + " must be a number.");
            parameters[id][parameter.id] = numberValue;
          } else parameters[id][parameter.id] = String(value);
        }
      });
      if (parsed.quest_type !== undefined && parsed.quest_type !== "side_quest" && parsed.quest_type !== "quest") throw new Error("Quest type must be side_quest or quest.");
      const nextQuestType = parsed.quest_type ?? draft.questType;
      if (parsed.participant_count !== undefined && (!Number.isInteger(parsed.participant_count) || parsed.participant_count < 1)) throw new Error("Participant count must be a positive whole number.");
      draft.questType = nextQuestType;
      const participation = parsed.participation && typeof parsed.participation === "object" ? parsed.participation as Record<string, unknown> : null;
      if (participation?.mode === "solo" || participation?.mode === "group" || participation?.mode === "teams" || participation?.mode === "open") draft.participationMode = participation.mode;
      else draft.participationMode = nextQuestType === "side_quest" ? "solo" : "group";
      if (participation && Number.isInteger(participation.minimum) && Number(participation.minimum) >= 1) draft.minimumParticipants = Number(participation.minimum);
      if (participation && (participation.maximum === null || Number.isInteger(participation.maximum))) draft.maximumParticipants = participation.maximum === null ? null : Number(participation.maximum);
      if (participation && Number.isInteger(participation.team_count) && Number(participation.team_count) >= 2) draft.teamCount = Number(participation.team_count);
      if (participation && Number.isInteger(participation.players_per_team) && Number(participation.players_per_team) >= 1) draft.playersPerTeam = Number(participation.players_per_team);
      const location = parsed.location && typeof parsed.location === "object" ? parsed.location as Record<string, unknown> : null;
      if (location && ["anywhere","online","place","route","area"].includes(String(location.scope))) draft.locationScope = String(location.scope) as Draft["locationScope"];
      draft.primitiveIds = ids; draft.primitiveParameters = parameters; draft.title = String(parsed.title ?? draft.title); draft.description = String(parsed.description ?? draft.description);
      draft.message = "Definition applied.";
    } catch (error) { draft.message = error instanceof Error ? error.message : "Definition could not be applied."; }
  } else if (action === "preview") {
    syncQuestDraftFromForm();
    if (!draft.title.trim()) draft.message = "Give this quest a title before previewing it.";
    else if (!draft.primitiveIds.length) draft.message = "Add at least one activity to the composition.";
    else if (draft.participationMode === "teams" && (draft.teamCount < 2 || draft.playersPerTeam < 1)) draft.message = "Choose at least two teams and one player per team.";
    else if (draft.participationMode !== "solo" && draft.participationMode !== "teams" && (draft.minimumParticipants < 2 || (draft.maximumParticipants !== null && draft.maximumParticipants < draft.minimumParticipants))) draft.message = "Check the minimum and maximum participant numbers.";
    else {
      const missing = draft.primitiveIds.flatMap(id => { const primitive = getPrimitive(id); return (primitive?.parameters ?? []).filter(parameter => parameter.required && (draft.primitiveParameters[id]?.[parameter.id] === undefined || draft.primitiveParameters[id]?.[parameter.id] === "")).map(parameter => parameter.label); });
      if (missing.length) draft.message = "Complete these required details: " + missing.join(", ") + ".";
      else { draft.preview = true; draft.message = ""; }
    }
  } else if (action === "edit") { draft.preview = false; }
  else if (action === "reset-draft") {
    draft.title = ""; draft.description = ""; draft.idea = ""; draft.questType = "side_quest"; draft.primitiveIds = []; draft.primitiveParameters = {}; draft.message = ""; draft.preview = false; draft.advanced = false; draft.locationScope = "anywhere"; draft.participationMode = "solo"; draft.minimumParticipants = 2; draft.maximumParticipants = null; draft.teamCount = 2; draft.playersPerTeam = 5; primitiveLibraryOpen = false; primitiveCategory = "all";
  } else return false;
  rerender(); return true;
}
