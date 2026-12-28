export type MiniGameEvent = {
  name: "game_started" | "game_progress" | "game_completed";
  payload: Record<string, unknown>;
};

export type MiniGameSandboxOptions = {
  onEvent?: (event: MiniGameEvent) => void;
  onReady?: () => void;
  onError?: (message: string) => void;
};

const CHANNEL = "ua-minigame-v1";
const MAX_MESSAGE_BYTES = 4096;
const ALLOWED_EVENTS = new Set(["game_started", "game_progress", "game_completed"]);

function escapeScriptSource(source: string): string {
  return JSON.stringify(source).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function createMiniGameDocument(gameSource: string): string {
  const encodedSource = escapeScriptSource(gameSource);
  const bootstrap = `(() => {
    const send = (type, detail = {}) => parent.postMessage({ channel: "${CHANNEL}", type, ...detail }, "*");
    let game = null;
    const api = Object.freeze({
      emit(name, payload = {}) {
        if (typeof name !== "string" || !/^[a-z_]{1,40}$/.test(name)) return;
        send("event", { name, payload });
      }
    });
    window.UA_MINIGAME = Object.freeze({
      version: 1,
      register(candidate) {
        if (game || !candidate || typeof candidate.mount !== "function") throw new Error("Register exactly one game mount function.");
        game = candidate;
      }
    });
    const script = document.createElement("script");
    script.textContent = ${encodedSource};
    script.onerror = () => send("error", { message: "The game script could not be loaded." });
    document.body.appendChild(script);
    if (!game) {
      send("error", { message: "The game did not register a mount function." });
      return;
    }
    try {
      game.mount(document.getElementById("ua-game-root"), api);
      send("ready");
    } catch (error) {
      send("error", { message: error instanceof Error ? error.message.slice(0, 240) : "The game failed to start." });
    }
  })();`;
  const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'";
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:16px;font:16px system-ui;color:#e8eee9;background:#101915}button,input{font:inherit;margin:4px;padding:8px}button{cursor:pointer}</style></head><body><main id="ua-game-root"></main><script>${bootstrap}</script></body></html>`;
}

/**
 * Mount untrusted game code in a scripts-only opaque-origin iframe.
 * Events are requests only; the parent application must never award XP from them directly.
 */
export function mountMiniGameSandbox(
  iframe: HTMLIFrameElement,
  gameSource: string,
  options: MiniGameSandboxOptions = {},
): () => void {
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.referrerPolicy = "no-referrer";
  iframe.title = iframe.title || "Urban Alchemy mini-game preview";

  const handleMessage = (event: MessageEvent) => {
    if (event.source !== iframe.contentWindow || !event.data || event.data.channel !== CHANNEL) return;
    let encoded = "";
    try { encoded = JSON.stringify(event.data); } catch { return; }
    if (new TextEncoder().encode(encoded).byteLength > MAX_MESSAGE_BYTES) return;
    if (event.data.type === "ready") { options.onReady?.(); return; }
    if (event.data.type === "error") {
      options.onError?.(typeof event.data.message === "string" ? event.data.message.slice(0, 240) : "The game failed.");
      return;
    }
    if (event.data.type !== "event" || !ALLOWED_EVENTS.has(event.data.name)) return;
    const payload = event.data.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
    options.onEvent?.({ name: event.data.name, payload: payload as Record<string, unknown> });
  };

  window.addEventListener("message", handleMessage);
  iframe.srcdoc = createMiniGameDocument(gameSource);
  return () => {
    window.removeEventListener("message", handleMessage);
    iframe.srcdoc = "<!doctype html><title>Closed</title>";
  };
}
