import test from "node:test";
import assert from "node:assert/strict";
import { activityDisplayLabel } from "../src/quests/activity-label.ts";

test("a mapped activity keeps its creator-authored meaning instead of showing only its broad primitive", () => {
  const node = { wording: "Construct and host a pop-up lounge in a public setting" };
  assert.equal(activityDisplayLabel(node, "Create"), "Construct and host a pop-up lounge in a public setting");
});

test("manually added primitives retain their normal label when no authored wording exists", () => {
  assert.equal(activityDisplayLabel({}, "Create"), "Create");
});
