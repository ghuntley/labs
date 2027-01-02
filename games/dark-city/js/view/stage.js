// Draws what the director simulates.
import { Rig } from './camera.js';
import { goalMark, Missiles } from './marks.js';
import { signCanvas, pictureCanvas, imageFor, imageCanvas } from './art.js';
import { bytes } from '../core/assets.js';
import { F } from '../core/feel.js';
import { clamp, damp, hash } from '../core/util.js';
import { thingPos } from '../core/kit.js';
import { createCityView, vehicle, streetProp, createVista } from '../city/view.js';

const TALK = { angry: 'talkAngry', furious: 'talkAngry', defiant: 'talkAngry', sad: 'talkSad', grief: 'talkSad', guilty: 'talkSad', weary: 'talkSad', anxious: 'talkNervous', fear: 'talkNervous', panic: 'talkNervous', pleading: 'talkNervous', manic: 'talkAngry' };
const pictures = new Map();
// Decodes a picture file once; keeps the most recent few.
function picture(src) {
  if (!pictures.has(src)) {
    pictures.set(src, bytes(src).then(async b => { const i = new Image(), u = URL.createObjectURL(new Blob([b], { type: src.endsWith('.png') ? 'image/png' : src.endsWith('.jpg') ? 'image/jpeg' : 'image/webp' })); i.src = u; try { await i.decode(); } finally { URL.revokeObjectURL(u); } return i; }));
    if (pictures.size > 24) pictures.delete(pictures.keys().next().value);
  }
  return pictures.get(src);
}
function visions(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { for (const x of o) visions(x, out); return out; }
  if (typeof o.vision === 'string') out.add(o.vision);
  for (const k in o) if (k !== 'set') visions(o[k], out);
  return out;
}
// Effects a scene may call for, to warm up while it loads.
function swaps(o, out = []) {
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { for (const x of o) swaps(x, out); return out; }
  if (Array.isArray(o.swap)) out.push(o.swap);
  for (const k in o) if (k !== 'set') swaps(o[k], out);
  return out;
}
function effectsIn(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (Array.isArray(o)) { for (const x of o) effectsIn(x, out); return out; }
  if (Array.isArray(o.fx)) out.add(o.fx[0]); else if (typeof o.fx === 'string') out.add(o.fx);
  if (typeof o.burst === 'string') out.add(o.burst);
  if (o.debris) out.add(o.kind || 'brick');
  if (o.shatter) { out.add('shatter'); out.add(o.kind || 'glass'); }
  if (typeof o.weather === 'string') out.add(o.weather);
  if (['tune', 'shape', 'oppose', 'clash'].includes(o.k)) for (const n of ['beam', 'aura', 'ripple', 'pulse']) out.add(n);
  if (['fight', 'duel', 'shift'].includes(o.k)) for (const n of ['beam', 'aura', 'shield', 'shockwave', 'tuneHit', 'debris', 'alienDeath']) out.add(n);
  for (const k in o) if (k !== 'set') effectsIn(o[k], out);
  return out;
}
const KNOCK = { glass: 'glassBreak', wood: 'woodBreak', metal: 'thud', brick: 'brickHit', stone: 'debris' };
const safe = (p, what) => Promise.resolve(p).catch(e => { console.warn(what, e?.message || e); return null; });

export class Stage {
  constructor(R, { cast, fx, props, audio, perform, baker }) {
    Object.assign(this, { R, THREE: R.THREE, cast, fx, props, audio, perform, baker });
    this.shot = { mode: 'follow', key: '', cine: 0, subject: null, others: [], light: undefined, cut: false, at: [0, 0, 0] };
    this.rig = new Rig(); this.figs = new Map(); this.things = new Map(); this.hooks = []; this.v3 = new R.THREE.Vector3();
    this.flashK = 0; this.flashC = 0xffffff; this.fadeIn = 0; this.time = 0; this.extra = []; this.loops = {}; this.rocks = new Map(); this.texCache = new Map();
    this.post = {};
    this.rig.comfort = R.settings;
    const figOf = a => { const r = this.figs.get(a.id); return r?.a === a ? r.fig : null; };
    this.rig.hat = a => { const f = figOf(a); return typeof f?.hat === 'boolean' ? f.hat : undefined; };
    this.rig.cab = a => !!figOf(a)?.ride?.closed;
    this.rig.hand = a => { const f = figOf(a); if (!f?.bone) return null; const e = f.bone('handR', this.eyeV ||= new R.THREE.Vector3()); return [e.x, e.y, e.z]; };
    // Where a figure's eyes really are, for framing.
    this.rig.eyes = a => {
      const r = this.figs.get(a.id), f = r?.fig; if (!f?.bone || r.a !== a) return null;
      if (r.warped !== a.warped || r.model !== a.model || r.posed !== a.pose) { this.syncActor(a, 1 / 60); if (this.figs.get(a.id)?.fig !== f) return null; }
      if (!f.root.visible) return null;
      const e = f.bone('head', this.eyeV ||= new R.THREE.Vector3());
      return Math.abs(e.y - a.p[1]) < 3.5 && Math.hypot(e.x - a.p[0], e.z - a.p[2]) < 2 ? [e.x, e.y, e.z] : null;
    };
    if (fx.setColliders && audio.city) fx.onImpact = (kind, pos, v, r) => {
      if (v < 4 || r < 0.08 || this.time - (this.knockT || 0) < 0.12) return;
      this.knockT = this.time; audio.sfx(kind === 'glass' ? 'debris' : KNOCK[kind] || 'debris', { pos, vol: clamp(v / 14, 0.15, 0.6) * clamp(r * 3, 0.4, 1), rate: clamp(1.3 - r, 0.7, 1.3) });
    };
  }

