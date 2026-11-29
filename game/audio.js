// Synthesised sound, built from oscillators and noise at runtime: no audio files to ship, and every
// cue is a function named for the event that fires it.

let ctx = null;
let master = null;
let engineNode = null;
let engineGain = null;
let enabled = true;

export function createAudio() {
  return {
    get ready() {
      return ctx !== null;
    },
    unlock() {
      if (ctx) {
        if (ctx.state === 'suspended') void ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.34;
      master.connect(ctx.destination);
    },
    toggle() {
      enabled = !enabled;
      if (master) master.gain.value = enabled ? 0.34 : 0;
      return enabled;
    },
    get enabled() {
      return enabled;
    },
    /** A filtered noise burst: wood splintering, stone breaking, dust bursts. */
    burst({ dur = 0.18, freq = 900, q = 0.9, gain = 0.5, type = 'lowpass', sweep = 0 } = {}) {
      if (!ctx || !enabled) return;
      const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i += 1) {
        const k = 1 - i / n;
        data[i] = (Math.random() * 2 - 1) * Math.pow(k, 1.7);
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      if (sweep) filter.frequency.linearRampToValueAtTime(Math.max(60, freq + sweep), ctx.currentTime + dur);
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(filter).connect(g).connect(master);
      src.start();
    },
    /** A pitched body thump: the weight of steel meeting stone. */
    thump({ f0 = 120, f1 = 46, dur = 0.2, gain = 0.7, type = 'sine' } = {}) {
      if (!ctx || !enabled) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      const t = ctx.currentTime;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + dur + 0.02);
    },
    impact(strength) {
      const s = Math.min(1, strength);
      this.thump({ f0: 90 + s * 90, f1: 38, dur: 0.16 + s * 0.1, gain: 0.25 + s * 0.5 });
      this.burst({ dur: 0.1 + s * 0.14, freq: 700 + s * 900, gain: 0.12 + s * 0.3, sweep: -400 });
    },
    broke(strength = 1) {
      this.burst({ dur: 0.34, freq: 2200, q: 0.7, gain: 0.3 + strength * 0.3, type: 'highpass', sweep: -1600 });
      this.thump({ f0: 70, f1: 30, dur: 0.26, gain: 0.32 });
    },
    swing() {
      this.burst({ dur: 0.16, freq: 500, q: 2.4, gain: 0.16, type: 'bandpass', sweep: 900 });
    },
    detonate() {
      this.burst({ dur: 0.6, freq: 2600, q: 0.4, gain: 0.75, type: 'lowpass', sweep: -2300 });
      this.thump({ f0: 150, f1: 24, dur: 0.55, gain: 0.9 });
      this.thump({ f0: 60, f1: 20, dur: 0.7, gain: 0.6, type: 'triangle' });
    },
    place() {
      this.thump({ f0: 320, f1: 190, dur: 0.09, gain: 0.22, type: 'triangle' });
    },
    deny() {
      this.thump({ f0: 190, f1: 150, dur: 0.11, gain: 0.2, type: 'square' });
    },
    win() {
      if (!ctx || !enabled) return;
      const t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.3, t + i * 0.09 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.5);
        o.connect(g).connect(master);
        o.start(t + i * 0.09);
        o.stop(t + i * 0.09 + 0.55);
      });
    },
    lose() {
      this.thump({ f0: 220, f1: 90, dur: 0.5, gain: 0.4, type: 'sawtooth' });
    },
    /** Engine hum while the machine rolls: a low sawtooth whose gain tracks the throttle. */
    engine(level) {
      if (!ctx || !enabled) return;
      if (!engineNode) {
        engineNode = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        engineNode.type = 'sawtooth';
        engineNode.frequency.value = 52;
        engineNode.connect(filter).connect(engineGain).connect(master);
        engineNode.start();
      }
      const target = Math.min(0.12, Math.abs(level) * 0.1);
      engineGain.gain.value += (target - engineGain.gain.value) * 0.2;
      engineNode.frequency.value = 46 + Math.abs(level) * 26;
    },
    silenceEngine() {
      if (engineGain) engineGain.gain.value = 0;
    },
  };
}

export const audio = createAudio();
