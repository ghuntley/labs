// Mixer and sequencer. Works on a live or an offline context.
import { INSTRUMENTS, SUSTAINED, UNPITCHED, SFX, AMBIENCE, SR, renderSfx } from './synth.js';
import { arrange } from './music.js';
import { T } from './tuning.js';

const LEVEL = { marimba: 0.9, pan: 0.62, kalimba: 0.7, celesta: 0.55, guitar: 0.9, pizz: 1, harp: 0.8, bass: 0.8, accordion: 0.42, clarinet: 0.5, flute: 0.6, whistle: 0.42, fiddle: 0.36, brass: 0.42, bassoon: 0.6, pad: 0.7, choir: 0.8, bell: 0.5, timp: 0.8 };
const VOL = { hover: 0.08, click: 0.3, step0: 0.16, step1: 0.16, step2: 0.16, nope: 0.5, pick: 0.5, clash0: 0.4, clash1: 0.4, clash2: 0.4, swish: 0.35, squawk: 0.22, laugh: 0.3, creak: 0.3, door: 0.5, ouch: 0.35, thunder: 0.9, rumble: 0.9, page: 0.3, goal: 0.35, deed: 0.6, win: 0.6, lose: 0.5 };
const TRIM = { tavern: 1.5, shop: 1.4, point: 1.5, ship: 1.1 };
const DUCK = new Set(['deed', 'win', 'lose', 'banish', 'thunder', 'charge', 'learned', 'secret']);
const AMB = { docks: ['waves', 0.22], tavern: ['fire', 0.3], shop: ['bubbles', 0.12], point: ['wind', 0.16], temple: ['jungle', 0.2], ship: ['wind', 0.25], title: ['waves', 0.14], dawn: ['waves', 0.14] };

