import "./latent.css";
import { compatiblePrimitives, discoverLatentQuests, getPrimitive, primitiveCatalog, questPatterns, searchPrimitives, type PrimitiveKind } from "./library";

type Draft = { title: string; description: string; idea: string; questType: "side_quest" | "quest"; primitiveIds: string[]; primitiveParameters: Record<string, Record<string, string | number>>; message: string; advanced: boolean; definitionOpen: boolean; preview: boolean; category: string };
const draft: Draft = { title:"", description:"", idea:"", questType:"side_quest", primitiveIds:[], primitiveParameters:{}, message:"", advanced:false, definitionOpen:false, preview:false, category:"all" };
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
  return { schema_version:2, quest_type:draft.questType, participant_count:draft.questType === "side_quest" ? 1 : 3, title:draft.title, description:draft.description, composition:draft.primitiveIds.map((id,index)=>({id:"step-"+(index+1),order:index+1,primitive_id:id,parameters:draft.primitiveParameters[id] ?? {}})), completion:{rule:"all"}, publication:{status:"draft"} };
}
function renderComposer(): string {
  const selected = new Set(draft.primitiveIds);
  const suggested = compatiblePrimitives(draft.primitiveIds);
  const categories = [...new Set(primitiveCatalog.map(item=>item.category))].sort();
  return '<form id="quest-builder-form" class="latent-quest latent-builder" autocomplete="off">' +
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
function renderPreview(): string {
  return '<section class="latent-quest"><header class="latent-hero"><div><span class="latent-kicker">PARTICIPANT PREVIEW / NOT PUBLISHED</span><h2>' + esc(draft.title || "Untitled quest") + '</h2><p class="latent-muted">' + esc(draft.description || draft.idea || "No description yet.") + '</p><span class="latent-tag">' + (draft.questType === "side_quest" ? "SIDE QUEST · 1 PLAYER" : "QUEST · 3 PLAYERS") + '</span></div></header>' +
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
  if (action === "open-builder") {
    draft.preview = false;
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
    draft.idea = ""; draft.preview = false; primitiveLibraryOpen = false; draft.message = "A starting composition has been loaded. Make it your own."; if (pattern.participation === "solo") draft.questType = "side_quest"; else if (pattern.participation === "group") draft.questType = "quest";
    (window as Window & { uaQuestTab?: string }).uaQuestTab = "Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder")); return true;
  } else if (action === "browse-primitives") {
    syncQuestDraftFromForm(); primitiveLibraryOpen = !primitiveLibraryOpen;
  } else if (action === "set-quest-type") {
    syncQuestDraftFromForm();
    const questType = target.dataset.questType;
    if (questType !== "side_quest" && questType !== "quest") return false;
    draft.questType = questType;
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
      if (parsed.participant_count !== undefined && parsed.participant_count !== (nextQuestType === "quest" ? 3 : 1)) throw new Error("Participant count must match the selected quest type.");
      draft.questType = nextQuestType;
      draft.primitiveIds = ids; draft.primitiveParameters = parameters; draft.title = String(parsed.title ?? draft.title); draft.description = String(parsed.description ?? draft.description);
      draft.message = "Definition applied.";
    } catch (error) { draft.message = error instanceof Error ? error.message : "Definition could not be applied."; }
  } else if (action === "preview") {
    syncQuestDraftFromForm();
    if (!draft.title.trim()) draft.message = "Give this quest a title before previewing it.";
    else if (!draft.primitiveIds.length) draft.message = "Add at least one primitive to the composition.";
    else {
      const missing = draft.primitiveIds.flatMap(id => { const primitive = getPrimitive(id); return (primitive?.parameters ?? []).filter(parameter => parameter.required && (draft.primitiveParameters[id]?.[parameter.id] === undefined || draft.primitiveParameters[id]?.[parameter.id] === "")).map(parameter => parameter.label); });
      if (missing.length) draft.message = "Complete these required details: " + missing.join(", ") + ".";
      else { draft.preview = true; draft.message = ""; }
    }
  } else if (action === "edit") { draft.preview = false; }
  else if (action === "reset-draft") {
    draft.title = ""; draft.description = ""; draft.idea = ""; draft.questType = "side_quest"; draft.primitiveIds = []; draft.primitiveParameters = {}; draft.message = ""; draft.preview = false; primitiveLibraryOpen = false; primitiveCategory = "all";
  } else return false;
  rerender(); return true;
}
