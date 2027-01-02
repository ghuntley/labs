// Playback: the score, effects, ambience and the voiced script.
import { audioSession } from '../../audio-session.js';
import { SFX, BEDS, SR, render } from './synth.js';
import { LOOPS } from './loops.js';
import { VOICE } from './voices.js';
import { T } from './tuning.js';

const REV = '9ef4e03a'; // content hash, set by tests/service-model/stamp.mjs
const WREV = '880a22bd';
const url = p => new URL(`../assets/audio/${p}?v=${REV}`, import.meta.url).href;
const FIRST = ['ui', 'confirm', 'back', 'use', 'good', 'perfect', 'miss', 'pickup', 'goal', 'step0', 'step1', 'hard0', 'hard1', 'right', 'wrong', 'scan', 'dodge', 'task'];

function envelope(b) {
  if (b.env) return b.env;
  const d = b.getChannelData(0), w = Math.floor(b.sampleRate / 30), e = new Float32Array(Math.ceil(d.length / w)); let top = 1e-4;
  for (let i = 0; i < e.length; i++) { let s = 0; const o = i * w, n = Math.min(w, d.length - o); for (let k = 0; k < n; k += 4) s += d[o + k] * d[o + k]; e[i] = Math.sqrt(s * 4 / n); if (e[i] > top) top = e[i]; }
  for (let i = 0; i < e.length; i++) e[i] /= top;
  return b.env = e;
}

// One chapter's performances, packed end to end. Lines are decoded as needed.
export class Script {
  constructor(id) { this.id = id; this.ix = VOICE[id]?.l || {}; this.bytes = null; this.bufs = new Map(); }
  dur(key) { const e = this.ix[key]; return e ? e[2] / 1000 : 0; }
  act(key) { return this.ix[key]?.[3]; }
  load() {
    if (!VOICE[this.id]) return Promise.resolve(this);
    return this.job ||= fetch(url(`v/${this.id}.bin`)).then(r => { if (!r.ok) throw new Error('voice ' + r.status); return r.arrayBuffer(); }).then(b => { this.bytes = b; return this; }).catch(e => { console.warn(e); this.job = null; return this; });
  }
  clip(ctx, key) {
    const e = this.ix[key]; if (!e || !this.bytes) return Promise.resolve(null);
    let p = this.bufs.get(key);
    if (!p) {
      p = new Promise((res, rej) => ctx.decodeAudioData(this.bytes.slice(e[0], e[0] + e[1]), res, rej)).catch(() => null);
      this.bufs.set(key, p);
      if (this.bufs.size > 12) this.bufs.delete(this.bufs.keys().next().value);
    }
    return p;
  }
}

