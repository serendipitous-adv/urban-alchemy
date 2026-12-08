type WebNode = {
  x: number;
  y: number;
  depth: number;
  phase: number;
  driftX: number;
  driftY: number;
  size: number;
};

type WebEdge = {
  from: number;
  to: number;
  phase: number;
  weight: number;
};

type CosmicWeb = {
  nodes: WebNode[];
  edges: WebEdge[];
};

let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let active = true;
let animationFrame = 0;
let reducedMotion = false;
let cosmicWeb: CosmicWeb | null = null;

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createCosmicWeb(): CosmicWeb {
  // A loose, irregular three-dimensional-looking network. Its topology stays
  // stable while the filaments breathe almost imperceptibly.
  const nodes: WebNode[] = Array.from({ length: 54 }, () => ({
    x: between(0.025, 0.975),
    y: between(0.035, 0.965),
    depth: between(0.18, 1),
    phase: between(0, Math.PI * 2),
    driftX: between(0.0015, 0.006),
    driftY: between(0.0015, 0.006),
    size: between(0.55, 1.35)
  }));

  const edgeKeys = new Set<string>();
  const edges: WebEdge[] = [];
  nodes.forEach((node, index) => {
    const nearest = nodes
      .map((other, otherIndex) => ({
        otherIndex,
        distance: Math.hypot(node.x - other.x, node.y - other.y)
      }))
      .filter(item => item.otherIndex !== index && item.distance < 0.255)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 3);

    nearest.forEach(({ otherIndex, distance }) => {
      const low = Math.min(index, otherIndex);
      const high = Math.max(index, otherIndex);
      const key = low + ":" + high;
      if (edgeKeys.has(key)) return;
      edgeKeys.add(key);
      edges.push({
        from: low,
        to: high,
        phase: between(0, Math.PI * 2),
        weight: Math.max(0.12, 1 - distance / 0.255)
      });
    });
  });

  return { nodes, edges };
}

function nodePosition(node: WebNode, now: number, width: number, height: number): Point {
  const time = reducedMotion ? 0 : now / 1000;
  const drift = node.depth * (1 - node.depth * 0.35);
  return {
    x: (node.x + Math.sin(time * 0.075 + node.phase) * node.driftX * drift) * width,
    y: (node.y + Math.cos(time * 0.062 + node.phase * 1.3) * node.driftY * drift) * height
  };
}

type Point = { x: number; y: number };

function draw(now: number): void {
  if (!canvas || !context || !cosmicWeb) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  context.clearRect(0, 0, width, height);

  const positions = cosmicWeb.nodes.map(node => nodePosition(node, now, width, height));
  const time = reducedMotion ? 0 : now / 1000;

  // Filaments are deliberately hairline-thin: the network should feel vast,
  // not like a foreground diagram or a constellation overlay.
  context.lineCap = "round";
  for (const edge of cosmicWeb.edges) {
    const a = cosmicWeb.nodes[edge.from];
    const b = cosmicWeb.nodes[edge.to];
    const start = positions[edge.from];
    const end = positions[edge.to];
    const depth = (a.depth + b.depth) / 2;
    const breathe = reducedMotion
      ? 0.72
      : 0.58 + 0.24 * (0.5 + 0.5 * Math.sin(time * 0.22 + edge.phase));
    const alpha = (0.035 + depth * 0.105) * breathe * edge.weight;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy) || 1;
    const bend = Math.sin(time * 0.11 + edge.phase) * (reducedMotion ? 0 : 3.5) * depth;

    context.beginPath();
    context.moveTo(start.x, start.y);
    context.quadraticCurveTo(
      (start.x + end.x) / 2 - (dy / length) * bend,
      (start.y + end.y) / 2 + (dx / length) * bend,
      end.x,
      end.y
    );
    context.strokeStyle = `rgba(70, 224, 255,${alpha})`;
    context.lineWidth = 0.45 + depth * 0.45;
    context.stroke();
  }

  // A few junctions catch the light, as if distant galaxies sit at the knots
  // of the web. Most nodes remain almost invisible.
  cosmicWeb.nodes.forEach((node, index) => {
    const point = positions[index];
    const signal = reducedMotion
      ? 0.65
      : 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(time * 0.19 + node.phase));
    // A rare, soft glint travels through individual junctions without making
    // the whole network pulse in unison.
    const twinkle = reducedMotion
      ? 1
      : 0.94 + 0.06 * Math.pow(Math.max(0, Math.sin(time * 1.35 + node.phase * 2.7)), 12);
    const alpha = (0.08 + node.depth * 0.22) * signal * twinkle;
    const radius = node.size * (0.55 + node.depth * 0.55);

    if (index % 3 === 0) {
      const glowRadius = 5 + node.depth * 12;
      const glow = context!.createRadialGradient(point.x, point.y, 0, point.x, point.y, glowRadius);
      glow.addColorStop(0, `rgba(104, 235, 255,${alpha * 0.5})`);
      glow.addColorStop(0.35, `rgba(61, 204, 255,${alpha * 0.18})`);
      glow.addColorStop(1, "rgba(61, 204, 255,0)");
      context!.fillStyle = glow;
      context!.beginPath();
      context!.arc(point.x, point.y, glowRadius, 0, Math.PI * 2);
      context!.fill();
    }

    context!.fillStyle = `rgba(166, 246, 255,${alpha})`;
    context!.beginPath();
    context!.arc(point.x, point.y, radius, 0, Math.PI * 2);
    context!.fill();
  });
}

function tick(now: number): void {
  if (!active || document.visibilityState !== "visible") {
    animationFrame = 0;
    return;
  }
  if (canvas && context) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const surface = document.querySelector<HTMLElement>("#app");
    const width = surface?.clientWidth ?? window.innerWidth;
    const height = Math.max(surface?.scrollHeight ?? window.innerHeight, window.innerHeight);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(now);
  }
  animationFrame = requestAnimationFrame(tick);
}

function sync(): void {
  if (!canvas) return;
  const show = document.visibilityState === "visible";
  canvas.classList.toggle("is-visible", show);
  if (show && !animationFrame) animationFrame = requestAnimationFrame(tick);
  if (!show && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }
}

export function initializeLobbySprite(): void {
  const appRoot = document.querySelector<HTMLElement>("#app");
  if (canvas) {
    if (appRoot && canvas.parentElement !== appRoot) appRoot.appendChild(canvas);
    return;
  }
  canvas = document.createElement("canvas");
  canvas.className = "lobby-fireflies";
  // The atmosphere belongs to the application surface and scrolls with it.
  canvas.style.position = "absolute";
  canvas.style.inset = "0 auto auto 0";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "0";
  canvas.setAttribute("aria-hidden", "true");
  context = canvas.getContext("2d");
  cosmicWeb = createCosmicWeb();
  // Keep one persistent canvas inside the shared app root, across module renders.
  (appRoot ?? document.body).appendChild(canvas);

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotion = motionPreference.matches;
  motionPreference.addEventListener("change", event => {
    reducedMotion = event.matches;
    if (active && reducedMotion) draw(performance.now());
  });
  document.addEventListener("visibilitychange", sync);
  // Start the first frame immediately; visibilitychange only fires later.
  sync();
}

export function setLobbySpriteLobbyActive(_isActive: boolean): void {
  // Kept as a compatibility shim: the web now spans every module, not only Lobby.
  active = true;
  sync();
}
