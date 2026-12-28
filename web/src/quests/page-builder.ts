import { requireSupabase } from "../lib/supabase";
import type { Json } from "../lib/database.types";
import { uploadPlayerAsset, getPlayerAssetUrl, preparePlayerImage } from "../services/playerProfiles";
import { renderQuestPartyLobby } from "./party-lobby";
import { loadQuestExperiences, renderQuestExperiences } from "./quest-experiences";
import { loadQuestMiniGameContributions, renderQuestMiniGameContributions } from "../minigames/quest-contribution-ui";

type QuestStatus = "draft" | "published" | "archived";
type SuggestionStatus = "pending" | "approved" | "rejected";
type QuestModuleKey = "purpose" | "participation" | "parties" | "experiences" | "contributions";
type QuestModuleConfig = Record<QuestModuleKey, { intro: string; settings: Record<string, string | number | boolean> }>;
type QuestPage = {
  id: string; creator_id: string; title: string; description: string; banner_path?: string | null;
  status: QuestStatus; module_config: QuestModuleConfig; version: number;
  created_at: string; updated_at: string; published_at: string | null;
};
type QuestCreator = { id: string; display_name: string | null; handle: string | null; avatar_path: string | null };
type SideQuestSuggestion = {
  id: string; quest_id: string; submitted_by: string; name: string; description: string; body?: string;
  status: SuggestionStatus; created_at: string;
};
const MODULES: { key: QuestModuleKey; number: string; title: string; description: string }[] = [
  { key: "purpose", number: "01", title: "The purpose", description: "The shared idea and foundational goal." },
  { key: "participation", number: "02", title: "Ways to participate", description: "Ways players can take part in this Quest." },
  { key: "parties", number: "03", title: "Find a party", description: "Independent groups forming around this Quest." },
  { key: "experiences", number: "04", title: "Parties and experiences", description: "Stories and records from each group's attempt." },
  { key: "contributions", number: "05", title: "Community contributions", description: "Suggestions and proposed improvements." }
];
function defaultConfig(): QuestModuleConfig {
  return {
    purpose: { intro: "Why this shared purpose matters.", settings: {} },
    participation: { intro: "Describe the different ways players can contribute to this shared purpose.", settings: {} },
    parties: { intro: "Reserve a place in a group. Each party makes its own plans after forming.", settings: { minimumPlayers: 3, maximumPlayers: 3 } },
    experiences: { intro: "Each party can share what happened, what it made, and what it learned.", settings: { allowStories: true, allowPhotos: true } },
    contributions: { intro: "Help this Quest grow by suggesting improvements.", settings: { allowSuggestions: true } }
  };
}
let pages: QuestPage[] = [];
let questCreators = new Map<string, QuestCreator>();
let activeQuest: QuestPage | null = null;
let suggestions: SideQuestSuggestion[] = [];
let selectedSideQuestIds = new Set<string>();
let editingSideQuestId = "";
let currentUserId = "";
let questSessionGeneration = 0;
let loading = false;
let editing = false;
let preview = false;
let errorMessage = "";
let loaded = false;
let savingQuestPage = false;
let questSaveStatus = "Quest save diagnostics v1 · Ready";
let questSaveStartedAt = 0;
function updateQuestSaveStatus(message: string, form?: HTMLFormElement): void {
  questSaveStatus = message;
  const statuses = new Set<HTMLElement>();
  form?.querySelectorAll<HTMLElement>("[data-quest-save-status]").forEach(node => statuses.add(node));
  document.querySelectorAll<HTMLElement>("[data-quest-save-status]").forEach(node => statuses.add(node));
  for (const status of statuses) {
    status.textContent = message;
    status.dataset.questSaveState = message.startsWith("Database confirmed save") ? "saved"
      : message.startsWith("Save failed") ? "failed"
      : message.startsWith("Save started") || message.startsWith("Checking") || message.startsWith("Sign-in")
        || message.startsWith("Uploading") || message.startsWith("Database write") ? "saving" : "idle";
  }
  console.info("[Urban Alchemy Quest save]", message);
}
function questSaveElapsed(): string {
  return questSaveStartedAt ? `${Date.now() - questSaveStartedAt} ms` : "—";
}
function esc(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
}

function renderExpandableCopy(value: string, className: string): string {
  const safe = esc(value);
  if (value.trim().length <= 110) return `<p class="${className}">${safe}</p>`;
  return `<details class="quest-expandable-copy ${className}"><summary><span>${safe}</span></summary></details>`;
}

