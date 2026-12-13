import type { QuestIdea } from "./quest-idea";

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
