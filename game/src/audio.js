// Pulau Rantau — small WebAudio ambience. Waves, a bird now and then,
// and short blips for coins, swings and pickups. Everything is
// guarded: no audio context exists until the first key or click, and
// a failure anywhere just means silence, never a crash.

export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    started: false,
    birdTimer: 4,
    start() {
      if (this.started) return;
      this.started = true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.12;
        this.master.connect(this.ctx.destination);
        this.startWaves();
      } catch (err) {
        this.ctx = null;
      }
    },
    startWaves() {
      try {
        const ctx = this.ctx;
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        const gain = ctx.createGain();
        gain.gain.value = 0.05;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.13;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.03;
        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        noise.start();
        lfo.start();
      } catch (err) {
        // Silence is fine.
      }
    },
    blip(freq, dur, type, vol, when = 0) {
      if (!this.ctx || this.muted) return;
      try {
        const t0 = this.ctx.currentTime + when;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.4, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      } catch (err) {
        // Silence is fine.
      }
    },
    playCoin() {
      this.blip(880, 0.09, 'sine', 0.35);
      this.blip(1318, 0.14, 'sine', 0.3, 0.07);
    },
    playSwing() {
      if (!this.ctx || this.muted) return;
      try {
        const ctx = this.ctx;
        const len = ctx.sampleRate * 0.12;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1800;
        const g = ctx.createGain();
        g.gain.value = 0.25;
        src.connect(filter);
        filter.connect(g);
        g.connect(this.master);
        src.start();
      } catch (err) {
        // Silence is fine.
      }
    },
    playHurt() {
      this.blip(160, 0.18, 'triangle', 0.5);
    },
    playTalk() {
      this.blip(660, 0.07, 'sine', 0.25);
      this.blip(880, 0.07, 'sine', 0.25, 0.08);
    },
    playPickup() {
      this.blip(523, 0.1, 'sine', 0.35);
      this.blip(784, 0.12, 'sine', 0.35, 0.08);
      this.blip(1046, 0.16, 'sine', 0.3, 0.16);
    },
    update(dt) {
      if (!this.ctx || this.muted) return;
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 4 + Math.random() * 7;
        const base = 2400 + Math.random() * 900;
        this.blip(base, 0.08, 'sine', 0.12);
        this.blip(base * 1.2, 0.08, 'sine', 0.1, 0.1);
        this.blip(base * 0.9, 0.1, 'sine', 0.09, 0.22);
      }
    },
  };
  return audio;
}
