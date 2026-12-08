const APPEARANCE_DURATION_MS = 6_000;
const FIRST_APPEARANCE_MS = 6 * 60_000;
const APPEARANCE_INTERVAL_MS = 12 * 60_000;
const TICK_INTERVAL_MS = 250;

const motions = ["look", "wave", "stretch", "scan", "step"] as const;
const positions = ["left-low", "right-low", "left-high", "right-high", "left-mid"] as const;

let sprite: HTMLDivElement | null = null;
let lobbyActive = false;
let activeLobbyTimeMs = 0;
let nextAppearanceAtMs = FIRST_APPEARANCE_MS;
let animationElapsedMs = 0;
let animationActive = false;
let appearanceIndex = 0;
let lastTickAt = 0;

function syncSpriteVisibility(): void {
  if (!sprite) return;
  const shouldShow = lobbyActive && document.visibilityState === "visible" && animationActive;
  sprite.classList.toggle("is-visible", shouldShow);
}

function startAppearance(): void {
  if (!sprite) return;
  const index = appearanceIndex % motions.length;
  sprite.dataset.motion = motions[index];
  sprite.dataset.position = positions[index];
  appearanceIndex += 1;
  animationElapsedMs = 0;
  animationActive = true;
  syncSpriteVisibility();
}

function tick(): void {
  const now = performance.now();
  const delta = Math.min(now - lastTickAt, 1_000);
  lastTickAt = now;

  if (!lobbyActive || document.visibilityState !== "visible") {
    syncSpriteVisibility();
    return;
  }

  activeLobbyTimeMs += delta;

  if (animationActive) {
    animationElapsedMs += delta;
    if (animationElapsedMs >= APPEARANCE_DURATION_MS) {
      animationActive = false;
      animationElapsedMs = 0;
    }
  }

  if (!animationActive && activeLobbyTimeMs >= nextAppearanceAtMs) {
    startAppearance();
    nextAppearanceAtMs += APPEARANCE_INTERVAL_MS;
  }

  syncSpriteVisibility();
}

export function initializeLobbySprite(): void {
  if (sprite) return;

  sprite = document.createElement("div");
  sprite.className = "lobby-sprite";
  sprite.setAttribute("aria-hidden", "true");
  sprite.innerHTML = `
    <svg class="lobby-sprite__figure" viewBox="0 0 48 78" xmlns="http://www.w3.org/2000/svg">
      <g class="lobby-sprite__lines" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <path class="lobby-sprite__torso" stroke-width="1.45" d="M24 17 L24 43"/>
        <path stroke-width="1.35" d="M15 23 L33 23"/><path class="lobby-sprite__arm-left" stroke-width="1.35" d="M15 23 L10 37 L12 47"/><path class="lobby-sprite__arm-right" stroke-width="1.35" d="M33 23 L38 37 L36 47"/>
        <path class="lobby-sprite__leg-left" stroke-width="1.35" d="M24 43 L16 52 L13 68"/><path class="lobby-sprite__leg-right" stroke-width="1.35" d="M24 43 L32 52 L35 68"/>
        <path stroke-width="1.15" d="M8 69 L16 69 M32 69 L40 69"/>
        <path stroke-width="1.05" d="M19 19 L24 17 L29 19 M20 39 L24 43 L28 39"/>
        <g class="lobby-sprite__head"><circle cx="24" cy="11" r="6.4" stroke-width="1.4"/><circle cx="21.6" cy="10.5" r="0.8" fill="currentColor" stroke="none"/><circle cx="26.4" cy="10.5" r="0.8" fill="currentColor" stroke="none"/></g>
        <circle cx="24" cy="23" r="1.7" fill="#0b1213" stroke-width="1.1"/>
        <circle cx="15" cy="23" r="1.5" fill="#0b1213" stroke-width="1.05"/>
        <circle cx="33" cy="23" r="1.5" fill="#0b1213" stroke-width="1.05"/>
        <circle cx="24" cy="43" r="1.7" fill="#0b1213" stroke-width="1.1"/>
        <circle cx="16" cy="52" r="1.35" fill="#0b1213" stroke-width="1"/>
        <circle cx="32" cy="52" r="1.35" fill="#0b1213" stroke-width="1"/>
        <circle cx="10" cy="37" r="1.15" fill="#0b1213" stroke-width="1"/>
        <circle cx="38" cy="37" r="1.15" fill="#0b1213" stroke-width="1"/>
        <circle cx="13" cy="68" r="1.15" fill="#0b1213" stroke-width="1"/>
        <circle cx="35" cy="68" r="1.15" fill="#0b1213" stroke-width="1"/>
      </g>
      <path class="lobby-sprite__head-glint" d="M20 6.5 Q24 3.5 28 7" fill="none" stroke="currentColor" stroke-width=".8" opacity=".65"/>
    </svg>`;
  document.body.appendChild(sprite);

  lastTickAt = performance.now();
  window.setInterval(tick, TICK_INTERVAL_MS);
  document.addEventListener("visibilitychange", syncSpriteVisibility);
}

export function setLobbySpriteLobbyActive(active: boolean): void {
  lobbyActive = active;
  syncSpriteVisibility();
}