  // ---------------------------------------------------------------- building
  async load(g) {
    this.clear();
    const R = this.R, k = g.kit, token = this.token = {};
    this.cleanups = []; this.vistas = []; this.fires = 0; this.auraK = null;
    this.g = g; this.sceneN = g.sceneN;
    const root = this.root = new this.THREE.Group(); R.world.add(root);
    R.beginSet({ id: g.setId, opts: g.scene.opts || {}, chapter: g.chapter?.id, scene: g.scene.id, look: g.look, interior: k.interior, bounds: k.bounds, env: k.def.env, lookOver: k.def.lookOpts });
    R.setLook(g.look, k.def.lookOpts || {}, 0); this.look = g.look;
    if (this.fx.setColliders) { // debris meets walls but not the edge of the play area
      const W = g.world;
      this.fx.setGround({ solids: W.solids, floor: (x, z, y) => W.floor(x, z, y ?? 1e4), collide: (p, r, h, s) => { const b = W.bounds; W.bounds = null; const hit = W.collide(p, r, h, s); W.bounds = b; return hit; } });
    } else this.fx.setGround?.((x, z, y) => g.world.floor(x, z, y ?? 1e4));
    const all = [...k.ops, ...Object.values(k.things).flatMap(t => t.ops)];
    const mats = [...new Set([...all.filter(o => o.mat && typeof o.mat === 'string').map(o => o.mat), ...(k.def.mats || [])])];
    const pids = [...new Set([...all.filter(o => o.t === 'prop').map(o => o.id), ...(k.def.props || [])])];
    const changes = swaps(g.scene.beats, swaps(g.scene.init));
    const models = [...new Set([...g.actors.values()].map(a => a.model).concat(g.scene.preload || [], changes.map(c => c[1])))];
    this.seen = {};
    const vis = R.q.level ? [...visions(g.scene.beats), ...visions(g.scene.init)].map(v => { const f = imageFor(v, 0, 0, true); return f && safe(picture(f.src), v).then(i => { if (i && token === this.token) this.seen[v] = { i, f }; }); }) : [];
    const warm = R.q.level && this.fx.preload ? [...effectsIn(g.scene.beats)].filter(n => !(this.warmed ||= new Set()).has(n)) : [];
    if (warm.length) { warm.forEach(n => this.warmed.add(n)); await safe(this.fx.preload(warm), 'fx'); }
    const info = { id: g.setId, set: g.setId, opts: g.scene.opts || {}, chapter: g.chapter?.id, scene: g.scene.id, look: g.look, game: g, models };
    await Promise.all([...vis, safe(this.perform?.load?.(info), 'perform'), safe(this.baker?.load?.(info), 'bake'), safe(this.cast.crowds?.load?.(info), 'crowd'), safe(this.fx.load?.(info), 'fx'), safe(R.preload?.(mats), 'materials'), safe(this.props.preload?.(pids), 'props'), safe(this.cast.preload?.(models), 'cast'), k.def.load && safe(Promise.resolve().then(() => k.def.load(R, g)), 'set')]);
    if (token !== this.token) return;
    this.ctx = { THREE: this.THREE, R, root, fx: this.fx, props: this.props, cast: this.cast, perform: this.perform, city: g.city, game: g, kit: k, stage: this, vehicle: (kind, o) => vehicle(R, kind, o), streetProp: (kind, o) => streetProp(R, kind, o) };
    const jobs = [];
    if (g.city) jobs.push(safe(createCityView(R, g.city, { parent: root, fx: this.fx, streets: true, traffic: !k.interior, ...k.cityOpts }), 'city').then(v => { if (token === this.token) this.cityView = v; else v?.dispose(); }));
    const decals = R.decals ? [] : null;
    for (const o of k.ops) { if (decals && o.t === 'decal' && !o.color && !o.emit && o.opacity === undefined) { decals.push(o); continue; } const j = this.build(o, root); if (j) jobs.push(j); }
    if (decals?.length) try { R.decals(decals, { parent: root }); } catch (e) { console.warn('decals', e.message); }
    for (const th of Object.values(k.things)) jobs.push(this.buildThing(th));
    for (const a of g.actors.values()) jobs.push(this.figure(a));
    // Changes of costume wait in the wings, so that nobody vanishes while one is made.
    this.spares = new Map();
    for (const [who, model] of changes) {
      const a = who === 'me' ? g.me : g.actors.get(who), key = a && `${a.id}/${model}`;
      if (!a || model === a.model || this.spares.has(key)) continue;
      this.spares.set(key, null);
      jobs.push(safe(this.cast.create(model, { hero: a === g.me }), model).then(fig => { if (!fig) return; if (token !== this.token) return fig.dispose(); fig.root.visible = false; root.add(fig.root); this.spares.set(key, fig); }));
    }
    await Promise.all(jobs);
    if (token !== this.token) return;
    if (k.def.ready) await safe(Promise.resolve().then(() => k.def.ready(this.ctx)), 'ready');
    if (token !== this.token) return;
    this.batch(root);
    this.syncThings(0);
    for (const a of g.actors.values()) this.syncActor(a, 0.016);
    if (this.perform?.attach) { await safe(Promise.resolve().then(() => this.perform.attach(this.ctx)), 'perform'); if (token !== this.token) return; }
    if (this.fx.attach) { await safe(Promise.resolve().then(() => this.fx.attach(this.ctx)), 'fx'); if (token !== this.token) return; }
    await safe(R.endSet(), 'endSet');
    await safe(R.ready?.(), 'ready');
    this.fx.weather?.(g.weather || null, g.weather ? 1 : 0); this.weather = g.weather;
    if (g.city && this.audio.city && !k.interior) this.cityVoice = this.audio.city(g.city, { vol: 0.8 });
    this.fadeIn = 1; this.loaded = true;
  }