export class Studio {
  constructor(ctx, out, { worker = true } = {}) {
    this.ctx = ctx; this.bank = new Map(); this.waiting = new Map(); this.songs = {};
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.25;
    comp.connect(out);
    this.out = comp;
    const bus = v => { const g = ctx.createGain(); g.gain.value = v; g.connect(comp); return g; };
    this.music = bus(T.musicGain); this.sfx = bus(T.sfxGain); this.amb = bus(1); this.amb.disconnect(); this.amb.connect(this.sfx);
    this.duck = ctx.createGain(); this.duck.connect(this.music);
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.2);
    const wet = ctx.createGain(); wet.gain.value = 0.5; this.verb.connect(wet); wet.connect(comp);
    this.send = ctx.createGain(); this.send.gain.value = 0.32; this.duck.connect(this.send); this.send.connect(this.verb);
    this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.12; this.sfx.connect(this.sfxSend); this.sfxSend.connect(this.verb);
    this.track = null; this.want = null; this.last = {};
    if (worker) try {
      this.worker = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => this.store(data.key, data.pcm);
      this.worker.onerror = () => { this.worker = null; for (const [key, w] of this.waiting) this.store(key, this.make(w.job)); };
    } catch { this.worker = null; }
  }
  impulse(sec) {
    const { ctx } = this, n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    let s = 7;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; lp += ((s / 1073741823 - 1) - lp) * 0.35; d[i] = lp * (1 - i / n) ** 3; } }
    return b;
  }
  make({ kind, name, m }) { return kind === 'i' ? INSTRUMENTS[name](m) : kind === 's' ? renderSfx(name) : AMBIENCE[name](); }
  store(key, pcm) {
    const b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm);
    this.bank.set(key, b);
    const w = this.waiting.get(key); this.waiting.delete(key); w?.done(b);
  }
  load(kind, name, m = 0) {
    if (kind === 'i' && UNPITCHED.has(name)) m = 0;
    const key = `${kind}:${name}:${m}`;
    if (this.bank.has(key)) return this.bank.get(key);
    if (!this.worker) { this.store(key, this.make({ kind, name, m })); return this.bank.get(key); }
    let w = this.waiting.get(key);
    if (!w) { w = { job: { key, kind, name, m } }; w.p = new Promise(r => (w.done = r)); this.waiting.set(key, w); this.worker.postMessage(w.job); }
    return w.p;
  }
  warm(names) { for (const n of names) this.load('s', n); }

  // ----- effects -----
  play(name, { vol = 1, rate = 1, pan = 0, at = 0, vary = 0 } = {}) {
    if (!SFX[name]) return;
    const now = this.ctx.currentTime;
    if (!at && now - (this.last[name] ?? -1) < 0.04) return;
    this.last[name] = now;
    const go = b => {
      if (!at && this.ctx.currentTime - now > 0.4) return; // too late to matter
      const src = this.voice(b, this.sfx, (VOL[name] ?? 0.5) * vol, pan);
      src.s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary);
      src.s.start(at || this.ctx.currentTime);
      if (DUCK.has(name)) this.dip(at || this.ctx.currentTime, Math.min(2.5, b.duration));
    };
    const b = this.load('s', name);
    b.then ? b.then(go) : go(b);
  }
  vary(base, n, o = {}) { let k; do k = Math.floor(Math.random() * n); while (n > 1 && k === this['v' + base]); this['v' + base] = k; this.play(base + k, { vary: 0.06, ...o }); }
  dip(t, sec) {
    const g = this.duck.gain, low = 10 ** (-T.duckDb / 20);
    g.cancelScheduledValues(t); g.setTargetAtTime(low, t, 0.03); g.setTargetAtTime(1, t + sec * 0.7, 0.4);
  }
  voice(buffer, dest, vol, pan) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buffer; g.gain.value = vol; s.connect(g);
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(dest); } else g.connect(dest);
    return { s, g };
  }
  // A murmur per speaker: short pitched blips shaped by the vowels in the line.
  speak(text, pitch, pan = 0) {
    if (!pitch) return;
    const { ctx } = this, t0 = ctx.currentTime + 0.01, sylls = (text.toLowerCase().match(/[aeiouy]+/g) || ['a']).slice(0, Math.min(9, 2 + (text.length >> 3)));
    const ghost = pitch < 100, bird = pitch > 400;
    const out = ctx.createGain(); out.gain.value = bird ? 0.05 : 0.075;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = bird ? 1 : 2.2; f.connect(out); out.connect(this.sfx);
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = bird ? 'sine' : ghost ? 'sawtooth' : 'triangle';
    if (!bird && !ghost) { o.type = 'sawtooth'; }
    g.gain.value = 0; o.connect(g); g.connect(f);
    const step = ghost ? 0.1 : bird ? 0.06 : 0.078, F = { a: 800, e: 550, i: 400, o: 500, u: 350, y: 420 };
    o.frequency.setValueAtTime(pitch, t0);
    sylls.forEach((v, i) => {
      const t = t0 + i * step, c = v[0], k = 1 + ((c.charCodeAt(0) * 7 + i * 5 + text.length) % 9 - 4) / 28 + (text.endsWith('?') ? i * 0.03 : -i * 0.012);
      o.frequency.setValueAtTime(pitch * k * (bird ? 2 : 1), t); o.frequency.linearRampToValueAtTime(pitch * k * (bird ? 2.6 : 0.94), t + step * 0.8);
      f.frequency.setValueAtTime(bird ? 2200 : F[c] * (ghost ? 0.8 : 1.3), t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015); g.gain.linearRampToValueAtTime(0, t + step * 0.85);
    });
    o.start(t0); o.stop(t0 + sylls.length * step + 0.05);
  }

  // ----- music -----
  song(id) { return (this.songs[id] ||= arrange(id)); }
  prepare(id) {
    const need = new Set(), jobs = [];
    for (const p of this.song(id).passes) for (const e of p) { const k = e.i + e.m; if (!need.has(k)) { need.add(k); jobs.push(this.load('i', e.i, e.m)); } }
    return Promise.all(jobs);
  }
  async setMusic(id) {
    if (this.want === id) return;
    this.want = id;
    this.setAmbience(id);
    if (this.track) { this.stopTrack(this.track); this.track = null; }
    if (!id) return;
    await this.prepare(id);
    if (this.want !== id || this.track) return;
    this.track = this.startTrack(id, this.ctx.currentTime + 0.08);
  }
  startTrack(id, t0, { pass = 0, fade = 0.5 } = {}) {
    const g = this.ctx.createGain(); g.connect(this.duck);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(TRIM[id] ?? 1, t0 + fade);
    return { song: this.song(id), g, t0, pass, i: 0 };
  }
  stopTrack(tr, sec = T.crossfadeSec * 0.6) {
    const t = this.ctx.currentTime;
    tr.g.gain.cancelScheduledValues(t); tr.g.gain.setValueAtTime(tr.g.gain.value, t); tr.g.gain.linearRampToValueAtTime(0, t + sec);
    setTimeout(() => tr.g.disconnect(), sec * 1000 + 200);
  }
  // Schedule everything that starts before `until`.
  pump(until = this.ctx.currentTime + 0.35, tr = this.track) {
    if (!tr) return;
    const { song } = tr, spb = 60 / song.bpm;
    if (this.ctx.currentTime - (tr.t0 + (song.passes[tr.pass % song.passes.length][tr.i]?.t ?? 0) * spb) > 1 && !tr.offline) { tr.t0 = this.ctx.currentTime + 0.05; tr.i = 0; }
    for (;;) {
      const evs = song.passes[tr.pass % song.passes.length];
      if (tr.i >= evs.length) { tr.i = 0; tr.pass++; tr.t0 += song.len * spb; continue; }
      const e = evs[tr.i], frac = e.t % 1, sw = Math.abs(frac - 0.5) < 0.01 ? song.swing : 0;
      const t = tr.t0 + (e.t + sw) * spb;
      if (t >= until) return;
      tr.i++;
      this.note(e, Math.max(t, this.ctx.currentTime), e.d * spb, tr.g);
    }
  }
  note(e, t, dur, dest) {
    const b = this.load('i', e.i, e.m);
    if (b.then) return;
    const v = (LEVEL[e.i] ?? 1) * e.v, { s, g } = this.voice(b, dest, v, e.pan);
    if (SUSTAINED.has(e.i)) {
      const slow = e.i === 'pad' || e.i === 'choir', rel = slow ? 0.8 : 0.07, end = t + Math.min(dur, b.duration - rel - 0.02) ;
      const hold = Math.max(t + 0.03, slow ? end : end - 0.03);
      g.gain.setValueAtTime(v, hold); g.gain.linearRampToValueAtTime(0, hold + rel);
      s.start(t); s.stop(hold + rel + 0.02);
    } else if (e.i === 'bass' || (e.i === 'guitar' && dur < 0.3)) {
      const end = t + Math.max(0.12, dur);
      g.gain.setValueAtTime(v, end); g.gain.linearRampToValueAtTime(0, end + 0.08);
      s.start(t); s.stop(end + 0.1);
    } else s.start(t);
  }
  async setAmbience(id) {
    const want = AMB[id]; this.wantAmb = id;
    if (id === 'duel') return;
    const old = this.ambNow; this.ambNow = null;
    if (old) { old.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); old.s.stop(this.ctx.currentTime + 2); }
    if (!want) return;
    const b = await this.load('a', want[0]);
    if (this.wantAmb !== id || this.ambNow) return;
    const v = this.voice(b, this.amb, 0, 0); v.s.loop = true;
    v.g.gain.setTargetAtTime(want[1], this.ctx.currentTime, 0.6); v.s.start();
    this.ambNow = v;
  }
  levels(music, sfx) {
    this.music.gain.setTargetAtTime(music * T.musicGain * 1.4, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(sfx * T.sfxGain * 1.2, this.ctx.currentTime, 0.05);
  }
  run() { this.timer ||= setInterval(() => this.pump(), 90); }
}
