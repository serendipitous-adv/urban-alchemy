type Firefly = {
  delay: number;
  xOffset: number;
  yOffset: number;
  phase: number;
  size: number;
  speedBias: number;
};

type Flight = {
  startY: number;
  endY: number;
  control1Y: number;
  control2Y: number;
  duration: number;
  flies: Firefly[];
};

let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let active = false;
let animationFrame = 0;
let reducedMotion = false;
let lastCycle = -1;
let cycleStart = 0;
let flight: Flight | null = null;

const CYCLE_MS = 120_000;
const START_X = 0.045;
const END_X = 0.925;

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createFlight(): Flight {
  const startY = between(0.16, 0.84);
  const endY = Math.max(0.13, Math.min(0.87, startY + between(-0.3, 0.3)));
  const count = Math.floor(between(3, 6));
  return {
    startY,
    endY,
    control1Y: Math.max(0.08, Math.min(0.92, startY + between(-0.4, 0.4))),
    control2Y: Math.max(0.08, Math.min(0.92, endY + between(-0.4, 0.4))),
    duration: between(43, 57),
    flies: Array.from({ length: count }, (_, index) => ({
      delay: index * between(0.12, 0.7),
      xOffset: between(-0.012, 0.012),
      yOffset: between(-0.018, 0.018),
      phase: between(0, Math.PI * 2),
      size: between(1.35, 2.05),
      speedBias: between(0.96, 1.04)
    }))
  };
}

function cubic(a: number, b: number, c: number, d: number, t: number): number {
  const inverse = 1 - t;
  return inverse * inverse * inverse * a
    + 3 * inverse * inverse * t * b
    + 3 * inverse * t * t * c
    + t * t * t * d;
}

function draw(now: number): void {
  if (!canvas || !context) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  context.clearRect(0, 0, width, height);

  if (!cycleStart) cycleStart = now;
  const cycleElapsed = Math.max(0, now - cycleStart);
  const cycle = Math.floor(cycleElapsed / CYCLE_MS);
  if (cycle !== lastCycle) {
    lastCycle = cycle;
    flight = createFlight();
  }
  if (!flight || reducedMotion) return;

  const elapsed = (cycleElapsed % CYCLE_MS) / 1000;
  const progressTime = elapsed / flight.duration;
  if (progressTime < 0 || progressTime > 1.04) return;

  for (const fly of flight.flies) {
    const localTime = elapsed - fly.delay;
    if (localTime < 0 || localTime >= flight.duration) continue;

    const linear = localTime / flight.duration;
    // A gently changing pace: slow, quick, then slow again, always progressing.
    const progress = Math.max(0, Math.min(1,
      linear + (0.105 / (Math.PI * 4)) * Math.sin(linear * Math.PI * 4)
    ));
    const x = cubic(width * START_X, width * 0.27, width * 0.71, width * END_X, progress)
      + width * fly.xOffset;
    const baseY = cubic(
      height * flight.startY,
      height * flight.control1Y,
      height * flight.control2Y,
      height * flight.endY,
      progress
    );

    // Small, phase-shifted oscillations make the group weave around one another.
    const dance = Math.sin(localTime * 0.78 * fly.speedBias + fly.phase) * height * 0.014
      + Math.sin(localTime * 1.31 * fly.speedBias + fly.phase * 0.7) * height * 0.006;
    const y = baseY + height * fly.yOffset + dance;

    // Burn out while still comfortably inside the viewport.
    const burnout = Math.max(0, Math.min(1, (linear - 0.84) / 0.16));
    const fade = 1 - burnout * burnout;
    const shimmer = 0.78 + Math.sin(now / 390 + fly.phase) * 0.16;
    const radius = fly.size * (1 - burnout * 0.62);
    const glowRadius = radius * (7.5 - burnout * 2.5);

    const glow = context.createRadialGradient(x, y, 0, x, y, glowRadius);
    glow.addColorStop(0, `rgba(220,255,229,${0.82 * fade * shimmer})`);
    glow.addColorStop(0.22, `rgba(143,245,177,${0.46 * fade})`);
    glow.addColorStop(1, "rgba(116,225,157,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, glowRadius, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = `rgba(225,255,235,${fade * shimmer})`;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
}

function tick(now: number): void {
  if (!active || document.visibilityState !== "visible") {
    animationFrame = 0;
    return;
  }
  if (canvas && context) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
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
  const show = active && document.visibilityState === "visible";
  canvas.classList.toggle("is-visible", show);
  if (show && !animationFrame) animationFrame = requestAnimationFrame(tick);
  if (!show && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }
}

export function initializeLobbySprite(): void {
  if (canvas) return;
  canvas = document.createElement("canvas");
  canvas.className = "lobby-fireflies";
  canvas.setAttribute("aria-hidden", "true");
  context = canvas.getContext("2d");
  document.body.appendChild(canvas);
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
    reducedMotion = event.matches;
  });
  window.addEventListener("resize", () => {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
  document.addEventListener("visibilitychange", sync);
}

export function setLobbySpriteLobbyActive(isActive: boolean): void {
  active = isActive;
  sync();
}
