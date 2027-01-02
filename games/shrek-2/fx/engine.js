// Runs effects: owns the batches, the clock, running effects and emitters.
import * as THREE from '../vendor/three.module.min.js';
import { FX_TUNE as T, FX_TIERS } from './tuning.js';
import { shared } from './glsl.js';
import { Sprites } from './sprites.js';
import { Ribbons } from './ribbons.js';
import { Field } from './fields.js';
import { Chunks, Wrecks } from './debris.js';
import { Body } from './body.js';
import { Kit } from './kit.js';
import { chance, clamp, color, vec, num, norm, sub, len } from './util.js';

const C3 = new THREE.Color();
const SMALL = /^(hit|hit_heavy|bonk|pickup|arrow_hit|sparkle|hearts|land_dust|food_splat|potion_burst|potion_splash|crumbs|feathers|leaves|petals|paper_burst|coins|poof|claw_marks|stars)$/;
const FIT = /^(coins|claw_marks|potion_splash|splash|milk_splash|sound_rings|sparkle|hearts|food_splat|smoke_heart|crumbs)$/;

export class Engine {
  constructor(R, effects, emitters) {
    this.R = R; this.effects = effects; this.emitterDefs = emitters;
    this.rand = chance(1234); this.U = shared(R);
    this.root = new THREE.Group(); this.root.name = 'fx'; this.solid = new THREE.Group(); this.solid.name = 'fx:solid';
    R.scene.add(this.root, this.solid);
    this.camPos = [0, 2, 8]; this.camFwd = [0, 0, -1]; this.cam = R.camera;
    this.runs = []; this.emitters = new Set(); this.fields = new Set(); this.broken = new Map(); this.keyed = new Map();
    this.time = 0; this.clock = 0; this.lastFlash = -9; this.world = null; this.def = {}; this.g = null; this.figs = null;
    this.kit = new Kit(this); this.warned = new Set(); this.gain = 1;
    this.build();
    this.unhook = R.onBeforeRender?.(f => { if (f.g) this.g = f.g; if (f.figs) this.figs = f.figs; });
  }

  get settings() { return this.R.settings || {}; }
  get calm() { return clamp(num(this.settings.flash, 1)); }
  get motion() { return clamp(num(this.settings.motion, 1)); }

  build() {
    const R = this.R, q = R.q || {};
    this.level = clamp(q.level ?? 3, 0, 4); this.qref = R.q;
    const layered = !!R.fx?.layered;
    this.tier = { ...FX_TIERS[this.level], layer: layered };
    if (!layered) this.tier.soft = false;
    this.density = clamp(q.particles ?? 1, 0.15, 1.5);
    this.sprites = new Sprites(R, this.U, this.tier); this.sprites.guard = fn => this.safe('particle', fn);
    this.ribbons = new Ribbons(R, this.U, this.tier, Math.round(T.maxRibbonVerts * Math.max(0.4, this.tier.ribbons)));
    this.chunks = new Chunks(R, this.tier, this.solid); this.wrecks = new Wrecks(R, this.tier, this.solid);
    this.attach(this.sprites.mesh); this.attach(this.ribbons.mesh);
  }
  attach(mesh) { this.root.add(mesh); if (this.tier.layer) this.R.fx.layer(mesh); }
  detach(mesh) { this.R.fx?.unlayer?.(mesh); mesh.removeFromParent(); }
  rebuild() {
    for (const f of this.fields) { this.detach(f.mesh); f.dispose(); } this.fields.clear();
    for (const b of [this.sprites, this.ribbons]) { this.detach(b.mesh); b.dispose(); }
    this.chunks.dispose(); this.wrecks.dispose();
    this.build();
    for (const e of this.emitters) { e.st = {}; e.started = false; e.fields = []; e.carrier = null; }
  }

  // ------------------------------------------------------------ world
  setWorld(world, def) { this.world = world || null; this.def = def || {}; }
  floorAt(x, y, z) {
    const w = this.world; if (!w) return 0;
    let g = w.ground ? w.ground(x, y, z, 0.4)?.y : null;
    if (g === undefined) g = null;
    const wl = typeof w.water === 'number' ? w.water : null;
    if (wl !== null && (g === null || g < wl) && y > wl - 1.5) return wl;
    return g;
  }
  ground(x, y, z) { const g = this.floorAt(x, y, z); return g === null ? y - 50 : g; }
  surfaceAt(p) {
    const w = this.world, g = w?.ground?.(p[0], p[1] + 0.2, p[2], 0.4);
    if (typeof w?.water === 'number' && (!g || g.y < w.water) && p[1] > w.water - 1.5) return 'water';
    return g?.surface || w?.surface || this.def.surface || 'dirt';
  }
  get indoors() { return !!(this.R.look?.interior ?? this.def.env?.interior); }
  get stageId() { return this.def.id || this.world?.def?.id || ''; }

