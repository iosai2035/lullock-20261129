// Lullock — dimming schedule. One job: turn session progress into light and
// volume, always slowly, never in a jump. Progress runs 0 (wide awake) to 1
// (all three moon rings settled); the breathing cue and the good-night screen
// dim further still, on the same smooth curve.
export const PHASE_PUZZLE = 'puzzle';
export const PHASE_DISSOLVE = 'dissolve';
export const PHASE_BREATHING = 'breathing';
export const PHASE_END = 'end';

/** Brightness multiplier for the whole scene, 1 at the start, ~0.45 settled. */
export function brightnessFor(progress, phase) {
  if (phase === PHASE_END) return 0.28;
  if (phase === PHASE_BREATHING) return 0.38;
  if (phase === PHASE_DISSOLVE) return 0.45;
  // Smoothstep eases the fall so no single settle ever jumps the light.
  const p = Math.max(0, Math.min(1, progress));
  const smooth = p * p * (3 - 2 * p);
  return 1 - 0.55 * smooth;
}

/** Master-gain multiplier: the pad and the wind fade on the same curve. */
export function gainFor(progress, phase) {
  if (phase === PHASE_END) return 0.12;
  if (phase === PHASE_BREATHING) return 0.3;
  if (phase === PHASE_DISSOLVE) return 0.45;
  const p = Math.max(0, Math.min(1, progress));
  const smooth = p * p * (3 - 2 * p);
  return 1 - 0.6 * smooth;
}

/** The darkness veil's alpha for a brightness value, 0 at full light. */
export function veilAlphaFor(brightness) {
  return (1 - Math.max(0, Math.min(1, brightness))) * 0.45;
}

/** Starlight fades a little faster than the moon, so the sky empties first. */
export function starAlphaFor(progress, phase) {
  const base = phase === PHASE_END ? 0.15 : phase === PHASE_BREATHING ? 0.25 : 1 - 0.7 * Math.max(0, Math.min(1, progress));
  return Math.max(0.12, base);
}
