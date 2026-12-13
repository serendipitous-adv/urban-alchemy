import { primitiveCatalog, getPrimitive } from "./library";
import { detectQuestPrimitives } from "./recognition";
import { interpretQuestIntent } from "./intent";
import { buildQuestIdea, type QuestIdea } from "./quest-idea";
import { composeQuestSemantics, type QuestSemanticModel } from "./semantic-composer";
import { renderQuestSemanticUnderstanding } from "./understanding";
import { buildPrimitiveProposalInput, getPrimitiveProposalDisposition, normalizePrimitiveProposalName } from "./primitive-proposals";
import { createActivityNode, createGroupNode, flattenActivities, type CompositionNode, type LocationScope } from "./composition";
import { supabase } from "../lib/supabase";

export type GuidedQuestContext = {
  title: string;
  description: string;
  questType: "side_quest" | "quest";
  locationScope: LocationScope;
  composition: CompositionNode[];
  questIdea?: QuestIdea | null;
  semantic?: QuestSemanticModel | null;
  participationMode?: "solo" | "team" | "either" | "unresolved";
};

type GuidedStep = "idea" | "review" | "activities" | "shape" | "details" | "people" | "place" | "finish" | "other";
type GuidedState = {
  step: GuidedStep;
  idea: string;
  questIdea: QuestIdea | null;
  semantic: QuestSemanticModel | null;
  selected: string[];
  relation: "sequence" | "parallel" | "choice" | "repeat" | "single";
  otherName: string;
  otherDescription: string;
  message: string;
  proposalId: string;
  busy: boolean;
  unresolvedIntent: { term: string; description: string; proposalId: string } | null;
  discoveredCandidates: { term: string; status: "submitted" | "already-submitted" | "previously-declined" | "sign-in-required" | "error"; proposalId?: string }[];
  showManualChoices: boolean;
};
const state: GuidedState = {
  step: "idea", idea: "", questIdea: null, semantic: null, selected: [], relation: "single", otherName: "",
  otherDescription: "", message: "", proposalId: "", busy: false, unresolvedIntent: null, discoveredCandidates: [], showManualChoices: false
};

/** Keep the review screen aligned with edits made in the simplified composer. */
export function syncGuidedSelectionFromComposition(composition: CompositionNode[]): void {
  state.selected = [...new Set(flattenActivities(composition).map(node => node.primitiveId ?? "").filter(Boolean))];
}

