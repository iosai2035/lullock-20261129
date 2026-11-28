// Lullock — the closing breathing cue. The best-studied sleep pattern is
// slow breathing at about six breaths a minute: four seconds in, six seconds
// out. One job: run that cue — four rounds, then hand the session to the
// good-night screen. The orb grows as the player breathes in and shrinks as
// they breathe out; the words say the same thing the orb shows.
export const INHALE_SECONDS = 4;
export const EXHALE_SECONDS = 6;
export const BREATH_ROUNDS = 4;
const ROUND_SECONDS = INHALE_SECONDS + EXHALE_SECONDS;

export function createBreathing() {
  return {
    elapsed: 0,
    /** 0..4 rounds completed. */
    get round() { return Math.min(BREATH_ROUNDS, Math.floor(this.elapsed / ROUND_SECONDS) + 1); },
    get done() { return this.elapsed >= BREATH_ROUNDS * ROUND_SECONDS; },
    /** Seconds into the current breath. */
    get inRound() { return this.elapsed % ROUND_SECONDS; },
    get inhaling() { return this.inRound < INHALE_SECONDS; },
    /** Orb radius 0..1: eases out on the inhale, eases in on the exhale. */
    get scale() {
      if (this.inhaling) {
        const t = this.inRound / INHALE_SECONDS;
        return 0.55 + 0.45 * (1 - Math.pow(1 - t, 2));
      }
      const t = (this.inRound - INHALE_SECONDS) / EXHALE_SECONDS;
      return 1 - 0.45 * (t * t);
    },
    get label() { return this.inhaling ? 'breathe in' : 'breathe out'; },
    update(dt) { this.elapsed += dt; },
    reset() { this.elapsed = 0; },
  };
}

/** Draw the breathing orb: a soft moon that swells and settles with the breath. */
export function drawBreathing(ctx, breathing, cx, cy, brightness, height = 720) {
  const r = 85 + 95 * breathing.scale;
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.7);
  glow.addColorStop(0, `rgba(243, 230, 184, ${0.3 * brightness + 0.08})`);
  glow.addColorStop(1, 'rgba(243, 230, 184, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.7, 0, Math.PI * 2);
  ctx.fill();

  const disc = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  disc.addColorStop(0, 'rgba(250, 242, 210, 0.98)');
  disc.addColorStop(0.7, 'rgba(238, 222, 165, 0.92)');
  disc.addColorStop(1, 'rgba(214, 190, 122, 0.85)');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Faint round markers, one filling per completed breath. They sit just
  // below the orb, clamped inside the window on short screens.
  const completed = breathing.done ? BREATH_ROUNDS : Math.floor(breathing.elapsed / ROUND_SECONDS);
  const markerY = Math.min(cy + r + 44, height - 26);
  for (let i = 0; i < BREATH_ROUNDS; i += 1) {
    const x = cx + (i - (BREATH_ROUNDS - 1) / 2) * 30;
    const y = markerY;
    ctx.fillStyle = i < completed ? 'rgba(243, 230, 184, 0.9)' : 'rgba(243, 230, 184, 0.3)';
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
