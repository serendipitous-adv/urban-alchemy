import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/cyberdeck-restyle.css", import.meta.url), "utf8");

test("active messenger header controls remain in the live thread header markup", () => {
  const threadMarkup = main.slice(main.indexOf('return `<section class="workspace-content panel messenger-workspace'), main.indexOf('if (tab === "Inbox")'));
  assert.match(threadMarkup, /<div class="messenger-person">[\s\S]*?data-messenger-back[\s\S]*?messenger-person-identity/);
});

test("active messenger layout rules target the actual workspace DOM", () => {
  assert.match(css, /\.module-workspace \.messenger-workspace \.messenger-person\s*\{/);
  assert.match(css, /\.module-workspace \.messenger-workspace \.messenger-messages\s*\{[\s\S]*?overflow-y:\s*auto\s*!important/);
  assert.match(css, /\.module-workspace \.messenger-workspace \.messenger-person \.messenger-back-to-list\s*\{[\s\S]*?grid-column:\s*1\s*\/\s*-1/);
});

test("global pull-to-refresh does not capture gestures inside message history", () => {
  assert.match(main, /const inMessageHistory = gestureTarget instanceof Element && !!gestureTarget\.closest\("\.messenger-messages"\);/);
  assert.match(main, /if \(!atTop \|\| inOverlay \|\| inMessageHistory\) return;/);
});


test("active messenger header is compact and does not expose a privacy status badge", () => {
  const threadMarkup = main.slice(main.indexOf('return `<section class="workspace-content panel messenger-workspace'), main.indexOf('if (tab === "Inbox")'));
  assert.match(threadMarkup, /aria-label="Back to conversations"/);
  assert.ok(threadMarkup.includes("<span>Conversations</span>"));
  assert.doesNotMatch(threadMarkup, /messenger-status|PRIVATE/);
  assert.match(css, /\.module-workspace \.messenger-workspace \.messenger-person \.messenger-back-to-list\s*\{[\s\S]*?border:\s*0\s*!important/);
});
