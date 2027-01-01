import { audioSession } from '../../audio-session.js';
import { BANK, RATE } from './synth.js';
import { DUCK } from './cues.js';
import { T } from './tuning.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.raw = {}; this.buf = {}; this.songs = new Map(); this.asked = new Set();
    this.want = -1; this.lift = 0; this.last = {}; this.when = {};
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, m) => this.connect(c, m) });
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => this.got(data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.fallback(); };
      this.worker.postMessage({ bank: true });
    } catch { this.worker = null; }
  }
  got(d) {
    if (d.bank) { Object.assign(this.raw, d.bank); return; }
    if (d.song === undefined) return;
    this.songs.set(d.song, d);
    for (const k of this.songs.keys()) if (this.songs.size > 2 && k !== this.want && k !== this.playing?.id) { this.songs.delete(k); this.asked.delete(k); }
    this.sync();
  }
  fallback() { if (this.want >= 0) { this.asked.delete(this.want); this.ask(this.want); } }
  ask(i) {
    if (i < 0 || this.asked.has(i)) return;
    this.asked.add(i);
    if (this.worker) this.worker.postMessage({ song: i });
    else if (this.ctx) setTimeout(() => import('./music.js').then(m => this.got({ song: i, ...m.renderSong(i) })).catch(() => {}), 50);
    else this.asked.delete(i);
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(master);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.mus.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.mix();
    if (this.want >= 0) { this.ask(this.want); this.sync(); }
  }
  mix() {
    const p = this.prefs;
    this.session.mute(!!p.muted);
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(p.sfx * 0.8, this.ctx.currentTime, 0.02);
    this.mus.gain.setTargetAtTime(p.music * (this.hushed ? 0.3 : 0.62), this.ctx.currentTime, 0.15);
  }
  hush(on) { if (this.hushed !== on) { this.hushed = on; this.mix(); } }
  toBuf(chs) {
    const b = this.ctx.createBuffer(chs.length, chs[0].length, RATE);
    chs.forEach((c, i) => b.getChannelData(i).set(c));
    return b;
  }
  get(k, i) {
    const def = BANK[k]; if (!def) return null;
    let key = k;
    if (Array.isArray(def)) {
      if (i === undefined) { i = Math.floor(Math.random() * def.length); if (i === this.last[k]) i = (i + 1) % def.length; this.last[k] = i; }
      key = k + i;
      return (this.buf[key] ??= this.toBuf([this.raw[k]?.[i] ?? def[i]()]));
    }
    return (this.buf[key] ??= this.toBuf([this.raw[k] ?? def()]));
  }
  play(k, vol = 1, i, delay = 0, vary = 0.04, pan = 0) {
    if (!this.ctx || this.prefs.muted || this.prefs.sfx <= 0) return;
    const now = this.ctx.currentTime;
    if (now - (this.when[k] ?? -1) < 0.03 && !delay) return;
    this.when[k] = now;
    const b = this.get(k, i); if (!b) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; g.gain.value = vol;
    if (vary && !DUCK.has(k) && k !== 'unit' && k !== 'post') s.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary;
    s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); g.connect(p); p.connect(this.sfx); }
    else g.connect(this.sfx);
    s.start(now + delay);
    if (DUCK.has(k)) {
      const d = this.duckG.gain;
      d.cancelScheduledValues(now); d.setTargetAtTime(10 ** (T.duckDb / 20), now, 0.02); d.setTargetAtTime(1, now + 0.45, 0.3);
    }
  }
  music(i) {
    if (i === this.want) return;
    this.want = i; this.ask(i); this.sync();
  }
  sync() {
    if (!this.ctx || this.playing?.id === this.want) return;
    const t = this.ctx.currentTime;
    const s = this.songs.get(this.want);
    if (this.want >= 0 && !s) return;
    if (this.playing) { const o = this.playing; o.g.gain.setTargetAtTime(0, t, 0.25); o.src.forEach(x => x.stop(t + 1.5)); this.playing = null; }
    if (!s) return;
    s.bufs ??= [this.toBuf(s.base), this.toBuf(s.lift)];
    s.base = s.lift = null;
    const g = this.ctx.createGain(), lift = this.ctx.createGain();
    g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.3); g.connect(this.duckG);
    lift.gain.value = this.lift; lift.connect(g);
    const src = s.bufs.map((b, i) => { const x = this.ctx.createBufferSource(); x.buffer = b; x.loop = true; x.connect(i ? lift : g); x.start(t + 0.05); return x; });
    this.playing = { id: this.want, g, lift, src, t0: t + 0.05, bar: s.bar };
  }
  // Layers change on the next half bar.
  heat(on) {
    const v = on ? 0.9 : 0;
    if (v === this.lift) return;
    this.lift = v;
    const p = this.playing; if (!p) return;
    const half = p.bar / 2, t = this.ctx.currentTime, next = p.t0 + Math.ceil((t - p.t0) / half) * half;
    p.lift.gain.cancelScheduledValues(t); p.lift.gain.setTargetAtTime(v, next, on ? 0.15 : 0.6);
  }
}
