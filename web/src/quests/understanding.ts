import type { QuestIdea } from "./quest-idea";
import type { QuestSemanticModel } from "./semantic-composer";

function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c] ?? c));
}
function uniqueItems<T extends { wording: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = item.wording.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function renderQuestIdeaUnderstanding(idea: QuestIdea): string {
  const section = (title: string, items: string[]) => items.length
    ? '<div class="guided-suggestion"><span class="latent-kicker">' + esc(title) + '</span><ul>' + items.map(item => '<li>' + esc(item) + '</li>').join("") + '</ul></div>' : "";
  const context = [
    ...idea.participants.audience.map(label => ({ label, group: "Participants" })),
    ...idea.participants.geographicScope.map(label => ({ label, group: "Geographic scope" })),
    ...idea.context.subjects.map(label => ({ label, group: "Subjects" })),
    ...idea.context.places.map(label => ({ label, group: "Places" })),
    ...idea.context.conditions.map(label => ({ label, group: "Conditions" }))
  ];
  const seenContext = new Set<string>();
  const contextItems = context.filter(item => {
    const key = item.label.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
    if (!key || seenContext.has(key)) return false;
    seenContext.add(key); return true;
  });
  const activities = uniqueItems(idea.activities).map(item => (item.required ? "" : "Maybe: ") + item.wording);
  const roles = uniqueItems(idea.roles), mechanics = uniqueItems(idea.mechanics), future = uniqueItems(idea.future);
  const possibilities = uniqueItems(idea.possibilities), outcomes = uniqueItems(idea.outcomes);
  const constraints = [...new Set([...idea.participants.participationConstraints, ...idea.context.experienceRequirements])];
  return '<div class="guided-suggestion"><span class="latent-kicker">YOUR IDEA</span><p>' + esc(idea.source.originalText) + '</p></div>' +
    '<div class="guided-suggestion"><span class="latent-kicker">WHY YOU WANT TO MAKE IT</span><p>' + esc(idea.purpose.statement) + '</p></div>' +
    (activities.length ? '<div class="guided-suggestion"><span class="latent-kicker">WHAT WE HEARD PEOPLE WILL DO</span><ol class="guided-step-list">' + activities.map(item => '<li>' + esc(item) + '</li>').join("") + '</ol></div>' : '<div class="guided-suggestion"><span class="latent-kicker">YOUR IDEA</span><p>We have kept your original words. We may need your help separating the activities.</p></div>') +
    (contextItems.length ? '<div class="guided-suggestion"><span class="latent-kicker">PEOPLE AND CONTEXT</span><ul>' + contextItems.map(item => '<li><strong>' + esc(item.label) + '</strong><small>' + esc(item.group) + '</small></li>').join("") + '</ul></div>' : "") +
    section("OPTIONAL PARTY ROLES", roles.map(item => item.wording)) +
    section("REWARDS AND GAME MECHANICS", mechanics.map(item => item.wording)) +
    section("THE EXPERIENCE YOU WANT", constraints) +
    section("FUTURE POSSIBILITIES", future.map(item => item.wording)) +
    section("MAYBE / POSSIBILITIES", possibilities.map(item => item.wording)) +
    section("POSSIBLE OUTCOMES", outcomes.map(item => item.wording));
}


/** Render the guided understanding directly from the canonical semantic model. */
export function renderQuestSemanticUnderstanding(model: QuestSemanticModel): string {
  const section = (title: string, items: string[]) => items.length
    ? '<div class="guided-suggestion"><span class="latent-kicker">' + esc(title) + '</span><ul>' + items.map(item => '<li>' + esc(item) + '</li>').join("") + '</ul></div>' : "";
  const participants = model.actions.filter(action => action.includedInComposition !== false && model.actors.find(actor => actor.id === action.actorId)?.kind === "participant");
  const organizers = model.actions.filter(action => model.actors.find(actor => actor.id === action.actorId)?.kind === "organizer");
  const unresolved = model.actions.filter(action => action.actorResolution === "unresolved");
  const excluded = model.actions.filter(action => action.includedInComposition === false);
  const actionList = (items: typeof model.actions) => items.map(action =>
    (action.requirement === "optional" ? "Maybe: " : "") + action.wording
  );
  const context = [
    ...model.environment.audience,
    ...model.environment.geographicScope,
    ...model.environment.places,
    ...model.entities.map(entity => entity.label)
  ];
  return '<div class="guided-suggestion"><span class="latent-kicker">YOUR IDEA</span><p>' + esc(model.source.originalText) + '</p></div>' +
    '<div class="guided-suggestion"><span class="latent-kicker">WHY YOU WANT TO MAKE IT</span><p>' + esc(model.intent.statement) + '</p></div>' +
    section("WHAT PARTICIPANTS WILL DO", actionList(participants)) +
    section("WHAT THE ORGANIZER PREPARES", actionList(organizers)) +
    section("NOT IN THE CURRENT COMPOSITION", actionList(excluded)) +
    section("WHO AND WHERE", [...new Set(context)]) +
    section("HOW PEOPLE CAN PARTICIPATE", model.participation.evidence.length
      ? [model.participation.mode === "either" ? "People can participate solo or in teams." : model.participation.mode === "team" ? "People participate in teams." : model.participation.mode === "solo" ? "People participate individually." : "Participation format needs clarification.", ...model.participation.evidence]
      : []) +
    section("OPTIONAL ROLES", model.roles.map(item => item.wording)) +
    section("MECHANICS", model.mechanics.map(item => item.wording)) +
    section("THE EXPERIENCE YOU WANT", model.experience.map(item => item.wording)) +
    section("FUTURE POSSIBILITIES", model.future.map(item => item.wording)) +
    section("MAYBE / POSSIBILITIES", model.possibilities.map(item => item.wording)) +
    section("POSSIBLE OUTCOMES", model.outcomes.map(item => item.wording)) +
    section("NEEDS YOUR HELP", unresolved.map(action => action.wording).concat(model.uncertainties.map(item => item.wording)));
}

/** Participant-facing actions are selected from the same semantic graph. */
export function renderQuestSemanticParticipantPreview(model: QuestSemanticModel): string {
  const participantActions = model.actions.filter(action =>
    action.includedInComposition !== false && model.actors.find(actor => actor.id === action.actorId)?.kind === "participant"
  );
  const organizerActions = model.actions.filter(action =>
    model.actors.find(actor => actor.id === action.actorId)?.kind === "organizer"
  );
  const list = (items: typeof model.actions) => items.map(action =>
    '<li>' + esc((action.requirement === "optional" ? "Maybe: " : "") + action.wording) + '</li>'
  ).join("");
  return (participantActions.length
    ? '<div class="guided-suggestion"><span class="latent-kicker">YOUR ACTIVITIES</span><ol>' + list(participantActions) + '</ol></div>'
    : "") +
    (organizerActions.length
      ? '<div class="guided-suggestion"><span class="latent-kicker">ORGANIZER PREPARATION · NOT PLAYER TASKS</span><ul>' + list(organizerActions) + '</ul></div>'
      : "");
}


/** Contextual material for the participant preview, sourced from the same model. */
export function renderQuestSemanticPreviewContext(model: QuestSemanticModel): string {
  const section = (title: string, items: string[]) => items.length
    ? '<div class="latent-note"><strong>' + esc(title) + '</strong><ul>' + items.map(item => '<li>' + esc(item) + '</li>').join("") + '</ul></div>' : "";
  const organizerActions = model.actions
    .filter(action => model.actors.find(actor => actor.id === action.actorId)?.kind === "organizer")
    .map(action => action.wording);
  return section("Organizer preparation · not player tasks", organizerActions) +
    section("Optional party roles", model.roles.map(item => item.wording)) +
    section("Rewards and game mechanics", model.mechanics.map(item => item.wording)) +
    section("Participation and accessibility", model.environment.constraints) +
    section("Intended experience", model.experience.map(item => item.wording)) +
    section("Future possibilities", model.future.map(item => item.wording)) +
    section("Maybe", model.possibilities.map(item => item.wording)) +
    section("Possible outcomes", model.outcomes.map(item => item.wording));
}
