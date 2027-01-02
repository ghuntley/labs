// The fx service: loading, spawning, stepping and drawing.
import * as THREE from '../three.js';
import { CATALOG, resolve, resolveWeather } from './catalog.js';
import { TUNE, TIER } from './tuning.js';
import { Particles } from './particles.js';
import { Lighting, makeLight } from './light.js';
import { Ribbons, Debris, Marks, Quads } from './batches.js';
import { Effect, basis } from './effect.js';
import { decodeFlipbook, assemble, split, fallbackSheet, fitScale } from './atlas.js';
import { Rand, vec, rgb, objectOf, findSocket, inScene } from './util.js';
import { RECIPES, BOOKS, booksOf, surfaceOf, standinFor } from './recipes/index.js';
import { Screen } from './screen.js';
import { LAYERS } from './layers.js';
import { immediate } from './immediate.js';

const warned = new Set();
export const warn = m => { if (!warned.has(m)) { warned.add(m); console.warn('fx: ' + m); } };
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const HOOKS = ['build', 'start', 'update', 'draw', 'dispose', 'onSet', 'onHit', 'onStop', 'busy', 'books', 'redirect'];
const inert = name => ({ name, alive: false, age: 0, dur: 0, pos: new THREE.Vector3(), done: Promise.resolve(), set() { return this; }, stop() { return this; }, kill() { return this; }, seek() { return this; }, hit() { return this; } });

