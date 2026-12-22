import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("profile cover path is rendered only as an escaped image source", () => {
  assert.match(main, /player-profile-cover-image[^\n]+src="' \+ escapeHtml\(cover\)/);
  assert.doesNotMatch(main, /background-image:url\(' \+ escapeHtml\(cover\)/);
  assert.doesNotMatch(main, /coverStyle/);
});

test("profile cover presentation is handled by CSS, not user-controlled style text", () => {
  assert.match(css, /\.player-profile-cover-image\{[^}]*object-fit:cover/);
  assert.match(css, /\.player-profile-cover\{[^}]*position:relative/);
});
