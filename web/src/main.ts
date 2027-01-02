import "./styles.css";
import { initializeGlobalMentionAutocomplete } from "./services/mentionAutocomplete";
import "./cyberdeck-restyle.css";
import { initializeLobbySprite } from "./services/lobbySprite";
import { initializePlatform } from "./services/platform";
import { startPlayerPresence, stopPlayerPresence, getOnlinePlayerIds } from "./services/onlinePresence";
import { getRadioState, preloadBackgroundRadio, toggleBackgroundRadio, pauseBackgroundRadio, resumeBackgroundRadio, skipBackgroundRadio, setBackgroundRadioVolume } from "./services/backgroundRadio";
import { initializeRadioVisualizer } from "./services/radioVisualizer";
import { submitProblemReport } from "./services/problemReports";
import { requireSupabase } from "./lib/supabase";
import { getMyPreferences, saveMyPreferences } from "./services/preferences";
import { listMySessions, requestAccountEmailUpdate, requestEmailChangeConfirmation, requestLoginLink, signOutCurrentSession, signOutOtherSessions, deactivateMyAccount, reactivateMyAccount, type PlayerSession } from "./services/auth";
import { updateMyProfile, type PlayerProfile } from "./services/profiles";
import { renderLocationFields, normalizeLocation } from "./services/locations";
import { getPublicPlayerProfile, listDiscoverablePlayers, listPlayerUpdates, listPlayerFeed, createPlayerUpdate, deletePlayerUpdate, uploadPlayerAssets, getPlayerAssetUrl, deletePlayerAssets, togglePlayerUpdateReaction, type PublicPlayerProfile, type PlayerUpdate } from "./services/playerProfiles";
import { getForumAuthorProfiles, type ForumAuthorProfile } from "./services/communications";
import { findMessageRecipient, listDirectMessages, listMessagePlayers, searchMessagePlayers, markDirectMessagesRead, sendDirectMessage, type DirectMessage, type MessagePlayer } from "./services/messenger";
import { createGroupConversation, listMyGroupConversations, listGroupMessages, listGroupMembers, sendGroupMessage, joinGroupTypingPresence, subscribeToGroupMessages, type GroupConversation, type GroupMessage } from "./services/groupMessenger";
import { followPlayer, unfollowPlayer, isFollowingPlayer, renderPlayerActionTrigger, listMyPlayerFollowers, listMyPlayerFollowing, type PlayerAssociation } from "./services/playerActions";
import { fetchWorldMetrics, recordSiteVisit, type WorldMetrics } from "./services/worldMetrics";
import { renderGuildsTab, handleGuildsSubmit, handleGuildsAction, loadGuildDirectory, hasPendingGuildInvite, saveGuildDraftFromForm, openGuild, handleGuildImageUpload, setGuildSection, openGuildForumTopic, returnToGuildForumTopics, deleteGuildForumTopic, refreshGuildForumPosts, showGuildPreview, closeGuildPreview, renderGuildPreview, joinGuildFromPreview, clearSelectedGuild, resetGuildPlayerState } from "./services/guilds";
import { listAccessibleForums, listForumTopics, listForumPosts, createStandaloneForum, createForumTopic, replyToForumTopic, editForumPost, deleteForumPost, type CommunicationForum, type ForumTopic, type ForumPost } from "./services/communications";
import { listMyNotifications, markNotificationRead, markAllNotificationsRead, type PlatformNotification } from "./services/notifications";
import { subscribeToForumTopicPosts, subscribeToMyNotifications, subscribeToDirectMessages, unsubscribeFromChannel } from "./services/realtime";
import { loadQuestPages, renderQuestWorkspace, handleQuestPageAction, submitQuestPageForm, handleQuestPageSearch, hasOwnedQuestPage, resetQuestWorkspace, resetQuestPlayerState, toggleQuestSideQuest } from "./quests/page-builder";
import { handleQuestPartyAction, submitQuestPartyForm, submitQuestPartyChatForm, resetQuestPartyPlayerState } from "./quests/party-lobby";
import { loadQuestExperiences, resetQuestExperienceState, submitQuestExperienceForm } from "./quests/quest-experiences";
import { renderPlayerGuide } from "./services/playerGuide";
import { cleanupQuestMiniGamePreview, handleQuestMiniGameReview, loadBloomcraftDemo, playPublishedQuestMiniGame, previewQuestMiniGame, submitQuestMiniGameForm } from "./minigames/quest-contribution-ui";
import "./minigames/quest-contributions.css";
import { loadPlayerAchievementSnapshot, loadHallOfFameLeaderboard, type PlayerAchievementSnapshot, type HallOfFameEntry } from "./services/achievements";
import "./quests/page-builder.css";
import type { RealtimeChannel } from "@supabase/supabase-js";

type ModuleId = "world" | "discovery" | "quests" | "guilds" | "communications" | "inventory" | "player" | "telemetry" | "hall-of-fame";
type ModuleInfo = { id: ModuleId; icon: string; name: string; eyebrow: string; description: string; detail: string[] };

