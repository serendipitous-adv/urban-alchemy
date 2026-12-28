import { readdir, readFile, lstat } from "node:fs/promises";
import { resolve, relative, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const gamesRoot = fileURLToPath(new URL("../minigames/games/", import.meta.url));
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const forbiddenPatterns = [
  /\beval\s*\(/i,
  /\bnew\s+Function\s*\(/i,
  /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/,
  /\b(?:localStorage|sessionStorage|indexedDB)\b/,
  /\bdocument\s*\.\s*cookie\b/,
  /\b(?:importScripts|serviceWorker)\b/,
  /\bnavigator\s*\.\s*sendBeacon\b/,
  /\b(?:window\s*\.\s*(?:top|opener)|parent\s*\.)/,
  /\bimport\s*\(/,
];

export function validateManifest(manifest, directoryName) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) return ["manifest must be a JSON object"];
  if (manifest.schema_version !== 1) errors.push("schema_version must be 1");
  if (manifest.sdk_version !== 1) errors.push("sdk_version must be 1");
  if (manifest.id !== directoryName || !slugPattern.test(manifest.id ?? "")) errors.push("id must be a lowercase kebab-case slug matching the directory name");
  if (typeof manifest.title !== "string" || manifest.title.trim().length < 2 || manifest.title.length > 80) errors.push("title must contain 2–80 characters");
  if (typeof manifest.description !== "string" || manifest.description.trim().length < 10 || manifest.description.length > 500) errors.push("description must contain 10–500 characters");
  if (manifest.entrypoint !== "game.js") errors.push('entrypoint must be "game.js"');
  if (!Array.isArray(manifest.instructions) || manifest.instructions.length < 1 || manifest.instructions.length > 12 || manifest.instructions.some(item => typeof item !== "string" || item.trim().length < 2 || item.length > 240)) errors.push("instructions must contain 1–12 short strings");
  if (manifest.quest_id !== undefined && (typeof manifest.quest_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(manifest.quest_id))) errors.push("quest_id must be a UUID when present");
  const allowed = new Set(["schema_version", "sdk_version", "quest_id", "id", "title", "description", "entrypoint", "instructions"]);
  for (const key of Object.keys(manifest)) if (!allowed.has(key)) errors.push(`unsupported manifest property: ${key}`);
  return errors;
}

export function validateGameSource(source) {
  return forbiddenPatterns.filter(pattern => pattern.test(source)).map(pattern => `game.js uses a prohibited browser capability (${pattern})`);
}

async function walkFiles(directory, prefix = "") {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw new Error(`symbolic links are not allowed: ${rel}`);
    if (entry.isDirectory()) files.push(...await walkFiles(path, rel));
    else if (entry.isFile()) files.push({ path, relativePath: rel, size: info.size });
    else throw new Error(`unsupported filesystem entry: ${rel}`);
  }
  return files;
}

export async function validateGameDirectory(directory) {
  const errors = [];
  const gameId = basename(directory);
  if (!slugPattern.test(gameId)) return [`invalid game directory name: ${gameId}`];
  let files;
  try { files = await walkFiles(directory); } catch (error) { return [error.message]; }
  const allowedPath = /^(?:manifest\.json|game\.js|README\.md|assets\/[a-zA-Z0-9][a-zA-Z0-9._-]{0,100})$/;
  for (const file of files) if (!allowedPath.test(file.relativePath)) errors.push(`unsupported package path: ${file.relativePath}`);
  if (files.length > 24) errors.push("a game package may contain at most 24 files");
  if (files.reduce((sum, file) => sum + file.size, 0) > 1_500_000) errors.push("the complete game package must be 1.5 MB or smaller");
  for (const file of files) if (file.size > 500_000) errors.push(`${file.relativePath} exceeds the 500 KB per-file limit`);
  const manifestFile = files.find(file => file.relativePath === "manifest.json");
  const gameFile = files.find(file => file.relativePath === "game.js");
  if (!manifestFile) errors.push("manifest.json is required");
  if (!gameFile) errors.push("game.js is required");
  if (manifestFile) {
    try {
      const manifest = JSON.parse(await readFile(manifestFile.path, "utf8"));
      errors.push(...validateManifest(manifest, gameId));
    } catch { errors.push("manifest.json must contain valid JSON"); }
  }
  if (gameFile) errors.push(...validateGameSource(await readFile(gameFile.path, "utf8")));
  return errors;
}

async function main() {
  let directories;
  if (process.argv.includes("--changed-only")) {
    const changed = execFileSync("git", ["diff", "--name-only", "origin/main...HEAD"], { encoding: "utf8" }).trim().split("\n").filter(Boolean);
    const ids = new Set(changed.map(path => {
      const match = path.match(/^web\/minigames\/games\/([^/]+)\//);
      return match?.[1] ?? null;
    }).filter(Boolean));
    directories = [...ids].map(id => resolve(gamesRoot, id));
  } else {
    directories = (await readdir(gamesRoot, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => join(gamesRoot, entry.name));
  }
  if (!directories.length) throw new Error("No mini-game packages were found to validate.");
  let failed = false;
  for (const directory of directories) {
    const errors = await validateGameDirectory(directory);
    const id = basename(directory);
    if (errors.length) {
      failed = true;
      for (const error of errors) console.error(`::error file=web/minigames/games/${id}::${error}`);
    } else console.log(`Validated mini-game package: ${id}`);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
