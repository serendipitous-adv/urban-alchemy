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
  moonPhase: number;
  moonSpeed: number;
  moonRadiusX: number;
  moonRadiusY: number;
  moonTilt: number;
  talkPhase: number;
  pulseCode: number;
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
  // Reject nearby anchors so the lights occupy distinct parts of the lobby.
  const anchors: Point[] = [];
  for (let attempt = 0; anchors.length < count && attempt < 120; attempt += 1) {
    const candidate = { x: between(0.16, 0.84), y: between(0.18, 0.82) };
    if (anchors.every(point => Math.hypot(point.x - candidate.x, point.y - candidate.y) > 0.24)) anchors.push(candidate);
  }
  while (anchors.length < count) {
    const index = anchors.length;
    anchors.push({ x: index % 2 ? 0.78 : 0.22, y: index < 2 ? 0.24 : 0.76 });
  }
  return {
    duration: between(54, 68),
    flies: Array.from({ length: count }, (_, index) => ({
      // Each light follows one fixed forward trajectory while orbiting it.
      // The combination creates a projected corkscrew/helix, not wandering.
      startX: Math.max(0.08, Math.min(0.92, anchors[index].x + between(-0.07, 0.07))),
      startY: Math.max(0.1, Math.min(0.9, anchors[index].y + between(-0.07, 0.07))),
      endX: Math.max(0.08, Math.min(0.92, anchors[index].x + between(-0.07, 0.07))),
      endY: Math.max(0.1, Math.min(0.9, anchors[index].y + between(-0.07, 0.07))),
      radiusX: between(0.012, 0.022),
      radiusY: between(0.012, 0.022),
      phase: between(0, Math.PI * 2),
      tilt: between(-0.8, 0.8),
      // A small, consistent number of revolutions over the full trajectory.
      orbitTurns: between(2.2, 3.4),
      moonPhase: between(0, Math.PI * 2),
      // One moon follows a wide, slow oval rather than a tight circle.
      moonSpeed: between(0.42, 0.62),
      moonRadiusX: between(19, 25),
      moonRadiusY: between(6, 9),
      moonTilt: between(-0.35, 0.35),
      talkPhase: index * 1.7 + between(0, 0.5),
      pulseCode: index % 3,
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
    // Distinct short/long signal bursts create a visible Morse-like conversation.
    const morsePatterns = [
      [1, 0, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1],
      [1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 1, 1, 1],
      [1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1]
    ];
    const signalTime = ((now / 1000 + fly.talkPhase * 0.55) % 3.4 + 3.4) % 3.4;
    const signalSlot = Math.floor(signalTime / 0.18);
    const signalOn = morsePatterns[fly.pulseCode][signalSlot] === 1;
    const pulse = signalOn ? 1 : 0.28;
    const shimmer = 0.62 + pulse * 0.62 + Math.sin(now / 1450 + fly.phase) * 0.035;
    // The bright center carries the signal; its surrounding haze stays calm.
    const radius = fly.size * (1 - disappear * 0.35) * (signalOn ? 1.28 : 0.72);
    const glowRadius = fly.size * 10.5;

    // A steady, pale-blue neon haze sits behind the independently pulsing core.
    const glow = context.createRadialGradient(lightX, lightY, 0, lightX, lightY, glowRadius);
    glow.addColorStop(0, `rgba(185,215,255,${0.34 * fade})`);
    glow.addColorStop(0.28, `rgba(145,195,255,${0.22 * fade})`);
    glow.addColorStop(0.62, `rgba(115,175,245,${0.10 * fade})`);
    glow.addColorStop(1, "rgba(115,175,245,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(lightX, lightY, glowRadius, 0, Math.PI * 2);
    context.fill();

    // One firefly alone has a tiny moon, circling faster than its main path.
    if (fly === flight.flies[0]) {
      const moonAngle = now / 1000 * fly.moonSpeed + fly.moonPhase;
      const ovalX = Math.cos(moonAngle) * fly.moonRadiusX;
      const ovalY = Math.sin(moonAngle) * fly.moonRadiusY;
      const moonX = lightX + ovalX * Math.cos(fly.moonTilt) - ovalY * Math.sin(fly.moonTilt);
      const moonY = lightY + ovalX * Math.sin(fly.moonTilt) + ovalY * Math.cos(fly.moonTilt);
      const moonAlpha = fade * (0.72 + (signalOn ? 0.22 : 0));
      context.fillStyle = `rgba(255,180,250,${moonAlpha})`;
      context.beginPath();
      context.arc(moonX, moonY, Math.max(0.55, radius * 0.42), 0, Math.PI * 2);
      context.fill();
    }

    context.fillStyle = `rgba(255,250,255,${Math.min(1, fade * (signalOn ? 1 : 0.38) * shimmer)})`;
    context.beginPath();
    context.arc(lightX, lightY, radius, 0, Math.PI * 2);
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
      context.strokeStyle = `rgba(112,239,255,${0.24 * fade})`;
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
  // Keep the effect in the viewport rather than in the scrolling document.
  // Inline positioning also protects against host-page canvas styles.
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "0";
  canvas.style.transform = "translateZ(0)";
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