  figOf = a => { const e = this.figs?.get?.(a); return e ? e.fig || e : null; };
  body(a, fig) { return new Body(a, this.figOf, fig, this); }
  // The game, for effects that want to know what stands nearby.
  game(o) { const g = o?.actor?.g || this.g; return g && (!this.world || g.world === this.world) ? g : null; }
  // Nearest prop (or actor) to a point.
  near(p, maxD, test, list = 'props') {
    const g = this.game(); if (!g?.[list]) return null;
    let best = null, bd = maxD;
    for (const t of g[list].values()) { if (!t.pos || t.gone || (test && !test(t))) continue; const d = len(sub(t.pos, p)); if (d < bd) { bd = d; best = t; } }
    return best;
  }

  // Points sampled over a named part of a prop's model, highest first.
  partPoints(t, name, n = 200) {
    const root = t && this.view?.propObj?.(t.id), part = root?.userData?.sub?.[name] || root?.getObjectByName?.(name);
    if (!part) return null;
    part.updateWorldMatrix(true, true); const out = [], v = new THREE.Vector3();
    part.traverse(m => { const A = m.isMesh && m.geometry?.attributes.position; if (!A) return; const k = Math.max(1, Math.floor(A.count / n)); for (let i = 0; i < A.count; i += k) out.push(v.fromBufferAttribute(A, i).applyMatrix4(m.matrixWorld).toArray()); });
    return out.length ? out.sort((a, b) => b[1] - a[1]) : null;
  }

  // ------------------------------------------------------------ light
  // Share of a flash allowed right now.
  flashK(size = 1) {
    const calm = T.flashCalm + (1 - T.flashCalm) * this.calm;
    if (size < 0.8) return 0.5 + 0.5 * this.calm;
    if (this.clock - this.lastFlash < T.flashGapSec) return T.flashCalm * 0.8;
    this.lastFlash = this.clock; return calm;
  }
  light(p, c, power, dur, range) {
    if (!this.tier.lights || !this.R.flash || this.calm <= 0) return;
    if (this.clock - (this.lastLight ?? -9) < T.flashGapSec) return;
    this.lastLight = this.clock;
    this.R.flash([p[0], p[1], p[2]], C3.setRGB(c[0], c[1], c[2]).clone(), power * (0.5 + this.gain * 0.5), dur, range);
  }
  adapt() {
    const L = this.R.look, U = this.U;
    // glows dim part of the way with the scene, so night scenes keep their colour
    const t = L?.target || 0.46;
    const lvl = T.glowRef * (t / 0.465) ** 1.45;
    this.gain = clamp((lvl / T.glowRef) ** T.glowAdapt, T.glowMin, T.glowMax);
    U.uGain.value.set(this.gain * T.glowGain, T.litFloor * (0.25 + lvl * 2.2), this.calm, T.glowCover * clamp((lvl - 0.06) / 0.1, 0.2, 1));
    const w = U.s2Wind.value; this.wind = [w.x * w.z, w.y * w.z]; this.sprites.wind = this.wind;
  }

  // ------------------------------------------------------------ running effects
  run(dur, fn, o = {}) {
    const r = { t: -(o.delay || 0), dur: Math.max(dur, 1e-3), fn, end: o.end, st: o.st || {}, fast: this.sprites.fast, key: o.key, dead: false };
    if (o.key) { const old = this.keyed.get(o.key); if (old) old.dead = true; this.keyed.set(o.key, r); }
    this.runs.push(r); return r;
  }
  field(o) { const f = new Field(this.R, this.U, this.tier, { ...o, n: Math.min(T.maxField * 1.3, o.n * this.tier.field) }); this.attach(f.mesh); this.fields.add(f); return f; }