const easyChoices: { id: string; label: string; hint: string; primitive: string }[] = [
  { id: "explore", label: "Explore something", hint: "Go somewhere, look around, or find something.", primitive: "action.visit" },
  { id: "make", label: "Make something", hint: "Build, fix, draw, write, or create.", primitive: "action.create" },
  { id: "learn", label: "Learn or teach", hint: "Find out, practice, or show someone how.", primitive: "action.research" },
  { id: "help", label: "Help someone", hint: "Do something useful for a person or place.", primitive: "action.help" },
  { id: "meet", label: "Bring people together", hint: "Meet, share, play, or do something together.", primitive: "action.gather" },
  { id: "care", label: "Care for a place", hint: "Clean, plant, repair, or improve a place.", primitive: "action.clean" }
];

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c] ?? c));
}
function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
}
function progress(step: GuidedStep): string {
  const active = step === "idea" ? 0 : 1;
  const stages = ["01 · IDEA", "02 · REVIEW", "03 · SHAPE", "04 · PREVIEW"];
  return '<div class="guided-progress guided-progress-simple" aria-label="Quest building progress">' +
    stages.map((label, index) => '<span class="' + (index <= active ? "is-done" : "") + '">' + label + '</span>').join("") +
    '</div>';
}
function shell(title: string, prompt: string, body: string): string {
  return '<section class="latent-quest latent-builder latent-guided-builder"><header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / YOUR IDEA, YOUR QUEST</span><h2>' + title + '</h2><p class="latent-muted">' + prompt + '</p></div></header>' + progress(state.step) + body +
    (state.message ? '<p class="latent-note" role="status">' + esc(state.message) + '</p>' : '') +
    '<p class="latent-builder-footnote">Your idea stays with you as you build. Nothing is submitted yet.</p></section>';
}
function actionButton(label: string, action: string, extra = ""): string {
  return '<button type="button" class="latent-guided-choice" data-quest-action="' + action + '" ' + extra + '>' + label + '</button>';
}
export function renderGuidedQuestBuilder(context: GuidedQuestContext): string {
  if (state.step === "idea") {
    return shell("What would you like to happen?", "Tell us your idea. You can use your own words.", '<section class="latent-section guided-question"><label class="latent-kicker" for="guided-idea">YOUR IDEA</label><textarea id="guided-idea" class="latent-textarea guided-big-input" rows="4" maxlength="1200" placeholder="I want people to...">' + esc(state.idea || context.description) + '</textarea><div class="guided-actions">' + actionButton("Review my idea ↗", "guided-understand") + actionButton("Show me ideas", "guided-show-ideas") + actionButton("← Back to quests", "back-to-quests") + '</div></section>');
  }
  if (state.step === "review") {
    const model = state.semantic ?? composeQuestSemantics(state.questIdea ?? buildQuestIdea(state.idea));
    const participants = model.actions.filter(action =>
      action.includedInComposition !== false && model.actors.find(actor => actor.id === action.actorId)?.kind === "participant"
    );
    const organizers = model.actions.filter(action =>
      model.actors.find(actor => actor.id === action.actorId)?.kind === "organizer"
    );
    const actionList = participants.length
      ? '<ul class="guided-review-list">' + participants.map(action => '<li>' + (action.requirement === "optional" ? '<span class="guided-optional">OPTIONAL</span> ' : '') + esc(action.wording) + '</li>').join("") + '</ul>'
      : '<p class="latent-muted">Your original idea is preserved. You can add a starting activity below, or continue into composition to shape it.</p>';
    const contextItems = [...new Set([...model.environment.audience, ...model.environment.geographicScope, ...model.environment.places])];
    const experience = [...model.experience.map(item => item.wording), ...model.environment.constraints];
    const cards = easyChoices.map(choice => '<button type="button" class="latent-guided-choice ' + (state.selected.includes(choice.primitive) ? "is-selected" : "") + '" data-quest-action="guided-pick" data-primitive-id="' + esc(choice.primitive) + '" aria-pressed="' + state.selected.includes(choice.primitive) + '"><strong>' + esc(choice.label) + '</strong><small>' + esc(choice.hint) + '</small>' + (state.selected.includes(choice.primitive) ? '<small>✓ ADDED · TAP TO REMOVE</small>' : '') + '</button>').join("");
    const manualChoices = state.showManualChoices
      ? '<div class="guided-suggestion"><span class="latent-kicker">ADD SOMETHING TO YOUR QUEST</span><div class="latent-guided-grid">' + cards + '</div></div>'
      : '';
    const section = (label: string, items: string[]) => items.length
      ? '<div class="guided-review-section"><span class="latent-kicker">' + esc(label) + '</span><p>' + items.map(esc).join(" · ") + '</p></div>' : '';
    return shell("Here's your quest taking shape.", "Does this feel like what you had in mind? You can change the idea, add something, or continue.", '<section class="latent-section guided-question">' +
      '<div class="guided-review-section"><span class="latent-kicker">YOUR IDEA</span><p>' + esc(state.idea) + '</p></div>' +
      '<div class="guided-review-section"><span class="latent-kicker">WHAT PEOPLE WILL DO</span>' + actionList + '</div>' +
      section("WHO AND WHERE", contextItems) +
      section("HOW IT SHOULD FEEL", experience) +
      section("THE ORGANIZER MAY PREPARE", organizers.map(action => action.wording)) +
      '<div class="guided-actions">' + actionButton("Continue to shape ↗", "guided-compose") +
      actionButton(state.showManualChoices ? "Done adding activities" : "Add something", "guided-toggle-manual") +
      actionButton("← Back to my idea", "guided-back") + '</div>' + manualChoices +
      '</section>');
  }
  if (state.step === "other") {
    return shell("Tell us what is missing", "Your words help us teach the builder new things.", '<section class="latent-section guided-question"><label class="latent-kicker" for="guided-other-name">WHAT WOULD YOU CALL IT?</label><input id="guided-other-name" class="latent-input guided-big-input" maxlength="80" placeholder="A name for this activity" value="' + esc(state.otherName) + '"><label class="latent-kicker" for="guided-other-description">WHAT SHOULD PEOPLE DO?</label><textarea id="guided-other-description" class="latent-textarea guided-big-input" rows="4" maxlength="1200" placeholder="Describe what happens, in your own words.">' + esc(state.otherDescription || state.idea) + '</textarea><div class="guided-actions">' + actionButton("Save my idea and suggest it", "guided-submit-proposal") + actionButton("← Back", "guided-back") + '</div>' + (state.proposalId ? '<p class="latent-note">Your suggestion was received. Reference: ' + esc(state.proposalId.slice(0, 8)) + '</p>' : '') + '</section>');
  }
  if (state.step === "shape") {
    const actionCount = state.selected.filter(id => getPrimitive(id)?.kind === "action").length;
    const choices = [
      ["single", actionCount > 1 ? "No fixed order" : "Just this one thing", actionCount > 1 ? "Keep these activities without requiring an order." : "One activity is enough."],
      ["sequence", "First this, then that", "Do the activities in order."],
      ["parallel", "Do these together", "Activities can happen side by side."],
      ["choice", "Let people choose", "People choose which path to take."],
      ["repeat", "Do it again", "Repeat an activity."]
    ] as const;
    return shell("How should it happen?", "There is no wrong answer. Pick what feels right.", '<section class="latent-section guided-question"><div class="latent-guided-grid">' + choices.map(([id,label,hint]) => '<button type="button" class="latent-guided-choice guided-relation-choice ' + (state.relation === id ? "is-selected" : "") + '" data-quest-action="guided-relation" data-relation="' + id + '" aria-pressed="' + (state.relation === id) + '" ' + (id === "choice" && state.selected.filter(primitiveId => getPrimitive(primitiveId)?.kind === "action").length < 2 ? "disabled" : "") + '><strong>' + label + '</strong><small>' + hint + '</small>' + (state.relation === id ? '<small class="guided-selected-mark">✓ SELECTED</small>' : '') + '</button>').join("") + '</div><div class="guided-actions">' + actionButton("← Back", "guided-back") + actionButton("Next →", "guided-next-people") + actionButton("Add another activity", "guided-add-more") + '</div></section>');
  }
  if (state.step === "details") {
    const fields = flattenActivities(context.composition).flatMap(node => {
      const primitive = getPrimitive(node.primitiveId ?? "");
      return (primitive?.parameters ?? []).filter(parameter => parameter.required).map(parameter =>
        '<label class="latent-kicker guided-detail-field">' + esc(primitive?.name) + ' · ' + esc(parameter.label) +
        '<input class="latent-input guided-big-input" id="guided-param-' + esc(node.id) + '-' + esc(parameter.id) + '" placeholder="' + esc(parameter.label) + '" value="' + esc(node.parameters[parameter.id] ?? "") + '"></label>'
      );
    }).join("");
    const required = flattenActivities(context.composition).flatMap(node => {
      const primitive = getPrimitive(node.primitiveId ?? "");
      return (primitive?.parameters ?? []).filter(parameter => parameter.required && !node.parameters[parameter.id]).map(parameter => ({ activity: primitive?.name ?? "Activity", label: parameter.label }));
    });
    const detailPrompt = required.length === 1
      ? "For " + required[0].activity.toLowerCase() + ", what " + required[0].label.toLowerCase() + " should people use? This is needed to make the action clear."
      : "A few activities need one more detail each so people know exactly what to do.";
    return shell("A detail before we continue", detailPrompt, '<section class="latent-section guided-question">' + fields +
      '<div class="guided-actions">' + actionButton("Next →", "guided-save-details") + actionButton("← Back", "guided-back") + '</div></section>');
  }
  if (state.step === "people") {
    const mode = context.participationMode ?? context.semantic?.participation.mode ?? "unresolved";
    const choices: ["solo" | "team" | "either", string, string][] = [
      ["solo", "One person", "Someone can complete it independently."],
      ["team", "A team", "People complete it together."],
      ["either", "Solo or teams", "People can choose to play alone or together."]
    ];
    return shell("How can people take part?", "We noticed how your idea describes participation. Confirm or change it.", '<section class="latent-section guided-question"><div class="latent-guided-grid">' + choices.map(([id,label,hint]) => '<button type="button" class="latent-guided-choice ' + (mode === id ? "is-selected" : "") + '" data-quest-action="guided-participation-mode" data-mode="' + id + '" aria-pressed="' + (mode === id) + '"><strong>' + label + '</strong><small>' + hint + '</small></button>').join("") + '</div><div class="guided-actions">' + actionButton("Next →", "guided-next-place") + actionButton("← Back", "guided-back") + '</div></section>');
  }
  if (state.step === "place") {
    const scopes: [LocationScope, string, string][] = [["anywhere","Anywhere","No special place."],["online","Online","On the internet."],["place","One place","A building, park, or destination."],["route","Along a route","Go from place to place."],["area","In an area","A neighborhood or region."]];
    return shell("Where can it happen?", "A place is optional. Choose what fits.", '<section class="latent-section guided-question"><div class="latent-guided-grid">' + scopes.map(([id,label,hint]) => '<button type="button" class="latent-guided-choice ' + (context.locationScope === id ? "is-selected" : "") + '" data-quest-action="guided-location" data-scope="' + id + '"><strong>' + label + '</strong><small>' + hint + '</small></button>').join("") + '</div><div class="guided-actions">' + actionButton("Next →", "guided-next-finish") + actionButton("← Back", "guided-back") + '</div></section>');
  }
  return shell("Give your quest a name", "You can change this later.", '<section class="latent-section guided-question"><label class="latent-kicker" for="guided-title">QUEST NAME</label><input id="guided-title" class="latent-input guided-big-input" maxlength="120" placeholder="A name people will remember" value="' + esc(context.title) + '"><label class="latent-kicker" for="guided-description">A LITTLE MORE ABOUT IT (OPTIONAL)</label><textarea id="guided-description" class="latent-textarea guided-big-input" rows="3" maxlength="1200" placeholder="What makes this quest interesting?">' + esc(context.description || state.idea) + '</textarea><div class="guided-actions">' + actionButton("Show me my quest ↗", "guided-finish") + actionButton("← Back", "guided-back") + '</div><div class="guided-summary"><strong>Your quest so far</strong>' + (flattenActivities(context.composition).length
      ? '<ol>' + flattenActivities(context.composition).map(node => '<li>' + esc(getPrimitive(node.primitiveId ?? "")?.name ?? "Activity") + '</li>').join("") + '</ol>'
      : '<p>Your activities will appear here as you add them. Go back to choose what people will do.</p>') + '</div></section>');
}