export class FX {
  constructor(engine, o = {}) {
    this.engine = engine; this.o = o; this.time = 0; this.acc = 0; this.timeScale = 1; this.frame = 0;
    this.q = this.tierFor(engine.q);
    this.rand = Rand(o.seed ?? Math.floor((engine.random?.() ?? 0.5) * 2 ** 31));
    this.root = new THREE.Group(); this.root.name = 'fx'; this.root.userData.fx = true; this.root.matrixAutoUpdate = false;
    (o.parent || engine.scene).add(this.root);
    this.live = []; this.custom = new Map(); this.aliases = {}; this.skies = new Map(); this.timeline = []; this.keyed = new Map(); this.stand = {};
    this.weatherState = { kind: 'clear', k: 0, rain: 0, snow: 0, dust: 0, ash: 0, fog: 0, kinds: {} };
    this.windV = new THREE.Vector3(); if (engine.env?.wind) this.windV.copy(engine.env.wind);
    this.windOverride = null;
    this.camPos = new THREE.Vector3(); this.cam = { pos: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1] };
    this.buffers = o.depth === 'auto' ? { auto: true } : { depth: o.depth, color: o.color };
    this.parts = new Particles(this, this.q.particles);
    this.ribbons = new Ribbons(this.q.ribbonVerts); this.trails = new Ribbons(this.q.ribbonVerts >> 1); this.debris = new Debris(this, this.q.debris); this.marks = new Marks(this, this.q.marks);
    this.quads = new Quads(256); this.decals = new Quads(96); this.distorts = new Quads(this.q.distort);
    this.light = new Lighting(this); this.light.override = o.lighting || null; this.lightBudget = 8;
    this.screenFx = new Screen(this); this.draw = immediate(this);
    this.sheets = new Map(); this.packs = new Map(); this.loading = new Map(); this.missing = new Set(); this.books = {}; this.shells = []; this.fields = [];
    this.cpuMs = 0; this.backend = null; this.base = o.base ?? 'fx/';
    this.setGround(o.ground);
    this.readCamera(); this.assembleNow(); this.light.update(0);
  }
  tierFor(q) { return { ...(TIER[q?.name] || TIER.high), ...(this.o.budget || {}) }; }

  // ------------------------------------------------------------ assets
  fetch(id) {
    if (this.sheets.has(id) || this.packs.has(id) || this.missing.has(id) || !this.backend) return Promise.resolve();
    if (!this.loading.has(id)) this.loading.set(id, (async () => {
      const path = this.base + id + '.bin';
      try {
        const pack = await this.engine.assets.pack(path);
        if (id === 'core') await this.backend.loadCore(pack);
        this.packs.set(id, pack);
        this.engine.assets.trim?.(p => p !== path);
      } catch (e) { this.missing.add(id); warn(`cannot load ${id} (${e.message}); using stand-ins`); }
      this.loading.delete(id);
    })());
    return this.loading.get(id);
  }
  // Decodes fetched flipbooks at the largest scale that fits the shared atlas, then assembles it.
  settle() {
    const job = (this._settling || Promise.resolve()).then(async () => {
      if (this.disposed) return this;
      const cap = this.backend?.maxTex || 4096, max = Math.min(this.q.atlas, cap), maxH = Math.min(this.q.atlasH || this.q.atlas, cap);
      const items = [...this.packs].map(([id, p]) => {
        const [w, h] = p.meta.size, keep = id === 'core';
        return { id, w, h, keep, scale: Math.min(keep ? Math.max(0.5, this.q.texScale) : this.q.texScale, max / w, maxH / h) };
      });
      const k = fitScale(items, max, maxH);
      let changed = false;
      await Promise.all(items.map(async i => {
        const want = i.keep ? i.scale : i.scale * k, have = this.sheets.get(i.id);
        if (have && have.scale <= want + 1e-3 && have.scale > want * 0.85) return;
        try { this.sheets.set(i.id, await decodeFlipbook(this.packs.get(i.id), want)); changed = true; }
        catch (e) { this.packs.delete(i.id); this.missing.add(i.id); warn(`cannot decode ${i.id} (${e.message})`); }
      }));
      if ((changed || this._trimmed || !this.atlasSet) && !this.disposed) { this._trimmed = false; this.atlasSet = true; this.assembleNow(); }
      return this;
    });
    this._settling = job.catch(() => {});
    return job;
  }
  assembleNow() {
    const sheets = [...this.sheets.values()];
    if (!this.sheets.has('core')) sheets.push(this.fallback ||= fallbackSheet());
    const area = sheets.reduce((a, s) => a + s.W * s.H, 0);
    const cap = this.backend?.maxTex || 4096, max = Math.min(this.q.atlas, cap), maxH = Math.min(this.q.atlasH || this.q.atlas, cap);
    let W = 512; while (W < max && W * W < area * 1.3) W *= 2;
    let A = assemble(sheets, W, maxH);
    if (A.dropped.length && W < max) A = assemble(sheets, max, maxH);
    if (A.dropped.length) warn('atlas full, dropped ' + A.dropped.join(', '));
    this.books = {}; this.standins = {};
    for (const b of Object.values(A.books)) Object.assign(this.books, split(b));
    for (const k in this.books) if (k[0] === '_') { this.books[k].fallback = true; this.books[k.slice(1)] ||= this.books[k]; }
    for (const p of this.parts.live) {
      const was = p.book; p.book = this.book(was.want || was.id);
      if (was.stand && !p.book.stand) { // the real flipbook arrived: undo what the stand-in changed
        const L = p.layer || {}; p.lit = L.lit ? 1 : 0; p.temp = 0; p.gain = (L.gain ?? 1) * (p.owner?.intensity ?? 1);
        if (p.book.loop) { p.phase = (p.seed / 100) * p.book.n; p.fps = p.book.fps; }
        if (p.book.anchor && !L.face) { p.face = 1; p.rot = p.spin = 0; }
        p.owner?.tint(p, L);
      }
    }
    this.atlas = { W: A.W, H: A.H, bytes: A.bytes };
    this.backend?.setAtlas(A);
  }
  // Resolves a flipbook or sprite name and starts loading it when needed.
  book(name) {
    const b = this.books[name]; if (b) return b;
    let s = this.standins[name]; if (s) return s;
    const kind = BOOKS[name];
    if (kind && this.backend && !this.missing.has(name) && !this.loading.has(name)) this.fetch(name).then(() => this.dirty());
    const src = this.books[kind === 'lit' ? (this.books.mist ? 'mist' : 'smoke') : 'glow'];
    return (this.standins[name] = { ...src, want: name, stand: kind === 'blast' ? 'fire' : kind || null, anchor: false });
  }
  dirty() { if (!this._dirty) { this._dirty = true; setTimeout(() => { this._dirty = false; if (!this.disposed) this.settle(); }, 30); } }
  // Flipbook files needed by effect names, groups or sets.
  needs(names) {
    const out = new Set(['core']);
    for (const n of [].concat(names || [])) {
      if (BOOKS[n]) { out.add(n); continue; }
      const list = n === 'all' ? Object.keys(RECIPES) : Object.keys(RECIPES).filter(k => CATALOG[k]?.group === n || [].concat(RECIPES[k].set || []).includes(n));
      for (const k of list.length ? list : [n]) { const r = this.recipe(k); if (r) for (const b of booksOf(r.recipe)) out.add(b); }
    }
    return [...out];
  }
  async load(names) { await Promise.all(this.needs(names).map(id => this.fetch(id))); return this.settle(); }
  trim(keep = []) { const k = new Set(this.needs(keep)); for (const id of [...this.packs.keys()]) if (!k.has(id)) { this.sheets.delete(id); this.packs.delete(id); } this._trimmed = true; return this.settle(); }

  // ------------------------------------------------------------ catalogue
  recipe(name) {
    let extra = null; const al = this.aliases[name];
    if (al) [name, extra] = Array.isArray(al) ? al : [al, null];
    const c = this.custom.get(name); if (c) return { name, recipe: c, info: c.info, extra };
    const id = resolve(name); if (!id) return null;
    const info = CATALOG[id];
    return { name: id, recipe: RECIPES[id] || (this.stand[id] ||= standinFor(info)), info, extra };
  }
  list(group) { return [...Object.values(CATALOG).filter(c => !group || c.group === group).map(c => c.name), ...(group && group !== 'custom' ? [] : this.custom.keys())]; }
  has(n) { return !!this.recipe(n); }
  info(n) { const r = this.recipe(n); return r ? { ...r.info, ready: !r.recipe.standin } : null; }
  define(name, def) {
    let r = { ...def }, base = {};
    if (def.extends) {
      const { extends: from, layers, add, patch, desc, ...rest } = def, b = this.recipe(from);
      if (!b) { warn(`define ${name}: unknown base ${from}`); return this; }
      base = b.info;
      const own = {}, defaults = { ...b.recipe.defaults, ...b.extra };
      for (const [k, v] of Object.entries(rest)) (HOOKS.includes(k) ? own : defaults)[k] = v;
      r = { ...b.recipe, ...own, defaults };
      if (layers) r.layers = add ? [...(b.recipe.layers || []), ...layers] : layers;
      if (patch || (add && layers && r.build)) {
        const fix = ls => [...(ls || []).map(l => (patch?.[l.id] ? { ...l, ...patch[l.id] } : l))];
        r.layers = fix(r.layers);
        if (r.build) { const inner = r.build; r.build = e => { const o = inner(e); return { ...o, layers: o.layers ? [...fix(o.layers), ...(add && layers ? layers : [])] : r.layers }; }; }
      }
    }
    r.info = { ...base, name, group: base.group || 'custom', kind: base.kind || (r.loop ? 'loop' : 'once'), size: r.size || 1, dur: r.loop ? Infinity : r.dur || 1, loop: !!r.loop, params: base.params || [], desc: def.desc || base.desc || '' };
    this.custom.set(name, r); return this;
  }
  alias(map) { Object.assign(this.aliases, map); return this; }

  // ------------------------------------------------------------ spawning
  make(name, o) {
    const r = this.recipe(name);
    if (!r) { warn(`unknown effect "${name}"`); return null; }
    const opts = { ...r.recipe.defaults, ...r.extra, ...o };
    const to = r.recipe.redirect?.(this, opts);
    if (to && to !== r.name) return this.make(to, opts);
    const e = new Effect(this, r.name, r.recipe, opts, r.info);
    if (this.current) e.parent = this.current.parent || this.current;
    this.live.push(e); return e;
  }
  within(e, f) { const c = this.current; this.current = e; try { f(); } finally { this.current = c; } }
  launch(e) { if (e.o.at > 0) e.seek(e.o.at); else if (!e.delay) this.within(e, () => { e.begin(); e.update(0); }); return e; }
  spawn(name, o = {}) { const e = this.make(name, o); return e ? this.launch(e) : inert(name); }
  attach(name, target, o = {}) {
    const s = findSocket(target, o.socket);
    if (!s) return this.spawn(name, typeof target === 'function' ? { ...o, follow: target } : o);
    const root = objectOf(target), off = vec(o.offset).add(s.offset);
    s.obj.updateWorldMatrix(true, false);
    const e = this.make(name, { ...o, object: o.object || target, pos: off.clone().applyMatrix4(s.obj.matrixWorld) });
    if (!e) return inert(name);
    e.attached = s.obj; e.root3d = root; e.seen = !!inScene(root, this.engine.scene);
    e.follow = out => { s.obj.updateWorldMatrix(true, false); return out.copy(off).applyMatrix4(s.obj.matrixWorld); };
    if (o.dir || (e.src.aimed && !e.target)) {
      e.localDir = vec(o.dir || (s.oriented ? [0, 0, 1] : e.src.localDir || [0, 0, 1])).normalize();
      e.orient = () => { s.obj.getWorldQuaternion(_q); e.dir.copy(e.localDir).applyQuaternion(_q); basis(e.dir, e.B); };
    }
    return this.launch(e);
  }
  _end(e, hard) {
    if (!e.alive) return;
    e.alive = false; e.release(hard);
    const i = this.live.indexOf(e); if (i >= 0) this.live.splice(i, 1);
    for (const [k, v] of this.skies) if (v === e) this.skies.delete(k);
    e.o.onEnd?.(e); e._done(e);
  }

  // ------------------------------------------------------------ weather
  weather(kind, k = 1, o = {}) {
    if (typeof k === 'object' && k) { o = k; k = o.k ?? o.intensity ?? 1; }
    const blend = o.blendS ?? TUNE.weatherFadeS;
    if (!kind || kind === 'none' || kind === 'clear') { for (const e of [...this.skies.values()]) e.stop(blend); this.skies.clear(); return null; }
    const id = this.custom.has(kind) ? kind : resolveWeather(kind);
    if (!id) { warn(`unknown weather "${kind}"`); return null; }
    let e = this.skies.get(id);
    if (k <= 0) { if (e) { e.stop(blend); this.skies.delete(id); } return null; }
    if (e?.alive) { e.set(o); e.goal = k; e.blend = blend; if (!blend) e.amount = k; return e; }
    e = this.spawn(id, { ...o, weather: true });
    if (!e.alive) return e;
    e.goal = k; e.blend = blend; e.amount = blend > 0 ? 0 : k;
    this.skies.set(id, e); return e;
  }
  stepWeather(dt) {
    const W = this.weatherState; W.kinds = {}; W.rain = W.snow = W.dust = W.ash = W.fog = 0; W.kind = 'clear'; W.k = 0;
    for (const e of this.live) {
      if (e.goal == null) continue;
      const st = e.blend > 0 ? dt / e.blend : 1; e.amount += Math.max(-st, Math.min(st, e.goal - e.amount));
      const a = e.amount * e.fade; W.kinds[e.name] = a;
      for (const [ch, m] of Object.entries(e.recipe.channels || {})) W[ch] = Math.max(W[ch], a * m);
      if (a > W.k) { W.k = a; W.kind = e.name; }
    }
    if (this.o.driveEnv) { this.engine.env.rain = W.rain; this.engine.env.dust = W.dust; }
  }

  // ------------------------------------------------------------ primitives
  mark(kind, o = {}) {
    if (this.o.marks === false) return { remove() {} };
    if (kind === 'blood' && this.o.blood != null) { if (this.o.blood <= 0) return { remove() {} }; o = { ...o, opacity: (o.opacity ?? 1) * Math.min(1, this.o.blood) }; }
    const p = vec(o.pos), n = vec(o.normal || [0, 1, 0]).normalize();
    const L = o._light || this.light.sampleAt(p, this._ml ||= makeLight());
    const ndl = Math.max(0, L.keyDir[0] * n.x + L.keyDir[1] * n.y + L.keyDir[2] * n.z);
    const light = [0, 1, 2].map(c => (Math.max(0, L.sh[c] + L.sh[3 + c] * n.x + L.sh[6 + c] * n.y + L.sh[9 + c] * n.z) + L.key[c] * ndl + L.col2[c] * 0.5) / Math.PI);
    const m = this.marks.add(kind, { ...o, pos: p.toArray(), normal: n.toArray(), dir: o.dir ? vec(o.dir).toArray() : null, color: o.color != null ? rgb(o.color) : undefined, hot: o.hot != null ? rgb(o.hot) : null, light });
    return m ? { kind, remove: m.remove } : { remove() {} };
  }
  // With an `id`, call on every frame the telegraph should show; it goes away when the calls stop.
  telegraph(o = {}) {
    const kind = o.kind || 'telegraph';
    if (o.id == null) return this.spawn(kind, o);
    let e = this.keyed.get(o.id);
    if (!e?.alive) { e = this.spawn(kind, { progress: 0, ...o, dur: Infinity }); this.keyed.set(o.id, e); } else e.set(o);
    e.touched = this.frame; return e;
  }
  emit(o) {
    const e = this._loose ||= new Effect(this, '_loose', { layers: [] }, {}, null);
    vec(o.pos, e.pos);
    const q = e.spawn({ book: o.flipbook || o.sprite || 'glow', life: o.life ?? 1, size: o.size ?? 0.1, color: rgb(o.color), opacity: o.opacity ?? 1, lit: o.lit, additive: o.additive ?? 1,
      gravity: o.gravity ?? 0, drag: o.drag ?? 0, stretch: o.stretch, gain: o.intensity ?? 1, collide: o.collide, sizeVar: 0, wind: o.wind, fadeIn: o.fadeIn, fadeOut: o.fadeOut });
    if (!q) return null;
    if (o.vel) { vec(o.vel, _v); q.vx = _v.x; q.vy = _v.y; q.vz = _v.z; }
    q.owner = null; e.parts--;
    return q;
  }
  burst(pos, o = {}) { return this.spawn('energy_burst', { ...o, pos }); }
  puff(pos, o = {}) { return this.spawn('smoke_puff', { ...o, pos }); }
  flash(pos, color = [1, 0.8, 0.6], intensity = 20, range = 10, life = 0.2) { this.light.add(vec(pos), rgb(color), intensity, range, life); }
  screen(kind, amount = 1, o = {}) { return this.screenFx.add(kind, amount, o); }
  apply(object, family, params = {}) {
    if (this.backend) return this.backend.apply(object, family, params);
    return { materials: [], set() { return this; }, hit() { return this; }, restore() {} };
  }
  layer(type, e, L, s) { const f = LAYERS[type]; if (f) f(this, e, L, s); else warn(`unknown layer type "${type}"`); }
  // A mesh wearing an effect material, owned by an effect.
  shell(kind, o) {
    const s = { kind, pos: new THREE.Vector3(), scale: new THREE.Vector3(1, 1, 1), quat: new THREE.Quaternion(), params: {}, state: {}, ...o };
    s.hit = (p, k = 1) => s.impl?.hit(p, k); s.set = (n, v) => { s.state[n] = v; s.impl?.set(n, v); };
    this.shells.push(s); this.backend?.addShell(s); return s;
  }
  dropShell(s) { const i = s ? this.shells.indexOf(s) : -1; if (i >= 0) { this.shells.splice(i, 1); this.backend?.dropShell(s); } }
  // A field of ambient particles animated on the GPU.
  field(o) { const f = { ...o, amount: 0, offset: [0, 0, 0], vel: [0, 0, 0], light: [1, 1, 1] }; this.fields.push(f); this.backend?.addField(f); return f; }
  dropField(f) { const i = f ? this.fields.indexOf(f) : -1; if (i >= 0) { this.fields.splice(i, 1); this.backend?.dropField(f); } }

  // ------------------------------------------------------------ world
  setGround(g) {
    this.groundSpec = g;
    if (typeof g === 'function') { this.groundFn = g; this.terrain = true; }
    else if (g === null || g === false) { this.groundFn = () => -Infinity; this.terrain = false; }
    else if (typeof g === 'number') { this.groundFn = () => g; this.terrain = false; }
    else {
      this.terrain = !!this.engine.services?.nature?.groundAt;
      this.groundFn = (x, z) => { const r = this.engine.services?.nature?.groundAt?.(x, z); return r && Number.isFinite(r.y) ? r.y : this.engine.env?.groundY ?? 0; };
    }
  }
  groundAt(x, z) { return this.groundFn(x, z); }
  surfaceAt(pos, normal, o) {
    if (o?.surface) return surfaceOf(o.surface);
    const m = objectOf(o?.object)?.material?.userData?.surface?.impact; if (m) return surfaceOf(m);
    const s = this.o.surfaceAt?.(pos, normal); if (s) return surfaceOf(s);
    const r = this.engine.services?.nature?.groundAt?.(pos.x, pos.z);
    if (r && Math.abs(r.y - pos.y) < 0.5) return surfaceOf(r.water ? 'water' : r.surface);
    return null;
  }
  setWind(w) { this.windOverride = w ? vec(w) : null; if (w) this.windV.copy(this.windOverride); }
  setLighting(l) { this.light.override = l; this.light.update(0); this.light.sampleAt(this.camPos, this.light.global); for (const e of this.live) e.relight(); }
  setTimeScale(k) { this.timeScale = k; }
  // Restarts the random stream and the clock, for repeatable captures.
  reseed(seed = 1) { this.rand = Rand(seed); this.time = 0; this.clock = 0; this.acc = 0; this.light.flashes = []; this.light.lastWeak = -1; this.light.scanT = -1e9; return this; }
  setSceneBuffers(b = {}) { this.buffers = { ...b }; }
  setDepth(depth, o = {}) { this.buffers = depth === 'auto' ? { ...o, auto: true } : { ...this.buffers, ...o, depth }; }
  render(renderer = this.engine.renderer, camera = this.engine.camera, target = null) { this.backend?.renderAlone(renderer, camera, target); }

  // ------------------------------------------------------------ timeline
  schedule(t, name, o = {}) { if (!this.timeline.length) this.clock = 0; this.timeline.push({ t, name, o: { seed: this.timeline.length * 7919 + 1, ...o }, fired: false }); this.timeline.sort((a, b) => a.t - b.t); return this; }
  seek(t) {
    this.clear({ keep: 'timeline' }); this.light.clear(); this.time = 0; this.clock = 0; this.acc = 0;
    for (const ev of this.timeline) ev.fired = false;
    const step = t > 6 ? TUNE.seekStepS : TUNE.stepS;
    this.seeking = true;
    try { this.runTimeline(); while (this.time < t - 1e-6) this.step(Math.min(step, t - this.time)); } finally { this.seeking = false; }
    this.prepare();
  }
  runTimeline() {
    for (const ev of this.timeline) if (!ev.fired && ev.t <= this.clock + 1e-9) {
      ev.fired = true;
      if (ev.name.startsWith('weather:')) this.weather(ev.name.slice(8), ev.o.k ?? 1, ev.o); else this.spawn(ev.name, ev.o);
    }
  }
  clear(o = {}) {
    const keep = o.keep === 'loops' ? e => e.loop : o.keep === 'weather' ? e => e.goal != null : typeof o.keep === 'function' ? o.keep : () => false;
    for (const e of [...this.live]) if (!keep(e)) this._end(e, true);
    for (let i = this.parts.live.length - 1; i >= 0; i--) if (!this.parts.live[i].owner) this.parts.kill(i);
    this.parts.events.length = 0;
    this.debris.clear(); this.marks.clear(); this.screenFx.clear(); this.draw._clear();
    for (const [id, e] of this.keyed) if (!e.alive) this.keyed.delete(id);
    for (const l of this.light.active) if (l.flash) this.light.remove(l);
    if (o.keep !== 'timeline') this.timeline = [];
  }

  // ------------------------------------------------------------ frame
  update(dt) { this.tick(dt); }
  tick(dt) {
    const t0 = performance.now();
    dt = Math.max(0, dt || 0) * this.timeScale; this.frame++; this.draw._next();
    for (const [id, e] of this.keyed) if (!e.alive || this.frame - e.touched > 2) { e.kill(); this.keyed.delete(id); }
    if (this.engine.fixedStep) {
      this.acc += dt; let n = 0;
      while (this.acc >= TUNE.stepS - 1e-7 && n++ < 600) { this.step(TUNE.stepS); this.acc -= TUNE.stepS; }
    } else if (dt > 0) { dt = Math.min(dt, 0.2); const n = Math.ceil(dt / TUNE.maxStepS - 1e-6); for (let i = 0; i < n; i++) this.step(dt / n); }
    this.prepare();
    this.cpuMs += (performance.now() - t0 - this.cpuMs) * 0.1;
  }
  beforeRender() {
    // the camera may have moved since the update
    const m = this.engine.camera.matrixWorld.elements, c = this.cam;
    this.engine.camera.updateMatrixWorld();
    if (this.backend && (this.built !== this.frame || Math.abs(this.light.exposure / (this.engine.impl?.exposure || this.light.exposure) - 1) > 0.03 || m[12] !== c.pos[0] || m[13] !== c.pos[1] || m[14] !== c.pos[2] || m[8] !== c.back[0] || m[10] !== c.back[2])) this.prepare();
  }
  readCamera() {
    const c = this.engine.camera; c.updateMatrixWorld(); const m = c.matrixWorld.elements, C = this.cam;
    for (let i = 0; i < 3; i++) { C.right[i] = m[i]; C.up[i] = m[4 + i]; C.back[i] = m[8 + i]; C.pos[i] = m[12 + i]; }
    this.camPos.set(m[12], m[13], m[14]);
  }
  step(dt) {
    this.readCamera();
    if (this.groundSpec === undefined) this.terrain = !!this.engine.services?.nature?.groundAt;
    if (this.windOverride || this.engine.env?.wind) this.windV.copy(this.windOverride || this.engine.env.wind);
    this.runTimeline();
    this.time += dt; this.clock = (this.clock || 0) + dt; this.lightBudget = 6;
    this.stepWeather(dt);
    for (const e of this.live.slice()) {
      if (!e.alive) continue;
      if (e.attached) {
        const st = inScene(e.root3d, this.engine.scene);
        if (st) e.seen = true; else if (e.seen && !e.o.keep) e.stop();
        e.userHidden = st === 'hidden' || e.o.visible === false;
      }
      this.current = e; e.track(); e.update(dt); this.current = null;
    }
    this.parts.step(dt); this.runEvents();
    this.debris.step(dt); this.marks.step(dt); this.screenFx.step(dt); this.light.update(dt);
    for (const e of this.live.slice()) if (e.alive && e.finished) this._end(e, false);
  }
  runEvents() {
    const ev = this.parts.events; if (!ev.length) return;
    for (const v of ev.splice(0)) {
      const e = v.owner; if (!e?.alive) continue;
      if (v.sub.chance != null && e.rand() > v.sub.chance) continue;
      if (v.sub.until != null && v.u > v.sub.until) continue;
      this.current = e;
      for (const L of [].concat(v.kind === 'trail' ? v.sub.emit : v.sub[v.kind])) {
        if (typeof L === 'string') this.spawn(L, { pos: [v.x, v.y, v.z], scale: e.scale * (v.sub.scale || 1), ...(e.o.color != null ? { color: e.o.color } : {}) });
        else if (L.type && L.type !== 'sprite') this.layer(L.type, e, L, { L, k: 1, from: v });
        else { const n = e.rand.count(e.rand.val(L.count, 1) * e.density(L)); for (let i = 0; i < n; i++) e.spawn(L, i, n, 1, v); }
      }
      this.current = null;
    }
  }
  // Advances only some effects' particles, for prewarming and per-effect seeks.
  _stepOwned(set, dt) {
    const has = set instanceof Set ? o => set.has(o) : o => o === set, mine = [], rest = [];
    for (const p of this.parts.live) (has(p.owner) ? mine : rest).push(p);
    this.parts.live = mine; this.parts.step(dt); this.parts.live = rest.concat(mine);
  }
  _stepOne(e, dt) {
    this.within(e, () => { e.track(); e.update(dt); });
    const set = new Set([e]);
    for (const c of this.live.slice()) if (c.parent === e && c.alive) { this.within(c, () => { c.track(); c.update(dt); }); set.add(c); }
    this._stepOwned(set, dt); this.runEvents();
    const all = this.debris.live, keep = all.filter(x => !set.has(x.owner));
    this.debris.live = all.filter(x => set.has(x.owner)); this.debris.step(dt); this.debris.live = keep.concat(this.debris.live);
    for (const l of this.light.active) if (l.flash && set.has(l.owner)) { l.age += dt; const u = l.age / l.life; if (u >= 1) { l.dead = true; l.cur = 0; } else l.cur = l.intensity * (1 - u) ** l.curve; }
    for (const c of set) if (c.alive && c.finished) this._end(c, false);
  }

  // Builds this frame's draw data.
  prepare() {
    this.readCamera(); this.built = this.frame;
    const cam = this.engine.camera, h = this.engine.height > 1 ? this.engine.height : this.engine.renderer?.domElement?.height || 720;
    this.light.readExposure();
    this.parts.clearImm(); this.ribbons.clear(); this.quads.clear(); this.decals.clear(); this.distorts.clear();
    this.ribbons.cam = this.cam.pos; this.ribbons.px = 2 / (cam.projectionMatrix.elements[5] * h); this.ribbons.gain = this.light.emit;
    this.trails.clear(); this.trails.cam = this.cam.pos; this.trails.px = this.ribbons.px; this.trails.gain = 1;
    for (const e of this.live) {
      if (!e.started || e.hidden || e.culled) continue;
      e.recipe.draw?.(e, this);
      if (e.draws) for (const d of e.draws) d(e, this);
    }
    this.draw._flush();
    this.screenFx.apply();
    if (this.backend) { this.parts.build(cam, h); this.backend.sync(this); }
  }

  setTier(q) {
    const old = this.q; this.q = this.tierFor(q);
    this.parts.resize(this.q.particles); this.ribbons.resize(this.q.ribbonVerts); this.trails.resize(this.q.ribbonVerts >> 1); this.debris.max = this.q.debris; this.marks.resize(this.q.marks); this.distorts.resize(this.q.distort);
    this.light.ensurePool(); this.backend?.setTier(this.q);
    if (old.texScale !== this.q.texScale && this.packs.size) { this.sheets.clear(); this._trimmed = true; this.settle(); }
  }
  stats() {
    const b = this.backend?.stats() || { calls: 0, tris: 0, texMB: 0 };
    let bytes = 0; for (const s of this.sheets.values()) bytes += s.bytes;
    return { effects: this.live.length, particles: this.parts.count, drawn: this.parts.n, debris: this.debris.live.length, marks: this.marks.list.length, lights: this.light.active.length, ...b, downloadKB: Math.round(bytes / 1024), cpuMs: +this.cpuMs.toFixed(3) };
  }
  // Moves this service, with everything live, onto the engine that replaces a failed one.
  async rebuild(next, old = this.engine) {
    if (this.disposed || next === old) return this;
    const sys = this.system || this, ids = [...this.packs.keys()];
    for (const l of this.light.active) { try { this.light.release(l); } catch { l.handle = null; } }
    try { this.backend?.dispose(); } catch { /* the old device may be gone */ }
    for (const f of this.fields) f.impl = null;
    for (const s of this.shells) s.impl = null;
    this.backend = null;
    old.remove?.(sys); if (old.services.fx === this) delete old.services.fx;
    this.engine = this.light.engine = next; this.light.scanT = -1e9; this.screenFx.was = true;
    if (!this.o.parent) next.scene.add(this.root);
    this.setTier(next.q);
    this.backend = (await this.makeBackend?.()) || null;
    next.services.fx = this; next.add(sys); this.light.ensurePool();
    if (this.backend) {
      for (const f of this.fields) this.backend.addField(f);
      for (const s of this.shells) this.backend.addShell(s);
      if (this.packs.has('core')) await this.backend.loadCore(this.packs.get('core'));
      this._trimmed = true;
      await this.load([...(this.o.load || []), ...ids]);
      await this.load(this.live.map(e => e.name));
    }
    this.light.update(0); this.prepare();
    return this;
  }
  dispose() {
    if (this.disposed) return;
    this.clear(); this.disposed = true; this.sheets.clear(); this.packs.clear(); this.light.dispose(); this.screenFx.dispose(); this.backend?.dispose();
    this.root.removeFromParent(); this.engine.remove?.(this.system || this);
    if (this.engine.services.fx === this) delete this.engine.services.fx;
  }
}