  // Normalised description of one call.
  context(name, o, def) {
    const a = o.actor && o.actor.pos ? o.actor : null;
    let p = vec(o.pos) || (a ? [...a.pos] : null) || vec(o.at);
    if (!p) p = [this.camPos[0] + this.camFwd[0] * 6, this.camPos[1] + this.camFwd[1] * 6, this.camPos[2] + this.camFwd[2] * 6];
    const onBody = !!a && (o.onActor || len(sub(p, a.pos)) < 0.05);
    const body = a ? this.body(a, o.fig) : null;
    let s = num(o.scale, 1); if (s <= 0) s = 1;
    const size = Array.isArray(o.size) ? vec(o.size) : null;
    if (size && o.scale === undefined) s = clamp(Math.cbrt(Math.max(size[0] * size[1] * size[2], 1e-3)) / 1.2, 0.3, 8);
    else if (typeof o.size === 'number' && o.scale === undefined) s = o.size;
    if (onBody) {
      // sized to the body; callers that already scaled for a giant or a mouse are not doubled
      const k = body.k;
      if (o.scale === undefined) s = k;
      else if (k > 1.7 && s > 1.7) s = Math.max(s, k * 0.8);
      else if (k < 0.6 && s < 0.8) s = Math.sqrt(s * k);
      else s *= k >= 0.6 && k <= 1.7 ? Math.sqrt(k) : k;
    }
    s = clamp(s, 0.1, 20);
    if (SMALL.test(name) && s < 2.5) s *= clamp((this.kit.room(p) / (T.legibleFrom * Math.max(s, 0.5))) ** T.legiblePow, 1, T.legibleMax);
    if (FIT.test(name) && s < 3 && !o.to) s *= clamp(this.kit.room(onBody ? body.chest() : p) / (T.fitFrom * s), T.fitMin, 1);
    const to = vec(o.to), dir = vec(o.dir);
    const e = {
      name, o, p, s, body: onBody ? body : null, actor: a, to, size,
      dir: dir && len(dir) > 1e-4 ? norm(dir) : null, normal: vec(o.normal),
      c: color(o.color), radius: num(o.radius, 0) > 0 ? o.radius : 0, dur: num(o.dur, 0) > 0 ? o.dur : 0,
      count: num(o.count, 0), surface: o.surface, r: this.rand,
    };
    e.floor = this.ground(p[0], p[1] + 0.1, p[2]);
    e.alt = p[1] - e.floor;
    // the ground under the effect when it is close, else the point itself
    e.near = e.alt < 0.6 + s * 0.5;
    e.base = e.near ? [p[0], e.floor, p[2]] : p;
    e.n = k => (e.count > 0 ? e.count : k);
    if (onBody) e.at = where => (where === 'feet' ? body.feet() : where === 'top' ? body.top() : where === 'eye' ? body.eye() : where === 'mouth' ? body.mouth() : where === 'mid' ? body.mid() : body.chest());
    else e.at = where => (where === 'feet' ? e.base : p);
    return e;
  }

  spawn(name, o = {}) {
    const def = this.effects[name];
    if (!def) { if (!this.warned.has(name)) { this.warned.add(name); console.warn(`fx: unknown effect "${name}"`); } return null; }
    // effects wait for the next update, when figures and the camera are in place
    (this.queue ||= []).push([name, o || {}]);
    if (this.queue.length > 200) this.queue.shift();
    return true;
  }
  fire(name, o) {
    const def = this.effects[name], e = this.context(name, o, def);
    this.sprites.fast = !!def.fast;
    try { (def.fn || def)(this.kit, e); } finally { this.sprites.fast = false; }
    return e;
  }