async function submitDiscoveredCandidates(idea: string): Promise<void> {
  const candidates = interpretQuestIntent(idea).primitiveCandidates;
  state.discoveredCandidates = candidates.map(candidate => ({ term: candidate.phrase, status: "sign-in-required" }));
  if (!candidates.length || !supabase) return;

  state.busy = true;
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    state.busy = false;
    return;
  }

  for (const candidate of candidates) {
    const normalized = normalizePrimitiveProposalName(candidate.phrase);
    const { data: existing, error: lookupError } = await supabase
      .from("quest_primitive_proposals")
      .select("id,status")
      .eq("submitted_by", user.id)
      .eq("normalized_name", normalized)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      state.discoveredCandidates = state.discoveredCandidates.map(item =>
        item.term === candidate.phrase ? { ...item, status: "error" } : item);
      continue;
    }

    const disposition = getPrimitiveProposalDisposition(existing ?? null);
    if (disposition.kind === "already-submitted") {
      state.discoveredCandidates = state.discoveredCandidates.map(item =>
        item.term === candidate.phrase ? { ...item, status: "already-submitted", proposalId: disposition.proposalId } : item);
      continue;
    }
    if (disposition.kind === "previously-declined") {
      state.discoveredCandidates = state.discoveredCandidates.map(item =>
        item.term === candidate.phrase ? { ...item, status: "previously-declined", proposalId: disposition.proposalId } : item);
      continue;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("quest_primitive_proposals")
      .insert(buildPrimitiveProposalInput(candidate, idea, user.id))
      .select("id")
      .single();
    state.discoveredCandidates = state.discoveredCandidates.map(item =>
      item.term === candidate.phrase
        ? (insertError || !inserted
          ? { ...item, status: "error" }
          : { ...item, status: "submitted", proposalId: inserted.id })
        : item);
  }
  state.busy = false;
}

