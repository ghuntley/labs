// Recorded performances. Each chapter has one pack of short MP3 clips,
// fetched when the chapter opens and decoded a line at a time.
import { clipId, plain, parsePack } from '../core/voice.js';
import { T } from '../core/tuning.js';
import { voiceOf } from '../story/cast.js';
import { assetUrl } from './gfx/assets.js';

export class Voices {
  constructor(sound, prefs) {
    this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.use = []; this.cache = new Map();
    this.cur = null; this.tok = 0; this.held = false; this.played = 0; this.off = false; this.room = 'dry';
  }
  get ctx() { return this.sound.syn?.c; }
  get wanted() { return !this.off && !this.prefs.muted && this.prefs.voice > 0; }
  get on() { return !!this.ctx && this.wanted && this.ctx.state !== 'closed'; }
  get speaking() { return !!this.cur && !this.cur.done(); }

  fetch(name) {
    if (!this.packs.has(name)) {
      const p = fetch(assetUrl(`voice/${name}.bin`)).then(r => { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
        .then(b => (p.ready = parsePack(b))).catch(e => { console.warn('voice pack', e); if (this.packs.get(name) === p) this.packs.delete(name); return null; });
      this.packs.set(name, p);
    }
    return this.packs.get(name);
  }
  // Make these packs current and release the rest. Never holds play up for long.
  open(...names) {
    this.stop(); this.use = names; this.cache.clear();
    for (const k of this.packs.keys()) if (!names.includes(k)) this.packs.delete(k);
    if (!this.wanted) return Promise.resolve();
    const all = Promise.all(names.map(n => this.fetch(n)));
    return this.sound.cues ? all : Promise.race([all, new Promise(r => setTimeout(r, T.voiceLoadWaitSec * 1000))]);
  }
  find(who, text) {
    if (!who || !text) return null;
    const id = clipId(voiceOf(who), plain(text));
    for (const n of this.use) { const p = this.packs.get(n)?.ready; if (p?.index[id]) return { id, p, e: p.index[id] }; }
    return null;
  }
  // Seconds of recorded speech for a line, or 0 when it will not be heard.
  length(who, text) { const c = this.on || this.sound.cues ? this.find(who, text) : null; return c ? c.e[2] / 1000 : 0; }

  decode(c) {
    let d = this.cache.get(c.id);
    if (!d) {
      const bytes = c.p.buf.slice(c.p.base + c.e[0], c.p.base + c.e[0] + c.e[1]);
      d = new Promise((res, rej) => { const r = this.ctx.decodeAudioData(bytes, res, rej); r?.catch?.(rej); }).then(buf => ({ buf, env: envelope(buf) }));
      d.catch(() => this.cache.delete(c.id));
      this.cache.set(c.id, d);
      if (this.cache.size > 16) this.cache.delete(this.cache.keys().next().value);
    }
    return d;
  }

  // Speak one or more [who, text, fx] in turn. Returns a handle, or null when nothing will sound.
  say(who, text, fx) { return this.queue([[who, text, fx]]); }
  queue(list) {
    this.stop();
    const clips = list.map(([w, t, fx]) => ({ c: this.find(w, t), fx: fx || this.room, w })).filter(x => x.c);
    if (!clips.length) return null;
    let at = 0;
    const parts = clips.map(x => { const p = { at, dur: x.c.e[2] / 1000, who: x.w, fx: x.fx }; at += p.dur + T.voiceGapSec; return p; });
    const dur = at - T.voiceGapSec;
    if (this.sound.cues) {
      const snd = this.sound, t0 = snd.clock, h = { dur, parts, cues: [] };
      parts.forEach((p, i) => { const c = { t: +(t0 + p.at).toFixed(3), voice: clips[i].c.id, fx: p.fx }; h.cues.push(c); snd.cues.push(c); });
      h.time = () => snd.clock - t0; h.done = () => !!h.over || h.time() >= dur;
      h.part = () => parts.findLast(p => h.time() >= p.at) || parts[0];
      h.elapsed = () => h.time() - h.part().at;
      h.level = () => { const p = h.part(), e = h.elapsed(); if (e > p.dur) return 0; const env = snd.envs?.[h.cues[parts.indexOf(p)].voice]; return env ? env[Math.floor(e * 50)] || 0 : 0.6 + 0.3 * Math.sin(e * 17); };
      this.cur = h; return h;
    }
    if (!this.on) return null;
    const tok = ++this.tok, ctx = this.ctx;
    const h = { dur, parts, i: -1, over: false, off: 0, age: 0 };
    h.elapsed = () => (h.i < 0 ? 0 : h.src ? ctx.currentTime - h.t0 : h.off);
    h.time = () => (parts[h.i] ? parts[h.i].at + h.elapsed() : 0);
    h.done = () => h.over;
    h.part = () => parts[h.i];
    h.level = () => { const p = parts[h.i]; if (!p?.env || !h.src) return 0; return p.env[Math.floor(h.elapsed() * 50)] || 0; };
    h.next = i => {
      if (tok !== this.tok) return;
      if (i >= clips.length) { this.finish(h); return; }
      h.loading = true;
      this.decode(clips[i].c).then(d => {
        if (tok !== this.tok) return;
        Object.assign(parts[i], d, { dur: d.buf.duration }); h.i = i; h.off = 0; h.loading = false;
        if (!this.held) this.start(h);
      }, () => h.next(i + 1));
    };
    this.cur = h;
    for (const x of clips) this.decode(x.c).catch(() => {});
    h.next(0);
    return h;
  }
  // A view of one speaker's share of a queue, for lip sync.
  static lips(h, who) {
    if (!h) return null;
    const mine = () => { const p = h.part(); return p && p.who === who ? p : null; };
    return { get dur() { return mine()?.dur || 1; }, time: () => (mine() ? h.elapsed() : 0), level: () => (mine() ? h.level() : 0), done: h.done };
  }
  start(h) {
    const ctx = this.ctx, p = h.parts[h.i], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = p.buf; src.connect(g); g.connect(this.bus(p.fx));
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.015);
    h.src = src; h.g = g; h.t0 = ctx.currentTime - h.off;
    if (!h.off) { this.played++; document.body.dataset.voiced = this.played; }
    src.onended = () => {
      if (h.src !== src) return; h.src = null; h.off = p.dur; g.disconnect();
      if (h.i + 1 >= h.parts.length) { this.finish(h); return; }
      h.gap = true; h.timer = setTimeout(() => { if (h.gap) { h.gap = false; h.next(h.i + 1); } }, T.voiceGapSec * 1000);
    };
    src.start(0, Math.min(h.off, p.buf.duration));
    this.sound.duck(true);
  }
  cut(h) {
    if (!h?.src) return;
    const { src, g } = h, t = this.ctx.currentTime; h.off = t - h.t0; h.src = null;
    g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.06);
    src.onended = () => g.disconnect(); src.stop(t + 0.08);
  }
  finish(h) { h.over = true; if (this.cur === h) { this.cur = null; this.sound.duck(false); } }
  stop() {
    this.tok++; const h = this.cur; if (!h) return;
    if (h.cues && !h.done()) for (const c of h.cues) c.end = +this.sound.clock.toFixed(3);
    clearTimeout(h.timer); this.cut(h); this.finish(h);
  }
  hold(on) {
    if (this.held === on) return; this.held = on; const h = this.cur; if (!h || !h.next) return;
    if (on) { this.cut(h); clearTimeout(h.timer); this.sound.duck(false); }
    else if (h.gap) { h.gap = false; h.next(h.i + 1); }
    else if (!h.loading && !h.src) this.start(h);
  }
  // A context the browser never unlocked must not stall the story.
  update(dt) {
    const h = this.cur; if (!h || !h.next || this.held) return;
    h.age += dt;
    if (h.age > h.dur + 4 || h.age > 1.5 && this.ctx.state !== 'running') this.stop();
  }