  emit(name, o = {}) {
    const def = this.emitterDefs[name];
    if (!def && !this.warned.has(name)) { this.warned.add(name); console.warn(`fx: unknown emitter "${name}"`); }
    const E = this, e = {
      name, o: { ...o }, def, object: new THREE.Object3D(), st: {}, t: 0, on: true, started: false, k: 0,
      set(p) { const was = e.base; Object.assign(e.o, p); const now = vec(p?.pos); if (now && was && len(sub(now, was)) > 1e-4) { e.moved = true; e.carrier = null; } e.read(); def?.set?.(E.kit, e); return e; },
      stop() { if (!e.on) return; e.on = false; e.stopT = 0; for (const f of e.fields || []) f.on = false; e.fields = []; },
      read() {
        const q = e.o; e.actor = q.actor && q.actor.pos ? q.actor : null;
        if (e.actor && e.body?.a !== e.actor) e.body = E.body(e.actor);
        e.base = vec(q.pos); e.off = vec(q.offset); e.to = vec(q.to); e.dir = vec(q.dir);
        e.c = color(q.color); e.scale = num(q.scale, 1) > 0 ? num(q.scale, 1) : 1; e.rate = num(q.rate, 1);
        e.box = Array.isArray(q.size) ? (q.size.length === 2 ? [q.size[0], Math.min(q.size[0], q.size[1]) * 0.3, q.size[1]] : vec(q.size)) : null;
        e.size = typeof q.size === 'number' && q.size > 0 ? q.size : num(q.radius, 0);
      },
      // radius-like size for local sources
      rad(d = 1) { return (e.size || (e.box ? Math.max(e.box[0], e.box[2]) / 2 : d)) * e.scale; },
      // extent of an ambient field
      extent(d = [16, 6, 16]) { if (e.box) return e.box.map(v => v * e.scale); if (e.size) { const w = e.size * e.scale; return [w, clamp(w * 0.35, Math.min(w, 1), 10), w]; } return d.map(v => v * e.scale); },
      field(f) { const F = E.field({ phase: E.rand(), ...f }); F.on = true; if (e.o.fixed) F.k = 1; (e.fields ||= []).push(F); return F; },
    };
    e.read(); e.p = e.base ? [...e.base] : [...this.camPos]; e.prev = [...e.p]; e.vel = [0, 0, 0];
    if (o.fixed) e.k = 1;
    this.place(e, 0); e.prev = [...e.p];
    if (def) this.emitters.add(e);
    return e;
  }
  place(e, dt) {
    let p;
    if (e.actor) p = e.def?.anchor ? e.def.anchor(e.body, e) : e.body.feet();
    else if (e.carrier) p = e.carrier();
    else p = e.base || this.camPos;
    if (e.off && !(e.actor && e.def?.anchor)) p = [p[0] + e.off[0], p[1] + e.off[1], p[2] + e.off[2]];
    e.prev = e.p; e.p = [p[0], p[1], p[2]];
    if (dt > 0) { const k = 1 - Math.exp(-10 * dt); for (let i = 0; i < 3; i++) e.vel[i] += ((e.p[i] - e.prev[i]) / dt - e.vel[i]) * k; }
    e.object.position.set(e.p[0], e.p[1], e.p[2]);
  }

  // ------------------------------------------------------------ frame
  look(cam) {
    if (!cam) return; this.cam = cam;
    const m = cam.matrixWorld.elements;
    this.camPos = [m[12], m[13], m[14]]; this.camFwd = [-m[8], -m[9], -m[10]];
    this.U.uCam.value.set(m[12], m[13], m[14], Math.tan((cam.fov || 50) * Math.PI / 360));
  }

  update(dt = 0, rdt = dt, cam = this.R.camera) {
    if (this.R.q !== this.qref) this.rebuild();
    const V = globalThis.__S2__?.V; if (V && V.R === this.R) { this.view = V; this.g = V.g || this.g; this.figs = V.figs || this.figs; }
    this.look(cam); this.adapt(); this.frame = (this.frame || 0) + 1;
    dt = clamp(num(dt, 0), 0, T.maxCatchUpSec); rdt = clamp(num(rdt, dt), 0, T.maxCatchUpSec);
    // through hit stop, impacts keep flowing
    const fdt = rdt > 0 && dt < rdt * 0.15 ? rdt * T.hitStopFlow : dt;
    this.clock += rdt;
    if (this.queue?.length) { const q = this.queue; this.queue = []; for (const [n, o] of q) this.safe(n, () => (n === null ? o() : this.fire(n, o))); }
    const steps = Math.max(1, Math.ceil(dt / T.maxStepSec - 1e-6));
    for (let i = 0; i < steps; i++) this.tick(dt / steps, fdt / steps);
    this.sprites.flush(this.cam); this.ribbons.flush();
  }
  safe(name, fn) { try { return fn(); } catch (err) { if (!this.warned.has('!' + name)) { this.warned.add('!' + name); console.error(`fx: ${name}`, err); } this.errors = (this.errors || 0) + 1; } }

