// The object every kit module talks to. See tests/book-kit/CONTRACT.md.
import * as THREE from '../three.js';
import * as assets from './assets.js';
import { tierOf, normalizeTier } from './quality.js';
import { makeSample, hemisphereSH } from './lighting.js';
import { rng } from './util.js';
import { makePost } from './poststate.js';
import { makeGroup } from './view.js';

const families = { gl: new Map(), gpu: new Map() };
// family: (params, engine) => THREE.Material
export function registerMaterial(backend, family, make) { families[backend].set(family, make); }
export const hasMaterial = (backend, family) => families[backend].has(family);
export const materialFamilies = backend => [...families[backend].keys()];

// Returned where a backend lacks a feature, so callers need no checks.
const inert = (desc = {}) => ({
  enabled: false, inert: true, desc, intensity: 0, strength: 0, range: 0, position: new THREE.Vector3(), direction: new THREE.Vector3(0, -1, 0),
  color: new THREE.Color(), uniforms: {}, sample: null, set() { return this; }, lookAt() { return this; }, refresh() {}, remove() {}, dispose() {},
});

export class Engine {
  constructor(o = {}) {
    this.backend = o.backend || 'gl';
    this.embedded = !!o.embedded;
    this.options = o;
    this.renderer = o.renderer || null;
    this.scene = o.scene || new THREE.Scene();
    this.camera = o.camera || new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 2000);
    this.q = tierOf(normalizeTier(o.tier) || 'high');
    // `time` is the world clock and follows `timeScale`; `realTime` always runs.
    this.time = 0; this.timeScale = 1; this.realTime = 0; this.frame = 0; this.width = 1; this.height = 1; this.dpr = 1;
    this.fixedStep = !!o.fixedStep;           // deterministic capture
    this.random = rng(o.seed ?? 1);
    this.comfort = { shake: 1, flash: 1, motion: 1, dof: 1, ...(o.comfort || {}) };
    this.assets = assets;
    if (o.base) assets.configure({ base: o.base });
    if (o.rev) assets.configure({ rev: o.rev });
    assets.configure({ maxTex: this.q.tex, anisotropy: this.q.aniso });
    // Shared environment state. Writers: render, light, nature. Readers: everyone.
    this.env = {
      sunDir: new THREE.Vector3(0.4, 0.8, 0.45).normalize(), sunColor: new THREE.Color(1, 1, 1), sunIntensity: 3,
      sky: [1.2, 1.4, 1.8], ground: [0.4, 0.35, 0.3],
      fogColor: new THREE.Color(0.6, 0.65, 0.7), fogDensity: 0,
      wind: new THREE.Vector3(1, 0, 0.3), wet: 0, snow: 0, exposure: 1, indoor: false,
      rain: 0, dust: 0, glow: 1, cloud: 0, timeOfDay: 12, groundY: 0,
      exposureNow: 1, exposureSteady: 1, sh: hemisphereSH([1.2, 1.4, 1.8], [0.4, 0.35, 0.3]),
    };
    this.light = null;       // provider set by the light module: { sample(pos, out), ... }
    this.systems = [];       // { update?(dt, engine), beforeRender?(engine), setTier?(q), dispose?() }
    this.services = {};      // named cross-module services, e.g. services.fx, services.cast
    this.post = makePost();  // live full-screen channels, see core/poststate.js
    this.events = new Map();
    this.journal = { env: null, look: null, items: new Set(), irradiance: null };
    this.impl = o.impl || null;
    this.groups = new Map(); this._group = null;
    // Studio and tests find the engine here.
    if (o.expose ?? (this.fixedStep || query('trailer') !== null)) globalThis.__KIT__ = this;
  }

  material(family, params = {}) {
    const make = families[this.backend].get(family) || families[this.backend].get('standard');
    if (!make) throw new Error(`no material family ${family} for ${this.backend}`);
    const m = make(params, this); m.userData.family = family; return m;
  }
  add(system) { this.systems.push(system); return system; }
  remove(system) { const i = this.systems.indexOf(system); if (i >= 0) this.systems.splice(i, 1); }

  on(type, fn) { if (!this.events.has(type)) this.events.set(type, new Set()); this.events.get(type).add(fn); return () => this.events.get(type)?.delete(fn); }
  emit(type, data) { for (const fn of [...(this.events.get(type) || [])]) fn(data, this); }

  // Light at a world position for characters, creatures and loose props.
  lightAt(pos, out = makeSample()) {
    if (this.light) { out.live = false; return this.light.sample(pos, out); }
    if (this.impl?.sampleLight) return this.impl.sampleLight(pos, out);
    hemisphereSH(this.env.sky, this.env.ground, out.sh); out.keys = []; out.sun = 1; out.spec = 1; out.rim = null;
    return out;
  }
  // Short-lived light from effects. Backends pool these.
  flash(pos, color, intensity, range = 10, life = 0.15) { this.impl?.flash?.(pos, color, intensity, range, life); }

  // Scene lighting and look. Descriptors are documented in render/README.md.
  setEnvironment(desc, seconds = 0) { this.journal.env = desc; return this.impl?.setEnvironment?.(desc, seconds) ?? null; }
  updateEnvironment(desc, seconds = 0) { const r = this.impl?.updateEnvironment?.(desc, seconds) ?? null; if (r) this.journal.env = r; return r; }
  setLook(desc, seconds = 0) { this.journal.look = desc; return this.impl?.setLook?.(desc, seconds) ?? null; }
  updateLook(desc, seconds = 0) { const r = this.impl?.updateLook?.(desc, seconds) ?? null; if (r) this.journal.look = r; return r; }
  _track(kind, desc) {
    const h = this.impl?.[kind]?.(desc); if (!h) return inert(desc);
    const g = desc?.group ? (typeof desc.group === 'string' ? this.group(desc.group) : desc.group) : this._group;
    if (g) g.add(h);
    if (this.backend === 'gpu') {
      const rec = { kind, desc, h }; this.journal.items.add(rec);
      const rm = h.remove?.bind(h); h.remove = () => { this.journal.items.delete(rec); rm?.(); };
    }
    return h;
  }
  addLight(desc) { return this._track('addLight', desc); }
  addProbe(desc) { return this._track('addProbe', desc); }
  addVolume(desc) { return this._track('addVolume', desc); }
  addReflector(desc) { return this._track('addReflector', desc); }
  setIrradiance(vol) { this.journal.irradiance = vol; return this.impl?.setIrradiance?.(vol) ?? null; }
  lightObject(obj, opts) { return this.impl?.lightObject?.(obj, opts) ?? inert(opts); }
  // Lights, probes, volumes and reflectors suspended and resumed together. The same name returns the same group.
  group(name = '', o) { if (typeof name === 'object' && name) { o = name; name = o.name || ''; } let g = name && this.groups.get(name); if (!g) { g = makeGroup(this, name, o); if (name) this.groups.set(name, g); } else if (o?.root) g.root = o.root; return g; }
  setScale(k) { this.journal.scale = k; this.impl?.setScale?.(k); }
  get scale() { return this.impl?.scale ?? this.journal.scale ?? 1; }
  setCutaway(desc) { this.journal.cutaway = desc || null; this.impl?.setCutaway?.(desc || null); }
  // A second camera rendered into a texture: { texture, render(), resize(w, h), dispose() }.
  view(desc = {}) { return this.impl?.view?.(desc) ?? { ...inert(desc), texture: null, render() {}, resize() {} }; }
  // Per-object motion vectors: { keep, reactive }. Returns { remove() }.
  trackMotion(obj, opts) { return this.impl?.trackMotion?.(obj, opts) ?? inert(opts); }
  // Live override of look.character: { fill, rim, closeUp, limit, dir } or null.
  setCharacterLight(desc) { this.impl?.setCharacterLight?.(desc || null); }
  setSubject(target, opts) { this.impl?.setSubject?.(target, opts); }
  setFocus(desc) { this.impl?.setFocus?.(desc); }
  pulse(name, amount = 1, seconds = 0.3, color) { this.impl?.pulse?.(name, amount, seconds, color); }
  addPass(desc) { return this.impl?.addPass?.(desc) ?? inert(desc); }
  async prepare(root) { await this.impl?.prepare?.(root); return this; }
  cut() { this.impl?.cut?.(); }
  clearScene() { for (const g of this.groups.values()) g.items.clear(); this.journal.items.clear(); this.journal.irradiance = null; this.impl?.clearScene?.(); }
  stats() { return this.impl?.stats?.() ?? { backend: this.backend, tier: this.q.name }; }
  async capture(type = 'image/jpeg', opts) {
    if (this.impl?.capture) return this.impl.capture(type, opts);
    this.render(0); return this.renderer?.domElement?.toDataURL?.(type, opts?.quality ?? 0.92) ?? null;
  }

  setTier(name) {
    this.q = tierOf(normalizeTier(name) || this.q.name);
    assets.configure({ maxTex: this.q.tex, anisotropy: this.q.aniso });
    this.impl?.setTier?.(this.q); for (const s of this.systems) s.setTier?.(this.q);
    this.emit('tier', this.q);
  }
  resize(w, h, dpr = 1) {
    this.width = w; this.height = h; this.dpr = dpr; this.impl?.resize?.(w, h, dpr);
    if (this.camera.isPerspectiveCamera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.emit('resize', { width: w, height: h, dpr });
  }
  // Advances time without drawing. Systems receive world time; the backend also gets unscaled time.
  update(dt) { const w = dt * (this.timeScale ?? 1); this.time += w; this.realTime += dt; this.frame++; for (const s of this.systems) s.update?.(w, this); this.impl?.update?.(w, dt); }
  render(dt = 0) { if (dt) this.update(dt); for (const s of this.systems) s.beforeRender?.(this); this.impl?.render?.(dt); }
  dispose() { if (globalThis.__KIT__ === this) globalThis.__KIT__ = null; this.emit('dispose'); for (const s of this.systems.splice(0)) s.dispose?.(); this.impl?.dispose?.(); this.events.clear(); }
}

