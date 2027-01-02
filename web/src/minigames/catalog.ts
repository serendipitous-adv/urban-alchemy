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

/** All packages included in this deployment, independent of their original Quest. */
export function listPublishedMiniGames(): PublishedQuestMiniGame[] {
  return Object.entries(manifests).flatMap(([manifestPath, manifest]) => {
    const source = sources[manifestPath.slice(0, -"manifest.json".length) + "game.js"];
    const coverPath = manifestPath.slice(0, -"manifest.json".length) + "assets/cover.svg";
    const coverUrl = covers[coverPath];
    return typeof source === "string" ? [{ manifest, source, ...(coverUrl ? { coverUrl } : {}) }] : [];
  }).sort((a, b) => a.manifest.title.localeCompare(b.manifest.title));
}

/** Compatibility filter for existing Quest pages while placements are migrated. */
export function listPublishedQuestMiniGames(questId: string): PublishedQuestMiniGame[] {
  return listPublishedMiniGames().filter(game => game.manifest.quest_id === questId);
}
