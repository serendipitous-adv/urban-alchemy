import type { MiniGameManifest } from "./quest-contributions";

export type PublishedQuestMiniGame = {
  manifest: MiniGameManifest;
  source: string;
  coverUrl?: string;
};

const manifests = import.meta.glob<MiniGameManifest>(
  "../../minigames/games/*/manifest.json",
  { eager: true, import: "default" },
);
const sources = import.meta.glob<string>(
  "../../minigames/games/*/game.js",
  { eager: true, query: "?raw", import: "default" },
);
const covers = import.meta.glob<string>(
  "../../minigames/games/*/assets/cover.svg",
  { eager: true, query: "?url", import: "default" },
);

/** Only packages committed to the deployed app and explicitly bound to this Quest appear here. */
export function listPublishedQuestMiniGames(questId: string): PublishedQuestMiniGame[] {
  return Object.entries(manifests).flatMap(([manifestPath, manifest]) => {
    if (manifest.quest_id !== questId) return [];
    const source = sources[manifestPath.replace(/manifest\\.json$/, "game.js")];
    const coverPath = manifestPath.replace(/manifest\\.json$/, "assets/cover.svg");
    const coverUrl = covers[coverPath];
    return typeof source === "string" ? [{ manifest, source, ...(coverUrl ? { coverUrl } : {}) }] : [];
  }).sort((a, b) => a.manifest.title.localeCompare(b.manifest.title));
}
