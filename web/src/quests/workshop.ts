import "./latent.css";
import { handleGuidedQuestAction, resetGuidedQuestBuilder, getGuidedUnresolvedIntent, syncGuidedSelectionFromComposition, restoreGuidedQuestBuilder } from "./guided";
import { type QuestIdea } from "./quest-idea";
import { createPublishedQuestDefinition, validatePublishedQuestDefinition } from "./published-quest-definition";
import { supabase } from "../lib/supabase";
import { activityDisplayLabel } from "./activity-label";
import type { Json } from "../lib/database.types";
import { composeQuestFromText, type QuestSemanticModel } from "./semantic-composer";
import { compatiblePrimitives, discoverLatentQuests, getPrimitive, primitiveCatalog, questPatterns, type PrimitiveKind } from "./library";
import {
  addNode, countNodes, createActivityNode, createGroupNode, createNodeId, defaultGroupTitle,
  findNode, flattenActivities, moveNode, removeNode, resolveNodeContext, validateComposition,
  type CompositionKind, type CompositionNode, type LocationScope, type NodeContext
} from "./composition";

type Draft = {
  title:string; description:string; idea:string; questType:"side_quest"|"quest"; participationMode:"solo"|"team"|"either"|"unresolved";
  composition:CompositionNode[]; questIdea:QuestIdea|null; semantic:QuestSemanticModel|null; message:string; advanced:boolean; definitionOpen:boolean; preview:boolean; submitting:boolean; submittedId:string|null;
  category:string; locationScope:LocationScope;
  selectedNodeId:string|null;
};
const draft:Draft = {
  title:"",description:"",idea:"",questType:"side_quest",participationMode:"unresolved",composition:[],questIdea:null,semantic:null,message:"",advanced:false,
  definitionOpen:false,preview:false,submitting:false,submittedId:null,category:"all",locationScope:"anywhere",selectedNodeId:null
};

const PENDING_QUEST_DRAFT_KEY = "ua.quest-workshop.pending.v1";

function clearPendingQuestDraft(): void {
  try { if (typeof window !== "undefined") window.localStorage.removeItem(PENDING_QUEST_DRAFT_KEY); } catch { /* Storage may be unavailable. */ }
}

function persistPendingQuestDraft(): void {
  try { if (typeof window !== "undefined") window.localStorage.setItem(PENDING_QUEST_DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), draft })); } catch { /* The in-memory draft remains available for this session. */ }
}

