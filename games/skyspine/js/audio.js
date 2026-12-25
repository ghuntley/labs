import { clamp } from './course.js';

// Non-musical effects only. No worklet, downloads or audio clock in the race.
export class Effects {
  constructor() { this.enabled = true; }
  unlock() {
    if (!this.enabled) return;
    try {
      if (!this.context) {
        const c = this.context = new (window.AudioContext || window.webkitAudioContext)();
        this.output = c.createGain();
        this.output.gain.value = 0.52;
        this.output.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
        const wave = this.noise.getChannelData(0);
        for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
        this.wind = this.layer('lowpass', 850);
        this.dirt = this.layer('bandpass', 270);
        this.hub = this.layer('highpass', 1800, true);
      }
      this.context.resume().catch(() => {});
    } catch { this.enabled = false; }
  }
  layer(type, hz, ticks = false) {
    const c = this.context, source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    if (ticks) {
      source.buffer = c.createBuffer(1, Math.round(c.sampleRate / 65), c.sampleRate);
      const a = source.buffer.getChannelData(0);
      for (let i = 0; i < a.length; i++) a[i] = Math.exp(-i / 28) * (Math.random() * 2 - 1);
    } else source.buffer = this.noise;
    source.loop = true;
    filter.type = type; filter.frequency.value = hz;
    filter.Q.value = type === 'bandpass' ? 1.32 : 0.5;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.output);
    source.start();
    return { source, filter, gain: gain.gain };
  }
  hit(kind) {
    if (!this.enabled || !this.output) return;
    try {
      const c = this.context, t = c.currentTime;
      const pulse = (hz, to, duration, level, type) => {
        const gain = c.createGain(), o = c.createOscillator();
        o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + duration);
        if (kind === 'sheep') {
          const wobble = c.createOscillator(), vibrato = c.createGain();
          wobble.frequency.value = 14; vibrato.gain.value = 20;
          wobble.connect(vibrato).connect(o.frequency); wobble.start(t); wobble.stop(t + duration);
        }
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(level, t + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        o.connect(gain).connect(this.output); o.start(t); o.stop(t + duration);
      };
      if (kind === 'sheep') {
        pulse(397, 231, 0.64, 0.129, 'sawtooth'); pulse(790, 460, 0.51, 0.062, 'triangle');
      } else if (kind === 'finish' || kind === 'bank') {
        for (const ratio of [1, 2.71, 4.12]) pulse(960 * ratio, 954 * ratio, 1 / ratio, 0.21 / ratio, 'sine');
      } else if (kind === 'catch') {
        pulse(1580, 1260, 0.23, 0.15, 'sine'); pulse(3050, 2900, 0.12, 0.07, 'sine');
      } else if (kind === 'thud') pulse(123, 34, 0.23, 0.48, 'triangle');
      else {
        const o = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        o.buffer = this.noise; f.type = 'bandpass';
        f.frequency.setValueAtTime(kind === 'spin' ? 2350 : 360, t);
        f.frequency.exponentialRampToValueAtTime(kind === 'spin' ? 420 : 1950, t + 0.39);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.65, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 0.59);
        o.connect(f).connect(g).connect(this.output); o.start(t); o.stop(t + 0.6);
      }
    } catch { /* Audio interrupts never interrupt a run. */ }
  }
  update(r) {
    if (!this.enabled || !this.hub) return;
    try {
      const t = this.context.currentTime, speed = r ? clamp(r.v / 27) : 0, contact = r?.air ? 0 : speed;
      this.wind.filter.frequency.setTargetAtTime(230 + speed * 1190, t, 0.16);
      this.wind.gain.setTargetAtTime(speed ** 2 * 0.38, t, 0.1);
      this.dirt.gain.setTargetAtTime(contact * (0.26 + Math.random() * 0.57), t, 0.02);
      this.hub.source.playbackRate.setTargetAtTime(0.41 + speed, t, 0.07);
      this.hub.gain.setTargetAtTime(r?.tuck ? 0 : speed * 0.3, t, 0.03);
    } catch { this.mute(); }
  }
  mute() {
    this.enabled = false;
    try { this.context?.suspend().catch(() => {}); } catch { /* suspended */ }
  }
}
