import { mountMiniGameSandbox } from "./sandbox";
import bloomcraftSource from "../../minigames/games/bloomcraft/game.js?raw";
import { requireSupabase } from "../lib/supabase";
import { listBloomcraftCanvases, loadBloomcraftSession, publishBloomcraftCanvas, saveBloomcraftSession } from "./bloomcraft-community";
import { listPublishedQuestMiniGames } from "./catalog";
import {
  buildMiniGameSubmission,
  listQuestMiniGameSubmissions,
  reviewQuestMiniGameSubmission,
  submitMiniGameForReview,
  type QuestMiniGameSubmission,
} from "./quest-contributions";

let activeQuestId = "";
let submissions: QuestMiniGameSubmission[] = [];
let loading = false;
let loadError = "";
let submitting = false;
let canSubmit = false;
let previewCleanup: (() => void) | null = null;
let activePreviewOverlay: HTMLElement | null = null;
let activePreviewButton: HTMLButtonElement | null = null;
let activePublishedCleanup: (() => void) | null = null;
let activePlayOverlay: HTMLElement | null = null;

const escapeHtml = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[character]!));

export async function loadQuestMiniGameContributions(questId: string): Promise<void> {
  activeQuestId = questId;
  loading = true;
  loadError = "";
  try {
    const [items, userResult] = await Promise.all([
      listQuestMiniGameSubmissions(questId),
      requireSupabase().auth.getUser(),
    ]);
    submissions = items;
    const user = userResult.data.user;
    canSubmit = Boolean(user && !user.is_anonymous && user.email_confirmed_at);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Mini-game contributions could not be loaded.";
  } finally {
    loading = false;
  }
}

function statusLabel(status: QuestMiniGameSubmission["status"]): string {
  return ({
    submitting: "SUBMITTING",
    submitted: "AWAITING CREATOR REVIEW",
    changes_requested: "CHANGES REQUESTED",
    creator_approved: "CREATOR APPROVED",
    declined: "DECLINED",
    merged: "PUBLISHED",
    failed: "SUBMISSION FAILED",
    archived: "ARCHIVED",
  })[status];
}