// Derive a restrained visual palette from the creator-selected Quest banner.
// The image is sampled client-side; no palette settings or database fields are added.
function applyQuestBannerPalette(image: HTMLImageElement): void {
  if (image.dataset.questThemeApplied === "true" || !image.complete || !image.naturalWidth) return;
  const target = image.closest<HTMLElement>(".quest-page, .quest-card");
  if (!target) return;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 24; canvas.height = 24;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let red = 0, green = 0, blue = 0, weight = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], alpha = pixels[i + 3] / 255;
      const high = Math.max(r, g, b), low = Math.min(r, g, b);
      const saturation = high === 0 ? 0 : (high - low) / high;
      const luminance = (r * 0.2126 + g * 0.7152 + b * 0.0722);
      if (alpha < 0.5 || luminance < 20 || luminance > 246) continue;
      const sampleWeight = alpha * (0.35 + saturation);
      red += r * sampleWeight; green += g * sampleWeight; blue += b * sampleWeight; weight += sampleWeight;
    }
    if (!weight) return;
    const r = red / weight / 255, g = green / weight / 255, b = blue / weight / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
    let hue = 0;
    if (delta) {
      if (max === r) hue = 60 * (((g - b) / delta) % 6);
      else if (max === g) hue = 60 * ((b - r) / delta + 2);
      else hue = 60 * ((r - g) / delta + 4);
    }
    if (hue < 0) hue += 360;
    const saturation = Math.max(34, Math.min(66, (max === 0 ? 0 : delta / max) * 100));
    const accent = `hsl(${Math.round(hue)} ${Math.round(saturation)}% 54%)`;
    const companion = `hsl(${Math.round((hue + 22) % 360)} ${Math.round(saturation * 0.82)}% 48%)`;
    const glow = `hsla(${Math.round(hue)} ${Math.round(saturation)}% 48% / .19)`;
    const glass = `hsla(${Math.round(hue)} ${Math.round(saturation * 0.62)}% 25% / .22)`;
    target.style.setProperty("--quest-theme-accent", accent);
    target.style.setProperty("--quest-theme-companion", companion);
    target.style.setProperty("--quest-theme-glow", glow);
    target.style.setProperty("--quest-theme-glass", glass);
    target.style.setProperty("--quest-theme-border", `hsla(${Math.round(hue)} ${Math.round(saturation)}% 64% / .52)`);
    image.dataset.questThemeApplied = "true";
  } catch {
    // If the image host does not permit canvas sampling, retain the standard Lobby palette.
  }
}
if (typeof document !== "undefined") {
  document.addEventListener("load", event => {
    const image = event.target;
    if (image instanceof HTMLImageElement && image.matches("[data-quest-theme-image]")) applyQuestBannerPalette(image);
  }, true);
}
function normalizeConfig(value: unknown): QuestModuleConfig {
  const defaults = defaultConfig();
  if (!value || typeof value !== "object") return defaults;
  const source = value as Partial<QuestModuleConfig>;
  for (const module of MODULES) {
    const candidate = source[module.key];
    if (candidate && typeof candidate === "object") {
      defaults[module.key] = {
        intro: typeof candidate.intro === "string" && !(module.key === "participation" && candidate.intro === "Suggest an optional way to take part. The creator decides what becomes an available side quest.") ? candidate.intro : defaults[module.key].intro,
        settings: { ...defaults[module.key].settings, ...(candidate.settings ?? {}) }
      };
    }
  }
  return defaults;
}
function client() { return requireSupabase(); }
function withQuestTimeout<T>(request: PromiseLike<T>, message: string, milliseconds = 20000): Promise<T> {
  let timer = 0;
  return Promise.race([
    Promise.resolve(request),
    new Promise<T>((_, reject) => { timer = window.setTimeout(() => reject(new Error(message)), milliseconds); })
  ]).finally(() => window.clearTimeout(timer));
}
export async function loadQuestPages(): Promise<void> {
  const generation = questSessionGeneration;
  loading = true; errorMessage = "";
  try {
    const supabase = client();
    const [{ data: userData }, { data, error }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("ua_quest_pages").select("*").order("updated_at", { ascending: false })
    ]);
    if (error) throw error;
    if (generation !== questSessionGeneration) return;
    const nextUserId = userData.user?.id ?? "";
    const nextPages = (data ?? []).map(row => ({ ...row, module_config: normalizeConfig(row.module_config) })) as QuestPage[];
    const creatorIds = [...new Set(nextPages.map(page => page.creator_id).filter(Boolean))];
    let nextCreators = new Map<string, QuestCreator>();
    if (creatorIds.length) {
      const { data: profiles, error: profilesError } = await supabase.from("profiles")
        .select("id,display_name,handle,avatar_path").in("id", creatorIds);
      if (generation !== questSessionGeneration) return;
      if (profilesError) {
        console.warn("Quest creator profiles could not be loaded:", profilesError);
      } else {
        nextCreators = new Map((profiles ?? []).map(profile => [profile.id, profile as QuestCreator]));
      }
    }
    if (generation !== questSessionGeneration) return;
    currentUserId = nextUserId;
    pages = nextPages;
    questCreators = nextCreators;
    if (activeQuest) activeQuest = pages.find(page => page.id === activeQuest!.id) ?? null;
    loaded = true;
    if (activeQuest) await Promise.all([loadSideQuestSuggestions(activeQuest.id), loadQuestExperiences(activeQuest.id), loadQuestMiniGameContributions(activeQuest.id)]);
  } catch (error) {
    if (generation !== questSessionGeneration) return;
    errorMessage = error instanceof Error ? error.message : "Quest pages could not be loaded.";
    loaded = true;
  } finally {
    if (generation === questSessionGeneration) {
      loading = false;
      window.dispatchEvent(new Event("ua:quests-loaded"));
    }
  }
}
async function loadSideQuestSuggestions(questId: string): Promise<void> {
  const generation = questSessionGeneration;
  const [{ data, error }, { data: userData }] = await Promise.all([
    client().from("ua_quest_sidequest_suggestions").select("*").eq("quest_id", questId).order("created_at", { ascending: false }),
    client().auth.getUser()
  ]);
  if (error) throw error;
  if (generation !== questSessionGeneration) return;
  const nextUserId = userData.user?.id ?? "";
  let nextSelectedIds = new Set<string>();
  if (nextUserId) {
    const { data: selected, error: selectionError } = await (client() as any).from("ua_player_sidequest_selections")
      .select("sidequest_id").eq("quest_id", questId).eq("player_id", nextUserId);
    if (selectionError) throw selectionError;
    if (generation !== questSessionGeneration) return;
    nextSelectedIds = new Set((selected ?? []).map((row: { sidequest_id: string }) => row.sidequest_id));
  }
  if (generation !== questSessionGeneration) return;
  currentUserId = nextUserId;
  suggestions = (data ?? []) as SideQuestSuggestion[];
  selectedSideQuestIds = nextSelectedIds;
}
export function renderQuestWorkspace(tab: string): string {
  if (!loaded && !loading) void loadQuestPages();
  if (loading) return '<section class="workspace-content panel"><p>Loading Quest pages…</p></section>';
  if (errorMessage && pages.length === 0) return '<section class="workspace-content panel"><p class="quest-error">' + esc(errorMessage) + '</p><button class="quest-secondary" data-quest-action="retry">TRY AGAIN</button></section>';
  if (activeQuest && tab !== "Create") return renderQuestPage(activeQuest);
  if (tab === "Create") return renderBuilder();
  if (tab === "My quests") return renderQuestList(true);
  return renderQuestList(false);
}
function renderQuestList(own: boolean): string {
  const visible = own ? pages.filter(page => page.creator_id === currentUserId) : pages.filter(page => page.status === "published");
  return `<section class="workspace-content panel quest-workspace">
    <div class="quest-workspace-head"><div><div class="content-kicker">QUESTS / ${own ? "YOUR PAGES" : "EXPLORE"}</div><h2>${own ? "Your Quests" : "Explore Quests"}</h2><p class="workspace-lead">${own ? "Edit and manage the Quest pages you created." : "Browse published Quests and open one to see its purpose and ways to take part."}</p></div><button class="quest-primary" data-quest-action="new">CREATE A QUEST +</button></div>
    <div class="quest-search-row"><input id="quest-search" type="search" placeholder="Search Quest pages" aria-label="Search Quest pages"><span>${visible.length} ${visible.length === 1 ? "QUEST" : "QUESTS"}</span></div>
    <div class="quest-card-grid quest-banner-list" id="quest-card-grid">${visible.length ? visible.map(page => {
      const creator = questCreators.get(page.creator_id);
      const creatorName = creator?.display_name?.trim() || (creator?.handle ? `@${creator.handle}` : "Community member");
      const creatorAvatar = creator?.avatar_path
        ? `<img src="${esc(getPlayerAssetUrl(creator.avatar_path))}" alt="" loading="lazy">`
        : `<span aria-hidden="true">◎</span>`;
      return `<article class="quest-card">
        <button type="button" class="quest-card-entry" data-quest-action="open" data-quest-id="${page.id}" aria-label="Enter quest: ${esc(page.title)}">
          ${page.banner_path ? `<img class="quest-card-banner" crossorigin="anonymous" data-quest-theme-image src="${esc(getPlayerAssetUrl(page.banner_path))}" alt="">` : `<span class="quest-card-banner quest-card-banner-empty" aria-hidden="true"></span>`}
          <span class="quest-card-overlay"><span class="quest-card-kicker">${page.status === "published" ? "PUBLISHED QUEST" : "DRAFT"} · VERSION ${page.version}</span><span class="quest-card-title">${esc(page.title)}</span><span class="quest-card-description">${esc(page.description)}</span><span class="quest-card-creator">${creatorAvatar}<span><small>CREATED BY</small><strong>${esc(creatorName)}</strong></span></span><span class="quest-card-enter">ENTER QUEST <span aria-hidden="true">↗</span></span></span>
        </button>
        ${own ? `<div class="quest-card-owner-actions"><button class="quest-secondary" data-quest-action="edit-from-list" data-quest-id="${page.id}">EDIT</button><button class="quest-danger" data-quest-action="delete" data-quest-id="${page.id}">DELETE</button></div>` : ""}
      </article>`;
    }).join("") : `<div class="quest-empty"><strong>${own ? "You haven't created a Quest yet." : "No published Quests yet."}</strong><p>${own ? "Start with an idea. The page comes with its five modules already in place." : "Be the first to create a shared purpose for players to explore."}</p></div>`}</div>
  </section>`;
}
function renderBuilder(): string {
  const page = editing && activeQuest ? activeQuest : null;
  const config = page ? normalizeConfig(page.module_config) : defaultConfig();
  const draftCount = currentUserId ? pages.filter(item => item.creator_id === currentUserId && item.status === "draft").length : 0;
  return `<section class="workspace-content panel quest-workspace">
    <div class="quest-builder-topline"><div class="content-kicker">QUEST PAGE BUILDER / ${page ? "EDIT" : "NEW PAGE"}</div>${draftCount ? `<button type="button" class="quest-draft-alert" data-quest-draft-alert data-tab="My quests" aria-label="Open ${draftCount} saved drafts">◷ ${draftCount} SAVED ${draftCount === 1 ? "DRAFT" : "DRAFTS"} · OPEN ↗</button>` : ""}</div>
    <div class="quest-workspace-head"><div><h2>${page ? "Edit Quest page" : "Create a Quest page"}</h2><p class="workspace-lead">Enter the Quest details and configure its participation options.</p></div><button class="quest-text-button" data-quest-action="cancel-builder">CANCEL</button></div>
    <form id="quest-page-builder-form" class="quest-builder-form" novalidate>
      <input type="hidden" name="id" value="${page?.id ?? ""}">
      <label>QUEST NAME<input name="title" required minlength="2" maxlength="120" value="${esc(page?.title ?? "")}" placeholder="Give your Quest a name"></label>
      <label>THE SHARED IDEA<textarea name="description" required minlength="10" maxlength="3000" rows="4" placeholder="Describe the purpose in your own words. You don't need to list activities or define every detail.">${esc(page?.description ?? "")}</textarea></label>
      <label class="quest-banner-field">BANNER IMAGE
        ${page?.banner_path ? `<img class="quest-builder-banner-preview" src="${esc(getPlayerAssetUrl(page.banner_path))}" alt="Current Quest banner">` : `<span class="quest-banner-placeholder"></span>`}
        <input name="banner" type="file" accept="image/jpeg,image/png,image/webp">
        <small>JPEG, PNG, or WebP · up to 10 MB. A wide landscape image works best.</small>
      </label>
      <div class="quest-config-heading"><span>PAGE MODULES</span><small></small></div>
      ${MODULES.map(module => `<details class="quest-config-module" ${module.key === "purpose" || module.key === "participation" ? "open" : ""}><summary><span>${module.number}</span><strong>${module.title}</strong><small>${module.description}</small></summary><div class="quest-config-body"><label>INTRODUCTION<textarea name="intro_${module.key}" rows="2" maxlength="800">${esc(config[module.key].intro)}</textarea></label>
        ${module.key === "parties" ? `<div class="quest-party-size-settings"><p class="quest-form-note">Set the size of each party. These settings control matchmaking capacity and when a host can start a room.</p><label>MINIMUM PLAYERS TO START<input type="number" name="minimumPlayers" min="1" max="100" step="1" required value="${Number(config.parties.settings.minimumPlayers ?? 3)}"></label><label>MAXIMUM PLAYERS PER PARTY<input type="number" name="maximumPlayers" min="1" max="100" step="1" required value="${Number(config.parties.settings.maximumPlayers ?? 3)}"></label></div>` : ""}
        ${module.key === "experiences" ? `<label class="quest-check"><input type="checkbox" name="allowStories" ${config.experiences.settings.allowStories ? "checked" : ""}> Allow written stories and reflections</label><label class="quest-check"><input type="checkbox" name="allowPhotos" ${config.experiences.settings.allowPhotos ? "checked" : ""}> Allow photo contributions</label>` : ""}
        ${module.key === "contributions" ? `<label class="quest-check"><input type="checkbox" name="allowSuggestions" ${config.contributions.settings.allowSuggestions !== false ? "checked" : ""}> Allow players to suggest changes and ideas</label>` : ""}
      </div></details>`).join("")}
      <div class="quest-builder-actions"><button class="quest-secondary" type="button" data-quest-save data-quest-save-status="${page?.status === "published" ? "published" : "draft"}" value="${page?.status === "published" ? "published" : "draft"}">${page?.status === "published" ? "SAVE CHANGES" : "SAVE DRAFT"}</button><button class="quest-primary" type="button" data-quest-save data-quest-save-status="published" value="published">PUBLISH QUEST PAGE</button></div>
      <p class="quest-form-note">You can publish now and continue developing the page later. No activities, dates, or locations are required.</p>
      <p class="quest-form-note" data-quest-save-status role="status" aria-live="polite">${esc(questSaveStatus)}</p>
    </form>
  </section>`;
}
function renderQuestPage(page: QuestPage): string {
  const config = normalizeConfig(page.module_config);
  const own = page.creator_id === currentUserId;
  const approved = suggestions.filter(item => item.status === "approved");
  const pending = suggestions.filter(item => item.status === "pending");
  const allowSuggestions = config.contributions.settings.allowSuggestions !== false;

  const renderModule = (module: typeof MODULES[number]): string => {
    const moduleConfig = config[module.key];
    let body = renderExpandableCopy(moduleConfig.intro, "quest-module-description");
    if (module.key === "parties") {
      const minimumPlayers = Math.max(1, Math.min(100, Number(moduleConfig.settings.minimumPlayers ?? 3) || 3));
      const maximumPlayers = Math.max(minimumPlayers, Math.min(100, Number(moduleConfig.settings.maximumPlayers ?? 3) || 3));
      body += renderQuestPartyLobby(page.id, page.banner_path ? getPlayerAssetUrl(page.banner_path) : "", page.title, minimumPlayers, maximumPlayers);
    } else if (module.key === "experiences") {
      body += renderQuestExperiences(page, moduleConfig.settings, currentUserId);
    } else if (module.key === "contributions") {
      body += renderQuestMiniGameContributions(page.id, own, currentUserId);
    }
    return `<article class="quest-page-module ${module.key === "parties" ? "quest-page-module-parties" : ""}"><div class="quest-module-number">${module.number}</div><div><h3>${module.title}</h3>${body}</div></article>`;
  };
  const renderSideQuestConsole = (): string => {
    const activeList = approved.map(item => {
      const editForm = own && editingSideQuestId === item.id
        ? `<form id="quest-sidequest-edit-form" class="quest-sidequest-edit-form"><input type="hidden" name="suggestion_id" value="${item.id}"><label>NAME<input name="name" required minlength="2" maxlength="100" value="${esc(item.name)}"></label><label>DESCRIPTION<textarea name="description" rows="3" required minlength="5" maxlength="1200">${esc(item.description)}</textarea></label><div><button class="quest-primary" type="submit">SAVE CHANGES</button><button class="quest-secondary" type="button" data-quest-action="cancel-sidequest-edit">CANCEL</button></div></form>`
        : "";
      const selected = selectedSideQuestIds.has(item.id);
      const selectionControl = currentUserId ? `<button type="button" class="quest-sidequest-toggle ${selected ? "is-selected" : ""}" data-quest-sidequest-toggle data-quest-id="${page.id}" data-sidequest-id="${item.id}" data-selected="${selected}" aria-pressed="${selected}">${selected ? "ADDED TO YOUR QUEST" : "ADD THIS TO YOUR QUEST"}</button>` : "";
      return `<li class="quest-sidequest"><div class="quest-sidequest-row"><div class="quest-sidequest-copy"><h4>${esc(item.name)}</h4><p>${esc(item.description)}</p></div><span class="quest-sidequest-status">AVAILABLE</span></div>${selectionControl}${own ? `<div class="quest-sidequest-owner-actions"><button class="quest-text-button" data-quest-action="edit-sidequest" data-suggestion-id="${item.id}">EDIT</button></div>` : ""}${editForm}</li>`;
    }).join("");
    const suggestionForm = allowSuggestions ? `<section class="quest-sidequest-submit"><div class="quest-sidequest-console-section-head"><strong>SUBMIT A SIDE QUEST</strong></div><form id="quest-sidequest-form" class="quest-suggestion-form"><label>NAME<input name="name" required minlength="2" maxlength="100" placeholder="Side quest name"></label><label>DESCRIPTION<textarea name="description" rows="3" minlength="5" maxlength="1200" required placeholder="What will the player do?"></textarea></label><input type="hidden" name="quest_id" value="${page.id}"><button class="quest-primary" type="submit">SUBMIT SIDE QUEST</button></form></section>` : "";
    const review = own ? `<div class="quest-pending"><div class="quest-sidequest-console-section-head"><strong>PLAYER SUBMITTED · PENDING REVIEW</strong><span>${pending.length} PENDING</span></div>${pending.length ? `<ul class="quest-sidequest-list quest-sidequest-pending-list">${pending.map(item => `<li class="quest-sidequest quest-pending-item"><div class="quest-sidequest-row"><div class="quest-sidequest-copy"><h4>${esc(item.name)}</h4><p>${esc(item.description)}</p></div><span class="quest-sidequest-status is-pending">PENDING</span></div><div class="quest-sidequest-review-actions"><button class="quest-approve" data-quest-review="approved" data-suggestion-id="${item.id}">ADD SIDE QUEST</button><button class="quest-reject" data-quest-review="rejected" data-suggestion-id="${item.id}">REJECT</button></div></li>`).join("")}</ul>` : '<p class="quest-muted">No player-submitted side quests are awaiting review.</p>'}</div>` : "";
    return `<section class="quest-sidequest-console" aria-labelledby="quest-sidequest-console-title">
      <div class="quest-sidequest-console-bezel"><div class="quest-sidequest-console-display"><div class="quest-sidequest-console-heading"><h3 id="quest-sidequest-console-title">Side Quests</h3></div></div>
        <div class="quest-sidequest-console-content"><div class="quest-sidequest-console-section"><div class="quest-sidequest-console-section-head"><strong>AVAILABLE SIDE QUESTS</strong><span>${approved.length}</span></div>${activeList ? `<ul class="quest-sidequest-list">${activeList}</ul>` : '<p class="quest-muted">No side quests have been added.</p>'}</div>${suggestionForm}${review}</div>
      </div>
    </section>`;
  };
  const identityModules = MODULES.filter(module => module.key === "purpose" || module.key === "participation");
  const supportingModules = MODULES.filter(module => module.key !== "purpose" && module.key !== "participation");

  return `<section class="workspace-content panel quest-workspace quest-page">
    <div class="quest-page-top"><button class="quest-text-button" data-quest-action="back">← ALL QUESTS</button><span class="quest-card-kicker">${page.status.toUpperCase()} · VERSION ${page.version}</span></div>
    <article class="quest-identity-card">
      <div class="quest-identity-art">
        ${page.banner_path ? `<img class="quest-identity-banner" crossorigin="anonymous" data-quest-theme-image src="${esc(getPlayerAssetUrl(page.banner_path))}" alt="">` : '<div class="quest-identity-banner quest-identity-banner-empty" aria-hidden="true"></div>'}
        <div class="quest-identity-art-copy"><h2>${esc(page.title)}</h2></div>
      </div>
      <div class="quest-identity-caption">${renderExpandableCopy(page.description, "quest-identity-description")}</div>
      <div class="quest-identity-content">
        <div class="quest-identity-sections">${identityModules.map(renderModule).join("")}</div>
        ${own ? '<div class="quest-page-actions"><button class="quest-secondary" data-quest-action="edit">EDIT QUEST PAGE</button><button class="quest-danger" data-quest-action="delete" data-quest-id="' + page.id + '">DELETE QUEST</button></div>' : ""}
      </div>
    </article>
    ${renderSideQuestConsole()}
    <div class="quest-page-modules quest-supporting-modules">${supportingModules.map(renderModule).join("")}</div>
  </section>`;
}
export function startNewQuest(): void { activeQuest = null; editing = false; preview = false; editingSideQuestId = ""; errorMessage = ""; }
export function resetQuestWorkspace(): void { activeQuest = null; editing = false; preview = false; editingSideQuestId = ""; suggestions = []; }
export function resetQuestPlayerState(): void {
  questSessionGeneration++;
  pages = [];
  questCreators = new Map();
  currentUserId = "";
  loaded = false;
  loading = false;
  errorMessage = "";
  selectedSideQuestIds = new Set<string>();
  resetQuestWorkspace();
}
export async function handleQuestPageAction(action: string, target: HTMLElement): Promise<void> {
  if (action === "new") { startNewQuest(); return; }
  if (action === "edit-sidequest") { editingSideQuestId = target.dataset.suggestionId ?? ""; return; }
  if (action === "cancel-sidequest-edit") { editingSideQuestId = ""; return; }
  if (action === "cancel-builder" || action === "back") { activeQuest = null; editing = false; editingSideQuestId = ""; suggestions = []; return; }
  if (action === "retry") return loadQuestPages();
  if (action === "open") {
    const page = pages.find(item => item.id === target.dataset.questId);
    if (!page) return;
    activeQuest = page; editing = false; preview = false; editingSideQuestId = "";
    await Promise.all([loadSideQuestSuggestions(page.id), loadQuestExperiences(page.id), loadQuestMiniGameContributions(page.id)]);
    return;
  }
  if (action === "edit") { editing = true; return; }
  if (action === "edit-from-list") {
    const page = pages.find(item => item.id === target.dataset.questId && item.creator_id === currentUserId);
    if (!page) throw new Error("Only the Quest creator can edit this page.");
    activeQuest = page; editing = true; preview = false;
    return;
  }
  if (action === "delete") {
    const page = pages.find(item => item.id === target.dataset.questId && item.creator_id === currentUserId);
    if (!page) throw new Error("Only the Quest creator can delete this page.");
    if (!window.confirm("Permanently delete “" + page.title + "”? This also removes its side-quest suggestions. This cannot be undone.")) return;
    const { data: userData, error: authError } = await client().auth.getUser();
    if (authError) throw authError;
    if (!userData.user || userData.user.id !== page.creator_id) throw new Error("Your session no longer matches this Quest creator.");
    const { data: deleted, error } = await client().from("ua_quest_pages").delete().eq("id", page.id).eq("creator_id", userData.user.id).select("id").single();
    if (error) throw error;
    if (!deleted) throw new Error("The Quest was not deleted. Refresh and try again.");
    pages = pages.filter(item => item.id !== page.id);
    if (activeQuest?.id === page.id) activeQuest = null;
    editing = false; suggestions = []; loaded = true; errorMessage = "";
    window.dispatchEvent(new Event("ua:quests-loaded"));
    return;
  }
  if (action === "review") {
    const id = target.dataset.suggestionId, decision = target.dataset.questReview;
    if (!id || (decision !== "approved" && decision !== "rejected")) return;
    return (async () => {
      const { error } = await client().rpc("ua_review_quest_sidequest", { p_suggestion_id: id, p_decision: decision });
      if (error) throw error;
      if (activeQuest) await loadSideQuestSuggestions(activeQuest.id);
    })();
  }
}