const modules: ModuleInfo[] = [
  { id: "world", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>', name: "World", eyebrow: "ORIENTATION", description: "Explore the living world.", detail: ["World map and spatial layers", "Patches, places, and local activity", "Events and points of interest"] },
  { id: "discovery", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5M8 13l2.2-4.5 4.3-2"/></svg>', name: "Discovery", eyebrow: "SERENDIPITY ENGINE", description: "Find something you weren't looking for.", detail: ["Unexpected quests and experiences", "People, guilds, and shared interests", "New opportunities to participate"] },
  { id: "quests", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2.8 8.5 9.2-8.5 9.2L3.5 12 12 2.8Z"/><path d="m9 12 2 2 4-4"/></svg>', name: "Quests", eyebrow: "ACTIVITY ENGINE", description: "Things to do, make, explore, and do together.", detail: ["Browse and join quests", "Create and publish a quest", "Host events, campaigns, and tournaments"] },
  { id: "guilds", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.3"/><path d="M3.5 19c.5-3.1 2.3-4.7 5.5-4.7s5 1.6 5.5 4.7M15 14.7c2.9-.3 4.7 1.1 5.3 3.8"/></svg>', name: "Guilds", eyebrow: "SOCIAL ORGANIZATION", description: "People organizing around a shared purpose.", detail: ["Explore guilds and their projects", "Manage memberships and invitations", "Coordinate shared work"] },
  { id: "communications", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v11H9l-5 3v-14Z"/><path d="M8 9h8M8 13h5"/></svg>', name: "Communications", eyebrow: "COORDINATION", description: "Keep in touch with the people and activities that matter.", detail: ["Personal inbox and direct conversations", "Forums and coordination channels", "Announcements, mentions and invitations"] },
  { id: "inventory", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9L12 3Z"/><path d="m3.8 7.7 8.2 4.4 8.2-4.4M12 12.1V21"/></svg>', name: "Inventory", eyebrow: "YOUR COLLECTION", description: "Your items, rewards, and progression.", detail: ["Balloons and collectibles", "Achievements and quest history", "SCAF balance and reward history"] },
  { id: "player", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.2"/><path d="M5 20c.6-4 2.9-6 7-6s6.4 2 7 6"/></svg>', name: "Players", eyebrow: "PLAYER NETWORK", description: "Your profile and the people connected to you.", detail: ["Your player profile and identity", "Players you follow and players following you", "Your personal updates and activity"] },
  { id: "telemetry", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h3l2.2-6 4.1 12 2.4-7 1.4 3H21"/></svg>', name: "Telemetry", eyebrow: "WORLD TELEMETRY", description: "Read the live pulse of the Urban Alchemy world.", detail: ["Live counts for patches, guilds, quests, players, nodes, and visitors", "Recent additions across the network"] },
  { id: "hall-of-fame", icon: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/></svg>', name: "Hall of Fame", eyebrow: "COMMUNITY RECOGNITION", description: "A living record of the things we have done together.", detail: ["Community XP leaderboard", "All-time participation and contribution", "Recognition for the people building Urban Alchemy"] }
];

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Application root not found");

initializeLobbySprite();
initializeGlobalMentionAutocomplete();
void preloadBackgroundRadio();

type AppRoute = { module: ModuleId | null; tab: string; compose: boolean; radio: boolean };
function parseAppRoute(): AppRoute {
  const raw = window.location.hash.replace(/^#\/?/, "");
  if (!raw) return { module: hasPendingGuildInvite() ? "guilds" : null, tab: hasPendingGuildInvite() ? "Explore" : "Overview", compose: false, radio: false };
  const [path, query = ""] = raw.split("?");
  const [modulePart, tabPart] = path.split("/");
  const module = modules.some(item => item.id === modulePart) ? modulePart as ModuleId : null;
  const params = new URLSearchParams(query);
  return { module, tab: decodeURIComponent(tabPart || "Console"), compose: module === "communications" && params.get("compose") === "1", radio: modulePart === "radio" };
}
let activeModule: ModuleId | null = parseAppRoute().module;
let radioConsoleOpen = parseAppRoute().radio;
let selectedTab = parseAppRoute().tab;
let composeOpen = parseAppRoute().compose;
let hasLobbyHistoryEntry = activeModule === null;
let notice = "";
let noticeHomeAction = true;
let deploymentUpdateAvailable = false;
let deploymentUpdateNoticeShown = false;
let deploymentUpdateCheckInFlight = false;

let problemReportOpen = false;
let problemReportSubmitting = false;
let problemReportFailure = "";
let problemReportContext: { kind: string; message: string; route: string; occurredAt: string } | null = null;

function safeProblemText(value: unknown, limit = 240): string {
  return String(value ?? "")
    .replace(/https?:\/\/\S+/gi, "[link]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/(access_token|refresh_token|authorization|password|api[_-]?key)\s*[:=]\s*[^\s&]+/gi, "$1=[redacted]")
    .replace(/[\r\n]+/g, " ")
    .trim().slice(0, limit);
}

function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  if (error && typeof error === "object") {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const message = typeof value.message === "string" ? value.message.trim() : "";
    const details = typeof value.details === "string" ? value.details.trim() : "";
    const hint = typeof value.hint === "string" ? value.hint.trim() : "";
    const code = typeof value.code === "string" ? value.code.trim() : "";
    const diagnostic = [message, details, hint, code ? `[code ${code}]` : ""].filter(Boolean).join(" — ");
    if (diagnostic) return diagnostic;
  }
  if (typeof error === "string" && error.trim()) return error.trim();
  return fallback;
}

function rememberProblemError(kind: string, message: unknown): void {
  const safeMessage = safeProblemText(message || "An unexpected application error occurred.");
  const now = Date.now();
  const fingerprint = kind + ":" + safeMessage;
  const globalState = window as Window & { __uaLastProblemFingerprint?: string; __uaLastProblemAt?: number };
  if (globalState.__uaLastProblemFingerprint === fingerprint && now - (globalState.__uaLastProblemAt || 0) < 30000) return;
  globalState.__uaLastProblemFingerprint = fingerprint;
  globalState.__uaLastProblemAt = now;
  problemReportContext = {
    kind: safeProblemText(kind, 60),
    message: safeMessage,
    route: safeProblemText(window.location.pathname + window.location.hash.split("?")[0], 180),
    occurredAt: new Date().toISOString(),
  };
}

function guestSignInReminderMarkup(): string {
  if (!guestReminderOpen || identityKind !== "GUEST PLAYER") return "";
  return '<div class="ua-guest-reminder-backdrop" data-ua-guest-reminder-dismiss>' +
    '<section class="ua-guest-reminder-dialog" role="dialog" aria-modal="true" aria-labelledby="ua-guest-reminder-title">' +
    '<button type="button" class="ua-guest-reminder-close" data-ua-guest-reminder-close aria-label="Dismiss reminder">×</button>' +
    '<span class="section-index">URBAN ALCHEMY / PLAYER SECURITY</span>' +
    '<h2 id="ua-guest-reminder-title">Keep your progress safe.</h2>' +
    '<p class="ua-guest-reminder-message">Hey, we noticed you aren\'t signed in. You might lose data.</p>' +
    '<p class="ua-guest-reminder-detail">You are playing as a guest. Link an email to protect this player identity and keep your progress if you lose access to this device.</p>' +
    '<div class="ua-guest-reminder-actions"><button type="button" data-ua-guest-reminder-signup>SECURE MY PROGRESS ↗</button><button type="button" class="ua-guest-reminder-secondary" data-ua-guest-reminder-close>NOT NOW</button></div>' +
    '</section></div>';
}

function problemReportMarkup(): string {
  const context = problemReportContext;
  return '<button type="button" class="ua-problem-report-trigger" data-ua-report-open aria-label="Report a problem">REPORT A PROBLEM <span>↗</span></button>' +
    (problemReportOpen ? '<div class="ua-problem-report-backdrop" data-ua-report-dismiss><section class="ua-problem-report-dialog" role="dialog" aria-modal="true" aria-labelledby="ua-problem-report-title">' +
      '<button type="button" class="ua-problem-report-close" data-ua-report-close aria-label="Close">×</button><span class="section-index">URBAN ALCHEMY / PLAYER SUPPORT</span>' +
      '<h2 id="ua-problem-report-title">Something went wrong?</h2><p>Send a problem report so the team can investigate. You can add what you were trying to do.</p>' +
      (context ? '<div class="ua-problem-report-context"><strong>ISSUE DETECTED</strong><span>' + escapeHtml(context.kind) + ' · ' + escapeHtml(context.message) + '</span></div>' :
        '<div class="ua-problem-report-context"><strong>NO AUTOMATIC ERROR ATTACHED</strong><span>Describe the problem below.</span></div>') +
      '<form id="ua-problem-report-form"><label for="ua-problem-report-summary">WHAT HAPPENED?</label>' +
      '<input id="ua-problem-report-summary" name="summary" maxlength="160" required placeholder="A short description" value="' + (context ? escapeHtml(context.message.slice(0, 120)) : "") + '">' +
      '<label for="ua-problem-report-details">WHAT WERE YOU TRYING TO DO? <span>(OPTIONAL)</span></label>' +
      '<textarea id="ua-problem-report-details" name="details" rows="4" maxlength="1000" placeholder="Steps, what you expected, or anything that might help…"></textarea>' +
      '<p class="ua-problem-report-privacy">The report includes the current app area and limited technical diagnostics. It does not include private message contents, passwords, or sign-in tokens.</p>' +
      (problemReportFailure ? '<p class="ua-problem-report-error" role="alert">' + escapeHtml(problemReportFailure) + '</p>' : "") +
      '<button class="ua-problem-report-submit" type="submit" ' + (problemReportSubmitting ? "disabled" : "") + '>' + (problemReportSubmitting ? "SENDING…" : "SEND REPORT ↗") + '</button></form></section></div>' : "");
}

window.addEventListener("error", event => {
  const target = event.target;
  if (target && target !== window && target instanceof Element) {
    rememberProblemError("RESOURCE LOAD", "A page resource failed to load (" + target.tagName.toLowerCase() + ").");
    return;
  }
  const errorEvent = event as ErrorEvent;
  rememberProblemError("JAVASCRIPT ERROR", errorEvent.message || errorEvent.error?.message || "An unexpected script error occurred.");
});
window.addEventListener("unhandledrejection", event => {
  rememberProblemError("UNHANDLED PROMISE", event.reason instanceof Error ? event.reason.message : "An asynchronous operation failed.");
});

let platformStatus = "CONNECTING";
let accountDeactivated = false;
let deactivatedSessionAvailable = false;
let deactivatedEmail = "";
let authTransitionInFlight = false;
let localSignOutInProgress = false;
let playerStateGeneration = 0;
let playerDisplayName = "PLAYER";
let playerHandle = "";
let playerId = "";
let accountEmail = "";
let pendingEmailChange = "";
let identityKind = "";
let guestReminderOpen = false;
let guestReminderTimer: number | null = null;
let guestReminderShown = false;
const GUEST_REMINDER_SESSION_KEY = "ua-guest-signin-reminder-shown";

function syncGuestSignInReminder(nextIdentityKind: string): void {
  if (guestReminderTimer !== null) {
    window.clearTimeout(guestReminderTimer);
    guestReminderTimer = null;
  }
  if (nextIdentityKind !== "GUEST PLAYER") {
    guestReminderOpen = false;
    return;
  }
  if (guestReminderShown) return;
  try {
    if (window.sessionStorage.getItem(GUEST_REMINDER_SESSION_KEY) === "1") {
      guestReminderShown = true;
      return;
    }
  } catch {
    // The reminder still works when browser storage is unavailable.
  }
  guestReminderTimer = window.setTimeout(() => {
    guestReminderTimer = null;
    if (identityKind !== "GUEST PLAYER" || guestReminderShown) return;
    guestReminderShown = true;
    guestReminderOpen = true;
    try { window.sessionStorage.setItem(GUEST_REMINDER_SESSION_KEY, "1"); } catch { /* Session-only fallback is the in-memory flag. */ }
    render();
  }, 90_000);
}

function dismissGuestSignInReminder(): void {
  guestReminderOpen = false;
  guestReminderShown = true;
  if (guestReminderTimer !== null) {
    window.clearTimeout(guestReminderTimer);
    guestReminderTimer = null;
  }
  try { window.sessionStorage.setItem(GUEST_REMINDER_SESSION_KEY, "1"); } catch { /* The in-memory flag still prevents repeat prompts. */ }
}

let signupOpen = false;
let loginOpen = false;
let profileEditOpen = false;
let currentPlayerProfile: (PlayerProfile & { cover_path?: string | null }) | null = null;
let viewedPlayerProfile: PublicPlayerProfile | null = null;
let playerUpdates: PlayerUpdate[] = [];
let playerProfileLoading = false;
let playerAssociations: { followers: PlayerAssociation[]; following: PlayerAssociation[] } | null = null;
let playerAssociationsLoading = false;
let playerAssociationsError = "";
let playerFeed: PlayerUpdate[] = [];
let playerFeedLoading = false;
let playerFeedError = "";
let discoverablePlayers: PublicPlayerProfile[] = [];
let playerDirectoryLoading = false;
let playerDirectoryError = "";
let viewedPlayerFollowing = false;
let playerFollowActionLoading = false;
let playerSessions: PlayerSession[] = [];
let sessionsLoading = false;
let sessionsError = "";
let worldMetrics: WorldMetrics | null = null;
let metricsUpdatedAt = "";
let worldMapEmbedUrl = "";
let worldMapConfigStatus = "CONNECTING";
let communicationsForums: CommunicationForum[] = [];
let communicationsForumId = "";
let communicationsTopics: ForumTopic[] = [];
let communicationsTopicId = "";
let communicationsPosts: ForumPost[] = [];
let communicationsAuthorProfiles: Record<string, ForumAuthorProfile> = {};
let forumPostDialog: { id: string; topicId: string; body: string; canEdit: boolean } | null = null;
let forumPostDialogMode: "menu" | "edit" | "delete" = "menu";
let communicationsError = "";
let communicationsNotifications: PlatformNotification[] = [];
let directMessages: DirectMessage[] = [];
let messagePlayers: Record<string, MessagePlayer> = {};
let activeMessagePlayerId = "";
let groupConversations: GroupConversation[] = [];
let activeGroupId = "";
let groupMessages: GroupMessage[] = [];
let groupPlayers: Record<string, MessagePlayer> = {};
let composeSearchSequence = 0;
let typingPresence: { setTyping: (typing: boolean) => Promise<unknown>; leave: () => Promise<unknown> } | null = null;
let typingPresenceGeneration = 0;
let typingComposerFocused = false;
let remotePlayerTyping = false;
let groupRealtimeChannel: any = null;
let messageRealtimeChannel: RealtimeChannel | null = null;
let notificationFeed: PlatformNotification[] = [];
let notificationSyncInFlight = false;
let headerMenuOpen: "notifications" | "profile" | null = null;
let forumRealtimeChannel: RealtimeChannel | null = null;
let notificationRealtimeChannel: RealtimeChannel | null = null;
let playerActionMenu: { id: string; name: string; handle: string; avatar: string; following: boolean | null; loading: boolean } | null = null;
let playerActionConfirm: "follow" | "unfollow" | null = null;
let playerPressTimer: number | null = null;
let playerLongPressTriggered = false;

let playerAchievementSnapshot: PlayerAchievementSnapshot | null = null;
let hallOfFameLeaderboard: HallOfFameEntry[] = [];
let hallOfFameLoading = false;
let hallOfFameError = "";
let achievementLoadError = "";
let activeAwardPrompt: PlatformNotification | null = null;
let instrumentTileOrders: Record<string, string[]> = {};
let instrumentTileOrderSaveInFlight = false;

type NavigationState = { uaNavigation: "route" | "radio-console"; module: ModuleId | null; tab: string; compose?: boolean };
function routeUrl(module: ModuleId | null, tab = "Overview", compose = false): string {
  const base = module ? `#/${module}/${encodeURIComponent(tab)}` : "#/";
  return compose && module === "communications" ? `${base}?compose=1` : base;
}
function commitRoute(module: ModuleId | null, tab: string, replace = false, compose = false): void {
  const url = routeUrl(module, tab, compose);
  const state: NavigationState = { uaNavigation: "route", module, tab, compose };
  if (replace) window.history.replaceState(state, "", url);
  else window.history.pushState(state, "", url);
  activeModule = module;
  selectedTab = tab;
  composeOpen = compose;
  if (module === null) hasLobbyHistoryEntry = true;
}
function navigateToModule(module: ModuleId, tab?: string): void {
  radioConsoleOpen = false;
  if (module !== "quests") resetQuestWorkspace();
  const defaults: Record<ModuleId, string> = { world: "Console", discovery: "Console", quests: "Console", guilds: "Console", communications: "Console", inventory: "Console", player: "Console", telemetry: "Overview", "hall-of-fame": "Console" };
  const nextTab = tab || defaults[module];
  if (module === "guilds" && nextTab !== "Explore") clearSelectedGuild();
  if (activeModule === module && selectedTab === nextTab) {
    if (composeOpen) commitRoute(module, nextTab, false, false);
    return;
  }
  commitRoute(module, nextTab);
}
function navigateToTab(tab: string): void {
  if (!activeModule) return;
  if (activeModule === "guilds" && tab !== "Explore") clearSelectedGuild();
  if (selectedTab === tab) return;
  commitRoute(activeModule, tab);
}
function returnToInstrumentConsole(): void {
  if (!activeModule) return;
  if (activeModule === "guilds") clearSelectedGuild();
  commitRoute(activeModule, "Console");
  render();
}
function returnToLobbyFromNavigation(): void {
  if (!activeModule && !radioConsoleOpen) return;
  radioConsoleOpen = false;
  resetQuestWorkspace();
  // Home is an explicit destination, not an instruction to go to an
  // arbitrary previous module. Browser Back remains free to traverse history.
  commitRoute(null, "Overview");
  // A deployment waits until the player reaches the Lobby before reloading,
  // so active module work is not interrupted by an opportunistic update.
  if (deploymentUpdateAvailable) { window.location.reload(); return; }
  render();
}
function restoreRouteFromLocation(): void {
  const route = parseAppRoute();
  activeModule = route.module;
  radioConsoleOpen = route.radio;
  if (route.module !== "quests") resetQuestWorkspace();
  selectedTab = route.tab;
  composeOpen = route.compose;
  if (activeModule === null) hasLobbyHistoryEntry = true;
  void clearForumRealtime();
  render();
}
// Every document starts with a canonical route. A direct Guild invite is an
// entry route, not a fake Lobby history entry; the invite query is preserved.
if (!window.location.hash) {
  const initial = parseAppRoute();
  window.history.replaceState({ uaNavigation: "route", module: initial.module, tab: initial.tab } satisfies NavigationState, "", routeUrl(initial.module, initial.tab, initial.compose));
} else {
  const initial = parseAppRoute();
  window.history.replaceState({ uaNavigation: initial.radio ? "radio-console" : "route", module: initial.module, tab: initial.tab } satisfies NavigationState, "", initial.radio ? "#/radio/Console" : routeUrl(initial.module, initial.tab));
}

window.addEventListener("beforeunload", (event: BeforeUnloadEvent) => {
  if (activeModule !== null || radioConsoleOpen) return;
  // Use the browser's native leave-page prompt. Custom confirm dialogs from
  // popstate are suppressed in some mobile browsers, allowing accidental exit.
  event.preventDefault();
  event.returnValue = "";
});

function notificationModuleId(notification: PlatformNotification): ModuleId {
  const key = notification.module_key.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  if (key.includes("guild")) return "guilds";
  if (key.includes("quest") || key.includes("campaign")) return "quests";
  if (key.includes("discover")) return "discovery";
  if (key.includes("inventory") || key.includes("reward") || key.includes("balloon") || key.includes("scaf")) return "inventory";
  if (key.includes("communications") || key.includes("message") || key.includes("forum")) return "communications";
  if (key.includes("player") || key.includes("profile") || key.includes("follow") || key.includes("account")) return "player";
  if (key.includes("telemetry") || key.includes("visitor") || key.includes("metric")) return "telemetry";
  if (key.includes("world") || key.includes("patch") || key.includes("node") || key.includes("map")) return "world";
  return "communications";
}
function unreadNotifications(): PlatformNotification[] { return notificationFeed.filter(item => !item.read_at); }
function notificationSourceActionMarkup(item: PlatformNotification): string {
  if (item.event_type === "party_lobby_mention" && item.payload.quest_id) {
    return `<button class="guild-inline-action" data-notification-quest="${escapeHtml(String(item.payload.quest_id))}" data-notification-id="${item.id}">OPEN PARTY LOBBY ↗</button>`;
  }
  const hasSpecificSource = Boolean(
    (item.payload.forum_id && item.payload.topic_id) ||
    (item.event_type === "player_followed" && item.payload.follower_id) ||
    (item.event_type === "group_message" && item.payload.conversation_id) ||
    (item.event_type === "direct_message" && item.payload.sender_id)
  );
  return !hasSpecificSource && item.href
    ? `<button class="guild-inline-action" data-notification-href="${escapeHtml(item.href)}" data-notification-id="${item.id}">OPEN SOURCE ↗</button>`
    : "";
}
function unreadCountForModule(moduleId: ModuleId): number { return unreadNotifications().filter(item => notificationModuleId(item) === moduleId).length; }
function headerNotificationsMenu(): string {
  const items = notificationFeed;
  return `<div class="header-dropdown header-notifications-menu" role="region" aria-label="Notifications">
    <div class="header-dropdown-heading"><div><span class="section-index">YOUR SIGNALS</span><strong>Notifications</strong></div><span class="header-menu-count">${unreadNotifications().length} UNREAD</span></div>
    ${unreadNotifications().length ? '<button class="notification-clear-all header-clear-all" data-clear-notifications>CLEAR ALL UNREAD</button>' : ""}
    <div class="header-notification-list">${items.length ? items.slice(0, 8).map(item => `<article class="header-notification-item ${item.read_at ? "is-read" : "is-unread"}">
      <span class="guild-kicker">${escapeHtml(item.module_key.toUpperCase())} / ${escapeHtml(item.event_type.toUpperCase())}</span>
      <strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body)}</p>
      <small>${new Date(item.created_at).toLocaleString()} · ${item.read_at ? "READ" : "UNREAD"}</small>
      ${item.payload.forum_id && item.payload.topic_id ? `<button class="guild-inline-action" data-notification-forum="${escapeHtml(String(item.payload.forum_id))}" data-notification-topic="${escapeHtml(String(item.payload.topic_id))}" data-notification-id="${item.id}">OPEN DISCUSSION ↗</button>` : ""}
      ${item.event_type === "player_followed" && item.payload.follower_id ? `<button class="guild-inline-action" data-player-profile="${escapeHtml(String(item.payload.follower_id))}" data-notification-id="${item.id}">VIEW PLAYER ↗</button>` : ""}${item.event_type === "group_message" && item.payload.conversation_id ? `<button class="guild-inline-action" data-group-thread="${escapeHtml(String(item.payload.conversation_id))}">OPEN GROUP ↗</button>` : ""}${item.event_type === "direct_message" && item.payload.sender_id ? `<button class="guild-inline-action" data-message-thread="${escapeHtml(String(item.payload.sender_id))}">OPEN MESSAGE ↗</button>` : ""}${notificationSourceActionMarkup(item)}
    </article>`).join("") : '<div class="header-notification-empty">No incoming signals. You are all caught up.</div>'}</div>
    <button class="header-dropdown-footer" data-action="open-notification-inbox">OPEN NOTIFICATION INBOX ↗</button>
  </div>`;
}

async function refreshNotificationFeed(): Promise<void> {
  if (!playerId || notificationSyncInFlight) return;
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  notificationSyncInFlight = true;
  try {
    const nextNotifications = await listMyNotifications(100);
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    notificationFeed = nextNotifications;
    nextAwardPrompt();
  } catch (error) { console.warn("Urban Alchemy notifications:", error); }
  finally {
    if (generation === playerStateGeneration) notificationSyncInFlight = false;
  }
}
function nextAwardPrompt(): void {
  if (activeAwardPrompt) return;
  activeAwardPrompt = notificationFeed.find(item => item.event_type === "player_award" && !item.read_at) ?? null;
}
function awardPromptMarkup(): string {
  const item = activeAwardPrompt;
  if (!item) return "";
  const xp = Number(item.payload?.xp_amount ?? 0);
  const kind = String(item.payload?.award_type ?? "achievement");
  const icon = String(item.payload?.icon ?? "✦");
  return `<div class="ua-award-backdrop" role="presentation">
    <section class="ua-award-dialog" role="dialog" aria-modal="true" aria-labelledby="ua-award-title">
      <span class="section-index">URBAN ALCHEMY / REWARD UNLOCKED</span>
      <div class="ua-award-icon" aria-hidden="true">${escapeHtml(icon)}</div>
      <p class="ua-award-kicker">${escapeHtml(kind.toUpperCase())} EARNED</p>
      <h2 id="ua-award-title">${escapeHtml(item.title)}</h2>
      <p class="ua-award-description">${escapeHtml(item.body)}</p>
      ${xp > 0 ? `<div class="ua-award-xp">+${xp.toLocaleString()} XP</div>` : '<div class="ua-award-xp ua-award-no-xp">MILESTONE RECORDED</div>'}
      <div class="ua-award-actions">
        <button type="button" data-award-view>VIEW ACHIEVEMENTS</button>
        <button type="button" data-award-prompt-close>CONTINUE</button>
      </div>
    </section>
  </div>`;
}
async function dismissAwardPrompt(openAchievements = false): Promise<void> {
  const item = activeAwardPrompt;
  if (!item) return;
  activeAwardPrompt = null;
  notificationFeed = notificationFeed.map(entry => entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry);
  render();
  try { await markNotificationRead(item.id); } catch (error) { console.warn("Urban Alchemy award notification:", error); }
  nextAwardPrompt();
  if (openAchievements) navigateToModule("inventory", "Achievements");
  render();
}
function startNotificationRealtime(): void {
  if (!playerId || notificationRealtimeChannel) return;
  notificationRealtimeChannel = subscribeToMyNotifications(playerId, notification => {
    if (notification.user_id !== playerId) return;
    notificationFeed = [notification, ...notificationFeed.filter(item => item.id !== notification.id)].slice(0, 100);
    if (notification.event_type === "player_award" && !notification.read_at && !activeAwardPrompt) activeAwardPrompt = notification;
    if (notification.event_type === "player_award") { void loadPlayerAchievementSnapshot().then(snapshot => { playerAchievementSnapshot = snapshot; render(); }).catch(error => console.warn("Urban Alchemy achievement refresh:", error)); void refreshHallOfFameLeaderboard(); }
    if (activeModule === "communications" && selectedTab === "Inbox") communicationsNotifications = notificationFeed;
    render();
  });
}
async function clearPlayerRealtime(): Promise<void> {
  stopMessengerTypingPresence();
  const channels = [
    notificationRealtimeChannel,
    messageRealtimeChannel,
    groupRealtimeChannel,
    forumRealtimeChannel,
  ].filter((channel): channel is RealtimeChannel => Boolean(channel));
  notificationRealtimeChannel = null;
  messageRealtimeChannel = null;
  groupRealtimeChannel = null;
  forumRealtimeChannel = null;
  await Promise.all(channels.map(channel => unsubscribeFromChannel(channel).catch(error => {
    console.warn("Urban Alchemy realtime cleanup:", error);
  })));
}

async function clearPlayerScopedState(): Promise<void> {
  playerStateGeneration++;
  const realtimeCleanup = clearPlayerRealtime();
  clearSelectedGuild();
  resetGuildPlayerState();
  resetQuestPlayerState();
  resetQuestExperienceState();
  resetQuestPartyPlayerState();

  playerDisplayName = "PLAYER";
  playerHandle = "";
  playerId = "";
  accountEmail = "";
  pendingEmailChange = "";
  identityKind = "";
  currentPlayerProfile = null;
  viewedPlayerProfile = null;
  playerUpdates = [];
  playerProfileLoading = false;
  playerAssociations = null;
  playerAssociationsLoading = false;
  playerAssociationsError = "";
  playerFeed = [];
  playerFeedLoading = false;
  playerFeedError = "";
  discoverablePlayers = [];
  playerDirectoryLoading = false;
  playerDirectoryError = "";
  viewedPlayerFollowing = false;
  playerFollowActionLoading = false;
  playerSessions = [];
  sessionsLoading = false;
  sessionsError = "";

  directMessages = [];
  messagePlayers = {};
  activeMessagePlayerId = "";
  groupConversations = [];
  activeGroupId = "";
  groupMessages = [];
  groupPlayers = {};
  typingComposerFocused = false;
  remotePlayerTyping = false;

  communicationsForums = [];
  communicationsForumId = "";
  communicationsTopics = [];
  communicationsTopicId = "";
  communicationsPosts = [];
  communicationsAuthorProfiles = {};
  communicationsNotifications = [];
  communicationsError = "";
  forumPostDialog = null;

  notificationFeed = [];
  activeAwardPrompt = null;
  notificationSyncInFlight = false;
  playerAchievementSnapshot = null;
  hallOfFameLeaderboard = [];
  hallOfFameError = "";
  achievementLoadError = "";
  instrumentTileOrders = {};

  headerMenuOpen = null;
  playerActionMenu = null;
  playerActionConfirm = null;
  if (playerPressTimer !== null) window.clearTimeout(playerPressTimer);
  playerPressTimer = null;
  playerLongPressTriggered = false;
  signupOpen = false;
  loginOpen = false;
  profileEditOpen = false;
  notice = "";
  render();
  await realtimeCleanup;
}

async function rebootstrapAfterAuthTransition(): Promise<void> {
  if (authTransitionInFlight || localSignOutInProgress) return;
  authTransitionInFlight = true;
  try {
    await clearPlayerScopedState();
    await applyPlatformState();
  } finally {
    authTransitionInFlight = false;
  }
}

const moduleScreens: Record<ModuleId, { readout: string[]; inputs: string[] }> = {
  world: { readout: ["Overview", "Patches", "Places"], inputs: ["Layers"] },
  discovery: { readout: ["For you", "Unexpected"], inputs: ["Nearby"] },
  quests: { readout: ["Explore", "My quests"], inputs: ["Create"] },
  guilds: { readout: ["Explore", "My guilds"], inputs: ["Create"] },
  communications: { readout: ["Inbox", "Channels", "Announcements"], inputs: ["Messages", "Forums"] },
  inventory: { readout: ["Overview", "Balloons", "Achievements", "Player Guide"], inputs: ["Rewards"] },
  player: { readout: ["Profile", "Discover", "Feed", "Identity", "Privacy"], inputs: ["Settings", "Devices"] },
  telemetry: { readout: ["Overview"], inputs: [] },
  "hall-of-fame": { readout: ["Leaderboard"], inputs: [] },
};

function renderAchievementsWorkspace(): string {
  if (!playerId) return '<section class="workspace-content panel achievements-panel"><span class="section-index">INVENTORY / ACHIEVEMENTS</span><h2>Your journey starts here.</h2><p>Enter the world to begin recording achievements and experience.</p></section>';
  if (achievementLoadError) return `<section class="workspace-content panel achievements-panel"><span class="section-index">INVENTORY / ACHIEVEMENTS</span><h2>Achievements are preparing.</h2><p>${escapeHtml(achievementLoadError)}</p><p class="achievements-note">The achievement catalog will appear after the database migration is applied.</p></section>`;
  if (!playerAchievementSnapshot) return '<section class="workspace-content panel achievements-panel"><span class="section-index">INVENTORY / ACHIEVEMENTS</span><h2>Loading your journey…</h2></section>';
  const snapshot = playerAchievementSnapshot;
  const earnedKeys = new Set(snapshot.earned.map(item => item.achievement_key));
  const visible = snapshot.definitions.filter(item => !item.is_secret || earnedKeys.has(item.achievement_key));
  const earnedCount = new Set(snapshot.earned.map(item => item.achievement_key)).size;
  const xpHistory = snapshot.xpEntries.map(entry => `<article class="achievement-xp-entry"><div><strong>${escapeHtml(entry.reason)}</strong><small>${new Date(entry.created_at).toLocaleString()}</small></div><b>+${entry.amount} XP</b></article>`).join("");
  const groups = [...new Set(visible.map(item => item.category))];
  const cards = groups.map(category => {
    const items = visible.filter(item => item.category === category);
    return `<section class="achievement-category"><div class="achievement-category-heading"><h3>${escapeHtml(category)}</h3><span>${items.filter(item => earnedKeys.has(item.achievement_key)).length} / ${items.length} UNLOCKED</span></div><div class="achievement-grid">${items.map(item => {
      const unlocked = earnedKeys.has(item.achievement_key);
      const earned = snapshot.earned.filter(entry => entry.achievement_key === item.achievement_key);
      const date = earned[0]?.earned_at ? new Date(earned[0].earned_at).toLocaleDateString() : "";
      return `<article class="achievement-card ${unlocked ? "is-earned" : "is-locked"}"><div class="achievement-icon" aria-hidden="true">${escapeHtml(item.icon)}</div><div class="achievement-copy"><div class="achievement-title-row"><h4>${escapeHtml(item.title)}</h4><span class="achievement-tier tier-${item.tier}">${item.tier}</span></div><p>${escapeHtml(item.description)}</p><div class="achievement-meta"><span>${unlocked ? (date ? "UNLOCKED " + escapeHtml(date) : "UNLOCKED") : item.is_live ? "NOT YET UNLOCKED" : "TRACKING NOT YET CONNECTED"}</span><strong>${item.xp_reward > 0 ? "+" + item.xp_reward + " XP" : "MILESTONE"}</strong></div></div></article>`;
    }).join("")}</div></section>`;
  }).join("");
  return `<section class="workspace-content panel achievements-panel"><div class="achievements-hero"><div><span class="section-index">INVENTORY / PLAYER PROGRESSION</span><h2>Your journey leaves a mark.</h2><p>Achievements recognize the things you discover, make, share, and build across Urban Alchemy.</p></div><div class="achievement-xp-total"><span>EXPERIENCE</span><strong>${snapshot.xpTotal.toLocaleString()}</strong><small>XP ACCUMULATED</small></div></div><div class="achievement-progress-strip"><div><strong>${earnedCount}</strong><span>ACHIEVEMENTS EARNED</span></div><div><strong>${snapshot.definitions.length}</strong><span>IN THE CATALOG</span></div><div><strong>${snapshot.xpEntries.length}</strong><span>RECENT XP ENTRIES</span></div></div><div class="achievement-catalog-heading"><h3>THE ACHIEVEMENT CATALOG</h3><span>YOUR PROGRESS IS SAVED AUTOMATICALLY</span></div>${cards}<section class="achievement-xp-history"><div class="achievement-catalog-heading"><h3>RECENT XP HISTORY</h3><span>AWARDS RECORDED AUTOMATICALLY</span></div>${xpHistory || "<p class=\"achievements-empty-xp\">No XP has been recorded yet.</p>"}</section><section class="achievements-note"><strong>ABOUT EXPERIENCE POINTS</strong><p>XP records your participation and milestones. It is not a token or a promise of future monetary value. The history is being built separately so future Scaffold distribution rules can be designed transparently.</p></section></section>`;
}


async function refreshHallOfFameLeaderboard(renderAfter = true): Promise<void> {
  if (!playerId) { hallOfFameLeaderboard = []; hallOfFameError = ""; return; }
  hallOfFameLoading = true;
  hallOfFameError = "";
  try { hallOfFameLeaderboard = await loadHallOfFameLeaderboard(); }
  catch (error) { hallOfFameError = error instanceof Error ? error.message : "The XP leaderboard could not be loaded."; }
  finally { hallOfFameLoading = false; if (renderAfter && activeModule === "hall-of-fame") render(); }
}
function hallOfFameWorkspace(): string {
  const rows = hallOfFameLeaderboard.map(entry => {
    const playerLabel = entry.handle ? "@" + escapeHtml(entry.handle) : "PLAYER";
    return `<article class="hall-of-fame-row"><span class="hall-of-fame-rank">${entry.leaderboard_rank.toString().padStart(2,"0")}</span><div class="hall-of-fame-player"><strong>${escapeHtml(entry.display_name)}</strong><span>${playerLabel} · ${entry.achievements_earned} ACHIEVEMENTS</span></div><strong class="hall-of-fame-xp">${entry.xp_total.toLocaleString()} <small>XP</small></strong></article>`;
  }).join("");
  const status = hallOfFameLoading ? "<p class='hall-of-fame-status'>UPDATING THE RANKINGS…</p>" : hallOfFameError ? `<p class="hall-of-fame-status" role="alert">${escapeHtml(hallOfFameError)}</p>` : rows || "<p class='hall-of-fame-status'>No XP has been recorded for an email-verified player yet. Earn an achievement to appear here.</p>";
  return `<section class="workspace-content panel hall-of-fame-panel"><div class="content-kicker">COMMUNITY / HALL OF FAME</div><div class="hall-of-fame-heading"><div><h2>XP leaderboard</h2><p class="workspace-lead">A live record of experience earned across Urban Alchemy.</p></div><button class="registration-open" type="button" data-action="refresh-hall-of-fame" ${hallOfFameLoading ? "disabled" : ""}>REFRESH ↻</button></div><div class="hall-of-fame-summary"><span>ALL-TIME EXPERIENCE</span><strong>${hallOfFameLeaderboard.length ? hallOfFameLeaderboard.length + " PLAYERS RANKED" : "COMMUNITY RANKINGS"}</strong></div><div class="hall-of-fame-list">${status}</div><p class="hall-of-fame-footnote">Rankings use XP recorded in the achievement system. Only email-verified player accounts are listed. Email addresses and private account details are never displayed. XP is a record of participation, not a token or promise of monetary value.</p></section>`;
}

function renderInstrumentSection(id: ModuleId, tab: string): string {
  const previousTab = selectedTab;
  selectedTab = tab;
  let markup: string;
  if (id === "quests") markup = renderQuestWorkspace(tab);
  else if (id === "player") markup = playerSectionContent();
  else if (id === "telemetry") markup = telemetryWorkspace();
  else if (id === "hall-of-fame") markup = hallOfFameWorkspace();
  else if (id === "world" && tab === "Overview") markup = worldMapContent();
  else if (id === "guilds") markup = renderGuildsTab(tab, identityKind);
  else if (id === "communications") markup = communicationsWorkspace(tab);
  else if (id === "inventory" && tab === "Player Guide") markup = renderPlayerGuide();
  else if (id === "inventory" && tab === "Achievements") markup = renderAchievementsWorkspace();
  else markup = `<section class="workspace-content panel"><div class="content-kicker">THE ${moduleById(id).name.toUpperCase()} MODULE <span>/ ${tab.toUpperCase()}</span></div><h2>${workspaceHeading(id, tab)}</h2><p class="workspace-lead">${workspaceDescription(id, tab)}</p><div class="feature-list">${moduleById(id).detail.map((line, i) => `<div class="feature-row"><span>0${i + 1}</span><p>${line}</p><span>↗</span></div>`).join("")}</div><div class="prototype-note"><span class="note-mark">i</span><p><strong>Interface foundation</strong><br/>This workspace is established. Its live data and actions will be connected as the module is implemented.</p></div></section>`;
  selectedTab = previousTab;
  return `<div class="module-surface-section" data-surface-section="${tab}">${markup}</div>`;
}

function moduleSurfaceContent(id: ModuleId): { monitor: string; keyboard: string; hasInput: boolean } {
  // Both physical surfaces are derived from one active view. Never render
  // unrelated sections together and then collect their controls into a pile.
  const sections = [...new Set([...moduleScreens[id].readout, ...moduleScreens[id].inputs])];
  const activeTab = sections.includes(selectedTab) ? selectedTab : moduleScreens[id].readout[0];
  const template = document.createElement("template");
  template.innerHTML = renderInstrumentSection(id, activeTab);
  const keyboard = document.createElement("div");
  keyboard.className = "module-keyboard-controls";
  template.content.querySelectorAll("[role=dialog], [data-compose-dismiss]").forEach(element => keyboard.append(element));
  template.content.querySelectorAll("form").forEach(form => keyboard.append(form));
  template.content.querySelectorAll("button, input, select, textarea, [role=button], a[data-action]").forEach(element => {
    if (!element.closest("form") && !element.closest("[role=dialog]") && !element.closest("[data-compose-dismiss]")) keyboard.append(element);
  });
  const monitorMarkup = template.innerHTML.trim() || '<div class="module-surface-empty">No information is available yet.</div>';
  const contextNavigation = id === "telemetry" ? "" : `<nav class="module-context-navigation" aria-label="Choose information displayed on the output screen">
    <span class="module-context-label">DISPLAY CONTEXT</span>
    ${sections.map(tab => `<button type="button" class="module-context-choice ${tab === activeTab ? "is-active" : ""}" data-context-tab="${escapeHtml(tab)}" aria-current="${tab === activeTab ? "page" : "false"}">${escapeHtml(tab)}</button>`).join("")}
  </nav>`;
  const controlsMarkup = keyboard.innerHTML.trim() || '<p class="module-controls-empty">No additional action is available for this view.</p>';
  const hasInput = id !== "telemetry";
  return {
    monitor: `<div class="module-monitor-content" data-active-context="${escapeHtml(activeTab)}">${monitorMarkup}</div>`,
    keyboard: hasInput ? `<div class="module-keyboard-content" data-controls-context="${escapeHtml(activeTab)}">${contextNavigation}<div class="module-context-controls">${controlsMarkup}</div></div>` : "",
    hasInput
  };
}



const moduleById = (id: ModuleId) => modules.find((item) => item.id === id)!;

function orderedItems<T extends { id: string }>(key: string, items: T[]): T[] {
  const saved = instrumentTileOrders[key] ?? [];
  const byId = new Map(items.map(item => [item.id, item]));
  return [...saved.filter(id => byId.has(id)).map(id => byId.get(id)!), ...items.filter(item => !saved.includes(item.id))];
}
async function loadInstrumentTileOrders(): Promise<void> {
  if (!playerId) { instrumentTileOrders = {}; return; }
  try {
    const preferences = await getMyPreferences();
    const saved = preferences.instrumentTileOrders;
    instrumentTileOrders = saved && typeof saved === "object" && !Array.isArray(saved)
      ? Object.fromEntries(Object.entries(saved).filter(([key, value]) =>
          ["lobby", ...modules.map(item => item.id)].includes(key) &&
          Array.isArray(value) && value.every(id => typeof id === "string")
        )) as Record<string, string[]>
      : {};
  } catch (error) { console.warn("Urban Alchemy instrument layout:", error); }
}
async function persistInstrumentTileOrders(): Promise<void> {
  if (!playerId || instrumentTileOrderSaveInFlight) return;
  instrumentTileOrderSaveInFlight = true;
  try {
    const preferences = await getMyPreferences();
    await saveMyPreferences({ ...preferences, instrumentTileOrders });
  } catch (error) {
    console.warn("Urban Alchemy instrument layout save:", error);
    notice = "Your tile order could not be saved. Please try again when connected.";
    render();
  } finally { instrumentTileOrderSaveInFlight = false; }
}
function moveInstrumentTile(key: string, sourceId: string, targetId: string): void {
  if (!sourceId || !targetId || sourceId === targetId) return;
  const items = key === "lobby" ? modules : moduleScreens[key as ModuleId]
    ? [...new Set([...moduleScreens[key as ModuleId].readout, ...moduleScreens[key as ModuleId].inputs])].map(id => ({ id }))
    : [];
  const ids = orderedItems(key, items).map(item => item.id);
  const from = ids.indexOf(sourceId), to = ids.indexOf(targetId);
  if (from < 0 || to < 0) return;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  instrumentTileOrders = { ...instrumentTileOrders, [key]: ids };
  render();
  void persistInstrumentTileOrders();
}


function shell(content: string): string {
  const avatarUrl = currentPlayerProfile?.avatar_path
    ? getPlayerAssetUrl(currentPlayerProfile.avatar_path)
    : "";
  const avatarMarkup = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" alt="" />`
    : "◉";
  const identityLabel = identityKind === "EMAIL-LINKED PLAYER"
    ? "Signed-in player profile"
    : identityKind === "GUEST PLAYER"
      ? "Guest player profile"
      : "Player profile";
  return `
    <header class="topbar">
      <a class="brand" href="#" data-action="home" aria-label="Urban Alchemy home">
        <span class="brand-mark">UA</span>
        <span><strong>URBAN ALCHEMY</strong><small>AN OPEN WORLD IN PROGRESS</small></span>
      </a>
      <div class="topbar-right">
        <span class="connection"><i></i> ${escapeHtml(platformStatus)}</span>

        <div class="header-menu-anchor">
          <button class="icon-button notification-trigger ${headerMenuOpen === "notifications" ? "is-open" : ""}" data-action="notifications" aria-label="Notifications" aria-expanded="${headerMenuOpen === "notifications"}" title="Notifications">♧${unreadNotifications().length ? `<b class="notification-count">${unreadNotifications().length > 99 ? "99+" : unreadNotifications().length}</b>` : ""}</button>
        </div>
        <div class="header-menu-anchor">
          <button class="player-chip ${headerMenuOpen === "profile" ? "is-open" : ""}" data-action="header-profile" aria-expanded="${headerMenuOpen === "profile"}" aria-label="${identityLabel}: ${escapeHtml(playerDisplayName)}" title="${identityLabel}: ${escapeHtml(playerDisplayName)}"><span class="avatar" aria-hidden="true">${avatarMarkup}</span><span>${escapeHtml(playerDisplayName.toUpperCase())}</span><span class="chevron">⌄</span></button>
          ${headerMenuOpen === "profile" ? `<div class="header-dropdown header-profile-menu" role="menu" aria-label="Player menu">
            <div class="header-profile-summary"><span class="avatar">${avatarMarkup}</span><span><strong>${escapeHtml(playerDisplayName)}</strong><small>${identityKind === "EMAIL-LINKED PLAYER" ? "EMAIL-LINKED PLAYER" : "GUEST PLAYER"}</small></span></div>
            <button class="header-menu-item" data-module="player">VIEW PLAYER PROFILE <span>↗</span></button>
            ${identityKind === "EMAIL-LINKED PLAYER" ? '<button class="header-menu-item" data-action="profile-settings">ACCOUNT SETTINGS <span>↗</span></button><button class="header-menu-item" data-action="logout">SIGN OUT <span>↗</span></button>' : platformStatus === "LOCAL PREVIEW" ? "" : '<button class="header-menu-item" data-action="open-login">SIGN IN <span>↗</span></button>' + (identityKind === "GUEST PLAYER" ? '<button class="header-menu-item" data-action="open-signup">SIGN UP <span>↗</span></button>' : "")}
          </div>` : ""}
        </div>
        ${headerMenuOpen === "notifications" ? headerNotificationsMenu() : ""}
      </div>
    </header>
    ${activeModule ? `<nav class="page-lobby-return page-lobby-return--top" aria-label="Return to Lobby"><button type="button" data-action="home"><span aria-hidden="true">←</span> RETURN TO LOBBY</button></nav>` : ""}
    <main id="workspace">${content}</main>
    ${activeModule ? `<nav class="page-lobby-return page-lobby-return--bottom" aria-label="Return to Lobby"><button type="button" data-action="home"><span aria-hidden="true">←</span> RETURN TO LOBBY</button></nav>` : ""}
    <footer class="statusbar"><span>URBAN ALCHEMY</span>${identityKind === "EMAIL-LINKED PLAYER" ? '<button class="footer-logout" data-action="logout">SIGN OUT</button>' : ""}<span class="mobile-connection"><i></i> ${escapeHtml(platformStatus)}</span><span>LESS SYSTEMS. MORE POTLUCKS.</span></footer>
    ${notice ? `<div class="ua-notice-backdrop" data-ua-notice-backdrop><section class="ua-notice-dialog" role="status" aria-live="polite" aria-atomic="true"><button type="button" class="ua-notice-close" data-ua-notice-close aria-label="Dismiss notification">×</button><span class="ua-notice-kicker">URBAN ALCHEMY / PLAYER NOTICE</span><p>${escapeHtml(notice)}</p><div class="ua-notice-actions">${noticeHomeAction ? '<button type="button" class="ua-notice-home" data-ua-notice-home>RETURN TO LOBBY <span aria-hidden="true">↗</span></button>' : '<button type="button" class="ua-notice-home" data-ua-notice-close>OKAY</button>'}<button type="button" class="ua-notice-report" data-ua-report-open>REPORT A PROBLEM ↗</button></div></section></div>` : ""}
  `;
}

function lobby(): string {
  const orderedModules = orderedItems("lobby", modules.filter(item => item.id !== "hall-of-fame"));
  const tiles = orderedModules.map((item, index) => `
    <button class="instrument-control" data-module="${item.id}" data-tile-key="lobby" data-tile-id="${item.id}" style="--tile-index:${index}">
      <span class="instrument-control-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="tile-icon">${item.icon}</span>
      <span class="tile-copy"><strong>${item.name}</strong></span>
      <span class="tile-arrow">↗</span>
      ${unreadCountForModule(item.id) ? `<span class="field-notification-badge" aria-label="${unreadCountForModule(item.id)} unread notifications">${unreadCountForModule(item.id) > 99 ? "99+" : unreadCountForModule(item.id)}</span>` : ""}
    </button>`).join("") + `
    <button class="instrument-control instrument-control-placeholder" type="button" disabled aria-disabled="true" aria-label="Marketplace, coming soon" style="--tile-index:${modules.length - 1}">
      <span class="instrument-control-index">${String(modules.length + 1).padStart(2, "0")}</span>
      <span class="tile-icon"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18l-1.5-5h-15L3 9Z"/><path d="M5 9v11h14V9M9 20v-6h6v6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/></svg></span>
      <span class="tile-copy"><strong>Marketplace</strong><small class="instrument-placeholder-status">COMING SOON</small></span>
      <span class="tile-arrow" aria-hidden="true">· · ·</span>
    </button>
    <button class="instrument-control" data-module="hall-of-fame" data-tile-key="lobby" data-tile-id="hall-of-fame" style="--tile-index:${modules.length}"><span class="instrument-control-index">${String(modules.length + 1).padStart(2,"0")}</span><span class="tile-icon">${moduleById("hall-of-fame").icon}</span><span class="tile-copy"><strong>Hall of Fame</strong></span><span class="tile-arrow">↗</span></button>
    ${[1,2].map(slot => `<button class="instrument-control instrument-control-placeholder instrument-control-reserved" type="button" disabled aria-disabled="true" aria-label="Reserved instrument slot ${slot}" style="--tile-index:${modules.length + slot}"><span class="instrument-control-index">${String(modules.length + slot + 1).padStart(2,"0")}</span><span class="tile-icon" aria-hidden="true">＋</span><span class="tile-copy"><strong>OPEN SLOT</strong><small class="instrument-placeholder-status">RESERVED</small></span><span class="tile-arrow" aria-hidden="true">· · ·</span></button>`).join("")}
    <div class="ua-radio-tile" role="group" aria-label="Background Radio" style="--tile-index:${modules.length + 3}">
      <button class="instrument-control ua-radio-instrument" type="button" data-ua-radio-open aria-label="Open Background Radio listening room" aria-pressed="${getRadioState().playing}" title="${getRadioState().error || (getRadioState().playing ? "Background Radio · On · " + getRadioState().title : "Background Radio · Off")}"><span class="instrument-control-index">${String(modules.length + 4).padStart(2,"0")}</span><span class="tile-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16 9a5 5 0 0 1 0 6M18.5 6.5a8.5 8.5 0 0 1 0 11"/></svg></span><span class="tile-copy"><strong>Background Radio</strong><small class="ua-radio-instrument-status">${getRadioState().playing ? "ON AIR" : getRadioState().error ? "CHECK STATION" : "OFF"}</small></span><span class="tile-arrow" aria-hidden="true">${getRadioState().playing ? "Ⅱ" : "♪"}</span></button>
      <div class="ua-radio-transport" aria-label="Playback controls">
        <button type="button" data-ua-radio-previous aria-label="Previous track" title="Previous track" ${getRadioState().playing ? "" : "disabled"}><span aria-hidden="true">|◀</span></button>
        <button type="button" data-ua-radio-playback aria-label="${getRadioState().paused ? "Play" : "Pause"}" title="${getRadioState().paused ? "Play" : "Pause"}" ${getRadioState().playing ? "" : "disabled"}><span class="ua-radio-playback-icon" aria-hidden="true">${getRadioState().paused ? "▶" : "Ⅱ"}</span></button>
        <button type="button" data-ua-radio-next aria-label="Next track" title="Next track" ${getRadioState().playing ? "" : "disabled"}><span aria-hidden="true">▶|</span></button>
      </div>
    </div>`;
  const facts = modules.map(item => `<span class="telemetry-fact"><b>${item.name.toUpperCase()}</b><small>${item.description}</small></span>`).join("");
  const ticker = facts + facts.replaceAll('class="telemetry-fact"', 'class="telemetry-fact" aria-hidden="true"');
  return `
    <section class="lobby">
      <div class="welcome-row"><div><h1>THE <em>LOBBY</em></h1><p class="intro">The central meeting place and navigation hub for Urban Alchemy. Discover Guilds, explore Patches, follow projects, and see what is happening across the world.</p></div></div>
      <div class="section-heading instrument-section-heading situation-section-heading"><div><span class="section-index">01 / INSTRUMENTS</span><h2>Field console</h2></div></div>
      <section class="situation world-state-deck" aria-label="Urban Alchemy field console"><div class="deck-bezel">
        <div class="world-visual telemetry-visual"><div class="telemetry-landscape" aria-hidden="true"><img class="telemetry-panorama" src="${import.meta.env.BASE_URL}assets/telemetry-valley.png" alt="" fetchpriority="high" /></div><div class="telemetry-fact-stream" aria-label="Field Console instrument descriptions"><div class="telemetry-fact-track">${ticker}</div></div></div>
        <div class="instrument-console-controls">${tiles}</div>
      </div></section>
      <div class="lobby-footnote"><span>YOU ARE HERE.</span><span>THE REST IS AN INVITATION.</span></div>
    </section>`;
}

function telemetryWorkspace(): string {
  return `<section class="telemetry-workspace-content" aria-label="Urban Alchemy world telemetry">
    <div class="world-metrics" aria-label="Urban Alchemy metrics">
      ${[["patches","PATCHES","patchesAdded24h"],["guilds","GUILDS","guildsAdded24h"],["quests","QUESTS","questsAdded24h"],["players","PLAYERS","playersAdded24h"],["nodes","NODES","nodesAdded24h"],["uniqueVisitors","VISITORS","visitorsAdded24h"]].map(([key,label,addedKey])=>{const value=worldMetrics ? worldMetrics[key as keyof WorldMetrics] : "—";const added=worldMetrics ? worldMetrics[addedKey as keyof WorldMetrics] : null;const addedLabel=added === null || added === undefined ? "—" : String(added);return '<div class="metric-cell"><span class="metric-label">'+label+'</span><strong class="metric-value" data-metric="'+key+'">'+(value ?? "—")+'</strong><span class="metric-additions" data-metric-additions="'+addedKey+'" aria-label="'+addedLabel+' additions in the past 24 hours">+'+addedLabel+' / 24H</span></div>';}).join("")}
    </div>
    <div class="telemetry-statusline"><span>NETWORK METRICS</span><span class="telemetry-updated">${metricsUpdatedAt ? "UPDATED " + escapeHtml(metricsUpdatedAt) : "AWAITING DATA"}</span></div>
  </section>`;
}
function playerIdentityCard(): string {
  return `
    <section class="identity-panel panel" aria-label="Player identity">
      <div class="identity-heading"><span class="section-index">PLAYER / IDENTITY</span><span class="identity-kind">${escapeHtml(identityKind || "IDENTITY UNAVAILABLE")}</span></div>
      <div class="identity-details">
        <div><small>DISPLAY NAME</small><strong>${escapeHtml(playerDisplayName)}</strong></div>
        <div><small>PLAYER HANDLE</small><strong>${escapeHtml(playerHandle ? "@" + playerHandle : "NOT CLAIMED")}</strong></div>
        <div><small>PLAYER ID</small><strong class="player-id">${escapeHtml(playerId ? playerId.slice(0, 8).toUpperCase() : "—")}</strong></div>
      </div>
      <p class="identity-note">${identityKind === "GUEST PLAYER" ? "Guest identity · link a verified email to make this player account recoverable." : identityKind === "EMAIL-LINKED PLAYER" ? "Email-linked identity · your player profile is connected." : "Your player identity will appear when the platform is online."}</p>
      ${identityKind === "GUEST PLAYER" ? (signupOpen ? registrationPanel() : '<button class="registration-open" data-action="open-signup">SIGN UP <span>↗</span></button>') : (profileEditOpen ? profileEditor() : '<button class="registration-open" data-action="edit-profile">EDIT PROFILE <span>↗</span></button>')}
    </section>`;
}

function registrationPanel(): string {
  return `
    <div class="registration-panel">
      <span class="section-index">ACCOUNT / SIGN UP</span>
      <h3>Keep your place in the world.</h3>
      <p>Add an email so you can recover this player identity. We'll send you a confirmation link. Your player ID and progress stay the same.</p>
      <form id="register-email-form" class="registration-form">
        <label for="registration-email">EMAIL ADDRESS</label>
        <input id="registration-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required />
        <button class="registration-submit" type="submit">SEND CONFIRMATION <span>↗</span></button>
        <button class="registration-back" type="button" data-action="close-signup">NOT NOW</button>
      </form>
    </div>`;
}

function loginPanel(): string {
  return "<div class='registration-panel login-panel'><span class='section-index'>ACCOUNT / SIGN IN</span><h3>Welcome back.</h3><p>Enter the email linked to your existing player account. We will send a sign-in link. " + (identityKind === "GUEST PLAYER" ? "Opening it on this device switches from this guest identity to that account. To preserve this guest player's progress, use Sign Up instead." : "You can use this to access an existing account even when a guest session is unavailable.") + "</p><form id='login-email-form' class='registration-form'><label for='login-email'>EMAIL ADDRESS</label><input id='login-email' name='email' type='email' autocomplete='email' placeholder='you@example.com' required /><button class='registration-submit' type='submit'>SEND SIGN-IN LINK <span>↗</span></button><button class='registration-back' type='button' data-action='close-login'>NOT NOW</button></form></div>";
}

function profileEditor(): string {
  return `
    <div class="registration-panel">
      <span class="section-index">PLAYER / EDIT PROFILE</span>
      <h3>Make it yours.</h3>
      <form id="edit-profile-form" class="registration-form">
        <label for="profile-display-name">PLAYER NAME</label>
        <input id="profile-display-name" name="displayName" maxlength="40" value="${escapeHtml(playerDisplayName === "PLAYER" ? "" : playerDisplayName)}" placeholder="What should players call you?" required />
        <label for="profile-handle">HANDLE <span>(OPTIONAL · 3–24 LETTERS, NUMBERS OR _)</span></label>
        <input id="profile-handle" name="handle" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" value="${escapeHtml(playerHandle)}" placeholder="Choose a unique handle" />
        <label for="profile-bio">BIO <span>(UP TO 500 CHARACTERS)</span></label>
        <textarea id="profile-bio" name="bio" rows="4" maxlength="500" placeholder="A little about you, what you are making, or what brings you here…">${escapeHtml(currentPlayerProfile?.bio ?? "")}</textarea>
        <div class="profile-location-field"><span class="section-index">LOCATION / OPTIONAL</span>${renderLocationFields("profile",currentPlayerProfile?.location_city||"",currentPlayerProfile?.location_state||"")}</div>
        <label for="profile-avatar-file">PROFILE IMAGE</label><input id="profile-avatar-file" name="avatarImage" type="file" data-player-image="avatar" accept="image/jpeg,image/png,image/webp,image/gif" />
        <div class="player-image-preview" data-player-image-preview="avatar">${currentPlayerProfile?.avatar_path ? '<img src="' + escapeHtml(getPlayerAssetUrl(currentPlayerProfile.avatar_path)) + '" alt="Current profile image preview">' : '<span>No profile image selected</span>'}</div>
        <label for="profile-cover-file">COVER IMAGE</label><input id="profile-cover-file" name="coverImage" type="file" data-player-image="cover" accept="image/jpeg,image/png,image/webp,image/gif" />
        <div class="player-image-preview player-image-preview--cover" data-player-image-preview="cover">${currentPlayerProfile?.cover_path ? '<img src="' + escapeHtml(getPlayerAssetUrl(currentPlayerProfile.cover_path)) + '" alt="Current cover image preview">' : '<span>No cover image selected</span>'}</div>
        <button class="registration-submit" type="submit">SAVE PROFILE <span>↗</span></button>
        <button class="registration-back" type="button" data-action="cancel-profile-edit">CANCEL</button>
      </form>
    </div>`;
}

function renderPlayerAssociationList(title: string, people: PlayerAssociation[], emptyMessage: string): string {
  const rows = people.map(person => {
    const avatar = person.avatar_path ? getPlayerAssetUrl(person.avatar_path) : "";
    return `<button type="button" class="player-association-row" data-player-profile="${escapeHtml(person.id)}" aria-label="Open ${escapeHtml(person.display_name)} profile">
      <span class="player-association-avatar">${avatar ? '<img src="' + escapeHtml(avatar) + '" alt="">' : '◉'}</span>
      <span class="player-association-copy"><strong>${escapeHtml(person.display_name || "Player")}</strong><small>${person.handle ? "@" + escapeHtml(person.handle) : "URBAN ALCHEMY PLAYER"}</small></span>
      <span class="player-association-open">↗</span>
    </button>`;
  }).join("");
  return `<section class="player-association-panel"><div class="player-association-heading"><span class="section-index">${title.toUpperCase()}</span></div>${rows || '<p class="player-association-empty">' + emptyMessage + '</p>'}</section>`;
}

function renderFollowersHud(): string {
  if (playerAssociationsLoading) return '<section class="player-followers-hud"><span class="section-index">FOLLOWERS</span><p>Loading your network…</p></section>';
  if (playerAssociationsError) return '<section class="player-followers-hud"><span class="section-index">FOLLOWERS</span><p role="status">' + escapeHtml(playerAssociationsError) + '</p></section>';
  const followers = playerAssociations?.followers ?? [];
  const people = followers.map(person => {
    const avatar = person.avatar_path ? getPlayerAssetUrl(person.avatar_path) : "";
    return '<button type="button" class="player-followers-chip" data-player-profile="' + escapeHtml(person.id) + '" aria-label="Open ' + escapeHtml(person.display_name) + ' profile" title="' + escapeHtml(person.display_name) + '"><span>' + (avatar ? '<img src="' + escapeHtml(avatar) + '" alt="">' : '◉') + '</span><strong>' + escapeHtml(person.display_name || "Player") + '</strong></button>';
  }).join("");
  return '<section class="player-followers-hud" aria-label="Players following you"><div class="player-followers-hud-heading"><span class="section-index">YOUR NETWORK / FOLLOWERS</span><small>PRIVATE TO YOU</small></div>' + (people ? '<div class="player-followers-strip">' + people + '</div>' : '<p>No one follows your profile yet. As players connect with you, they will appear here.</p>') + '</section>';
}

function renderPlayerAssociations(view: "Followers" | "Following"): string {
  if (playerAssociationsLoading) return '<section class="player-associations"><p class="player-association-empty">Loading your player network…</p></section>';
  if (playerAssociationsError) return '<section class="player-associations"><p class="player-association-empty" role="status">' + escapeHtml(playerAssociationsError) + '</p></section>';
  if (!playerAssociations) return '<section class="player-associations"><p class="player-association-empty">Your player network is not available right now.</p></section>';
  const people = view === "Followers" ? playerAssociations.followers : playerAssociations.following;
  const empty = view === "Followers" ? "No one follows your profile yet." : "You are not following any players yet.";
  return '<section class="player-network-directory" aria-label="Players you ' + (view === "Followers" ? "are followed by" : "follow") + '">' +
    '<div class="player-network-intro"><span class="section-index">YOUR NETWORK</span><h2>' + view + '</h2><p>' + (view === "Followers" ? "Players who have chosen to follow your profile." : "Profiles you have chosen to keep up with.") + '</p></div>' +
    renderPlayerAssociationList(view, people, empty) + '</section>';
}

function renderPlayerProfile(): string {
  const profile = viewedPlayerProfile ?? currentPlayerProfile;
  if (playerProfileLoading) return '<section class="workspace-content panel"><p>Loading player profile…</p></section>';
  if (!profile) return '<section class="workspace-content panel"><p>Player profile unavailable.</p></section>';
  const owner = profile.id === playerId;
  const avatar = profile.avatar_path ? getPlayerAssetUrl(profile.avatar_path) : "";
  const cover = profile.cover_path ? getPlayerAssetUrl(profile.cover_path) : "";
  const updates = playerUpdates.map(post => {
    const files = post.attachment_paths.map(path => {
      const url = getPlayerAssetUrl(path);
      const isImage = /\.(jpg|jpeg|png|webp|gif)$/i.test(path);
      return isImage ? '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener"><img src="' + escapeHtml(url) + '" alt="Post attachment"></a>' : '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">OPEN ATTACHMENT ↗</a>';
    }).join("");
    return '<article class="player-update-card"><div class="player-update-meta">' + new Date(post.created_at).toLocaleString() + (owner ? '<button data-delete-player-update="' + post.id + '">DELETE</button>' : '') + '</div>' + (post.body ? '<p>' + escapeHtml(post.body).replace(/\\n/g,"<br>") + '</p>' : '') + '<div class="player-update-attachments">' + files + '</div><div class="player-update-reactions"><button type="button" class="player-reaction-button' + (post.my_reaction === "up" ? ' is-selected' : '') + '" data-player-reaction="' + post.id + ':up" aria-pressed="' + (post.my_reaction === "up") + '" aria-label="Thumbs up, ' + post.thumbs_up_count + '"><span aria-hidden="true">👍</span><span>' + post.thumbs_up_count + '</span></button><button type="button" class="player-reaction-button' + (post.my_reaction === "down" ? ' is-selected' : '') + '" data-player-reaction="' + post.id + ':down" aria-pressed="' + (post.my_reaction === "down") + '" aria-label="Thumbs down, ' + post.thumbs_down_count + '"><span aria-hidden="true">👎</span><span>' + post.thumbs_down_count + '</span></button></div></article>';
  }).join("");
  const coverImage = cover ? '<img class="player-profile-cover-image" src="' + escapeHtml(cover) + '" alt="" loading="lazy">' : "";
  return '<section class="player-profile panel"><div class="player-profile-cover">' + coverImage + '</div><div class="player-profile-main"><div class="player-profile-avatar">' + (avatar ? '<img src="' + escapeHtml(avatar) + '" alt="Profile image">' : '<span>◉</span>') + '</div>' +
    '<div class="player-profile-heading"><div><h2>' + escapeHtml(profile.display_name) + '</h2><span>' + (profile.handle ? '@' + escapeHtml(profile.handle) : 'PLAYER') + '</span></div>' + (owner ? '<button class="registration-open" data-action="edit-profile">EDIT PROFILE ↗</button>' : '<button class="registration-open" data-action="my-profile">MY PROFILE ↗</button>') + '</div>' +
    (profile.location_city&&profile.location_state ? '<p class="player-profile-location"><span aria-hidden="true">⌖</span> '+escapeHtml(profile.location_city)+', '+escapeHtml(profile.location_state)+'</p>' : '') + (profile.bio ? '<p class="player-profile-bio">' + escapeHtml(profile.bio) + '</p>' : '') + (!owner ? '<div class="player-profile-network-action"><button class="registration-open" data-action="toggle-profile-follow" ' + (playerFollowActionLoading ? 'disabled' : '') + '>' + (playerFollowActionLoading ? 'PLEASE WAIT…' : viewedPlayerFollowing ? 'FOLLOWING ✓' : 'FOLLOW PLAYER ＋') + '</button></div>' : '') + (profileEditOpen && owner ? profileEditor() : '') + (owner ? renderFollowersHud() : '') +
    '<div class="player-updates-heading"><span class="section-index">PLAYER / JOURNAL</span><h3>Updates</h3></div>' +
    (owner ? '<form id="player-post-form" class="player-post-form"><textarea name="body" rows="3" maxlength="5000" placeholder="Share an update with the world…"></textarea><div class="player-post-actions"><label>＋ ATTACH FILES<input type="file" name="attachments" multiple accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain"></label><button class="registration-submit" type="submit">PUBLISH UPDATE ↗</button></div><small>Up to 8 attachments · 10 MB each</small></form>' : '') +
    '<div class="player-updates-list">' + (updates || '<div class="guild-empty">No updates yet.</div>') + '</div></div></section>';
}

function renderPlayerFeed(): string {
  if (playerFeedLoading) return '<section class="player-network-directory"><p class="player-association-empty">Loading your feed…</p></section>';
  if (playerFeedError) return '<section class="player-network-directory"><p class="player-association-empty" role="status">' + escapeHtml(playerFeedError) + '</p><button class="registration-open" data-action="refresh-player-feed">TRY AGAIN ↻</button></section>';
  const authors = new Map<string, PlayerAssociation>((playerAssociations?.following ?? []).map(person => [person.id, person] as const));
  const cards = playerFeed.map(post => {
    const author = authors.get(post.author_id);
    if (!author) return "";
    const avatar = author.avatar_path ? getPlayerAssetUrl(author.avatar_path) : "";
    const files = post.attachment_paths.map(path => {
      const url = getPlayerAssetUrl(path);
      const isImage = /\.(jpg|jpeg|png|webp|gif)$/i.test(path);
      return isImage ? '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener"><img src="' + escapeHtml(url) + '" alt="Post attachment" loading="lazy"></a>' : '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">OPEN ATTACHMENT ↗</a>';
    }).join("");
    return '<article class="player-feed-card"><header class="player-feed-author"><button type="button" data-player-profile="' + escapeHtml(author.id) + '" class="player-feed-author-link"><span class="player-feed-avatar">' + (avatar ? '<img src="' + escapeHtml(avatar) + '" alt="">' : '◉') + '</span><span><strong>' + escapeHtml(author.display_name || "Player") + '</strong><small>' + (author.handle ? '@' + escapeHtml(author.handle) : 'URBAN ALCHEMY PLAYER') + '</small></span></button><time>' + new Date(post.created_at).toLocaleString() + '</time></header>' + (post.body ? '<p>' + escapeHtml(post.body).replace(/\\n/g,"<br>") + '</p>' : '') + '<div class="player-update-attachments">' + files + '</div><div class="player-update-reactions"><button type="button" class="player-reaction-button' + (post.my_reaction === "up" ? ' is-selected' : '') + '" data-player-reaction="' + post.id + ':up" aria-pressed="' + (post.my_reaction === "up") + '"><span aria-hidden="true">👍</span><span>' + post.thumbs_up_count + '</span></button><button type="button" class="player-reaction-button' + (post.my_reaction === "down" ? ' is-selected' : '') + '" data-player-reaction="' + post.id + ':down" aria-pressed="' + (post.my_reaction === "down") + '"><span aria-hidden="true">👎</span><span>' + post.thumbs_down_count + '</span></button></div></article>';
  }).join("");
  return '<section class="player-network-directory"><div class="player-network-intro"><span class="section-index">YOUR NETWORK / LIVE JOURNAL</span><h2>Player Feed</h2><p>Recent updates from players you follow.</p></div><div class="player-feed-list">' + (cards || '<p class="player-association-empty">Your feed is quiet. Follow players in Discover to see their updates here.</p>') + '</div></section>';
}

function renderDiscoverablePlayerCards(query = ""): string {
  const normalized = query.trim().replace(/^@/, "").toLowerCase();
  const matches = discoverablePlayers.filter(person => !normalized || person.display_name.toLowerCase().includes(normalized) || (person.handle ?? "").toLowerCase().includes(normalized));
  return matches.length ? matches.map(person => {
    const avatar = person.avatar_path ? getPlayerAssetUrl(person.avatar_path) : "";
    return `<button type="button" class="player-directory-card" data-player-profile="${escapeHtml(person.id)}"><span class="ua-player-presence" data-player-presence data-player-id="${escapeHtml(person.id)}" data-online="${getOnlinePlayerIds().has(person.id)}"><span class="player-directory-avatar">${avatar ? `<img src="${escapeHtml(avatar)}" alt="" loading="lazy">` : "◉"}</span><i class="ua-online-dot" aria-label="Online"></i></span><span class="player-directory-copy"><strong>${escapeHtml(person.display_name || "Player")}</strong><small>${person.handle ? "@" + escapeHtml(person.handle) : "URBAN ALCHEMY PLAYER"}</small>${person.bio ? `<span>${escapeHtml(person.bio)}</span>` : ""}</span><span class="player-association-open">↗</span></button>`;
  }).join("") : '<p class="player-association-empty">No players match that search. Try another name or handle.</p>';
}

function renderPlayerDirectory(): string {
  if (playerDirectoryLoading) return '<section class="player-network-directory"><p class="player-association-empty">Discovering players…</p></section>';
  if (playerDirectoryError) return `<section class="player-network-directory"><p class="player-association-empty" role="status">${escapeHtml(playerDirectoryError)}</p><button class="registration-open" data-action="refresh-player-directory">TRY AGAIN ↻</button></section>`;
  return `<section class="player-network-directory" aria-label="Discover players"><div class="player-network-intro"><span class="section-index">PLAYER NETWORK / OPEN DIRECTORY</span><h2>Discover players</h2><p>Find people across Urban Alchemy. Open a profile to follow their activity and connect.</p></div><label class="player-directory-search-label" for="player-directory-search">FIND A PLAYER</label><input id="player-directory-search" class="player-directory-search" type="search" placeholder="Search player name or @handle" autocomplete="off"><div id="player-directory-results" class="player-directory-results">${renderDiscoverablePlayerCards()}</div><p class="player-directory-count">${discoverablePlayers.length} players in this directory</p></section>`;
}

function playerSectionContent(): string {
  if (selectedTab === "Profile") return renderPlayerProfile();
  if (selectedTab === "Discover") return renderPlayerDirectory();
  if (selectedTab === "Feed") return renderPlayerFeed();
  if (selectedTab === "Identity") return `<section class="identity-panel panel"><div class="identity-heading"><span class="section-index">PLAYER / IDENTITY</span><span class="identity-kind">${escapeHtml(identityKind || "IDENTITY UNAVAILABLE")}</span></div><div class="identity-details"><div><small>PLAYER NAME</small><strong>${escapeHtml(currentPlayerProfile?.display_name || playerDisplayName || "PLAYER")}</strong></div><div><small>PLAYER HANDLE</small><strong>${escapeHtml(currentPlayerProfile?.handle ? "@" + currentPlayerProfile.handle : playerHandle ? "@" + playerHandle : "NOT CLAIMED")}</strong></div><div><small>PLAYER ID · PERMANENT</small><strong class="player-id">${escapeHtml(playerId || "Unavailable")}</strong></div><div><small>ACCOUNT TYPE</small><strong>${escapeHtml(identityKind || "Unknown")}</strong></div></div><p class="identity-note">This is your persistent player identity. Changing your email, display name, or handle does not create a new player or reset your progress.</p><p class="identity-note">${identityKind === "GUEST PLAYER" ? "This guest identity is not recoverable if you lose access to this device. Link an email in Settings to secure it." : "Your player identity is linked to an email account."}</p></section>`;
  if (selectedTab === "Devices") return devicesContent();
  if (selectedTab === "Privacy") return `<section class="workspace-content panel"><div class="content-kicker">PLAYER / PRIVACY</div><h2>Know what the platform keeps.</h2><p class="workspace-lead">Urban Alchemy uses account identity and profile information to maintain your player account and connect your participation across the platform.</p><div class="feature-list"><div class="feature-row"><span>01</span><p><strong>Account identity</strong><br/>Your player ID and account type keep your player identity consistent.</p></div><div class="feature-row"><span>02</span><p><strong>Profile information</strong><br/>Your display name, handle, and linked email are used to operate your account.</p></div><div class="feature-row"><span>03</span><p><strong>Participation</strong><br/>Progress and activity data may be stored as platform features are connected.</p></div></div><p class="identity-note">Privacy controls, personal-data export, and account deletion are not available in this interface yet.</p></section>`;
  if (identityKind !== "EMAIL-LINKED PLAYER") return "<section class='workspace-content panel'><div class='content-kicker'>PLAYER / ACCOUNT SETTINGS</div><h2>Keep your account reachable.</h2>" + (loginOpen ? loginPanel() : "") + (signupOpen && identityKind === "GUEST PLAYER" ? registrationPanel() : "") + (!loginOpen && !signupOpen ? "<div class='account-choice'><button class='registration-open' data-action='open-login'>SIGN IN <span>↗</span></button>" + (identityKind === "GUEST PLAYER" ? "<button class='registration-open' data-action='open-signup'>SIGN UP <span>↗</span></button>" : "") + "</div><p class='identity-note'>" + (identityKind === "GUEST PLAYER" ? "Sign Up secures this guest identity and keeps its progress. Sign In switches this browser to an existing account." : "Your guest session is unavailable, but you can still sign in to an existing player account.") + "</p>" : "") + "</section>";
  if (identityKind === "EMAIL-LINKED PLAYER") return `<section class="workspace-content panel"><div class="content-kicker">PLAYER / ACCOUNT SETTINGS</div><h2>Keep your account reachable.</h2><div class="registration-panel"><p>Current email: <strong>${escapeHtml(accountEmail || "Unavailable")}</strong>. Your current email remains active until the new address is verified. Follow the confirmation instructions Supabase sends.</p>${pendingEmailChange ? `<p role="status">Confirmation requested for <strong>${escapeHtml(pendingEmailChange)}</strong>. Check that inbox and follow the confirmation link. Your player identity and progress will not change.</p>` : ""}<form id="change-email-form" class="registration-form"><label for="account-new-email">NEW EMAIL ADDRESS</label><input id="account-new-email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required /><button class="registration-submit" type="submit">SEND CONFIRMATION <span>↗</span></button></form></div><div class="registration-panel account-deactivation-panel"><span class="section-index">ACCOUNT / REVERSIBLE DEACTIVATION</span><h3>Step away without losing your place.</h3><p>Deactivation signs out your devices and suspends account access. Your original player identity, profile, contributions, messages, quests, achievements, and XP are retained. Sign in again with this email to reactivate the same player.</p><button type="button" class="registration-back" data-action="deactivate-account">DEACTIVATE ACCOUNT</button></div></section>`;
  return `<section class="workspace-content panel"><p class="workspace-lead">Account settings will appear when your player identity is available.</p></section>`;
}

function worldMapContent(): string {
  if (!worldMapEmbedUrl) {
    return `
      <section class="world-map-setup panel">
        <div class="world-map-setup-mark">◎</div>
        <div class="content-kicker">WORLD / GEOSPATIAL ENGINE</div>
        <h2>The map frame is ready.</h2>
        <p class="workspace-lead">God's Eye View will appear here when its hosted map service is connected. The map stays inside Urban Alchemy; your Lobby navigation and player session remain outside the frame.</p>
        <div class="world-map-setup-status"><i></i><span>${escapeHtml(worldMapConfigStatus)}</span></div>
        <p class="world-map-setup-note">The map service URL is configured separately from this interface. No map provider keys or private credentials belong in this file.</p>
      </section>`;
  }

  return `
    <section class="world-map-frame-panel panel" aria-label="Urban Alchemy world map">
      <div class="world-map-frame-heading">
        <div><span class="section-index">WORLD / GEOSPATIAL ENGINE</span><h2>Explore the world</h2></div>
        <span class="world-map-frame-status"><i></i> MAP CONNECTED</span>
      </div>
      <iframe
        class="world-map-iframe"
        src="${escapeHtml(worldMapEmbedUrl)}"
        title="God's Eye View — Urban Alchemy world map"
        loading="eager"
        referrerpolicy="strict-origin-when-cross-origin"
        allow="fullscreen"
        allowfullscreen
      ></iframe>
    </section>`;
}

async function loadWorldMapConfig(): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}world-config.json`, { cache: "no-store" });
    if (!response.ok) throw new Error(`World map configuration returned HTTP ${response.status}`);
    const config = await response.json() as { mapEmbedUrl?: unknown };
    if (typeof config.mapEmbedUrl !== "string" || !config.mapEmbedUrl.trim()) {
      worldMapEmbedUrl = "";
      worldMapConfigStatus = "MAP HOST NOT CONNECTED";
    } else {
      const url = new URL(config.mapEmbedUrl.trim());
      const localDevelopment = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      if (url.protocol !== "https:" && !(localDevelopment && url.protocol === "http:")) {
        throw new Error("The map embed URL must use HTTPS.");
      }
      url.searchParams.set("embed", "1");
      worldMapEmbedUrl = url.toString();
      worldMapConfigStatus = "MAP CONFIGURED";
    }
  } catch (error) {
    worldMapEmbedUrl = "";
    worldMapConfigStatus = "MAP CONFIGURATION UNAVAILABLE";
    console.warn("Urban Alchemy world map:", error);
  }
  if (activeModule === "world" && selectedTab === "Overview") render();
}

function instrumentConsole(id: ModuleId): string {
  const item = moduleById(id);
  const sections = id === "communications"
    ? ["Inbox", "Messages", "Forums", "Announcements", "Channels"]
    : [...new Set([...moduleScreens[id].readout, ...moduleScreens[id].inputs])];
  const descriptions: Record<string, string> = {
    "Overview": "A clear view of this instrument and its current state.",
    "Patches": "Explore local worlds, places, and community activity.",
    "Places": "Find places and points of interest across the world.",
    "Layers": "Choose the information shown across the world map.",
    "For you": "Discover opportunities selected for your interests.",
    "Unexpected": "Follow an unexpected thread into something new.",
    "Nearby": "Explore activity and opportunities around you.",
    "Discover": id === "player" ? "Find and connect with players across Urban Alchemy." : "Find quests to explore, join, and experience.",
    "My quests": "Return to quests you have joined and your progress.",
    "Hosted": "Manage the quests and experiences you host.",
    "Create": "Build a new quest in one focused workspace.",
    "Explore": "Find guilds, communities, and shared projects.",
    "My guilds": "Visit the guilds you belong to and help coordinate.",
    "Inbox": "See incoming invitations, updates, and notifications.",
    "Messages": "Open private and group conversations.",
    "Forums": "Join discussions and create shared knowledge.",
    "Announcements": "Read important news from across the platform.",
    "Channels": "Find ongoing spaces for coordination.",
    "Balloons": "View your balloons and collectible items.",
    "Achievements": "Review milestones and things you have accomplished.",
    "Rewards": "See your SCAF balance and reward history.",
    "Profile": "View your player identity and activity.",
    "Feed": "Read updates from players you follow.",
    "Identity": "Review your persistent player identity.",
    "Privacy": "Understand your information and privacy controls.",
    "Settings": "Manage your account and profile settings.",
    "Devices": "Review your signed-in devices and sessions.",
    "Leaderboard": "Recognize the people and contributions shaping Urban Alchemy."
  };
  const symbols: Record<string, string> = {
    "Overview":"⌂","Patches":"◇","Places":"⌖","Layers":"▤","For you":"✧","Unexpected":"✳","Nearby":"◎",
    "Discover":"⌕","My quests":"✓","Hosted":"⚑","Create":"＋","Explore":"⌕","My guilds":"♧",
    "Inbox":"▣","Messages":"✉","Forums":"▤","Announcements":"◉","Channels":"▥",
    "Balloons":"◌","Achievements":"✦","Rewards":"◇","Profile":"◉","Feed":"▤",
    "Identity":"⌑","Privacy":"◈","Settings":"⚙","Devices":"▣","Leaderboard":"✦"
  };
  const orderedSections = orderedItems(id, sections.map(tab => ({ id: tab, tab })));
  const tiles = orderedSections.map(({ tab }, index) => `
    <button type="button" class="instrument-control" data-tab="${escapeHtml(tab)}" data-tile-key="${id}" data-tile-id="${escapeHtml(tab)}" style="--tile-index:${index}" aria-label="${escapeHtml(tab)}: ${escapeHtml(descriptions[tab] ?? item.description)}">
      <span class="instrument-control-index">${String(index + 1).padStart(2, "0")}</span>
      <span class="tile-icon" aria-hidden="true">${symbols[tab] ?? "◇"}</span>
      <span class="tile-copy"><strong>${escapeHtml(tab)}</strong></span>
      <span class="tile-arrow">↗</span>
      ${unreadCountForModule(id) ? `<span class="field-notification-badge" aria-label="${unreadCountForModule(id)} unread notifications">${unreadCountForModule(id) > 99 ? "99+" : unreadCountForModule(id)}</span>` : ""}
    </button>`).join("");
  const facts = sections.map(tab => `<span class="telemetry-fact"><b>${escapeHtml(tab.toUpperCase())}</b><small>${escapeHtml(descriptions[tab] ?? item.description)}</small></span>`).join("");
  const ticker = facts + facts.replaceAll('class="telemetry-fact"', 'class="telemetry-fact" aria-hidden="true"');
  const moduleIndex = String(modules.indexOf(item) + 1).padStart(2, "0");
  return `
    <section class="lobby instrument-console-page" data-instrument-console="${id}">
      <div class="welcome-row"><div><h1>THE <em>${escapeHtml(item.name.toUpperCase())}</em></h1><p class="intro">${escapeHtml(item.description)}</p></div></div>
      <div class="section-heading instrument-section-heading situation-section-heading"><div><span class="section-index">${moduleIndex} / INSTRUMENT</span><h2>${escapeHtml(item.name)} console</h2></div></div>
      <section class="situation world-state-deck" aria-label="${escapeHtml(item.name)} field console"><div class="deck-bezel">
        <div class="world-visual telemetry-visual"><div class="telemetry-landscape" aria-hidden="true"><img class="telemetry-panorama" src="${import.meta.env.BASE_URL}assets/${id === "quests" ? "quest-valley.webp" : id === "guilds" ? "guild-valley.webp" : "telemetry-valley.png"}" alt="" /></div><div class="telemetry-fact-stream" aria-label="${escapeHtml(item.name)} button descriptions"><div class="telemetry-fact-track">${ticker}</div></div></div>
        <div class="instrument-console-controls">${tiles}</div>
      </div></section>
      <div class="lobby-footnote"><span>SELECT AN INSTRUMENT CONTROL.</span><span>EVERYTHING STARTS SOMEWHERE.</span></div>
    </section>`;
}

function radioConsoleWorkspace(): string {
  const state = getRadioState();
  return `<section class="module-workspace ua-radio-console" aria-label="Background Radio listening console">
    <button class="return-button" type="button" data-action="radio-back"><span>←</span> RETURN TO FIELD CONSOLE</button>
    <div class="welcome-row module-hero"><div><span class="section-index">URBAN ALCHEMY / FIELD FREQUENCY</span><h1><em>Listening room</em></h1><p class="intro">A living soundscape from the world in progress.</p></div></div>
    <section class="ua-radio-deck" aria-label="Live audio visualization and radio instruments"><div class="ua-radio-visual-stage"><canvas id="ua-radio-visualizer" aria-label="Live audio-reactive visualization" role="img"></canvas><div class="ua-radio-visual-overlay"><span class="ua-radio-kicker">FIELD FREQUENCY / 001</span><strong class="ua-radio-track-title" data-ua-radio-title>${escapeHtml(state.title || "THE WORLD, IN RESONANCE")}</strong><span class="ua-radio-track-state" data-ua-radio-status>${state.playing ? state.paused ? "PAUSED" : "ON AIR" : "STANDBY"}</span></div></div>
    <div class="ua-radio-instrument-grid"><button class="instrument-control" type="button" data-ua-radio-previous ${state.playing ? "" : "disabled"}><span class="instrument-control-index">01</span><span class="tile-icon">|◀</span><span class="tile-copy"><strong>Previous</strong><small>PREVIOUS TRACK</small></span></button>
    <button class="instrument-control" type="button" data-ua-radio-playback ${state.playing ? "" : "disabled"}><span class="instrument-control-index">02</span><span class="tile-icon ua-radio-playback-icon">${state.paused ? "▶" : "Ⅱ"}</span><span class="tile-copy"><strong>${state.paused ? "Play" : "Pause"}</strong><small>PLAYBACK</small></span></button>
    <button class="instrument-control" type="button" data-ua-radio-next ${state.playing ? "" : "disabled"}><span class="instrument-control-index">03</span><span class="tile-icon">▶|</span><span class="tile-copy"><strong>Next</strong><small>NEXT TRACK</small></span></button>
    <button class="instrument-control" type="button" data-ua-radio-toggle aria-pressed="${state.playing}"><span class="instrument-control-index">04</span><span class="tile-icon">◉</span><span class="tile-copy"><strong>${state.playing ? "Radio on" : "Start radio"}</strong><small>STATION POWER</small></span></button>
    <label class="instrument-control ua-radio-volume-tile"><span class="instrument-control-index">05</span><span class="tile-icon">◖</span><span class="tile-copy"><strong>Volume</strong><small>OUTPUT LEVEL</small><input type="range" min="0" max="100" value="28" data-ua-radio-volume aria-label="Radio volume"></span></label>
    <div class="instrument-control ua-radio-station-tile"><span class="instrument-control-index">06</span><span class="tile-icon">◎</span><span class="tile-copy"><strong>Field frequency</strong><small data-ua-radio-station>${state.kind === "dj" ? "STATION VOICE" : state.kind === "music" ? "MUSIC TRANSMISSION" : "AWAITING SIGNAL"}</small></span></div></div></section>
    <p class="lobby-footnote"><span>LISTEN CLOSELY.</span><span>THE WORLD HAS A FREQUENCY.</span></p></section>`;
}

function workspace(id: ModuleId): string {
  const item = moduleById(id);
  const sections = [...new Set([...moduleScreens[id].readout, ...moduleScreens[id].inputs])];
  const hasConsole = sections.length > 1;
  if (selectedTab === "Console" && hasConsole) return instrumentConsole(id);

  const activeTab = selectedTab === "Console" ? sections[0] : selectedTab;
  const moduleIndex = String(modules.indexOf(item) + 1).padStart(2, "0");
  const content = renderInstrumentSection(id, activeTab);
  return `
    <section class="module-workspace instrument-utility-workspace" data-module-utility="${id}" data-utility="${escapeHtml(activeTab)}">
      <button class="return-button" data-action="${hasConsole ? "return-to-console" : "home"}"><span>←</span> ${hasConsole ? "RETURN TO " + escapeHtml(item.name.toUpperCase()) + " CONSOLE" : "RETURN TO LOBBY"}</button>
      <div class="welcome-row module-hero"><div><span class="section-index">${moduleIndex} / ${escapeHtml(item.eyebrow)}</span><h1><em>${escapeHtml(activeTab)}</em></h1><p class="intro">${escapeHtml(workspaceDescription(id, activeTab))}</p></div></div>
      <section class="instrument-utility-content" aria-label="${escapeHtml(activeTab)} utility">
        ${content}
      </section>
    </section>`;
}

function workspaceHeading(id: ModuleId, tab: string): string {
  const headings: Partial<Record<ModuleId, string>> = {
    world: "The world is bigger than the map.",
    telemetry: "The pulse of the world, in view.",
    "hall-of-fame": "A living record of what we do together.",
    discovery: "Follow the thread.",
    quests: "Shared purpose. Open possibilities.",
    guilds: "Find your people. Make something happen.",
    communications: selectedTab === "Forums" ? "Ideas deserve a place to develop." : "Connection is a practice.",
    inventory: "A record of the things you've set in motion.",
    player: "Your identity. Your participation. Your choices.",
  };
  return tab === "Create" ? "Put a new possibility into the world." : tab === "Nearby" ? "What's happening around you?" : headings[id] ?? "Explore the world.";}

function forumGuildContextMarkup(forum: CommunicationForum): string {
  if (!forum.guilds.length) return '<span class="guild-kicker">INDEPENDENT COMMUNICATIONS FORUM</span>';
  return forum.guilds.map(link => link.guild ? `<div class="forum-guild-context"><span class="guild-kicker">${link.is_primary ? "GUILD HOME / GENERAL FORUM" : "LINKED GUILD FORUM"}</span><button class="guild-back" data-guild-context="${escapeHtml(link.guild_id)}">← RETURN TO ${escapeHtml(link.guild.name.toUpperCase())}</button></div>` : "").join("");
}

function communicationsWorkspace(tab: string): string {
  if (tab === "Messages") {
    const otherIds = [...new Set(directMessages.map(m => m.sender_id === playerId ? m.recipient_id : m.sender_id))];
    const threadIds = otherIds.sort((a,b) => (directMessages.filter(m=>m.sender_id===b||m.recipient_id===b).at(-1)?.created_at||"").localeCompare(directMessages.filter(m=>m.sender_id===a||m.recipient_id===a).at(-1)?.created_at||""));
    const activePlayer = messagePlayers[activeMessagePlayerId];
    const activeGroup = groupConversations.find(g=>g.id===activeGroupId);
    const directHistory = directMessages.filter(m=>m.sender_id===activeMessagePlayerId||m.recipient_id===activeMessagePlayerId);
    const conversationRows = [
      ...groupConversations.map(g => ({ activity: g.updated_at, markup: `<button class="messenger-thread messenger-group-thread ${g.id===activeGroupId?"is-active":""}" data-group-thread="${g.id}"><span class="messenger-avatar messenger-group-avatar">◎</span><span class="messenger-thread-copy"><strong>${escapeHtml(g.name)}</strong><small>GROUP CONVERSATION</small><span>Updated ${new Date(g.updated_at).toLocaleString()}</span></span></button>` })),
      ...threadIds.map(id => { const person=messagePlayers[id]; const latest=directMessages.filter(m=>m.sender_id===id||m.recipient_id===id).at(-1)!; return { activity: latest.created_at, markup: `<button class="messenger-thread ${id===activeMessagePlayerId&&!activeGroupId?"is-active":""}" data-message-thread="${id}">${messengerAvatar(person,38)}<span class="messenger-thread-copy"><strong>${escapeHtml(person?.display_name||"Player")}</strong><small>${escapeHtml(person?.handle?"@"+person.handle:"PLAYER")}</small><span>${escapeHtml(latest.body.slice(0,72))}</span></span></button>` }; })
    ].sort((a,b) => b.activity.localeCompare(a.activity));
    const conversationRowsMarkup = conversationRows.map(row => row.markup).join("");
    const composerModal = composeOpen ? `<div id="messenger-compose-backdrop" data-compose-dismiss><section id="messenger-compose-modal" role="dialog" aria-modal="true" aria-labelledby="messenger-compose-title"><div><strong id="messenger-compose-title">NEW MESSAGE</strong><button type="button" data-action="close-compose" aria-label="Close message composer">×</button></div><form id="message-new-form"><label>TO<input name="handles" id="messenger-recipient-input" maxlength="320" autocomplete="off" placeholder="@playerhandle" required></label><div id="messenger-player-suggestions" hidden></div><small>Separate multiple player handles with commas to start a group conversation.</small><label>MESSAGE<textarea name="body" id="messenger-initial-message" rows="5" maxlength="4000" placeholder="Write your message…" required></textarea></label><button class="guild-primary" type="submit">SEND MESSAGE ↗</button></form></section></div>` : "";
    const history = activeGroupId ? groupMessages.map(m=>{const sender=groupPlayers[m.sender_id];return `<article class="messenger-message-row ${m.sender_id===playerId?"is-mine":""}">${messengerAvatar(sender,30)}<div class="messenger-bubble ${m.sender_id===playerId?"is-mine":""}"><p>${escapeHtml(m.body)}</p><small>${escapeHtml(sender?.display_name||"PLAYER")} · ${new Date(m.created_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</small></div></article>`;}).join("") : directHistory.map(m=>{const sender=m.sender_id===playerId?currentPlayerProfile:messagePlayers[m.sender_id];return `<article class="messenger-message-row ${m.sender_id===playerId?"is-mine":""}">${messengerAvatar(sender,30)}<div class="messenger-bubble ${m.sender_id===playerId?"is-mine":""}"><p>${escapeHtml(m.body)}</p><small>${escapeHtml(sender?.display_name||(m.sender_id===playerId?playerDisplayName:"PLAYER"))} · ${new Date(m.created_at).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</small></div></article>`;}).join("");
    const currentTitle = activeGroupId ? activeGroup?.name||"Group conversation" : activePlayer?.display_name||"";
    const active = activeGroupId ? Boolean(activeGroup) : Boolean(activeMessagePlayerId);
    return `<section class="workspace-content panel messenger-workspace messenger-modern">
      ${active ? "" : `<div class="content-kicker">COMMUNICATIONS / MESSAGES</div>
      <div class="messenger-heading"><div><h2>Recent conversations.</h2><p class="workspace-lead">Pick up where you left off with the people and groups you are talking with.</p></div></div>`}
      ${active ? `<div class="messenger-single-view">
        <div class="messenger-person"><button class="messenger-back-to-list" type="button" data-messenger-back aria-label="Back to conversations" title="Back to conversations"><span aria-hidden="true">←</span><span>Conversations</span></button><div class="messenger-person-identity">${activeGroupId?`<span class="messenger-group-avatar-stack">${Object.values(groupPlayers).map(person=>messengerAvatar(person,34)).join("")}</span>`:messengerAvatar(activePlayer,42)}<span><strong>${escapeHtml(currentTitle)}</strong><small>${activeGroupId?"GROUP CONVERSATION":escapeHtml(activePlayer?.handle?"@"+activePlayer.handle:"PLAYER")}</small></span></div></div>
        <div class="messenger-messages" id="messenger-messages">${history||'<div class="guild-empty">This is the beginning of the conversation.</div>'}</div>
        <div class="messenger-typing" id="messenger-typing" ${remotePlayerTyping ? "" : "hidden"}><i></i><i></i><i></i><span>typing</span></div>
        <form id="${activeGroupId?"group-message-send-form":"message-send-form"}" class="messenger-compose"><button class="messenger-new-conversation" type="button" data-action="compose" aria-label="Start a new conversation" title="Start a new conversation"><span aria-hidden="true">＋</span></button><textarea name="body" rows="1" maxlength="4000" placeholder="${activeGroupId?"Message the group…":"Write a message…"}" required></textarea><button class="messenger-send-button" type="submit" aria-label="Send message" title="Send message"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 2.5 14 21l-3.8-7.2L2.5 10 21.5 2.5Z"/><path d="M21.5 2.5 10.2 13.8"/></svg></button></form>
      </div>` : `<div class="messenger-directory">
        <div class="messenger-list-heading"><span>RECENT CONVERSATIONS</span><small>${conversationRows.length} THREADS · NEWEST FIRST</small></div>
        <div class="messenger-thread-list">${conversationRowsMarkup}${!conversationRowsMarkup?'<div class="guild-empty">No conversations yet. Start one to begin.</div>':""}</div>
        <div class="messenger-directory-footer"><span>Need to reach someone?</span><button class="guild-primary" type="button" data-action="compose">NEW MESSAGE ↗</button></div>
      </div>`}
      ${composerModal}${identityKind!=="EMAIL-LINKED PLAYER"?'<p class="guild-hint">Link a verified email to send messages and create groups.</p>':""}</section>`;
  }
  if (tab === "Inbox") {
    return `<section class="workspace-content panel"><div class="content-kicker">COMMUNICATIONS / INBOX</div><h2>Your incoming signals.</h2><p class="workspace-lead">Notifications from across Urban Alchemy arrive here. Discussion history remains in its forum; this inbox points you back to the activity.</p>${communicationsNotifications.some(item => !item.read_at) ? `<button class="notification-clear-all" data-clear-notifications>CLEAR ALL UNREAD (${communicationsNotifications.filter(item => !item.read_at).length})</button>` : ""}${communicationsNotifications.length ? communicationsNotifications.map(item=>`<article class="guild-home-card"><span class="guild-kicker">${escapeHtml(item.module_key.toUpperCase())} / ${escapeHtml(item.event_type.toUpperCase())}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.body)}</p><small>${new Date(item.created_at).toLocaleString()}${item.read_at ? " · READ" : " · UNREAD"}</small>${item.payload.forum_id && item.payload.topic_id ? `<button class="guild-inline-action" data-notification-forum="${escapeHtml(String(item.payload.forum_id))}" data-notification-topic="${escapeHtml(String(item.payload.topic_id))}" data-notification-id="${item.id}">OPEN DISCUSSION ↗</button>` : ""}${item.event_type === "player_followed" && item.payload.follower_id ? `<button class="guild-inline-action" data-player-profile="${escapeHtml(String(item.payload.follower_id))}" data-notification-id="${item.id}">VIEW PLAYER ↗</button>` : ""}${item.event_type === "direct_message" && item.payload.sender_id ? `<button class="guild-inline-action" data-message-thread="${escapeHtml(String(item.payload.sender_id))}">OPEN MESSAGE ↗</button>` : ""}${notificationSourceActionMarkup(item)}</article>`).join("") : '<div class="guild-empty">No incoming signals. When someone has something to share, you will find it here.</div>'}</section>`;
  }
  if (tab !== "Forums") {
    const copy: Record<string, { title: string; body: string; items: string[] }> = {
      Inbox: { title: "Your incoming signals.", body: "Notifications and direct conversations will meet here. The shared player inbox remains separate from forum history.", items: ["Personal notifications", "Direct conversations", "Mentions and replies"] },
      Channels: { title: "Coordinate in the moment.", body: "Channels are for ongoing, real-time coordination. They remain distinct from persistent forum discussions.", items: ["Guild coordination channels", "Quest and project channels", "Independent channel access"] },
      Announcements: { title: "Important things, clearly heard.", body: "Announcements are broadcast communications, not ordinary discussion threads.", items: ["Guild announcements", "Platform notices", "Invitations and public calls"] }
    };
    const section = copy[tab] ?? copy.Inbox;
    return `<section class="workspace-content panel"><div class="content-kicker">COMMUNICATIONS / ${escapeHtml(tab.toUpperCase())}</div><h2>${section.title}</h2><p class="workspace-lead">${section.body}</p><div class="feature-list">${section.items.map((item,i)=>`<div class="feature-row"><span>0${i+1}</span><p>${item}</p><span>↗</span></div>`).join("")}</div><div class="prototype-note"><span class="note-mark">i</span><p><strong>Shared foundation</strong><br/>This area will use the same Communications identity, authorization and delivery contracts as Forums. It is not a separate messaging system.</p></div></section>`;
  }
  const forum = communicationsForums.find(item => item.id === communicationsForumId);
  if (!forum) {
    const linkedForums = communicationsForums.filter(item => item.guilds.length);
    const groups = new Map<string, { name: string; forums: CommunicationForum[] }>();
    for (const item of linkedForums) for (const link of item.guilds) if (link.guild) {
      const group = groups.get(link.guild_id) ?? { name: link.guild.name, forums: [] };
      if (!group.forums.some(existing => existing.id === item.id)) group.forums.push(item);
      groups.set(link.guild_id, group);
    }
    const guildSections = Array.from(groups.entries()).map(([guildId, group]) => `<section class="forum-origin-group"><div class="forum-origin-heading"><span class="guild-kicker">GUILD / ${escapeHtml(group.name.toUpperCase())}</span><button class="guild-inline-action" data-guild-context="${escapeHtml(guildId)}">OPEN GUILD HOME ↗</button></div>${group.forums.map(item=>`<button class="guild-card" data-comms-forum="${item.id}"><span class="guild-card-mark">⌘</span><span class="guild-card-copy"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.description)}</span><small>${item.guilds.some(link=>link.is_primary) ? "GENERAL FORUM" : "GUILD FORUM"} · ${item.access_mode === "public" ? "PUBLIC" : "RESTRICTED"} · OPEN ↗</small></span></button>`).join("")}</section>`).join("");
    const independent = communicationsForums.filter(item => !item.guilds.length);
    const independentSection = independent.length ? `<section class="forum-origin-group"><div class="forum-origin-heading"><span class="guild-kicker">INDEPENDENT FORUMS</span></div>${independent.map(item=>`<button class="guild-card" data-comms-forum="${item.id}"><span class="guild-card-mark">▤</span><span class="guild-card-copy"><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.description)}</span><small>${item.access_mode === "public" ? "PUBLIC FORUM" : "RESTRICTED FORUM"} · OPEN ↗</small></span></button>`).join("")}</section>` : "";
    return `<section class="workspace-content panel conversation-studio"><div class="content-kicker">COMMUNICATIONS / FORUMS</div><div class="conversation-studio-heading"><div><h2>Conversations that can grow.</h2><p class="workspace-lead">Guild forums live with their Guilds. Independent forums have their own home. Both use the same Communications system.</p></div><span class="conversation-count">${communicationsForums.length} SPACES</span></div>${communicationsError ? `<p role="alert">${escapeHtml(communicationsError)}</p>` : ""}<div class="conversation-directory"><div class="conversation-directory-list">${guildSections}${independentSection}${!communicationsForums.length ? '<div class="guild-empty">No forums are available to this player yet.</div>' : ""}</div><aside class="conversation-compose-panel conversation-create-forum"><span class="guild-kicker">CREATE A NEW SPACE</span><h3>Independent forum</h3><p>For a subject or community that does not belong to one Guild.</p>${identityKind === "EMAIL-LINKED PLAYER" ? `<form id="comms-forum-form" class="conversation-composer"><label for="comms-forum-name">FORUM NAME</label><input id="comms-forum-name" name="name" maxlength="80" required placeholder="A subject, community or shared interest"><label for="comms-forum-description">DESCRIPTION</label><textarea id="comms-forum-description" name="description" rows="4" maxlength="1000" placeholder="What belongs in this space?"></textarea><small>Independent forums are public by default.</small><button class="guild-primary" type="submit">CREATE FORUM ↗</button></form>` : '<p class="guild-hint">Sign up with a verified email to create an independent forum.</p>'}</aside></div></section>`;
  }
  const topic = communicationsTopics.find(item => item.id === communicationsTopicId);
  if (topic) return `<section class="workspace-content panel conversation-studio conversation-topic-studio"><div class="conversation-studio-heading"><div><button class="conversation-back" data-comms-back="forum">← ${escapeHtml(forum.name)}</button>${forumGuildContextMarkup(forum)}<div class="content-kicker">COMMUNICATIONS / DISCUSSION</div><h2>${escapeHtml(topic.title)}</h2><p class="workspace-lead">A persistent conversation · ${communicationsPosts.length} ${communicationsPosts.length === 1 ? "contribution" : "contributions"}</p></div></div><div class="conversation-thread"><div class="conversation-history" aria-label="Discussion posts">${communicationsPosts.map((post,i)=>`<article class="conversation-post forum-message" data-forum-post="${post.id}" data-post-topic="${post.topic_id}" data-post-can-edit="${playerId === post.author_id}"><div class="conversation-post-meta"><span>${renderPlayerActionTrigger(post.author_id, communicationsAuthorProfiles[post.author_id]?.display_name || "Player", communicationsAuthorProfiles[post.author_id]?.handle, communicationsAuthorProfiles[post.author_id]?.avatar_path)}</span><small>${new Date(post.created_at).toLocaleString()}${post.edited_at ? " · EDITED" : ""}</small></div><p>${escapeHtml(post.body)}</p></article>`).join("") || '<div class="guild-empty">The conversation is ready for its first contribution.</div>'}</div>${identityKind === "EMAIL-LINKED PLAYER" && topic.status === "open" ? `<form id="comms-reply-form" class="conversation-composer"><label for="comms-reply-body">YOUR REPLY</label><textarea id="comms-reply-body" name="body" rows="3" maxlength="10000" required placeholder="Add a thought, answer, or useful next step…"></textarea><div class="conversation-compose-footer"><small>Keep the conversation moving.</small><button class="guild-primary" type="submit">POST REPLY ↗</button></div></form>` : '<p class="guild-hint conversation-locked">This discussion is closed or your account cannot reply.</p>'}</div></section>`;
  return `<section class="workspace-content panel conversation-studio"><div class="conversation-studio-heading"><div><button class="conversation-back" data-comms-back="list">← ALL FORUMS</button>${forumGuildContextMarkup(forum)}<div class="content-kicker">COMMUNICATIONS / FORUM</div><h2>${escapeHtml(forum.name)}</h2><p class="workspace-lead">${escapeHtml(forum.description)}</p></div><span class="conversation-count">${communicationsTopics.length} TOPICS</span></div><div class="conversation-browser"><div class="conversation-list-panel"><div class="conversation-panel-heading"><span class="guild-kicker">DISCUSSIONS</span><span>SELECT A TOPIC TO READ</span></div><div class="conversation-topic-list">${communicationsTopics.map(item=>`<button class="conversation-topic guild-card" data-comms-topic="${item.id}"><span class="conversation-topic-mark">◇</span><span class="guild-card-copy"><strong>${escapeHtml(item.title)}</strong><small>${item.status.toUpperCase()} · UPDATED ${new Date(item.last_activity_at).toLocaleString()}</small></span><span class="conversation-topic-arrow">›</span></button>`).join("") || '<div class="guild-empty">No discussions yet. Start the first one.</div>'}</div></div><aside class="conversation-compose-panel"><span class="guild-kicker">ADD TO THIS FORUM</span><h3>Start a discussion</h3><p>Give your question or idea a clear title and enough context for others to join in.</p>${identityKind === "EMAIL-LINKED PLAYER" ? `<form id="comms-topic-form" class="conversation-composer"><label for="comms-topic-title">DISCUSSION TITLE</label><input id="comms-topic-title" name="title" maxlength="140" required placeholder="What would you like to discuss?"><label for="comms-topic-body">OPENING THOUGHT</label><textarea id="comms-topic-body" name="body" rows="5" maxlength="10000" required placeholder="Set the scene. What should people know?"></textarea><button class="guild-primary" type="submit">PUBLISH DISCUSSION ↗</button></form>` : '<p class="guild-hint">An email-linked player account is required to start a discussion.</p>'}</aside></div></section>`;
}


function messengerAvatar(person?: { display_name?: string | null; handle?: string | null; avatar_path?: string | null } | null, size = 36): string {
  const initial = (person?.display_name || person?.handle || "P").trim().slice(0, 1).toUpperCase();
  const src = person?.avatar_path ? getPlayerAssetUrl(person.avatar_path) : "";
  return `<span class="messenger-avatar" style="--avatar-size:${size}px">${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : `<span>${escapeHtml(initial)}</span>`}</span>`;
}

function stopMessengerTypingPresence(): void {
  typingPresenceGeneration++; typingComposerFocused = false; remotePlayerTyping = false;
  const previous = typingPresence; typingPresence = null;
  if (previous) void previous.leave().catch(() => undefined);
}

function startMessengerTypingPresence(conversationId: string): void {
  const generation = ++typingPresenceGeneration;
  const previous = typingPresence; typingPresence = null;
  void (async () => {
    if (previous) await previous.leave();
    if (generation !== typingPresenceGeneration) return;
    const channel = await joinGroupTypingPresence(conversationId, typing => {
      if (generation !== typingPresenceGeneration) return;
      remotePlayerTyping = typing;
      const indicator = document.querySelector<HTMLElement>("#messenger-typing");
      if (indicator) indicator.hidden = !typing;
    });
    if (generation !== typingPresenceGeneration) { await channel.leave(); return; }
    typingPresence = channel;
    if (typingComposerFocused) await channel.setTyping(true);
  })().catch(error => { if (generation === typingPresenceGeneration) console.warn("Messenger typing presence unavailable:", error); });
}
function openDirectMessageThread(selectedPlayerId: string): void {
  if (!selectedPlayerId || selectedPlayerId === playerId) return;
  stopMessengerTypingPresence();
  activeMessagePlayerId = selectedPlayerId;
  activeGroupId = "";
  if (groupRealtimeChannel) {
    void requireSupabase().removeChannel(groupRealtimeChannel);
    groupRealtimeChannel = null;
  }
  headerMenuOpen = null;
  navigateToModule("communications", "Messages");
  void loadMessenger().then(() => {
    if (activeMessagePlayerId !== selectedPlayerId) return;
    void markDirectMessagesRead(selectedPlayerId).catch(() => undefined);
    const pair = [playerId, selectedPlayerId].sort().join(":");
    render();
    startMessengerTypingPresence("direct-" + pair);
  }).catch(error => {
    rememberProblemError("APP ACTION", error);
    notice = error instanceof Error ? error.message : "Could not open message thread.";
    render();
  });
}

async function loadMessenger(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  if (!requestedPlayerId) return;
  try {
    const nextDirectMessages = await listDirectMessages();
    const nextGroupConversations = await listMyGroupConversations();
    const otherIds = [...new Set(nextDirectMessages.map(message => message.sender_id === requestedPlayerId ? message.recipient_id : message.sender_id))];
    const nextMessagePlayers = await listMessagePlayers(otherIds);
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    directMessages = nextDirectMessages;
    groupConversations = nextGroupConversations;
    messagePlayers = nextMessagePlayers;
    // Keep the selected conversation ID even if profile visibility prevents loading its card details.
    // The thread is authorized by the direct-message relationship, not by profile-directory visibility.
    if (!messageRealtimeChannel && playerId) messageRealtimeChannel = subscribeToDirectMessages(requestedPlayerId, message => {
      if (generation !== playerStateGeneration || (message.sender_id !== playerId && message.recipient_id !== playerId)) return;
      void loadMessenger().then(() => { if (activeModule === "communications" && selectedTab === "Messages") render(); });
      void refreshNotificationFeed();
    });
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    rememberProblemError("COMMUNICATIONS ACTION", error); communicationsError = error instanceof Error ? error.message : "Messages could not be loaded.";
  }
}

async function loadCommunicationsInbox(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  try {
    const nextNotifications = await listMyNotifications(100);
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    communicationsNotifications = nextNotifications;
    notificationFeed = nextNotifications;
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    rememberProblemError("COMMUNICATIONS ACTION", error); communicationsError = error instanceof Error ? error.message : "Inbox could not be loaded.";
  }
}
async function loadCommunicationsForums(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  try {
    const nextForums = await listAccessibleForums();
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    communicationsForums = nextForums;
    communicationsError = "";
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    rememberProblemError("COMMUNICATIONS ACTION", error); communicationsError = error instanceof Error ? error.message : "Forums could not be loaded.";
  }
}
async function clearForumRealtime(): Promise<void> {
  if (!forumRealtimeChannel) return;
  const channel = forumRealtimeChannel;
  forumRealtimeChannel = null;
  await unsubscribeFromChannel(channel);
}
async function openCommunicationsForum(id: string): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  await clearForumRealtime();
  if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
  const nextTopics = await listForumTopics(id);
  if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
  communicationsForumId = id;
  communicationsTopicId = "";
  communicationsPosts = [];
  communicationsTopics = nextTopics;
}
async function openCommunicationsTopic(id: string): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  await clearForumRealtime();
  if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
  const nextPosts = await listForumPosts(id);
  const nextProfiles = await getForumAuthorProfiles(nextPosts.map(post => post.author_id));
  if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
  communicationsTopicId = id;
  communicationsPosts = nextPosts;
  communicationsAuthorProfiles = nextProfiles;
  forumRealtimeChannel = subscribeToForumTopicPosts(id, () => {
    void listForumPosts(id).then(async posts => {
      const profiles = await getForumAuthorProfiles(posts.map(post => post.author_id));
      if (generation === playerStateGeneration && requestedPlayerId === playerId && communicationsTopicId === id) {
        communicationsPosts = posts;
        communicationsAuthorProfiles = profiles;
        render();
      }
    }).catch(error => console.warn("Forum realtime refresh:", error));
  });
}

function workspaceDescription(id: ModuleId, tab: string): string {
  if (tab === "Create") return "Design an invitation for other people to participate. Keep it clear, welcoming, and possible.";
  if (tab === "My quests") return "The things you've chosen to take part in, all in one place.";
  if (tab === "Hosted") return "Experiences and activities you've brought into the world.";
  return moduleById(id).description;
}

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}


function devicesContent(): string {
  if (identityKind !== "EMAIL-LINKED PLAYER") {
    return "<section class='workspace-content panel'><div class='content-kicker'>PLAYER / DEVICES & SESSIONS</div><h2>Secure your player identity first.</h2><p class='workspace-lead'>Link an email to make this player account available across devices. Guest progress currently belongs to this browser.</p><button class='registration-open' data-action='open-signup'>SIGN UP <span>↗</span></button></section>";
  }
  const rows = playerSessions.map((session) => {
    const ua = session.user_agent || "Unknown device or browser";
    const platform = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "Device";
    const browser = /Edg\//i.test(ua) ? "Edge" : /Firefox\//i.test(ua) ? "Firefox" : /Chrome\//i.test(ua) ? "Chrome" : /Safari\//i.test(ua) ? "Safari" : "Browser";
    const date = new Date(session.last_active_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
    return "<div class='session-row'><div class='session-device'><strong>" + browser + " · " + platform + "</strong><small>Last refreshed " + escapeHtml(date) + "</small><small class='session-agent'>" + escapeHtml(ua.slice(0, 130)) + "</small></div><span class='session-state'>" + (session.is_current ? "THIS DEVICE" : "OTHER DEVICE") + "</span></div>";
  }).join("");
  return "<section class='workspace-content panel'><div class='content-kicker'>PLAYER / DEVICES & SESSIONS</div><h2>Your signed-in devices.</h2><p class='workspace-lead'>Your account can stay signed in on multiple devices at once. Sessions are listed by browser/device information supplied by the browser.</p>" +
    (sessionsError ? "<p class='session-error' role='alert'>" + escapeHtml(sessionsError) + "</p>" : "") +
    (sessionsLoading ? "<p class='identity-note'>Loading sessions…</p>" : rows || "<p class='identity-note'>No session records were returned.</p>") +
    "<div class='session-actions'><button class='registration-open' data-action='refresh-sessions'>REFRESH LIST <span>↻</span></button><button class='registration-open danger-action' data-action='signout-others'>SIGN OUT ALL OTHER DEVICES <span>↗</span></button></div>" +
    "<p class='session-disclaimer'>Signing out other devices revokes their refresh sessions. Existing access tokens can remain usable until they expire (typically within your project's configured JWT lifetime). Supabase currently supports signing out all other sessions together, not selecting one individual session from this list.</p></section>";
}

async function refreshPlayerSessions(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  if (!requestedPlayerId) return;
  sessionsLoading = true;
  sessionsError = "";
  render();
  try {
    const nextSessions = await listMySessions();
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    playerSessions = nextSessions;
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    sessionsError = error instanceof Error ? error.message : "Could not load sessions.";
  } finally {
    if (generation === playerStateGeneration) {
      sessionsLoading = false;
      if (activeModule === "player") render();
    }
  }
}

async function loadPlayerDirectory(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  playerDirectoryLoading = true;
  playerDirectoryError = "";
  render();
  try {
    const nextPlayers = await listDiscoverablePlayers(requestedPlayerId);
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    discoverablePlayers = nextPlayers;
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    playerDirectoryError = error instanceof Error ? error.message : "The player directory could not be loaded.";
  } finally {
    if (generation === playerStateGeneration) {
      playerDirectoryLoading = false;
      if (activeModule === "player" && selectedTab === "Discover") render();
    }
  }
}

async function loadPlayerFeed(): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  playerFeedLoading = true; playerFeedError = ""; render();
  try {
    let associations = playerAssociations;
    if (!associations) {
      const [followers, following] = await Promise.all([listMyPlayerFollowers(), listMyPlayerFollowing()]);
      if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
      associations = { followers, following };
      playerAssociations = associations;
    }
    const nextFeed = await listPlayerFeed(associations.following.map(person => person.id));
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    playerFeed = nextFeed;
  } catch (error) {
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    playerFeedError = error instanceof Error ? error.message : "The player feed could not be loaded.";
  } finally {
    if (generation === playerStateGeneration) {
      playerFeedLoading = false;
      if (activeModule === "player" && selectedTab === "Feed") render();
    }
  }
}

async function loadPlayerProfile(id: string): Promise<void> {
  const generation = playerStateGeneration;
  const requestedPlayerId = playerId;
  playerProfileLoading = true;
  playerAssociationsLoading = id === playerId;
  viewedPlayerFollowing = false;
  playerAssociationsError = "";
  if (id !== playerId) playerAssociations = null;
  render();
  try {
    const nextProfile = await getPublicPlayerProfile(id);
    const nextUpdates = await listPlayerUpdates(id);
    if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
    viewedPlayerProfile = nextProfile;
    playerUpdates = nextUpdates;
    if (id !== playerId) {
      try {
        const following = await isFollowingPlayer(id);
        if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
        viewedPlayerFollowing = following;
      } catch (error) { console.warn("Could not read follow state:", error); }
    }
    if (id === playerId) {
      try {
        const [followers, following] = await Promise.all([
          listMyPlayerFollowers(),
          listMyPlayerFollowing()
        ]);
        if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
        playerAssociations = { followers, following };
      } catch (error) {
        if (generation !== playerStateGeneration || requestedPlayerId !== playerId) return;
        playerAssociationsError = error instanceof Error ? error.message : "Associations could not be loaded.";
      }
    }
  } finally {
    if (generation === playerStateGeneration) {
      playerProfileLoading = false;
      playerAssociationsLoading = false;
      render();
    }
  }
}

async function applyPlatformState(): Promise<void> {
  const previousPlayerId = playerId;
  const previousIdentityKind = identityKind;
  const platform = await initializePlatform();
  platformStatus = platform.status;
  accountDeactivated = platform.status === "ACCOUNT DEACTIVATED";
  deactivatedSessionAvailable = platform.canReactivate;
  playerDisplayName = platform.profile?.display_name || "PLAYER";
  playerHandle = platform.profile?.handle || "";
  currentPlayerProfile = platform.profile as (PlayerProfile & { cover_path?: string | null }) | null;
  if (platform.playerId && !accountDeactivated) { try { currentPlayerProfile = await getPublicPlayerProfile(platform.playerId); } catch { /* profile migration may not yet be applied */ } }
  playerId = platform.playerId ?? "";
  if (playerId && !accountDeactivated) startPlayerPresence(playerId);
  else stopPlayerPresence();
  if (previousPlayerId !== playerId) await clearPlayerRealtime();
  if (previousPlayerId !== playerId && !accountDeactivated) await loadInstrumentTileOrders();
  accountEmail = platform.email ?? "";
  identityKind = platform.identityKind ?? "";
  if (accountDeactivated) {
    deactivatedEmail = accountEmail;
    render();
    return;
  }
  deactivatedEmail = "";
  if (previousIdentityKind !== identityKind) syncGuestSignInReminder(identityKind);

  if (playerId) {
    try {
      playerAchievementSnapshot = await loadPlayerAchievementSnapshot();
      achievementLoadError = "";
      await refreshHallOfFameLeaderboard(false);
    } catch (error) {
      playerAchievementSnapshot = null;
      achievementLoadError = error instanceof Error ? error.message : "Achievements could not be loaded.";
    }
  } else {
    playerAchievementSnapshot = null;
    hallOfFameLeaderboard = [];
    hallOfFameError = "";
    achievementLoadError = "";
    activeAwardPrompt = null;
  }
  await refreshNotificationFeed();
  startNotificationRealtime();
  render();
}

async function handleLogout(): Promise<void> {
  if (authTransitionInFlight || localSignOutInProgress) return;
  localSignOutInProgress = true;
  authTransitionInFlight = true;
  try {
    await signOutCurrentSession();
    await clearPlayerScopedState();
    await applyPlatformState();
    commitRoute(null, "Overview", true);
    notice = "Signed out. A fresh guest identity is ready on this device.";
    render();
  } catch (error) {
    rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not sign out.";
    render();
  } finally {
    authTransitionInFlight = false;
    localSignOutInProgress = false;
  }
}

function deactivatedAccountPage(): string {
  const recovery = deactivatedSessionAvailable
    ? '<button type="button" class="registration-submit" data-action="reactivate-account">REACTIVATE MY PLAYER ACCOUNT ↗</button><p class="identity-note">You are signed in with the email linked to your original player identity.</p>'
    : `<form id="login-email-form" class="registration-form"><label for="login-email">EMAIL LINKED TO YOUR PLAYER</label><input id="login-email" name="email" type="email" autocomplete="email" value="${escapeHtml(deactivatedEmail)}" placeholder="you@example.com" required /><button class="registration-submit" type="submit">SEND RECOVERY SIGN-IN LINK ↗</button></form>`;
  return `<main class="workspace-content panel account-deactivated-screen"><span class="section-index">URBAN ALCHEMY / ACCOUNT RECOVERY</span><h1>Your account is deactivated.</h1><p class="workspace-lead">Your player identity and history are safe. Nothing has been deleted. To return, sign in with the email linked to this account, then reactivate it.</p>${notice ? `<p class="identity-note" role="status">${escapeHtml(notice)}</p>` : ""}<div class="registration-panel"><p>Original player identity: <strong>${escapeHtml(deactivatedEmail || "Email-linked account")}</strong></p>${recovery}</div></main>`;
}

async function handleDeactivateAccount(): Promise<void> {
  if (authTransitionInFlight || localSignOutInProgress) return;
  if (!window.confirm("Deactivate this Urban Alchemy account? Your player identity and history will be preserved. You can recover them later by signing in with this email.")) return;
  const recoveryEmail = accountEmail;
  authTransitionInFlight = true;
  localSignOutInProgress = true;
  try {
    await deactivateMyAccount();
    const { error } = await requireSupabase().auth.signOut({ scope: "global" });
    if (error) console.warn("Account deactivated; global session revocation reported an error:", error);
    await clearPlayerScopedState();
    accountDeactivated = true;
    deactivatedSessionAvailable = false;
    deactivatedEmail = recoveryEmail;
    platformStatus = "ACCOUNT DEACTIVATED";
    activeModule = "player";
    selectedTab = "Settings";
    render();
  } catch (error) {
    rememberProblemError("APP ACTION", error);
    notice = error instanceof Error ? error.message : "Account deactivation could not be completed.";
    render();
  } finally {
    authTransitionInFlight = false;
    localSignOutInProgress = false;
  }
}

async function handleReactivateAccount(): Promise<void> {
  if (!accountDeactivated || !deactivatedSessionAvailable || authTransitionInFlight) return;
  authTransitionInFlight = true;
  try {
    await reactivateMyAccount();
    accountDeactivated = false;
    deactivatedSessionAvailable = false;
    await clearPlayerScopedState();
    await applyPlatformState();
    activeModule = null;
    selectedTab = "Overview";
    notice = "Welcome back. Your original player identity and history have been restored.";
    noticeHomeAction = false;
    render();
  } catch (error) {
    rememberProblemError("APP ACTION", error);
    notice = error instanceof Error ? error.message : "This player account could not be reactivated.";
    render();
  } finally {
    authTransitionInFlight = false;
  }
}

async function handleSignOutOthers(): Promise<void> {
  try {
    await signOutOtherSessions();
    notice = "All other device sessions have been signed out.";
    await refreshPlayerSessions();
    render();
  } catch (error) {
    rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not sign out other devices.";
    render();
  }
}

function playerActionMenuMarkup(): string {
  if (!playerActionMenu) return "";
  const target = playerActionMenu;
  const isSelf = target.id === playerId;
  const followLabel = target.loading ? "Checking…" : target.following ? "Unfollow" : "Follow";
  return `<div class="player-action-backdrop" data-player-menu-dismiss>
    <section class="player-action-dialog" role="dialog" aria-modal="true" aria-labelledby="player-action-title">
      <div class="forum-action-grip"></div><span class="guild-kicker">PLAYER / ACTIONS</span>
      <div class="player-action-identity">${target.avatar ? `<img src="${escapeHtml(target.avatar)}" alt="">` : '<span class="player-action-avatar-fallback">◉</span>'}<div><h2 id="player-action-title">${escapeHtml(target.name || "Player")}</h2>
      <p class="player-action-handle">${target.handle ? "@" + escapeHtml(target.handle) : "URBAN ALCHEMY PLAYER"}</p></div></div>
      <div class="player-action-list" role="menu">
        <button type="button" data-player-action="profile" role="menuitem"><strong>See profile</strong><small>Open this player's public page</small></button>
        <button type="button" data-player-action="follow" role="menuitem" ${isSelf || target.loading ? "disabled" : ""}><strong>${isSelf ? "This is you" : followLabel}</strong><small>${isSelf ? "Your own player identity" : target.loading ? "Loading follow status" : target.following ? "Stop following this player" : "Add this player to your follows"}</small></button>
        <button type="button" data-message-thread="${target.id}" role="menuitem"><strong>Message</strong><small>Start or continue a private conversation</small></button>
      </div>
      <button type="button" class="forum-action-cancel" data-player-menu-dismiss>Close</button>
    </section>
  </div>`;
}

async function openPlayerActionMenu(id: string, name: string, handle: string, avatar = ""): Promise<void> {
  if (!id) return;
  playerActionConfirm = null;
  playerActionMenu = { id, name: name || "Player", handle, avatar, following: null, loading: true };
  render();
  try {
    const following = await isFollowingPlayer(id);
    if (playerActionMenu?.id === id) { playerActionMenu.following = following; playerActionMenu.loading = false; render(); }
  } catch (error) {
    if (playerActionMenu?.id === id) { playerActionMenu.loading = false; rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Follow status could not be loaded."; render(); }
  }
}

async function handlePlayerAction(action: string): Promise<void> {
  const target = playerActionMenu;
  if (!target) return;
  if (action === "profile") {
    playerActionMenu = null; navigateToModule("player", "Profile"); profileEditOpen = false;
    void loadPlayerProfile(target.id).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open player profile."; render(); });
    return;
  }
  if (action !== "follow" || target.loading || target.id === playerId) return;
  playerActionConfirm = target.following ? "unfollow" : "follow";
  render();
}

async function confirmPlayerAction(): Promise<void> {
  const target = playerActionMenu;
  const action = playerActionConfirm;
  if (!target || !action || target.loading) return;
  playerActionConfirm = null;
  target.loading = true;
  render();
  try {
    if (action === "follow") { await followPlayer(target.id); target.following = true; notice = `You are now following ${target.name}.`; }
    else { await unfollowPlayer(target.id); target.following = false; notice = `You unfollowed ${target.name}.`; }
  } catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Follow action could not be completed."; }
  if (playerActionMenu?.id === target.id) { target.loading = false; render(); }
}

function playerActionConfirmMarkup(): string {
  if (!playerActionConfirm || !playerActionMenu) return "";
  const following = playerActionConfirm === "follow";
  const name = escapeHtml(playerActionMenu.name);
  return `<div class="player-confirm-backdrop"><section class="player-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="player-confirm-title"><span class="guild-kicker">PLAYER / CONFIRM ACTION</span><h2 id="player-confirm-title">${following ? "Follow this player?" : "Unfollow this player?"}</h2><p>${following ? `You will be able to recognize ${name} as someone you follow.` : `You will stop following ${name}.`}</p><div class="player-confirm-actions"><button type="button" data-player-confirm="cancel" class="player-confirm-cancel">Cancel</button><button type="button" data-player-confirm="confirm" class="player-confirm-accept">${following ? "Yes, follow" : "Yes, unfollow"}</button></div></section></div>`;
}

function forumPostDialogMarkup(): string {
  if (!forumPostDialog) return "";
  const post = forumPostDialog;
  if (forumPostDialogMode === "edit") return `
    <div class="forum-action-backdrop" data-post-dismiss>
      <section class="forum-action-dialog" role="dialog" aria-modal="true" aria-labelledby="forum-action-title">
        <div class="forum-action-grip"></div><span class="guild-kicker">COMMUNICATIONS / EDIT MESSAGE</span>
        <h2 id="forum-action-title">Make your words clearer.</h2>
        <textarea id="forum-message-editor" maxlength="10000">${escapeHtml(post.body)}</textarea>
        <div class="forum-action-buttons"><button type="button" class="forum-action-secondary" data-post-action="cancel">Cancel</button><button type="button" class="forum-action-primary" data-post-action="save">Save changes</button></div>
      </section>
    </div>`;
  if (forumPostDialogMode === "delete") return `
    <div class="forum-action-backdrop" data-post-dismiss>
      <section class="forum-action-dialog forum-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="forum-action-title">
        <div class="forum-action-grip"></div><span class="guild-kicker">COMMUNICATIONS / DELETE MESSAGE</span>
        <h2 id="forum-action-title">Remove this message?</h2>
        <p>This message will disappear from the discussion. Its history will be retained for moderation.</p>
        <div class="forum-action-buttons"><button type="button" class="forum-action-secondary" data-post-action="cancel">Keep message</button><button type="button" class="forum-action-danger" data-post-action="confirm-delete">Delete message</button></div>
      </section>
    </div>`;
  return `
    <div class="forum-action-backdrop" data-post-dismiss>
      <section class="forum-action-dialog forum-action-menu" role="dialog" aria-modal="true" aria-labelledby="forum-action-title">
        <div class="forum-action-grip"></div><span class="guild-kicker">MESSAGE OPTIONS</span>
        <h2 id="forum-action-title">${post.canEdit ? "Your message" : "Message actions"}</h2>
        <div class="forum-action-list">
          ${post.canEdit ? '<button type="button" data-post-action="edit"><span class="forum-action-icon">✎</span><span><strong>Edit message</strong><small>Make a change to what you wrote</small></span></button>' : ""}
          <button type="button" data-post-action="copy"><span class="forum-action-icon">▢</span><span><strong>Copy message</strong><small>Copy the text to your clipboard</small></span></button>
          ${post.canEdit ? '<button type="button" class="forum-action-delete" data-post-action="delete"><span class="forum-action-icon">⌫</span><span><strong>Delete message</strong><small>Remove it from this discussion</small></span></button>' : ""}
        </div>
        <button type="button" class="forum-action-cancel" data-post-action="cancel">Cancel</button>
      </section>
    </div>`;
}
async function handleForumPostAction(action: string): Promise<void> {
  const post = forumPostDialog; if (!post) return;
  if (action === "cancel") { forumPostDialog = null; render(); return; }
  if (action === "edit" && post.canEdit) { forumPostDialogMode = "edit"; render(); document.querySelector<HTMLTextAreaElement>("#forum-message-editor")?.focus(); return; }
  if (action === "delete" && post.canEdit) { forumPostDialogMode = "delete"; render(); return; }
  if (action === "copy") { try { await navigator.clipboard.writeText(post.body); forumPostDialog = null; notice = "Message copied."; render(); } catch { notice = "Clipboard access is unavailable on this device."; render(); } return; }
  if (action === "save" && post.canEdit) {
    const body = document.querySelector<HTMLTextAreaElement>("#forum-message-editor")?.value.trim() ?? "";
    if (!body) { notice = "A message cannot be empty."; render(); forumPostDialogMode = "edit"; render(); return; }
    if (body === post.body) { forumPostDialog = null; render(); return; }
    try { await editForumPost(post.id, body); if (activeModule === "guilds") await refreshGuildForumPosts(post.topicId); else if (communicationsTopicId === post.topicId) communicationsPosts = await listForumPosts(post.topicId); forumPostDialog = null; notice = "Message updated."; render(); }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Message could not be edited."; render(); } return;
  }
  if (action === "confirm-delete" && post.canEdit) {
    try { await deleteForumPost(post.id); if (activeModule === "guilds") await refreshGuildForumPosts(post.topicId); else if (communicationsTopicId === post.topicId) communicationsPosts = await listForumPosts(post.topicId); forumPostDialog = null; notice = "Message deleted."; render(); }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Message could not be deleted."; render(); }
  }
}
function immersivePlayerPage(): string {
  const profile = viewedPlayerProfile ?? currentPlayerProfile;
  const owner = !!profile && profile.id === playerId;
  const primaryTabs = owner ? ["Profile", "Feed"] : [];
  const accountTabs = owner ? ["Identity", "Privacy", "Settings", "Devices"] : [];
  const tabs = owner
    ? `<nav class="immersive-player-tabs" aria-label="Player network navigation">${primaryTabs.map(tab => `<button type="button" data-tab="${tab}" class="${tab === selectedTab ? "active" : ""}">${tab === "Profile" ? "MY PROFILE" : "PLAYER FEED"}</button>`).join("")}</nav><nav class="immersive-player-account-tabs" aria-label="Player account navigation">${accountTabs.map(tab => `<button type="button" data-tab="${tab}" class="${tab === selectedTab ? "active" : ""}">${tab}</button>`).join("")}</nav>`
    : `<nav class="immersive-player-tabs" aria-label="Player navigation"><button type="button" data-action="my-profile">← MY PROFILE</button></nav>`;
  const content = owner && selectedTab !== "Profile" ? playerSectionContent() : renderPlayerProfile();
  return `
    <main class="immersive-player">
      <header class="immersive-player-bar">
        <button type="button" class="immersive-lobby-return" data-action="home"><span>←</span><span><strong>THE LOBBY</strong><small>RETURN TO THE WORLD</small></span></button>
        <div class="immersive-player-wordmark"><span>UA</span><small>PLAYER SPACE</small></div>
        <span class="immersive-player-signal"><i></i> ${escapeHtml(platformStatus)}</span>
      </header>
      ${tabs}
      <div class="immersive-player-content">
        <section class="player-space-deck" aria-label="Player console">
          <div class="module-deck-topline"><span>UA / PLAYER NETWORK</span><span>CONSOLE 07</span></div>
          <div class="module-deck-display">
            <div class="module-deck-mark" aria-hidden="true">◉</div>
            <div class="module-deck-title"><span class="section-index">INSTRUMENT / 07</span><h1>PLAYER SPACE</h1><p>Your identity, relationships, and activity across Urban Alchemy.</p></div>
            <div class="module-deck-readout"><span>ACTIVE MODULE</span><strong>07</strong><small>${selectedTab.toUpperCase()}</small></div>
          </div>
          <div class="module-deck-content">${content}</div>
          <div class="module-deck-bottomline"><span>URBAN ALCHEMY / PLAYER NETWORK</span><span>LOCAL CONSOLE <i></i></span></div>
        </section>
      </div>
      <footer class="immersive-player-footer"><span>URBAN ALCHEMY / PLAYER SPACE</span><span>YOUR PLACE IN THE WORLD IS YOURS TO MAKE.</span></footer>
    </main>`;
}

// Handle direct-message navigation at the document capture phase. This runs
// before app-level delegated handlers and survives nested/retargeted mobile taps.
document.addEventListener("pointerup", event => {
  const origin = event.target;
  if (!(origin instanceof Element)) return;
  const control = origin.closest<HTMLElement>("[data-message-thread]");
  if (!control) return;
  const selectedPlayerId = control.dataset.messageThread || "";
  if (!selectedPlayerId) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  openDirectMessageThread(selectedPlayerId);
}, true);

function render(): void {
  cleanupQuestMiniGamePreview();
  const immersivePlayer = false;
  const mainMarkup = accountDeactivated ? deactivatedAccountPage() : shell(radioConsoleOpen ? radioConsoleWorkspace() : activeModule ? workspace(activeModule) : lobby());
  app!.innerHTML = (immersivePlayer ? immersivePlayerPage() : mainMarkup) + (accountDeactivated ? "" : forumPostDialogMarkup() + playerActionMenuMarkup() + playerActionConfirmMarkup() + problemReportMarkup() + guestSignInReminderMarkup() + awardPromptMarkup());
  // Bind Page Quest save controls directly after each render. The builder is
  // assembled through a template and moved into the console's keyboard surface;
  // direct listeners avoid relying on delegated/capture event-path resolution
  // for the one action that must never silently fail.
  app!.querySelectorAll<HTMLButtonElement>("#quest-page-builder-form button[data-quest-save]").forEach(button => {
    button.addEventListener("click", event => {
      event.preventDefault();
      // Resolve the actual ancestor form from the rendered DOM. The native
      // button.form association can be null when the browser has repaired
      // markup while moving controls into the instrument keyboard surface.
      const form = button.closest<HTMLFormElement>("form#quest-page-builder-form");
      if (!form) {
        const status = app!.querySelector<HTMLElement>("#quest-page-builder-form [data-quest-save-status]");
        if (status) status.textContent = "Save failed · The Quest form is not an ancestor of this button.";
        console.error("[Urban Alchemy Quest save] Save button has no ancestor Quest form", button, button.parentElement);
        return;
      }
      void handlePageQuestSave(form, button);
    });
  });

  // render() replaces the interface markup; reattach the persistent atmosphere
  // canvas to the shared app root so every module inherits the same web layer.
  initializeLobbySprite();
  initializeRadioVisualizer();
  document.title = radioConsoleOpen ? "Background Radio — Urban Alchemy" : activeModule ? `${moduleById(activeModule).name} — Urban Alchemy` : "The Lobby — Urban Alchemy";
}



let tileDrag: { key: string; id: string; pointerId: number; container: HTMLElement; source: HTMLElement } | null = null;
let tilePressTimer: number | null = null;
let pendingTilePress: { key: string; id: string; pointerId: number; source: HTMLElement; container: HTMLElement; startX: number; startY: number; lastY: number; pointerType: string } | null = null;
let tileScrollGesture: { pointerId: number; lastY: number } | null = null;
let suppressTileClick = false;

function refreshTilePositions(container: HTMLElement): void {
  [...container.querySelectorAll<HTMLElement>(".instrument-control[data-tile-id]")].forEach((tile, index) => {
    tile.style.setProperty("--tile-index", String(index));
  });
}

function finishTileDrag(): void {
  if (!tileDrag) return;
  const drag = tileDrag;
  tileDrag = null;
  drag.source.classList.remove("is-dragging");
  document.body.classList.remove("ua-tile-reordering");
  app?.querySelector(".ua-tile-reorder-hint")?.remove();
  const ids = [...drag.container.querySelectorAll<HTMLElement>(".instrument-control[data-tile-id]")]
    .map(tile => tile.dataset.tileId ?? "").filter(Boolean);
  instrumentTileOrders = { ...instrumentTileOrders, [drag.key]: ids };
  refreshTilePositions(drag.container);
  suppressTileClick = true;
  void persistInstrumentTileOrders();
}

app.addEventListener("pointerdown", (event: PointerEvent) => {
  const source = (event.target as HTMLElement).closest<HTMLElement>(".instrument-control[data-tile-key][data-tile-id]");
  if (!source || event.button !== 0 || (event.target as HTMLElement).closest("a, input, textarea, select")) return;
  const container = source.parentElement;
  if (!container) return;
  if (tilePressTimer !== null) window.clearTimeout(tilePressTimer);
  pendingTilePress = {
    key: source.dataset.tileKey ?? "",
    id: source.dataset.tileId ?? "",
    pointerId: event.pointerId,
    source,
    container,
    startX: event.clientX,
    startY: event.clientY,
    lastY: event.clientY,
    pointerType: event.pointerType
  };
  tilePressTimer = window.setTimeout(() => {
    const pending = pendingTilePress;
    if (!pending || pending.pointerId !== event.pointerId) return;
    tileDrag = { ...pending };
    pending.source.classList.add("is-dragging");
    document.body.classList.add("ua-tile-reordering");
    const hint = document.createElement("div");
    hint.className = "ua-tile-reorder-hint";
    hint.textContent = "DRAG TO REORDER";
    app.append(hint);
    try { pending.source.setPointerCapture(pending.pointerId); } catch { /* The document listeners remain available. */ }
  }, 480);
});

document.addEventListener("pointermove", (event: PointerEvent) => {
  if (tileScrollGesture?.pointerId === event.pointerId) {
    window.scrollBy(0, tileScrollGesture.lastY - event.clientY);
    tileScrollGesture.lastY = event.clientY;
    return;
  }
  if (!tileDrag && pendingTilePress?.pointerId === event.pointerId) {
    const pending = pendingTilePress;
    const moved = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
    if (moved > 10) {
      if (tilePressTimer !== null) window.clearTimeout(tilePressTimer);
      tilePressTimer = null;
      pendingTilePress = null;
      if (pending.pointerType === "touch") {
        tileScrollGesture = { pointerId: event.pointerId, lastY: pending.lastY };
        window.scrollBy(0, pending.lastY - event.clientY);
        tileScrollGesture.lastY = event.clientY;
      }
    } else {
      pending.lastY = event.clientY;
    }
    return;
  }
  if (!tileDrag || event.pointerId !== tileDrag.pointerId) return;
  event.preventDefault();
  const destination = document.elementFromPoint(event.clientX, event.clientY)
    ?.closest<HTMLElement>(".instrument-control[data-tile-id]");
  if (!destination || destination === tileDrag.source || destination.parentElement !== tileDrag.container) return;
  const rect = destination.getBoundingClientRect();
  const after = event.clientY > rect.top + rect.height / 2 ||
    (Math.abs(event.clientY - (rect.top + rect.height / 2)) < rect.height * .22 &&
      event.clientX > rect.left + rect.width / 2);
  const reference = after ? destination.nextElementSibling : destination;
  if (reference !== tileDrag.source && reference !== tileDrag.source.nextElementSibling) {
    tileDrag.container.insertBefore(tileDrag.source, reference);
    refreshTilePositions(tileDrag.container);
  }
});

document.addEventListener("pointerup", event => {
  if (pendingTilePress && event.pointerId === pendingTilePress.pointerId) {
    if (tilePressTimer !== null) window.clearTimeout(tilePressTimer);
    tilePressTimer = null;
    pendingTilePress = null;
  }
  if (tileScrollGesture?.pointerId === event.pointerId) tileScrollGesture = null;
  if (tileDrag && event.pointerId === tileDrag.pointerId) finishTileDrag();
});
document.addEventListener("pointercancel", event => {
  if (pendingTilePress && event.pointerId === pendingTilePress.pointerId) {
    if (tilePressTimer !== null) window.clearTimeout(tilePressTimer);
    tilePressTimer = null;
    pendingTilePress = null;
  }
  if (tileScrollGesture?.pointerId === event.pointerId) tileScrollGesture = null;
  if (tileDrag && event.pointerId === tileDrag.pointerId) finishTileDrag();
});

app.addEventListener("keydown", event => {
  const tile = (event.target as HTMLElement).closest<HTMLElement>(".instrument-control[data-tile-key][data-tile-id]");
  if (!tile || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const key = tile.dataset.tileKey ?? "", id = tile.dataset.tileId ?? "";
  const handles = [...(tile.parentElement?.querySelectorAll<HTMLElement>(".instrument-control[data-tile-id]") ?? [])];
  const index = handles.findIndex(item => item.dataset.tileId === id);
  const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
  const targetId = handles[index + delta]?.dataset.tileId;
  if (targetId) moveInstrumentTile(key, id, targetId);
}, true);

app.addEventListener("click", event => {
  if (!suppressTileClick) return;
  const tile = (event.target as HTMLElement).closest(".instrument-control[data-tile-key][data-tile-id]");
  if (!tile) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  suppressTileClick = false;
}, true);

app.addEventListener("click", event => {
  const target = event.target as HTMLElement;
  if (target.closest("[data-award-prompt-close]")) { void dismissAwardPrompt(false); return; }
  if (target.closest("[data-award-view]")) { void dismissAwardPrompt(true); return; }
  if (target.closest("[data-ua-guest-reminder-close]") || target.matches("[data-ua-guest-reminder-dismiss]")) {
    dismissGuestSignInReminder();
    render();
    return;
  }
  if (target.closest("[data-ua-guest-reminder-signup]")) {
    dismissGuestSignInReminder();
    navigateToModule("player", "Settings");
    signupOpen = true;
    loginOpen = false;
    notice = "";
    render();
    return;
  }
  if (target.closest("[data-ua-report-open]")) {
    event.preventDefault();
    problemReportOpen = true;
    problemReportFailure = "";
    render();
    return;
  }
  if (target.closest("[data-ua-report-close]") || target.matches("[data-ua-report-dismiss]")) {
    problemReportOpen = false;
    render();
  }
}, true);

app.addEventListener("input", event => { const target = event.target; if (target instanceof HTMLInputElement && target.matches("[data-ua-radio-volume]")) setBackgroundRadioVolume(Number(target.value) / 100); });

app.addEventListener("submit", async event => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || form.id !== "ua-problem-report-form") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (problemReportSubmitting) return;
  const values = new FormData(form);
  const summary = safeProblemText(values.get("summary"), 160);
  const details = safeProblemText(values.get("details"), 1000);
  if (!summary) { problemReportFailure = "Add a short description before sending."; render(); return; }
  problemReportSubmitting = true;
  problemReportFailure = "";
  render();
  try {
    await submitProblemReport({
      summary, details,
      errorKind: problemReportContext?.kind ?? "PLAYER SUBMITTED",
      errorMessage: problemReportContext?.message ?? "",
      route: problemReportContext?.route ?? safeProblemText(window.location.pathname + window.location.hash.split("?")[0], 180),
      occurredAt: problemReportContext?.occurredAt ?? new Date().toISOString(),
    });
    problemReportOpen = false;
    problemReportContext = null;
    notice = "Thanks — your problem report was sent.";
  } catch (error) {
    problemReportFailure = error instanceof Error ? safeProblemText(error.message, 240) : "The report could not be sent. Please try again.";
  } finally {
    problemReportSubmitting = false;
    render();
  }
}, true);

app.addEventListener("pointerdown", (event: PointerEvent) => {
  const trigger = (event.target as HTMLElement).closest<HTMLElement>("[data-player-actions]");
  if (!trigger || event.pointerType === "mouse") return;
  if (playerPressTimer !== null) window.clearTimeout(playerPressTimer);
  playerLongPressTriggered = false;
  playerPressTimer = window.setTimeout(() => {
    playerLongPressTriggered = true;
    void openPlayerActionMenu(trigger.dataset.playerActions || "", trigger.dataset.playerName || "Player", trigger.dataset.playerHandle || "", trigger.dataset.playerAvatar || "");
  }, 520);
});
app.addEventListener("pointerup", () => { if (playerPressTimer !== null) window.clearTimeout(playerPressTimer); playerPressTimer = null; });
app.addEventListener("pointercancel", () => { if (playerPressTimer !== null) window.clearTimeout(playerPressTimer); playerPressTimer = null; });

app.addEventListener("contextmenu", (event: MouseEvent) => {
  const target = event.target as HTMLElement;
  const playerTrigger = target.closest<HTMLElement>("[data-player-actions]");
  if (playerTrigger) { event.preventDefault(); void openPlayerActionMenu(playerTrigger.dataset.playerActions || "", playerTrigger.dataset.playerName || "Player", playerTrigger.dataset.playerHandle || "", playerTrigger.dataset.playerAvatar || ""); return; }
  const post = target.closest<HTMLElement>("[data-forum-post]");
  if (post) {
    event.preventDefault();
    const id = post.dataset.forumPost, topicId = post.dataset.postTopic;
    if (!id || !topicId || forumPostDialog) return;
    forumPostDialog = { id, topicId, body: post.querySelector("p")?.textContent ?? "", canEdit: post.dataset.postCanEdit === "true" };
    forumPostDialogMode = "menu"; render(); return;
  }
  const guildCard = target.closest<HTMLElement>("[data-guild-id]");
  if (guildCard) { event.preventDefault(); showGuildPreview(guildCard.dataset.guildId || ""); render(); return; }
  const row = target.closest<HTMLElement>("[data-guild-topic]");
  if (!row || row.dataset.guildCanDelete !== "true") return;
  event.preventDefault();
  const topicId = row.dataset.guildTopic;
  if (!topicId || !window.confirm("Delete this discussion? It will be hidden, but its history will be retained for moderation.")) return;
  void deleteGuildForumTopic(topicId).then(() => { notice = "Discussion deleted."; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not delete discussion."; render(); });
});

app.addEventListener("change", (event: Event) => {
  const target = event.target as HTMLElement;
  const imageInput = target.closest<HTMLInputElement>("input[data-player-image]");
  const imageFile = imageInput?.files?.[0];
  const imageSlot = imageInput?.dataset.playerImage;
  if (imageInput && (imageSlot === "avatar" || imageSlot === "cover")) {
    const preview = app!.querySelector<HTMLElement>('[data-player-image-preview="' + imageSlot + '"]');
    if (preview) {
      if (imageFile) {
        const objectUrl = URL.createObjectURL(imageFile);
        preview.innerHTML = '<img src="' + objectUrl + '" alt="Selected ' + imageSlot + ' preview">';
        preview.classList.add("has-image");
      } else {
        preview.classList.remove("has-image");
      }
    }
    return;
  }
  const input = target.closest<HTMLInputElement>("input[data-guild-upload]");
  const file = input?.files?.[0];
  const slot = input?.dataset.guildUpload;
  if (file && (slot === "profile" || slot === "cover")) {
    void handleGuildImageUpload(file, slot).then(() => { notice = "Guild image updated."; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Guild image upload failed."; render(); });
  }
});

app.addEventListener("click", (event: Event) => {
  const target = event.target as HTMLElement;
  const link = target.closest<HTMLAnchorElement>(".player-guide-index-link");
  if (!link) return;
  const id = decodeURIComponent(link.hash.slice(1));
  const pane = document.getElementById(id);
  if (!(pane instanceof HTMLDetailsElement)) return;
  pane.open = true;
  requestAnimationFrame(() => pane.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
});

app.addEventListener("input", (event: Event) => {
  const target = event.target as HTMLInputElement;
  if (target.id === "player-directory-search") { const results = document.querySelector<HTMLElement>("#player-directory-results"); if (results) results.innerHTML = renderDiscoverablePlayerCards(target.value); return; }
  if (target.id === "player-guide-search") { const template = document.createElement("template"); template.innerHTML = renderPlayerGuide(target.value); const results = document.querySelector<HTMLElement>("#player-guide-results"); const count = document.querySelector<HTMLElement>(".player-guide-result-count"); const nextResults = template.content.querySelector<HTMLElement>("#player-guide-results"); const nextCount = template.content.querySelector<HTMLElement>(".player-guide-result-count"); if (results && nextResults) results.innerHTML = nextResults.innerHTML; if (count && nextCount) count.textContent = nextCount.textContent; return; }
  if (target.id === "quest-search") { handleQuestPageSearch(target.value); return; }
  const form = target.closest<HTMLFormElement>("#guild-create-form");
  if (form) saveGuildDraftFromForm(form);
});

async function handlePageQuestSave(form: HTMLFormElement, submitter: HTMLElement | null): Promise<void> {
  const buildId = import.meta.env.VITE_BUILD_SHA?.slice(0, 12) || "build-id-unavailable";
  form.dataset.questSubmitOwner = "direct-page-quest-button-handler";
  form.dataset.questSaveStage = "submit-received";
  const status = form.querySelector<HTMLElement>("[data-quest-save-status]");
  if (status) {
    status.textContent = `Build ${buildId} · form id="${form.getAttribute("id")}" · direct save handler received`;
    status.dataset.questSaveState = "saving";
    status.dataset.questSaveStage = "submit-received";
  }
  console.info("[Urban Alchemy Quest save]", "Page Quests direct save handler received the action");
  try {
    const requestedStatus = submitter?.dataset.questSaveStatus
      ?? (submitter as HTMLButtonElement | null)?.value
      ?? "draft";
    const savedQuest = await submitQuestPageForm(form, submitter);
    if (!savedQuest) throw new Error("The Quest save returned no saved page. Nothing was reported as successful.");
    if (savedQuest.status !== requestedStatus) {
      throw new Error(`Save status mismatch: requested ${requestedStatus}, database returned ${savedQuest.status}. Please try again.`);
    }
    // The INSERT/UPDATE uses .select("*").single(); that returned database row
    // is the authoritative saved record. Keep it in memory rather than
    // immediately replacing it with a second list request that can race or
    // be filtered differently by session/RLS state.
    if (savedQuest.status === "draft" && !hasOwnedQuestPage(savedQuest.id)) {
      throw new Error("The database confirmed the draft, but the local Quest list could not verify its owner. Please reopen My Quests before creating another copy.");
    }
    navigateToTab(savedQuest.status === "published" ? "Explore" : "My quests");
    notice = savedQuest.status === "published" ? "Quest published." : "Draft saved.";
  } catch (error) {
    notice = `Build ${buildId} · form id="${form.getAttribute("id")}" · ${error instanceof Error ? error.message : "Quest page could not be saved."}`;
  }
  render();
}

// Keyboard / assistive-technology submissions still use the submit fallback.
document.addEventListener("submit", async (event: SubmitEvent) => {
  const target = event.target;
  if (!(target instanceof HTMLFormElement) || target.getAttribute("id") !== "quest-page-builder-form") return;
  event.preventDefault();
  event.stopPropagation();
  await handlePageQuestSave(target, event.submitter as HTMLElement | null);
});

app.addEventListener("submit", async (event: SubmitEvent) => {
  const form = (event.target as HTMLElement).closest<HTMLFormElement>("#quest-sidequest-form, #quest-sidequest-edit-form, #quest-minigame-submit-form, #quest-experience-form, #quest-party-create-form, #quest-party-invite-form, form[id^='quest-party-location-form-'], .quest-party-chat-form, #register-email-form, #login-email-form, #edit-profile-form, #player-post-form, #change-email-form, #guild-create-form, #guild-edit-form, #guild-forum-access-form, #guild-forum-topic-form, #guild-forum-reply-form, #comms-forum-form, #comms-topic-form, #comms-reply-form, #message-new-form, #message-send-form, #group-new-form, #group-message-send-form");
  if (!form) return;
  event.preventDefault();
  if (form.matches(".quest-party-chat-form")) {
    try { await submitQuestPartyChatForm(form); }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Message could not be sent."; noticeHomeAction = false; render(); return; }
    render(); return;
  }
  if (form.id === "quest-party-create-form" || form.id === "quest-party-invite-form" || form.id.startsWith("quest-party-location-form-")) {
    try { await submitQuestPartyForm(form); notice = form.id === "quest-party-create-form" ? "Party room created." : form.id.startsWith("quest-party-location-form-") ? "Party location updated." : "Joined the private room."; noticeHomeAction = false; }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Party room action failed."; noticeHomeAction = false; }
    render(); return;
  }
  if (form.id === "quest-sidequest-form" || form.id === "quest-sidequest-edit-form") {
    try { await submitQuestPageForm(form, event.submitter as HTMLElement | null); notice = form.id === "quest-sidequest-form" ? "Side quest suggestion posted for creator review." : "Side quest updated."; }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Side quest could not be saved."; }
    render(); return;
  }
  if (form.id === "quest-minigame-submit-form") {
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    try {
      await submitQuestMiniGameForm(form);
      notice = "Mini-game submitted. The Quest creator can now review it.";
      noticeHomeAction = false;
    } catch (error) {
      rememberProblemError("APP ACTION", error);
      notice = error instanceof Error ? error.message : "Mini-game contribution could not be submitted.";
      noticeHomeAction = false;
    } finally {
      if (submit) submit.disabled = false;
    }
    render();
    return;
  }
  if (form.id === "quest-experience-form") {
    try { await submitQuestExperienceForm(form); notice = "Your Quest experience has been shared."; noticeHomeAction = false; }
    catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Your Quest experience could not be saved."; noticeHomeAction = false; }
    render(); return;
  }
  if (form.id === "player-post-form") {
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const originalLabel = submit?.textContent ?? "PUBLISH UPDATE";
    try {
      const values = new FormData(form);
      const fileInput = form.querySelector<HTMLInputElement>('input[name="attachments"]');
      const files = Array.from(fileInput?.files ?? []);
      const body = String(values.get("body") ?? "").trim();
      if (!body && !files.length) throw new Error("Write an update or attach at least one file.");
      if (files.length > 8) throw new Error("Attach no more than 8 files.");
      if (files.some(file => file.size > 10 * 1024 * 1024)) throw new Error("Each attachment must be 10 MB or smaller.");
      if (submit) { submit.disabled = true; submit.textContent = "OPTIMIZING & UPLOADING…"; }
      // The shared helper optimizes locally, uploads concurrently, and removes
      // partial uploads if any one attachment fails.
      const paths = await uploadPlayerAssets(files.map(file => ({
        file, folder: "updates" as const, preset: "attachment" as const
      })));
      try {
        await createPlayerUpdate(body, paths);
      } catch (error) {
        // Remove newly uploaded objects if publishing the post fails.
        await deletePlayerAssets(paths).catch(() => undefined);
        throw error;
      }
      playerUpdates = await listPlayerUpdates(playerId);
      notice = "Update published.";
    } catch (error) {      rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not publish update.";
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = originalLabel; }
    }
    render(); return;
  }
  if (form.id === "guild-create-form" || form.id === "guild-edit-form" || form.id === "guild-forum-access-form" || form.id === "guild-forum-topic-form" || form.id === "guild-forum-reply-form") {
    try {
      await handleGuildsSubmit(form, identityKind);
      notice = form.id === "guild-create-form" ? "Guild draft saved on this device." : form.id === "guild-forum-topic-form" ? "Discussion published." : form.id === "guild-forum-reply-form" ? "Reply posted." : "Guild settings updated.";
    } catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Guild update could not be saved."; }
    render(); return;
  }
  if (["message-new-form","message-send-form","group-new-form","group-message-send-form"].includes(form.id)) {
    try {
      const values=new FormData(form);
      if(form.id==="message-new-form"){
        const handles=[...new Set(String(values.get("handles")??"").split(",").map(v=>v.trim().replace(/^@/,"").toLowerCase()).filter(Boolean))];
        const body=String(values.get("body")??"").trim();
        if(!handles.length) throw new Error("Enter at least one player handle.");
        if(!body) throw new Error("Write a message before sending.");
        const submit=form.querySelector<HTMLButtonElement>("button[type=\"submit\"]");
        if(submit){submit.disabled=true;submit.textContent="SENDING…";}
        if(handles.length===1){
          const recipient=await findMessageRecipient(handles[0]);
          messagePlayers[recipient.id]=recipient;activeMessagePlayerId=recipient.id;activeGroupId="";
          await sendDirectMessage(recipient.id,body);directMessages=await listDirectMessages();
          notice=`Message sent to ${recipient.display_name}.`; noticeHomeAction=false;
        }else{
          activeGroupId=await createGroupConversation("New group",handles);activeMessagePlayerId="";
          await sendGroupMessage(activeGroupId,body);groupConversations=await listMyGroupConversations();
          const [loaded,messages]=await Promise.all([listGroupMembers(activeGroupId),listGroupMessages(activeGroupId)]);
          groupPlayers=Object.fromEntries(loaded.players.map(person=>[person.id,person]));groupMessages=messages;
          notice=`Group message sent to ${handles.length} players.`; noticeHomeAction=false;
        }
        composeOpen=false;
        commitRoute("communications","Messages",true,false);
      }
      else if(form.id==="message-send-form"){await sendDirectMessage(activeMessagePlayerId,String(values.get("body")??""));directMessages=await listDirectMessages();notice="Message sent."; noticeHomeAction=false;}
      else if(form.id==="group-new-form"){const handles=String(values.get("handles")??"").split(",").map(v=>v.trim()).filter(Boolean);activeGroupId=await createGroupConversation(String(values.get("name")??""),handles);activeMessagePlayerId="";groupConversations=await listMyGroupConversations();const loaded=await listGroupMembers(activeGroupId);groupPlayers=Object.fromEntries(loaded.players.map(person=>[person.id,person]));groupMessages=[];composeOpen=false;commitRoute("communications","Messages",true,false);notice="Group conversation created."; noticeHomeAction=false;}
      else {await sendGroupMessage(activeGroupId,String(values.get("body")??""));groupMessages=await listGroupMessages(activeGroupId);groupConversations=await listMyGroupConversations();notice="Message sent.";}
    }catch(error){notice=error instanceof Error?error.message:"Message could not be sent.";}
    render();const pane=document.querySelector<HTMLElement>("#messenger-messages");if(pane)pane.scrollTop=pane.scrollHeight;return;
  }
  if (form.id === "comms-forum-form" || form.id === "comms-topic-form" || form.id === "comms-reply-form") {
    try {
      const values = new FormData(form);
      if (form.id === "comms-forum-form") {
        const id = await createStandaloneForum(String(values.get("name") ?? "").trim(), String(values.get("description") ?? "").trim());
        await loadCommunicationsForums();
        await openCommunicationsForum(id);
        notice = "Independent forum created.";
      } else if (form.id === "comms-topic-form") {
        const topicId = await createForumTopic(communicationsForumId, String(values.get("title") ?? "").trim(), String(values.get("body") ?? "").trim());
        communicationsTopics = await listForumTopics(communicationsForumId);
        await openCommunicationsTopic(topicId);
        notice = "Discussion published.";
      } else {
        await replyToForumTopic(communicationsTopicId, String(values.get("body") ?? "").trim());
        communicationsPosts = await listForumPosts(communicationsTopicId);
        communicationsTopics = await listForumTopics(communicationsForumId);
        notice = "Reply posted.";
      }
    } catch (error) { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Your contribution could not be posted."; }
    render(); return;
  }
  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submitButton) { submitButton.disabled = true; submitButton.textContent = "PLEASE WAIT…"; }

  try {
    const values = new FormData(form);
    if (form.id === "login-email-form") {
      const email = String(values.get("email") ?? "").trim().toLowerCase();
      await requestLoginLink(email);
      loginOpen = false;
      notice = "Sign-in link sent. Open it on this device to access your existing player account.";
      render();
      return;
    }

    if (form.id === "register-email-form") {
      const email = String(values.get("email") ?? "").trim().toLowerCase();
      await requestEmailChangeConfirmation(email);
      signupOpen = false;
      notice = "Confirmation link sent. Open it from your email to secure this player identity.";
      render();
      return;
    }

    if (form.id === "change-email-form") {
      const email = String(values.get("email") ?? "").trim().toLowerCase();
      await requestAccountEmailUpdate(email);
      pendingEmailChange = email;
      notice = "Confirmation sent. Your current email remains active until you confirm the new address.";
      render();
      return;
    }

    if (form.id === "edit-profile-form") {
      const displayName = String(values.get("displayName") ?? "").trim();
      const handle = String(values.get("handle") ?? "").trim();
      if (!displayName) throw new Error("Enter a player name.");
      const bio = String(values.get("bio") ?? "").trim();
      const location = normalizeLocation(values.get("locationCity"),values.get("locationState"));
      const avatarFile = form.querySelector<HTMLInputElement>("#profile-avatar-file")?.files?.[0];
      const coverFile = form.querySelector<HTMLInputElement>("#profile-cover-file")?.files?.[0];
      if (submitButton) submitButton.textContent = "OPTIMIZING & UPLOADING…";
      const profileUploads = await uploadPlayerAssets([
        ...(avatarFile ? [{ file: avatarFile, folder: "avatar" as const, preset: "avatar" as const }] : []),
        ...(coverFile ? [{ file: coverFile, folder: "cover" as const, preset: "cover" as const }] : [])
      ]);
      let uploadIndex = 0;
      const newAvatarPath = avatarFile ? profileUploads[uploadIndex++] : null;
      const newCoverPath = coverFile ? profileUploads[uploadIndex++] : null;
      const avatarPath = newAvatarPath ?? currentPlayerProfile?.avatar_path;
      const coverPath = newCoverPath ?? currentPlayerProfile?.cover_path;
      let updated: PlayerProfile & { cover_path?: string | null };
      try {
        updated = await updateMyProfile({
          display_name: displayName, handle: handle || null, bio,
          location_city: location.city, location_state: location.state,
          ...(avatarPath ? { avatar_path: avatarPath } : {}),
          ...(coverPath ? { cover_path: coverPath } : {})
        });
      } catch (error) {
        const newlyUploaded = [newAvatarPath, newCoverPath].filter((path): path is string => Boolean(path));
        if (newlyUploaded.length) await deletePlayerAssets(newlyUploaded).catch(() => undefined);
        throw error;
      }
      currentPlayerProfile = updated;
      if (viewedPlayerProfile?.id === updated.id) viewedPlayerProfile = updated;
      playerDisplayName = updated.display_name;
      playerHandle = updated.handle ?? "";
      profileEditOpen = false;
      notice = "Player profile saved.";
      render();
      return;
    }


  } catch (error) {
    rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Registration could not be completed.";
    render();
  }
});

// Presence follows the active message composer, not whether its draft contains text.
// On mobile, focus means the on-screen keyboard is open; blur hides the typing signal.
app.addEventListener("focusin", event => {
  const target = event.target as HTMLElement;
  if (target instanceof HTMLTextAreaElement && target.closest(".messenger-compose")) {
    typingComposerFocused = true;
    if (typingPresence) void typingPresence.setTyping(true).catch(() => undefined);
  }
});
app.addEventListener("focusout", event => {
  const target = event.target as HTMLElement;
  if (target instanceof HTMLTextAreaElement && target.closest(".messenger-compose")) {
    typingComposerFocused = false;
    if (typingPresence) void typingPresence.setTyping(false).catch(() => undefined);
  }
});
// Handle the Settings sign-in entry point in the capture phase so nested
// controls or other bubbling handlers cannot swallow the action on mobile.
app.addEventListener("click", (event: MouseEvent) => {
  const clicked = event.target;
  if (!(clicked instanceof Element)) return;
  const trigger = clicked.closest<HTMLElement>('[data-action="open-login"]');
  if (!trigger || !app.contains(trigger)) return;
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
  navigateToModule("player", "Settings");
  loginOpen = true;
  signupOpen = false;
  notice = "";
  render();
}, true);

app.addEventListener("click", (event: MouseEvent) => {
  const clickTarget = event.target as HTMLElement;
  if (clickTarget.matches("[data-ua-notice-backdrop]") || clickTarget.closest("[data-ua-notice-close]")) { notice = ""; noticeHomeAction = true; render(); return; }
  if (clickTarget.closest("[data-ua-notice-home]")) { notice = ""; noticeHomeAction = true; activeModule = null; render(); return; }
  if (clickTarget.matches("[data-post-dismiss]")) { forumPostDialog = null; render(); return; }
  if ((event.target as HTMLElement).matches("[data-player-menu-dismiss]")) { playerActionMenu = null; playerActionConfirm = null; render(); return; }
  const playerConfirm = (event.target as HTMLElement).closest<HTMLElement>("[data-player-confirm]");
  if (playerConfirm?.dataset.playerConfirm === "cancel") { playerActionConfirm = null; render(); return; }
  if (playerConfirm?.dataset.playerConfirm === "confirm") { void confirmPlayerAction(); return; }
  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-player-actions], [data-player-action], [data-quest-action], [data-quest-review], [data-quest-minigame-review], [data-quest-minigame-preview], [data-quest-minigame-load-bloomcraft], [data-quest-minigame-play], [data-quest-sidequest-toggle], [data-quest-party-action], [data-action], [data-module], [data-ua-radio-open], [data-tab], [data-context-tab], [data-player-profile], [data-delete-player-update], [data-player-reaction], [data-guild-action], [data-guild-id], [data-guild-section], [data-guild-topic], [data-guild-topic-back], [data-open-forum], [data-comms-forum], [data-comms-topic], [data-comms-back], [data-message-thread], [data-group-thread], [data-messenger-back], [data-player-suggestion], [data-guild-context], [data-notification-forum], [data-notification-quest], [data-notification-href], [data-clear-notifications], [data-post-action], [data-guild-preview-close], [data-guild-preview-backdrop], [data-guild-preview-open], [data-guild-preview-join], [data-guild-home-join]");
  if (!target) {
    if (headerMenuOpen && !(event.target as HTMLElement).closest(".header-menu-anchor")) { headerMenuOpen = null; render(); }
    return;
  }
  if (target.closest(".header-dropdown") && !target.hasAttribute("data-clear-notifications")) headerMenuOpen = null;
  // Context selectors live on the control surface but choose the exact view
  // rendered by the output surface. Existing tab loading handlers remain shared.
  if (target.hasAttribute("data-quest-sidequest-toggle")) {
    void toggleQuestSideQuest(target).then(() => { notice = target.dataset.selected === "true" ? "Side quest removed from your Quest." : "Side quest added to your Quest."; noticeHomeAction = false; render(); })
      .catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Side quest selection could not be saved."; noticeHomeAction = false; render(); });
    return;
  }
  if (target.dataset.questPartyAction) {
    const partyAction = target.dataset.questPartyAction;
    const partyQuestId = target.closest<HTMLElement>("[data-quest-party-quest]")?.dataset.questPartyQuest ?? "";
    void handleQuestPartyAction(partyAction, target).then(async () => {
      if (partyQuestId && ["start","vote-success","vote-failure"].includes(partyAction)) {
        await loadQuestExperiences(partyQuestId);
      }
      notice = target.dataset.questPartyAction === "accept" ? "Player accepted into the room."
        : target.dataset.questPartyAction === "decline" ? "Join request declined."
        : target.dataset.questPartyAction === "start" ? "Quest session started."
        : target.dataset.questPartyAction === "leave" ? "You left or closed the room."
        : target.dataset.questPartyAction === "join" ? "Room request submitted."
        : target.dataset.questPartyAction === "vote-success" || target.dataset.questPartyAction === "vote-failure" ? "Your vote has been recorded. The Quest outcome updates when the active party agrees."
        : target.dataset.questPartyAction === "report-noncompletion" ? (target.dataset.reportCancelled === "true" ? "" : "Your private participation report has been submitted.") : "";
      // Party actions stay in the Quest workspace; notices never promote Lobby navigation.
      noticeHomeAction = false;
      render();
    }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Party room action failed."; noticeHomeAction = false; render(); });
    return;
  }
  if (target.dataset.action === "radio-back") { radioConsoleOpen = false; window.history.pushState({ uaNavigation: "radio-back" }, "", "#/"); render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (target.hasAttribute("data-ua-radio-open")) { radioConsoleOpen = true; window.history.pushState({ uaNavigation: "radio-console" }, "", "#/radio/Console"); render(); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
  if (target.matches("[data-ua-radio-volume]")) { setBackgroundRadioVolume(Number((target as HTMLInputElement).value) / 100); return; }
  if (target.dataset.action === "refresh-hall-of-fame") { void refreshHallOfFameLeaderboard(); return; }
  if (target.dataset.contextTab) target.dataset.tab = target.dataset.contextTab;
  if (target.dataset.questAction) { void Promise.resolve(handleQuestPageAction(target.dataset.questAction, target)).then(() => { if (target.dataset.questAction === "new" || target.dataset.questAction === "edit") navigateToTab("Create"); else if (target.dataset.questAction === "cancel-builder" || target.dataset.questAction === "back") navigateToTab("Explore"); render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Quest action could not be completed."; render(); }); return; }
  if (target.hasAttribute("data-quest-minigame-load-bloomcraft")) { loadBloomcraftDemo(target); return; }
  if (target.hasAttribute("data-quest-minigame-preview")) { previewQuestMiniGame(target); return; }
  if (target.hasAttribute("data-quest-minigame-play")) { try { playPublishedQuestMiniGame(target); } catch (error) { notice = error instanceof Error ? error.message : "This game could not be opened."; noticeHomeAction = false; render(); } return; }
  if (target.dataset.questMinigameReview) {
    void handleQuestMiniGameReview(target).then(() => {
      notice = target.dataset.questMinigameReview === "approved"
        ? "Mini-game approved. The approved commit is now recorded."
        : target.dataset.questMinigameReview === "changes_requested"
          ? "Changes requested from the contributor."
          : "Mini-game contribution declined.";
      noticeHomeAction = false;
      render();
    }).catch(error => {
      rememberProblemError("APP ACTION", error);
      notice = error instanceof Error ? error.message : "Mini-game review could not be saved.";
      noticeHomeAction = false;
      render();
    });
    return;
  }
  if (target.dataset.questReview) { void Promise.resolve(handleQuestPageAction("review", target)).then(() => { notice = target.dataset.questReview === "approved" ? "Side quest approved and added to the page." : "Suggestion rejected."; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Suggestion could not be reviewed."; render(); }); return; }
  if (target.dataset.playerActions) {
    if (playerLongPressTriggered) { playerLongPressTriggered = false; event.preventDefault(); return; }
    void openPlayerActionMenu(target.dataset.playerActions, target.dataset.playerName || "Player", target.dataset.playerHandle || "", target.dataset.playerAvatar || ""); return;
  }
  if (target.dataset.playerAction) { void handlePlayerAction(target.dataset.playerAction); return; }
  if (target.dataset.playerReaction) {
    const [postId, reaction] = target.dataset.playerReaction.split(":");
    if (postId && (reaction === "up" || reaction === "down")) {
      void togglePlayerUpdateReaction(postId, reaction).then(async () => {
        if (activeModule === "player" && selectedTab === "Feed") {
          if (!playerAssociations) {
            const [followers, following] = await Promise.all([listMyPlayerFollowers(), listMyPlayerFollowing()]);
            playerAssociations = { followers, following };
          }
          playerFeed = await listPlayerFeed(playerAssociations.following.map(person => person.id));
        } else {
          playerUpdates = await listPlayerUpdates(viewedPlayerProfile?.id || playerId);
        }
        render();
      }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not save reaction."; render(); });
    }
    return;
  }
  if (target.dataset.deletePlayerUpdate) {
    void deletePlayerUpdate(target.dataset.deletePlayerUpdate).then(async () => {
      playerUpdates = await listPlayerUpdates(playerId); notice = "Update deleted."; render();
    }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not delete update."; render(); });
    return;
  }
  if (target.dataset.playerProfile) {
    void (async () => {
      if (target.dataset.notificationId) {
        await markNotificationRead(target.dataset.notificationId);
        notificationFeed = notificationFeed.map(item => item.id === target.dataset.notificationId ? { ...item, read_at: new Date().toISOString() } : item);
        communicationsNotifications = notificationFeed;
      }
      navigateToModule("player", "Profile");
      profileEditOpen = false;
      await loadPlayerProfile(target.dataset.playerProfile!);
      render();
    })().catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open player profile."; render(); });
    return;
  }
  if (target.dataset.action === "my-profile") {
    viewedPlayerProfile = null;
    navigateToTab("Profile");
    if (playerId) void loadPlayerProfile(playerId);
    else render();
    return;
  }
  if (target.dataset.action === "toggle-profile-follow") {
    if (!viewedPlayerProfile || viewedPlayerProfile.id === playerId || playerFollowActionLoading) return;
    playerFollowActionLoading = true;
    render();
    void (async () => {
      try {
        if (viewedPlayerFollowing) await unfollowPlayer(viewedPlayerProfile!.id);
        else await followPlayer(viewedPlayerProfile!.id);
        viewedPlayerFollowing = !viewedPlayerFollowing;
        notice = viewedPlayerFollowing ? "You are now following this player." : "You unfollowed this player.";
      } catch (error) {
        rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Follow action could not be completed.";
      } finally {
        playerFollowActionLoading = false;
        render();
      }
    })();
    return;
  }
  if (target.dataset.postAction) { void handleForumPostAction(target.dataset.postAction); return; }
  if (target.hasAttribute("data-clear-notifications")) {
    void markAllNotificationsRead().then(async () => { await refreshNotificationFeed(); communicationsNotifications = notificationFeed; notice = "Field console cleared. Notification history is preserved."; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not clear notifications."; render(); });
    return;
  }
  if (target.dataset.notificationQuest) {
    void (async () => {
      if (target.dataset.notificationId) {
        await markNotificationRead(target.dataset.notificationId);
        notificationFeed = notificationFeed.map(item => item.id === target.dataset.notificationId ? { ...item, read_at: new Date().toISOString() } : item);
        communicationsNotifications = notificationFeed;
      }
      await loadQuestPages();
      const questEntry = document.createElement("button");
      questEntry.dataset.questId = target.dataset.notificationQuest!;
      await handleQuestPageAction("open", questEntry);
      headerMenuOpen = null;
      navigateToModule("quests", "Explore");
      render();
    })().catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open the Quest party lobby."; render(); });
    return;
  }
  if (target.dataset.notificationHref) {
    void (async () => {
      if (target.dataset.notificationId) {
        await markNotificationRead(target.dataset.notificationId);
        notificationFeed = notificationFeed.map(item => item.id === target.dataset.notificationId ? { ...item, read_at: new Date().toISOString() } : item);
        communicationsNotifications = notificationFeed;
      }
      const destination = new URL(target.dataset.notificationHref!, window.location.origin);
      headerMenuOpen = null;
      if (destination.hash.startsWith("#/")) {
        window.location.hash = destination.hash;
        restoreRouteFromLocation();
      } else {
        const module = destination.searchParams.get("module") as ModuleId | null;
        const tab = destination.searchParams.get("tab") || "Console";
        if (module && modules.some(item => item.id === module)) navigateToModule(module, tab);
      }
      render();
    })().catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open the notification source."; render(); });
    return;
  }
  if (target.dataset.notificationForum && target.dataset.notificationTopic) {
    void (async () => {
      if (target.dataset.notificationId) { await markNotificationRead(target.dataset.notificationId); notificationFeed = notificationFeed.map(item => item.id === target.dataset.notificationId ? { ...item, read_at: new Date().toISOString() } : item); }
      await loadCommunicationsForums();
      await openCommunicationsForum(target.dataset.notificationForum!);
      await openCommunicationsTopic(target.dataset.notificationTopic!);
      navigateToModule("communications", "Forums"); render();
    })().catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open that discussion."; render(); });
    return;
  }
  if (target.dataset.openForum) {
    navigateToModule("communications", "Forums");
    void loadCommunicationsForums().then(() => openCommunicationsForum(target.dataset.openForum!)).then(() => render()).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open forum."; render(); });
    return;
  }
  if(target.dataset.action==="compose"){if(activeModule==="communications" && selectedTab==="Messages" && !composeOpen) commitRoute("communications","Messages",false,true); else composeOpen=true;render();requestAnimationFrame(()=>document.querySelector<HTMLInputElement>("#messenger-recipient-input")?.focus());return;}
  if(target.dataset.action==="close-compose"){composeSearchSequence++;composeOpen=false;commitRoute("communications","Messages",true,false);render();return;}
  if(target.dataset.playerSuggestion){const input=document.querySelector<HTMLInputElement>("#messenger-recipient-input");if(input){const bits=input.value.split(",").map(v=>v.trim()).filter(Boolean);bits.pop();bits.push("@"+target.dataset.playerSuggestion);input.value=bits.join(", ")+", ";input.focus();}const list=document.querySelector<HTMLElement>("#messenger-player-suggestions");if(list){list.innerHTML="";list.hidden=true;}return;}
  if(target.dataset.groupThread){stopMessengerTypingPresence();activeGroupId=target.dataset.groupThread;activeMessagePlayerId="";if(groupRealtimeChannel){void requireSupabase().removeChannel(groupRealtimeChannel);groupRealtimeChannel=null;}const selectedGroupId=activeGroupId;void Promise.all([listGroupMessages(selectedGroupId),listGroupMembers(selectedGroupId)]).then(async([messages,members])=>{if(activeGroupId!==selectedGroupId)return;groupMessages=messages;groupPlayers=Object.fromEntries(members.players.map(person=>[person.id,person]));groupRealtimeChannel=await subscribeToGroupMessages(selectedGroupId,message=>{if(message.sender_id===playerId||activeGroupId!==selectedGroupId)return;groupMessages=[...groupMessages,message];render();const pane=document.querySelector<HTMLElement>("#messenger-messages");if(pane)pane.scrollTop=pane.scrollHeight;});render();startMessengerTypingPresence(selectedGroupId);const pane=document.querySelector<HTMLElement>("#messenger-messages");if(pane)pane.scrollTop=pane.scrollHeight;}).catch(error=>{notice=error instanceof Error?error.message:"Could not open group.";render();});return;}
   if (target.dataset.messageThread) { openDirectMessageThread(target.dataset.messageThread); return; }
  if (target.hasAttribute("data-messenger-back")) { stopMessengerTypingPresence(); activeGroupId=""; activeMessagePlayerId=""; if(groupRealtimeChannel){void requireSupabase().removeChannel(groupRealtimeChannel);groupRealtimeChannel=null;} render(); return; }
  if (target.dataset.commsForum) { void openCommunicationsForum(target.dataset.commsForum).then(() => render()).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open forum."; render(); }); return; }
  if (target.dataset.commsTopic) { void openCommunicationsTopic(target.dataset.commsTopic).then(() => render()).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open discussion."; render(); }); return; }
  if (target.dataset.commsBack) { void clearForumRealtime(); if (target.dataset.commsBack === "forum") { communicationsTopicId = ""; communicationsPosts = []; } else { communicationsForumId = ""; communicationsTopicId = ""; } render(); return; }
  if (target.hasAttribute("data-guild-preview-close") || target.hasAttribute("data-guild-preview-backdrop")) { closeGuildPreview(); render(); return; }
  if (target.dataset.guildPreviewJoin) { void joinGuildFromPreview(target.dataset.guildPreviewJoin, identityKind).then(message => { notice = message; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = actionErrorMessage(error, "Could not join Guild."); render(); }); return; }
  if (target.dataset.guildHomeJoin) { void joinGuildFromPreview(target.dataset.guildHomeJoin, identityKind).then(message => { notice = message; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = actionErrorMessage(error, "Could not join Guild."); render(); }); return; }
  if (target.dataset.guildPreviewOpen) { const id = target.dataset.guildPreviewOpen; closeGuildPreview(); navigateToModule("guilds", "Explore"); void openGuild(id).then(() => { render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open Guild."; render(); }); return; }
  if (target.dataset.guildContext) { void openGuild(target.dataset.guildContext).then(() => setGuildSection("Communications")).then(() => { navigateToModule("guilds", "Explore"); render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not return to Guild."; render(); }); return; }
  if (target.dataset.guildId) { navigateToModule("guilds", "Explore"); void openGuild(target.dataset.guildId).then(() => { render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open Guild."; render(); }); return; }
  if (target.dataset.guildTopic) { void openGuildForumTopic(target.dataset.guildTopic).then(() => render()).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not open discussion."; render(); }); return; }
  if (target.hasAttribute("data-guild-topic-back")) { void returnToGuildForumTopics().then(() => render()); return; }
  if (target.dataset.guildSection) { void setGuildSection(target.dataset.guildSection).then(() => render()).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Could not load Guild section."; render(); }); return; }
  if (target.dataset.guildAction) { void handleGuildsAction(target.dataset.guildAction, identityKind, () => render(), target).then(handled => { if (handled) notice = target.dataset.guildAction === "create-managed-invite" ? "A fresh invite link was copied. Save it now; the original cannot be recovered." : ""; render(); }).catch(error => { rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "Guild action could not be completed."; render(); }); return; }
  if (target.dataset.action === "open-signup") { if (identityKind !== "GUEST PLAYER") { notice = "Start a guest session before linking a new email."; render(); return; } navigateToModule("player", "Settings"); signupOpen = true; loginOpen = false; notice = ""; render(); return; }
  if (target.dataset.action === "close-signup") { signupOpen = false; notice = ""; render(); return; }
  if (target.dataset.action === "open-login") { navigateToModule("player", "Settings"); loginOpen = true; signupOpen = false; notice = ""; render(); return; }
  if (target.dataset.action === "close-login") { loginOpen = false; notice = ""; render(); return; }
  if (target.dataset.action === "logout") { void handleLogout(); return; }
  if (target.dataset.action === "deactivate-account") { void handleDeactivateAccount(); return; }
  if (target.dataset.action === "reactivate-account") { void handleReactivateAccount(); return; }
  if (target.dataset.action === "signout-others") { void handleSignOutOthers(); return; }
  if (target.dataset.action === "refresh-sessions") { void refreshPlayerSessions(); return; }
  if (target.dataset.action === "edit-profile") { profileEditOpen = true; notice = ""; render(); return; }
  if (target.dataset.action === "cancel-profile-edit") { profileEditOpen = false; notice = ""; render(); return; }
  if (target.dataset.action === "return-to-console") { returnToInstrumentConsole(); notice = ""; return; }
  if (target.dataset.action === "home") { returnToLobbyFromNavigation(); notice = ""; return; }
  if (target.dataset.action === "notifications") { headerMenuOpen = headerMenuOpen === "notifications" ? null : "notifications"; if (headerMenuOpen === "notifications") void refreshNotificationFeed().then(() => render()); render(); return; }
  if (target.dataset.action === "header-profile") { headerMenuOpen = headerMenuOpen === "profile" ? null : "profile"; render(); return; }
  if (target.dataset.action === "open-notification-inbox") { headerMenuOpen = null; void clearForumRealtime(); navigateToModule("communications", "Inbox"); void loadCommunicationsInbox().then(() => render()); render(); return; }
  if (target.dataset.action === "profile-settings") { headerMenuOpen = null; navigateToModule("player", "Settings"); signupOpen = false; loginOpen = false; if (playerId) void loadPlayerProfile(playerId); if (identityKind === "EMAIL-LINKED PLAYER") void refreshPlayerSessions(); render(); return; }
  if (target.dataset.module) {
    if (target.dataset.module !== "communications") void clearForumRealtime();
    if (target.dataset.module === "player") { viewedPlayerProfile = null; playerUpdates = []; if (playerId) void loadPlayerProfile(playerId); if (identityKind === "EMAIL-LINKED PLAYER") void refreshPlayerSessions(); }
    const nextModule = target.dataset.module as ModuleId;
    navigateToModule(nextModule);
    selectedTab = activeModule === "telemetry" ? "Overview" : "Console";
    notice = "";
    render();
    if (activeModule === "guilds") void loadGuildDirectory().then(() => { if (activeModule === "guilds" && selectedTab !== "Create") render(); });
    if (activeModule === "quests") void loadQuestPages().then(() => { if (activeModule === "quests") render(); });
    if (activeModule === "communications") {
      void loadCommunicationsInbox().then(() => { if (activeModule === "communications") render(); });
      void loadCommunicationsForums().then(() => { if (activeModule === "communications") render(); });
      void loadMessenger().then(() => { if (activeModule === "communications") render(); });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  if (target.dataset.action === "refresh-player-directory") { void loadPlayerDirectory(); return; }
  if (target.dataset.action === "refresh-player-feed") { void loadPlayerFeed(); return; }
  if (target.dataset.tab) { if (activeModule === "quests" && target.dataset.tab !== "Create") void loadQuestPages().then(() => { if (activeModule === "quests") render(); }); if (activeModule === "communications" && target.dataset.tab !== "Forums") void clearForumRealtime(); navigateToTab(target.dataset.tab); profileEditOpen = false; signupOpen = false; loginOpen = false; render(); if (activeModule === "guilds" && selectedTab !== "Create") void loadGuildDirectory().then(() => { if (activeModule === "guilds" && selectedTab !== "Create") render(); }); if (activeModule === "communications" && selectedTab === "Forums") void loadCommunicationsForums().then(() => { if (activeModule === "communications" && selectedTab === "Forums") render(); }); if (activeModule === "communications" && selectedTab === "Messages") void loadMessenger().then(() => { if (activeModule === "communications" && selectedTab === "Messages") render(); }); if (activeModule === "communications" && selectedTab === "Inbox") void loadCommunicationsInbox().then(() => { if (activeModule === "communications" && selectedTab === "Inbox") render(); }); if (selectedTab === "Devices" && identityKind === "EMAIL-LINKED PLAYER") void refreshPlayerSessions(); if (activeModule === "player" && selectedTab === "Discover") void loadPlayerDirectory(); if (activeModule === "player" && selectedTab === "Feed") void loadPlayerFeed(); }
});

document.addEventListener("ua:signup-for-guild", () => { navigateToModule("player", "Settings"); signupOpen = true; loginOpen = false; render(); });
window.addEventListener("ua:guild-tab", (event: Event) => { navigateToTab((event as CustomEvent<string>).detail); render(); });

window.addEventListener("keydown", (event: KeyboardEvent) => {
  if (event.key === "Escape" && notice) { notice = ""; render(); return; }
  if (event.key === "Escape" && forumPostDialog) { forumPostDialog = null; render(); return; }
  if (event.key === "Escape" && activeModule) { returnToLobbyFromNavigation(); }
});

async function refreshCurrentPage(): Promise<void> {
  if (!activeModule) {
    await refreshWorldMetrics();
    return;
  }
  try {
    if (activeModule === "world") {
      await Promise.all([refreshWorldMetrics(), loadWorldMapConfig()]);
    } else if (activeModule === "telemetry") {
      await refreshWorldMetrics();
    } else if (activeModule === "quests") {
      await loadQuestPages();
      render();
    } else if (activeModule === "guilds") {
      await loadGuildDirectory();
      render();
    } else if (activeModule === "communications") {
      if (selectedTab === "Messages") {
        await loadMessenger();
      } else if (selectedTab === "Inbox") {
        await loadCommunicationsInbox();
      } else if (selectedTab === "Forums") {
        if (communicationsTopicId) {
          const topicId = communicationsTopicId;
          const posts = await listForumPosts(topicId);
          const profiles = await getForumAuthorProfiles(posts.map(post => post.author_id));
          if (communicationsTopicId === topicId) {
            communicationsPosts = posts;
            communicationsAuthorProfiles = profiles;
          }
        } else if (communicationsForumId) {
          communicationsTopics = await listForumTopics(communicationsForumId);
        } else {
          await loadCommunicationsForums();
        }
      }
      render();
    } else if (activeModule === "player") {
      if (selectedTab === "Profile") {
        const profileId = viewedPlayerProfile?.id ?? playerId;
        if (profileId) await loadPlayerProfile(profileId);
        else render();
      } else if (selectedTab === "Devices" && identityKind === "EMAIL-LINKED PLAYER") {
        await refreshPlayerSessions();
      } else {
        render();
      }
    } else {
      // Quests, Discovery and Inventory currently contain prototype content.
      // Refresh their active view without changing the selected module or tab.
      render();
    }
  } catch (error) {
    rememberProblemError("APP ACTION", error); notice = error instanceof Error ? error.message : "This page could not be refreshed.";
    render();
  }
}

window.addEventListener("popstate", restoreRouteFromLocation);
window.addEventListener("ua:quests-loaded", () => { if (activeModule === "quests") render(); });
window.addEventListener("ua:quest-parties-updated", () => { if (activeModule === "quests") render(); });
window.addEventListener("ua:online-players-updated", event => {
  const online = new Set((event as CustomEvent<string[]>).detail ?? []);
  document.querySelectorAll<HTMLElement>("[data-player-presence][data-player-id]").forEach(element => {
    const isOnline = online.has(element.dataset.playerId ?? "");
    element.dataset.online = String(isOnline);
    const dot = element.querySelector<HTMLElement>(".ua-online-dot");
    if (dot) dot.setAttribute("aria-hidden", String(!isOnline));
  });
});
render();
void loadWorldMapConfig();

// Replace the browser's reload-to-Lobby pull gesture with an in-app refresh
// that keeps the current module, tab, and open forum context intact.
let pullStartY = 0;
let pullDistance = 0;
let pullTracking = false;
let pullRefreshing = false;
const pullIndicator = document.createElement("div");
pullIndicator.className = "ua-pull-indicator";
pullIndicator.setAttribute("role", "status");
pullIndicator.setAttribute("aria-live", "polite");
pullIndicator.textContent = "RELEASE TO REFRESH";
document.body.appendChild(pullIndicator);

function resetPullIndicator(): void {
  pullDistance = 0;
  pullTracking = false;
  pullIndicator.classList.remove("visible", "ready", "refreshing");
  pullIndicator.style.setProperty("--pull-progress", "0px");
}

document.addEventListener("touchstart", (event: TouchEvent) => {
  if (pullRefreshing || event.touches.length !== 1) return;
  const atTop = window.scrollY <= 0 && document.documentElement.scrollTop <= 0;
  const gestureTarget = event.target;
  const inOverlay = gestureTarget instanceof Element && !!gestureTarget.closest(".forum-action-backdrop, .player-action-backdrop, .guild-preview-backdrop");
  const inMessageHistory = gestureTarget instanceof Element && !!gestureTarget.closest(".messenger-messages");
  if (!atTop || inOverlay || inMessageHistory) return;
  pullStartY = event.touches[0].clientY;
  pullDistance = 0;
  pullTracking = true;
}, { passive: true });

document.addEventListener("touchmove", (event: TouchEvent) => {
  if (!pullTracking || pullRefreshing || event.touches.length !== 1) return;
  const delta = event.touches[0].clientY - pullStartY;
  if (delta <= 0) { resetPullIndicator(); return; }
  pullDistance = Math.min(delta * 0.55, 96);
  if (pullDistance > 4) {
    event.preventDefault();
    pullIndicator.classList.add("visible");
    pullIndicator.classList.toggle("ready", pullDistance >= 68);
    pullIndicator.textContent = pullDistance >= 68 ? "RELEASE TO REFRESH" : "PULL TO REFRESH";
    pullIndicator.style.setProperty("--pull-progress", `${pullDistance}px`);
  }
}, { passive: false });

document.addEventListener("touchend", () => {
  if (!pullTracking) return;
  const shouldRefresh = pullDistance >= 68 && !pullRefreshing;
  resetPullIndicator();
  if (!shouldRefresh) return;
  pullRefreshing = true;
  pullIndicator.classList.add("visible", "refreshing");
  pullIndicator.textContent = "REFRESHING CURRENT PAGE";
  void refreshCurrentPage().finally(() => {
    pullRefreshing = false;
    pullIndicator.textContent = "PAGE UPDATED";
    window.setTimeout(() => pullIndicator.classList.remove("visible", "refreshing"), 650);
  });
}, { passive: true });

document.addEventListener("touchcancel", resetPullIndicator, { passive: true });


function updateWorldTelemetryDisplay(): void {
  const updatedLabel = app?.querySelector<HTMLElement>(".telemetry-updated");
  if (updatedLabel) updatedLabel.textContent = metricsUpdatedAt ? `UPDATED ${metricsUpdatedAt}` : "AWAITING DATA";

  if (!worldMetrics) return;
  app?.querySelectorAll<HTMLElement>("[data-metric]").forEach(element => {
    const key = element.dataset.metric as keyof WorldMetrics | undefined;
    if (key) element.textContent = String(worldMetrics?.[key] ?? "—");
  });
  app?.querySelectorAll<HTMLElement>("[data-metric-additions]").forEach(element => {
    const key = element.dataset.metricAdditions as keyof WorldMetrics | undefined;
    if (!key) return;
    const added = worldMetrics?.[key];
    const label = added === null || added === undefined ? "—" : String(added);
    element.textContent = `+${label} / 24H`;
    element.setAttribute("aria-label", `${label} additions in the past 24 hours`);
  });
}

async function refreshWorldMetrics(): Promise<void> {
  try {
    worldMetrics = await fetchWorldMetrics();
    metricsUpdatedAt = worldMetrics ? new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  } catch (error) {
    console.warn("Urban Alchemy world metrics:", error);
    metricsUpdatedAt = "";
  }
  // Patch only the telemetry readouts. Re-rendering the Lobby every 30 seconds
  // destroys the panorama and ticker nodes, restarting both CSS animations.
  if (!activeModule || activeModule === "telemetry") updateWorldTelemetryDisplay();
}

void applyPlatformState().then(async () => {
  // Keep this tab in sync when a magic link is completed in-place or another
  // tab changes the active Supabase identity. The initial bootstrap above
  // already handles sessions restored from the email redirect URL.
  if (platformStatus !== "LOCAL PREVIEW") {
    const { data: { subscription } } = requireSupabase().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        if (localSignOutInProgress || authTransitionInFlight) return;
        queueMicrotask(() => { void rebootstrapAfterAuthTransition(); });
        return;
      }
      if ((event !== "SIGNED_IN" && event !== "USER_UPDATED") || !session) return;
      if (authTransitionInFlight || localSignOutInProgress) return;
      queueMicrotask(() => {
        if (!authTransitionInFlight && !localSignOutInProgress
          && (accountDeactivated || session.user.id !== playerId || (session.user.email ?? "") !== accountEmail)) {
          void rebootstrapAfterAuthTransition();
        }
      });
    });
    window.addEventListener("pagehide", () => { void subscription.unsubscribe(); }, { once: true });
  }
  if (!accountDeactivated) {
    try {
      await recordSiteVisit();
    } catch (error) {
      console.warn("Urban Alchemy visitor metric:", error);
    }
  }
  void refreshWorldMetrics();
});

window.setInterval(() => { void refreshWorldMetrics(); }, 30_000);

// Check the deployed HTML entry point without disturbing the running app.
// Hashed Vite entry assets change on deployment; an update is only activated
// automatically while the player is already at the Lobby. In a module, the
// notice remains available and the update waits until the player returns home.
async function checkForDeploymentUpdate(): Promise<void> {
  if (deploymentUpdateCheckInFlight || deploymentUpdateAvailable) return;
  deploymentUpdateCheckInFlight = true;
  try {
    const indexUrl = new URL("index.html", new URL(import.meta.env.BASE_URL, window.location.origin));
    indexUrl.searchParams.set("_ua_update_check", String(Date.now()));
    const response = await fetch(indexUrl, { cache: "no-store", headers: { "Cache-Control": "no-cache" } });
    if (!response.ok) return;
    const html = await response.text();
    const moduleTag = html.match(/<script\b[^>]*type=["']module["'][^>]*>/i)?.[0];
    const moduleSrc = moduleTag?.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if (!moduleSrc) return;
    const deployedEntryPath = new URL(moduleSrc, window.location.origin).pathname;
    const runningEntryPath = new URL(import.meta.url).pathname;
    if (deployedEntryPath === runningEntryPath) return;

    deploymentUpdateAvailable = true;
    if (activeModule === null && !document.hidden) {
      window.location.reload();
      return;
    }
    if (!deploymentUpdateNoticeShown) {
      deploymentUpdateNoticeShown = true;
      notice = "A new version is ready. Return to the Lobby to apply the update.";
      render();
    }
  } catch (error) {
    console.warn("Urban Alchemy deployment update check:", error);
  } finally {
    deploymentUpdateCheckInFlight = false;
  }
}

window.setInterval(() => { void checkForDeploymentUpdate(); }, 60_000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) void checkForDeploymentUpdate();
});


// Background Radio lives outside module rendering. Its audio element survives
// Lobby/workspace navigation and is started only by an explicit player gesture.
app.addEventListener("click", event => {
  const target = event.target as HTMLElement;
  const previous = target.closest<HTMLElement>("[data-ua-radio-previous]");
  const playback = target.closest<HTMLElement>("[data-ua-radio-playback]");
  const next = target.closest<HTMLElement>("[data-ua-radio-next]");
  if (previous || playback || next) {
    event.preventDefault();
    event.stopPropagation();
    // Touch browsers can retain focus after a tap, leaving the control looking pressed.
    (previous || playback || next)?.blur();
    if (previous) skipBackgroundRadio("previous");
    else if (next) skipBackgroundRadio("next");
    else if (getRadioState().paused) resumeBackgroundRadio();
    else pauseBackgroundRadio();
    return;
  }
  const trigger = target.closest<HTMLElement>("[data-ua-radio-toggle]");
  if (!trigger) return;
  event.preventDefault();
  void toggleBackgroundRadio();
});

window.addEventListener("ua:radio-state", event => {
  const state = (event as CustomEvent<{ playing: boolean; paused: boolean; title: string; kind: string | null; error: string }>).detail;
  document.querySelectorAll<HTMLElement>("[data-ua-radio-open]").forEach(button => { button.setAttribute("aria-pressed", String(state.playing)); button.title = state.playing ? "Open listening room · " + state.title : "Open listening room"; const status = button.querySelector<HTMLElement>(".ua-radio-instrument-status"); if (status) status.textContent = state.playing ? state.paused ? "PAUSED" : "ON AIR" : state.error ? "CHECK STATION" : "OFF"; const arrow = button.querySelector<HTMLElement>(".tile-arrow"); if (arrow) arrow.textContent = state.playing ? state.paused ? "▶" : "Ⅱ" : "♪"; });
  document.querySelectorAll<HTMLElement>("[data-ua-radio-title]").forEach(el => { el.textContent = state.title || "THE WORLD, IN RESONANCE"; });
  document.querySelectorAll<HTMLElement>("[data-ua-radio-status]").forEach(el => { el.textContent = state.playing ? state.paused ? "PAUSED" : "ON AIR" : "STANDBY"; });
  document.querySelectorAll<HTMLElement>("[data-ua-radio-station]").forEach(el => { el.textContent = state.kind === "dj" ? "STATION VOICE" : state.kind === "music" ? "MUSIC TRANSMISSION" : "AWAITING SIGNAL"; });
  document.querySelectorAll<HTMLButtonElement>("[data-ua-radio-toggle]").forEach(button => {
    button.setAttribute("aria-pressed", String(state.playing));
    button.setAttribute("aria-label", state.playing ? "Turn background radio off" : "Turn background radio on");
    button.title = state.playing
      ? "Background Radio · " + (state.paused ? "Paused" : "On") + " · " + state.title
      : state.error || "Background Radio · Off";
    const status = button.querySelector<HTMLElement>(".ua-radio-instrument-status");
    if (status) status.textContent = state.playing ? state.paused ? "PAUSED" : "ON AIR" : state.error ? "CHECK STATION" : "OFF";
    const arrow = button.querySelector<HTMLElement>(".tile-arrow");
    if (arrow) arrow.textContent = state.playing ? state.paused ? "▶" : "Ⅱ" : "♪";
  });
  document.querySelectorAll<HTMLButtonElement>("[data-ua-radio-playback]").forEach(button => {
    button.disabled = !state.playing;
    button.setAttribute("aria-label", state.paused ? "Play" : "Pause");
    button.title = state.paused ? "Play" : "Pause";
    const icon = button.querySelector<HTMLElement>(".ua-radio-playback-icon");
    if (icon) icon.textContent = state.paused ? "▶" : "Ⅱ";
  });
  document.querySelectorAll<HTMLButtonElement>("[data-ua-radio-previous], [data-ua-radio-next]").forEach(button => {
    button.disabled = !state.playing;
  });
});
