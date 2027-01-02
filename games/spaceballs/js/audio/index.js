// Score, ambience and sound effects. The app owns the context and the three buses. See README.md.
import { Synth } from './synth.js';
import { MUSIC_BANK, FX_BANK, LOOP_BANK, AMB_BANK, BAND_BANK } from './bank.js';
import { GROOVES, DRIVE, grooveStep, driveStep, swingOf } from './band.js';
import { ON } from '../core/tuning.js';

export const MIX = {
  music: 0.8, hot: 0.75, drive: 0.22, amb: 0.65, sfx: 0.8, loop: 0.7, band: 0.8,
  fadeS: 1.2, ambFadeS: 1.5, heatS: 0.8, duckS: 0.5, pauseK: 0.35,
  voices: 24, voicesLow: 14, loops: 6, distM: 25, lateS: 0.25, resumeS: 20,
  keepTracks: 5, keepTracksLow: 3, clipMB: 24, clipMBLow: 10, hitS: 0.9,
};
const PAD = 0.25, LPAD = 0.1;
const CROWD = new Set(['laugh', 'chuckle']);
// Sounds that build slowly get an instant stand-in when a rhythm game plays them on the beat.
const ON_BEAT = { timpani: ['timp', 43], drumroll: ['snare', null], organ: ['church', 60] };
const WARM = ['click', 'select', 'back', 'tick', 'accept', 'deny', 'good', 'perfect', 'miss', 'whoosh', 'thud', 'clapper', 'laugh', 'applause', 'pickup', 'beep'];
// What each chapter is likely to ask for first.
const FIRST = { arrival: 'theme', runaway: 'royal', debt: 'cruise', beam: 'villain', gunners: 'tension', deal: 'cruise', jam: 'tension', rescue: 'heroic', ludicrous: 'chase', crash: 'action', cassette: 'villain', campfire: 'romance', dinks: 'desert', temple: 'mystery', comb: 'circus', training: 'temple', kidnap: 'sneak', dolls: 'villain', combination: 'villain', disguise: 'sneak', breakout: 'chase', rampage: 'action', metamorphosis: 'villain', reverse: 'tension', infiltrate: 'sneak', duel: 'tension', countdown: 'escape', special: 'royal', fortune: 'royal', finale: 'wedding' };
const BANDED = new Set(['jam', 'campfire', 'dinks', 'comb', 'dolls', 'metamorphosis', 'special']);
const ALIAS = { saber: 'hum', shield: 'schwartz', thrust: 'engine', engineBlue: 'engine', alarmLight: 'alarm', sandBlow: 'wind', electric: 'saberLock', vortex: 'tractor', schwartzGold: 'schwartz', plaid: 'warp' };

