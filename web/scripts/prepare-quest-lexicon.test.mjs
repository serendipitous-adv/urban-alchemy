import test from "node:test";
import assert from "node:assert/strict";
import { buildWordList, normalizeEntry } from "./prepare-quest-lexicon.mjs";

test("normalizes accents, apostrophes, and punctuation deterministically", () => {
  assert.equal(normalizeEntry("Children’s Garden!"), "childrens garden");
  assert.equal(normalizeEntry("café"), "cafe");
});

test("extracts individual words as well as multi-word expressions", () => {
  const words = buildWordList("word\tfamiliarity_score\ncommunity garden\t0.9\nrepair\t0.8\n", 1);
  assert.ok(words.includes("community garden"));
  assert.ok(words.includes("community"));
  assert.ok(words.includes("garden"));
  assert.ok(words.includes("repair"));
});
