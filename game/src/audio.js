// Jaksel Nights — all sound is synthesized live with WebAudio.
// No audio files ship in the game: the city hum is filtered noise, the pad
// is a slow chord of detuned sines, horns, punches and the camera shutter
// are tiny oscillator phrases. Nothing starts until the player's first key
// or click (browser policy).
let ctx = null;
let master = null;
let padNodes = null;
let humGain = null;
let started = false;

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return false;
  }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return true;
}

function startAmbience() {
  // Slow major pad: C — F — G drifting, very quiet, always under the game.
  const freqs = [130.81, 164.81, 196.0, 261.63];
  padNodes = freqs.map((f, i) => {
    const o = ctx.createOscillator();
    o.type = i < 2 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i % 2 ? 4 : -4);
    const g = ctx.createGain();
    g.gain.value = 0.028;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05 + i * 0.02;
    const lg = ctx.createGain();
    lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(g.gain);
    o.connect(g); g.connect(master);
    o.start(); lfo.start();
    return o;
  });
  // City hum: looped noise through a band-pass, breathing like traffic.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = 300; filter.Q.value = 0.5;
  humGain = ctx.createGain();
  humGain.gain.value = 0.035;
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.07;
  const sg = ctx.createGain();
  sg.gain.value = 0.018;
  swell.connect(sg); sg.connect(humGain.gain);
  src.connect(filter); filter.connect(humGain); humGain.connect(master);
  src.start(); swell.start();
}

/** Call from the first user gesture; safe to call repeatedly. */
export function startAudio() {
  if (started) return;
  if (!ensure()) return;
  started = true;
  if (ctx.state === 'suspended') ctx.resume();
  startAmbience();
}

/** P toggles the master gain; the game never needs to know the graph. */
export function setMuted(muted) {
  if (master) master.gain.value = muted ? 0 : 0.5;
}

function blip(freq, dur, type, vol, when = 0) {
  if (!ctx || !started) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

export function playPickup() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, 0.22, 'sine', 0.16, i * 0.07));
}

export function playDeliver() {
  [392.0, 523.25, 659.25].forEach((f, i) => blip(f, 0.3, 'triangle', 0.15, i * 0.09));
  blip(1046.5, 0.5, 'sine', 0.12, 0.3);
}

/** Car door: two low thuds. */
export function playDoor() {
  blip(140, 0.12, 'sine', 0.2);
  blip(110, 0.16, 'sine', 0.18, 0.09);
}

/** Punch: a low thud plus a short noise burst. */
export function playPunch() {
  blip(95, 0.14, 'sine', 0.28);
  if (!ctx || !started) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.08);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 700;
  const g = ctx.createGain();
  g.gain.value = 0.22;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

/** Camera shutter: a bright click. */
export function playShutter() {
  blip(1900, 0.05, 'square', 0.1);
  blip(2400, 0.06, 'square', 0.08, 0.06);
  [1046.5, 1318.5].forEach((f, i) => blip(f, 0.25, 'sine', 0.12, 0.12 + i * 0.08));
}

export function playBeacon() {
  [261.63, 329.63, 392.0, 523.25, 659.25, 783.99].forEach((f, i) => blip(f, 0.6, 'sine', 0.14, i * 0.11));
}

/** Occasional distant car horn, called from the main loop. */
export function maybeHorn(dt, driving) {
  if (!ctx || !started) return;
  maybeHorn.acc = (maybeHorn.acc || 0) + dt;
  const every = driving ? 6 : 13;
  if (maybeHorn.acc < every) return;
  maybeHorn.acc = 0;
  if (Math.random() > 0.5) return;
  const t = ctx.currentTime;
  for (const [f, when] of [[370, 0], [466, 0], [370, 0.18], [466, 0.18]]) {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + when);
    g.gain.linearRampToValueAtTime(0.025, t + when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + when + 0.16);
    o.connect(g); g.connect(master);
    o.start(t + when); o.stop(t + when + 0.2);
  }
}
