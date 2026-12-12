import { primitiveCatalog, getPrimitive } from "./library";
import { detectQuestPrimitives, getQuestLanguageCoverage, loadEnglishVocabulary } from "./recognition";
import { interpretQuestIntent } from "./intent";
import { buildPrimitiveProposalInput, getPrimitiveProposalDisposition, normalizePrimitiveProposalName } from "./primitive-proposals";
import { createActivityNode, createGroupNode, flattenActivities, type CompositionNode, type LocationScope } from "./composition";
import { supabase } from "../lib/supabase";

export type GuidedQuestContext = {
  title: string;
  description: string;
  questType: "side_quest" | "quest";
  locationScope: LocationScope;
  composition: CompositionNode[];
};

type GuidedStep = "idea" | "activities" | "shape" | "details" | "people" | "place" | "finish" | "other";
type GuidedState = {
  step: GuidedStep;
  idea: string;
  selected: string[];
  relation: "sequence" | "parallel" | "choice" | "repeat" | "single";
  otherName: string;
  otherDescription: string;
  message: string;
  proposalId: string;
  busy: boolean;
  unresolvedIntent: { term: string; description: string; proposalId: string } | null;
  discoveredCandidates: { term: string; status: "submitted" | "already-submitted" | "previously-declined" | "sign-in-required" | "error"; proposalId?: string }[];
};
const state: GuidedState = {
  step: "idea", idea: "", selected: [], relation: "single", otherName: "",
  otherDescription: "", message: "", proposalId: "", busy: false, unresolvedIntent: null, discoveredCandidates: []
};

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
  const order: GuidedStep[] = ["idea", "activities", "shape", "details", "people", "place", "finish"];
  const index = Math.max(0, order.indexOf(step));
  return '<div class="guided-progress" aria-label="Quest building progress">' + order.map((_, i) => '<span class="' + (i <= index ? "is-done" : "") + '"></span>').join("") + '</div>';
}
function shell(title: string, prompt: string, body: string): string {
  return '<section class="latent-quest latent-builder latent-guided-builder"><header class="latent-hero latent-builder-hero"><div><span class="latent-kicker">QUEST WORKSHOP / YOUR IDEA, YOUR QUEST</span><h2>' + title + '</h2><p class="latent-muted">' + prompt + '</p></div></header>' + progress(state.step) + body +
    (state.message ? '<p class="latent-note" role="status">' + esc(state.message) + '</p>' : '') +
    '<p class="latent-builder-footnote">You can change your answers. Nothing is published until you choose to publish it.</p></section>';
}
function actionButton(label: string, action: string, extra = ""): string {
  return '<button type="button" class="latent-guided-choice" data-quest-action="' + action + '" ' + extra + '>' + label + '</button>';
}
export function renderGuidedQuestBuilder(context: GuidedQuestContext): string {
  if (state.step === "idea") {
    return shell("What would you like to happen?", "Tell us your idea. You can use your own words.", '<section class="latent-section guided-question"><label class="latent-kicker" for="guided-idea">YOUR IDEA</label><textarea id="guided-idea" class="latent-textarea guided-big-input" rows="4" maxlength="1200" placeholder="I want people to...">' + esc(state.idea || context.description) + '</textarea><div class="guided-actions">' + actionButton("Let's make it ↗", "guided-understand") + actionButton("Show me ideas", "guided-show-ideas") + '</div></section>');
  }
  if (state.step === "activities") {
    const interpretation = interpretQuestIntent(state.idea);
    const inferredById = new Map(detectQuestPrimitives(state.idea).map(match => [match.primitive.id, match] as const));
    for (const id of interpretation.primitiveIds) {
      const primitive = getPrimitive(id);
      if (primitive && !inferredById.has(id)) inferredById.set(id, { primitive, matchedTerms: interpretation.concepts.filter(concept => concept.kind === "action").map(concept => concept.evidence), confidence: "high" });
    }
    const inferred = [...inferredById.values()];
    const coverage = getQuestLanguageCoverage(state.idea);
    const vocabularyFeedback = coverage
      ? '<div class="guided-suggestion"><span class="latent-kicker">ENGLISH WORD RECOGNITION</span><p>We checked ' + coverage.totalWords + ' distinct words. Our vocabulary recognizes ' + coverage.knownWords + ' of them.</p>' + (coverage.unknownTerms.length ? '<small>We kept these terms in your original idea; they may need context: ' + esc(coverage.unknownTerms.join(", ")) + '</small>' : '<small>All distinct words were found in the bundled vocabulary.</small>') + '</div>'
      : '<div class="guided-suggestion"><small>Loading the expanded offline English vocabulary…</small></div>';
    const relationFeedback = interpretation.relations.length
      ? '<div class="guided-intent-relations"><strong>HOW THE IDEAS CONNECT</strong>' + interpretation.relations.map(relation => {
          const subject = interpretation.concepts.find(concept => concept.id === relation.subject)?.label ?? relation.subject;
          const object = interpretation.concepts.find(concept => concept.id === relation.object)?.label ?? relation.object;
          return '<p><b>' + esc(subject) + '</b> ' + esc(relation.relation) + ' <b>' + esc(object) + '</b><small>' + esc(relation.evidence) + '</small></p>';
        }).join("") + '</div>' : '';
    const intentFeedback = '<div class="guided-suggestion guided-intent-reading"><span class="latent-kicker">WHAT WE THINK YOU MEAN</span><p>' + esc(interpretation.summary) + '</p><div class="guided-intent-concepts">' + interpretation.concepts.map(concept => '<div class="guided-intent-concept"><strong>' + esc(concept.label) + '</strong><small>' + esc(concept.kind.replace("_", " ").toUpperCase()) + ' · ' + esc(concept.confidence.toUpperCase()) + '</small><p>' + esc(concept.explanation) + '</p><small>HEARD: "' + esc(concept.evidence) + '"</small></div>').join("") + '</div>' + relationFeedback + '<small>These interpretations are suggestions, not automatic commitments. Your original wording is preserved.</small></div>';
    const candidateFeedback = state.discoveredCandidates.length
      ? '<div class="guided-suggestion"><span class="latent-kicker">NEW ACTIVITY CANDIDATES</span>' +
        state.discoveredCandidates.map(item => '<p><strong>' + esc(item.term) + '</strong><small>' +
          (item.status === "submitted" ? "Sent to the shared review inbox." :
           item.status === "already-submitted" ? "You already suggested this; its existing review ticket is being reused." :
           item.status === "previously-declined" ? "A previous suggestion was declined; it has not been resubmitted automatically." :
           item.status === "sign-in-required" ? "Sign in to send this activity for review." :
           "We couldn't send this suggestion yet. Your original wording is preserved.") +
          '</small></p>').join("") + '</div>' : '';
    const suggestion = candidateFeedback + vocabularyFeedback + intentFeedback + (inferred.length ? '<div class="guided-suggestion"><span class="latent-kicker">WE FOUND THESE POSSIBLE BUILDING BLOCKS</span><p>We read your whole sentence, not just its first action. Check what we understood; add or remove anything before continuing.</p><div class="guided-detected-list latent-guided-grid">' + inferred.map(match => '<button type="button" class="latent-guided-choice ' + (state.selected.includes(match.primitive.id) ? "is-selected" : "") + '" data-quest-action="guided-toggle-detected" data-primitive-id="' + esc(match.primitive.id) + '" aria-pressed="' + state.selected.includes(match.primitive.id) + '"><strong>' + esc(match.primitive.name) + '</strong><small>' + esc(match.primitive.description) + '</small><small>Matched: ' + esc(match.matchedTerms.slice(0, 3).join(", ")) + '</small>' + (state.selected.includes(match.primitive.id) ? '<small>✓ INCLUDED · TAP TO REMOVE</small>' : '<small>＋ ADD TO QUEST</small>') + '</button>').join("") + '</div>' + actionButton("Use these building blocks ↗", "guided-continue-activities") + actionButton("Clear automatic selections", "guided-clear-inference") + '</div>' : "");
    const cards = easyChoices.map(choice => '<button type="button" class="latent-guided-choice ' + (state.selected.includes(choice.primitive) ? "is-selected" : "") + '" data-quest-action="guided-pick" data-primitive-id="' + esc(choice.primitive) + '" aria-pressed="' + state.selected.includes(choice.primitive) + '"><strong>' + esc(choice.label) + '</strong><small>' + esc(choice.hint) + '</small>' + (state.selected.includes(choice.primitive) ? '<small>✓ ADDED · TAP TO REMOVE</small>' : '') + '</button>').join("");
    return shell("What will people do?", "Pick the closest answer. You can add more things next.", '<section class="latent-section guided-question">' + suggestion + '<div class="latent-guided-grid">' + cards + '</div>' + (state.unresolvedIntent ? '<div class="guided-suggestion"><strong>' + esc(state.unresolvedIntent.term) + '</strong><p>This idea is saved and has been sent for review as a possible new building block.</p>' + actionButton("Keep this idea in my draft", "guided-keep-intent") + '</div>' : '') + actionButton("I want to describe something else…", "guided-other") + actionButton("← Back", "guided-back") + '</section>');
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
    return shell("How should it happen?", "There is no wrong answer. Pick what feels right.", '<section class="latent-section guided-question"><div class="latent-guided-grid">' + choices.map(([id,label,hint]) => '<button type="button" class="latent-guided-choice guided-relation-choice ' + (state.relation === id ? "is-selected" : "") + '" data-quest-action="guided-relation" data-relation="' + id + '" aria-pressed="' + (state.relation === id) + '" ' + (id === "choice" && state.selected.filter(primitiveId => getPrimitive(primitiveId)?.kind === "action").length < 2 ? "disabled" : "") + '><strong>' + label + '</strong><small>' + hint + '</small>' + (state.relation === id ? '<small class="guided-selected-mark">✓ SELECTED</small>' : '') + '</button>').join("") + '</div><div class="guided-actions">' + actionButton("Next →", "guided-next-people") + actionButton("Add another activity", "guided-add-more") + '</div></section>');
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
    return shell("Who is this for?", "This only changes how many players the quest is made for.", '<section class="latent-section guided-question"><div class="latent-guided-grid"><button type="button" class="latent-guided-choice ' + (context.questType === "side_quest" ? "is-selected" : "") + '" data-quest-action="guided-quest-type" data-type="side_quest"><strong>Just me, or one person</strong><small>A side quest for exactly one player.</small></button><button type="button" class="latent-guided-choice ' + (context.questType === "quest" ? "is-selected" : "") + '" data-quest-action="guided-quest-type" data-type="quest"><strong>A team of three</strong><small>A quest for exactly three players.</small></button></div><div class="guided-actions">' + actionButton("Next →", "guided-next-place") + actionButton("← Back", "guided-back") + '</div></section>');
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

function readValue(id: string): string {
  return document.querySelector<HTMLInputElement | HTMLTextAreaElement>("#" + id)?.value.trim() ?? "";
}
function setActivities(context: GuidedQuestContext): void {
  const ids = [...new Set(state.selected)].filter(id => getPrimitive(id));
  const actionIds = ids.filter(id => getPrimitive(id)?.kind === "action");
  const contextIds = ids.filter(id => getPrimitive(id)?.kind !== "action");
  const actions = actionIds.map(createActivityNode);
  const modifiers = contextIds.map(createActivityNode);

  if (actions.length <= 1 || state.relation === "single") context.composition = [...actions, ...modifiers];
  else if (state.relation === "repeat") {
    const group = createGroupNode("repeat");
    group.children = [actions[0]];
    group.repeatCount = 2;
    context.composition = [group, ...modifiers];
  } else {
    const group = createGroupNode(state.relation);
    group.children = actions;
    context.composition = [group, ...modifiers];
  }

  // Carry only explicit details from the creator's own wording into activity parameters.
  const hasFilm = ids.includes("action.screen");
  const interpretation = interpretQuestIntent(state.idea);
  const environmentalSubject = interpretation.concepts.find(concept => concept.kind === "subject")?.label.toLocaleLowerCase("en-US");
  const explicitlyRestoring = interpretation.concepts.some(concept => concept.kind === "action" && concept.label === "Restore or repair");
  for (const node of flattenActivities(context.composition)) {
    if (node.primitiveId === "action.organize" && hasFilm && !node.parameters.event) node.parameters.event = "movie screening";
    if (node.primitiveId === "location.public" && /park/i.test(state.idea) && !node.parameters.place) node.parameters.place = "park";
    if (node.primitiveId === "action.build" && environmentalSubject && explicitlyRestoring && !node.parameters.thing) node.parameters.thing = environmentalSubject;
    if (node.primitiveId === "action.clean" && environmentalSubject && !node.parameters.place) node.parameters.place = environmentalSubject;
  }
}
export async function handleGuidedQuestAction(action: string, target: HTMLElement, context: GuidedQuestContext, rerender: () => void): Promise<boolean> {
  if (!action.startsWith("guided-")) return false;
  if (action === "guided-understand") {
    state.idea = readValue("guided-idea");
    await loadEnglishVocabulary();
    await submitDiscoveredCandidates(state.idea);
    context.description = state.idea;
    context.title = context.title || state.idea.slice(0, 64);
    const matches = detectQuestPrimitives(state.idea);
    state.selected = matches.map(match => match.primitive.id);
    state.relation = "single";
    setActivities(context);
    state.step = "activities";
  } else if (action === "guided-show-ideas") {
    state.idea = readValue("guided-idea");
    state.selected = [];
    context.composition = [];
    state.step = "activities";
  } else if (action === "guided-toggle-detected" || action === "guided-pick" || action === "guided-use-inference") {
    const id = target.dataset.primitiveId ?? "";
    if (!getPrimitive(id)) return false;
    if (state.selected.includes(id)) state.selected = state.selected.filter(item => item !== id);
    else state.selected.push(id);
    setActivities(context);
    state.step = "activities";
  } else if (action === "guided-continue-activities") {
    if (!state.selected.length) state.message = "Choose at least one building block, or describe something different.";
    else state.step = "shape";
  } else if (action === "guided-keep-intent") {
    state.selected = [];
    state.relation = "single";
    setActivities(context);
    state.step = "shape";
  } else if (action === "guided-clear-inference") {
    state.selected = [];
    setActivities(context);
    state.step = "activities";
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
          state.step = "activities";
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
    state.step = "activities";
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
    const order: GuidedStep[] = ["idea","activities","shape","details","people","place","finish"];
    state.step = state.step === "other" ? "activities" : order[Math.max(0, order.indexOf(state.step) - 1)];
  } else return false;
  rerender();
  return true;
}
export function resetGuidedQuestBuilder(): void {
  state.step = "idea"; state.idea = ""; state.selected = []; state.relation = "single";
  state.otherName = ""; state.otherDescription = ""; state.message = ""; state.proposalId = ""; state.busy = false; state.unresolvedIntent = null; state.discoveredCandidates = [];
}

export function getGuidedUnresolvedIntent(): { term: string; description: string; proposalId: string } | null {
  return state.unresolvedIntent;
}