export class Sound {
  constructor({ muted = false, music = 0.6, sfx = 0.8, voice = 1, lean = false } = {}) {
    this.keep = lean ? 2 : 3;
    this.vol = { music, sfx, voice }; this.muted = muted; this.ctx = null;
    this.pcm = new Map(); this.bufs = new Map(); this.files = new Map(); this.queue = []; this.asked = new Set(); this.last = new Map();
    this.want = null; this.cur = null; this.bed = null; this.wantBed = null; this.n = 0; this.line = null; this.lineId = 0; this.scripts = new Map(); this.stepN = 0;
    this.session = audioSession({ muted, gain: 0.95, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.25; comp.connect(out);
    const g = to => { const n = ctx.createGain(); n.connect(to); return n; };
    this.sfxBus = g(comp); this.musicBus = g(comp); this.voiceBus = g(comp); this.duck = g(this.musicBus); this.ambBus = g(this.sfxBus);
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.tone.connect(this.duck);
    this.applyVol();
    try {
      this.worker = new Worker(new URL('./worker.js?v=' + WREV, import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.got(e.data.name, e.data.pcm);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.busy = false; this.pump(); };
    } catch { this.worker = null; }
    for (const n of [...FIRST, ...Object.keys(SFX)]) this.ask(n);
    if (this.want) this.music(this.want);
    if (this.wantBed) this.ambience(this.wantBed);
  }
  ask(n, urgent) {
    if (this.asked.has(n)) { if (urgent) { const i = this.queue.indexOf(n); if (i > 0) { this.queue.splice(i, 1); this.queue.unshift(n); } } return; }
    if (!SFX[n] && !BEDS[n]) return;
    this.asked.add(n); if (urgent) this.queue.unshift(n); else this.queue.push(n); this.pump();
  }
  pump() {
    if (this.busy || !this.queue.length) return;
    const n = this.busy = this.queue.shift();
    if (this.worker) this.worker.postMessage(n); else setTimeout(() => this.got(n, render(n)), 20);
  }
  got(n, pcm) { this.busy = false; this.pcm.set(n, pcm); if (n === this.wantBed) this.ambience(n); if (n === 'engine' && this.engineOn) this.engine(true); this.pump(); }
  get(n) {
    let b = this.bufs.get(n); if (b) return b;
    const p = this.pcm.get(n); if (!p) { this.ask(n, true); return null; }
    b = this.ctx.createBuffer(1, p.length, SR); b.getChannelData(0).set(p); this.bufs.set(n, b); this.pcm.delete(n); return b;
  }
  applyVol() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx * 0.8, t, 0.03); this.musicBus.gain.setTargetAtTime(this.vol.music * 0.75, t, 0.03); this.voiceBus.gain.setTargetAtTime(this.vol.voice * 1.1, t, 0.03);
  }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  get voiceOn() { return !!this.ctx && !this.muted && this.vol.voice > 0.01; }

  play(name, vol = 1, { rate = 1, pan = 0, vary = 0.05, gap = 0.04 } = {}) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running' || this.n > 20 || vol <= 0.01) return;
    const t = ctx.currentTime; if (t - (this.last.get(name) ?? -1) < gap) return;
    const b = this.get(name); if (!b) return;
    this.last.set(name, t);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); g.gain.value = vol; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.n++; src.onended = () => { this.n--; }; src.start();
  }
  step(hard, k = 1) { this.stepN = (this.stepN + 1 + Math.floor(Math.random() * 3)) % 4; this.play((hard ? 'hard' : 'step') + this.stepN, 0.22 * k, { vary: 0.08 }); }

  // ------------------------------------------------------------ score
  file(n) {
    let p = this.files.get(n);
    if (!p) {
      p = fetch(url(`music/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { this.files.delete(n); return null; });
      this.files.set(n, p);
      for (const k of this.files.keys()) if (this.files.size > this.keep && k !== n && k !== this.cur?.name && k !== 'done') this.files.delete(k);
    }
    return p;
  }
  async music(name) {
    this.want = name || null;
    const ctx = this.ctx; if (!ctx) return;
    if (this.cur?.name === this.want) return;
    if (this.cur) { const c = this.cur; this.cur = null; c.g.gain.setTargetAtTime(0, ctx.currentTime, 0.6); c.s.stop(ctx.currentTime + 4); }
    if (!name || !LOOPS[name] || this.loading === name) return;
    this.loading = name; const b = await this.file(name); if (this.loading === name) this.loading = null;
    if (!b || this.want !== name || this.cur) return;
    const g = ctx.createGain(), s = ctx.createBufferSource(); g.gain.value = 0; g.gain.setTargetAtTime(1, ctx.currentTime, 0.8); g.connect(this.tone);
    s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 0.5 + LOOPS[name]; s.connect(g); s.start(0, 0.5);
    this.cur = { name, g, s };
  }
  async sting(n) { if (!this.ctx || this.muted) return; const b = await this.file(n); if (!b) return; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.musicBus); s.start(); }
  muffle(on) { if (this.ctx) this.tone.frequency.setTargetAtTime(on ? 600 : 18000, this.ctx.currentTime, 0.15); }

  ambience(name) {
    this.wantBed = name || null;
    const ctx = this.ctx; if (!ctx || this.bed?.name === this.wantBed) return;
    if (this.bed) { this.bed.g.gain.setTargetAtTime(0, ctx.currentTime, 0.5); this.bed.s.stop(ctx.currentTime + 3); this.bed = null; }
    if (!name) return;
    const b = this.get(name); if (!b) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(0.35, ctx.currentTime, 0.6); s.connect(g); g.connect(this.ambBus); s.start();
    this.bed = { name, s, g };
  }
  engine(on, k = 0.5) {
    this.engineOn = on; if (!this.ctx) return;
    if (on && !this.eng) { const b = this.get('engine'); if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.ambBus); s.start(); this.eng = { s, g }; }
    if (!this.eng) return;
    const t = this.ctx.currentTime; this.eng.g.gain.setTargetAtTime(on ? 0.3 : 0, t, 0.3); this.eng.s.playbackRate.setTargetAtTime(0.7 + k * 0.6, t, 0.3);
  }

  // ------------------------------------------------------------ voices
  script(id) {
    let s = this.scripts.get(id);
    if (!s) { s = new Script(id); this.scripts.set(id, s); for (const k of this.scripts.keys()) if (this.scripts.size > 2 && k !== id) this.scripts.delete(k); }
    return s;
  }
  // Seconds of speech for a line, or 0 if it will only be read.
  dur(S, key) { return this.voiceOn && S?.bytes ? S.dur(key) : 0; }
  async say(S, key, kind = 'line') {
    this.hush();
    if (!this.voiceOn || !S?.bytes || !S.dur(key)) return;
    const id = this.lineId, t0 = performance.now();
    this.speaking = kind;
    const b = await S.clip(this.ctx, key);
    if (id !== this.lineId) return;
    if (!b) { this.speaking = null; return; }
    const ctx = this.ctx, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.connect(g); g.connect(this.voiceBus);
    const late = Math.min(0.25, (performance.now() - t0) / 1000);
    s.start(0, late > 0.2 ? late : 0);
    this.line = { s, g, key, kind, t0: ctx.currentTime, dur: b.duration, env: envelope(b) };
    s.onended = () => { if (this.line?.s === s) { this.line = null; this.speaking = null; this.duckTo(false); } };
    this.duckTo(true);
  }
  // Loudness of the line being spoken, 0..1.
  level() { const L = this.line; return L ? L.env[Math.floor((this.ctx.currentTime - L.t0) * 30)] || 0 : 0; }
  ahead(S, key) { if (this.voiceOn && S?.bytes) S.clip(this.ctx, key); }
  hush() {
    this.lineId++; this.speaking = null;
    if (this.line) { const { s, g } = this.line, t = this.ctx.currentTime; this.line = null; g.gain.setTargetAtTime(0, t, 0.03); s.stop(t + 0.15); this.duckTo(false); }
  }
  duckTo(on) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(on ? T.voiceDuck : 1, t + (on ? 0 : 0.5), on ? 0.12 : 0.6);
    this.ambBus.gain.setTargetAtTime(on ? 0.6 : 1, t, 0.3);
  }
  // Pausing stops the line; resuming plays it again from the start.
  hold() { this.held = this.line?.key || null; this.hush(); this.muffle(true); this.engine(false); }
}
