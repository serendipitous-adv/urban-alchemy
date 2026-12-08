type Firefly = {
  centerX: number;
  centerY: number;
  radiusX: number;
  radiusY: number;
  phase: number;
  tilt: number;
  orbitSpeed: number;
  precession: number;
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
      // Each firefly gets its own orbital center and elliptical ring.
      centerX: between(0.18, 0.82),
      centerY: between(0.2, 0.8),
      radiusX: between(0.035, 0.095),
      radiusY: between(0.025, 0.075),
      phase: between(0, Math.PI * 2),
      tilt: between(-0.9, 0.9),
      // Slow, steady revolutions; no sudden changes in direction or speed.
      orbitSpeed: between(0.075, 0.13) * (Math.random() < 0.5 ? -1 : 1),
      precession: between(-0.009, 0.009),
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
    const angle = fly.phase + localTime * fly.orbitSpeed;
    // A slowly precessing orbital plane gives each path a gyroscope-like feel.
    const tilt = fly.tilt + Math.sin(localTime * fly.precession) * 0.12;
    const cosTilt = Math.cos(tilt);
    const sinTilt = Math.sin(tilt);
    const orbitX = Math.cos(angle) * fly.radiusX;
    const orbitY = Math.sin(angle) * fly.radiusY;
    const normalizedX = fly.centerX + orbitX * cosTilt - orbitY * sinTilt;
    const normalizedY = fly.centerY + orbitX * sinTilt + orbitY * cosTilt;
    const x = normalizedX * width;
    const y = normalizedY * height;

    // The invisible hoop travels with the orbital path. The firefly is fixed
    // to its circumference, so it moves only as the hoop translates and spins.
    const hoopSpin = localTime * 0.72 + fly.phase;
    const hoopRadius = 5.5;
    const hoopX = Math.cos(tilt);
    const hoopY = Math.sin(tilt);
    const lightOffsetX = Math.cos(hoopSpin) * hoopRadius;
    const lightOffsetY = Math.sin(hoopSpin) * hoopRadius * 0.48;
    const lightX = x + lightOffsetX * hoopX - lightOffsetY * hoopY;
    const lightY = y + lightOffsetX * hoopY + lightOffsetY * hoopX;

    // A very slight vertical bob keeps the motion organic without wobbling.
    const bob = Math.sin(angle * 0.5 + fly.phase) * height * 0.002;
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

    // A short, faint tracer follows the same point on the invisible spinning hoop.
    // Its sampled points form one continuous path behind the attached firefly.
    context.save();
    context.beginPath();
    let hasTrailPoint = false;
    for (let sample = 8; sample >= 1; sample -= 1) {
      const trailTime = localTime - sample * 0.075;
      if (trailTime < 0) continue;
      const trailAngle = fly.phase + trailTime * fly.orbitSpeed;
      const trailTilt = fly.tilt + Math.sin(trailTime * fly.precession) * 0.12;
      const trailX = (fly.centerX
        + Math.cos(trailAngle) * fly.radiusX * Math.cos(trailTilt)
        - Math.sin(trailAngle) * fly.radiusY * Math.sin(trailTilt)) * width;
      const trailY = (fly.centerY
        + Math.cos(trailAngle) * fly.radiusX * Math.sin(trailTilt)
        + Math.sin(trailAngle) * fly.radiusY * Math.cos(trailTilt)) * height;
      const trailSpin = trailTime * 0.72 + fly.phase;
      const trailOffsetX = Math.cos(trailSpin) * hoopRadius;
      const trailOffsetY = Math.sin(trailSpin) * hoopRadius * 0.48;
      const trailLightX = trailX + trailOffsetX * Math.cos(trailTilt)
        - trailOffsetY * Math.sin(trailTilt);
      const trailLightY = trailY + trailOffsetX * Math.sin(trailTilt)
        + trailOffsetY * Math.cos(trailTilt);
      if (!hasTrailPoint) {
        context.moveTo(trailLightX, trailLightY);
        hasTrailPoint = true;
      } else {
        context.lineTo(trailLightX, trailLightY);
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
