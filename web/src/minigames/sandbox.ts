export type MiniGameEvent = {
  name: "game_started" | "game_progress" | "game_completed";
  payload: Record<string, unknown>;
};

export type MiniGameSandboxOptions = {
  onEvent?: (event: MiniGameEvent) => void;
  onRequest?: (name: string, payload: Record<string, unknown>) => Promise<unknown>;
  onRequest?: (name: string, payload: Record<string, unknown>) => Promise<unknown>;
  onReady?: () => void;
  onError?: (message: string) => void;
  initialState?: unknown;
};

const CHANNEL = "ua-minigame-v1";
const MAX_MESSAGE_BYTES = 24_000;
const ALLOWED_EVENTS = new Set(["game_started", "game_progress", "game_completed"]);

function escapeScriptSource(source: string): string {
  return JSON.stringify(source).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function createMiniGameDocument(gameSource: string): string {
  const encodedSource = escapeScriptSource(gameSource);
  const bootstrap = `(async () => {
    let send = null;
    let savedState = null;
    const connected = new Promise(resolve => {
      const receive = event => {
        if (event.source !== parent || event.data?.channel !== "${CHANNEL}" || event.data?.type !== "connect" || !event.ports?.[0]) return;
        window.removeEventListener("message", receive);
        const port = event.ports[0];
        savedState = event.data.state ?? null;
        send = (type, detail = {}) => port.postMessage({ channel: "${CHANNEL}", type, ...detail });
        port.onmessage = event => { const data = event.data; if (data?.channel !== "${CHANNEL}" || data.type !== "response") return; const pending = pendingRequests.get(String(data.requestId)); if (!pending) return; pendingRequests.delete(String(data.requestId)); if (data.ok) pending.resolve(data.result); else pending.reject(new Error(String(data.error || "Game request failed."))); };
        port.start();
        resolve();
      };
      window.addEventListener("message", receive);
    });
    parent.postMessage({ channel: "${CHANNEL}", type: "bootstrap" }, "*");
    await connected;

    let game = null;
    const pendingRequests = new Map();
    let requestSequence = 0;
    const api = Object.freeze({
      emit(name, payload = {}) {
        if (typeof name !== "string" || !/^[a-z_]{1,40}$/.test(name)) return;
        send("event", { name, payload });
      },
      getState() {
        return savedState;
      },
      request(name, payload = {}) {
        if (typeof name !== "string" || !/^[a-z_]{1,40}$/.test(name)) return Promise.reject(new Error("Unsupported game request."));
        const requestId = String(++requestSequence);
        return new Promise((resolve, reject) => { pendingRequests.set(requestId, { resolve, reject }); send("request", { requestId, name, payload }); });
      },
      setState(nextState) {
        let encoded;
        try { encoded = JSON.stringify(nextState); } catch { return false; }
        if (typeof encoded !== "string" || new TextEncoder().encode(encoded).byteLength > 18000) return false;
        savedState = JSON.parse(encoded);
        send("event", { name: "game_progress", payload: { state: savedState } });
        return true;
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
  const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; navigate-to 'none'";
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;padding:0;font:16px system-ui;color:#e8eee9;background:#0b1018}button,input{font:inherit}button{cursor:pointer}</style></head><body><main id="ua-game-root"></main><script>${bootstrap}</script></body></html>`;
}

/** Mount untrusted game code in a scripts-only opaque-origin iframe. */
export function mountMiniGameSandbox(
  iframe: HTMLIFrameElement,
  gameSource: string,
  options: MiniGameSandboxOptions = {},
): () => void {
  iframe.setAttribute("sandbox", "allow-scripts");
  iframe.referrerPolicy = "no-referrer";
  iframe.title = iframe.title || "Urban Alchemy mini-game";

  let port: MessagePort | null = null;
  const handlePortMessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;
    let encoded = "";
    try { encoded = JSON.stringify(data); } catch { return; }
    if (new TextEncoder().encode(encoded).byteLength > MAX_MESSAGE_BYTES) return;
    if (data.type === "response") {
      const pending = pendingRequests.get(String(data.requestId));
      if (!pending) return;
      pendingRequests.delete(String(data.requestId));
      if (data.ok) pending.resolve(data.result); else pending.reject(new Error(String(data.error || "Game request failed.")));
      return;
    }
    if (data.type === "response") { return; }
    if (data.type === "ready") { options.onReady?.(); return; }
    if (data.type === "error") {
      options.onError?.(typeof data.message === "string" ? data.message.slice(0, 240) : "The game failed.");
      return;
    }
    if (data.type === "request") {
      if (typeof data.requestId !== "string" || typeof data.name !== "string" || !/^[a-z_]{1,40}$/.test(data.name)) return;
      const payload = data.payload;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
      void Promise.resolve(options.onRequest?.(data.name, payload as Record<string, unknown>))
        .then(result => port?.postMessage({ channel: CHANNEL, type: "response", requestId: data.requestId, ok: true, result }))
        .catch(error => port?.postMessage({ channel: CHANNEL, type: "response", requestId: data.requestId, ok: false, error: error instanceof Error ? error.message.slice(0, 240) : "Game request failed." }));
      return;
    }
    if (data.type === "request") {
      if (typeof data.requestId !== "string" || typeof data.name !== "string" || !/^[a-z_]{1,40}$/.test(data.name)) return;
      const payload = data.payload;
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
      void Promise.resolve(options.onRequest?.(data.name, payload as Record<string, unknown>))
        .then(result => port?.postMessage({ channel: CHANNEL, type: "response", requestId: data.requestId, ok: true, result }))
        .catch(error => port?.postMessage({ channel: CHANNEL, type: "response", requestId: data.requestId, ok: false, error: error instanceof Error ? error.message.slice(0, 240) : "Game request failed." }));
      return;
    }
    if (data.type !== "event" || !ALLOWED_EVENTS.has(data.name)) return;
    const payload = data.payload;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
    options.onEvent?.({ name: data.name, payload: payload as Record<string, unknown> });
  };

  const handleBootstrap = (event: MessageEvent) => {
    if (event.source !== iframe.contentWindow || !event.data || event.data.channel !== CHANNEL || event.data.type !== "bootstrap" || port) return;
    const channel = new MessageChannel();
    port = channel.port1;
    port.onmessage = handlePortMessage;
    port.start();
    iframe.contentWindow?.postMessage({ channel: CHANNEL, type: "connect", state: options.initialState ?? null }, "*", [channel.port2]);
  };

  window.addEventListener("message", handleBootstrap);
  iframe.srcdoc = createMiniGameDocument(gameSource);
  return () => {
    window.removeEventListener("message", handleBootstrap);
    port?.close();
    port = null;
    iframe.srcdoc = "<!doctype html><title>Closed</title>";
  };
}
