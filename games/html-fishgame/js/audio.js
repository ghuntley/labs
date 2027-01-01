// Live mixer: pooled one-shots, ducking, and three music stems kept in step.
import { audioSession } from '../../audio-session.js';
import { SR, VARIANTS, renderSfx, BPM } from './synth.js';
import { Cues, CAPTIONS } from './cues.js';

const LIMIT = { coin: 4, hit: 3, crit: 2, reel: 3, smg: 4, mg45: 5, minigun: 5, ak47: 4, pistol: 3, splashS: 2, spit: 3, splat: 2, talk: 2, kill: 3, flop: 2 };
const GAP = { hit: 0.05, crit: 0.07, armor: 0.07, refuse: 0.25, spit: 0.06, splat: 0.06, splash: 0.08, slam: 0.1, thud: 0.05, uiMove: 0.04 };
const DUCK = { roar: [0.35, 1.8], rise: [0.6, 0.5], catch3: [0.4, 1.6], horn: [0.5, 2.2], down: [0.3, 1.8], boom: [0.6, 0.6], frenzy: [0.6, 0.8], quest: [0.6, 0.8] };
const VARY = new Set(['pistol', 'smg', 'ak47', 'mg45', 'minigun', 'hit', 'reel', 'stepSand', 'stepWood', 'stepGrass', 'stepWater', 'flop', 'grunt', 'yelp', 'splash', 'splashS', 'thud', 'whoosh', 'spit', 'splat', 'kill', 'shell', 'plop']);

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.pcm = {}; this.buf = {}; this.stems = {}; this.pending = {}; this.voices = {}; this.last = {}; this.lastV = {};
    this.mode = 'calm'; this.want = 'calm'; this.level = 1; this.asked = new Set();
    this.cues = new Cues((n, g, r, d, p) => this.play(n, g, r, d, p));
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
  }
  prepare() {
    if (this.worker !== undefined) return;
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.sfx) (this.pcm[data.sfx] ||= [])[data.v] = data.pcm;
        if (data.stem) { this.pending[data.stem] = data.ch; this.startStem(data.stem); }
      };
      this.worker.onerror = () => { this.worker = null; };
      this.worker.postMessage({ sfx: true });
      this.ask('calm'); this.ask('fight');
    } catch { this.worker = null; }
  }
  ask(stem) { if (this.worker && !this.asked.has(stem)) { this.asked.add(stem); this.worker.postMessage({ stem }); } }

  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.music.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.music);
    this.amb = ctx.createGain(); this.amb.connect(this.sfx);
    // short open-air tail
    const len = Math.floor(ctx.sampleRate * 0.9), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4; }
    const verb = ctx.createConvolver(); verb.buffer = ir; const send = ctx.createGain(); send.gain.value = 0.12; this.sfx.connect(send); send.connect(verb); verb.connect(comp);
    this.bus = {};
    for (const s of ['calm', 'fight', 'boss']) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duckG); this.bus[s] = g; }
    this.apply(); this.prepare();
    for (const s in this.pending) this.startStem(s);
  }
  startStem(name) {
    const ch = this.pending[name]; if (!ch || !this.ctx || this.stems[name]) return;
    const ctx = this.ctx, b = ctx.createBuffer(2, ch[0].length, SR); ch.forEach((c, i) => b.copyToChannel(c, i));
    delete this.pending[name];
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
    const at = ctx.currentTime + 0.05;
    if (name === 'surf') { s.connect(this.amb); s.start(at); }
    else { s.connect(this.bus[name]); if (this.t0 === undefined) this.t0 = at; s.start(at, (at - this.t0) % b.duration); }
    this.stems[name] = s; this.mix(true);
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.9, t, 0.03);
    this.music.gain.setTargetAtTime(this.prefs.music * 0.42 * this.level, t, 0.25);
    this.amb.gain.setTargetAtTime(0.32, t, 0.3);
  }
  setLevel(l) { if (l !== this.level) { this.level = l; this.apply(); } }
  setMode(m) {
    if (m === 'boss') this.ask('boss');
    if (m === 'boss' && !this.stems.boss) m = 'fight';
    if (m !== this.want) { this.want = m; this.mix(false); }
  }
  mix(now) {
    if (!this.ctx || this.t0 === undefined) return;
    const t = this.ctx.currentTime, beat = 60 / BPM;
    // come in on the next beat, drop out on the next bar
    const up = this.want !== 'calm', grid = up ? beat : beat * 2;
    const at = now ? t : this.t0 + Math.ceil((t - this.t0) / grid) * grid;
    this.mode = this.want;
    for (const s in this.bus) { const g = this.bus[s].gain, v = s === this.want ? 1 : 0; g.cancelScheduledValues(t); g.setTargetAtTime(v, at, up ? 0.08 : 0.6); }
  }
  duck(depth, hold) { if (!this.ctx) return; const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.03); g.setTargetAtTime(1, t + hold, 0.4); }

  buffer(name) {
    const n = VARIANTS[name] || 1; let v = 0;
    if (n > 1) { v = Math.floor(Math.random() * (n - 1)); if (v >= (this.lastV[name] ?? -1) && this.lastV[name] !== undefined) v++; v %= n; this.lastV[name] = v; }
    const key = name + v; if (this.buf[key]) return this.buf[key];
    let pcm = this.pcm[name]?.[v];
    if (!pcm) { if (this.pcm[name]?.[0]) return this.buf[name + 0] || this.make(name + 0, this.pcm[name][0]); pcm = renderSfx(name, v); }
    return this.make(key, pcm);
  }
  make(key, pcm) { const b = this.ctx.createBuffer(1, pcm.length, SR); b.copyToChannel(pcm, 0); return (this.buf[key] = b); }

  play(name, gain = 1, rate = 1, delay = 0, pan = 0) {
    if (CAPTIONS[name] && gain > 0.25) this.onCaption?.(CAPTIONS[name], pan, name);
    const ctx = this.ctx; if (!ctx || this.prefs.muted || !this.prefs.sfx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (!delay) { if (now - (this.last[name] ?? -1) < (GAP[name] ?? 0.025)) return; this.last[name] = now; }
    const v = (this.voices[name] = (this.voices[name] || []).filter(e => e > now));
    if (v.length >= (LIMIT[name] || 3)) return;
    const b = this.buffer(name), s = ctx.createBufferSource(), g = ctx.createGain();
    if (VARY.has(name)) { rate *= 0.94 + Math.random() * 0.12; gain *= 0.9 + Math.random() * 0.1; }
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = Math.min(1.5, gain); s.connect(g);
    if (Math.abs(pan) > 0.05 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfx); } else g.connect(this.sfx);
    s.start(now + delay); v.push(now + delay + Math.min(0.4, b.duration / rate));
    if (DUCK[name] && gain > 0.5) this.duck(...DUCK[name]);
  }
  babble(text) { const n = Math.min(10, Math.ceil(text.length / 5)); for (let i = 0; i < n; i++) this.play('talk', 0.7, 0.9 + Math.random() * 0.25, i * 0.085); }
}
