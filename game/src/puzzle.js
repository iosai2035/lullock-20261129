// Lullock — the moon-ring puzzle. Three concentric rings form one large soft
// moon. Each ring carries a crescent pattern with a gap; the player turns a
// ring slowly (drag with the mouse, or arrow keys) until its crescent lines
// up with the others. A ring within a few degrees of its home angle settles
// with a gentle ease, a soft chime, and the night dims a little further.
// There is no score, no timer and no fail state: a ring can only settle.
import { PHASE_BREATHING, PHASE_DISSOLVE, PHASE_END } from './dim.js';

export const RING_COUNT = 3;
/** Degrees of slack before a ring counts as home and settles. */
const SNAP_DEGREES = 5;
/** A dragged ring never spins faster than this, however fast the hand moves. */
const MAX_DRAG_DEGREES_PER_SECOND = 90;
/** Keyboard turns, degrees per press. */
const KEY_STEP_DEGREES = 2.5;

const TAU = Math.PI * 2;

function normalizeDegrees(deg) {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

function shortestDelta(from, to) {
  return normalizeDegrees(to - from);
}

/** One ring: its band on the moon, its crescent, where it starts, where home is. */
function makeRing(index, radius, thickness, startAngle, homeAngle) {
  return {
    index,
    radius,
    thickness,
    angle: startAngle,
    home: homeAngle,
    target: startAngle,
    settled: false,
    settling: false,
    settleT: 0,
    // Crescent arcs, in degrees of the ring's own rotation. Each arc is a
    // glowing crescent segment; the gaps between them are the night showing
    // through, so the three rings only read as a full moon when aligned.
    arcs: index === 0
      ? [[-70, 60], [110, 190]]
      : index === 1
        ? [[-40, 110], [150, 240]]
        : [[-90, 20], [80, 200]],
  };
}

export function createPuzzle() {
  const rings = [
    makeRing(0, 104, 30, -52, 0),
    makeRing(1, 148, 30, 74, 0),
    makeRing(2, 192, 30, -128, 0),
  ];
  return {
    rings,
    selected: 0,
    dragging: null,
    dragAngle: 0,
    /** Rings settled so far, 0..3. */
    get settledCount() { return rings.filter((r) => r.settled).length; },
    get progress() { return rings.filter((r) => r.settled).length / RING_COUNT; },
    get allSettled() { return rings.every((r) => r.settled); },
  };
}

/** Which ring, if any, sits under a point at distance `d` from the centre. */
export function ringAtDistance(puzzle, d) {
  for (const ring of puzzle.rings) {
    if (Math.abs(d - ring.radius) <= ring.thickness / 2 + 14) return ring;
  }
  return null;
}

export function selectRing(puzzle, index) {
  puzzle.selected = ((index % RING_COUNT) + RING_COUNT) % RING_COUNT;
}

export function nudgeSelected(puzzle, degrees) {
  const ring = puzzle.rings[puzzle.selected];
  if (ring.settled || ring.settling) return;
  ring.angle = normalizeDegrees(ring.angle + degrees);
  trySettle(puzzle, ring);
}

function trySettle(puzzle, ring) {
  if (ring.settled || ring.settling) return false;
  if (Math.abs(shortestDelta(ring.angle, ring.home)) <= SNAP_DEGREES) {
    ring.settling = true;
    ring.settleT = 0;
    return true;
  }
  return false;
}

/** Advance settling animations; returns rings that finished settling this step. */
export function updatePuzzle(puzzle, dt) {
  const finished = [];
  for (const ring of puzzle.rings) {
    if (!ring.settling) continue;
    ring.settleT += dt / 1.6;
    const t = Math.min(1, ring.settleT);
    const eased = 1 - Math.pow(1 - t, 3);
    const start = ring.angle;
    ring.angle = normalizeDegrees(start + shortestDelta(start, ring.home) * eased);
    if (t >= 1) {
      ring.angle = ring.home;
      ring.settling = false;
      ring.settled = true;
      finished.push(ring);
    }
  }
  return finished;
}

/** Begin a drag on `ring` from pointer angle `pointerDeg`. */
export function beginDrag(puzzle, ring, pointerDeg) {
  if (ring.settled || ring.settling) return false;
  puzzle.dragging = ring;
  puzzle.dragAngle = pointerDeg;
  puzzle.selected = ring.index;
  return true;
}

/** Follow the pointer, capped at a gentle turning speed. */
export function moveDrag(puzzle, pointerDeg, dt) {
  const ring = puzzle.dragging;
  if (!ring) return;
  const delta = shortestDelta(puzzle.dragAngle, pointerDeg);
  const maxStep = MAX_DRAG_DEGREES_PER_SECOND * Math.max(dt, 1 / 120);
  const step = Math.max(-maxStep, Math.min(maxStep, delta));
  ring.angle = normalizeDegrees(ring.angle + step);
  puzzle.dragAngle = normalizeDegrees(puzzle.dragAngle + step);
}

/** Release the drag; a ring near home settles. */
export function endDrag(puzzle) {
  const ring = puzzle.dragging;
  puzzle.dragging = null;
  if (ring) trySettle(puzzle, ring);
}

/** Draw the moon: glow, full disc, then the three crescent rings on top. */
export function drawPuzzle(ctx, puzzle, cx, cy, time, brightness, phase) {
  const dissolving = phase === PHASE_DISSOLVE || phase === PHASE_BREATHING || phase === PHASE_END;

  // Halo: a soft radial glow that shrinks as the night dims.
  const haloR = 264 * (0.75 + 0.25 * brightness);
  const halo = ctx.createRadialGradient(cx, cy, 60, cx, cy, haloR);
  halo.addColorStop(0, `rgba(243, 230, 184, ${0.22 * brightness})`);
  halo.addColorStop(1, 'rgba(243, 230, 184, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, TAU);
  ctx.fill();

  // The moon's dark disc: the night the rings cut their crescents into.
  ctx.fillStyle = `rgba(24, 30, 58, ${0.9})`;
  ctx.beginPath();
  ctx.arc(cx, cy, 211, 0, TAU);
  ctx.fill();

  if (!dissolving) {
    for (const ring of puzzle.rings) drawRing(ctx, ring, cx, cy, time, brightness, puzzle.selected);
  } else {
    // The puzzle dissolves: the rings fade and the whole moon returns as one
    // soft disc, ready for the breathing cue.
    const fade = phase === PHASE_DISSOLVE ? 0.5 : 0.15;
    const disc = ctx.createRadialGradient(cx, cy, 40, cx, cy, 206);
    disc.addColorStop(0, `rgba(247, 236, 196, ${0.95 * fade + 0.35})`);
    disc.addColorStop(0.75, `rgba(233, 214, 150, ${0.85 * fade + 0.3})`);
    disc.addColorStop(1, `rgba(210, 186, 120, ${0.7 * fade + 0.25})`);
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, 206, 0, TAU);
    ctx.fill();
  }

  // A faint gold rim so the moon keeps its edge as the scene darkens.
  ctx.strokeStyle = `rgba(243, 230, 184, ${0.35 * brightness + 0.12})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 211, 0, TAU);
  ctx.stroke();

  // Settled rings leave a small gold tick on the rim, a quiet record of progress.
  for (let i = 0; i < RING_COUNT; i += 1) {
    if (!puzzle.rings[i].settled) continue;
    const a = -Math.PI / 2 + (i - 1) * 0.5;
    const x1 = cx + Math.cos(a) * 217;
    const y1 = cy + Math.sin(a) * 217;
    const x2 = cx + Math.cos(a) * 229;
    const y2 = cy + Math.sin(a) * 229;
    ctx.strokeStyle = 'rgba(243, 230, 184, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawRing(ctx, ring, cx, cy, time, brightness, selected) {
  const isSelected = ring.index === selected && !ring.settled;
  const baseAlpha = ring.settled ? 0.95 : 0.82;
  const alpha = baseAlpha * (0.55 + 0.45 * brightness);
  const rotation = (ring.angle * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  for (const [startDeg, endDeg] of ring.arcs) {
    const start = (startDeg * Math.PI) / 180;
    const end = (endDeg * Math.PI) / 180;
    // A crescent is a thick arc with a soft gold gradient along its length.
    const grad = ctx.createLinearGradient(
      Math.cos(start) * ring.radius, Math.sin(start) * ring.radius,
      Math.cos(end) * ring.radius, Math.sin(end) * ring.radius,
    );
    grad.addColorStop(0, `rgba(247, 236, 196, ${alpha})`);
    grad.addColorStop(0.5, `rgba(243, 222, 158, ${alpha})`);
    grad.addColorStop(1, `rgba(226, 200, 120, ${alpha})`);
    ctx.strokeStyle = grad;
    ctx.lineWidth = ring.thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius, start, end);
    ctx.stroke();
    // A bright core line gives the crescent a lit edge.
    ctx.strokeStyle = `rgba(255, 248, 220, ${alpha * 0.75})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, ring.radius, start + 0.06, end - 0.06);
    ctx.stroke();
  }
  ctx.restore();

  // The selected ring glows gently and breathes, so the player always knows
  // which ring the arrow keys will turn. It never flashes or pulses fast.
  if (isSelected) {
    const breathe = 0.5 + 0.5 * Math.sin(time * 0.7);
    ctx.strokeStyle = `rgba(243, 230, 184, ${0.25 + 0.2 * breathe})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius + ring.thickness / 2 + 8, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius - ring.thickness / 2 - 8, 0, TAU);
    ctx.stroke();
  }
}
