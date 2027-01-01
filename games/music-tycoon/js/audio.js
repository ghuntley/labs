// Browser audio: renders songs in a worker, plays stems in sync and fires effects.
import { audioSession } from '../../audio-session.js';
import { T } from './tuning.js';

const SFX_ORDER = ['click', 'select', 'open', 'close', 'refuse', 'slider', 'tick', 'start', 'orb0', 'orb1', 'orb2', 'orb3', 'spark', 'sparkIn', 'fix', 'stage', 'coin', 'review', 'reviewHi', 'reviewLo',
  'good', 'bad', 'cash', 'buy', 'mid', 'fanfare', 'flop', 'research', 'level', 'hire', 'news', 'event', 'flow', 'flowEnd', 'hype', 'cheer', 'join', 'move', 'era', 'big', 'rec'];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const songKey = d => [d.g, d.g2 ?? -1, d.t, d.seed, d.score, d.era, d.mix, d.fx].join('.');

export class Audio {
  constructor(prefs) {
    this.prefs = prefs;
    this.ctx = null; this.sfx = {}; this.cache = new Map(); this.last = {};
    this.want = null; this.cur = null; this.busy = null; this.queued = null; this.id = 0;
    this.layers = [1, 1, 1]; this.tone = 1; this.level = 1;
    this.onChange = null;
    this.session = audioSession({ muted: !!prefs.muted, gain: 0.9, connect: (c, m) => this.connect(c, m) });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(master);
    this.musicBus = ctx.createGain(); this.duckBus = ctx.createGain(); this.sfxBus = ctx.createGain(); this.lvl = ctx.createGain();
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 20000; this.filter.Q.value = 0.5;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 256; this.analyser.smoothingTimeConstant = 0.75;
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);
    this.filter.connect(this.lvl); this.lvl.connect(this.analyser); this.analyser.connect(this.duckBus); this.duckBus.connect(this.musicBus);
    this.musicBus.connect(comp); this.sfxBus.connect(comp);
    this.applyPrefs();
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker = null; this.fallback(); };
      this.fxWorker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.fxWorker.onmessage = e => this.receive(e.data);
      this.fxWorker.onerror = () => { this.fxWorker = null; };
      this.fxWorker.postMessage({ sfx: SFX_ORDER });
    } catch { this.worker = null; this.fallback(); }
    if (this.want) this.request(this.want);
  }
  async fallback() {
    const [{ renderSong }, { renderSfx }, { SR }] = await Promise.all([import('./mixer.js'), import('./sfx.js'), import('./synth.js')]);
    this.local = { renderSong };
    let i = 0;
    const more = () => { const n = SFX_ORDER[i++]; if (!n) return; if (!this.sfx[n]) this.receive({ sfx: n, pcm: renderSfx(n), sr: SR }); setTimeout(more, 30); };
    more();
    if (this.busy) { const b = this.busy; this.busy = null; this.request(b); }
  }
  applyPrefs() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.prefs.music * 0.8, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.prefs.sfx * 0.7, this.ctx.currentTime, 0.05);
  }
  toBuffer(chs, sr) { const b = this.ctx.createBuffer(chs.length, chs[0].length, sr); chs.forEach((c, i) => b.copyToChannel ? b.copyToChannel(c, i) : b.getChannelData(i).set(c)); return b; }
  receive(m) {
    if (m.sfx) { this.sfx[m.sfx] = this.toBuffer([m.pcm], m.sr); return; }
    const job = this.busy; this.busy = null;
    if (job && m.out) {
      const entry = { bufs: m.out.stems.map(s => this.toBuffer(s, m.out.sr)), map: m.out.map };
      this.cache.set(job.key, entry);
      while (this.cache.size > 3) { const k = [...this.cache.keys()].find(k => k !== this.cur?.key && k !== job.key); this.cache.delete(k); }
      if (this.want?.key === job.key) this.begin(this.want, entry);
    }
    const q = this.queued; this.queued = null;
    if (q && this.want?.key === q.key) this.request(q);
  }
  request(w) {
    if (!this.ctx) return;
    const hit = this.cache.get(w.key);
    if (hit) return this.begin(w, hit);
    if (this.busy) { if (this.busy.key !== w.key) this.queued = w; return; }
    this.busy = { ...w, id: ++this.id };
    const msg = { id: this.id, desc: w.desc, opts: { stems: this.busy.stems } };
    if (this.worker) this.worker.postMessage(msg);
    else if (this.local) setTimeout(() => { try { this.receive({ id: msg.id, out: this.local.renderSong(msg.desc, msg.opts) }); } catch { this.receive({ id: msg.id, error: 1 }); } }, 20);
    this.onChange?.();
  }
  get loading() { return !!this.want && this.cur?.key !== this.want.key && !!this.ctx; }

  // meta: anything the UI wants back (title, artist). from: 'chorus' jumps to the hook.
  play(desc, meta = {}, { from = 0, keepPos = false, stems = false } = {}) {
    const d = { g: desc.g, g2: desc.g2 ?? -1, t: desc.t, seed: desc.seed, score: desc.score ?? 75, era: desc.era ?? 0, mix: desc.mix ?? 170, fx: desc.fx ?? 0 };
    let key = songKey(d) + (stems ? 's' : '');
    // A stemmed render can stand in for the plain mix.
    if (!stems && (this.cache.has(key + 's') || this.want?.key === key + 's')) key += 's';
    if (this.want?.key === key) { this.want.meta = meta; if (this.cur?.key === key) this.cur.meta = meta; return; }
    this.want = { key, desc: d, meta, from, keepPos, stems };
    if (!keepPos) this.fadeOut(0.25);
    this.request(this.want);
    this.onChange?.();
  }
  stop() { this.want = null; this.queued = null; this.fadeOut(0.3); this.onChange?.(); }
  fadeOut(sec) {
    const c = this.cur; if (!c) return;
    this.cur = null;
    const t = this.ctx.currentTime;
    c.out.gain.cancelScheduledValues(t); c.out.gain.setValueAtTime(c.out.gain.value, t); c.out.gain.linearRampToValueAtTime(0, t + sec);
    for (const s of c.srcs) s.stop(t + sec + 0.05);
  }
  begin(w, entry) {
    if (this.cur?.key === w.key) return;
    const ctx = this.ctx, dur = entry.bufs[0].duration;
    let off = 0;
    if (w.keepPos && this.cur) off = this.pos() % dur;
    else if (w.from === 'chorus') off = (entry.map.chorus ?? 0) % dur;
    this.fadeOut(w.keepPos ? 0.6 : 0.15);
    const out = ctx.createGain(), t = ctx.currentTime + 0.03;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + (w.keepPos ? 0.6 : 0.08));
    out.connect(this.filter);
    const gains = [], srcs = entry.bufs.map((b, i) => {
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = b; s.loop = true; g.gain.value = this.layers[i] ?? 1;
      s.connect(g); g.connect(out); s.start(t, off); gains.push(g); return s;
    });
    this.cur = { key: w.key, meta: w.meta, desc: w.desc, map: entry.map, out, gains, srcs, t0: t - off, dur };
    this.onChange?.();
  }
  // layers: gain per stem. tone 0..1 opens a low-pass, level scales the song.
  shape(layers = [1, 1, 1], tone = 1, level = 1) {
    this.layers = layers; this.tone = tone; this.level = level;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.cur?.gains.forEach((g, i) => g.gain.setTargetAtTime(layers[i], t, 0.35));
    this.filter.frequency.setTargetAtTime(tone >= 1 ? 20000 : 500 * 40 ** tone, t, 0.3);
    this.lvl.gain.setTargetAtTime(level, t, 0.3);
  }
  pos() { return this.cur ? Math.max(0, this.ctx.currentTime - this.cur.t0) % this.cur.dur : 0; }
  get playing() { return !!this.cur && this.ctx.state === 'running'; }
  spectrum(n = 16) {
    if (!this.playing || this.prefs.muted) return null;
    this.analyser.getByteFrequencyData(this.bins);
    const out = [];
    for (let i = 0; i < n; i++) { const a = Math.floor(1 + (i / n) ** 1.8 * 90), b = Math.max(a + 1, Math.floor(1 + ((i + 1) / n) ** 1.8 * 90)); let v = 0; for (let k = a; k < b; k++) v = Math.max(v, this.bins[k]); out.push(v / 255); }
    return out;
  }
  duck(db = T.duckDb, sec = T.duckSec) {
    if (!this.ctx) return;
    const g = this.duckBus.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-db / 20), t, 0.03); g.setTargetAtTime(1, t + sec, 0.25);
  }
  play1(name, { vol = 1, rate = 1, pan = 0, vary = 0.04, at = 0 } = {}) {
    const b = this.sfx[name];
    if (!b || !this.ctx || this.prefs.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < T.sfxGapMs / 1000) return;
    this.last[name] = now;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 2 * vary);
    g.gain.value = vol * (LEVEL[name] ?? 0.7);
    s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    s.start(now + at);
  }
  // A note in the key of whatever is playing.
  note(name, step, o = {}) {
    const tonic = this.cur?.map.tonic ?? 0, shift = tonic > 6 ? tonic - 12 : tonic;
    const minor = this.cur?.map.minor;
    const sc = minor ? [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24] : PENTA;
    this.play1(name, { ...o, vary: 0, rate: 2 ** ((shift + sc[Math.max(0, Math.min(sc.length - 1, step))]) / 12) });
  }
}
const LEVEL = { tick: 0.25, click: 0.4, slider: 0.3, orb0: 0.16, orb1: 0.2, orb2: 0.28, orb3: 0.3, fix: 0.25, open: 0.4, close: 0.35, sparkIn: 0.25, coin: 0.35, refuse: 0.5, rec: 0.3, select: 0.5 };