  bus(fx) {
    const s = this.sound.syn, ctx = s.c;
    if (this.owner !== s) {
      this.owner = s;
      this.out = ctx.createGain(); this.out.connect(s.out);
      this.buses = voiceBuses(ctx, this.out, s.verb.buffer);
      this.apply();
    }
    return this.buses[fx] || this.buses.dry;
  }
  apply() {
    if (this.out) this.out.gain.value = 1.1 * this.prefs.voice;
    if (!(this.prefs.voice > 0) || this.prefs.muted) this.stop();
    else if (this.wanted) for (const n of this.use) this.fetch(n);
  }
}

// The acoustics each set lends to the voices in it.
const ROOMS = { car: 'cabin', car_day: 'cabin', elevator: 'cabin', lobby: 'large', museum: 'large', opera: 'large', stairwell: 'large', hall: 'large', rosen: 'large',
  roof: 'open', roof_night: 'open', menagerie: 'open', tenderloin: 'open', waste: 'open', hill: 'open', garden: 'open', street: 'open', street2: 'open', checkpoint: 'open', tomb: 'large' };
export const roomFor = set => ROOMS[set] || 'room';

// A small room: a few early reflections and a short, dark tail.
function roomTone(ctx, sec, taps) {
  const sr = ctx.sampleRate, len = Math.floor(sr * sec), b = ctx.createBuffer(2, len, sr); let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let l = 0;
    for (let i = Math.floor(sr * 0.008); i < len; i++) { l += (r() - l) * 0.3; d[i] = l * Math.exp(-6.9 * i / len); }
    taps.forEach((t, k) => { const i = Math.floor(sr * t * (ch ? 1.13 : 1)); if (i < len) d[i] += 1.2 / (k + 1); });
  }
  return b;
}

