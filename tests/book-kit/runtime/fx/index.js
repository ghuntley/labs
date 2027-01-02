// fx: visual effects. See README.md.
import * as THREE from '../three.js';
import { CATALOG, resolve, resolveWeather } from './catalog.js';
import { TUNE, TIER } from './tuning.js';
import { vec, rgb, anchor, objectOf } from './util.js';
import { rng } from '../core/util.js';

export { CATALOG, TUNE };

class Handle {
  constructor(fx, name, info, o) {
    this.fx = fx; this.name = name; this.info = info; this.o = { ...o };
    this.pos = vec(o.pos); this.dir = vec(o.dir || o.normal || [0, 1, 0]).normalize();
    this.age = 0; this.dur = o.dur ?? info.dur; this.alive = true; this.stopping = false;
    this.follow = o.follow ? anchor(o.follow) : null; this.target = o.to ? anchor(o.to) : null;
    this.done = new Promise(r => (this._done = r));
  }
  set(o) { Object.assign(this.o, o); if (o.pos) vec(o.pos, this.pos); if (o.dir) vec(o.dir, this.dir).normalize(); if (o.to) this.target = anchor(o.to); return this; }
  stop() { this.kill(); return this; }
  kill() { if (!this.alive) return; this.alive = false; this.fx._drop(this); this._done(this); }
  seek(t) { this.age = t; return this; }
}

class FX {
  constructor(engine, o, backend) {
    this.engine = engine; this.o = o; this.backend = backend; this.time = 0;
    this.root = new THREE.Group(); this.root.name = 'fx'; (o.parent || engine.scene).add(this.root);
    this.live = []; this.custom = {}; this.skies = {}; this.random = rng(o.seed ?? 7);
    this.ground = () => 0; this.wind = null; this.lighting = null; this.buffers = {}; this.timeline = [];
    this.q = TIER[engine.q.name];
    if (o.ground != null) this.setGround(o.ground);
    if (o.depth || o.color) this.setSceneBuffers({ depth: o.depth, color: o.color });
    backend?.init?.(this);
  }
  async load() { return this; }
  trim() {}
  list(group) { return Object.values(CATALOG).filter(c => !group || c.group === group).map(c => c.name); }
  has(n) { return !!(this.custom[n] || resolve(n)); }
  info(n) { return this.custom[n]?.info || CATALOG[resolve(n)] || null; }
  define(name, recipe) { this.custom[name] = { recipe, info: { name, group: 'custom', kind: recipe.loop ? 'loop' : 'once', size: recipe.size || 1, dur: recipe.loop ? Infinity : recipe.dur || 1, loop: !!recipe.loop, params: [], desc: recipe.desc || '' } }; return this; }
  spawn(name, o = {}) {
    const info = this.info(name) || (console.warn(`fx: unknown effect ${name}`), CATALOG.flash);
    const h = new Handle(this, info.name, info, o); this.live.push(h); this.backend?.spawn?.(h); return h;
  }
  attach(name, obj, o = {}) {
    const root = objectOf(obj), at = (o.socket && root?.getObjectByName(o.socket)) || root || obj;
    const f = anchor(at), off = vec(o.offset);
    const h = this.spawn(name, { ...o, object: o.object || root });
    h.follow = out => (at.isObject3D ? at.localToWorld(out.copy(off)) : f(out).add(off));
    h.follow(h.pos); return h;
  }
  weather(kind, k = 1, o = {}) {
    if (!kind || kind === 'none' || kind === 'clear') { for (const h of Object.values(this.skies)) h.stop(); this.skies = {}; return null; }
    const n = resolveWeather(kind); if (!n) { console.warn(`fx: unknown weather ${kind}`); return null; }
    let h = this.skies[n];
    if (k <= 0) { h?.stop(); delete this.skies[n]; return null; }
    if (!h?.alive) h = this.skies[n] = this.spawn(n, { ...o, intensity: k }); else h.set({ ...o, intensity: k });
    return h;
  }
  mark(kind, o = {}) { return { kind, remove() {} }; }
  telegraph(o = {}) { return this.spawn('telegraph', o); }
  emit(o) {}
  burst(pos, o = {}) { return this.spawn('energy_burst', { ...o, pos }); }
  puff(pos, o = {}) { return this.spawn('dust_puff', { ...o, pos }); }
  flash(pos, color, intensity, range, life) { this.engine.flash(vec(pos), rgb(color), intensity * TUNE.lightGain * this.engine.comfort.flash, range, life); }
  screen() {}
  apply(obj, family, params = {}) { return { material: this.engine.material(family, params), set() {}, restore() {} }; }
  setGround(g) { this.ground = typeof g === 'function' ? g : g == null ? () => -Infinity : () => g; }
  setWind(w) { this.wind = w ? vec(w) : null; }
  setLighting(l) { this.lighting = l; }
  setSceneBuffers(b = {}) { this.buffers = b; this.backend?.setBuffers?.(b); }
  setDepth(depth, o = {}) { this.setSceneBuffers({ ...this.buffers, ...o, depth }); }
  schedule(t, name, o) { this.timeline.push({ t, name, o }); return this; }
  seek(t) { this.clear(true); for (const e of this.timeline) if (e.t <= t) this.spawn(e.name, e.o).seek(t - e.t); this.time = t; }
  clear(keepTimeline) { for (const h of [...this.live]) h.kill(); this.skies = {}; if (keepTimeline !== true) this.timeline = []; }
  _drop(h) { const i = this.live.indexOf(h); if (i >= 0) this.live.splice(i, 1); this.backend?.drop?.(h); }
  update(dt) {
    this.time += dt;
    for (const h of [...this.live]) { h.age += dt; h.follow?.(h.pos); if (h.age >= h.dur) h.kill(); }
    this.backend?.update?.(dt);
  }
  setTier(q) { this.q = TIER[q.name] || TIER.high; }
  stats() { return { effects: this.live.length, particles: 0, calls: 0, tris: 0, texMB: 0, cpuMs: 0 }; }
  dispose() { this.clear(); this.backend?.dispose?.(); this.root.removeFromParent(); this.engine.remove(this); if (this.engine.services.fx === this) delete this.engine.services.fx; }
}

export async function install(engine, options = {}) {
  if (engine.services.fx) return engine.services.fx;
  let backend = null;
  if (engine.renderer && !options.headless) {
    if (engine.backend === 'gpu') backend = await import('./gpu/index.js').then(m => m.create(engine, options), () => null);
    else backend = (await import('./gl/index.js')).create(engine, options);
  }
  const fx = new FX(engine, options, backend);
  engine.services.fx = fx; engine.add(fx);
  return fx;
}
