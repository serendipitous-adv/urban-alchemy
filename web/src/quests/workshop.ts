import "./latent.css";
import { compatiblePrimitives, discoverLatentQuests, getPrimitive, primitiveCatalog, questPatterns, searchPrimitives, type PrimitiveKind } from "./library";

type Draft = { title: string; description: string; idea: string; questType: "side_quest" | "quest"; primitiveIds: string[]; message: string; advanced: boolean; definitionOpen: boolean; preview: boolean; category: string };
const draft: Draft = { title:"", description:"", idea:"", questType:"side_quest", primitiveIds:[], message:"", advanced:false, definitionOpen:false, preview:false, category:"all" };
let discoveryCategory = "all";
let primitiveCategory = "all";
let sequence = 1;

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
function renderStep(id: string, index: number): string {
  const item = getPrimitive(id);
  if (!item) return "";
  return '<div class="latent-step"><span class="latent-step-index">' + String(index+1).padStart(2,"0") + '</span><div><strong>' + esc(item.name) + '</strong><small>' + esc(item.category) + ' · ' + esc(item.description) + '</small></div><div class="latent-step-tools"><button type="button" data-quest-action="move-up" data-index="' + index + '" aria-label="Move up" ' + (index===0 ? "disabled" : "") + '>↑</button><button type="button" data-quest-action="move-down" data-index="' + index + '" aria-label="Move down" ' + (index===draft.primitiveIds.length-1 ? "disabled" : "") + '>↓</button><button type="button" data-quest-action="remove-primitive" data-primitive-id="' + esc(id) + '" aria-label="Remove">×</button></div></div>';
}
function definition(): object {
  return { schema_version:2, quest_type:draft.questType, participant_count:draft.questType === "side_quest" ? 1 : 3, title:draft.title, description:draft.description, composition:draft.primitiveIds.map((id,index)=>({id:"step-"+(index+1),order:index+1,primitive_id:id,parameters:{}})), completion:{rule:"all"}, publication:{status:"draft"} };
}
function renderComposer(): string {
  const selected = new Set(draft.primitiveIds);
  const suggested = compatiblePrimitives(draft.primitiveIds);
  const categories = [...new Set(primitiveCatalog.map(item=>item.category))].sort();
  return '<form id="quest-builder-form" class="latent-quest" autocomplete="off">' +
    '<header class="latent-hero"><div><span class="latent-kicker">CREATOR WORKSHOP / COMPOSER</span><h2>Build an experience.</h2><p class="latent-muted">Start with an idea. Then assemble the building blocks that make it real.</p></div><span class="latent-tag">LOCAL DRAFT</span></header>' +
    '<label class="latent-section"><span class="latent-kicker">YOUR IDEA</span><textarea class="latent-textarea" name="idea" rows="2" maxlength="1000" placeholder="What would you like people to do? This is your description, not a command language.">' + esc(draft.idea) + '</textarea></label>' +
    '<div class="latent-composer-grid"><div class="latent-section">' +
      '<label class="latent-section"><span class="latent-kicker">QUEST TITLE</span><input class="latent-input" name="title" maxlength="120" placeholder="Name this experience" value="' + esc(draft.title) + '"></label>' +
      '<label class="latent-section"><span class="latent-kicker">DESCRIPTION</span><textarea class="latent-textarea" name="description" rows="3" maxlength="1200" placeholder="Give participants the context they need…">' + esc(draft.description) + '</textarea></label>' +
      '<section class="latent-section"><div class="latent-section-head"><strong>Who is this for?</strong><span class="latent-kicker">PARTICIPATION MODEL</span></div><div class="latent-grid latent-type-grid">' +
        '<button type="button" class="latent-card latent-type-option" data-quest-action="set-quest-type" data-quest-type="side_quest" aria-pressed="' + (draft.questType === "side_quest") + '" style="' + (draft.questType === "side_quest" ? "border-color:var(--telemetry-label);background:#17271f" : "") + '"><span class="latent-kicker">1 PLAYER</span><h3>Side Quest</h3><p>An independently playable experience for one player.</p></button>' +
        '<button type="button" class="latent-card latent-type-option" data-quest-action="set-quest-type" data-quest-type="quest" aria-pressed="' + (draft.questType === "quest") + '" style="' + (draft.questType === "quest" ? "border-color:var(--telemetry-label);background:#17271f" : "") + '"><span class="latent-kicker">3 PLAYERS</span><h3>Quest</h3><p>A coordinated experience undertaken by a three-player team.</p></button></div></section>' +
      '<div class="latent-section"><div class="latent-section-head"><strong>Quest composition</strong><span class="latent-kicker">' + draft.primitiveIds.length + ' BUILDING BLOCKS</span></div>' +
        (draft.primitiveIds.length ? draft.primitiveIds.map(renderStep).join("") : '<div class="latent-empty">Your quest is an empty canvas. Add a primitive from the library to begin.</div>') +
      '</div>' +
      '<section class="latent-section"><div class="latent-section-head"><strong>Definition</strong><button type="button" class="latent-action" data-quest-action="toggle-definition">' + (draft.definitionOpen ? "Close" : "Inspect JSON") + '</button></div>' +
        (draft.definitionOpen ? '<textarea class="latent-textarea" id="quest-definition-editor" rows="14" spellcheck="false">' + esc(JSON.stringify(definition(),null,2)) + '</textarea><button type="button" class="latent-action" data-quest-action="apply-definition">Apply definition</button>' : '<p class="latent-muted">The structured quest definition is assembled from the primitives you select.</p>') +
      '</section></div>' +
      '<aside class="latent-section"><div class="latent-section-head"><strong>Primitive library</strong><span class="latent-kicker">' + primitiveCatalog.length + ' AVAILABLE</span></div>' +
        '<input id="quest-parameter-search" class="latent-input" type="search" placeholder="Search primitives and aliases…">' +
        '<div class="latent-toolbar">' + ["all",...categories].map(category=>'<button type="button" class="latent-action" data-quest-action="filter-primitive-category" data-category="' + esc(category) + '" aria-pressed="' + (category===primitiveCategory) + '">' + (category==="all" ? "All" : esc(category)) + '</button>').join("") + '</div>' +
        '<div class="latent-grid" id="quest-primitive-results">' + primitiveCatalog.map(item=>primitiveCard(item.id,selected.has(item.id))).join("") + '</div>' +
        '<div class="latent-section"><span class="latent-kicker">COMPATIBLE NEXT STEPS</span><div class="latent-tags">' + suggested.slice(0,12).map(item=>'<button type="button" class="latent-action" data-quest-action="add-primitive" data-primitive-id="' + esc(item.id) + '">' + esc(item.name) + ' +</button>').join("") + '</div></div>' +
      '</aside></div>' +
    (draft.message ? '<p role="status" class="latent-note">' + esc(draft.message) + '</p>' : '') +
    '<footer class="latent-toolbar"><button type="button" class="latent-action" data-quest-action="preview">Preview quest ↗</button><button type="button" class="latent-action" data-quest-action="reset-draft">Clear draft</button></footer>' +
    '<p class="latent-muted">No AI or paid service is involved. The library and composition rules are deterministic. Publishing and persistent draft saving will be connected in a later step.</p></form>';
}
function renderPreview(): string {
  return '<section class="latent-quest"><header class="latent-hero"><div><span class="latent-kicker">PARTICIPANT PREVIEW / NOT PUBLISHED</span><h2>' + esc(draft.title || "Untitled quest") + '</h2><p class="latent-muted">' + esc(draft.description || draft.idea || "No description yet.") + '</p><span class="latent-tag">' + (draft.questType === "side_quest" ? "SIDE QUEST · 1 PLAYER" : "QUEST · 3 PLAYERS") + '</span></div></header>' +
    '<div class="latent-section"><strong>What happens</strong>' + draft.primitiveIds.map(renderStep).join("") + '</div>' +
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
    draft.primitiveIds = [...pattern.primitiveIds]; draft.title = pattern.title; draft.description = pattern.description;
    draft.idea = ""; draft.preview = false; draft.message = "A starting composition has been loaded. Make it your own.";
    (window as Window & { uaQuestTab?: string }).uaQuestTab = "Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder")); return true;
  } else if (action === "set-quest-type") {
    syncQuestDraftFromForm();
    const questType = target.dataset.questType;
    if (questType !== "side_quest" && questType !== "quest") return false;
    draft.questType = questType;
  } else if (action === "add-primitive") {
    const id = target.dataset.primitiveId ?? "";
    if (!getPrimitive(id)) return false;
    if (!draft.primitiveIds.includes(id)) draft.primitiveIds.push(id);
    draft.message = "";
  } else if (action === "remove-primitive") {
    draft.primitiveIds = draft.primitiveIds.filter(id => id !== target.dataset.primitiveId);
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
      draft.primitiveIds = ids; draft.title = String(parsed.title ?? draft.title); draft.description = String(parsed.description ?? draft.description);
      draft.message = "Definition applied.";
    } catch (error) { draft.message = error instanceof Error ? error.message : "Definition could not be applied."; }
  } else if (action === "preview") {
    syncQuestDraftFromForm();
    if (!draft.title.trim()) draft.message = "Give this quest a title before previewing it.";
    else if (!draft.primitiveIds.length) draft.message = "Add at least one primitive to the composition.";
    else { draft.preview = true; draft.message = ""; }
  } else if (action === "edit") { draft.preview = false; }
  else if (action === "reset-draft") {
    draft.title = ""; draft.description = ""; draft.idea = ""; draft.questType = "side_quest"; draft.primitiveIds = []; draft.message = ""; draft.preview = false;
  } else return false;
  rerender(); return true;
}
