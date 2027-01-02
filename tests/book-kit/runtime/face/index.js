// Facial performance. Stub: the API is in place, the full performer follows.
import { SHAPES, MOODS } from '../core/rig.js';
import { clamp, damp } from '../core/util.js';
import { T, TIERS } from './tuning.js';
import { EXPRESSIONS, ECHO } from './expressions.js';
import { TrackPack, segAt, isVowel, PHONES } from './track.js';

export { T as tuning, EXPRESSIONS, ECHO, TrackPack };

export function expand(w) {
  const o = {};
  for (const [k, v] of Object.entries(w)) {
    if (SHAPES.includes(k + 'L')) { o[k + 'L'] = v; o[k + 'R'] = v; } else o[k] = v;
  }
  return o;
}

class Performer {
  constructor(svc, figure, opts = {}) {
    this.svc = svc; this.figure = figure; this.opts = opts;
    figure.face ||= {}; figure.gaze ||= { yaw: 0, pitch: 0 }; figure.intent ||= {};
    this.line = null; this.heard = null; this.expr = 'neutral'; this.k = 0; this.cur = {};
    this.state = { line: null, t: 0, speaking: false, listening: false, expr: 'neutral', k: 0, open: 0 };
    this.off = figure.on?.('face', dt => this.update(dt));
    figure.performer = this;
  }
  say(id, o = {}) { this.line = { id, tr: this.svc.track(id), t: o.t || 0, o }; const e = o.mood || this.line.tr?.expr; if (e) this.setMood(e, o.k ?? this.line.tr?.k ?? 0.7); return this; }
  sync(id, t, o) { if (id == null) return this.stop(); if (this.line?.id !== id) this.say(id, { ...o, t }); this.line.t = t; this.line.ext = true; return this; }
  seek(t) { if (this.line) this.line.t = t; return this; }
  listen(id, o = {}) { this.heard = id == null ? null : { id, tr: this.svc.track(id), t: o.t || 0, o }; const e = ECHO[this.heard?.tr?.expr]; if (e) this.setMood(e, this.heard.tr.k * 0.5); return this; }
  setMood(m, k = 0.7) { this.expr = EXPRESSIONS[m] ? m : 'neutral'; this.k = clamp(k); return this; }
  lookAt(v) { this.target = v; if (v?.isVector3 || v == null) this.figure.look = v; return this; }
  stop() { this.line = null; return this; }
  pause(on = true) { this.paused = on; return this; }
  react() { return this; } blink() { return this; } think() { return this; } layer() { return this; } pose(w) { this.fixed = w; return this; }
  on() { return () => {}; } reset() { return this; }
  update(dt) {
    const f = this.figure, L = this.line, E = EXPRESSIONS[this.expr];
    if (L && !L.ext && !this.paused) L.t += dt;
    const tgt = {}; for (const [k, v] of Object.entries(expand(E.w))) tgt[k] = v * this.k;
    let open = 0;
    if (L?.tr) { const i = segAt(L.tr, L.t + T.lipLeadSec); if (i >= 0 && L.t < L.tr.dur) { const c = L.tr.cls[i]; open = c === 0 ? 0 : (isVowel(c) ? 0.4 : 0.12) * (0.4 + 0.6 * L.tr.amp[i]); if (['P', 'B', 'M'].includes(PHONES[c])) open = 0; } }
    tgt.jawOpen = Math.max(tgt.jawOpen || 0, open);
    for (const k of new Set([...Object.keys(tgt), ...Object.keys(this.cur)])) { this.cur[k] = damp(this.cur[k] || 0, tgt[k] || 0, k === 'jawOpen' ? 25 : 6, dt); f.face[k] = this.cur[k]; }
    if (this.fixed) Object.assign(f.face, this.fixed);
    Object.assign(f.intent, { mood: MOODS.includes(E.mood) ? E.mood : 'neutral', moodK: this.k, expr: this.expr, energy: open, speaking: !!L, listening: !!this.heard, beat: 0, beatId: 0, gesture: null });
    Object.assign(this.state, { line: L?.id ?? null, t: L?.t || 0, speaking: !!L, listening: !!this.heard, expr: this.expr, k: this.k, open });
  }
  dispose() { this.off?.(); this.svc.performers.delete(this); }
}

export async function install(engine, o = {}) {
  const svc = {
    packs: new Map(), performers: new Set(), tuning: T, tier: TIERS[engine?.q?.name] || TIERS.high,
    async load(paths) { for (const p of [].concat(paths)) svc.packs.set(p, new TrackPack(await engine.assets.pack(p))); return svc; },
    add(name, pack) { svc.packs.set(name, pack instanceof TrackPack ? pack : new TrackPack(pack)); return svc; },
    unload(p) { svc.packs.delete(p); },
    trim(keep = () => false) { for (const p of [...svc.packs.keys()]) if (!keep(p)) svc.packs.delete(p); },
    track(id) { for (const p of svc.packs.values()) { const t = p.get(id); if (t) return t; } return null; },
    has(id) { for (const p of svc.packs.values()) if (p.has(id)) return true; return false; },
    info(id) { const t = svc.track(id); return t && { id: t.id, dur: t.dur, expr: t.expr, mood: EXPRESSIONS[t.expr]?.mood || 'neutral', k: t.k, arousal: t.arousal, valence: t.valence, flags: t.flags }; },
    performer(figure, opts) { const p = new Performer(svc, figure, opts); svc.performers.add(p); return p; },
    conversation() { return { add() {}, remove() {}, say() {}, sync() {}, stop() {} }; },
    expressions: () => Object.keys(EXPRESSIONS),
    setTier(q) { svc.tier = TIERS[q?.name || q] || TIERS.high; },
    stats: () => ({ performers: svc.performers.size, packs: svc.packs.size }),
    dispose() { for (const p of [...svc.performers]) p.dispose(); svc.packs.clear(); },
  };
  if (engine) { engine.services.face = svc; engine.add(svc); }
  if (o.packs) await svc.load(o.packs);
  return svc;
}