let urlOf = n => new URL(`../../assets/${n}`, import.meta.url).href;
const files = new Map();
let loader = null;
function bytes(name) {
  if (!files.has(name)) {
    loader ||= import('../app/assets.js').then(m => { urlOf = m.assetUrl; }).catch(() => {});
    const p = loader.then(() => fetch(urlOf('audio/' + name))).then(r => { if (!r.ok) throw new Error(`audio ${name}: ${r.status}`); return r.arrayBuffer(); });
    p.catch(() => files.delete(name)); files.set(name, p);
  }
  return files.get(name);
}
const lowEnd = () => { try { return /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)) || (navigator.deviceMemory || 8) <= 4; } catch { return false; } };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Sound {
  // buses: { music, sfx, amb } are GainNodes.
  constructor(ctx, buses, o = {}) {
    this.c = ctx; this.b = buses; this.last = {}; this.loops = new Map(); this.offline = !!o.offline; this.clock = 0;
    this.low = !this.offline && lowEnd();
    const G = (to, v = 1) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.mOut = G(buses.music, MIX.music); this.mDuck = G(this.mOut); this.mBed = G(this.mDuck); this.bandOut = G(this.mOut, MIX.band);
    this.sOut = G(buses.sfx, MIX.sfx); this.lOut = G(this.sOut, MIX.loop); this.aOut = G(buses.amb, MIX.amb);
    this.syn = null; this.voices = []; this.clips = new Map(); this.clipBytes = 0; this.tracks = new Map(); this.bags = {}; this.recent = {};
    this.track = 'none'; this.cur = null; this.amb = 'none'; this.ambCur = null; this.heat = 0.3; this.heatOn = 0; this.left = {}; this.held = new Set(); this.groove = null; this.paused = false;
    this.maxVoices = this.offline ? 64 : this.low ? MIX.voicesLow : MIX.voices;
    // decode at a modest rate to save memory
    const D = r => { try { const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; return !this.offline && O && ctx.sampleRate > r ? new O(1, 1, r) : ctx; } catch { return ctx; } };
    this.decM = D(32000); this.dec = this.low ? D(24000) : this.decM;
    if (!this.offline) { for (const n of WARM) this.warm(n, 1); }
  }
  now() { return this.offline ? this.clock : this.c.currentTime; }

  // ------------------------------------------------------------ loading
  decode(buf, dec = this.dec) { return new Promise((res, rej) => { const p = dec.decodeAudioData(buf, res, rej); p?.catch?.(rej); }); }
  clip(pack, ref) {
    const key = pack + ref[0]; let e = this.clips.get(key);
    if (e) { e.used = this.now(); return e; }
    e = { buf: null, used: this.now(), skip: 0 };
    e.p = bytes(pack + '.mp3').then(f => this.decode(f.slice(ref[0], ref[0] + ref[1]))).then(b => {
      e.buf = b; e.size = b.length * b.numberOfChannels * 4; this.clipBytes += e.size;
      if (pack !== 'loops') { const d = b.getChannelData(0), n = Math.min(d.length, b.sampleRate * 0.06); let i = 0; while (i < n && Math.abs(d[i]) < 0.002) i++; e.skip = i < n ? Math.max(0, i - 16) / b.sampleRate : 0; }
      this.evict(); return b;
    }).catch(() => { this.clips.delete(key); e.bad = true; return null; });
    this.clips.set(key, e); return e;
  }
  evict() {
    const max = (this.low ? MIX.clipMBLow : MIX.clipMB) * 1048576; if (this.offline || this.clipBytes <= max) return;
    const old = [...this.clips].filter(([k, e]) => e.buf && !k.startsWith('band')).sort((a, b) => a[1].used - b[1].used);
    for (const [k, e] of old) { if (this.clipBytes <= max * 0.8) break; this.clips.delete(k); this.clipBytes -= e.size; }
  }
  warm(name, n = 9) { const F = FX_BANK[name]; return F ? Promise.all(F[6].slice(0, n).map(r => this.clip(F[0], r).p)) : null; }
  warmBand() { return this.bandP ||= Promise.all(Object.values(BAND_BANK).flatMap(v => (Array.isArray(v[0]) ? v.map(q => q[1]) : [v])).map(r => this.clip('band', r).p)).then(l => { if (!l.some(Boolean)) this.bandP = null; return l; }); }
  file(name) {
    let e = this.tracks.get(name);
    if (e) { this.tracks.delete(name); this.tracks.set(name, e); return e; }
    e = { buf: null };
    e.p = bytes(name).then(f => this.decode(f.slice(0), name[0] === 'a' ? this.dec : this.decM)).then(b => { e.buf = b; this.trim(); return b; }).catch(() => { this.tracks.delete(name); return null; });
    this.tracks.set(name, e); return e;
  }
  trim() {
    if (this.offline) return;
    const max = this.low ? MIX.keepTracksLow : MIX.keepTracks, live = new Set([this.cur?.file, this.cur?.hotFile, this.ambCur?.file, `music/${this.track}.mp3`, `music/${this.track}-hot.mp3`, `amb/${this.amb}.mp3`]);
    for (const k of [...this.tracks.keys()]) { if (this.tracks.size <= max) break; if (!live.has(k)) this.tracks.delete(k); }
    // compressed copies of long files are cheap to fetch again from the browser cache
    for (const k of [...files.keys()]) if (k.includes('/') && !live.has(k)) files.delete(k);
  }
  // Fetch what a chapter will need. Never holds the chapter up for long.
  async load(ch) {
    const id = typeof ch === 'string' ? ch : ch?.id;
    const jobs = [bytes('fx.mp3'), bytes('crowd.mp3'), bytes('loops.mp3')];
    if (FIRST[id]) jobs.push(this.file(`music/${FIRST[id]}.mp3`).p);
    if (BANDED.has(id)) this.warmBand();
    for (const n of ['thump', 'bonk', 'boing', 'door', 'gasp', 'cheer', 'step', 'switch']) this.warm(n, 2);
    await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 1500))]);
  }

  // ------------------------------------------------------------ effects
  pick(name, n) {
    if (n < 2) return 0;
    let b = this.bags[name];
    if (!b?.length) { b = this.bags[name] = [...Array(n).keys()].sort(() => Math.random() - 0.5); if (b[n - 1] === this.recent[name]) [b[0], b[n - 1]] = [b[n - 1], b[0]]; }
    return (this.recent[name] = b.pop());
  }
  out(dest, vol, pan, dist) {
    const g = this.c.createGain(); g.gain.value = vol; let node = g;
    if (dist > 12 && !this.low) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = clamp(16000 / (1 + (dist - 12) / 10), 1800, 16000); node.connect(f); node = f; }
    if (pan && this.c.createStereoPanner) { const p = this.c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1) * 0.8; node.connect(p); node = p; }
    node.connect(dest); return g;
  }
  // o: { vol, rate, pan (-1..1), dist }
  sfx(name, o = {}) {
    if (!name) return;
    if (name === 'laugh' && (o.vol ?? 1) < 0.45 && FX_BANK.chuckle) name = 'chuckle';
    const t = this.now(), F = FX_BANK[name];
    let v = (o.vol ?? 1) / (1 + (o.dist || 0) / MIX.distM); if (!(v >= 0.03)) return;
    if (!F || t < (this.broken?.[name] ?? -1)) { if (t - (this.last[name] ?? -9) < 0.04) return; this.last[name] = t; (this.syn ||= new Synth(this.c, this.sOut)).play(name, t, v, o.rate ?? 1); return; }
    const hit = this.groove?.ready && this.groove.hits.has(name);
    if (hit && ON_BEAT[name]) { const [inst, m] = ON_BEAT[name]; this.note(inst, m === null ? null : m + Math.round(12 * Math.log2(o.rate ?? 1)), Math.min(1.2, v), t, 0.5, this.sOut); return; }
    const [pack, vary, cap, gap, duck, pri, clips] = F;
    if (t - (this.last[name] ?? -9) < gap) return;
    this.last[name] = t;
    if (name === 'chuckle') v = Math.min(1.4, v * 1.8);
    this.voices = this.voices.filter(q => q.end > t);
    const same = this.voices.filter(q => q.name === name);
    if (same.length >= cap) this.kill(same[0], t);
    else if (this.voices.length >= this.maxVoices) {
      const low = this.voices.reduce((a, q) => (q.pri < a.pri || (q.pri === a.pri && q.v < a.v) ? q : a));
      if (low.pri > pri) return; this.kill(low, t);
    }
    // the same sound over and over eases back a little
    const R = (this.rep ||= {})[name] ||= { n: 0, t: -9 }; R.n = t - R.t < 0.6 ? Math.min(8, R.n + 1) : Math.max(0, R.n - 2); R.t = t;
    if (vary) v *= (1 - R.n * 0.035) * (0.92 + Math.random() * 0.16);
    const rate = clamp((o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * vary), 0.25, 4);
    let e = this.clip(pack, clips[this.pick(name, clips.length)]);
    if (!e.buf) { const alt = clips.map(r => this.clips.get(pack + r[0])).find(q => q?.buf); if (alt) e = alt; }
    const voice = { name, pri, v, end: t + 1 }; this.voices.push(voice);
    const go = () => {
      if (voice.dead || !e.buf) { voice.end = 0; if (e.bad && !this.offline) (this.broken ||= {})[name] = t + 10; return; }
      const at = this.offline ? t : Math.max(t, this.c.currentTime);
      if (at - t > (pri >= 2 ? 1 : MIX.lateS) + (CROWD.has(name) ? 0.5 : 0)) { voice.end = 0; return; }
      const s = this.c.createBufferSource(); s.buffer = e.buf; s.playbackRate.value = rate;
      voice.g = this.out(this.sOut, Math.min(v, 2), o.pan, o.dist || 0); voice.s = s; s.connect(voice.g); s.start(at, e.skip);
      voice.end = at + e.buf.duration / rate;
      if (hit && voice.end - at > MIX.hitS) { voice.end = at + MIX.hitS; voice.g.gain.setTargetAtTime(0, at + MIX.hitS * 0.6, MIX.hitS / 8); s.stop(voice.end); }
      else if (duck) this.duck(duck * Math.min(1, v), at, Math.min(1.5, e.buf.duration * 0.5));
    };
    if (e.buf) go(); else e.p.then(go);
  }
  kill(q, t) {
    q.dead = true; q.end = 0; this.voices = this.voices.filter(x => x !== q);
    if (q.s) { q.g.gain.setTargetAtTime(0, t, 0.015); try { q.s.stop(t + 0.08); } catch { /* done */ } }
  }
  duck(k, t, hold) {
    const g = this.mDuck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - k * 0.6, t, 0.03); g.setTargetAtTime(1, t + hold, MIX.duckS / 2);
  }

  // A held sound, e.g. an engine. Returns { set(vol, rate), stop() }.
  loop(name, o = {}) {
    const key = LOOP_BANK[name] ? name : ALIAS[name] || null;
    const H = { vol: o.vol ?? 1, rate: o.rate ?? 1, dead: false };
    const api = { set: (v, r) => { if (v !== undefined) H.vol = v; if (r !== undefined) H.rate = r; apply(0.08); }, stop: (f = 0.25) => { if (H.dead) return; if (!(f > 0)) f = 0.25; H.dead = true; this.held.delete(api); if (H.s) { const t = this.now(); H.g.gain.cancelScheduledValues(t); H.g.gain.setTargetAtTime(0, t, f / 3); try { H.s.stop(t + f * 1.5); } catch { /* done */ } } } };
    const apply = k => { if (!H.s || H.dead) return; const t = this.now(); H.g.gain.setTargetAtTime(clamp(H.vol, 0, 2), t, k); H.s.playbackRate.setTargetAtTime(clamp(H.rate, 0.25, 4), t, k); };
    let ref, pack = 'loops';
    if (key) ref = LOOP_BANK[key]; else if (FX_BANK[name]) { pack = FX_BANK[name][0]; ref = FX_BANK[name][6][0]; } else return api;
    if (this.held.size >= MIX.loops && !this.offline) this.held.values().next().value.stop();
    this.held.add(api);
    const e = this.clip(pack, ref), t0 = this.now();
    const go = () => {
      if (H.dead || !e.buf) return; const t = this.offline ? t0 : this.c.currentTime;
      const s = H.s = this.c.createBufferSource(); s.buffer = e.buf; s.loop = true;
      if (key) { s.loopStart = LPAD; s.loopEnd = Math.min(e.buf.duration, LPAD + ref[2]); }
      s.playbackRate.value = clamp(H.rate, 0.25, 4); H.g = this.out(this.lOut, 0, o.pan, 0); s.connect(H.g);
      H.g.gain.setTargetAtTime(clamp(H.vol, 0, 2), t, 0.05); s.start(t, key ? LPAD + (this.offline ? 0 : Math.random() * ref[2] * 0.5) : 0);
    };
    if (e.buf) go(); else e.p.then(go);
    return api;
  }

  // ------------------------------------------------------------ score
  // o: { fade, now } — `now` cuts straight in or out and picks up where the cue was cut.
  music(id, o = {}) {
    id = id || 'none';
    // a hard cut of the score mid-song silences the live band too
    if (this.groove && o.now) { this.groove.mute = id === 'none'; if (id === 'none') this.hushBand(this.groove, this.now()); }
    if (id === this.track && (this.cur || id === 'none' || this.wantM)) return;
    const t = this.now(), fade = o.fade ?? (o.now ? 0.05 : MIX.fadeS), prev = this.cur;
    if (prev) { this.left[prev.id] = { pos: this.posOf(prev, t), at: t, cut: !!o.now }; this.release(prev, t, fade); this.cur = null; }
    this.track = id; this.wantM = null;
    const M = MUSIC_BANK[id]; if (!M) return;
    const file = `music/${id}.mp3`, e = this.file(file), want = this.wantM = {};
    const L = this.left[id], pos = o.at ?? (L && (o.now || L.cut) && t - L.at < MIX.resumeS ? L.pos : 0);
    const go = () => {
      if (this.wantM !== want) return; this.wantM = null; if (!e.buf) return;
      const at = this.offline ? t : this.c.currentTime, g = this.c.createGain(), s = this.looper(e.buf, M.len, g, at, pos);
      g.connect(this.mBed); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + Math.max(0.01, o.now ? Math.min(fade, 0.05) : fade * 0.7));
      const C = this.cur = { id, M, file, g, s, t0: at - pos, hot: null, step: -1 };
      if (M.hot) { C.hotFile = `music/${id}-hot.mp3`; if (this.heat > 0.5 || !this.low || this.offline) this.layer(C); } else if (this.heat > 0.5 && DRIVE[id] && !this.offline) this.warmBand();
      this.base(C, at, 0.01); this.trim();
    };
    if (e.buf) go(); else e.p.then(go);
  }
  looper(buf, len, dest, at, pos) {
    const s = this.c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = PAD; s.loopEnd = Math.min(buf.duration, PAD + len);
    s.connect(dest); s.start(at, PAD + (((pos % len) + len) % len)); return s;
  }
  posOf(C, t) { return (((t - C.t0) % C.M.len) + C.M.len) % C.M.len; }
  layer(C) {
    if (C.hot || C.hotWait || !C.hotFile) return; C.hotWait = true; const e = this.file(C.hotFile), t0 = this.now();
    const go = () => {
      if (this.cur !== C || !e.buf) return; const at = (this.offline ? t0 : this.c.currentTime) + 0.05, g = this.c.createGain(); g.gain.value = 0; g.connect(C.g);
      C.hot = { g, s: this.looper(e.buf, C.M.len, g, at, this.posOf(C, at)) }; this.base(C, at, 0.3);
    };
    if (e.buf) go(); else e.p.then(go);
  }
  release(C, t, fade) {
    const f = Math.max(0.02, fade); C.g.gain.cancelScheduledValues(t); C.g.gain.setValueAtTime(this.offline ? 1 : C.g.gain.value, t); C.g.gain.linearRampToValueAtTime(0, t + f);
    for (const s of [C.s, C.hot?.s]) if (s) try { s.stop(t + f + 0.05); } catch { /* done */ }
  }
  base(C, t, k) { if (C.hot) C.hot.g.gain.setTargetAtTime(this.heatK() * MIX.hot, t, k); }
  heatK() { return clamp((this.heat - 0.4) / 0.5, 0, 1); }
  // 0..1, how heated the action is. Layers enter on the next bar.
  intensity(k) {
    this.heat = clamp(+k || 0, 0, 1); const C = this.cur; if (!C) return;
    if (this.heat > 0.5) { this.layer(C); if (!C.M.hot && DRIVE[C.id] && !this.offline) this.warmBand(); }
    const t = this.now(), bar = C.M.bar, wait = this.heat > 0.5 ? Math.min(1, bar - ((t - C.t0) % bar)) : 0;
    if (C.hot) { C.hot.g.gain.cancelScheduledValues(t); this.base(C, t + wait, this.heat > 0.5 ? MIX.heatS / 3 : MIX.heatS); }
  }

  ambience(id, o = {}) {
    id = id || 'none'; if (id === this.amb && (this.ambCur || id === 'none' || this.wantA)) return;
    const t = this.now(), fade = o.fade ?? MIX.ambFadeS;
    if (this.ambCur) { this.release(this.ambCur, t, fade); this.ambCur = null; }
    this.amb = id; this.wantA = null; const len = AMB_BANK[id]; if (!len) return;
    const file = `amb/${id}.mp3`, e = this.file(file), want = this.wantA = {};
    const go = () => {
      if (this.wantA !== want) return; this.wantA = null; if (!e.buf) return;
      const at = this.offline ? t : this.c.currentTime, g = this.c.createGain(); g.connect(this.aOut);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + fade);
      this.ambCur = { file, g, s: this.looper(e.buf, len, g, at, this.offline ? 0 : Math.random() * len) }; this.trim();
    };
    if (e.buf) go(); else e.p.then(go);
  }

  // ------------------------------------------------------------ the live band
  note(inst, m, vel, at, dur, dest) {
    const B = BAND_BANK[inst]; if (!B) return;
    let ref = B, rate = 1;
    if (m !== null) { let best = B[0]; for (const q of B) if (Math.abs(q[0] - m) < Math.abs(best[0] - m)) best = q; ref = best[1]; rate = 2 ** ((m - best[0]) / 12); }
    const e = this.clip('band', ref); if (!e.buf) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = e.buf; s.playbackRate.value = rate; g.gain.setValueAtTime(vel, at); s.connect(g); g.connect(dest); s.start(at, e.skip);
    if (m !== null && dur) { const end = at + dur; g.gain.setValueAtTime(vel, end); g.gain.linearRampToValueAtTime(0, end + 0.08); s.stop(end + 0.1); return { g, end }; }
  }
  startGroove(s) {
    const G = GROOVES[s.groove]; if (!G) return;
    this.stopGroove();
    const g = this.c.createGain(); g.connect(this.bandOut);
    const Q = this.groove = { s, G, g, i: 0, ready: false, mute: false, live: [] };
    Q.hits = new Set([].concat(s.o?.sfx || [], s.o?.notes || []));
    this.warmBand().then(ok => { if (this.groove === Q && ok.some(Boolean)) { Q.ready = true; s.backing = true; this.mBed.gain.cancelScheduledValues(this.c.currentTime); this.mBed.gain.setTargetAtTime(0.12, this.c.currentTime, 0.2); } });
  }
  stopGroove() {
    const Q = this.groove; if (!Q) return; this.groove = null; const t = this.c.currentTime;
    Q.s.backing = false; Q.g.gain.cancelScheduledValues(t); Q.g.gain.setTargetAtTime(0, t, 0.15); setTimeout(() => Q.g.disconnect(), 1200)?.unref?.();
    this.mBed.gain.cancelScheduledValues(t); this.mBed.gain.setTargetAtTime(1, t, 0.4);
  }
  hushBand(Q, t) { for (const n of Q.live) if (n.end > t) { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, 0.02); } Q.live = []; }
  bandStep(Q, i, at, st) {
    const G = Q.G, when = at + swingOf(i, G.swing) * st * 4;
    grooveStep(G, i, (inst, m, v, len) => { const n = this.note(inst, m, v, when, len * st, Q.g); if (n && m !== null && len > 3) Q.live.push(n); });
  }
  bandEnd(Q, at) {
    const G = Q.G, [r, iv] = G.chords[0], inst = G.parts.some(p => p[0] === 'church') ? 'church' : G.soft ? 'pizz' : 'piano';
    for (const n of iv) this.note(inst, r + 12 + n, 0.35, at, 0.8, Q.g);
    if (!G.soft && (G.drums.kick || G.drums.tom)) { this.note('kick', null, 0.6, at, 0, Q.g); this.note('crash', null, 0.35, at, 0, Q.g); }
  }
  runGroove() {
    const Q = this.groove, s = Q.s; if (!Q.ready) return;
    const st = s.beat / 4, t = this.c.currentTime, lead = clamp(this.c.outputLatency || this.c.baseLatency || 0, 0, 0.08), zero = t - (s.t - s.t0) - lead;
    // follow the game clock loosely so frame jitter never reaches the beat
    if (Q.zero === undefined || Math.abs(zero - Q.zero) > 0.08) Q.zero = zero; else Q.zero += (zero - Q.zero) * 0.05;
    const end = s.end - s.t0 - 0.9 + 0.01;
    while (Q.i * st < s.t - s.t0 - 0.05) Q.i++;
    Q.live = Q.live.filter(n => n.end > t);
    for (; Q.zero + Q.i * st < t + 0.15; Q.i++) {
      const b = Q.i * st, at = Math.max(t, Q.zero + b);
      if (b > end) { if (!Q.fin && Q.i % 4 === 0) { Q.fin = true; if (!Q.mute) this.bandEnd(Q, at); } if (Q.fin) break; continue; }
      if (Q.mute) continue;
      // the band freezes with the player
      if (s.notes?.some(n => n.rest && s.t0 + b >= n.t - 0.01 && s.t0 + b < n.t + Math.max(n.hold, s.spb) - 0.01)) { this.hushBand(Q, at); continue; }
      this.bandStep(Q, Q.i, at, st);
    }
  }
  runDrive(C) {
    const P = DRIVE[C.id], k = this.heatK(); if (!P || C.M.hot || k <= 0 || this.groove || !this.bandP) return;
    const per = Math.round(C.M.bar * C.M.bpm / 60) * 4, st = C.M.bar / per, t = this.c.currentTime;
    let i = Math.max(C.step + 1, Math.ceil((t - C.t0) / st));
    for (; C.t0 + i * st < t + 0.12; i++) { const at = C.t0 + i * st + swingOf(i, P.swing) * st * 4; C.step = i; driveStep(P, i, (d, m, v) => this.note(d, null, v * k * MIX.drive, at, 0, C.g), per); }
  }

  // ------------------------------------------------------------ following the game
  // Every simulation event, for anything the soundscape wants to follow.
  event(e, g) {
    switch (e.type) {
      case 'play':
        if (e.on) { const s = g?.activity?.s; if (s?.kind === 'rhythm' && s.groove && !g.quick) this.startGroove(s); for (const n of NEEDS[e.id] || []) this.warm(n, 2); }
        else this.stopGroove();
        break;
      case 'scene': this.stopGroove(); this.intensity(0.3); this.mBed.gain.cancelScheduledValues(this.c.currentTime); this.mBed.gain.setTargetAtTime(1, this.c.currentTime, 0.2); break;
      case 'done': this.stopGroove(); this.intensity(0.3); break;
      case 'fail': this.stopGroove(); this.mBed.gain.cancelScheduledValues(this.c.currentTime); this.mBed.gain.setTargetAtTime(0.3, this.c.currentTime, 0.05); this.mBed.gain.setTargetAtTime(1, this.c.currentTime + 1.6, 0.4); break;
      case 'said': {
        // a polite titter when a line lands well and the script asked for nothing bigger
        const l = e.line, L = l?.L;
        if (l?.rating === 'good' && L && !L.laugh && !L.sting && !L.aww && !L.gasp && !l.cutShort && ON.laugh && !g?.quick && !g?.skipping) this.sfx('chuckle', { vol: 0.35 });
        break;
      }
    }
  }
  update(dt, g) {
    if (this.paused) return;
    const s = g?.activity?.s;
    if (!this.groove && s?.kind === 'rhythm' && s.groove && !g.quick && !g.failed && s.t < s.end - 1 && GROOVES[s.groove]) this.startGroove(s);
    if (this.groove) { if (!g || g.activity?.s !== this.groove.s) this.stopGroove(); else if (!g.cutscene) this.runGroove(); else { this.hushBand(this.groove, this.c.currentTime); this.groove.zero = undefined; } }
    if (this.cur && g) this.runDrive(this.cur);
    // core's mashing game is silent unless given a sound
    if (s && g.activity.def?.id === 'pump' && !s.o?.sfx && !/sfx/.test(String(s.o?.onPress || '')) && s.n > (this.pumped?.s === s ? this.pumped.n : 0)) { this.pumped = { s, n: s.n }; this.sfx('thump', { vol: 0.4, rate: 0.9 + s.k * 0.5 }); }
    if (!g && this.heat !== 0.3) this.intensity(0.3);
  }
  pause(on) {
    this.paused = !!on; const t = this.c.currentTime;
    this.mOut.gain.setTargetAtTime(MIX.music * (on ? MIX.pauseK : 1), t, 0.1); this.aOut.gain.setTargetAtTime(on ? 0 : MIX.amb, t, 0.1); this.lOut.gain.setTargetAtTime(on ? 0 : MIX.loop, t, 0.05);
    if (this.groove) { this.groove.zero = undefined; if (on) this.hushBand(this.groove, t); }
  }
  stop() { this.stopGroove(); for (const h of [...this.held]) h.stop(); this.music('none'); this.ambience('none'); }
}
const NEEDS = {
  fly: ['laser', 'explode', 'coin', 'boost'], shoot: ['laser', 'ricochet', 'punch'], brawl: ['punch', 'slap', 'bonk'], duel: ['saberSwing', 'clash', 'saberOn', 'zap'], dodge: ['zap', 'explode'], aim: ['laser', 'laserBig', 'explode'],
  rhythm: ['snare', 'cymbal', 'tap', 'tapHi', 'dink', 'dinkLo', 'bleep', 'sweep', 'creep', 'stomp', 'clap'], run: ['coin', 'bonk'], focus: ['shimmer', 'fizzle', 'magic'],
};

