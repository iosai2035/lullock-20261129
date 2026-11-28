// Lullock — the sound of a quiet room at night. Everything is synthesized
// with the Web Audio API: no audio files, nothing fetched. A low pad of two
// detuned sine oscillators through a gentle lowpass filter, plus a soft wind
// made from a filtered noise buffer. Volumes stay very low, and the master
// gain only ever moves on slow ramps, so nothing startles the listener.
//
// AudioContext is created and resumed on the first user gesture, as browsers
// require; until then the game is silent by design.
const DRONE_FREQ = 110;
const DRONE_DETUNE = 4;
const FIFTH_FREQ = 164.81;
const NOISE_SECONDS = 3;

export function createSound() {
  let context = null;
  let master = null;
  let filter = null;
  let started = false;
  let enabled = false;
  let currentGain = 0;

  function buildGraph() {
    context = new (window.AudioContext || window.webkitAudioContext)();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 0.4;
    filter.connect(master);

    // The pad: a warm root and a soft fifth, each a pair of sines detuned a
    // few cents apart so the tone breathes instead of sitting dead still.
    const padGain = context.createGain();
    padGain.gain.value = 0.5;
    padGain.connect(filter);
    const voices = [
      { freq: DRONE_FREQ, level: 0.5, detune: -DRONE_DETUNE },
      { freq: DRONE_FREQ, level: 0.5, detune: DRONE_DETUNE },
      { freq: FIFTH_FREQ, level: 0.28, detune: 0 },
    ];
    for (const voice of voices) {
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = voice.freq;
      osc.detune.value = voice.detune;
      const g = context.createGain();
      g.gain.value = voice.level;
      osc.connect(g);
      g.connect(padGain);
      osc.start();
    }

    // The wind: a looped noise buffer through a low bandpass, barely audible.
    const length = Math.floor(context.sampleRate * NOISE_SECONDS);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 480;
    band.Q.value = 0.6;
    const noiseGain = context.createGain();
    noiseGain.gain.value = 0.16;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();

    // The filter opens and closes almost imperceptibly over ~40 seconds.
    const lfo = context.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 1 / 40;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
  }

  /** Call from a user gesture. Creates the graph and fades the room in. */
  function enable() {
    if (!context) buildGraph();
    if (context.state === 'suspended') void context.resume();
    enabled = true;
    started = true;
    fadeTo(currentGain === 0 ? 0.05 : currentGain, 4);
  }

  function disable() {
    enabled = false;
    fadeTo(0, 3);
  }

  /** Move the master gain toward `target` over `seconds`, never to exactly 0. */
  function fadeTo(target, seconds) {
    if (!context || !master) return;
    const now = context.currentTime;
    const safe = Math.max(target, 0.0001);
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
    master.gain.exponentialRampToValueAtTime(safe, now + seconds);
  }

  /** The dimming schedule calls this every frame; it ramps, never jumps. */
  function setLevel(level) {
    currentGain = level;
    if (!started || !enabled || !context) return;
    fadeTo(0.05 * level + 0.0005, 2.5);
  }

  /** A soft chime when a ring settles: one sine, fading out over two seconds. */
  function chime() {
    if (!context || !enabled) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 523.25;
    const g = context.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.045, now + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 2.4);
  }

  return {
    get enabled() { return enabled; },
    enable,
    disable,
    setLevel,
    chime,
  };
}