function restorePendingQuestDraft(): void {
  try {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(PENDING_QUEST_DRAFT_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as { savedAt?: number; draft?: Partial<Draft> };
    if (!saved || typeof saved.savedAt !== "number" || Date.now() - saved.savedAt > 7 * 24 * 60 * 60 * 1000) {
      window.localStorage.removeItem(PENDING_QUEST_DRAFT_KEY);
      return;
    }
    const stored = saved.draft;
    if (!stored || typeof stored.title !== "string" || typeof stored.description !== "string") return;
    Object.assign(draft, stored);
    draft.submitting = false;
    draft.submittedId = null;
    draft.preview = true;
    draft.composition = Array.isArray(stored.composition) ? stored.composition : [];
    const originalIdea = draft.semantic?.source.originalText || draft.description || draft.idea;
    restoreGuidedQuestBuilder(originalIdea, draft.semantic, draft.composition);
  } catch { /* Invalid or unavailable saved data must not prevent the Workshop from opening. */ }
}

restorePendingQuestDraft();

let discoveryCategory="all";
let primitiveCategory="all";
let primitiveLibraryOpen=false;

function esc(value:unknown):string {
  return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]??char));
}
function allActivities():CompositionNode[] { return flattenActivities(draft.composition); }
function primitiveIsSelected(id:string):boolean { return allActivities().some(node=>node.primitiveId===id); }
function selectionHaptic():void {
  if(typeof navigator!=="undefined" && "vibrate" in navigator) {
    try { navigator.vibrate(12); } catch { /* Visual feedback remains authoritative. */ }
  }
}
function togglePrimitiveSelection(id:string):boolean {
  const item=getPrimitive(id);
  if(!item) return false;
  const existing=allActivities().find(node=>node.primitiveId===id);
  if(existing) {
    removeNode(draft.composition,existing.id);
    draft.message=item.name+" removed from your quest.";
  } else {
    const node=createActivityNode(id);
    if(!addNode(draft.composition,draft.selectedNodeId,node)) {
      draft.message="A repeat group holds one child. Put several activities inside a nested sequence.";
      return false;
    }
    draft.message=item.name+" added to your quest. Tap it again to remove it.";
  }
  selectionHaptic();
  return true;
}
function renderPrimitiveCard(id:string):string {
  const item=getPrimitive(id);
  if(!item) return "";
  const selected=primitiveIsSelected(item.id);
  return '<article class="latent-card latent-primitive-option '+(selected?"is-added":"")+'" data-primitive-search="'+esc([item.name,item.description,item.category,...item.aliases].join(" ").toLowerCase())+'">'+
    '<div class="latent-section-head"><span class="latent-kicker">'+esc(item.category)+' / '+esc(item.kind)+'</span><span class="latent-tag">'+(selected?"ADDED ✓":"BUILDING BLOCK")+'</span></div>'+
    '<h3>'+esc(item.name)+'</h3><p>'+esc(item.description)+'</p><div class="latent-tags">'+item.aliases.slice(0,3).map(alias=>'<span class="latent-tag">'+esc(alias)+'</span>').join("")+'</div>'+
    '<button type="button" class="latent-action latent-primitive-toggle" data-quest-action="add-primitive" data-primitive-id="'+esc(item.id)+'" aria-pressed="'+selected+'">'+(selected?"Added ✓ · Tap to remove":"Add activity ＋")+'</button></article>';
}
function renderDiscovery():string {
  const patterns=discoverLatentQuests({category:discoveryCategory});
  const categories=["all",...new Set([...questPatterns.flatMap(pattern=>pattern.tags),...primitiveCatalog.map(item=>item.category.toLowerCase())])];
  return '<section class="latent-quest"><header class="latent-hero"><div><span class="latent-kicker">03 / QUEST DISCOVERY ENGINE</span><h2>Find something worth doing.</h2><p class="latent-muted">Explore experiences assembled from the shared primitive library.</p></div><button type="button" class="latent-action" data-quest-action="open-builder">Create a quest ↗</button></header>'+
    '<input id="quest-discovery-search" class="latent-input" type="search" placeholder="Search activities, interests, and possibilities…"><div class="latent-note">These are generated possibilities, not published community quests. Each one is a reusable composition that can be adapted, expanded, and made your own.</div>'+
    '<div class="latent-toolbar">'+categories.map(category=>'<button type="button" class="latent-action" data-quest-action="filter-category" data-category="'+esc(category)+'" aria-pressed="'+(category===discoveryCategory)+'">'+(category==="all"?"All possibilities":esc(category))+'</button>').join("")+'</div>'+
    '<div class="latent-grid">'+patterns.map(pattern=>'<article class="latent-card" data-discovery-card="'+esc([pattern.title,pattern.description,...pattern.tags,pattern.impact].join(" ").toLowerCase())+'"><div class="latent-section-head"><span class="latent-kicker">LATENT COMPOSITION</span><span class="latent-tag">'+pattern.minutes+' MIN</span></div><h3>'+esc(pattern.title)+'</h3><p>'+esc(pattern.description)+'</p><div class="latent-tags">'+pattern.tags.map(tag=>'<span class="latent-tag">'+esc(tag)+'</span>').join("")+'</div><small>'+esc(pattern.impact)+' · '+esc(pattern.participation)+'</small><button type="button" class="latent-action" data-quest-action="start-pattern" data-pattern-id="'+esc(pattern.id)+'">Explore this possibility ↗</button></article>').join("")+'</div>'+
    '<section class="latent-section"><div class="latent-section-head"><strong>Published quests</strong><span class="latent-kicker">COMMUNITY OFFERINGS</span></div><div class="latent-empty">No published quests are connected yet. Generated possibilities above are starting points, not claims that an event or organizer exists.</div></section></section>';
}
function renderActivity(node:CompositionNode,index:number,editable:boolean):string {
  const item=getPrimitive(node.primitiveId??"");
  if(!item) return node.wording ? '<div class="latent-step latent-tree-activity"><span class="latent-step-index">'+String(index+1).padStart(2,"0")+'</span><div class="latent-step-content"><strong>'+esc(node.optional?"Maybe: ":"")+esc(node.wording)+'</strong><small>'+esc(node.status==="unmapped"?"Preserved in your own words":"") + '</small></div></div>' : "";
  const fields=item.parameters.map(parameter=>{
    const value=node.parameters[parameter.id]??"";
    const common='data-node-param="true" data-node-id="'+esc(node.id)+'" data-parameter-id="'+esc(parameter.id)+'" '+(parameter.required?"required":"");
    if(editable&&parameter.type==="choice") return '<label class="latent-param-field"><span>'+esc(parameter.label)+'</span><select class="latent-input" '+common+'><option value="">Choose…</option>'+(parameter.options??[]).map(option=>'<option value="'+esc(option)+'" '+(value===option?"selected":"")+'>'+esc(option)+'</option>').join("")+'</select></label>';
    if(editable) return '<label class="latent-param-field"><span>'+esc(parameter.label)+(parameter.required?" *":"")+'</span><input class="latent-input" type="'+(parameter.type==="number"?"number":"text")+'" '+common+' value="'+esc(value)+'" placeholder="'+esc(parameter.label)+'"></label>';
    return value!==""?'<small class="latent-param-value">'+esc(parameter.label)+': '+esc(value)+'</small>':"";
  }).join("");
  return '<div class="latent-step latent-tree-activity"><span class="latent-step-index">'+String(index+1).padStart(2,"0")+'</span><div class="latent-step-content"><strong>'+esc(activityDisplayLabel(node,item.name))+'</strong><small>'+esc(item.category)+' · '+esc(item.description)+'</small>'+(fields?'<div class="latent-param-grid">'+fields+'</div>':"")+'</div>'+
    (editable?'<div class="latent-step-tools"><button type="button" data-quest-action="move-node" data-node-id="'+esc(node.id)+'" data-direction="-1" aria-label="Move up">↑</button><button type="button" data-quest-action="move-node" data-node-id="'+esc(node.id)+'" data-direction="1" aria-label="Move down">↓</button><button type="button" data-quest-action="remove-node" data-node-id="'+esc(node.id)+'" aria-label="Remove">×</button></div>':"")+'</div>';
}
const locationLabels:Record<LocationScope,string>={anywhere:"Anywhere",online:"Online",place:"One place",route:"Along a route",area:"Within an area"};
function renderTree(nodes:CompositionNode[],editable:boolean,depth=0):string {
  return nodes.map((node,index)=>{
    if(node.kind==="activity") return renderActivity(node,index,editable);
    const title=node.title||defaultGroupTitle(node.kind);
    const selected=draft.selectedNodeId===node.id;
    const location=node.context?.locationScope;
    const kindLabel=({sequence:"IN ORDER",parallel:"TOGETHER",choice:"CHOOSE A PATH",repeat:"REPEAT"})[node.kind];
    return '<section class="latent-tree-group '+(selected?"is-selected":"")+'" data-tree-depth="'+depth+'"><header class="latent-tree-group-head"><div><span class="latent-kicker">'+kindLabel+'</span><input class="latent-input latent-group-title" data-group-title="true" data-node-id="'+esc(node.id)+'" value="'+esc(title)+'" aria-label="Group name"><small>'+node.children.length+' '+(node.children.length===1?"child":"children")+(node.kind==="repeat"?" · "+(node.repeatCount??2)+" repetitions":"")+'</small></div>'+
      (editable?'<div class="latent-tree-tools"><button type="button" data-quest-action="select-node" data-node-id="'+esc(node.id)+'">'+(selected?"SELECTED":"Select")+'</button><button type="button" data-quest-action="move-node" data-node-id="'+esc(node.id)+'" data-direction="-1">↑</button><button type="button" data-quest-action="move-node" data-node-id="'+esc(node.id)+'" data-direction="1">↓</button><button type="button" data-quest-action="remove-node" data-node-id="'+esc(node.id)+'">×</button></div>':"")+'</header>'+
      (editable&&node.kind==="repeat"?'<div class="latent-tree-context"><span>Repeat '+(node.repeatCount??2)+' times</span><button type="button" data-quest-action="adjust-repeat" data-node-id="'+esc(node.id)+'" data-delta="-1">−</button><button type="button" data-quest-action="adjust-repeat" data-node-id="'+esc(node.id)+'" data-delta="1">＋</button></div>':"")+(editable?'<div class="latent-tree-context"><span>Place: '+esc(location?locationLabels[location]:"follows parent")+'</span><button type="button" data-quest-action="set-node-location" data-node-id="'+esc(node.id)+'" data-scope="inherit">Inherit</button>'+(["anywhere","online","place","route","area"] as LocationScope[]).map(scope=>'<button type="button" data-quest-action="set-node-location" data-node-id="'+esc(node.id)+'" data-scope="'+scope+'">'+locationLabels[scope]+'</button>').join("")+'</div>'+
      '<div class="latent-tree-add"><button type="button" data-quest-action="select-node" data-node-id="'+esc(node.id)+'">＋ Add activity inside</button>'+(["sequence","parallel","choice","repeat"] as const).map(kind=>'<button type="button" data-quest-action="add-child-group" data-node-id="'+esc(node.id)+'" data-kind="'+kind+'">＋ '+({sequence:"Sequence",parallel:"Together",choice:"Choice",repeat:"Repeat"})[kind]+'</button>').join("")+'</div>':"")+
      '<div class="latent-tree-children">'+renderTree(node.children,editable,depth+1)+'</div></section>';
  }).join("");
}
function definition():object {
  return {
    schema_version:5,quest_type:draft.questType,
    participation:{mode:draft.participationMode,model:"self_select_tasks",player_count:draft.participationMode==="solo"?1:draft.participationMode==="team"?null:null},
    location:{scope:draft.locationScope},title:draft.title,description:draft.description,
    composition:draft.composition,
    ...(getGuidedUnresolvedIntent()?{unresolved_intents:[getGuidedUnresolvedIntent()]}:{}),
    completion:{rule:"all"},publication:{status:"draft"}
  };
}
function submissionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const message = typeof value.message === "string" ? value.message.trim() : "";
    const details = typeof value.details === "string" ? value.details.trim() : "";
    const hint = typeof value.hint === "string" ? value.hint.trim() : "";
    const code = typeof value.code === "string" ? value.code.trim() : "";
    const explanation = [message, details, hint].filter(Boolean).join(" — ");
    if (explanation) return explanation + (code ? " (" + code + ")" : "");
    if (code) return "Quest submission failed (" + code + "). Your draft is still here.";
  }
  return "Your quest could not be submitted. Your draft is still here. Please try again.";
}