// Render a cue sheet offline for trailers. Resolves to a stereo AudioBuffer.
// Cues: { t, sfx, vol, rate, pan } | { t, music, fade, at } | { t, amb } | { t, loop, id, vol, rate, stop } | { t, heat } | { t, groove, bpm, dur }
export async function renderOffline(cues, secs, rate = 48000) {
  const O = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext, c = new O(2, Math.ceil(secs * rate), rate);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
  const bus = v => { const g = c.createGain(); g.gain.value = v; g.connect(comp); return g; };
  const S = new Sound(c, { music: bus(0.56), amb: bus(0.64), sfx: bus(0.8) }, { offline: true });
  const list = [...cues].filter(q => q && q.t < secs).sort((a, b) => a.t - b.t), jobs = [];
  for (const q of list) {
    if (q.sfx) { jobs.push(S.warm(q.sfx)); if (q.sfx === 'laugh') jobs.push(S.warm('chuckle')); }
    if (q.music && MUSIC_BANK[q.music]) { jobs.push(S.file(`music/${q.music}.mp3`).p); if (MUSIC_BANK[q.music].hot) jobs.push(S.file(`music/${q.music}-hot.mp3`).p); }
    if (q.amb && AMB_BANK[q.amb]) jobs.push(S.file(`amb/${q.amb}.mp3`).p);
    if (q.loop) { const k = LOOP_BANK[q.loop] ? q.loop : ALIAS[q.loop]; if (k) jobs.push(S.clip('loops', LOOP_BANK[k]).p); else if (FX_BANK[q.loop]) jobs.push(S.warm(q.loop, 1)); }
    if (q.groove || (q.heat !== undefined && list.some(m => DRIVE[m.music]))) jobs.push(S.warmBand());
  }
  await Promise.all(jobs);
  const loops = new Map();
  // live percussion under cues without a second stem
  const drive = to => {
    const C = S.cur, P = C && !C.M.hot && DRIVE[C.id], k = S.heatK(); if (!P || k <= 0) return;
    const per = Math.round(C.M.bar * C.M.bpm / 60) * 4, st = C.M.bar / per;
    for (let i = Math.max(C.step + 1, Math.ceil((S.clock - C.t0) / st)); C.t0 + i * st < to; i++) { C.step = i; const at = C.t0 + i * st + swingOf(i, P.swing) * st * 4; driveStep(P, i, (d, m, v) => S.note(d, null, v * k * MIX.drive, at, 0, C.g), per); }
  };
  for (const q of list) {
    drive(Math.max(0, q.t || 0));
    S.clock = Math.max(0, q.t || 0);
    if (q.sfx) S.sfx(q.sfx, q);
    else if (q.music) S.music(q.music, { fade: q.fade ?? (S.clock === 0 ? 0.02 : 0.6), at: q.at, now: q.now });
    else if (q.amb) S.ambience(q.amb, { fade: S.clock === 0 ? 0.05 : 0.8 });
    else if (q.heat !== undefined) S.intensity(q.heat);
    else if (q.groove && GROOVES[q.groove]) {
      const g = c.createGain(); g.gain.value = q.vol ?? 1; g.connect(S.bandOut); const Q = { G: GROOVES[q.groove], g, live: [] }, st = 15 / (q.bpm || 110), end = Math.min(secs, S.clock + (q.dur || secs));
      S.mBed.gain.setTargetAtTime(0.12, S.clock, 0.1); S.mBed.gain.setTargetAtTime(1, end, 0.3);
      for (let i = 0; S.clock + i * st < end; i++) S.bandStep(Q, i, S.clock + i * st, st);
      if (end < secs) S.bandEnd(Q, end);
    }
    else if (q.loop) { const k = q.id ?? q.loop, h = loops.get(k); if (q.stop) { h?.stop(); loops.delete(k); } else if (h) h.set(q.vol, q.rate); else loops.set(k, S.loop(q.loop, q)); }
  }
  drive(secs);
  return c.startRendering();
}