function renderSubmission(item: QuestMiniGameSubmission, own: boolean): string {
  const published = listPublishedQuestMiniGames(item.quest_id).some(game => game.manifest.id === item.game_slug);
  const link = item.github_pr_url
    ? `<a class="quest-minigame-link" href="${escapeHtml(item.github_pr_url)}" target="_blank" rel="noopener noreferrer">VIEW CONTRIBUTION ↗</a>`
    : "";
  const approval = item.status === "creator_approved"
    ? `<p class="quest-minigame-review-note">Approved commit: <code>${escapeHtml((item.approved_head_sha ?? ""))}</code></p>`
    : "";
  const note = item.review_note
    ? `<p class="quest-minigame-review-note">${escapeHtml(item.review_note)}</p>`
    : "";
  const review = own && !published && ["submitted", "changes_requested", "creator_approved"].includes(item.status)
    ? `<div class="quest-minigame-review-actions">
        <button type="button" class="quest-approve" data-quest-minigame-review="approved" data-submission-id="${item.id}">APPROVE</button>
        <button type="button" class="quest-secondary" data-quest-minigame-review="changes_requested" data-submission-id="${item.id}">REQUEST CHANGES</button>
        <button type="button" class="quest-text-button" data-quest-minigame-review="declined" data-submission-id="${item.id}">DECLINE</button>
      </div>`
    : "";
  return `<article class="quest-minigame-submission">
    <div class="quest-minigame-submission-head"><div><h4>${escapeHtml(item.game_title)}</h4><p>${escapeHtml(item.game_description)}</p></div><span class="quest-minigame-status" data-status="${published ? "merged" : item.status}">${published ? "PUBLISHED" : statusLabel(item.status)}</span></div>
    <div class="quest-minigame-submission-meta">${item.github_pr_number ? `<span>PR #${item.github_pr_number}</span>` : ""}</div>
    ${link}${approval}${note}${review}
  </article>`;
}

export function renderQuestMiniGameContributions(questId: string, isCreator: boolean, userId: string): string {
  if (activeQuestId !== questId && !loading) void loadQuestMiniGameContributions(questId);
  const ownItems = submissions.filter(item => item.quest_id === questId);
  const publishedGames = listPublishedQuestMiniGames(questId);
  const list = ownItems.length
    ? ownItems.map(item => renderSubmission(item, isCreator)).join("")
    : '<p class="quest-muted">No mini-game contributions yet.</p>';
  const starter = `window.UA_MINIGAME.register({
  mount(root, api) {
    const heading = document.createElement("h2");
    heading.textContent = "My first game";
    const message = document.createElement("p");
    message.textContent = "Make something small and playful.";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Play";
    button.addEventListener("click", () => {
      message.textContent = "You made it work!";
      api.emit("game_progress", { action: "play" });
    });
    root.append(heading, message, button);
    api.emit("game_started", {});
  }
});`;
  const publishedMarkup = publishedGames.length ? `<div class="quest-minigame-published-list">${publishedGames.map(game => {
    const cover = game.coverUrl
      ? `<img class="quest-minigame-cover" src="${escapeHtml(game.coverUrl)}" alt="" loading="lazy">`
      : '<div class="quest-minigame-cover quest-minigame-cover-fallback" aria-hidden="true">✳</div>';
    return `<article class="quest-minigame-published-game" data-published-game="${escapeHtml(game.manifest.id)}">
      <button type="button" class="quest-minigame-launch" data-quest-minigame-play="${escapeHtml(game.manifest.id)}" aria-label="Play ${escapeHtml(game.manifest.title)}">
        ${cover}
        <span class="quest-minigame-launch-copy"><strong>${escapeHtml(game.manifest.title)}</strong><small>${escapeHtml(game.manifest.description)}</small><em>OPEN GAME ↗</em></span>
      </button>
    </article>`;
  }).join("")}</div>` : '<p class="quest-muted">No published games for this Quest yet. Approved contributions appear here after maintainer publication.</p>';
  const form = userId && canSubmit ? `<details class="quest-minigame-editor">
    <summary><span>+</span><strong>MAKE A MINI-GAME</strong><small>Write a small game for this Quest</small></summary>
    <form id="quest-minigame-submit-form" data-quest-minigame-quest="${questId}">
      <label>GAME TITLE<input name="title" required minlength="2" maxlength="80" placeholder="A little game"></label>
      <label>WHAT IS IT ABOUT?<textarea name="description" required minlength="10" maxlength="500" rows="2" placeholder="Describe the game in a sentence."></textarea></label>
      <label>HOW DO YOU PLAY?<textarea name="instructions" required rows="2" placeholder="One instruction per line">Press Play to begin.</textarea></label>
      <label>GAME CODE <span class="quest-minigame-label-note">JavaScript · runs in a restricted preview sandbox</span><textarea name="source" class="quest-minigame-code" required spellcheck="false" autocapitalize="off" autocomplete="off">${escapeHtml(starter)}</textarea></label>
      <div class="quest-minigame-preview-tools"><button type="button" class="quest-secondary" data-quest-minigame-load-bloomcraft>LOAD BLOOMCRAFT DEMO</button><button type="button" class="quest-secondary" data-quest-minigame-preview>PREVIEW GAME</button><iframe class="quest-minigame-preview-frame" data-quest-minigame-frame title="Mini-game preview" hidden></iframe></div>
      <p class="quest-minigame-help">Keep it self-contained. No external libraries, network requests, or account access. Your contribution will be reviewed before it can be published.</p>
      <button class="quest-primary" type="submit" ${submitting ? "disabled" : ""}>SUBMIT FOR REVIEW ↗</button>
    </form>
  </details>` : '<p class="quest-muted">Sign in with a verified email to submit a mini-game contribution.</p>';
  return `<section class="quest-minigame-console">
    <div class="quest-minigame-console-head"><div><span class="quest-config-heading">COMMUNITY CREATIONS</span><h3>Mini-games</h3><p>Small games made by players for this Quest.</p></div></div>
    ${publishedMarkup}
    ${loading ? '<p class="quest-muted">Loading contributions…</p>' : loadError ? `<p class="quest-error">${escapeHtml(loadError)}</p>` : list}
    ${form}
  </section>`;
}

export function loadBloomcraftDemo(target: HTMLElement): void {
  const form = target.closest<HTMLFormElement>("#quest-minigame-submit-form");
  if (!form) return;
  const title = form.querySelector<HTMLInputElement>('input[name="title"]');
  const description = form.querySelector<HTMLTextAreaElement>('textarea[name="description"]');
  const instructions = form.querySelector<HTMLTextAreaElement>('textarea[name="instructions"]');
  const source = form.querySelector<HTMLTextAreaElement>('textarea[name="source"]');
  if (!title || !description || !instructions || !source) return;
  title.value = "Bloomcraft";
  description.value = "An immersive botanical art-and-puzzle studio. Assemble intricate floral compositions, then bring every piece to life with expressive materials.";
  instructions.value = "Choose a botanical artwork from your studio.\nExplore its intricate regions like a thousand-piece puzzle.\nApply watercolor, chalk, pastel, ink, gradients and more.\nYour works in progress are saved in your visual gallery.";
  source.value = bloomcraftSource;
  target.textContent = "BLOOMCRAFT LOADED";
}

export function previewQuestMiniGame(target: HTMLElement): void {
  if (activePreviewOverlay) {
    closeQuestMiniGamePreview();
    return;
  }
  const form = target.closest<HTMLFormElement>("#quest-minigame-submit-form");
  const source = form?.querySelector<HTMLTextAreaElement>('textarea[name="source"]');
  if (!source) return;
  const overlay = document.createElement("section");
  overlay.className = "quest-minigame-play-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Mini-game preview");
  overlay.innerHTML = `<header class="quest-minigame-play-header"><button type="button" data-quest-minigame-preview-close aria-label="Close preview">← EDITOR</button><strong>GAME PREVIEW</strong><span>CREATOR TEST</span></header><iframe class="quest-minigame-play-frame" title="Mini-game preview"></iframe>`;
  document.body.append(overlay);
  activePreviewOverlay = overlay;
  activePreviewButton = target as HTMLButtonElement;
  activePreviewButton.textContent = "CLOSE PREVIEW";
  overlay.querySelector<HTMLButtonElement>("[data-quest-minigame-preview-close]")?.addEventListener("click", closeQuestMiniGamePreview);
  const iframe = overlay.querySelector<HTMLIFrameElement>("iframe");
  if (!iframe) throw new Error("The preview surface could not be created.");
  previewCleanup = mountMiniGameSandbox(iframe, source.value, {
    onRequest: async (name, payload) => {
      if (name === "bloomcraft_list") return await listBloomcraftCanvases();
      if (name === "bloomcraft_load") {
        const canvasId = String(payload.canvasId ?? "");
        const canvas = (await listBloomcraftCanvases()).find(item => item.id === canvasId);
        if (!canvas) throw new Error("This canvas is no longer available.");
        return { canvas, session: await loadBloomcraftSession(canvasId) };
      }
      if (name === "bloomcraft_publish") {
        const file = payload.file;
        if (!(file instanceof File) || file.size > 18 * 1024 * 1024) throw new Error("Choose an image smaller than 18 MB.");
        return await publishBloomcraftCanvas(file, String(payload.title ?? file.name), Number(payload.width), Number(payload.height));
      }
      if (name === "bloomcraft_save") {
        const fills = payload.fills;
        if (!fills || typeof fills !== "object" || Array.isArray(fills) || Object.keys(fills).length > 20000) throw new Error("Invalid canvas progress.");
        await saveBloomcraftSession({ canvasId: String(payload.canvasId ?? ""), complexity: Number(payload.complexity), regionCount: Number(payload.regionCount), paletteCount: Number(payload.paletteCount), fills: fills as Record<string, number> });
        return { saved: true };
      }
      throw new Error("Unsupported preview game request.");
    },
    onError: message => {
      const frame = overlay.querySelector<HTMLElement>(".quest-minigame-play-frame");
      if (frame) frame.dataset.gameError = message;
    },
  });
  overlay.querySelector<HTMLButtonElement>("[data-quest-minigame-preview-close]")?.focus();
}

export function closeQuestMiniGamePreview(): void {
  previewCleanup?.();
  previewCleanup = null;
  activePreviewOverlay?.remove();
  activePreviewOverlay = null;
  if (activePreviewButton?.isConnected) activePreviewButton.textContent = "PREVIEW GAME";
  activePreviewButton = null;
}

function readSavedGameState(gameId: string): unknown {
  try {
    const raw = window.localStorage.getItem("ua-minigame-state:" + gameId);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveGameState(gameId: string, state: unknown): void {
  try {
    const encoded = JSON.stringify(state);
    if (encoded.length <= 18000) window.localStorage.setItem("ua-minigame-state:" + gameId, encoded);
  } catch {
    // The game remains playable if local persistence is unavailable.
  }
}

export function playPublishedQuestMiniGame(target: HTMLElement): void {
  const gameId = target.dataset.questMinigamePlay;
  if (!gameId) return;
  const game = listPublishedQuestMiniGames(activeQuestId).find(item => item.manifest.id === gameId);
  if (!game) throw new Error("This published mini-game is not available in the current build.");
  closePublishedQuestMiniGame();
  const overlay = document.createElement("section");
  overlay.className = "quest-minigame-play-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", game.manifest.title);
  overlay.innerHTML = `<header class="quest-minigame-play-header"><button type="button" data-quest-minigame-close aria-label="Close game">← QUEST</button><strong>${escapeHtml(game.manifest.title)}</strong><span>PLAY SPACE</span></header><iframe class="quest-minigame-play-frame" title="${escapeHtml(game.manifest.title)}"></iframe>`;
  document.body.append(overlay);
  activePlayOverlay = overlay;
  overlay.querySelector<HTMLButtonElement>("[data-quest-minigame-close]")?.addEventListener("click", closePublishedQuestMiniGame);
  const iframe = overlay.querySelector<HTMLIFrameElement>("iframe");
  if (!iframe) throw new Error("The game surface could not be created.");
  activePublishedCleanup = mountMiniGameSandbox(iframe, game.source, {
    initialState: readSavedGameState(gameId),
    onRequest: async (name, payload) => {
      if (gameId !== "bloomcraft") throw new Error("This game does not have community storage enabled.");
      if (name === "bloomcraft_list") return await listBloomcraftCanvases();
      if (name === "bloomcraft_load") {
        const canvasId = String(payload.canvasId ?? "");
        const canvas = (await listBloomcraftCanvases()).find(item => item.id === canvasId);
        if (!canvas) throw new Error("This canvas is no longer available.");
        return { canvas, session: await loadBloomcraftSession(canvasId) };
      }
      if (name === "bloomcraft_publish") {
        const file = payload.file;
        if (!(file instanceof File) || file.size > 18 * 1024 * 1024) throw new Error("Choose an image smaller than 18 MB.");
        return await publishBloomcraftCanvas(file, String(payload.title ?? file.name), Number(payload.width), Number(payload.height));
      }
      if (name === "bloomcraft_save") {
        const fills = payload.fills;
        if (!fills || typeof fills !== "object" || Array.isArray(fills) || Object.keys(fills).length > 20000) throw new Error("Invalid canvas progress.");
        await saveBloomcraftSession({ canvasId: String(payload.canvasId ?? ""), complexity: Number(payload.complexity), regionCount: Number(payload.regionCount), paletteCount: Number(payload.paletteCount), fills: fills as Record<string, number> });
        return { saved: true };
      }
      throw new Error("Unsupported Bloomcraft request.");
    },
    onEvent: event => {
      if (event.name === "game_progress" && Object.prototype.hasOwnProperty.call(event.payload, "state")) {
        saveGameState(gameId, event.payload.state);
      }
    },
    onError: message => {
      const frame = overlay.querySelector<HTMLElement>(".quest-minigame-play-frame");
      if (frame) frame.dataset.gameError = message;
    },
  });
  overlay.querySelector<HTMLButtonElement>("[data-quest-minigame-close]")?.focus();
}

export function closePublishedQuestMiniGame(): void {
  activePublishedCleanup?.();
  activePublishedCleanup = null;
  activePlayOverlay?.remove();
  activePlayOverlay = null;
}

export function cleanupQuestMiniGamePreview(): void {
  closeQuestMiniGamePreview();
  closePublishedQuestMiniGame();
}

export async function handleQuestMiniGameReview(target: HTMLElement): Promise<void> {
  const id = target.dataset.submissionId;
  const decision = target.dataset.questMinigameReview as "approved" | "changes_requested" | "declined" | undefined;
  if (!id || !decision) return;
  let note = "";
  if (decision !== "approved") {
    const prompt = decision === "declined" ? "Optional reason for declining:" : "What should the contributor change?";
    note = window.prompt(prompt) ?? "";
    if (decision === "changes_requested" && !note.trim()) throw new Error("Add a short note explaining the requested changes.");
  }
  target.setAttribute("aria-busy", "true");
  await reviewQuestMiniGameSubmission(id, decision, note);
  await loadQuestMiniGameContributions(activeQuestId);
}

export async function submitQuestMiniGameForm(form: HTMLFormElement): Promise<void> {
  if (submitting) throw new Error("A mini-game submission is already in progress.");
  submitting = true;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const original = button?.textContent ?? "SUBMIT FOR REVIEW ↗";
  if (button) { button.disabled = true; button.textContent = "SUBMITTING…"; }
  try {
    const values = new FormData(form);
    const instructions = String(values.get("instructions") ?? "").split("\n").map(line => line.trim()).filter(Boolean);
    const payload = buildMiniGameSubmission(
      form.dataset.questMinigameQuest ?? "",
      String(values.get("title") ?? ""),
      String(values.get("description") ?? ""),
      instructions,
      String(values.get("source") ?? ""),
    );
    await submitMiniGameForReview(payload);
    await loadQuestMiniGameContributions(payload.quest_id);
  } finally {
    submitting = false;
    if (button) { button.disabled = false; button.textContent = original; }
  }
}
