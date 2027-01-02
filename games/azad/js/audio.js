// Score, ambience, effects and voices.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { Synth } from './synth.js';
import { Voices, decode } from './voice.js';
import { T } from './tuning.js';

const REV = '38a72ee9'; // set by tests/azad/stamp.mjs
export const trackUrl = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;

// wind level, wind colour, crowd murmur, hum, hum pitch, crackle
const AMB = {
  ship: [0.03, 220, 0, 0.05, 55, 0], palace: [0.02, 300, 0.07, 0, 50, 0], hall: [0.02, 300, 0.04, 0, 50, 0], marquee: [0.05, 600, 0.06, 0, 50, 0],
  complex: [0.03, 250, 0.07, 0.02, 60, 0], conference: [0.02, 250, 0.02, 0.02, 60, 0], castle: [0.05, 300, 0.03, 0, 50, 0.4], prow: [0.06, 350, 0.05, 0, 50, 0.3],
  tower: [0.12, 420, 0, 0, 50, 0.6], ashes: [0.08, 300, 0, 0, 50, 0.3], inferno: [0.3, 700, 0.03, 0.05, 41, 4],
};
export const SCORE = { ship: 'voyage', palace: 'court', hall: 'origin', marquee: 'origin', complex: 'origin', conference: 'intrigue', castle: 'form', prow: 'emperor', tower: 'intrigue', ashes: 'ashes', inferno: 'fire' };

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.last = {}; this.voices = new Voices(); this.heat = 0; this.place = null; this.crT = 0; this.stepT = 0; this.ambT = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    const G = (to, v = 1) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.music = G(comp, 0); this.sfx = G(comp, 0); this.amb = G(this.sfx); this.voice = G(out, 0); this.stings = G(comp);
    this.syn = new Synth(c, this.sfx);
    const bed = (type, f, q = 0.7) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = G(this.amb, 0); s.connect(fl).connect(g); s.start(0, Math.random()); return { fl, g }; };
    this.wind = bed('lowpass', 400); this.crowd = [bed('bandpass', 420, 2.5), bed('bandpass', 900, 3)];
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; this.humG = G(this.amb, 0); this.hum.connect(hf).connect(this.humG); this.hum.start();
    this.apply(); if (this.want) this.score(this.want);
  }
  get live() { return !!this.c && this.c.state === 'running' && !this.prefs.muted; }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, P = this.prefs;
    this.music.gain.setTargetAtTime(P.music * 0.75 * (this.duck ? T.duck : 1) * (this.hush ? 0.3 : 1), t, this.duck ? T.duckS * 0.6 : 0.7);
    this.sfx.gain.setTargetAtTime(P.sfx, t, 0.05);
    this.amb.gain.setTargetAtTime(this.duck ? 0.6 : 1, t, 0.3);
    this.voice.gain.setTargetAtTime(P.voice * 1.15, t, 0.03);
  }
  load(n) {
    return (this.bufs[n] ||= fetch(trackUrl(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => decode(this.c, b)).catch(() => { delete this.bufs[n]; return null; }));
  }
  /** Cross-fades to a looping piece. Pieces with a second layer follow `heat`. */
  async score(n) {
    if (n && !TRACKS[n]) n = 'theme';
    this.want = n || null; if (!this.c || this.cur?.n === this.want) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.6); for (const s of o.src) s.stop(this.c.currentTime + 3.5); this.cur = null; }
    if (!n) return;
    const names = TRACKS[n + '2'] ? [n, n + '2'] : [n];
    const bufs = await Promise.all(names.map(k => this.load(k)));
    if (!bufs[0] || this.want !== n || this.cur) return;
    for (const k in this.bufs) if (!names.includes(k) && Object.keys(this.bufs).length > 5) delete this.bufs[k];
    const c = this.c, g = c.createGain(), at = c.currentTime + 0.05; g.gain.value = 0; g.gain.setTargetAtTime(1, at, 0.7); g.connect(this.music);
    const cur = { n, g, src: [], layer: null };
    bufs.forEach((b, i) => {
      if (!b) return;
      const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[names[i]]);
      const lg = c.createGain(); lg.gain.value = i ? this.heat : 1; if (i) cur.layer = lg;
      s.connect(lg).connect(g); s.start(at, 0.5); cur.src.push(s);
    });
    this.cur = cur;
  }
  setHeat(h) { h = Math.round(h * 10) / 10; if (h === this.heat) return; this.heat = h; if (this.cur?.layer) this.cur.layer.gain.setTargetAtTime(h, this.c.currentTime, 1.2); }
  async sting(n) {
    if (!this.c || this.prefs.muted) return;
    const b = await this.load(n); if (!b) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; g.gain.value = this.prefs.music * 1.3; s.connect(g).connect(this.stings);
    s.start(); this.hush = true; this.apply(); clearTimeout(this.hushT); this.hushT = setTimeout(() => { this.hush = false; this.apply(); }, 5000);
  }
  play(name, v = 1, r) {
    if (!this.syn || this.prefs.muted || v <= 0.01) return;
    const t = this.c.currentTime; if (t - (this.last[name] ?? -1) < 0.05) return; this.last[name] = t;
    try { this.syn.play(name, t, v, r ?? 1 + (Math.random() * 2 - 1) * T.pitchJitter); } catch { /* a sound must never stop play */ }
  }
  clip(l) { return this.c && this.prefs.voice > 0 && !this.prefs.muted ? this.voices.ready(this.c, l, T.voiceWaitS) : Promise.resolve(null); }
  speak(l, clip) { return this.c ? this.voices.play(this.c, this.voice, l, clip) : false; }
  warm(l) { if (this.c && l) this.voices.get(this.c, l); }
  silence() { this.voices.held = null; this.voices.stop(); }

  update(dt, speed = 0) {
    if (!this.c) return;
    const duck = this.voices.speaking; if (duck !== this.duck) { this.duck = duck; this.apply(); }
    const t = this.c.currentTime, A = AMB[this.place];
    if (t - this.ambT > 0.15 || t < this.ambT) {
      this.ambT = t; const set = (p, v) => p.setTargetAtTime(v, t, 0.5);
      const [w, f, cr, h, hf] = A || [0, 300, 0, 0, 50];
      set(this.wind.g.gain, w * (0.75 + 0.25 * Math.sin(t * 0.4))); set(this.wind.fl.frequency, f * (0.85 + 0.2 * Math.sin(t * 0.23)));
      this.crowd.forEach((b, i) => { set(b.g.gain, cr * (0.6 + 0.4 * Math.sin(t * (1.3 + i * 0.7) + i * 2) * Math.sin(t * 0.31 + i))); set(b.fl.frequency, (i ? 900 : 420) * (1 + 0.15 * Math.sin(t * 2.1 + i))); });
      set(this.humG.gain, h); set(this.hum.frequency, hf);
    }
    if (A && A[5] && (this.crT -= dt * A[5]) <= 0) { this.crT = 0.1 + Math.random() * 0.5; this.play('crackle', 0.4 + Math.random() * 0.8); }
    if (speed > 1.2) { this.stepT -= dt * speed; if (this.stepT <= 0) { this.stepT = T.strideM; this.play('step', 0.8, 0.85 + Math.random() * 0.3); } }
  }
}
