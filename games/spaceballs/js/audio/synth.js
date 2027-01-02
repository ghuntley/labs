// Baseline synthesized effects. Works on a live or an offline context.
import { hashStr } from '../core/util.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);
export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; a[i] = (s / 1073741823 - 1) * (1 - i / len) ** 3; } }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg).connect(out);
  }
  env(t, a, dur, g, dest, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    e.connect(dest || this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    let node = s;
    if (o.lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(this.env(t, o.a || 0.004, dur, g, o.dest, o.wet ?? 0.2)); s.start(t); s.stop(t + (o.a || 0.004) + dur + 0.05);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(f).connect(this.env(t, o.a || 0.005, dur, g, o.dest, o.wet ?? 0.2)); s.start(t, Math.random() * 1.5); s.stop(t + (o.a || 0.005) + dur + 0.05);
  }
  bell(t, m, g = 0.12, dur = 1.2) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.4, g * 0.3, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.25, 'triangle', { wet: 0.5 }); }
  play(name, t = this.c.currentTime, v = 1, r = 1, dest) {
    const T = (dt, f0, f1, d, g, type, o = {}) => this.tone(t + dt, f0 * r, f1 * r, d, g * v, type, { dest, ...o });
    const H = (dt, d, g, type, f0, f1, o = {}) => this.hiss(t + dt, d, g * v, type, f0 * r, (f1 ?? f0) * r, { dest, ...o });
    const arp = (ns, gap = 0.07, g = 0.08) => ns.forEach((m, i) => T(i * gap, hz(m), hz(m), 0.3, g, 'triangle'));
    name = { saberSwing: 'whoosh', bleep: 'beep', sweep: 'whoosh', creep: 'beep', dink: 'tick', dinkLo: 'tick', tap: 'tick', tapHi: 'tick', cymbal: 'clash', snare: 'thud', stomp: 'thud', clap: 'slap' }[name] || name;
    switch (name) {
      case 'click': case 'button': case 'keypad': case 'switch': case 'tick': T(0, 900, 700, 0.05, 0.08, 'square', { lp: 3000 }); break;
      case 'select': case 'accept': case 'good': arp([76, 83]); break;
      case 'back': case 'deny': case 'miss': T(0, 220, 160, 0.2, 0.1, 'square', { lp: 1200 }); break;
      case 'perfect': case 'pickup': case 'coins': case 'kaching': arp([79, 83, 86, 91], 0.05); break;
      case 'laser': case 'laserBig': case 'zap': T(0, 1600, 150, 0.18, 0.1, 'sawtooth', { lp: 4000 }); break;
      case 'explode': case 'bigExplode': case 'crash': case 'rumble': T(0, 90, 28, 1, 0.6); H(0, 1.2, 0.5, 'lowpass', 2400, 80); break;
      case 'thud': case 'punch': case 'slap': case 'bonk': case 'thump': case 'knock': T(0, 160, 50, 0.18, 0.5); H(0, 0.08, 0.3, 'lowpass', 2500, 400); break;
      case 'clash': case 'clang': case 'ricochet': [1, 1.47, 2.09].forEach(h => T(0, 900 * h, 880 * h, 0.3, 0.05, 'square', { lp: 5000 })); H(0, 0.1, 0.2, 'highpass', 3000); break;
      case 'whoosh': case 'flyby': case 'door': case 'hiss': case 'steam': H(0, 0.35, 0.18, 'bandpass', 400, 1600, { a: 0.08 }); break;
      case 'step': case 'sandstep': H(0, 0.06, 0.06, 'lowpass', 500, 200, { wet: 0 }); break;
      case 'laugh': case 'cheer': case 'applause': case 'aww': case 'gasp': case 'boo': H(0, 1.2, 0.08, 'bandpass', 900, 700, { a: 0.2, q: 0.7 }); break;
      case 'beep': case 'bleeps': T(0, 1200, 1200, 0.08, 0.06, 'sine'); break;
      default: { const h = hashStr(name), f = 200 + (h % 800); T(0, f, f * (h & 1 ? 1.5 : 0.6), 0.2, 0.07, 'triangle'); H(0, 0.15, 0.06, 'bandpass', f * 3, f * 2); }
    }
  }
}