function query(k) { return typeof location !== 'undefined' ? new URLSearchParams(location.search).get(k) : null; }

function swapCanvas(o) {
  if (o.replaceCanvas) {
    const old = o.canvas, c = o.replaceCanvas(old);
    if (c && c !== old && old?.getAttribute) { // keep what tests and styles look for
      for (const a of old.attributes || []) if ((a.name === 'id' || a.name === 'class' || a.name.startsWith('data-')) && !c.hasAttribute(a.name)) c.setAttribute(a.name, a.value);
    }
    if (c) return c;
  }
  const old = o.canvas; if (!old?.cloneNode) return old;
  const c = old.cloneNode(false); old.replaceWith?.(c); return c;
}

// createEngine({ canvas, tier, backend: 'auto'|'gl'|'gpu', ... }) owns the frame.
export async function createEngine(o = {}) {
  const forced = query('gfx'), qt = normalizeTier(query('tier'));
  if (qt) o = { ...o, tier: qt };
  const want = forced === 'webgpu' || forced === 'gpu' ? 'gpu' : forced === 'webgl' || forced === 'gl' ? 'gl' : forced === 'auto' ? 'auto' : o.backend || 'auto';
  if (want !== 'gl') {
    const g = { ...o };
    try {
      const gpu = await import('../webgpu/index.js');
      if (await gpu.supported(g, want === 'gpu')) return await gpu.create(g);
    } catch (e) { console.warn('kit: WebGPU unavailable, using WebGL2', e); o = { ...o, fallbackReason: String(e?.message || e) }; }
    if (g.canvasUsed || o.canvasUsed) o = { ...o, canvas: swapCanvas(o) };
  }
  return (await import('../render/index.js')).create(o);
}

