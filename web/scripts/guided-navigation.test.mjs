import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guided = readFileSync(new URL("../src/quests/guided.ts", import.meta.url), "utf8");
const workshop = readFileSync(new URL("../src/quests/workshop.ts", import.meta.url), "utf8");
const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");

function section(source, start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, "missing section start: " + start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(to, -1, "missing section end: " + end);
  return source.slice(from, to);
}

test("the creator journey has four clear, linear stages", () => {
  for (const stage of ["01 · IDEA", "02 · REVIEW", "03 · SHAPE", "04 · PREVIEW"]) {
    assert.ok(guided.includes(stage) || workshop.includes(stage), "missing journey stage " + stage);
  }
  assert.ok(guided.includes('actionButton("Review my idea ↗", "guided-understand")'));
  assert.ok(guided.includes('actionButton("Continue to shape ↗", "guided-compose")'));
  assert.ok(workshop.includes('data-quest-action="preview">Continue to preview ↗'));
});

test("the review screen is a concise confirmation, not a second builder", () => {
  const review = section(guided, 'if (state.step === "review") {', 'if (state.step === "other") {');
  for (const phrase of ["YOUR IDEA", "WHAT PEOPLE WILL DO", "Continue to shape ↗", "← Back to my idea"]) {
    assert.ok(review.includes(phrase), "review missing " + phrase);
  }
  for (const phrase of ["ADD SOMETHING TO YOUR QUEST", "HOW IT SHOULD FEEL", "THE ORGANIZER MAY PREPARE", "guided-toggle-manual"]) {
    assert.ok(!review.includes(phrase), "review exposes unnecessary builder detail: " + phrase);
  }
});

test("the primary composition screen is the simple builder, not the technical tree", () => {
  assert.ok(workshop.includes("function renderComposer():string { return draft.advanced?renderAdvancedComposer():renderSimpleComposer(); }"));
  const simple = section(workshop, "function renderSimpleComposer():string {", "\nfunction renderComposer()");
  for (const phrase of ["← Back to review", "QUEST NAME", "What will people do?", "YOUR QUEST SO FAR", "More ways to shape it"]) {
    assert.ok(simple.includes(phrase), "simple builder missing " + phrase);
  }
  for (const phrase of ["COMPOSITION TREE", "NODES", "QUEST TYPE", "Where can it happen?"]) {
    assert.ok(!simple.includes(phrase), "technical or unnecessary control exposed: " + phrase);
  }
  assert.ok(workshop.includes("syncGuidedSelectionFromComposition(draft.composition,draft.semantic)"));
  assert.ok(workshop.includes('if(action==="return-simple")'), "advanced controls should return to the simple shaping screen");
});

test("advanced construction is optional and hidden behind an explicit action", () => {
  assert.ok(workshop.includes('if(action==="open-advanced"){syncQuestDraftFromForm();draft.advanced=true'));
  assert.ok(workshop.includes('if(action==="guided-compose")'));
  const composeHandler = section(workshop, 'if(action==="guided-compose")', 'if(action==="guided-finish")');
  assert.ok(composeHandler.includes("draft.advanced=false"));
  assert.ok(section(workshop, "function renderSimpleComposer():string {", "\nfunction renderComposer()").includes('data-quest-action="open-advanced"'));
});

test("preview is a distinct final review stage with a clear way back", () => {
  const preview = section(workshop, "function renderPreview():string {", "\nfunction renderEmpty(");
  for (const phrase of ["STEP 4 OF 4", "What participants will do", "← Back to shaping", "Your quest will be published to the community when you submit it."]) {
    assert.ok(preview.includes(phrase), "preview missing " + phrase);
  }
  assert.ok(!preview.includes("renderQuestSemanticPreviewContext"));
  assert.ok(!preview.includes("locationLabels[draft.locationScope]"), "do not imply an inferred location when none was confirmed");
});

test("back navigation preserves the linear path and returns to the right previous stage", () => {
  assert.ok(guided.includes('review: "idea"'));
  assert.ok(main.includes('back-to-quests'));
  assert.ok(main.includes('navigateToTab("Discover")'));
  assert.ok(workshop.includes('data-quest-action="return-guided">← Back to review'));
  assert.ok(workshop.includes('data-quest-action="edit">← Back to shaping'));
});

test("the original idea and unresolved actions remain available through composition and preview", () => {
  assert.ok(guided.includes("context.semantic = composeQuestSemantics(context.questIdea)"));
  assert.ok(!/state\\.(?:questIdea|semantic|selected)/.test(guided), "guided UI state must not duplicate the Workshop draft model");
  assert.ok(guided.includes("flattenActivities(context.composition)"), "selected activities should be derived from the canonical composition");
  assert.ok(workshop.includes("draft.description||draft.idea"));
  assert.ok(workshop.includes("Still in your own words"));
  assert.ok(workshop.includes("These details are preserved for the next step"));
});