async function publishQuestDraft(): Promise<string | null> {
  if (!supabase) throw new Error("Quest submission is not connected yet.");
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user || user.is_anonymous || !user.email || !user.email_confirmed_at) {
    persistPendingQuestDraft();
    document.dispatchEvent(new CustomEvent("ua:signup-for-quest"));
    return null;
  }

  const title = draft.title.trim();
  const semantic = draft.semantic ?? composeQuestFromText(draft.description || draft.idea);
  semantic.composition = draft.composition;
  const participationMode = draft.participationMode === "unresolved" ? semantic.participation.mode : draft.participationMode;
  const minimumParticipants = participationMode === "solo" ? 1 : participationMode === "team" ? 2 : participationMode === "either" ? 1 : null;
  const maximumParticipants = participationMode === "solo" ? 1 : null;
  const questId = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const definition = createPublishedQuestDefinition({
    questId,
    version: 1,
    title,
    summary: draft.description.trim() || semantic.source.originalText,
    createdAt,
    createdBy: user.id,
    semantic,
    composition: draft.composition,
    participation: { mode: participationMode, minimumParticipants, maximumParticipants },
    execution: {
      locationScope: draft.locationScope,
      schedule: { startsAt: null, endsAt: null, durationMinutes: null, recurrence: null }
    },
    completion: { criteria: [], rewards: [] },
    extensions: {
      originalIdea: semantic.source.originalText,
      unresolvedIntent: getGuidedUnresolvedIntent()
    }
  });
  const errors = [
    ...validateComposition(draft.composition, primitiveCatalog),
    ...validatePublishedQuestDefinition(definition)
  ];
  if (errors.length) throw new Error(errors[0]);

  const participationConfig: Json = {
    mode: participationMode === "team" ? "group" : participationMode,
    minimum: minimumParticipants,
    maximum: maximumParticipants,
    team_count: null,
    players_per_team: null
  };
  const locationConfig: Json = { scope: draft.locationScope };
  const { data, error } = await supabase.rpc("ua_publish_quest_v1", {
    p_quest_id: questId,
    p_title: title,
    p_description: draft.description.trim(),
    p_quest_type: participationMode === "team" || participationMode === "either" ? "quest" : "side_quest",
    p_participation_config: participationConfig,
    p_location_config: locationConfig,
    p_definition: definition as unknown as Json,
    p_tags: []
  });
  if (error) throw error;
  if (!data) throw new Error("The quest was not returned after submission.");
  return data;
}