// Replaces a failed gpu engine with a gl one. Scene-level state is replayed; materials are not portable,
// so systems recreate theirs in rebuild(next, old) and the host in o.onFallback(reason, next, old).
export async function fallbackToGL(engine, reason = 'device lost') {
  if (engine.backend === 'gl' || engine.fallingBack) return engine.fallingBack || engine;
  engine.fallingBack = (async () => {
    const o = { ...engine.options, backend: 'gl', tier: engine.q.name, fallbackReason: String(reason) };
    o.canvas = swapCanvas({ ...o, canvas: o.canvas || engine.renderer?.domElement });
    delete o.scene; delete o.impl; delete o.renderer;
    const next = await (await import('../render/index.js')).create({ ...o, camera: engine.camera, comfort: engine.comfort });
    next.resize(engine.width, engine.height, engine.dpr);
    const j = engine.journal;
    if (j.env) next.setEnvironment(j.env);
    if (j.look) next.setLook(j.look);
    if (j.irradiance) next.setIrradiance(j.irradiance);
    for (const { kind, desc, h } of j.items) {
      const n = next[kind](h.source || desc);
      if (kind === 'addLight' && h.position) { n.position.copy(h.position); n.direction?.copy(h.direction); n.intensity = h.intensity; n.enabled = h.enabled; }
    }
    Object.assign(next.post, engine.post); next.time = engine.time; next.timeScale = engine.timeScale; next.realTime = engine.realTime; next.light = engine.light;
    if (j.cutaway) next.setCutaway(j.cutaway);
    if (j.scale) next.setScale(j.scale);
    for (const c of [...engine.scene.children]) if (!c.userData?.kitInternal) next.scene.add(c);
    for (const s of engine.systems) await s.rebuild?.(next, engine);
    engine.emit('fallback', next);
    await o.onFallback?.(String(reason), next, engine);
    try { engine.dispose(); } catch { /* the device is already gone */ }
    return next;
  })();
  return engine.fallingBack;
}

// attachEngine({ renderer, scene, camera, tier }) embeds kit modules in a host's WebGLRenderer.
export async function attachEngine(o) { return (await import('../render/index.js')).attach(o); }
