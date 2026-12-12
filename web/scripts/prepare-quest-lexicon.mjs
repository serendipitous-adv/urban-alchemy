import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SOURCE_REVISION = "c07b767";
export const SOURCE_SHA256 = "c1a2e960a6e36bb8f5902f3d9b49fa556af1ac6f1be068b1aad03882ba67cacf";
export const SOURCE_URL = `https://huggingface.co/datasets/linguabase/linguabase/resolve/${SOURCE_REVISION}/vocabulary/vocabulary.core.tsv.gz`;

export function normalizeEntry(value) {
  return String(value ?? "").toLocaleLowerCase("en-US").normalize("NFKD")
    .replace(/[’']/g, "")
    .replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

export function buildWordList(tsv, minimumEntries = 100000) {
  const rows = tsv.split(/\\r?\\n/);
  const header = (rows.shift() ?? "").split("\\t");
  const wordColumn = header.indexOf("word");
  if (wordColumn < 0) throw new Error("The pinned vocabulary file has no word column.");
  const words = new Set();
  for (const row of rows) {
    if (!row) continue;
    const fields = row.split("\\t");
    const word = normalizeEntry(fields[wordColumn]);
    if (!word) continue;
    words.add(word);
    for (const token of word.split(" ")) if (token.length > 1) words.add(token);
  }
  if (words.size < minimumEntries) throw new Error(`Expected at least ${minimumEntries} lexical entries; received ${words.size}.`);
  return [...words].sort();
}

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const webRoot = resolve(here, "..");
  const output = resolve(webRoot, "public/data/quest-english-core.txt.gz");
  const metadata = resolve(webRoot, "public/data/quest-english-core.json");
  try {
    const existing = JSON.parse(await readFile(metadata, "utf8"));
    await readFile(output);
    if (existing.sourceSha256 === SOURCE_SHA256 && existing.wordCount >= 100000) {
      process.stdout.write(`Quest vocabulary already prepared (${existing.wordCount.toLocaleString()} entries).\\n`);
      return;
    }
  } catch { /* Build the pinned local asset below. */ }

  process.stdout.write("Downloading the pinned CC0 English core vocabulary…\\n");
  const response = await fetch(SOURCE_URL, { headers: { "user-agent": "UrbanAlchemy-QuestLexicon/1.0" } });
  if (!response.ok) throw new Error(`Vocabulary download failed: HTTP ${response.status}`);
  const compressed = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha256").update(compressed).digest("hex");
  if (digest !== SOURCE_SHA256) throw new Error(`Vocabulary checksum mismatch: ${digest}`);
  const tsv = gunzipSync(compressed).toString("utf8");
  const words = buildWordList(tsv);
  const payload = gzipSync(Buffer.from(words.join("\\n") + "\\n"), { level: 9, mtime: 0 });
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, payload);
  await writeFile(metadata, JSON.stringify({
    source: "Linguabase vocabulary.core",
    sourceRevision: SOURCE_REVISION,
    sourceSha256: SOURCE_SHA256,
    license: "CC0-1.0 public-domain dedication; no attribution required",
    wordCount: words.length,
    generatedAtBuild: true
  }, null, 2) + "\\n");
  process.stdout.write(`Prepared ${words.length.toLocaleString()} English lexical entries.\\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