function practiceSubject(idea: string): string {
  const match = idea.match(/\bpractice\s+(.+?)(?:\s+together)?[.!?]*$/i);
  return (match?.[1] ?? "").trim().replace(/[.!?]+$/, "");
}
function displayPracticeLabel(primitiveId: string, idea: string, fallback: string): string {
  const subject = primitiveId === "action.practice" ? practiceSubject(idea) : "";
  return subject ? "Practice " + subject : fallback;
}

function readValue(id: string): string {
  return document.querySelector<HTMLInputElement | HTMLTextAreaElement>("#" + id)?.value.trim() ?? "";
}
function setActivities(context: GuidedQuestContext): void {
  const idea = state.questIdea ?? buildQuestIdea(state.idea);
  state.questIdea = idea;
  context.questIdea = idea;
  const semantic = state.semantic ?? composeQuestSemantics(idea);
  state.semantic = semantic;
  context.semantic = semantic;
  const selectedIds = new Set([...new Set(state.selected)].filter(id => getPrimitive(id)));
  for (const action of semantic.actions) {
    if (action.primitiveId && semantic.actors.find(actor => actor.id === action.actorId)?.kind === "participant") {
      action.includedInComposition = selectedIds.has(action.primitiveId);
    }
  }
  const filterSelected = (nodes: CompositionNode[]): CompositionNode[] => nodes.flatMap(node => {
    if (node.kind === "activity") return !node.primitiveId || selectedIds.has(node.primitiveId) ? [node] : [];
    const children = filterSelected(node.children);
    return children.length ? [{ ...node, children }] : [];
  });
  const composed = filterSelected(JSON.parse(JSON.stringify(semantic.composition)) as CompositionNode[]);
  const already = new Set(composed.flatMap(node => flattenActivities([node]).map(item => item.primitiveId)));
  const manual = [...selectedIds].filter(id => !already.has(id)).map(createActivityNode);
  if (manual.length) {
    composed.push(...manual);
    for (const node of manual) {
      const primitive = getPrimitive(node.primitiveId ?? "");
      const existingAction = semantic.actions.find(action => action.primitiveId === node.primitiveId
        && semantic.actors.find(actor => actor.id === action.actorId)?.kind === "participant");
      if (!existingAction) {
        const actionId = node.id;
        const evidence = "Added explicitly by the creator in the guided Workshop.";
        semantic.actions.push({
          id: actionId, wording: primitive?.name ?? "Creator-added activity",
          primitiveId: node.primitiveId ?? null, actorId: "actor:participant",
          actorResolution: "explicit", includedInComposition: true, targetIds: [], requirement: "required",
          status: "recognized", evidence, sourceOrder: null, confidence: "high"
        });
        const participantActor = semantic.actors.find(actor => actor.id === "actor:participant");
        if (participantActor) participantActor.evidence = [...new Set([...participantActor.evidence, evidence])];
        semantic.relationships.push({
          id: "rel:performs:" + actionId, from: "actor:participant", relation: "performs",
          to: actionId, evidence, confidence: "high"
        });
      }
    }
  }
  if (state.relation !== "single" && composed.length > 1) {
    const group = createGroupNode(state.relation === "repeat" ? "sequence" : state.relation);
    group.children = composed.splice(0);
    context.composition = [group];
  } else context.composition = composed;
  semantic.composition = context.composition;
  context.semantic = semantic;
}

