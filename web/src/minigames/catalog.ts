import type { MiniGameManifest } from "./quest-contributions";

export type PublishedQuestMiniGame = {
  manifest: MiniGameManifest;
  source: string;
};

const manifests = import.meta.glob<MiniGameManifest>(
  "../../minigames/games/*/manifest.json",
  { eager: true, import: "default" },
);
const sources = import.meta.glob<string>(
  "../../minigames/games/*/game.js",
  { eager: true, query: "?raw", import: "default" },
);

/** Only packages committed to the deployed app and explicitly bound to this Quest appear here. */
export function listPublishedQuestMiniGames(questId: string): PublishedQuestMiniGame[] {
  return Object.entries(manifests).flatMap(([manifestPath, manifest]) => {
    if (manifest.quest_id !== questId) return [];
    const source = sources[manifestPath.replace(/manifest\.json$/, "game.js")];
    return typeof source === "string" ? [{ manifest, source }] : [];
  }).sort((a, b) => a.manifest.title.localeCompare(b.manifest.title));
}
