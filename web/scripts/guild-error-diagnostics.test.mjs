import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/main.ts", import.meta.url), "utf8");

test("both Guild join handlers expose the database error", () => {
  const catches = source.match(/notice = actionErrorMessage\\(error, "Could not join Guild\\."\\);/g) ?? [];
  assert.equal(catches.length, 2, "preview and Guild-home join paths must preserve diagnostics");
});

test("the formatter preserves Supabase message, details, hint, and code", () => {
  const start = source.indexOf("function actionErrorMessage(");
  const end = source.indexOf("\\nfunction rememberProblemError", start);
  assert.ok(start >= 0 && end > start, "diagnostic formatter must exist");
  const formatter = source.slice(start, end);
  for (const field of ["message", "details", "hint", "code"]) {
    assert.ok(formatter.includes("value." + field), "formatter must preserve " + field);
  }
});