  tick(dt, fdt) {
    this.time += dt; this.U.uTime.value = this.time % 1000;
    this.sprites.step(dt, fdt);
    this.sprites.nNow = 0; this.ribbons.begin(this.cam.position);
    const K = this.kit;

    for (const e of this.emitters) {
      const d = e.def;
      if (e.on && e.actor?.gone) e.stop();
      if (e.on) this.place(e, dt);
      e.t += dt;
      if (!e.on) { e.stopT += dt; e.k = Math.max(0, e.k - dt / (d.fade ?? 0.4)); if (e.k <= 0 || !d.linger) { this.safe(e.name, () => d.end?.(K, e)); this.emitters.delete(e); continue; } }
      else e.k = Math.min(1, e.k + dt / (d.fade ?? 0.4));
      if (e.actor && e.actor.visible === false && !d.hidden) continue;
      const reach = T.cullM + (d.reach ? d.reach(e) : e.rad(1)) * T.cullPerM;
      e.dist = len(sub(e.p, this.camPos));
      if (!d.global && e.dist > reach) continue;
      if (!e.started) {
        e.started = true; e.floor = this.ground(e.p[0], e.p[1] + 0.2, e.p[2]);
        this.safe(e.name, () => d.start?.(K, e));
        // fixed sources are already going when the scene opens
        if (e.o.fixed && d.warm && d.tick) {
          const n = Math.ceil(d.warm / 0.2), B = this.ribbons, nn = this.sprites.nNow, bn = B.n, bi = B.ni;
          for (let i = 0; i < n; i++) { const from = this.sprites.live.length; this.safe(e.name, () => d.tick(K, e, 0.2)); this.prewarm(from, d.warm - i * 0.2); }
          this.sprites.nNow = nn; B.n = bn; B.ni = bi;
        }
      }
      if (d.tick) this.safe(e.name, () => d.tick(K, e, dt));
    }

    const runs = this.runs;
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i]; if (r.dead) continue;
      const d = r.fast ? fdt : dt; r.t += d; if (r.t < 0) continue;
      this.sprites.fast = r.fast;
      let keep = true;
      if (r.fn) keep = this.safe('run', () => r.fn(Math.min(r.t, r.dur), d, Math.min(1, r.t / r.dur), r.st) !== false);
      if (!keep || r.t >= r.dur) { r.dead = true; if (r.end) this.safe('end', r.end); if (r.key && this.keyed.get(r.key) === r) this.keyed.delete(r.key); }
      this.sprites.fast = false;
    }
    if (runs.some(r => r.dead)) this.runs = runs.filter(r => !r.dead);

    if (this.fields.size) {
      const g = this.floorAt(this.camPos[0], this.camPos[1], this.camPos[2]) ?? this.camPos[1] - 2;
      for (const f of this.fields) if (!f.update(dt, this.cam.position, this.camFwd, f.on, g)) { this.detach(f.mesh); f.dispose(); this.fields.delete(f); }
    }
    // cut breakable props into pieces before anything hits them, one at a time
    if (this.view?.props && (this.prepT = (this.prepT || 0) - dt) <= 0) {
      this.prepT = 2; const seen = this.wrecks.seen ||= new WeakSet();
      for (const e of this.view.props.values()) {
        if (!e.pr?.breakable || e.broken || !e.obj || !e.obj.visible || seen.has(e.obj)) continue;
        seen.add(e.obj);
        if (this.safe('prepare', () => this.wrecks.prepare(e.obj))) { this.prepT = T.prepareGapSec; break; }
      }
    }
    if (dt > 0) {
      const gr = this.groundFn ||= (x, y, z) => this.floorAt(x, y, z);
      if (this.chunks.total) this.chunks.step(dt, gr);
      if (this.wrecks.list.length) this.wrecks.step(dt, gr, this.onThud);
    }
  }
  // Ages freshly made particles without touching the rest.
  prewarm(from, sec) {
    const S = this.sprites, all = S.live; S.live = all.splice(from);
    for (let t = 0; t < sec; t += 0.25) S.step(Math.min(0.25, sec - t), 0);
    for (const p of S.live) all.push(p);
    S.live = all;
  }

  clear() {
    for (const e of this.emitters) { e.on = false; this.safe(e.name, () => e.def.end?.(this.kit, e)); }
    this.emitters.clear(); this.runs = []; this.keyed.clear(); this.queue = [];
    for (const f of this.fields) { this.detach(f.mesh); f.dispose(); } this.fields.clear();
    this.sprites.clear(); this.chunks.clear(); this.wrecks.clear();
    this.ribbons.begin(this.cam.position); this.ribbons.flush(); this.sprites.flush(this.cam);
    if (this.R.capture) { this.rand.seed(1234); this.time = 0; this.sprites.time = 0; this.sprites.serial = 0; }
    this.lastFlash = this.lastLight = -9; this.lastBeam = this.blast = this.smashed = null;
  }
}
