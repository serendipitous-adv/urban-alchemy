import { searchMessagePlayers, type MessagePlayer } from "./messenger";

type MentionTarget = HTMLInputElement | HTMLTextAreaElement;
type MentionMatch = { start: number; end: number; query: string };

let sequence = 0;
let activeTarget: MentionTarget | null = null;
let activeMatch: MentionMatch | null = null;
let activePlayers: MessagePlayer[] = [];
let activeIndex = 0;
let popup: HTMLDivElement | null = null;

function isTextTarget(target: EventTarget | null): target is MentionTarget {
  if (target instanceof HTMLTextAreaElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return ["text", "search", "url", "tel"].includes((target.type || "text").toLowerCase())
    && !target.readOnly && !target.disabled;
}

function findMention(target: MentionTarget): MentionMatch | null {
  const caret = target.selectionStart ?? target.value.length;
  const before = target.value.slice(0, caret);
  const match = before.match(/(^|\s)@([a-zA-Z0-9_.-]*)$/);
  if (!match) return null;
  const start = caret - match[0].length + match[1].length;
  return { start, end: caret, query: match[2] };
}

function ensurePopup(): HTMLDivElement {
  if (popup?.isConnected) return popup;
  popup = document.createElement("div");
  popup.id = "ua-global-mention-suggestions";
  popup.className = "ua-mention-suggestions";
  popup.setAttribute("role", "listbox");
  popup.hidden = true;
  document.body.append(popup);
  return popup;
}

function hide(): void {
  sequence++;
  const element = ensurePopup();
  element.hidden = true;
  element.replaceChildren();
  activeTarget = null;
  activeMatch = null;
  activePlayers = [];
  activeIndex = 0;
}

function positionPopup(target: MentionTarget): void {
  const element = ensurePopup();
  const rect = target.getBoundingClientRect();
  const width = Math.min(Math.max(rect.width, 240), window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
  element.style.left = `${left}px`;
  element.style.width = `${width}px`;
  element.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 230)}px`;
}

function choose(index: number): void {
  if (!activeTarget || !activeMatch || !activePlayers[index]) return;
  const target = activeTarget;
  const match = activeMatch;
  const handle = activePlayers[index].handle;
  if (!handle) return;
  const before = target.value.slice(0, match.start);
  const after = target.value.slice(match.end);
  const insertion = `@${handle} `;
  target.value = before + insertion + after;
  const caret = before.length + insertion.length;
  target.focus();
  target.setSelectionRange(caret, caret);
  target.dispatchEvent(new Event("input", { bubbles: true }));
  hide();
}

function renderPlayers(players: MessagePlayer[], target: MentionTarget): void {
  const element = ensurePopup();
  activePlayers = players;
  activeIndex = 0;
  element.replaceChildren();
  if (!players.length) {
    const empty = document.createElement("div");
    empty.className = "ua-mention-empty";
    empty.textContent = "No matching players";
    element.append(empty);
  } else {
    players.forEach((player, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ua-mention-option";
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", index === 0 ? "true" : "false");
      button.dataset.mentionIndex = String(index);
      const name = document.createElement("strong");
      name.textContent = player.display_name || "Player";
      const handle = document.createElement("small");
      handle.textContent = player.handle ? `@${player.handle}` : "";
      const copy = document.createElement("span");
      copy.className = "ua-mention-option-copy";
      copy.append(name, handle);
      button.append(copy);
      element.append(button);
    });
  }
  positionPopup(target);
  element.hidden = false;
}

async function search(target: MentionTarget): Promise<void> {
  const match = findMention(target);
  if (!match) { hide(); return; }
  const request = ++sequence;
  activeTarget = target;
  activeMatch = match;
  const element = ensurePopup();
  element.innerHTML = '<div class="ua-mention-loading">Searching players…</div>';
  positionPopup(target);
  element.hidden = false;
  try {
    const players = await searchMessagePlayers(match.query);
    if (request !== sequence || !target.isConnected) return;
    const current = findMention(target);
    if (!current || current.query !== match.query) return;
    activeTarget = target;
    activeMatch = current;
    renderPlayers(players, target);
  } catch {
    if (request !== sequence) return;
    element.textContent = "Player search is temporarily unavailable.";
    element.hidden = false;
  }
}

export function initializeGlobalMentionAutocomplete(): void {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root || root.dataset.mentionAutocompleteReady === "true") return;
  root.dataset.mentionAutocompleteReady = "true";

  root.addEventListener("input", event => {
    if (!isTextTarget(event.target)) return;
    void search(event.target);
  }, true);

  document.addEventListener("click", event => {
    const origin = event.target;
    if (!(origin instanceof Element)) return;
    const option = origin.closest<HTMLButtonElement>("[data-mention-index]");
    if (!option || !activeTarget) return;
    event.preventDefault();
    choose(Number(option.dataset.mentionIndex));
  }, true);

  root.addEventListener("keydown", event => {
    if (!activeTarget || ensurePopup().hidden) return;
    if (event.key === "Escape") { hide(); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!activePlayers.length) return;
      event.preventDefault();
      activeIndex = (activeIndex + (event.key === "ArrowDown" ? 1 : -1) + activePlayers.length) % activePlayers.length;
      ensurePopup().querySelectorAll<HTMLButtonElement>("[data-mention-index]").forEach((button, index) => {
        button.setAttribute("aria-selected", index === activeIndex ? "true" : "false");
      });
      return;
    }
    if (event.key === "Enter" && activePlayers.length) {
      event.preventDefault();
      choose(activeIndex);
    }
  }, true);

  document.addEventListener("pointerdown", event => {
    const origin = event.target;
    if (!(origin instanceof Element)) return;
    if (origin.closest("#ua-global-mention-suggestions")) return;
    if (activeTarget && origin !== activeTarget && !activeTarget.contains(origin)) hide();
  });

  window.addEventListener("resize", () => {
    if (activeTarget && !ensurePopup().hidden) positionPopup(activeTarget);
  });
  window.addEventListener("scroll", () => {
    if (activeTarget && !ensurePopup().hidden) positionPopup(activeTarget);
  }, true);
}