  clear() {
    this.token = null; this.loaded = false;
    for (const h of this.hooks) try { h.dispose?.(); } catch (e) { console.warn(e); }
    try { this.perform?.clear?.(); } catch (e) { console.warn(e); }
    for (const f of this.figs.values()) { f.fig?.dispose(); f.old?.dispose(); }
    for (const f of this.spares?.values() || []) f?.dispose();
    this.spares = new Map();
    for (const c of this.cleanups || []) try { c(); } catch (e) { console.warn(e); }
    this.hooks = []; this.cleanups = []; this.figs.clear(); this.things.clear(); this.rocks.clear(); this.extra = [];
    this.cityView?.dispose(); this.cityView = null; this.vistas = [];
    this.beam?.stop(); this.beam = null; this.beam2?.stop(); this.beam2 = null; this.aura?.stop(); this.aura = null; this.ward?.stop(); this.ward = null; this.guard?.stop(); this.guard = null;
    for (const l of Object.values(this.loops)) l?.stop(); this.loops = {}; this.cityVoice?.stop(); this.cityVoice = null;
    this.fx.clear?.();
    if (this.root) { this.root.traverse(o => { if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) { o.material.map?.dispose(); o.material.dispose(); } }); this.root.removeFromParent(); }
    this.root = null; this.vis?.removeFromParent(); this.visBack?.removeFromParent(); this.visK = null; if (this.vis) this.vis.material.opacity = 0; this.R.clearSet(); this.ghost?.removeFromParent(); this.ghost = null;
  }
  later(f) { (this.cleanups ||= []).push(f); }

  mat(o) {
    if (o.glow) return this.R.glow(o.glow, o.k ?? 2);
    if (typeof o.mat !== 'string') return o.mat;
    const m = { ...(o.m || {}) }; if (o.color !== undefined) m.color = o.color;
    return this.R.material(o.mat, m);
  }
  put(obj, o, parent) { obj.position.set(o.x, o.y, o.z); obj.rotation.order = 'YXZ'; obj.rotation.set(o.rx || 0, o.yaw || 0, o.rz || 0); if (o.s) obj.scale.setScalar(o.s); parent.add(obj); return obj; }

  build(o, parent, th) {
    const { THREE, R } = this;
    switch (o.t) {
      case 'box': {
        const m = R.box(o.w, o.h, o.d, this.mat(o), o.geo || (o.bevel !== undefined ? { bevel: o.bevel } : undefined));
        const g = new THREE.Group(); m.position.y = o.h / 2; g.add(m); this.put(g, o, parent);
        if (o.noShadow || o.glow) m.castShadow = false;
        if (o.reflect) R.reflector?.(m, o.reflect === true ? {} : o.reflect);
        if (!th && !o.keep && !o.reflect) m.userData.batch = true;
        return;
      }
      case 'cyl': {
        let geo;
        if (R.geo?.cylinder) geo = R.geo.cylinder(o.r2, o.r, o.h, { seg: o.seg, open: !!o.open, bevel: o.bevel });
        else { geo = new THREE.CylinderGeometry(o.r2, o.r, o.h, o.seg || (o.r > 2 ? 40 : 18), 1, !!o.open); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.r * 6.28, uv.getY(i) * o.h); }
        const m = new THREE.Mesh(geo, this.mat(o)); m.userData.own = true; m.castShadow = m.receiveShadow = R.q.shadows > 0 && !o.glow;
        if (!th && !o.keep) m.userData.batch = true;
        const g = new THREE.Group(); m.position.y = o.h / 2; g.add(m); this.put(g, o, parent); return;
      }
      case 'ball': {
        const m = new THREE.Mesh(R.geo?.sphere ? R.geo.sphere(o.r) : new THREE.SphereGeometry(o.r, 20, 14), this.mat(o)); m.userData.own = true; m.castShadow = R.q.shadows > 0; if (!th && !o.keep) m.userData.batch = true;
        this.put(m, o, parent); if (o.sy) m.scale.y = o.sy; return;
      }
      case 'prop': return safe(this.props.get(o.id, { variant: o.variant, color: o.color, seed: o.seed ?? hash(`${o.x},${o.z}`) % 1000, dynamic: !!th || !!o.keep, ...(o.o || {}) }), o.id).then(m => {
        if (!m) return; this.put(m, o, parent);
        if (m.userData.dispose) this.later(() => m.userData.dispose());
        if (o.state) m.userData.set?.(o.state);
        if (o.glowOn) m.userData.illuminate?.(o.glowOn === true ? {} : o.glowOn);
        o.ready?.(m, this.ctx);
        if (th) (th._props ||= []).push(m);
      });
      case 'street': return safe(streetProp(R, o.id, o), o.id).then(m => { if (!m) return; const g = new THREE.Group(); g.add(m); this.put(g, o, parent); if (th && th.drive) th._props.push(m); });
      case 'car': return safe(vehicle(R, o.id, th && o.clearGlass === undefined ? { ...o, clearGlass: true } : o), o.id).then(m => { if (!m) return; this.put(m, o, parent); if (th) th._car = m; else m.userData.update?.(0, { speed: 0, lights: o.lights ? 1 : 0 }); });
      case 'model': return safe(R.model(o.path, { ...(o.o || {}), ...(th ? { dynamic: true } : {}) }), o.path).then(m => { if (m) { this.put(m, o, parent); if (o.batch && !th) m.userData.batch = true; o.ready?.(m, this.ctx); } });
      case 'clutter': { if (R.q.level === 0) return; const { t, theme, area, y, ...c } = o; return safe(this.props.clutter?.(theme, area, { seed: hash(this.g.setId) % 997, avoid: this.g.world.solids, floor: y, ...c, density: (o.density || 1) * (R.q.level < 2 ? 0.5 : 1) }), 'clutter').then(m => { if (m) { m.position.y = o.y; parent.add(m); if (m.userData.dispose) this.later(() => m.userData.dispose()); } }); }
      case 'sign': return this.sign(o, parent);
      case 'pic': return this.pic(o, parent, th);
      case 'light': { const { t, ...l } = o; const h = R.light({ ...l, parent }); if (h) { this.later(() => h.remove?.()); if (th) (th._lights ||= []).push({ h, i: l.intensity }); } return; }
      case 'shaft': { const h = R.shaft?.(th ? { ...o, parent } : o); if (h) this.later(() => h.remove?.()); return; }
      case 'decal': { const m = R.decal?.(o.kind, o.pos, o.normal, o.size, th ? { ...o, parent } : o); if (m && th && m.parent !== parent) parent.add(m); return; }
      case 'emit': { const h = this.fx.emit(o.kind, { pos: o.pos, size: o.size, rate: o.rate, color: o.color, dir: o.dir, parent: th ? parent : undefined, ...(o.o || {}) }); if (h) this.later(() => h.stop()); if (o.kind === 'fire' && !th && this.audio.city && (this.fires = (this.fires || 0) + 1) <= 3) { const l = this.audio.loop('fire', { pos: o.pos, vol: 0.5, power: clamp((+o.size || 1) / 4, 0.2, 1) }); if (l) this.later(() => l.stop()); } return; }
      case 'water': { const { t, kind, ...w } = o; const h = this.fx.water({ ...w, kind, parent, ...o.o }); if (h) { this.later(() => h.remove()); if (th) th._water = h; } return; }
      case 'crowd': { const n = Math.min(o.n, this.cast.crowdCap ?? R.q.crowd); if (!n) return; return safe(this.cast.crowd(n, { seed: 7, ...o, asked: o.n, staged: true }), 'crowd').then(c => { if (!c) return; parent.add(c.root); const cs = { frozen: false, game: this.g, camera: R.camera, avoid: [] }; this.hooks.push({ update: dt => { cs.frozen = this.g.frozen; cs.avoid.length = 0; for (const a of this.g.actors.values()) if (a.show) cs.avoid.push(a.p); c.update(dt, cs); }, dispose: () => c.dispose() }); }); }
      case 'vista': return safe(createVista(R, o.kind, { ...o, parent }), o.kind).then(v => { if (!v) return; if (o.fit) { // bring a vista of unknown size to the radius the shots were framed for
        v.set({ ...(o.init || {}) }); v.update(0, R.camera); v.root.updateMatrixWorld(true);
        const bb = new this.THREE.Box3(); v.root.traverse(m => { if (m.isMesh && m.geometry) { m.geometry.computeBoundingBox?.(); const b = m.geometry.boundingBox; if (b && !b.isEmpty()) { const w = (m.isInstancedMesh ? (m.computeBoundingBox(), m.boundingBox) : b).clone().applyMatrix4(m.matrixWorld); if (w.max.x - w.min.x < 1e5) bb.union(w); } } });
        const rad = bb.isEmpty() ? 0 : Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2;
        if (rad > 0) v.root.scale.setScalar(o.fit / rad);
      }
      if (o.at) v.root.position.set(...o.at); if (o.s) v.root.scale.setScalar(o.s); if (o.yaw) v.root.rotation.y = o.yaw; this.vistas.push(v); this.hooks.push({ update: dt => { v.set({ ...(o.init || {}), ...this.g.vista }); v.update(dt, R.camera); }, dispose: () => v.dispose() }); });
      case 'draw': {
        const g = new THREE.Group(); parent.add(g);
        return safe(Promise.resolve().then(() => o.fn({ ...this.ctx, root: g, thing: th })), 'draw').then(h => { if (h) { this.hooks.push(h); if (th) (th._hooks ||= []).push(h); } });
      }
    }
  }

  // Merges static boxes that share a material, when the renderer offers it.
  batch(root) { try { this.R.batch?.(root); } catch (e) { console.warn('batch', e.message); } }

  tex(c) { const t = new this.THREE.CanvasTexture(c); t.colorSpace = this.THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  sign(o, parent) {
    const { THREE } = this, { c, aspect } = signCanvas(o.text, o), h = o.h || 0.5, w = o.w || h * aspect;
    const t = this.tex(c), lit = o.lit ?? (o.neon ? 2.5 : 0);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, transparent: o.bg === null, emissive: lit ? 0xffffff : 0, emissiveMap: lit ? t : null, emissiveIntensity: lit, side: o.double ? THREE.DoubleSide : THREE.FrontSide, depthWrite: o.bg !== null });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.userData.own = m.userData.ownMat = true;
    this.put(m, o, parent);
  }
  pic(o, parent, th) {
    const { THREE } = this, px = o.px || (Math.max(o.w, o.h) > 4 ? 1024 : Math.max(o.w, o.h) < 0.6 ? 256 : 512);
    const res = this.R.q.level < 2 ? Math.min(px, 512) : px;
    const [u, v, cu, cv] = o.crop || [0, 0, 1, 1], aspect = (o.w / cu) / (o.h / cv), seed = o.seed || (o.crop ? 1 : hash(String(o.x) + o.z) % 100);
    const file = o.src ? { src: o.src, over: o.over, fit: o.fit } : imageFor(o.kind, seed, aspect);
    const make = (kind, s, r, f = imageFor(kind, s, aspect)) => {
      if (!f || !this.R.q.level) return Promise.resolve(this.tex(pictureCanvas(kind, aspect, s, r)));
      return safe(picture(f.src), f.src).then(i => this.tex(i ? imageCanvas(i, aspect, s, Math.min(r * 2, this.R.q.level < 2 ? 512 : 2048), f.over, f.fit) : pictureCanvas(kind, aspect, s, r)));
    };
    const t = this.tex(file && this.R.q.level ? Object.assign(document.createElement('canvas'), { width: 4, height: 4 }) : pictureCanvas(o.kind, aspect, seed, res));
    if (o.crop) { t.offset.set(u, v); t.repeat.set(cu, cv); } // one piece of a larger picture
    const job = file && this.R.q.level ? safe(picture(file.src), file.src).then(i => { const r = Math.min(Math.max(res, o.px || 0) * (o.crop ? 2 : 1.5), this.R.q.level < 2 ? 768 : 2048); t.dispose(); t.image = i ? imageCanvas(i, aspect, seed, Math.round(r), file.over, file.fit) : pictureCanvas(o.kind, aspect, seed, res); t.needsUpdate = true; }) : undefined;
    const clear = o.clear ?? (o.kind === 'spiral' || o.kind === 'scrawl' || o.kind === 'clock');
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.8, transparent: clear, depthWrite: !clear, polygonOffset: true, polygonOffsetFactor: -2, emissive: o.lit ? 0xffffff : 0, emissiveMap: o.lit ? t : null, emissiveIntensity: o.lit || 0, side: THREE.DoubleSide });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), mat); m.userData.own = m.userData.ownMat = true;
    this.put(m, o, parent);
    if (th && o.slides) {
      let cur = -1; const cache = [];
      const show = tx => { mat.map = tx; if (o.lit) mat.emissiveMap = tx; mat.needsUpdate = true; };
      const all = o.slides.map((s, i) => make(s, i + 1, Math.min(px, this.R.q.level < 2 ? 384 : px)).then(tx => { cache[i] = tx; if (cur === i) show(tx); }));
      (th._hooks ||= []).push({ set: v => { const i = clamp(Math.round(v), 0, o.slides.length - 1); if (i === cur) return; cur = i; if (cache[i]) show(cache[i]); } });
      this.later(() => cache.forEach(c => c?.dispose()));
      return Promise.all([job, ...all]);
    }
    return job;
  }

  async buildThing(th) {
    const { THREE } = this, g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); g.userData.dynamic = true;
    th._props = []; th._lights = []; th._hooks = []; th._car = null; th._water = null;
    this.root.add(g);
    const rec = { g, inner, th, v: -1 }; this.things.set(th.name, rec);
    await Promise.all(th.ops.map(o => this.build(o, inner, th)));
  }
  syncThings(dt) {
    for (const r of this.things.values()) {
      const { g, inner, th } = r, v = th.v;
      g.visible = th.show;
      const p = thingPos(th, this._p ||= [0, 0, 0]);
      g.position.set(p[0], p[1], p[2]); g.rotation.y = th.yaw + (th.on && th.spin !== false ? (this.g.city.get(th.on)?.yaw || 0) : 0);
      if (th.grip) { g.position.x += Math.sin(this.time * 60) * 0.01; }
      if (th.turn) inner.rotation.set(th.turn[0] * v, th.turn[1] * v, th.turn[2] * v);
      if (th.swing && !r.own) { const a = th.swing * v; inner.rotation.y = a; inner.position.set(-th.hinge + Math.cos(a) * th.hinge, 0, -Math.sin(a) * th.hinge); }
      if (th.scale) { const s = Array.isArray(th.scale) ? th.scale : [th.scale, th.scale, th.scale], f = th.scale0 ?? 1; inner.scale.set(f + (s[0] - f) * v, f + (s[1] - f) * v, f + (s[2] - f) * v); }
      if (th.bob) inner.position.y = Math.sin(this.time * 1.3 + p[0]) * th.bob;
      if (v !== r.v) {
        r.v = v;
        for (const m of th._props) {
          const own = th.swing && m.userData.parts && Object.keys(m.userData.parts).length; // a door that swings its own leaf
          if (own) { r.own = true; inner.rotation.y = th.swing > 0 ? Math.PI : 0; inner.position.set(0, 0, 0); }
          m.userData.set?.(typeof th.drive === 'function' ? th.drive(v) : th.drive === false ? {} : th.lamp ? { on: v } : th.move || th.turn || th.scale ? {} : { open: v, t: v });
        }
        if (th.lamp) for (const l of th._lights) l.h.set({ intensity: l.i * v });
        for (const h of th._hooks) h.set?.(v, th);
        if (th._water && th.level) th._water.set({ level: th.level[0] + (th.level[1] - th.level[0]) * v });
      }
      if (th._car) { const s = r.drive ||= {}; s.speed = th.speed || 0; s.lights = th.lights ?? 1; s.door = th.doorOpen || 0; s.doorSide = th.doorSide; s.steer = th.steer; s.beacon = th.beacon; s.cabin = th.cabin; s.row = th.row; th._car.userData.update?.(dt, s); }
    }
  }

  // ---------------------------------------------------------------- people
  async figure(a, old = null) {
    const rec = { a, model: a.model, fig: null, old, warped: -1, held: null, s: {} };
    this.figs.set(a.id, rec);
    const fig = await safe(this.cast.create(a.model, { hero: a === this.g.me }), a.model);
    if (this.figs.get(a.id) !== rec) { fig?.dispose(); return; }
    rec.old?.dispose(); rec.old = null;
    if (!fig) return;
    rec.fig = fig; this.root.add(fig.root);
    if (this.loaded) this.syncActor(a, 0.016);
  }
  change(a, r) {
    const key = `${a.id}/${a.model}`, spare = this.spares.get(key), old = r.fig || r.old;
    if (!spare) { this.figure(a, old); return; }
    this.spares.delete(key);
    if (r.fig) { if (r.held) r.fig.hold?.(null); r.fig.root.visible = false; this.spares.set(`${a.id}/${r.model}`, r.fig); } else old?.dispose();
    this.figs.set(a.id, { a, model: a.model, fig: spare, warped: -1, held: null, s: {} });
  }
  syncActor(a, dt) {
    let r = this.figs.get(a.id);
    if (!r) { this.figure(a); return; }
    if (r.model !== a.model) { this.change(a, r); r = this.figs.get(a.id); }
    const f = r.fig; if (!f) return;
    const g = this.g;
    let vis = a.show;
    const near = a === g.me && this.rig.mode === 'follow' ? clamp((1.1 - this.rig.dist) / 0.6, 0, 1) : 0;
    if (vis && near > (this.cast.useProps ? 0.95 : 0.66)) vis = false;
    f.root.visible = vis; if (!vis) return;
    f.root.position.set(a.p[0], a.p[1], a.p[2]); f.root.rotation.y = a.yaw;
    if (r.warped !== a.warped) { r.warped = a.warped; f.root.updateMatrixWorld(true); f.teleport?.(); }
    if (r.held !== a.held) { r.held = a.held; f.hold?.(a.held); }
    const s = r.s, ln = g.line, speaking = ln && ln.a === a && !ln.inner && ln.t < ln.dur;
    s.speed = a.speed; s.gait = a.speed > 0.1 ? (a === g.me && !a.route ? (g.sneaking ? 'sneak' : a.gait || (a.speed > 3.2 ? 'run' : 'walk')) : a.walkGait || a.gait || (a.speed > 3.2 ? 'run' : 'walk')) : null;
    let pose = a.pose;
    if (!pose && speaking && a.speed < 0.2 && !a.asleep) pose = a.alien ? 'talk' : TALK[a.mood] || (hash(ln.l.id) % 2 ? 'talk' : 'talk2');
    else if (pose === 'sit' && speaking) pose = 'sitTalk';
    s.pose = pose; s.overlay = a.overlay; s.look = a.look; s.mood = a.mood; s.moodK = 1;
    s.talk = speaking ? 1 : 0; s.lips = speaking ? (g.o.voice?.lips?.() || null) : null;
    if (speaking && !s.lips) s.talk = 0.5 + 0.5 * Math.sin(ln.t * 17) * Math.sin(ln.t * 5.3);
    s.fade = a.ghost ? 0.45 : Math.max(near, a.fade || 0); s.asleep = a.asleep; s.tune = a.tune; s.wet = a.wet || (g.weather === 'rain' ? 1 : 0); s.air = a.air; s.tremble = a.tremble; s.wind = g.kit.interior ? 0 : 0.3;
    // What is being said, for speech and acting worked out ahead of time.
    const sp = r.sp ||= { key: '', id: '', ch: '', text: '', mood: '', dir: '', fx: '', t: 0, dur: 0, voiced: false, over: false, inner: false, a: null, fig: null, next: null };
    if (ln) {
      const l = ln.l, ck = ln.voiced ? g.o.voice?.clock?.() : null;
      sp.key = l.key; sp.id = l.id; sp.ch = g.chapter.id; sp.text = l.text; sp.mood = l.mood; sp.dir = l.dir; sp.fx = l.fx; sp.t = ck ?? ln.t; sp.dur = ln.dur; sp.voiced = ln.voiced; sp.over = !!ln.over; sp.inner = !!ln.inner; sp.a = ln.a || null; sp.fig = ln.a ? this.figs.get(ln.a.id)?.fig || null : null;
      const T = g.cam.talk; sp.next = T && !ln.over ? T.lines[T.i + 1] || null : g.over[0] || null;
    }
    s.line = ln && ln.a === a ? sp : null; s.heard = ln && ln.a !== a && !ln.inner ? sp : null;
    s.touch = a.touch || null; s.actor = a; s.game = g; s.cine = this.rig.mode !== 'follow'; s.subject = this.shot.subject?.a === a;
    if (this.perform?.drive) { const info = r.info ||= { a, g, fig: f, stage: this }; info.fig = f; try { this.perform.drive(dt, s, info); } catch (e) { this.fault('perform', e); } }
    f.update(dt, s); r.posed = a.pose;
  }
  fault(what, e) { if (!(this.faults ||= new Set()).has(what)) { this.faults.add(what); console.warn(what, e?.stack || e); } }

  // Who the camera is looking at, so that the renderer can light them.
  describe(rig) {
    const g = this.g, S = this.shot, cine = rig.mode !== 'follow';
    const of = a => {
      const r = a && a.show && this.figs.get(a.id), f = r?.fig; if (!f || !f.root.visible) return null;
      const d = r.d ||= { a, id: a.id, model: a.model, fig: f, root: f.root, head: [0, 0, 0], yaw: 0, fwd: [0, 0, 1], alien: a.alien, speaking: false };
      if (f.bone) { f.bone('head', this.v3); d.head[0] = this.v3.x; d.head[1] = this.v3.y; d.head[2] = this.v3.z; } else d.head = a.face();
      d.yaw = a.yaw; d.fwd[0] = Math.sin(a.yaw); d.fwd[2] = Math.cos(a.yaw); d.speaking = g.line?.a === a && !g.line.inner;
      return d;
    };
    let who = cine ? rig.who : g.me;
    const others = S.others; others.length = 0;
    if (cine) {
      const c = rig.pos, f = [rig.at[0] - c[0], rig.at[1] - c[1], rig.at[2] - c[2]], L = Math.hypot(...f) || 1, tn = Math.tan(rig.fov * Math.PI / 360);
      let best = 1e9; const seen = [];
      for (const a of g.actors.values()) {
        if (!a.show) continue;
        const h = a.face(), d = [h[0] - c[0], h[1] - c[1], h[2] - c[2]], z = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / L;
        if (z < 0.2 || z > 14) continue;
        const off = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - z * z)) / (z * tn);
        if (off > 1.8) continue;
        const score = off + z * 0.08 + Math.abs(z - rig.focus) * 0.3 - (g.line?.a === a ? 0.6 : 0) - (a === this.shotWho && rig.key === S.key ? 0.5 : 0);
        seen.push([score, a, z]);
        if (!rig.who && !rig.named && score < best && 2 * z * tn < 4) { best = score; who = a; }
      }
      seen.sort((x, y) => x[0] - y[0]);
      for (const [, a] of seen) if (a !== who && others.length < 3) { const d = of(a); if (d) others.push(d); }
    }
    this.shotWho = who;
    S.mode = rig.mode; S.key = rig.key; S.cut = rig.cut; S.at = rig.at; S.subject = of(who); S.light = rig.light; S.cine = cine ? 1 : 0; S.fov = rig.fov; S.vision = !!g.vision;
    return S;
  }

  // ---------------------------------------------------------------- events
  handle(e) {
    const g = this.g, A = this.audio;
    switch (e.type) {
      case 'sfx': A.sfx(e.id, { pos: e.pos || undefined, vol: e.vol ?? 1, rate: e.rate || (A.city ? 1 : 1 + (Math.random() - 0.5) * 2 * F.pitchJitter) }); break;
      case 'fx': this.fx.burst(e.name, { ...(e.o || {}), pos: e.pos, scale: e.scale, color: e.color, dir: e.dir, to: e.to }); if (e.name === 'tuneShieldHit') (this.ward || this.guard)?.hit?.(e.pos, 1); break;
      case 'act': { const r = this.figs.get(e.a?.id); if (r && r.a === e.a && r.model !== e.a.model) this.syncActor(e.a, 0.016); const f = this.figs.get(e.a?.id)?.fig; f?.act(e.name, { ...(e.o || {}), hold: !!e.hold, rate: e.rate, at: e.at == null ? undefined : g.aim(e.at), target: e.at == null ? undefined : this.figs.get(e.at === 'me' ? g.me?.id : e.at.id || e.at)?.fig, thing: this.things.get(e.thing || e.at)?.g }); break; }
      case 'debris': this.fx.debris({ pos: e.pos, count: Math.ceil(e.count * Math.max(0.3, this.R.q.particles)), kind: e.kind, size: e.size, spread: 1.5, ...(e.o || {}) }); break;
      case 'shatter': { const r = this.things.get(e.id); if (r) { const c = r.g.clone(); c.visible = true; this.root.add(c); c.updateMatrixWorld(true); try { this.fx.shatter(c, { point: g.aim(e.id), kind: e.kind, force: e.force ?? 1.5, ...(e.o || {}) }); } catch { c.removeFromParent(); } } break; }
      case 'flash': this.flashK = Math.max(this.flashK, e.k); this.flashC = e.color || 0xffffff; break;
      case 'blink': this.fadeIn = 1; break;
      case 'hurt': this.hurtK = 1; break;
      case 'loop': if (e.on) this.loops[e.id] ||= A.loop(e.id, { vol: 0.6, power: 0.3 }); else { this.loops[e.id]?.stop(); delete this.loops[e.id]; } break;
      case 'resync': for (const r of this.figs.values()) r.warped = -1; break;
    }
  }

  // ---------------------------------------------------------------- frame
  frame(dt, inp, aspect) {
    const g = this.g, R = this.R; if (!this.loaded || !g) return;
    this.time += dt;
    if (g.look !== this.look) { this.look = g.look; R.setLook(g.look, g.kit.def.lookOpts || {}, g.lookT ?? 1.5); }
    if (g.weather !== this.weather) { this.weather = g.weather; this.fx.weather?.(g.weather || null, g.weather ? 1 : 0); }
    const rig = this.rig.update(g, dt, inp, aspect), cam = R.camera;
    cam.position.set(...rig.pos); cam.lookAt(this.v3.set(...rig.at)); if (rig.roll) cam.rotateZ(rig.roll);
    const sh = (g.cam.shake ** 2) * (R.settings.shake ?? 1);
    if (sh > 0.0005) { const t = this.time * 30; cam.position.x += Math.sin(t * 1.1) * sh * F.shakeMaxM; cam.position.y += Math.sin(t * 1.7 + 1) * sh * F.shakeMaxM; cam.rotateZ(Math.sin(t * 0.9) * sh * F.shakeMaxRad); }
    const im = this.fx.impulse; if (im?.shake > 0.0005) { cam.position.x += im.x * 0.6; cam.position.y += im.y * 0.6; cam.rotateZ(im.roll * 0.6); }
    if (Math.abs(cam.fov - rig.vfov) > 0.01) { cam.fov = rig.vfov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();

    this.syncThings(dt);
    for (const a of g.actors.values()) this.syncActor(a, dt);
    for (const [id, r] of this.figs) if (g.actors.get(id) !== r.a) { r.fig?.dispose(); r.old?.dispose(); this.figs.delete(id); }
    if (this.perform?.update) try { this.perform.update(dt, g, this); } catch (e) { this.fault('perform', e); }
    if (this.baker?.update) try { this.baker.update(dt, g, this); } catch (e) { this.fault('bake', e); }
    if (this.cast.crowds?.update) try { this.cast.crowds.update(dt, g, this); } catch (e) { this.fault('crowd', e); }
    this.cityView?.update(dt, cam);
    this.props.update?.(dt);
    for (const h of this.hooks) h.update?.(dt, this.time);
    for (const f of this.extra) f(dt);
    this.effects(dt);
    this.vision(dt);
    this.fx.update(dt, cam);
    this.sound(dt);

    const P = this.post, T = g.tuner;
    for (const k in P) delete P[k];
    if (g.kit.def.post) Object.assign(P, g.kit.def.post);
    Object.assign(P, g.post);
    this.fadeIn = Math.max(0, this.fadeIn - dt * 1.8); this.flashK = Math.max(0, this.flashK - dt * 2.5); this.hurtK = Math.max(0, (this.hurtK || 0) - dt * 1.5);
    P.fade = Math.max(g.fade, this.fadeIn); P.fadeColor = g.fadeColor || 0x000000;
    const own = !!R.tune, fl = own ? 1 : R.settings.flash ?? 1; // the renderer applies these settings itself
    if (this.flashK > 0) { P.flash = this.flashK * fl; P.flashColor = this.flashC; }
    if (this.hurtK > 0) P.hurt = Math.max(P.hurt || 0, this.hurtK * 0.7);
    const strain = g.gift === 'tune' ? T.strain : 0;
    this.warp = damp(this.warp || 0, strain * 0.45, 6, dt);
    if (this.warp > 0.01) { P.warp = Math.max(P.warp || 0, this.warp * (own ? 1 : R.settings.motion ?? 1)); if (T.beam) { const s = this.project(T.beam.to); if (s) P.warpAt = [s[0], 1 - s[1]]; } }
    if (g.gift !== 'tune' && T.focus > 0.01) { P.desat = Math.max(P.desat || 0, T.focus * 0.5); P.vignette = T.focus * 0.6; if (g.gift === 'recall') P.memory = Math.max(P.memory || 0, T.focus * 0.35); }
    if (!g.leaving) this.bars = damp(this.bars || 0, rig.mode !== 'follow' && g.task && !g.task.free || (g.locked && rig.mode !== 'follow') ? 1 : 0, 4, dt);
    P.letterbox = this.noBars ? 0 : Math.max(P.letterbox || 0, this.bars * 0.6);
    if (this.noFade) P.fade = 0;
    R.render({ dt, time: this.time, focus: rig.focus, aperture: rig.aperture, cut: rig.cut, post: P, shot: this.describe(rig) });
  }

  // A remembered picture held in front of the lens, or a paper held up to be read.
  vision(dt) {
    const v = this.g.vision, { THREE, R } = this;
    if (v && !this.vis) {
      const geo = new THREE.PlaneGeometry(1, 1), mat = o => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
      const m = new THREE.Mesh(geo, mat()); m.renderOrder = 999; m.frustumCulled = false; this.vis = m; this.visTex = {};
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 10, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,.85)'); gr.addColorStop(0.6, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
      const b = this.visBack = new THREE.Mesh(geo, mat({ map: new THREE.CanvasTexture(c) })); b.renderOrder = 998; b.frustumCulled = false;
    }
    const m = this.vis, b = this.visBack; if (!m) return;
    if (v) this.inset = this.g.inset;
    if (v && v !== this.visK) {
      const again = this.visK && !this.inset;
      this.visK = v; this.visT = 0; const s = this.seen?.[v], a = s ? clamp(s.i.width / s.i.height, this.inset ? 0.7 : 1.2, 2) : 1.5; this.visA = a;
      for (const k in this.visTex) { this.visTex[k].dispose(); delete this.visTex[k]; }
      m.material.map = this.visTex[v] = this.tex(s ? imageCanvas(s.i, a, 3, R.q.level < 2 ? 768 : 1280, s.f.over) : pictureCanvas(v, 1.5, 3, 768));
      this.visGain = s ? (R.post ? (this.inset ? 1.6 : 1.3) : 1) : 1; m.material.color.setScalar(this.visGain);
      m.material.needsUpdate = true; if (!m.parent) R.scene.add(m, b);
      if (again) m.material.opacity = Math.max(m.material.opacity, 0.6);
      this.visD = (hash(v) % 100) / 50 - 1;
    }
    const o = m.material.opacity = damp(m.material.opacity, v ? (this.inset ? 1 : 0.96) : 0, v ? 10 : 6, dt);
    if (!v && o < 0.01) { m.removeFromParent(); b.removeFromParent(); this.visK = null; return; }
    this.visT += dt; const t = this.visT, c = R.camera, d = Math.max(0.5, c.near * 1.5), h = 2 * Math.tan(c.fov * Math.PI / 360) * d, w = h * c.aspect, A = this.visA || 1.5;
    const k = this.inset ? Math.min(w * 0.9 / A, h * 0.95) * (0.68 + 0.04 * Math.min(1, t * 4) + Math.min(t, 8) * 0.003) : Math.max(w / A, h) * (1.04 + Math.min(t, 10) * 0.02);
    m.scale.set(k * A, k, 1); m.position.copy(c.position); m.quaternion.copy(c.quaternion); m.translateZ(-d);
    b.visible = !!this.inset; b.material.opacity = o;
    if (this.inset) {
      m.translateY(h * 0.05); b.position.copy(m.position); b.quaternion.copy(m.quaternion); b.scale.set(k * A * 1.9, k * 1.9, 1);
      m.rotateZ(-0.025 + Math.sin(t * 0.7) * 0.004);
    } else { m.translateX(this.visD * w * 0.012 * Math.min(t, 3) / 3); m.translateY(-Math.max(0, k - h * 1.04) * 0.3); } // keep heads in frame
  }

  project(p) {
    const v = this.v3.set(p[0], p[1], p[2]).project(this.R.camera);
    if (v.z > 1 || v.z < -1) return null;
    return [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5];
  }

  // A shell of force around a body, sized to the body whatever its meshes measure.
  shield(key, a, o) {
    const { THREE } = this;
    if (!a) { if (this[key]) { this[key].stop(); this[key] = null; } return; }
    let m = this[key + 'Body'];
    if (!m) { m = this[key + 'Body'] = new THREE.Mesh(this.bodyGeo ||= new THREE.BoxGeometry(0.6, 1.8, 0.6).translate(0, 0.9, 0), this.bodyMat ||= new THREE.MeshBasicMaterial({ visible: false })); }
    if (!m.parent) this.root.add(m);
    m.position.set(a.p[0], a.p[1], a.p[2]); m.updateMatrixWorld(true);
    this[key] ||= this.fx.aura(m, { kind: 'shield', power: 1, ...o });
  }

  effects(dt) {
    const g = this.g, T = g.tuner, task = g.task, { THREE } = this;
    const setBeam = (key, b) => {
      if (b) { if (!this[key] || this[key + 'K'] !== b.kind) { this[key]?.stop(); this[key] = this.fx.beam(b); this[key + 'K'] = b.kind; } else this[key].set(b); }
      else if (this[key]) { this[key].stop(); this[key] = null; }
    };
    let b = T.beam;
    if (b && g.me) { const f = this.figs.get(g.me.id)?.fig; if (f?.bone) { f.bone('brow', this.v3); b = { ...b, from: [this.v3.x, this.v3.y, this.v3.z] }; } }
    setBeam('beam', b);
    setBeam('beam2', g.beamFx ? { from: g.aim(g.beamFx[0]), to: g.aim(g.beamFx[1]), kind: g.beamFx[2] || 'alien', power: 1, clash: 0.5 } : null);

    // aura on the thing in focus
    const tid = T.held?.th?.name || T.target?.th?.name || (task?.b.k === 'tune' && g.things[task.b.at] ? task.b.at : null) || task?.cur?.at;
    const rec = tid && this.things.get(tid), kind = T.holding ? 'held' : 'tunable', ak = rec && g.gift === 'tune' ? tid + kind : null;
    if (ak !== this.auraK) {
      this.aura?.stop(); this.auraK = ak; this.aura = null;
      if (ak) { // gates and panes would glare if lit as strongly as a trinket
        rec.r ??= new THREE.Box3().setFromObject(rec.g).getSize(new THREE.Vector3()).length() / 2;
        this.aura = this.fx.aura(rec.g, { kind, power: rec.r > 0.8 ? clamp(0.8 / rec.r, 0.3, 1) : 1 });
      }
    }
    this.shield('ward', task?.ward ? g.me : null, {});
    this.shield('guard', task?.guard > 0 ? task.foe : null, { color: 0x80b0ff, ...(g.me?.fly ? { radius: 2.6 } : {}) });

    // ghost of the goal while shaping
    const h = task?.b.k === 'shape' ? (T.held || T.target || task.handles.find(x => !x.done)) : null;
    if (h?.b && h.spec.to !== undefined) {
      if (!this.ghost) { this.ghost = this.fx.goalMark?.() || goalMark(THREE); this.root.add(this.ghost); this.later(() => this.ghost?.material.dispose()); }
      this.ghost.visible = true; this.ghost.userData.show(h, this.time, T.held === h);
    } else if (this.ghost) this.ghost.visible = false;

    // projectiles
    const live = new Set(), M = this.missiles ||= this.fx.missiles?.() || new Missiles(this.R), big = !!g.me?.fly;
    const rock = (o, make) => { live.add(o); let m = this.rocks.get(o); if (!m) { m = make(); this.root.add(m); this.rocks.set(o, m); } m.position.set(o.p[0], o.p[1], o.p[2]); return m; };
    for (const o of task?.bolts || []) rock(o, () => M.bolt());
    for (const o of task?.rocks || []) M.moveRock(rock(o, () => M.rock(o)), o, dt, this.time);
    for (const o of Array.isArray(task?.rings) ? task.rings : []) // the maze counts its rings
      M.moveRing(rock(o, () => M.ring()), o, this.time, big);
    for (const o of task?.motes || []) { const m = rock(o, () => M.mote()); m.position.y += Math.sin(this.time * 2 + o.p[0]) * 0.15; m.rotation.y = this.time; }
    for (const [o, m] of this.rocks) if (!live.has(o)) { M.drop(m); this.rocks.delete(o); }
  }

  sound(dt) {
    const g = this.g, A = this.audio, c = this.R.camera;
    if (g.music !== this.music) { this.music = g.music; A.music(g.music || 'silence', { fade: 2 }); }
    if (g.amb !== this.amb) { this.amb = g.amb; A.ambience(g.amb || 'silence', { fade: 1.5 }); A.reverb?.(g.kit.def.reverb || 'auto'); }
    const heat = Math.max(g.intensity, g.city ? g.city.activity * 0.6 : 0); A.intensity(heat > 0.05 ? heat : null);
    A.duck(g.line ? 1 : 0);
    const d = c.getWorldDirection(this.v3); A.listener([c.position.x, c.position.y, c.position.z], [d.x, d.y, d.z]);
    const loop = (id, v) => { if (v > 0.03) { this.loops[id] ||= A.loop(id, { vol: 0, power: v }); this.loops[id]?.set({ vol: Math.min(1, v * 1.4) * 0.8, power: v }); } else if (this.loops[id]) { this.loops[id].stop(); delete this.loops[id]; } };
    const clashing = !!A.city && g.tuner.beam?.kind === 'clash';
    loop('tuneHum', g.gift === 'tune' && !clashing ? g.tuner.strain : 0);
    if (A.city) loop('clash', clashing ? 0.8 : 0);
    if (!this.cityVoice) loop('machine', g.city ? g.city.activity * 0.7 : 0);
    if (this.loops.engine && g.task?.th) this.loops.engine.set({ power: clamp(Math.abs(g.task.v || 0) / 20, 0.1, 1) });
    const muf = g.post.blur > 0.4 || g.slow > 0 ? 0.6 : 0; if (muf !== this.muf) { this.muf = muf; A.muffle?.(muf, 0.3); }
    A.update(dt);
  }
  silence() { this.music = this.amb = undefined; }
}