export async function toggleQuestSideQuest(target: HTMLElement): Promise<void> {
  const questId = target.dataset.questId || activeQuest?.id || "";
  const sidequestId = target.dataset.sidequestId || "";
  if (!questId || !sidequestId) throw new Error("Side quest selection is missing its Quest or side quest.");
  const selected = target.dataset.selected !== "true";
  const { error } = await (client() as any).rpc("ua_toggle_quest_sidequest", { p_quest_id: questId, p_sidequest_id: sidequestId, p_selected: selected });
  if (error) throw error;
  await loadSideQuestSuggestions(questId);
}
export async function submitQuestPageForm(form: HTMLFormElement, submitter: HTMLElement | null): Promise<QuestPage | null> {
  if (savingQuestPage) throw new Error("A Quest save is already in progress. Please wait a moment.");
  savingQuestPage = true;
  questSaveStartedAt = Date.now();
  updateQuestSaveStatus("Save started · checking form", form);
  const button = submitter instanceof HTMLButtonElement ? submitter : form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const submitValue = button?.value ?? "";
  const originalLabel = button?.textContent ?? "";
  if (button) { button.disabled = true; button.textContent = "PLEASE WAIT…"; }
  try {
    return await withQuestTimeout(
      persistQuestPageForm(form, submitter),
      "The Quest save did not finish in time. Check the visible save stage to see which operation stopped responding.",
      25000
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown save error";
    updateQuestSaveStatus(`Save failed after ${questSaveElapsed()} · ${message}`, form);
    throw error;
  } finally {
    savingQuestPage = false;
    const liveForm = document.getElementById("quest-page-builder-form") as HTMLFormElement | null;
    const liveButton = liveForm?.querySelector<HTMLButtonElement>(
      submitValue ? `button[data-quest-save][value="${submitValue}"]` : "button[data-quest-save]"
    );
    const restoreButton = button?.isConnected ? button : liveButton;
    if (restoreButton) {
      restoreButton.disabled = false;
      restoreButton.textContent = originalLabel || (restoreButton.value === "published" ? "PUBLISH QUEST PAGE" : "SAVE DRAFT");
    }
  }
}
async function persistQuestPageForm(form: HTMLFormElement, submitter: HTMLElement | null): Promise<QuestPage | null> {
  const values = new FormData(form);
  if (form.getAttribute("id") === "quest-sidequest-form") {
    const name = String(values.get("name") ?? "").trim();
    const description = String(values.get("description") ?? "").trim();
    const questId = String(values.get("quest_id") ?? "");
    if (name.length < 2 || description.length < 5) throw new Error("Add a name and a useful description for the side quest.");
    const { data: userData } = await withQuestTimeout(client().auth.getUser(), "Signing in took too long. Check your connection and try again.");
    if (!userData.user) throw new Error("Sign in before suggesting a side quest.");
    const { error } = await client().from("ua_quest_sidequest_suggestions").insert({ quest_id: questId, submitted_by: userData.user.id, name, description, body: description });
    if (error) throw error;
    await loadSideQuestSuggestions(questId);
    return null;
  }
  if (form.getAttribute("id") === "quest-sidequest-edit-form") {
    const suggestionId = String(values.get("suggestion_id") ?? "");
    const name = String(values.get("name") ?? "").trim();
    const description = String(values.get("description") ?? "").trim();
    if (name.length < 2 || description.length < 5) throw new Error("Add a name and a useful description.");
    const { error } = await client().rpc("ua_update_quest_sidequest", { p_suggestion_id: suggestionId, p_name: name, p_description: description });
    if (error) throw error;
    editingSideQuestId = "";
    if (activeQuest) await loadSideQuestSuggestions(activeQuest.id);
    return null;
  }
  if (form.getAttribute("id") !== "quest-page-builder-form") throw new Error(`Quest save received an unexpected form: "${form.getAttribute("id") || "(missing id)"}". Expected "quest-page-builder-form". No database write was attempted.`);
  const title = String(values.get("title") ?? "").trim();
  const description = String(values.get("description") ?? "").trim();
  if (title.length < 2 || description.length < 10) throw new Error("Add a Quest name and describe its shared purpose.");
  const minimumPlayers = Number(values.get("minimumPlayers") ?? 3);
  const maximumPlayers = Number(values.get("maximumPlayers") ?? 3);
  if (!Number.isInteger(minimumPlayers) || !Number.isInteger(maximumPlayers) || minimumPlayers < 1 || maximumPlayers < minimumPlayers || maximumPlayers > 100) throw new Error("Party size must be between 1 and 100 players, with the minimum no greater than the maximum.");
  const config = defaultConfig();
  for (const module of MODULES) {
    config[module.key].intro = String(values.get("intro_" + module.key) ?? config[module.key].intro).trim();
  }
  config.parties.settings = { minimumPlayers, maximumPlayers };
  config.experiences.settings = { allowStories: values.has("allowStories"), allowPhotos: values.has("allowPhotos") };
  config.contributions.settings = { allowSuggestions: values.has("allowSuggestions") };
  const requestedStatus = submitter?.dataset.questSaveStatus ?? (submitter as HTMLButtonElement | null)?.value ?? "draft";
  if (requestedStatus !== "draft" && requestedStatus !== "published") throw new Error("Choose Save Draft or Publish Quest.");
  const status: QuestStatus = requestedStatus;
  updateQuestSaveStatus("Checking sign-in…");
  const authStartedAt = Date.now();
  const { data: userData } = await withQuestTimeout(client().auth.getUser(), "Signing in took too long. Check your connection and try again.");
  updateQuestSaveStatus(`Sign-in check returned in ${Date.now() - authStartedAt} ms`);
  if (!userData.user) throw new Error("Sign in before creating a Quest page.");
  if (status === "published" && (userData.user.is_anonymous || !userData.user.email_confirmed_at)) throw new Error("A verified email-linked player account is required to publish a Quest.");
  currentUserId = userData.user.id;
  const id = String(values.get("id") ?? "").trim();
  const bannerFile = values.get("banner") instanceof File && (values.get("banner") as File).size > 0 ? values.get("banner") as File : null;
  let bannerPath = id ? (pages.find(page => page.id === id)?.banner_path ?? activeQuest?.banner_path ?? null) : null;
  if (bannerFile) {
    updateQuestSaveStatus("Preparing banner image…");
    if (!["image/jpeg", "image/png", "image/webp"].includes(bannerFile.type)) throw new Error("Quest banners must be JPEG, PNG, or WebP images.");
    const preparedBanner = await preparePlayerImage(bannerFile, "cover");
    if (preparedBanner.size > 10 * 1024 * 1024) throw new Error("Quest banner must be 10 MB or smaller after image preparation.");
    updateQuestSaveStatus(`Uploading banner · ${(preparedBanner.size / 1024 / 1024).toFixed(2)} MB…`);
    bannerPath = await withQuestTimeout(
      uploadPlayerAsset(preparedBanner, "cover"),
      "The banner upload took longer than 60 seconds. Try again on a steadier connection.",
      60000
    );
  }
  const payload = { creator_id: userData.user.id, title, description, banner_path: bannerPath, status, module_config: config as unknown as Json };
  updateQuestSaveStatus(`Database write starting · ${questSaveElapsed()}`);
  const databaseStartedAt = Date.now();
  const query = id
    ? client().from("ua_quest_pages").update({ title, description, banner_path: bannerPath, status, module_config: config as unknown as Json }).eq("id", id).eq("creator_id", userData.user.id).select("*").single()
    : client().from("ua_quest_pages").insert(payload).select("*").single();
  const { data, error } = await withQuestTimeout(query, "Saving the Quest took too long. Please check your connection and try again.");
  if (error) throw error;
  updateQuestSaveStatus(`Database confirmed save in ${Date.now() - databaseStartedAt} ms · total ${questSaveElapsed()}`);
  const savedPage = { ...data, module_config: normalizeConfig(data.module_config) } as QuestPage;
  activeQuest = status === "published" ? savedPage : null;
  editing = false;
  suggestions = [];
  errorMessage = "";
  loaded = true;
  pages = [savedPage, ...pages.filter(page => page.id !== savedPage.id)];
  window.dispatchEvent(new Event("ua:quests-loaded"));
  return savedPage;
}
export function hasOwnedQuestPage(id: string): boolean {
  return pages.some(page => page.id === id && page.creator_id === currentUserId);
}
export function handleQuestPageSearch(query: string): void {
  const needle = query.trim().toLowerCase();
  const cards = document.querySelectorAll<HTMLElement>(".quest-card");
  cards.forEach(card => { card.hidden = !!needle && !card.textContent?.toLowerCase().includes(needle); });
}
export function questPageStatus(): { loaded: boolean; error: string } { return { loaded, error: errorMessage }; }
