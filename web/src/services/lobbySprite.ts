let aura: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let active = false;
let animationFrame = 0;
let reducedMotion = false;
let lastTime = 0;
let drift = { x: 0, y: 0 };
let motes: Array<{ angle: number; radius: number; speed: number; phase: number; size: number }> = [];

function traceMembrane(cx: number, cy: number, t: number): void {
  if (!context) return;
  const points: Array<{ x: number; y: number }> = [];
  const lobes = 16;
  for (let i = 0; i < lobes; i++) {
    const angle = (i / lobes) * Math.PI * 2;
    const wobble = Math.sin(t * 0.38 + i * 1.37) * 16
      + Math.sin(t * 0.21 - i * 0.83) * 8
      + Math.sin(t * 0.67 + i * 2.11) * 4;
    const radius = 61 + wobble;
    points.push({
      x: cx + Math.cos(angle) * radius * (1 + 0.13 * Math.sin(t * 0.29 + 0.8)),
      y: cy + Math.sin(angle) * radius * (0.78 + 0.1 * Math.cos(t * 0.33 - 0.4))
    });
  }
  context.beginPath();
  for (let i = 0; i < points.length; i++) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    if (i === 0) context.moveTo(midX, midY);
    context.quadraticCurveTo(current.x, current.y, midX, midY);
  }
  context.closePath();
}

function draw(now: number): void {
  if (!aura || !context) return;
  // Draw in CSS-pixel coordinates; the backing store is scaled by DPR.
  const width = 600;
  const height = 600;
  context.clearRect(0, 0, width, height);
  const t = now / 1000;
  const cx = width / 2;
  const cy = height / 2;
  const pulse = 0.82 + Math.sin(t * 1.15) * 0.12;

  // Render a broad, uneven membrane with a feathered edge.
  context.save();
  context.filter = "blur(16px)";
  context.shadowColor = "rgba(111,235,157,0.28)";
  context.shadowBlur = 22;
  traceMembrane(cx, cy, t);
  const membrane = context.createRadialGradient(cx - 12, cy - 15, 5, cx, cy, 91);
  membrane.addColorStop(0, "rgba(135,247,171,0.23)");
  membrane.addColorStop(0.62, "rgba(103,218,145,0.17)");
  membrane.addColorStop(1, "rgba(91,204,135,0.045)");
  context.fillStyle = membrane;
  context.fill();
  context.restore();

  // Clip the bloom and every firefly to the living outline. The canvas stays
  // transparent; no rectangular panel or square gradient can show through.
  context.save();
  traceMembrane(cx, cy, t);
  context.clip();

  const bloom = context.createRadialGradient(cx, cy, 2, cx, cy, 86);
  bloom.addColorStop(0, "rgba(177,255,207,0.2)");
  bloom.addColorStop(0.48, "rgba(117,225,163,0.1)");
  bloom.addColorStop(1, "rgba(93,201,139,0)");
  context.fillStyle = bloom;
  context.fillRect(0, 0, width, height);

  for (const mote of motes) {
    const angle = mote.angle + t * mote.speed;
    const flutter = Math.sin(t * 1.7 + mote.phase) * 7;
    const x = cx + Math.cos(angle) * (mote.radius + flutter) * 0.82;
    const y = cy + Math.sin(angle * 0.83 + mote.phase) * (mote.radius * 0.62 + flutter);
    const shimmer = 0.35 + (Math.sin(t * 2.4 + mote.phase) + 1) * 0.3;
    const glow = context.createRadialGradient(x, y, 0, x, y, mote.size * 6);
    glow.addColorStop(0, `rgba(213,255,225,${shimmer})`);
    glow.addColorStop(0.25, `rgba(142,245,177,${shimmer * 0.55})`);
    glow.addColorStop(1, "rgba(116,225,157,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, mote.size * 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = `rgba(220,255,231,${shimmer})`;
    context.beginPath();
    context.arc(x, y, mote.size, 0, Math.PI * 2);
    context.fill();
  }

  const core = context.createRadialGradient(cx, cy, 0, cx, cy, 29 * pulse);
  core.addColorStop(0, "rgba(221,255,231,0.3)");
  core.addColorStop(0.24, "rgba(151,244,181,0.14)");
  core.addColorStop(1, "rgba(126,222,159,0)");
  context.fillStyle = core;
  context.beginPath();
  context.arc(cx, cy, 29 * pulse, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function tick(now: number): void {
  if (!active || document.visibilityState !== "visible") {
    animationFrame = 0;
    return;
  }
  const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
  lastTime = now;
  if (aura && context) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 600;
    if (aura.width !== Math.round(size * dpr) || aura.height !== Math.round(size * dpr)) {
      aura.width = Math.round(size * dpr);
      aura.height = Math.round(size * dpr);
      aura.style.width = size + "px";
      aura.style.height = size + "px";
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(now);
    if (!reducedMotion) {
      const margin = 24;
      const rangeX = Math.max(0, window.innerWidth - size - margin * 2);
      const rangeY = Math.max(0, window.innerHeight - size - margin * 2);
      const targetX = margin + rangeX * (0.5 + 0.39 * Math.sin(now / 19000) + 0.08 * Math.sin(now / 7100));
      const targetY = margin + rangeY * (0.5 + 0.34 * Math.sin(now / 26000 + 1.7) + 0.1 * Math.sin(now / 9700));
      drift.x += (targetX - drift.x) * Math.min(1, dt * 0.32);
      drift.y += (targetY - drift.y) * Math.min(1, dt * 0.32);
    }
    aura.style.transform = `translate3d(${drift.x}px,${drift.y}px,0)`;
  }
  animationFrame = requestAnimationFrame(tick);
}

function sync(): void {
  if (!aura) return;
  const show = active && document.visibilityState === "visible";
  aura.classList.toggle("is-visible", show);
  if (show && !animationFrame) {
    lastTime = 0;
    animationFrame = requestAnimationFrame(tick);
  }
  if (!show && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }
}

export function initializeLobbySprite(): void {
  if (aura) return;
  aura = document.createElement("canvas");
  aura.className = "lobby-aura";
  aura.setAttribute("aria-hidden", "true");
  context = aura.getContext("2d");
  document.body.appendChild(aura);
  motes = Array.from({ length: 19 }, (_, i) => ({
    angle: (i / 19) * Math.PI * 2,
    radius: 15 + ((i * 23) % 44),
    speed: (i % 2 ? 1 : -1) * (0.035 + (i % 5) * 0.009),
    phase: i * 2.17,
    size: 0.8 + (i % 4) * 0.28
  }));
  drift = {
    x: Math.max(24, window.innerWidth * 0.72 - 300),
    y: Math.max(24, window.innerHeight * 0.62 - 300)
  };
  reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
    reducedMotion = event.matches;
  });
  document.addEventListener("visibilitychange", sync);
}

export function setLobbySpriteLobbyActive(isActive: boolean): void {
  active = isActive;
  sync();
}
