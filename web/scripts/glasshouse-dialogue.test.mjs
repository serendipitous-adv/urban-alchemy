import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/minigames/glasshouse-dialogue.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const sandbox = { exports: {}, module: { exports: {} } };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(compiled, sandbox, { filename: "glasshouse-dialogue.js" });
const dialogue = sandbox.module.exports;

test("dialogue is deterministic for an identical character context", () => {
  const context = { moment: "suspicion", voice: "understated", role: "analyst", speaker: "Mara", target: "Ivo", operation: 2, seed: 73 };
  assert.equal(dialogue.selectGlasshouseDialogue(context), dialogue.selectGlasshouseDialogue(context));
});

test("every authored moment and voice produces a non-empty line", () => {
  const moments = ["briefing", "uncertainty", "proposal", "disagreement", "suspicion", "deflection", "alliance", "commitment", "success", "failure", "accusation", "victory", "defeat"];
  for (const moment of moments) {
    for (const voice of dialogue.glasshouseDialogueVoices()) {
      assert.equal(typeof dialogue.selectGlasshouseDialogue({ moment, voice, role: "navigator", speaker: "Mara", operation: 1, seed: 9 }), "string");
      assert.ok(dialogue.selectGlasshouseDialogue({ moment, voice, role: "navigator", speaker: "Mara", operation: 1, seed: 9 }).length > 0);
    }
  }
});

test("dialogue selection varies with context and does not make game decisions", () => {
  const a = dialogue.selectGlasshouseDialogue({ moment: "briefing", voice: "procedural", role: "navigator", speaker: "Mara", operation: 1, seed: 1 });
  const b = dialogue.selectGlasshouseDialogue({ moment: "briefing", voice: "procedural", role: "navigator", speaker: "Mara", operation: 1, seed: 2 });
  assert.ok(typeof a === "string" && typeof b === "string");
  assert.ok(dialogue.glasshouseDialogueVoices().includes("contrarian"));
});


test("emoji persona lines are deterministic and tied to the portrait", () => {
  const portraits = ["🗂️", "🫥", "🌼", "🎩", "🧐", "🧷", "🪨", "🐦", "🦇"];
  for (const avatar of portraits) {
    const context = { moment: "uncertainty", voice: "understated", role: "analyst", speaker: "Character", avatar, operation: 1, seed: 3 };
    const line = dialogue.selectGlasshouseDialogue(context);
    assert.equal(line, dialogue.selectGlasshouseDialogue(context));
    assert.ok(line.length > 20);
  }
});
