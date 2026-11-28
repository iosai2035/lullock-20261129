// Lullock — the night sky: gradient dusk, slow-twinkling stars, a quiet
// range of hills, and the faint path of moonlight on the ground. One job:
// paint the world behind the puzzle, at whatever brightness the dimming
// schedule asks for.
const TAU = Math.PI * 2;

/** A tiny deterministic random source, so the sky is the same every visit. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSky(seed = 20261129) {
  const rand = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 170; i += 1) {
    stars.push({
      x: rand(),
      y: rand() * 0.62,
      r: 0.5 + rand() * 1.4,
      phase: rand() * TAU,
      speed: 0.25 + rand() * 0.5,
      bright: 0.35 + rand() * 0.65,
    });
  }
  // A few larger stars, the ones a tired eye finds first.
  for (let i = 0; i < 12; i += 1) {
    stars.push({
      x: rand(),
      y: rand() * 0.5,
      r: 1.8 + rand() * 1.1,
      phase: rand() * TAU,
      speed: 0.2 + rand() * 0.3,
      bright: 0.9,
    });
  }
  // The hill line: three overlapping ridges, fixed by the same seed.
  const hills = [];
  for (let ridge = 0; ridge < 3; ridge += 1) {
    const points = [];
    for (let x = 0; x <= 16; x += 1) points.push(0.5 + (rand() - 0.5) * 0.16);
    hills.push({ depth: ridge, points });
  }
  return { stars, hills };
}

export function drawSky(ctx, sky, width, height, time, brightness, starAlpha) {
  // Dusk gradient: deep navy overhead, indigo where the sky meets the hills.
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, shade('#070b1e', brightness));
  g.addColorStop(0.55, shade('#0e1430', brightness));
  g.addColorStop(1, shade('#1a2044', brightness));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Stars, each twinkling on its own slow cycle — nothing ever blinks fast.
  for (const star of sky.stars) {
    const twinkle = 0.55 + 0.45 * Math.sin(time * star.speed + star.phase);
    const a = star.bright * twinkle * starAlpha;
    if (a < 0.03) continue;
    ctx.fillStyle = `rgba(232, 236, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(star.x * width, star.y * height, star.r, 0, TAU);
    ctx.fill();
  }

  // Hills, near ridge darkest, far ridge a breath lighter.
  const baseY = height * 0.86;
  sky.hills.forEach((ridge, index) => {
    const depth = ridge.depth;
    const top = baseY - depth * 34;
    const colour = shade(['#05070f', '#080c1c', '#0b1024'][index], brightness);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.lineTo(0, top + ridge.points[0] * 30);
    for (let i = 1; i <= 16; i += 1) {
      ctx.lineTo((i / 16) * width, top + ridge.points[i] * 30);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
  });

  // Moonlight on the ground: a faint gold wash beneath the moon.
  const wash = ctx.createRadialGradient(width / 2, height * 0.98, 10, width / 2, height * 0.98, width * 0.42);
  wash.addColorStop(0, `rgba(243, 230, 184, ${0.05 * brightness})`);
  wash.addColorStop(1, 'rgba(243, 230, 184, 0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, height * 0.6, width, height * 0.4);
}

/** Scale a hex colour toward black by `factor` (0 = black, 1 = unchanged). */
function shade(hex, factor) {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  const f = Math.max(0, Math.min(1, factor));
  return `rgb(${Math.round(r * f)}, ${Math.round(g * f)}, ${Math.round(b * f)})`;
}
