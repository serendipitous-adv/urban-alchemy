type FireflyPath = {
  startAt: number;
  duration: number;
  startY: number;
  endY: number;
  control1Y: number;
  control2Y: number;
  size: number;
  phase: number;
};

let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let active = false;
let animationFrame = 0;
let reducedMotion = false;
let lastCycle = -1;
let fireflies: FireflyPath[] = [];

const CYCLE_MS = 120_000;
const START_X = 0.045;
const END_X = 0.93;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createFireflies(): FireflyPath[] {
  return Array.from({ length: 3 }, (_, index) => {
    const startY = randomBetween(0.14, 0.86);
    const endY = Math.max(0.12, Math.min(0.88, startY + randomBetween(-0.34, 0.34)));
    return {
      startAt: index * randomBetween(2.8, 4.2),
      duration: randomBetween(37, 51),
      startY,
      endY,
      control1Y: Math.max(0.08, Math.min(0.92, startY + randomBetween(-0.38, 0.38))),
      control2Y: Math.max(0.08, Math.min(0.92, endY + randomBetween(-0.38, 0.38))),
      size: randomBetween(1.35, 2.05),
      phase: randomBetween(0, Math.PI * 2)
    };
  });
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

  const cycle = Math.floor(now / CYCLE_MS);
  if (cycle !== lastCycle) {
    lastCycle = cycle;
    fireflies = createFireflies();
  }

  if (reducedMotion) return;

  const cycleTime = (now % CYCLE_MS) / 1000;
  for (const fly of fireflies) {
    const elapsed = cycleTime - fly.startAt;
    const duration = fly.duration;
    if (elapsed < 0 || elapsed >= duration) continue;

    const linearProgress = elapsed / duration;
    // Smoothly vary velocity without ever reversing direction.
    const progress = linearProgress
      + (0.12 / (Math.PI * 4)) * (1 - Math.cos(linearProgress * Math.PI * 4));
    const x = cubic(width * START_X, width * 0.29, width * 0.69, width * END_X, progress);
    const y = cubic(
      height * fly.startY,
      height * fly.control1Y,
      height * fly.control2Y,
      height * fly.endY,
      progress
    );

    const burnout = Math.max(0, Math.min(1, (linearProgress - 0.82) / 0.18));
    const fade = 1 - burnout * burnout;
    const shimmer = 0.78 + Math.sin(now / 430 + fly.phase) * 0.16;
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
