// Lullock — boot and the one loop. The session has four phases: puzzle
// (turn the moon rings until they settle), dissolve (the puzzle fades into
// one whole moon), breathing (four slow breaths, 4s in / 6s out), and end
// (good night). No score, no timer, no fail state.
//
// ?shot=start|dimmed|breathing stages a real moment of the session instead
// of running the loop, paints it, and sets window.__shotReady — that is how
// the screenshots are taken, from the app's own code.
import { createSky, drawSky } from './sky.js';
import {
  createPuzzle, drawPuzzle, updatePuzzle, ringAtDistance,
  beginDrag, moveDrag, endDrag, selectRing, nudgeSelected,
} from './puzzle.js';
import { brightnessFor, gainFor, starAlphaFor, veilAlphaFor, PHASE_PUZZLE, PHASE_DISSOLVE, PHASE_BREATHING, PHASE_END } from './dim.js';
import { createSound } from './sound.js';
import { createBreathing, drawBreathing } from './breathing.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hud = document.getElementById('hud');
const status = document.getElementById('status');
const phaseLabel = document.getElementById('phaseLabel');
const hint = document.getElementById('hint');
const breathText = document.getElementById('breathText');
const breathCount = document.getElementById('breathCount');
const endCard = document.getElementById('endCard');
const ringDots = document.getElementById('ringDots');
const soundBtn = document.getElementById('soundBtn');

const sky = createSky();
const puzzle = createPuzzle();
const breathing = createBreathing();
const sound = createSound();

let phase = PHASE_PUZZLE;
let dissolveT = 0;
let time = 0;
let last = performance.now();

const PHASE_WORDS = {
  [PHASE_PUZZLE]: 'Turn a ring. Settle it. The night will dim.',
  [PHASE_DISSOLVE]: 'The moon is whole now. Let it hold you.',
  [PHASE_BREATHING]: 'Breathe with the moon. Slowly.',
  [PHASE_END]: 'The moon is whole. The night is quiet.',
};

function announce(message) {
  status.textContent = message;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function moonCentre() {
  // Lower in the breathing cue and at the end, so the orb never crowds the
  // breathing words; a little higher while the puzzle is being turned.
  const y = (phase === PHASE_BREATHING || phase === PHASE_END) ? 0.68 : 0.60;
  return { x: window.innerWidth / 2, y: window.innerHeight * y };
}

function pointerAngle(event) {
  const rect = canvas.getBoundingClientRect();
  const { x, y } = moonCentre();
  return (Math.atan2(event.clientY - rect.top - y, event.clientX - rect.left - x) * 180) / Math.PI;
}

function pointerDistance(event) {
  const rect = canvas.getBoundingClientRect();
  const { x, y } = moonCentre();
  return Math.hypot(event.clientX - rect.left - x, event.clientY - rect.top - y);
}

function updateHud() {
  phaseLabel.textContent = PHASE_WORDS[phase];
  // During the breathing cue and the good-night screen the title steps
  // aside, so the breathing words and the orb each have clear space.
  hud.classList.toggle('quiet', phase === PHASE_BREATHING || phase === PHASE_END);
  const dots = ringDots.querySelectorAll('span');
  puzzle.rings.forEach((ring, i) => dots[i].classList.toggle('settled', ring.settled));
  const inBreath = phase === PHASE_BREATHING;
  breathText.hidden = !inBreath;
  breathCount.hidden = !inBreath;
  if (inBreath) {
    breathText.textContent = breathing.label;
    breathCount.textContent = breathing.done ? 'breath 4 of 4' : `breath ${breathing.round} of 4`;
  }
  hint.hidden = phase !== PHASE_PUZZLE;
  endCard.hidden = phase !== PHASE_END;
  soundBtn.textContent = sound.enabled ? 'sound: on' : 'sound: off';
  soundBtn.setAttribute('aria-pressed', String(sound.enabled));
}

function draw(now) {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const brightness = brightnessFor(puzzle.progress, phase);
  const { x, y } = moonCentre();
  drawSky(ctx, sky, width, height, now, brightness, starAlphaFor(puzzle.progress, phase));
  if (phase === PHASE_BREATHING || phase === PHASE_END) {
    drawBreathing(ctx, breathing, x, y, brightness, height);
  } else {
    drawPuzzle(ctx, puzzle, x, y, now, brightness, phase);
  }
  // A final dimming veil, so the whole frame — not just the sky — darkens
  // smoothly as the session winds down.
  const veil = veilAlphaFor(brightness);
  if (veil > 0.01) {
    ctx.fillStyle = `rgba(4, 6, 16, ${veil})`;
    ctx.fillRect(0, 0, width, height);
  }
}

// A small read-only handle for automated checks (and curious players):
// the puzzle state, the phase, and the breathing cue, nothing more.
window.__lullock = {
  puzzle,
  breathing,
  get phase() { return phase; },
  get brightness() { return brightnessFor(puzzle.progress, phase); },
};

function step(dt) {
  time += dt;
  if (phase === PHASE_PUZZLE) {
    const finished = updatePuzzle(puzzle, dt);
    for (const ring of finished) {
      sound.chime();
      announce(`Ring ${ring.index + 1} settled. ${puzzle.settledCount} of 3.`);
      if (puzzle.allSettled) {
        phase = PHASE_DISSOLVE;
        dissolveT = 0;
        announce('All three rings settled. The moon is whole.');
      }
    }
  } else if (phase === PHASE_DISSOLVE) {
    dissolveT += dt;
    if (dissolveT >= 2.2) {
      phase = PHASE_BREATHING;
      breathing.reset();
      announce('Breathe in for four, out for six. Four slow breaths.');
    }
  } else if (phase === PHASE_BREATHING) {
    breathing.update(dt);
    if (breathing.done) {
      phase = PHASE_END;
      announce('Good night. Sleep well.');
    }
  }
  sound.setLevel(gainFor(puzzle.progress, phase));
  updateHud();
}

function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = Math.min(0.1, Math.max(0, nowMs / 1000 - last / 1000));
  last = nowMs;
  step(dt);
  draw(now);
  requestAnimationFrame(frame);
}

