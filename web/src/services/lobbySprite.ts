let sprite: HTMLDivElement | null = null;
let lobbyActive = false;

function syncSpriteVisibility(): void {
  if (!sprite) return;
  const shouldShow = lobbyActive && document.visibilityState === "visible";
  sprite.classList.toggle("is-visible", shouldShow);
}

export function initializeLobbySprite(): void {
  if (sprite) return;

  sprite = document.createElement("div");
  sprite.className = "lobby-sprite";
  sprite.setAttribute("aria-hidden", "true");
  sprite.innerHTML = `
    <svg class="lobby-sprite__figure" viewBox="0 0 100 150" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="mesh-fill" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#c0ecd2" stop-opacity=".2"/><stop offset=".5" stop-color="#80cba4" stop-opacity=".07"/><stop offset="1" stop-color="#9bd6b8" stop-opacity=".18"/></linearGradient>
        <radialGradient id="mesh-head"><stop stop-color="#c0ecd2" stop-opacity=".22"/><stop offset="1" stop-color="#75b995" stop-opacity=".04"/></radialGradient>
      </defs>
      <g class="mesh-being">
        <g class="mesh-being__head">
          <path class="mesh-surface" d="M50 8 L63 13 L69 25 L65 39 L55 47 L43 46 L32 38 L29 25 L36 13 Z" fill="url(#mesh-head)"/>
          <g class="mesh-lines">
            <path d="M50 8 L50 47 M36 13 L55 47 L69 25 L43 46 L29 25 L63 13 L32 38 L65 39 L36 13 M50 8 L69 25 L55 47 M50 8 L29 25 L43 46"/>
            <path d="M36 13 L63 13 M29 25 L69 25 M32 38 L65 39 M43 46 L55 47" opacity=".6"/>
            <path d="M39 28 L44 30 M56 30 L61 28" stroke-width="2.2" stroke-linecap="round"/>
          </g>
          <circle cx="42" cy="29" r="1.5" class="mesh-eye"/><circle cx="58" cy="29" r="1.5" class="mesh-eye"/>
        </g>
        <g class="mesh-being__torso">
          <path class="mesh-surface" d="M36 49 L50 45 L64 49 L72 73 L66 94 L58 103 L42 103 L34 94 L28 73 Z" fill="url(#mesh-fill)"/>
          <g class="mesh-lines">
            <path d="M36 49 L50 45 L64 49 L72 73 L66 94 L58 103 L42 103 L34 94 L28 73 Z"/>
            <path d="M36 49 L50 67 L64 49 M50 45 L50 67 L72 73 M50 67 L66 94 L58 103 M50 67 L34 94 L42 103 M28 73 L50 67 L72 73 M36 49 L34 94 M64 49 L66 94 M42 103 L50 88 L58 103 M34 94 L50 88 L66 94"/>
            <path d="M50 67 L50 88 M36 49 L64 49 M34 94 L66 94" opacity=".55"/>
          </g>
          <path class="mesh-core-glow" d="M50 64 L55 72 L50 80 L45 72 Z"/>
        </g>
        <g class="mesh-being__arm mesh-being__arm--left">
          <path class="mesh-surface" d="M35 53 L27 56 L18 77 L12 94 L17 98 L24 84 L35 68 Z" fill="url(#mesh-fill)"/>
          <g class="mesh-lines"><path d="M35 53 L27 56 L18 77 L12 94 L17 98 L24 84 L35 68 Z M27 56 L24 84 L35 68 M18 77 L24 84 L12 94 M27 56 L18 77 L17 98"/></g>
          <circle cx="14.5" cy="96" r="3.4" class="mesh-joint"/>
        </g>
        <g class="mesh-being__arm mesh-being__arm--right">
          <path class="mesh-surface" d="M65 53 L73 56 L82 77 L88 94 L83 98 L76 84 L65 68 Z" fill="url(#mesh-fill)"/>
          <g class="mesh-lines"><path d="M65 53 L73 56 L82 77 L88 94 L83 98 L76 84 L65 68 Z M73 56 L76 84 L65 68 M82 77 L76 84 L88 94 M73 56 L82 77 L83 98"/></g>
          <circle cx="85.5" cy="96" r="3.4" class="mesh-joint"/>
        </g>
        <g class="mesh-being__leg mesh-being__leg--left">
          <path class="mesh-surface" d="M42 99 L50 103 L46 123 L38 143 L30 143 L33 121 Z" fill="url(#mesh-fill)"/>
          <g class="mesh-lines"><path d="M42 99 L50 103 L46 123 L38 143 L30 143 L33 121 Z M42 99 L33 121 L46 123 M50 103 L46 123 L38 143 M33 121 L30 143"/></g>
          <path d="M30 143 L38 143 L39 147 L27 147 Z" class="mesh-foot"/>
        </g>
        <g class="mesh-being__leg mesh-being__leg--right">
          <path class="mesh-surface" d="M58 99 L50 103 L54 123 L62 143 L70 143 L67 121 Z" fill="url(#mesh-fill)"/>
          <g class="mesh-lines"><path d="M58 99 L50 103 L54 123 L62 143 L70 143 L67 121 Z M58 99 L67 121 L54 123 M50 103 L54 123 L62 143 M67 121 L70 143"/></g>
          <path d="M70 143 L62 143 L61 147 L73 147 Z" class="mesh-foot"/>
        </g>
        <g class="mesh-being__particles"><circle cx="19" cy="45" r="1.2"/><circle cx="82" cy="39" r="1"/><circle cx="23" cy="113" r=".9"/><circle cx="78" cy="117" r="1.1"/></g>
      </g>
    </svg>`;

  document.body.appendChild(sprite);
  sprite.dataset.position = "left-low";
  document.addEventListener("visibilitychange", syncSpriteVisibility);
}

export function setLobbySpriteLobbyActive(active: boolean): void {
  lobbyActive = active;
  syncSpriteVisibility();
}