function renderAdvancedComposer():string {
  const selectedActivities=allActivities().map(node=>node.primitiveId??"");
  const suggested=compatiblePrimitives(selectedActivities);
  const categories=[...new Set(primitiveCatalog.map(item=>item.category))].sort();
  const count=countNodes(draft.composition);
  return '<form id="quest-builder-form" class="latent-quest latent-builder" autocomplete="off"><button type="button" class="latent-action" data-quest-action="return-simple">← Back to shaping</button>'+
    '<header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / COMPOSITION STUDIO</span><h2>Build a world of possibilities.</h2><p class="latent-muted">Groups can contain groups. The same activity can appear more than once, with its own details.</p></div><span class="latent-tag">PRIVATE DRAFT</span></header>'+
    '<section class="latent-builder-basics"><label class="latent-section"><span class="latent-kicker">GIVE IT A NAME</span><input class="latent-input latent-title-input" name="title" maxlength="120" placeholder="A name people will remember" value="'+esc(draft.title)+'"></label><label class="latent-section"><span class="latent-kicker">WHAT IS THE EXPERIENCE?</span><textarea class="latent-textarea" name="description" rows="3" maxlength="1200" placeholder="Describe what happens, why it matters, or what someone can expect…">'+esc(draft.description||draft.idea)+'</textarea></label></section>'+
    '<section class="latent-section latent-composition"><div class="latent-section-head"><div><span class="latent-kicker">COMPOSITION TREE</span><h3>What happens?</h3></div><span class="latent-tag">'+count+' NODES</span></div>'+
    (draft.composition.length?'<div class="latent-flow latent-composition-tree">'+renderTree(draft.composition,true)+'</div>':'<div class="latent-empty latent-canvas-empty"><strong>Your composition starts here.</strong><p>Add an activity or a group. Groups can contain other groups, with their own rules and place settings.</p></div>')+
    '<div class="latent-tree-root-tools"><button type="button" class="latent-action" data-quest-action="select-root">＋ Add to the whole quest</button>'+(["sequence","parallel","choice","repeat"] as const).map(kind=>'<button type="button" class="latent-action" data-quest-action="add-root-group" data-kind="'+kind+'">＋ '+({sequence:"Sequence",parallel:"Together",choice:"Choice",repeat:"Repeat"})[kind]+'</button>').join("")+'</div>'+
    '<button type="button" class="latent-add-block" data-quest-action="browse-primitives"><span class="latent-add-symbol">＋</span><span><strong>'+ (primitiveLibraryOpen?"Building block library":"Add an activity")+'</strong><small>'+(draft.selectedNodeId?"Add inside the selected group.":"Add an activity at the quest level.")+'</small></span><span class="latent-add-chevron">'+(primitiveLibraryOpen?"−":"↗")+'</span></button></section>'+
    (primitiveLibraryOpen?'<section class="latent-library-panel"><div class="latent-section-head"><div><span class="latent-kicker">ACTIVITY LIBRARY</span><h3>Choose an activity.</h3></div><button type="button" class="latent-action" data-quest-action="browse-primitives">Close</button></div><input id="quest-parameter-search" class="latent-input" type="search" placeholder="Search by action, idea, or synonym…"><div class="latent-toolbar latent-category-toolbar">'+["all",...categories].map(category=>'<button type="button" class="latent-action" data-quest-action="filter-primitive-category" data-category="'+esc(category)+'" aria-pressed="'+(category===primitiveCategory)+'">'+(category==="all"?"Everything":esc(category))+'</button>').join("")+'</div><div class="latent-grid latent-primitive-grid" id="quest-primitive-results">'+primitiveCatalog.map(item=>renderPrimitiveCard(item.id)).join("")+'</div>'+(suggested.length?'<div class="latent-section latent-suggestions"><span class="latent-kicker">POSSIBLE NEXT ACTIVITIES</span><div class="latent-tags">'+suggested.slice(0,10).map(item=>{const selected=primitiveIsSelected(item.id);return '<button type="button" class="latent-action latent-primitive-toggle" data-quest-action="add-primitive" data-primitive-id="'+esc(item.id)+'" aria-pressed="'+selected+'">'+esc(item.name)+(selected?" ✓ · Remove":" ＋")+'</button>';}).join("")+'</div></div>':"")+'</section>':"")+
    '<section class="latent-section latent-context-section"><span class="latent-kicker">QUEST TYPE</span><h3>'+(draft.questType==="quest"?"Quest · exactly 3 players":"Side quest · 1 player")+'</h3><div class="latent-grid latent-context-grid"><button type="button" class="latent-card latent-context-option" data-quest-action="set-quest-type" data-type="side_quest" aria-pressed="'+(draft.questType==="side_quest")+'"><strong>Side quest</strong><small>One person.</small></button><button type="button" class="latent-card latent-context-option" data-quest-action="set-quest-type" data-type="quest" aria-pressed="'+(draft.questType==="quest")+'"><strong>Quest</strong><small>Exactly three players.</small></button></div></section>'+
    '<section class="latent-section latent-context-section"><span class="latent-kicker">QUEST-WIDE DEFAULT</span><h3>Where can it happen?</h3><label>Default location<select class="latent-input" name="locationScope">'+(["anywhere","online","place","route","area"] as LocationScope[]).map(scope=>'<option value="'+scope+'" '+(draft.locationScope===scope?"selected":"")+'>'+locationLabels[scope]+'</option>').join("")+'</label><p class="latent-muted">Groups can override this setting when an activity needs a different place.</p></section>'+
    '<section class="latent-advanced"><button type="button" class="latent-advanced-toggle" data-quest-action="toggle-definition"><span><span class="latent-kicker">ADVANCED</span><strong>Inspect the quest definition</strong></span><span>'+(draft.definitionOpen?"−":"+")+'</span></button>'+(draft.definitionOpen?'<div class="latent-advanced-body"><p class="latent-muted">The complete nested composition is represented here. Every activity has its own node ID and parameters.</p><textarea class="latent-textarea" id="quest-definition-editor" rows="18" spellcheck="false">'+esc(JSON.stringify(definition(),null,2))+'</textarea><button type="button" class="latent-action" data-quest-action="apply-definition">Apply definition</button></div>':"")+'</section>'+
    (draft.message?'<p role="status" class="latent-note">'+esc(draft.message)+'</p>':"")+
    '<footer class="latent-builder-footer"><button type="button" class="latent-action latent-preview-action" data-quest-action="preview">Preview experience ↗</button><button type="button" class="latent-text-action" data-quest-action="reset-draft">Start over</button></footer><p class="latent-builder-footnote">Your draft is private. Nothing is published or offered to other players yet.</p></form>';
}
const activityChoices=[
  {id:"research",title:"Find something out",description:"Investigate a question, topic, or local need.",primitiveId:"action.research"},
  {id:"sport",title:"Play a game together",description:"Choose the activity you want to play; add organizing or attendance only if needed.",primitiveId:"action.attend"},
  {id:"create",title:"Make something",description:"Create an object, artwork, resource, or experience.",primitiveId:"action.create"},
  {id:"explore",title:"Explore somewhere",description:"Visit a place and discover what is there.",primitiveId:"action.visit"},
  {id:"help",title:"Help or improve something",description:"Offer practical assistance or improve a shared place.",primitiveId:"action.help"},
  {id:"gather",title:"Bring people together",description:"Gather people around a purpose or shared experience.",primitiveId:"action.gather"}
];
function renderSimpleComposer():string {
  const activities=activityChoices.map(choice=>{
    const selected=primitiveIsSelected(choice.primitiveId);
    return '<button type="button" class="latent-card latent-activity-option '+(selected?"is-added":"")+'" data-quest-action="add-activity" data-activity-id="'+choice.id+'" aria-pressed="'+selected+'"><span class="latent-activity-state">'+(selected?"✓ ADDED":"＋ ADD THIS ACTION")+'</span><h3>'+choice.title+'</h3><p>'+choice.description+'</p></button>';
  }).join("");
  const progress='<div class="guided-progress guided-progress-simple" aria-label="Quest building progress"><span class="is-done">01 · IDEA</span><span class="is-done">02 · REVIEW</span><span class="is-done">03 · SHAPE</span><span>04 · PREVIEW</span></div>';
  const actions=draft.composition.length
    ? '<div class="latent-flow">'+renderTree(draft.composition,false)+'</div>'
    : '<div class="latent-empty latent-canvas-empty"><strong>Your activities will appear here.</strong><p>We have kept your original idea. Add or remove an activity only if something is missing.</p></div>';
  return '<form id="quest-builder-form" class="latent-quest latent-builder latent-simple-builder" autocomplete="off">'+
    '<button type="button" class="latent-action" data-quest-action="return-guided">← Back to review</button>'+
    '<header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / STEP 3 OF 4</span><h2>Shape your quest.</h2><p class="latent-muted">Make any changes you need. We have already carried your idea forward.</p></div></header>'+progress+
    '<section class="latent-builder-basics"><label class="latent-section"><span class="latent-kicker">QUEST NAME</span><input class="latent-input latent-title-input" name="title" maxlength="120" placeholder="A name people will remember" value="'+esc(draft.title)+'"></label><label class="latent-section"><span class="latent-kicker">YOUR IDEA</span><textarea class="latent-textarea" name="description" rows="3" maxlength="1200" placeholder="Your original idea…">'+esc(draft.description||draft.idea)+'</textarea></label></section>'+
    '<section class="latent-section"><div class="latent-section-head"><div><span class="latent-kicker">ACTIVITIES</span><h3>What will people do?</h3></div><span class="latent-muted">Add or remove anything.</span></div><div class="latent-grid latent-activity-grid">'+activities+'</div></section>'+
    '<section class="latent-section latent-composition"><div class="latent-section-head"><div><span class="latent-kicker">YOUR QUEST SO FAR</span><h3>What happens</h3></div></div>'+actions+'</section>'+
    '<button type="button" class="latent-add-block" data-quest-action="open-advanced"><span class="latent-add-symbol">＋</span><span><strong>More ways to shape it</strong><small>Optional advanced controls for custom sequences and activities.</small></span><span class="latent-add-chevron">↗</span></button>'+
    (draft.message?'<p role="status" class="latent-note">'+esc(draft.message)+'</p>':"")+
    '<footer class="latent-builder-footer"><button type="button" class="latent-action latent-preview-action" data-quest-action="preview">Continue to preview ↗</button><button type="button" class="latent-text-action" data-quest-action="reset-draft">Start over</button></footer>'+
    '<p class="latent-builder-footnote">Your draft is private. Nothing is submitted or published yet.</p></form>';
}
function renderComposer():string { return draft.advanced?renderAdvancedComposer():renderSimpleComposer(); }
function renderPreview():string {
  const participantSummary=draft.participationMode==="solo"?"SOLO · 1 PLAYER":draft.participationMode==="team"?"TEAM PARTICIPATION":draft.participationMode==="either"?"SOLO OR TEAM":"PARTICIPATION TO BE CONFIRMED";
  const renderPreviewTree=(nodes:CompositionNode[],depth=0,parentContext:NodeContext={locationScope:draft.locationScope}):string=>nodes.map((node,index)=>{
    if(node.kind==="activity") return renderActivity(node,index,false);
    const effectiveContext=resolveNodeContext(parentContext,node);
    const effectiveLocation=effectiveContext.locationScope??draft.locationScope;
    return '<section class="latent-tree-group" data-tree-depth="'+depth+'"><header class="latent-tree-group-head"><div><span class="latent-kicker">'+esc(node.kind.toUpperCase())+' · '+esc(locationLabels[effectiveLocation])+'</span><strong>'+esc(node.title||defaultGroupTitle(node.kind))+'</strong></div></header>'+renderPreviewTree(node.children,depth+1,effectiveContext)+'</section>';
  }).join("");
  const unresolved=getGuidedUnresolvedIntent();
  const progress='<div class="guided-progress guided-progress-simple" aria-label="Quest building progress"><span class="is-done">01 · IDEA</span><span class="is-done">02 · REVIEW</span><span class="is-done">03 · SHAPE</span><span class="is-done">04 · PREVIEW</span></div>';
  return '<section class="latent-quest">'+
    '<button type="button" class="latent-action" data-quest-action="edit">← Back to shaping</button>'+
    '<header class="latent-hero"><div><span class="latent-kicker">QUEST WORKSHOP / STEP 4 OF 4</span><h2>'+esc(draft.title||"Untitled quest")+'</h2><p class="latent-muted">'+esc(draft.description||draft.idea||"No description yet.")+'</p><span class="latent-tag">'+esc(participantSummary)+'</span></div></header>'+progress+
    '<div class="latent-section"><h3>What participants will do</h3>'+(draft.composition.length?renderPreviewTree(draft.composition):'<div class="latent-empty">Your original idea is preserved. Add an activity if you want to make the participant steps more specific.</div>')+'</div>'+
    (unresolved?'<div class="latent-note"><strong>Still in your own words</strong><p>'+esc(unresolved.description)+'</p><small>These details are preserved for the next step; they have not been silently discarded.</small></div>':'')+
    (draft.message?'<p class="latent-note" role="status">'+esc(draft.message)+'</p>':'')+
    '<div class="latent-note">Your quest will be published to the community when you submit it.</div>'+
    '<footer class="latent-builder-footer"><button type="button" class="latent-action latent-preview-action" data-quest-action="submit" '+(draft.submitting?'disabled aria-busy="true"':'')+'>'+(draft.submitting?"Submitting…":"Submit quest ↗")+'</button></footer></section>';
}
function renderSubmissionSuccess():string {
  return '<section class="latent-quest"><div class="guided-progress guided-progress-simple" aria-label="Quest building progress"><span class="is-done">01 · IDEA</span><span class="is-done">02 · REVIEW</span><span class="is-done">03 · SHAPE</span><span class="is-done">04 · SUBMITTED</span></div><header class="latent-hero"><div><span class="latent-kicker">QUEST WORKSHOP / SUBMISSION COMPLETE</span><h2>Quest submitted.</h2><p class="latent-muted">'+esc(draft.title)+' has been published and its first version is saved.</p></div></header><div class="latent-note">Your quest and its first immutable version have been saved.</div><button type="button" class="latent-action" data-quest-action="reset-draft">Create another quest ↗</button></section>';
}
function renderEmpty(tab:string):string {
  const hosted=tab==="Hosted";
  return '<section class="latent-quest"><span class="latent-kicker">QUESTS / '+esc(tab.toUpperCase())+'</span><h2>'+(hosted?"Your hosted quests":"Your quest activity")+'</h2><p class="latent-muted">'+(hosted?"Your published quests will appear here once the hosted-quest library is connected.":"Quests you join and your progress will appear here once participation is connected.")+'</p><div class="latent-empty">This view is reserved for real saved records. We will not fill it with generated placeholders.</div><button type="button" class="latent-action" data-quest-action="open-builder">Create a quest ↗</button></section>';
}
export function renderQuestWorkspace(tab:string):string {
  if(tab==="Create") return draft.submittedId?renderSubmissionSuccess():draft.preview?renderPreview():renderComposer();
  if(tab==="My quests"||tab==="Hosted") return renderEmpty(tab);
  return renderDiscovery();
}
export function syncQuestDraftFromForm():void {
  const form=document.querySelector<HTMLFormElement>("#quest-builder-form");
  if(!form) return;
  const title=form.querySelector<HTMLInputElement>('[name="title"]');
  const description=form.querySelector<HTMLTextAreaElement>('[name="description"]');
  const idea=form.querySelector<HTMLTextAreaElement>('[name="idea"]');
  if(title) draft.title=title.value;
  if(description) draft.description=description.value;
  if(idea) draft.idea=idea.value;
  form.querySelectorAll<HTMLInputElement>("[data-group-title]").forEach(input=>{const node=findNode(draft.composition,input.dataset.nodeId??"");if(node&&node.kind!=="activity") node.title=input.value;});
  form.querySelectorAll<HTMLInputElement>("[data-repeat-count]").forEach(input=>{const node=findNode(draft.composition,input.dataset.nodeId??"");if(node&&node.kind==="repeat"&&Number(input.value)>=1) node.repeatCount=Math.floor(Number(input.value));});
  const location=form.querySelector<HTMLSelectElement>('[name="locationScope"]');
  if(location) draft.locationScope=location.value as LocationScope;
  form.querySelectorAll<HTMLInputElement|HTMLSelectElement>("[data-node-param]").forEach(input=>{
    const node=findNode(draft.composition,input.dataset.nodeId??"");
    const parameterId=input.dataset.parameterId??"";
    if(!node||!parameterId) return;
    const primitive=getPrimitive(node.primitiveId??"");
    const parameter=primitive?.parameters.find(item=>item.id===parameterId);
    if(!parameter) return;
    node.parameters[parameterId]=parameter.type==="number"&&input.value.trim()!==""?Number(input.value):input.value;
  });
}
export function filterQuestAddOptions(input:HTMLInputElement):void {
  const query=input.value.trim().toLowerCase();
  if(input.id==="quest-parameter-search") document.querySelectorAll<HTMLElement>(".latent-primitive-option").forEach(card=>{
    const matches=(card.dataset.primitiveSearch??"").includes(query);
    const categoryMatches=primitiveCategory==="all"||card.querySelector(".latent-kicker")?.textContent?.toLowerCase().includes(primitiveCategory.toLowerCase());
    card.hidden=!(matches&&categoryMatches);
  });
  if(input.id==="quest-discovery-search") document.querySelectorAll<HTMLElement>("[data-discovery-card]").forEach(card=>{card.hidden=!(card.dataset.discoveryCard??"").includes(query);});
}
function parseComposition(value:unknown):CompositionNode[] {
  const parseNode=(raw:unknown):CompositionNode=>{
    if(!raw||typeof raw!=="object") throw new Error("Each composition node must be an object.");
    const item=raw as Record<string,unknown>;
    const legacy=!item.kind&&item.primitive_id;
    const kind=(legacy?"activity":item.kind) as CompositionKind;
    if(!["activity","sequence","parallel","choice","repeat"].includes(kind)) throw new Error("Unknown composition node type.");
    const children=kind==="activity"?[]:parseList(item.children??[]);
    const parameters=item.parameters&&typeof item.parameters==="object"&&!Array.isArray(item.parameters)?item.parameters as Record<string,string|number>:{};
    return {id:String(item.id||createNodeId()),kind,primitiveId:String(item.primitiveId??item.primitive_id??""),title:typeof item.title==="string"?item.title:undefined,parameters,children,repeatCount:Number(item.repeatCount??item.repeat_count??2),context:item.context&&typeof item.context==="object"?item.context as NodeContext:undefined};
  };
  const parseList=(raw:unknown):CompositionNode[]=>{
    if(!Array.isArray(raw)) throw new Error("Every group must contain a children array.");
    return raw.map(parseNode);
  };
  return parseList(value);
}
export function handleQuestWorkshopAction(action:string,target:HTMLElement,rerender:()=>void):boolean {
  if(!action) return false;
  if(action.startsWith("guided-")) {
    const context={title:draft.title,description:draft.description,questType:draft.questType,locationScope:draft.locationScope,composition:draft.composition,questIdea:draft.questIdea,semantic:draft.semantic,participationMode:draft.participationMode};
    const renderWithDraftSync=()=>{
      draft.title=context.title; draft.description=context.description; draft.questType=context.questType; draft.locationScope=context.locationScope; draft.composition=context.composition; draft.questIdea=context.questIdea??null; draft.semantic=context.semantic??null; draft.participationMode=context.participationMode??"unresolved";
      rerender();
    };
    void handleGuidedQuestAction(action,target,context,renderWithDraftSync).then(()=>{
      if(action==="guided-compose") {
        draft.advanced=false;
        draft.preview=false;
        rerender();
      }
      if(action==="guided-finish") handleQuestWorkshopAction("preview",target,rerender);
    });
    return true;
  }
  if(action==="open-advanced"){syncQuestDraftFromForm();draft.advanced=true;draft.message="";rerender();return true;}
  if(action==="return-guided"){syncQuestDraftFromForm();syncGuidedSelectionFromComposition(draft.composition,draft.semantic);draft.advanced=false;draft.selectedNodeId=null;draft.message="";rerender();return true;}
  if(action==="return-simple"){syncQuestDraftFromForm();draft.advanced=false;draft.selectedNodeId=null;draft.message="";rerender();return true;}
  if(action==="set-quest-type"){syncQuestDraftFromForm();const type=target.dataset.type;if(type!=="quest"&&type!=="side_quest")return false;draft.questType=type;rerender();return true;}
  if(action==="set-location-scope"){syncQuestDraftFromForm();draft.locationScope=(target.dataset.scope??"anywhere") as LocationScope;rerender();return true;}
  if(action==="add-activity"){
    syncQuestDraftFromForm();
    const choice=activityChoices.find(item=>item.id===target.dataset.activityId);
    if(!choice) return false;
    if(!togglePrimitiveSelection(choice.primitiveId)) { rerender(); return true; }
    rerender();return true;
  }
  if(action==="open-builder"){draft.preview=false;draft.advanced=false;(window as Window&{uaQuestTab?:string}).uaQuestTab="Create";document.dispatchEvent(new CustomEvent("ua:quest-open-builder"));return true;}
  if(action==="filter-category"){discoveryCategory=target.dataset.category??"all";}
  else if(action==="filter-primitive-category"){primitiveCategory=target.dataset.category??"all";}
  else if(action==="start-pattern"){
    const pattern=discoverLatentQuests({category:discoveryCategory}).find(item=>item.id===target.dataset.patternId)??questPatterns.find(item=>item.id===target.dataset.patternId);
    if(!pattern) return false;
    draft.composition=pattern.primitiveIds.filter(id=>getPrimitive(id)).slice(0,1).map(createActivityNode);draft.semantic=null;draft.questIdea=null;
    draft.title=pattern.title;draft.description=pattern.description;draft.idea="";draft.preview=false;draft.advanced=false;draft.selectedNodeId=null;
    draft.message="A starting composition has been loaded. Make it your own.";
    
    (window as Window&{uaQuestTab?:string}).uaQuestTab="Create";document.dispatchEvent(new CustomEvent("ua:quest-open-builder"));return true;
  } else if(action==="browse-primitives"){syncQuestDraftFromForm();primitiveLibraryOpen=!primitiveLibraryOpen;}
  else if(action==="select-root"){syncQuestDraftFromForm();draft.selectedNodeId=null;draft.message="New activities will be added to the whole quest.";}
  else if(action==="select-node"){syncQuestDraftFromForm();draft.selectedNodeId=target.dataset.nodeId??null;draft.message="Choose an activity to add inside this group.";}
  else if(action==="add-root-group"||action==="add-child-group"){
    syncQuestDraftFromForm();
    const kind=target.dataset.kind as Exclude<CompositionKind,"activity">;
    if(!["sequence","parallel","choice","repeat"].includes(kind)) return false;
    const group=createGroupNode(kind);
    const parentId=action==="add-child-group"?(target.dataset.nodeId??draft.selectedNodeId):null;
    if(!addNode(draft.composition,parentId,group)){draft.message="A repeat group holds one child. Put several activities inside a nested sequence.";rerender();return true;}
    draft.selectedNodeId=group.id;draft.message="Group added. Select it to add activities or more groups inside.";
  } else if(action==="add-primitive"){
    syncQuestDraftFromForm();
    const id=target.dataset.primitiveId??"";
    if(!togglePrimitiveSelection(id)) { rerender(); return true; }
  } else if(action==="adjust-repeat"){
    const node=findNode(draft.composition,target.dataset.nodeId??"");
    if(!node||node.kind!=="repeat") return false;
    node.repeatCount=Math.max(1,Math.min(1000,(node.repeatCount??2)+(Number(target.dataset.delta)||0)));
  } else if(action==="set-node-location"){
    const node=findNode(draft.composition,target.dataset.nodeId??"");
    if(!node||node.kind==="activity") return false;
    const scope=target.dataset.scope??"inherit";
    node.context??={};
    if(scope==="inherit") delete node.context.locationScope;
    else if(["anywhere","online","place","route","area"].includes(scope)) node.context.locationScope=scope as LocationScope;
    if(!Object.keys(node.context).length) delete node.context;
    draft.message="This group's place rule is updated. Child groups inherit it unless they set their own.";
  } else if(action==="remove-node"){
    const id=target.dataset.nodeId??"";
    removeNode(draft.composition,id);
    if(draft.selectedNodeId&&!findNode(draft.composition,draft.selectedNodeId)) draft.selectedNodeId=null;
  } else if(action==="move-node"){
    const direction=Number(target.dataset.direction)===-1?-1:1;
    moveNode(draft.composition,target.dataset.nodeId??"",direction);
  } else if(action==="toggle-definition"){syncQuestDraftFromForm();draft.definitionOpen=!draft.definitionOpen;}
  else if(action==="apply-definition"){
    syncQuestDraftFromForm();
    try{
      const parsed=JSON.parse(document.querySelector<HTMLTextAreaElement>("#quest-definition-editor")?.value??"") as Record<string,unknown>;
      const nodes=parseComposition(parsed.composition);
      const errors=validateComposition(nodes,primitiveCatalog);
      if(errors.length) throw new Error(errors[0]);
      if(parsed.quest_type==="quest"||parsed.quest_type==="side_quest") draft.questType=parsed.quest_type;
      const location=parsed.location&&typeof parsed.location==="object"?parsed.location as Record<string,unknown>:{};
      if(["anywhere","online","place","route","area"].includes(String(location.scope))) draft.locationScope=location.scope as LocationScope;
      draft.composition=nodes;draft.title=String(parsed.title??draft.title);draft.description=String(parsed.description??draft.description);
      draft.message="Nested definition applied.";
    }catch(error){draft.message=error instanceof Error?error.message:"Definition could not be applied.";}
  } else if(action==="preview"){
    syncQuestDraftFromForm();
    if(draft.semantic) draft.semantic.composition=draft.composition;
    const pendingIntent=getGuidedUnresolvedIntent();
    const errors=validateComposition(draft.composition,primitiveCatalog).filter(error=>!(pendingIntent&&error==="Add at least one activity to the composition."));
    const missing=allActivities().flatMap(node=>{
      const primitive=getPrimitive(node.primitiveId??"");
      return (primitive?.parameters??[]).filter(parameter=>parameter.required&&(node.parameters[parameter.id]===undefined||node.parameters[parameter.id]==="")).map(parameter=>parameter.label);
    });
    if(!draft.title.trim()) draft.message="Give this quest a title before previewing it.";
    else if(errors.length) draft.message=errors[0];
    else if(missing.length) draft.message="Complete these required details: "+missing.join(", ")+".";
    else{draft.preview=true;draft.message="";}
  } else if(action==="submit"){
    if(draft.submitting) return true;
    draft.submitting=true;
    draft.message="";
    rerender();
    void publishQuestDraft().then(questId=>{
      draft.submitting=false;
      if(questId){
        draft.submittedId=questId;
        draft.preview=false;
        draft.message="";
        clearPendingQuestDraft();
      }
      rerender();
    }).catch(error=>{
      draft.submitting=false;
      draft.message=submissionErrorMessage(error);
      rerender();
    });
    return true;
  } else if(action==="edit"){draft.preview=false;}
  else if(action==="reset-draft"){
    draft.title="";draft.description="";draft.idea="";draft.questType="side_quest";draft.participationMode="unresolved";draft.composition=[];draft.questIdea=null;draft.semantic=null;draft.message="";draft.preview=false;draft.submitting=false;draft.submittedId=null;draft.advanced=false;
    draft.locationScope="anywhere";draft.selectedNodeId=null;primitiveLibraryOpen=false;primitiveCategory="all";clearPendingQuestDraft();resetGuidedQuestBuilder();
  } else return false;
  rerender();return true;
}
