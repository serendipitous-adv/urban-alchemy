type Firefly = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  radiusX: number;
  radiusY: number;
  phase: number;
  tilt: number;
  orbitTurns: number;
  size: number;
  delay: number;
};

type Point = { x: number; y: number };

type Flight = {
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

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createFlight(): Flight {
  const count = Math.floor(between(3, 6));
  return {
    duration: between(54, 68),
    flies: Array.from({ length: count }, (_, index) => ({
      // Each light follows one fixed forward trajectory while orbiting it.
      // The combination creates a projected corkscrew/helix, not wandering.
      startX: between(0.2, 0.8),
      startY: between(0.2, 0.8),
      endX: between(0.2, 0.8),
      endY: between(0.2, 0.8),
      radiusX: between(0.018, 0.034),
      radiusY: between(0.018, 0.034),
      phase: between(0, Math.PI * 2),
      tilt: between(-0.8, 0.8),
      // A small, consistent number of revolutions over the full trajectory.
      orbitTurns: between(2.2, 3.4),
      size: between(1.25, 1.8),
      delay: index * between(0.5, 1.6)
    }))
  };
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

  for (const fly of flight.flies) {
    const localTime = elapsed - fly.delay;
    if (localTime < 0 || localTime >= flight.duration) continue;

    const progress = localTime / flight.duration;
    // The orbital axis advances on a fixed path. The firefly revolves around
    // that moving axis at a steady rate, producing a smooth corkscrew.
    const axisX = fly.startX + (fly.endX - fly.startX) * progress;
    const axisY = fly.startY + (fly.endY - fly.startY) * progress;
    const angle = fly.phase + progress * fly.orbitTurns * Math.PI * 2;
    const orbitX = Math.cos(angle) * fly.radiusX;
    const orbitY = Math.sin(angle) * fly.radiusY;
    const normalizedX = axisX + orbitX * Math.cos(fly.tilt) - orbitY * Math.sin(fly.tilt);
    const normalizedY = axisY + orbitX * Math.sin(fly.tilt) + orbitY * Math.cos(fly.tilt);
    const x = normalizedX * width;
    const y = normalizedY * height;
    const lightX = x;
    const lightY = y;

    const appear = Math.min(1, progress / 0.08);
    const disappear = Math.max(0, Math.min(1, (progress - 0.88) / 0.12));
    const fade = appear * (1 - disappear * disappear);
    const shimmer = 0.84 + Math.sin(now / 850 + fly.phase) * 0.1;
    const radius = fly.size * (1 - disappear * 0.35);
    const glowRadius = radius * 7.2;

    // A fuller, still-soft orchid glow complements the console's phosphor green.
    const glow = context.createRadialGradient(lightX, lightY + bob, 0, lightX, lightY + bob, glowRadius);
    glow.addColorStop(0, `rgba(250,235,255,${0.72 * fade * shimmer})`);
    glow.addColorStop(0.3, `rgba(205,169,224,${0.38 * fade})`);
    glow.addColorStop(1, "rgba(169,125,190,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(lightX, lightY + bob, glowRadius, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = `rgba(246,229,252,${0.94 * fade * shimmer})`;
    context.beginPath();
    context.arc(lightX, lightY + bob, radius, 0, Math.PI * 2);
    context.fill();

    // A short, faint tracer samples the same deterministic corkscrew path.
    context.save();
    context.beginPath();
    let hasTrailPoint = false;
    for (let sample = 8; sample >= 1; sample -= 1) {
      const trailTime = localTime - sample * 0.075;
      if (trailTime < 0) continue;
      const trailProgress = trailTime / flight.duration;
      const trailAxisX = fly.startX + (fly.endX - fly.startX) * trailProgress;
      const trailAxisY = fly.startY + (fly.endY - fly.startY) * trailProgress;
      const trailAngle = fly.phase + trailProgress * fly.orbitTurns * Math.PI * 2;
      const trailOrbitX = Math.cos(trailAngle) * fly.radiusX;
      const trailOrbitY = Math.sin(trailAngle) * fly.radiusY;
      const trailX = (trailAxisX
        + trailOrbitX * Math.cos(fly.tilt)
        - trailOrbitY * Math.sin(fly.tilt)) * width;
      const trailY = (trailAxisY
        + trailOrbitX * Math.sin(fly.tilt)
        + trailOrbitY * Math.cos(fly.tilt)) * height;
      if (!hasTrailPoint) {
        context.moveTo(trailX, trailY);
        hasTrailPoint = true;
      } else {
        context.lineTo(trailX, trailY);
      }
    }
    if (hasTrailPoint) {
      context.lineTo(lightX, lightY);
      context.strokeStyle = `rgba(226,198,241,${0.14 * fade})`;
      context.lineWidth = 0.9;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.stroke();
    }
    context.restore();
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