// Treatments for rooms, thoughts, vidphones, television and visions. Shared with the trailer mix.
export function voiceBuses(ctx, out, ir) {
  const space = (buf, k) => { const c = ctx.createConvolver(), g = ctx.createGain(); c.buffer = buf; g.gain.value = k; c.connect(g); g.connect(out); return c; };
  const small = space(roomTone(ctx, 0.45, [0.011, 0.017, 0.023, 0.031]), 1), big = space(roomTone(ctx, 1.3, [0.019, 0.034, 0.052, 0.071]), 1);
  const verb = ctx.createConvolver(), vg = ctx.createGain(); verb.buffer = ir; vg.gain.value = 0.6; verb.connect(vg); vg.connect(out);
  const filt = (type, f, q = 0.7, gain = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; };
  const wire = (nodes, k, send, to = verb) => {
    const g = ctx.createGain(); g.gain.value = k;
    [...nodes, g].reduce((a, b) => (a.connect(b), b)); g.connect(out);
    if (send) { const v = ctx.createGain(); v.gain.value = send; g.connect(v); v.connect(to); }
    return nodes[0] || g;
  };
  return {
    dry: wire([], 1, 0.04),
    room: wire([], 1, 0.4, small),
    large: wire([filt('highpass', 90)], 1, 0.35, big),
    cabin: wire([filt('lowshelf', 180, 0.7, 2), filt('highshelf', 6000, 0.7, -2)], 0.95, 0.25, small),
    open: wire([filt('highpass', 100)], 1, 0.1, big),
    think: wire([filt('lowshelf', 220, 0.7, 3), filt('highshelf', 5000, 0.7, -4)], 0.85, 0.12),
    phone: wire([filt('highpass', 300, 0.9), filt('lowpass', 3800, 0.9), filt('peaking', 1500, 1, 4)], 1.1, 0),
    tv: wire([filt('highpass', 240, 0.8), filt('lowpass', 4500, 0.8), filt('peaking', 1200, 1, 3)], 0.95, 0.12),
    far: wire([filt('lowpass', 1400, 0.7), filt('highpass', 120)], 1, 0.25),
    spirit: wire([filt('lowshelf', 200, 0.7, 2)], 0.95, 0.6),
    hall: wire([filt('highpass', 140)], 0.9, 0.5),
  };
}

export function envelope(buf) {
  const d = buf.getChannelData(0), n = Math.floor(buf.sampleRate / 50), out = new Float32Array(Math.ceil(d.length / n));
  let peak = 1e-4;
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = i * n; j < Math.min(d.length, (i + 1) * n); j += 2) s += d[j] * d[j]; out[i] = Math.sqrt(s / (n / 2)); peak = Math.max(peak, out[i]); }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, (out[i] / peak) ** 0.7 * 1.2);
  return out;
}