export async function handleGuidedQuestAction(action: string, target: HTMLElement, context: GuidedQuestContext, rerender: () => void): Promise<boolean> {
  if (!action.startsWith("guided-")) return false;
  if (action === "guided-understand") {
    state.idea = readValue("guided-idea");
    state.unresolvedIntent = null;
    state.showManualChoices = false;
    context.description = state.idea;
    context.title = context.title || state.idea.slice(0, 64);
    const interpretation = interpretQuestIntent(state.idea);
    state.questIdea = buildQuestIdea(state.idea);
    state.semantic = composeQuestSemantics(state.questIdea);
    context.questIdea = state.questIdea;
    context.semantic = state.semantic;
    context.participationMode = state.semantic.participation.mode;
    const explicitOpenParticipation = /\b(?:anyone can join|open to all|open to everyone|everyone is welcome)\b/i.test(state.idea);
    const explicitDeadline = /\b(?:deadline|due by|no later than|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}\/\d{1,2}))\b/i.test(state.idea);
    const contextIds = detectQuestPrimitives(state.idea)
      .filter(match => match.primitive.kind !== "action")
      .filter(match => match.primitive.id !== "participation.open" || explicitOpenParticipation)
      .filter(match => match.primitive.id !== "schedule.deadline" || explicitDeadline)
      .map(match => match.primitive.id);
    state.selected = [...new Set([...interpretation.primitiveIds, ...contextIds])];
    state.relation = interpretQuestIntent(state.idea).suggestedRelation;
    setActivities(context);
    state.step = "review";
  } else if (action === "guided-show-ideas") {
    state.idea = readValue("guided-idea");
    state.selected = [];
    state.showManualChoices = true;
    context.composition = [];
    state.step = "review";
  } else if (action === "guided-toggle-detected" || action === "guided-pick" || action === "guided-use-inference") {
    const id = target.dataset.primitiveId ?? "";
    if (!getPrimitive(id)) return false;
    if (state.selected.includes(id)) state.selected = state.selected.filter(item => item !== id);
    else state.selected.push(id);
    setActivities(context);
    state.step = "review";
  } else if (action === "guided-toggle-manual") {
    state.showManualChoices = !state.showManualChoices;
  } else if (action === "guided-compose") {
    setActivities(context);
    state.step = "review";
  } else if (action === "guided-keep-intent") {
    state.selected = [];
    state.relation = "single";
    setActivities(context);
    state.step = "shape";
  } else if (action === "guided-clear-inference") {
    state.selected = [];
    setActivities(context);
    state.step = "review";
  } else if (action === "guided-other") {
    state.idea = state.idea || readValue("guided-idea");
    state.otherDescription = state.idea;
    state.step = "other";
  } else if (action === "guided-submit-proposal") {
    state.otherName = readValue("guided-other-name");
    state.otherDescription = readValue("guided-other-description");
    if (!state.otherName || !state.otherDescription) state.message = "Please give it a name and tell us what people would do.";
    else if (!supabase) state.message = "Your idea is ready, but the suggestion inbox is not connected yet. Keep a copy of these words.";
    else {
      state.busy = true;
      rerender();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        state.message = "Please sign in to send your suggestion. Your words are still here.";
      } else {
        const normalized = normalize(state.otherName);
        const { data: vocabulary, error: vocabularyError } = await supabase.from("quest_vocabulary").upsert({
          user_id: user.id, term: state.otherName, description: state.otherDescription, normalized_term: normalized
        }, { onConflict: "user_id,normalized_term" }).select("id").single();
        if (vocabularyError || !vocabulary) {
          state.message = "We couldn't save that word yet. Your idea is still here; please try again.";
          state.busy = false;
          rerender();
          return true;
        }
        const { data, error } = await supabase.from("quest_primitive_proposals").insert({
          submitted_by: user.id, vocabulary_id: vocabulary.id, name: state.otherName,
          description: state.otherDescription, example_quest: state.idea || null,
          normalized_name: normalized, status: "received"
        }).select("id").single();
        if (error || !data) state.message = "Could not send that just now. Your idea is still here; please try again.";
        else {
          state.proposalId = data.id;
          state.unresolvedIntent = { term: state.otherName, description: state.otherDescription, proposalId: data.id };
          state.message = "Your word is saved, and a review ticket has been created. You can keep building your draft.";
          state.step = "review";
        }
      }
      state.busy = false;
    }
  } else if (action === "guided-relation") {
    const relation = target.dataset.relation;
    if (!["single","sequence","parallel","choice","repeat"].includes(relation ?? "")) return false;
    state.relation = relation as GuidedState["relation"];
    if (state.relation === "repeat" && state.selected.filter(id => getPrimitive(id)?.kind === "action").length > 1) {
      const firstAction = state.selected.find(id => getPrimitive(id)?.kind === "action");
      state.selected = [...(firstAction ? [firstAction] : []), ...state.selected.filter(id => getPrimitive(id)?.kind !== "action")];
    }
    setActivities(context);
  } else if (action === "guided-add-more") {
    state.step = "review";
  } else if (action === "guided-next-people") {
    setActivities(context);
    const needsDetails = flattenActivities(context.composition).some(node => {
      const primitive = getPrimitive(node.primitiveId ?? "");
      return (primitive?.parameters ?? []).some(parameter => parameter.required && !node.parameters[parameter.id]);
    });
    state.step = needsDetails ? "details" : "people";
  } else if (action === "guided-save-details") {
    let missing = false;
    for (const node of flattenActivities(context.composition)) {
      const primitive = getPrimitive(node.primitiveId ?? "");
      for (const parameter of primitive?.parameters ?? []) {
        if (!parameter.required) continue;
        const input = document.querySelector<HTMLInputElement>("#guided-param-" + node.id + "-" + parameter.id);
        const value = input?.value.trim() ?? "";
        if (!value) missing = true;
        else node.parameters[parameter.id] = value;
      }
    }
    if (missing) state.message = "Please fill in the blank so people know what to do.";
    else state.step = "people";
  } else if (action === "guided-quest-type") {
    const type = target.dataset.type;
    if (type === "quest" || type === "side_quest") context.questType = type;
  } else if (action === "guided-participation-mode") {
    const mode = target.dataset.mode;
    if (mode === "solo" || mode === "team" || mode === "either") {
      context.participationMode = mode;
      if (context.semantic) {
        context.semantic.participation.mode = mode;
        context.semantic.participation.evidence = [...new Set([...context.semantic.participation.evidence, "Confirmed by the quest creator."])];
      }
    }
  } else if (action === "guided-next-place") {
    state.step = "place";
  } else if (action === "guided-location") {
    const scope = target.dataset.scope as LocationScope;
    if (["anywhere","online","place","route","area"].includes(scope)) context.locationScope = scope;
  } else if (action === "guided-next-finish") {
    state.step = "finish";
  } else if (action === "guided-finish") {
    const title = readValue("guided-title");
    const description = readValue("guided-description");
    if (!title) state.message = "Give your quest a name first.";
    else {
      context.title = title;
      context.description = description;
      state.step = "finish";
      state.message = "Your quest is ready to preview.";
    }
  } else if (action === "guided-back") {
    const previous: Partial<Record<GuidedStep, GuidedStep>> = {
      review: "idea",
      activities: "review",
      shape: "review",
      details: "shape",
      people: "details",
      place: "people",
      finish: "place",
      other: "review"
    };
    state.step = previous[state.step] ?? "idea";
  } else return false;
  rerender();
  return true;
}
export function resetGuidedQuestBuilder(): void {
  state.step = "idea"; state.idea = ""; state.questIdea = null; state.semantic = null; state.selected = []; state.relation = "single"; state.showManualChoices = false;
  state.otherName = ""; state.otherDescription = ""; state.message = ""; state.proposalId = ""; state.busy = false; state.unresolvedIntent = null; state.discoveredCandidates = [];
}

export function getGuidedUnresolvedIntent(): { term: string; description: string; proposalId: string } | null {
  return state.unresolvedIntent;
}