// ---- input: drag a ring, or turn the selected ring with the arrow keys ----
canvas.addEventListener('pointerdown', (event) => {
  if (phase !== PHASE_PUZZLE) return;
  const ring = ringAtDistance(puzzle, pointerDistance(event));
  if (ring && beginDrag(puzzle, ring, pointerAngle(event))) {
    canvas.classList.add('dragging');
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (!puzzle.dragging) return;
  moveDrag(puzzle, pointerAngle(event), 1 / 60);
});
canvas.addEventListener('pointerup', () => {
  canvas.classList.remove('dragging');
  endDrag(puzzle);
});
canvas.addEventListener('pointercancel', () => {
  canvas.classList.remove('dragging');
  endDrag(puzzle);
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'r' || event.key === 'R') {
    resetSession();
    return;
  }
  if (phase !== PHASE_PUZZLE) return;
  if (event.key === 'ArrowLeft') { nudgeSelected(puzzle, -2.5); event.preventDefault(); }
  else if (event.key === 'ArrowRight') { nudgeSelected(puzzle, 2.5); event.preventDefault(); }
  else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    selectRing(puzzle, puzzle.selected + (event.key === 'ArrowUp' ? -1 : 1));
    event.preventDefault();
  } else if (event.key === 'Tab') {
    selectRing(puzzle, puzzle.selected + 1);
    event.preventDefault();
  }
});

soundBtn.addEventListener('click', () => {
  if (sound.enabled) sound.disable();
  else sound.enable();
  updateHud();
});

function resetSession() {
  // The puzzle's getters close over its ring array, so replace the array's
  // contents in place rather than swapping the array itself.
  const fresh = createPuzzle();
  puzzle.rings.splice(0, puzzle.rings.length, ...fresh.rings);
  puzzle.selected = 0;
  puzzle.dragging = null;
  breathing.reset();
  phase = PHASE_PUZZLE;
  dissolveT = 0;
  announce('Lullock. Turn a ring to begin, slowly.');
}

// ---- screenshot staging: real moments of a real session ----
function stageShot(name) {
  if (name === 'dimmed') {
    // Two rings settled by turning them home, the third still turning: the
    // scene is two-thirds dimmed, the moon nearly whole.
    puzzle.rings[0].angle = 0;
    puzzle.rings[0].settled = true;
    puzzle.rings[1].angle = 0;
    puzzle.rings[1].settled = true;
    puzzle.rings[2].angle = -38;
  } else if (name === 'breathing') {
    for (const ring of puzzle.rings) { ring.angle = 0; ring.settled = true; }
    phase = PHASE_BREATHING;
    breathing.elapsed = 12; // mid-inhale of the second slow breath (10s in)
  }
  // 'start' needs nothing: the fresh puzzle, rings askew, sky at full light.
  draw(1.2);
  updateHud();
  window.__shotReady = true;
}

window.addEventListener('resize', resize);
resize();
announce('Lullock. Turn a ring to begin, slowly.');
updateHud();
if (shot) stageShot(shot);
else requestAnimationFrame(frame);
