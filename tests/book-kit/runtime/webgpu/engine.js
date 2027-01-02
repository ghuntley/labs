// The gpu implementation of engine.impl.
import * as THREE from '../three.gpu.js';
import { velocity } from '../tsl.js';
import { Engine } from '../core/engine.js';
import { makeSample, hemisphereSH, evalSH, luminance } from '../core/lighting.js';
import * as S from './shared/index.js';
import { TUNE, resolveFeatures } from './tuning.js';
import { SceneGPU, P_BASE, PROBE_STRIDE, F_BASE, VOL_STRIDE } from './scene-gpu.js';
import { makeLib } from './lib.js';
import { KitLighting, lit, kitShader, DEBUG_VIEWS } from './material.js';
import { Frame } from './frame.js';
import { SkyDome } from './sky.js';
import { equirectTexture, target, fromHalf } from './gfx.js';
import { kitUniform, setUniform } from './tsl-kit.js';
import { bindLib } from './lighting.js';
import { registerFamilies } from './families.js';

const _v = new THREE.Vector3();
const search = () => typeof location !== 'undefined' ? location.search : '';
const hinted = (o, k) => { for (let p = o; p; p = p.parent) if (p.userData?.kit?.[k]) return true; return false; };
function posOf(t, out = new THREE.Vector3()) {
  if (!t) return null;
  if (t.isVector3) return out.copy(t);
  if (Array.isArray(t) || ArrayBuffer.isView(t)) return typeof t[0] === 'number' ? out.fromArray(t) : posOf(t[0], out);
  if (t.isObject3D) return t.getWorldPosition(out);
  if (t.root || t.object || t.group) return posOf(t.root || t.object || t.group, out);
  if (t.position) return posOf(t.position, out);
  return null;
}

// Reads an equirect DataTexture back into { width, height, rgb } with row 0 up.
function pixelsOf(t) {
  const im = t?.image; if (!im?.data || t.isCubeTexture) return null;
  const { width: w, height: h, data } = im, n = data.length / (w * h); if (n < 3) return null;
  const get = data instanceof Uint16Array && t.type === THREE.HalfFloatType ? i => fromHalf(data[i]) : data instanceof Uint8Array || data instanceof Uint8ClampedArray ? i => data[i] / 255 : i => data[i];
  const sx = Math.max(1, Math.floor(w / 128)), sy = Math.max(1, Math.floor(h / 64)), W = Math.floor(w / sx), H = Math.floor(h / sy), rgb = new Float32Array(W * H * 3);
  const up = rowZeroUp(t);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sy2 = up ? y * sy : h - 1 - y * sy, i = (x * sx + sy2 * w) * n; for (let c = 0; c < 3; c++) rgb[(x + y * W) * 3 + c] = get(i + c); }
  return { width: W, height: H, rgb };
}
// In three, an equirect texture shows its first data row at the top only when flipY is set.
const rowZeroUp = t => !!t.flipY || (t.isDataTexture ? false : true);

export class GpuEngine {
  constructor(engine, renderer, o) {
    this.engine = engine; this.r = renderer; this.o = o; this.autoLit = o.autoLit !== false;
    this.F = resolveFeatures(engine.q.name, o.features, search());
    this.lights = new S.LightList(TUNE.maxFlashes); this.adopted = new Map();
    this.probes = []; this.volumes = []; this.reflectors = []; this.objects = []; this.owned = []; this.passes = [];
    this.post = new S.PostState(engine.comfort);
    this.ev = 0; this.evTarget = 0; this.exposure = 1; this.snap = true; this.meterT = 0; this.meterBusy = false;
    this.scale = o.scale || 1; this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.mem = new Map(); this.stat = { cpuMs: 0, frameMs: 0, calls: 0, tris: 0, shadowCalls: 0 };
    this.record = { env: null, look: null, items: new Set(), irradiance: null };
    this.debug = null; this.frames = 0; this.subject = null; this.focus = null; this.userVolume = null; this.autoVolume = null; this.giDirty = false;
    this.fades = {}; this.errors = [];
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false; renderer.frameAutoUpdate = false; renderer.info.autoReset = false;
    renderer.autoClear = true;
    this.lighting = new KitLighting(this); renderer.lighting = this.lighting;
    this.impl = this.makeImpl(); engine.impl = this.impl;
    this.build();
    registerFamilies(this);
    const e = engine.env; e.exposureNow = 1; e.exposureSteady = 1; e.rain ??= 0; e.cloud ??= 0; e.sh ??= new Float32Array(12); e.groundY ??= 0; e.timeOfDay ??= 12;
    this.setLook(o.look || 'neutral');
    this.setEnvironment(o.env || 'default');
  }

  build() {
    this.G = new SceneGPU(this.r, this.F); this.G.debugOn = !!this.debug;
    this.lib = this.G.lib = makeLib(this.engine, this.G); bindLib(this.engine, this.lib);
    this.frame = new Frame(this); this.frame.custom = this.passes;
    this.sky = new SkyDome(this.G);
    this.lighting.bump();
  }
  teardown() { this.frame.dispose(); this.sky.dispose(); this.G.dispose(); this.reflRT?.dispose(); this.reflRT = null; }

  // ---------- environment ----------
  setEnvironment(desc, seconds = 0) {
    for (const h of this.owned.splice(0)) h.remove();
    this.rawEnv = S.rawEnv(desc); this.record.env = desc;
    this.applyEnv(seconds, true);
    const E = this.env;
    for (const [k, f] of [['lights', 'addLight'], ['probes', 'addProbe'], ['volumes', 'addVolume'], ['reflectors', 'addReflector']]) for (const d of E[k]) this.owned.push(this[f](d));
    if (E.look) this.setLook(E.look, seconds);
    this.engine.emit?.('environment', E);
    return E;
  }
  updateEnvironment(partial, seconds = 0) {
    this.rawEnv = S.merge(this.rawEnv, partial);
    if (partial.sun && partial.sun.color !== undefined && this.rawEnv.sun) { this.rawEnv.sun = { ...this.rawEnv.sun }; delete this.rawEnv.sun.temp; }
    this.record.env = this.rawEnv; this.applyEnv(seconds, false); return this.env;
  }
  applyEnv(seconds, fresh) {
    const E = this.env = S.resolveEnv(this.rawEnv), e = this.engine.env, sky = E.sky;
    let img = null, tex = null, gain = sky.intensity ?? 1, rot = sky.rotation || 0, sh = sky.sh ? Float32Array.from(sky.sh) : null;
    const H = E.hdri;
    if (H?.src && !H.data && !H.texture && this.hdriSrc !== H.src) {
      this.hdriSrc = H.src;
      this.loading = this.engine.assets.pack(H.src).then(p => {
        const m = p.meta, data = { width: m.width, height: m.height, rgb: S.decodeRGBE(p.arrays.rgbe, m.scale || 1) };
        if (this.hdriSrc !== H.src) return;
        this.rawEnv = { ...this.rawEnv, hdri: { ...H, data, sh: m.sh, extractSun: false } };
        if (m.sun && H.extractSun !== false) this.rawEnv.sun = { ...(this.rawEnv.sun || {}), dir: m.sun.dir, color: m.sun.color, intensity: m.sun.intensity };
        this.applyEnv(0, false);
      }).catch(err => console.warn('kit: hdri', err));
    }
    const src = H && (H.data || H.texture) ? H : sky.data || sky.texture ? sky : null;
    if (src) {
      gain = src.intensity ?? 1; rot = typeof src.rotation === 'number' ? src.rotation : 0;
      if (src.data) {
        img = { width: src.data.width, height: src.data.height, rgb: Float32Array.from(src.data.rgb || src.data.data) };
        if (H === src && H.extractSun) { const s = S.extractSun(img); if (s) { E.sun = { ...E.sun, dir: s.dir, color: s.color, intensity: s.intensity * gain, off: false, shadow: true }; } }
        if (H === src && H.normalize) { const t = S.projectSH(img), l = luminance(t[0], t[1], t[2]); if (l > 0) { const k = 1.2 / l; if (E.sun && !this.rawEnv.sun?.intensity) E.sun.intensity *= k; gain *= k; } }
        this.skyTex?.dispose(); tex = this.skyTex = equirectTexture(img); tex.userData.rowUp = true;
      } else { tex = src.texture; img = pixelsOf(tex); }
      sh = src.sh ? Float32Array.from(src.sh) : sh || (img ? S.projectSH(img, rot, gain) : null);
    } else {
      const key = JSON.stringify([sky.type, sky.zenith, sky.horizon, sky.ground, sky.glow, sky.clouds, sky.intensity, E.sun.dir, E.sun.color, E.sun.intensity]);
      if (key !== this.skyKey || !this.skyImg) { this.skyKey = key; this.skyImg = S.makeSky(sky, E.sun, this.F.probes > 2 ? 512 : 256, this.F.probes > 2 ? 256 : 128); this.skyTex?.dispose(); this.skyTex = equirectTexture(this.skyImg); this.skyTex.userData.rowUp = true; }
      img = this.skyImg; tex = this.skyTex; gain = 1;
      sh = sh || S.projectSH(img);
    }
    if (src) this.skyKey = null;
    sh = sh || hemisphereSH(e.sky, e.ground);
    this.skySource = { tex, gain, rot, flip: !!tex.userData.rowUp };
    this.envDirty = true;

    // ambient
    const A = E.ambient; let amb = Float32Array.from(sh);
    if (A.sky || A.ground) amb = hemisphereSH(A.sky || evalSH(sh, 0, 1, 0), A.ground || evalSH(sh, 0, -1, 0));
    for (let i = 0; i < 12; i++) amb[i] *= A.intensity;
    if (A.fill) { const f = typeof A.fill === 'number' ? [A.fill, A.fill, A.fill] : S.rgb(A.fill); for (let i = 0; i < 3; i++) amb[i] += f[i]; }
    this.ambSH = amb; this.skyLum = luminance(sh[0], sh[1], sh[2]);

    // publish to engine.env
    const prev = this.snapEnv && seconds > 0 ? { ...this.snapEnv } : null;
    e.sunDir.fromArray(E.sun.dir); e.sunColor.setRGB(...E.sun.color); e.sunIntensity = E.sun.intensity;
    e.sky = evalSH(amb, 0, 1, 0); e.ground = evalSH(amb, 0, -1, 0); e.sh.set ? e.sh.set(amb) : (e.sh = amb);
    const hz = img ? horizon(img, gain) : [sh[0] / Math.PI, sh[1] / Math.PI, sh[2] / Math.PI];
    e.fogColor.setRGB(...(E.fog.color || hz)); e.fogDensity = E.fog.density;
    e.wind.fromArray(E.wind); e.wet = E.wet; e.snow = E.snow; e.rain = E.rain; e.indoor = E.indoor; e.groundY = E.groundY; e.cloud = sky.clouds || 0;
    this.snapEnv = this.readEnv();
    if (prev) { this.fades.env = { from: prev, to: this.readEnv(), t: 0, d: seconds }; this.writeEnv(prev); }

    // background
    const bg = H && H.background === false && E.background === 'sky' ? [0, 0, 0] : E.background;
    this.sky.mesh.removeFromParent();
    if (this.skyObj && this.skyObj !== sky.object) { this.skyObj.removeFromParent(); this.skyObj = null; }
    if (sky.object) { this.skyObj = sky.object; if (!sky.object.parent) this.engine.scene.add(sky.object); }
    else if (bg !== null) {
      this.sky.setTexture(tex, { gain, rotation: rot, flip: this.skySource.flip });
      const su = this.sky.u, disc = bg === 'sky' && sky.sunDisc !== false && !src && E.sun.intensity > 0;
      su.disc.value.set(...(disc ? E.sun.color.map(c => c * E.sun.intensity * 12) : [0, 0, 0]), Math.cos(Math.max(0.008, E.sun.angularRadius * 1.6)));
      su.stars.value = bg === 'sky' && !src ? (sky.stars || 0) * (sky.type === 'none' ? 2 : 1) : 0;
      if (Array.isArray(bg)) su.flat.value.set(bg[0], bg[1], bg[2], 1); else su.flat.value.w = 0;
      su.fogMix.value = bg === 'sky' && E.fog.density > 0 ? 0.6 : 0;
      this.engine.scene.add(this.sky.mesh);
    }
    this.ownBg = bg !== null || !!sky.object;

    // steady exposure estimate
    const sunE = E.sun.intensity * luminance(...E.sun.color) * Math.max(0.2, E.sun.dir[1]);
    const ambE = luminance(amb[0], amb[1], amb[2]) * (E.indoor ? 0.25 : 1);
    const est = 0.3 * (ambE + sunE * (E.indoor ? 0.15 : 0.6)) / Math.PI;
    this.steadyEV = S.targetEV(Math.log2(Math.max(est, 1e-3)), this.look.exposure);
    e.exposureSteady = 2 ** (this.steadyEV + E.exposure);
    if (fresh || this.engine.fixedStep) { this.ev = this.evTarget = this.steadyEV; this.snap = true; }

    // GI and probes owned by the environment
    if (E.gi?.volume) this.setIrradiance(E.gi.volume);
    else if (fresh) { if (this.autoVolume) { this.autoVolume = null; if (!this.userVolume) this.G.setVolume(null); } }
    this.giDirty = !!(E.gi?.auto && this.F.gi && (E.indoor || E.gi.bounds || (E.bounds && this.rawEnv.gi)));
    if (fresh) { this.autoProbe?.remove(); this.autoProbe = null; }
    if (E.indoor && E.bounds && E.reflections.auto && !E.probes.length && !this.autoProbe && this.F.probes) {
      const b = E.bounds; this.autoProbe = this.addProbe({ pos: [(b[0] + b[3]) / 2, b[1] + Math.min(1.7, (b[4] - b[1]) / 2), (b[2] + b[5]) / 2], box: b, blend: 0.3, priority: -10 }, true);
    }
    for (const p of this.probes) if (!p.data && !p.texture) p.dirty = true;
    this.G.shadows.invalidate();
    if (fresh) this.frame.cut();
  }
  readEnv() { const e = this.engine.env; return { sunDir: e.sunDir.toArray(), sunColor: e.sunColor.toArray(), sunIntensity: e.sunIntensity, sky: [...e.sky], ground: [...e.ground], fogColor: e.fogColor.toArray(), fogDensity: e.fogDensity }; }
  writeEnv(s) { const e = this.engine.env; e.sunDir.fromArray(s.sunDir).normalize(); e.sunColor.fromArray(s.sunColor); e.sunIntensity = s.sunIntensity; e.sky = [...s.sky]; e.ground = [...s.ground]; e.fogColor.fromArray(s.fogColor); e.fogDensity = s.fogDensity; this.snapEnv = this.readEnv(); }

  // ---------- look ----------
  setLook(desc, seconds = 0) { this.record.look = desc; return this.applyLook(S.rawLook(desc), seconds); }
  updateLook(p, seconds = 0) { const l = S.merge(this.lookTarget || this.look, p); this.record.look = l; return this.applyLook(l, seconds); }
  applyLook(l, seconds) {
    if (seconds > 0 && this.look) { this.fades.look = { from: this.look, to: l, t: 0, d: seconds }; this.lookTarget = l; }
    else { this.look = this.lookTarget = l; delete this.fades.look; this.lutDirty = true; if (!l.exposure.auto) this.ev = S.targetEV(0, l.exposure); }
    this.engine.emit?.('look', l); return l;
  }

  // ---------- lights ----------
  track(kind, desc, h) { const rec = { kind, desc, h }; this.record.items.add(rec); const rm = h.remove.bind(h); h.remove = () => { this.record.items.delete(rec); rm(); }; return h; }
  addLight(desc) { const h = this.lights.add(desc); this.track('addLight', desc, h); return h; }
  adopt() {
    if (this.o.adoptLights === false) return;
    const seen = new Set();
    this.engine.scene.traverseVisible(l => {
      if (!(l.isPointLight || l.isSpotLight || l.isRectAreaLight)) return;
      seen.add(l); let h = this.adopted.get(l);
      if (!h) { h = this.lights.add({ type: l.isSpotLight ? 'spot' : l.isRectAreaLight ? 'area' : 'point', intensity: l.intensity, range: l.distance || undefined, shadow: l.castShadow, decay: l.decay ?? 2, ...(l.userData.kit || {}) }); h.adopted = l; this.adopted.set(l, h); }
      l.getWorldPosition(h.position); h.color.copy(l.color); h.intensity = l.intensity; h.enabled = true;
      if (l.isSpotLight) { l.target.getWorldPosition(_v); h.direction.subVectors(_v, h.position).normalize(); h.desc.angle = l.angle; h.desc.penumbra = l.penumbra; }
      if (l.isRectAreaLight) { l.getWorldDirection(h.direction); h.desc.size = [l.width, l.height]; }
      if (l.distance) h.range = l.distance;
    });
    for (const [l, h] of this.adopted) if (!seen.has(l)) { h.remove(); this.adopted.delete(l); }
  }

  // ---------- probes, volumes, reflectors ----------
  addProbe(d, auto = false) {
    const p = { pos: S.v3(d.pos), box: S.box(d.box), blend: d.blend ?? 0.5, intensity: d.intensity ?? 1, priority: d.priority || 0, data: d.data, texture: d.texture, slot: -1, dirty: true, ready: false, auto, lum: 0 };
    const used = new Set(this.probes.map(q => q.slot));
    for (let i = 1; i < this.G.envAtlas.slots; i++) if (!used.has(i)) { p.slot = i; break; }
    if (p.slot < 0 && !auto && this.autoProbe) { const a = this.autoProbe; a.remove(); this.autoProbe = null; p.slot = a.slot; }
    p.refresh = () => { p.dirty = true; return p; };
    p.remove = () => { const i = this.probes.indexOf(p); if (i >= 0) this.probes.splice(i, 1); };
    if (p.slot > 0) this.probes.push(p);
    return auto ? p : this.track('addProbe', d, p);
  }
  addVolume(d) {
    const v = { enabled: true, desc: { ...d }, set(p) { Object.assign(v.desc, p); return v; }, remove: () => { const i = this.volumes.indexOf(v); if (i >= 0) this.volumes.splice(i, 1); } };
    this.volumes.push(v); return this.track('addVolume', d, v);
  }
  addReflector(d) {
    let pos = new THREE.Vector3(0, d.y ?? 0, 0), n = new THREE.Vector3(0, 1, 0);
    if (d.pos) pos = S.v3(d.pos); if (d.normal) n = S.v3(d.normal).normalize();
    if (d.mesh) { d.mesh.updateWorldMatrix(true, false); const b = new THREE.Box3().setFromObject(d.mesh); b.getCenter(pos); if (!d.normal) { const s = b.getSize(new THREE.Vector3()); n = s.y <= s.x && s.y <= s.z ? new THREE.Vector3(0, 1, 0) : s.x <= s.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1); } if (n.y > 0.5) pos.y = b.max.y; }
    const f = { pos, normal: n, mesh: d.mesh, enabled: true, strength: d.strength ?? 1, distortion: d.distortion ?? 1, tolerance: d.tolerance ?? 0.15, remove: () => { const i = this.reflectors.indexOf(f); if (i >= 0) this.reflectors.splice(i, 1); } };
    this.reflectors.push(f); return this.track('addReflector', d, f);
  }

  // ---------- irradiance ----------
  setIrradiance(v) {
    if (Array.isArray(v)) { this.volList = v; v = v[0] || null; } else this.volList = null;
    this.userVolume = v || null; this.record.irradiance = v || null;
    this.G.setVolume(v || this.autoVolume); return v;
  }
  solveGI(o = {}) {
    const E = this.env, gi = E.gi || {}, e = this.engine.env;
    let bounds = S.box(o.bounds || gi.bounds) || E.bounds || S.sceneBounds(o.root || this.engine.scene);
    if (!bounds) return null;
    bounds = [...bounds]; if (!E.bounds && !o.bounds) { bounds[4] = Math.min(bounds[4], bounds[1] + 20); }
    const lights = this.lights.all.filter(h => h.enabled && !h.transient && h.desc.bounce > 0 && h.desc.only !== 'chars').map(h => {
      const k = h.power * h.desc.bounce, l = { pos: h.position.toArray(), color: [h.color.r * k, h.color.g * k, h.color.b * k], range: h.range, type: h.type };
      if (h.type === 'spot') Object.assign(l, { dir: h.direction.toArray(), cosOuter: Math.cos(h.desc.angle), cosInner: Math.cos(h.desc.angle * (1 - h.desc.penumbra)) });
      if (h.type === 'area') l.dir = h.direction.toArray();
      return l;
    });
    const q = this.engine.q.level;
    const vol = S.solveIrradiance(o.root || this.engine.scene, {
      bounds, probes: o.probes || gi.probes || [256, 384, 768, TUNE.giMaxProbes, 2048][q], rays: o.rays || [16, 24, 32, TUNE.giRays, 64][q], bounces: o.bounces || 2,
      lights, sky: this.ambSH, sun: e.sunIntensity > 0 ? { dir: e.sunDir.toArray(), color: e.sunColor.toArray().map(c => c * e.sunIntensity) } : null,
      cell: TUNE.giCellM, bounce: (gi.bounce ?? 1) * (this.look.bounce ?? 1),
    });
    if (vol) vol.intensity = gi.intensity ?? 1;
    return vol;
  }
  async bakeIrradiance(o = {}) { const v = this.solveGI(o); if (v && o.apply !== false) { this.autoVolume = v; this.giDirty = false; if (!this.userVolume) this.G.setVolume(v); for (const p of this.probes) if (!p.data && !p.texture) p.dirty = true; } return v; }

  sampleLight(pos, out = makeSample()) {
    const p = posOf(pos, new THREE.Vector3()); out.sh.set(this.ambSH); out.sun = 1; out.spec = 1; out.rim = null; out.live = true;
    const vol = this.G.volume;
    if (vol) { const t = this._vs ||= { sh: new Float32Array(12) }, w = S.sampleVolume(vol, p.x, p.y, p.z, t); for (let i = 0; i < 12; i++) out.sh[i] += (t.sh[i] - out.sh[i]) * w; out.sun = 1 + (t.sun - 1) * w; out.sky = 1 + (t.vis - 1) * w; }
    const ks = [], d = new THREE.Vector3();
    for (const h of this.lights.all) { if (!h.enabled || h.desc.only === 'world') continue; const a = S.lightAtPoint(h, p, d); if (a > 0.01) ks.push({ a, dir: d.toArray(), col: [h.color.r * a, h.color.g * a, h.color.b * a] }); }
    ks.sort((x, y) => y.a - x.a); out.keys = ks.slice(0, 4).map(({ dir, col }) => ({ dir, col }));
    return out;
  }
  lightObject(obj, { sample = null, offset = [0, 1, 0], auto, character } = {}) {
    const root = obj.isObject3D ? obj : obj.root || obj.object || obj.group;
    const slot = this.G.allocObj(), L = { root, slot, sample: sample || makeSample(), offset: S.v3(offset), auto: auto ?? !sample, char: character ?? (!!root.userData?.kit?.character || !obj.isObject3D) };
    const h = { get sample() { return L.sample; }, set: s => { L.sample = s; L.auto = false; this.G.writeObj(slot, s, L.char); return h; }, remove: () => { const i = this.objects.indexOf(L); if (i >= 0) { this.objects.splice(i, 1); delete root._kitSlot; this.G.freeObjSlot(slot); } } };
    L.h = h; root._kitSlot = slot; this.objects.push(L);
    if (L.auto) this.followLight(L, 1); else this.G.writeObj(slot, L.sample, L.char);
    return h;
  }
  followLight(L, k) {
    const p = L.root.getWorldPosition(new THREE.Vector3()).add(L.offset), s = this.engine.lightAt(p, makeSample());
    if (k >= 1 || !L.init) { Object.assign(L.sample, s, { sh: Float32Array.from(s.sh) }); L.init = true; }
    else { for (let i = 0; i < 12; i++) L.sample.sh[i] += (s.sh[i] - L.sample.sh[i]) * k; L.sample.sun += (s.sun - L.sample.sun) * k; L.sample.spec += (s.spec - L.sample.spec) * k; L.sample.keys = s.keys; L.sample.rim = s.rim; L.sample.live = s.live; }
    this.G.writeObj(L.slot, L.sample, L.char);
  }

  // ---------- per-frame state ----------
  update(dt) {
    this.post.update(dt); this.lights.update(dt, this.engine.time); this.dt = (this.dt || 0) + dt;
    const fe = this.fades.env;
    if (fe) { fe.t += dt; const k = Math.min(1, fe.t / fe.d); this.writeEnv(lerpAny(fe.from, fe.to, k)); if (k >= 1) delete this.fades.env; }
    const fl = this.fades.look;
    if (fl) { fl.t += dt; const k = Math.min(1, fl.t / fl.d); this.look = k >= 1 ? fl.to : lerpAny(fl.from, fl.to, k); if (k >= 1 || (this.frames & 3) === 0) this.lutDirty = true; if (k >= 1) delete this.fades.look; }
    for (const L of this.objects) if (L.auto) this.followLight(L, this.engine.fixedStep ? 1 : 1 - Math.exp(-dt * 8));
  }

  sync() {
    const e = this.engine.env, E = this.env, u = this.G.u, L = this.look, s = this.snapEnv;
    // direct writes to engine.env
    if (s && (e.sky[0] !== s.sky[0] || e.sky[1] !== s.sky[1] || e.sky[2] !== s.sky[2] || e.ground[0] !== s.ground[0] || e.ground[1] !== s.ground[1] || e.ground[2] !== s.ground[2])) {
      if (this.fades.env) { /* keep SH while fading */ } else { hemisphereSH(e.sky, e.ground, this.ambSH); e.sh.set?.(this.ambSH); }
      s.sky = [...e.sky]; s.ground = [...e.ground];
    }
    if (s) Object.assign(s, { sunDir: e.sunDir.toArray(), sunColor: e.sunColor.toArray(), sunIntensity: e.sunIntensity, fogColor: e.fogColor.toArray(), fogDensity: e.fogDensity });
    u.time.value = this.engine.time; u.frame.value = this.F.aa === 'taa' ? this.frame.jitter % 64 : 0; u.exposure.value = this.exposure;
    u.wind.value.copy(e.wind); u.weather.value.set(e.wet || 0, e.snow || 0, e.rain || 0, e.groundY || 0);
    u.sunDir.value.copy(e.sunDir).normalize(); u.sunColor.value.set(e.sunColor.r, e.sunColor.g, e.sunColor.b).multiplyScalar(Math.max(0, e.sunIntensity));
    if (E.sun2) { u.sun2Dir.value.fromArray(E.sun2.dir); u.sun2Color.value.fromArray(E.sun2.color).multiplyScalar(E.sun2.intensity); } else u.sun2Color.value.set(0, 0, 0);
    for (let i = 0; i < 4; i++) u.sh[i].value.set(this.ambSH[i * 3], this.ambSH[i * 3 + 1], this.ambSH[i * 3 + 2]);
    u.env.value.set(E.reflections.intensity, E.reflections.normalize, Math.max(this.skyLum, 1e-3), 1);
    const f = E.fog; u.fogColor.value.set(e.fogColor.r, e.fogColor.g, e.fogColor.b, 1); u.fog.value.set(f.height + (e.groundY || 0) * (this.rawEnv.fog?.height === undefined ? 1 : 0), f.falloff, f.start, f.max);
    u.fog2.value.set(f.sun, f.aerial, e.fogDensity, 1); u.fogSun.value.copy(u.sunColor.value).multiplyScalar(0.25);
    u.look.value.set(L.character.rim, L.character.fill, L.character.limit, L.bounce);
    if (this.G.volume) u.volParams.value.y = this.G.volume.intensity ?? 1;
  }

  writeProbes() {
    const b = this.G.buf, list = this.probes.filter(p => p.ready).sort((a, c) => c.priority - a.priority || vol(a.box) - vol(c.box));
    list.forEach((p, i) => {
      const o = P_BASE + i * PROBE_STRIDE, x = p.box || [p.pos.x - 1e4, p.pos.y - 1e4, p.pos.z - 1e4, p.pos.x + 1e4, p.pos.y + 1e4, p.pos.z + 1e4];
      b.set(o, p.pos.x, p.pos.y, p.pos.z, p.intensity); b.set(o + 1, x[0], x[1], x[2], p.blend); b.set(o + 2, x[3], x[4], x[5], p.slot); b.set(o + 3, p.box ? 1 : 0, p.lum, 0, 0);
    });
    this.G.u.probeCount.value = list.length;
  }
  writeVolumes() {
    const b = this.G.buf; let n = 0;
    for (const v of this.volumes) {
      if (!v.enabled || n >= 8) continue; const d = v.desc, o = F_BASE + n * VOL_STRIDE, c = S.rgb(d.color);
      if (d.type === 'shaft') {
        const p = S.v3(d.pos), dir = d.sun ? this.engine.env.sunDir.clone().negate() : d.target ? S.v3(d.target).sub(p).normalize() : S.v3(d.dir, [0, -1, 0]).normalize(), len = d.length ?? (d.target ? S.v3(d.target).distanceTo(p) : 10);
        const up0 = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), r = new THREE.Vector3().crossVectors(dir, up0).normalize(), up = new THREE.Vector3().crossVectors(r, dir);
        const round = !d.size, w = (d.size ? d.size[0] / 2 : d.radius ?? 1), h = (d.size ? d.size[1] / 2 : d.radius ?? 1);
        const col = d.sun && !d.color ? this.G.u.sunColor.value.toArray().map(x => x * 0.1) : c;
        b.set(o, p.x, p.y, p.z, 2); b.set(o + 1, dir.x * len, dir.y * len, dir.z * len, d.softness ?? 0.5); b.set(o + 2, col[0], col[1], col[2], (d.intensity ?? 1) * 0.05);
        b.set(o + 3, 0, 0, 0, 0); b.set(o + 4, r.x * w, r.y * w, r.z * w, 0); b.set(o + 5, up.x * h, up.y * h, up.z * h, round ? 1 : 0);
      } else {
        let ctr, half, kind = 0; const bx = S.box(d.box);
        if (bx) { ctr = [0, 1, 2].map(i => (bx[i] + bx[i + 3]) / 2); half = [0, 1, 2].map(i => (bx[i + 3] - bx[i]) / 2); }
        else { ctr = S.vec(d.pos); if (d.size) half = S.vec(d.size).map(x => x / 2); else { half = [1, 1, 1].map(() => d.radius ?? 5); kind = 1; } }
        const em = d.emissive ? S.rgb(d.emissive) : [0, 0, 0], w = S.vec(d.wind, this.engine.env.wind.toArray());
        b.set(o, ...ctr, kind); b.set(o + 1, ...half, d.falloff ?? 0.4); b.set(o + 2, ...c, d.density ?? 0.1); b.set(o + 3, ...em, d.noise ?? 0.3); b.set(o + 4, ...w, 0); b.set(o + 5, 0, 0, 0, 0);
      }
      n++;
    }
    this.G.u.volCount.value = n;
  }

  // ---------- secondary views ----------
  drawView(cam, rt, face, hide) {
    const r = this.r, scene = this.engine.scene;
    this.G.setView(cam); this.G.u.viewMode.value = 1;
    const bg = scene.background; if (this.ownBg) scene.background = null;
    r.setMRT(null); r.autoClear = true; r.setRenderTarget(rt, face || 0);
    r.setRenderObjectFunction((o, s, c, g, m, gr, ln, cl, pid) => { if (hide(o, m)) return; r.renderObject(o, s, c, g, m, gr, ln, cl, pid); });
    r.render(scene, cam); r.setRenderObjectFunction(null); scene.background = bg; this.G.u.viewMode.value = 0;
  }
  captureProbes(limit = 99) {
    const todo = this.probes.filter(p => p.dirty).slice(0, limit); if (!todo.length) return;
    const G = this.G, scene = this.engine.scene;
    for (const p of todo) {
      p.dirty = false;
      const t = { sh: new Float32Array(12) };
      if (G.volume && S.sampleVolume(G.volume, p.pos.x, p.pos.y, p.pos.z, t) > 0) p.lum = luminance(t.sh[0], t.sh[1], t.sh[2]); else p.lum = this.skyLum;
      if (p.data) { const img = { width: p.data.width, height: p.data.height, rgb: p.data.rgb || p.data.data }, tx = equirectTexture(img); G.envAtlas.fill(p.slot, tx, { flip: true }); tx.dispose(); if (!G.volume) { const sh = S.projectSH(img); p.lum = luminance(sh[0], sh[1], sh[2]); } }
      else if (p.texture) G.envAtlas.fill(p.slot, p.texture, { flip: !!p.texture.userData?.rowUp });
      else {
        const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 200); cam.position.copy(p.pos); cam.updateMatrixWorld(true);
        G.writeLights(this.lights.select(cam, Math.min(this.F.lights, 256), false)); G.shadows.assignLocals(this.lights.active); G.writeLights(this.lights.active);
        const e = this.engine.env; G.shadows.fitSun(cam, e.sunDir, { ...this.env.sun, intensity: e.sunIntensity }, this.sunBounds() || [p.pos.x - 30, p.pos.y - 10, p.pos.z - 30, p.pos.x + 30, p.pos.y + 20, p.pos.z + 30]);
        this.syncShadowU(); G.buf.flush(); G.shadows.render(scene, { all: true });
        p.ready = false; this.writeProbes(); G.buf.flush();
        const pk = G.u.planarK.value.w; G.u.planarK.value.w = 0; const disc = this.sky.u.disc.value.clone(); this.sky.u.disc.value.set(0, 0, 0, 1);
        const far = p.box ? Math.max(50, Math.hypot(p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2]) * 2) : 300;
        const cube = G.envAtlas.capture(p.pos, far, (c, rt, f) => this.drawView(c, rt, f, o => o.userData?.fx || o.isSkinnedMesh || hinted(o, 'noProbe') || hinted(o, 'character') || hinted(o, 'shadowOnly')));
        this.sky.u.disc.value.copy(disc); G.u.planarK.value.w = pk;
        G.envAtlas.fill(p.slot, cube);
      }
      p.ready = true; this.writeProbes(); G.buf.flush();
    }
  }
  sunBounds() { const E = this.env; return E.sun.bounds ? S.box(E.sun.bounds) : E.indoor && E.bounds && !E.sun.cascades ? E.bounds : null; }
  syncShadowU() { const sh = this.G.shadows, s = this.env.sun; this.G.u.sunShadow.value.set(sh.sunViews || 0, s.strength ?? 1, s.softness ?? 1, sh.range); this.G.u.splits.value.fromArray(sh.splits); }

  drawReflection(cam) {
    const G = this.G, u = G.u; u.planarK.value.w = 0;
    if (!this.F.planar || !this.reflectors.length) return;
    const cp = cam.getWorldPosition(new THREE.Vector3());
    const f = this.reflectors.filter(f => f.enabled && f.strength > 0 && _v.subVectors(cp, f.pos).dot(f.normal) > 0).sort((a, b) => a.pos.distanceTo(cp) - b.pos.distanceTo(cp))[0];
    if (!f) return;
    const w = Math.max(16, Math.round(this.frame.w * this.F.planar)), h = Math.max(16, Math.round(this.frame.h * this.F.planar));
    if (!this.reflRT) { this.reflRT = target(w, h, { depth: true, mips: true, name: 'planar' }); this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.coordinateSystem = THREE.WebGPUCoordinateSystem; }
    this.reflRT.setSize(w, h);
    const rc = this.reflCam, n = f.normal, plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, f.pos);
    const refl = v => v.addScaledVector(n, -2 * plane.distanceToPoint(v));
    const fwd = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    rc.position.copy(refl(cp.clone())); const tgt = refl(cp.clone().add(fwd)); rc.up.copy(up.reflect(n)); rc.lookAt(tgt); rc.near = cam.near; rc.far = cam.far; rc.updateMatrixWorld(true);
    rc.projectionMatrix.copy(cam.projectionMatrix);
    // oblique near plane (Lengyel), WebGPU clip depth 0..1
    const cpl = plane.clone().applyMatrix4(rc.matrixWorldInverse), c = new THREE.Vector4(cpl.normal.x, cpl.normal.y, cpl.normal.z, cpl.constant), e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(1 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z; e[14] = c.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    u.planar.value.multiplyMatrices(cam.projectionMatrix, rc.matrixWorldInverse);
    G.planarNode.value = G.black;
    this.drawView(rc, this.reflRT, 0, (o) => o === f.mesh || o.userData?.fx || hinted(o, 'noReflect') || hinted(o, 'shadowOnly'));
    G.planarNode.value = this.reflRT.texture;
    u.planarPlane.value.set(n.x, n.y, n.z, n.dot(f.pos)); u.planarK.value.set(f.strength, f.distortion, Math.max(0.01, f.tolerance), 1);
  }

  // ---------- frame ----------
  resize(w, h, dpr = 1) {
    this.cssW = Math.max(1, w); this.cssH = Math.max(1, h); this.dpr = dpr || 1;
    let k = this.dpr; const px = w * h * k * k, cap = this.engine.q.maxPx;
    if (!this.engine.fixedStep && cap && px > cap) k *= Math.sqrt(cap / px);
    this.outW = Math.max(1, Math.round(w * k)); this.outH = Math.max(1, Math.round(h * k));
    this.r.setPixelRatio(1); this.r.setSize(this.outW, this.outH, false);
    const s = this.scale * (this.F.taau || 1) * (this.govScale || 1);
    this.frame.resize(Math.max(1, Math.round(this.outW * s)), Math.max(1, Math.round(this.outH * s)), this.outW, this.outH);
    if (this.outRT) this.outRT.setSize(this.outW, this.outH);
  }

  prepareScene() {
    const scene = this.engine.scene; scene.updateMatrixWorld();
    this.adopt();
    const V = this.G.variant; let bump = false;
    if (!V.shapes && this.lights.all.some(h => h.type === 'tube' || h.type === 'area')) bump = V.shapes = true;
    if (!V.objects && (this.objects.length || this.G.freeObj.length < TUNE.maxObjectSamples)) bump = V.objects = true;
    if (bump) this.lighting.bump();
    if (this.envDirty) { const s = this.skySource; this.G.envAtlas.fill(0, s.tex, { rotation: s.rot, gain: s.gain, flip: s.flip }); this.envDirty = false; }
    if (this.giDirty) { this.giDirty = false; if (!this.userVolume) { this.autoVolume = this.solveGI(); this.G.setVolume(this.autoVolume); } }
    if (this.volList?.length > 1) { const cp = this.engine.camera.getWorldPosition(_v); let best = null, bd = 1e9; for (const v of this.volList) { const c = [0, 1, 2].map(i => v.min[i] + v.step[i] * v.dims[i] / 2), d = Math.hypot(c[0] - cp.x, c[1] - cp.y, c[2] - cp.z); if (d < bd) { bd = d; best = v; } } if (best !== this.G.volume) { this.userVolume = best; this.G.setVolume(best); } }
  }

  scan() {
    let tr = false, copy = false, only = false;
    this.engine.scene.traverseVisible(o => {
      if (!o.material) return; if (o.userData?.kit?.shadowOnly) only = true;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.transparent || m.transmission > 0) { tr = true; if (m._kit?.hooks.scene) copy = true; }
    });
    return { tr, copy, only };
  }

  render(dt = 0, { settle = false } = {}) {
    if (this.dead || this.disposed) return;
    if (!this.outW) this.resize(this.engine.width > 1 ? this.engine.width : 1280, this.engine.height > 1 ? this.engine.height : 720, 1);
    const t0 = performance.now(), r = this.r, G = this.G, cam = this.engine.camera, scene = this.engine.scene, fr = this.frame;
    if (!this.forwardsUpdate && dt && !settle) this.update(dt);
    const step = this.dt || 0; this.dt = 0;
    r.info.reset(); r.updateFrame(settle ? 0 : dt);
    if (!fr.g) this.resize(this.cssW, this.cssH, this.dpr);
    if (cam.coordinateSystem !== THREE.WebGPUCoordinateSystem) { cam.coordinateSystem = THREE.WebGPUCoordinateSystem; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    if (this.lutDirty) { fr.setLut(S.buildLut(this.look.grade)); this.lutDirty = false; }
    this.prepareScene();
    this.updateExposure(step);
    this.sync();
    if (!settle) this.captureProbes(this.engine.fixedStep || this.frames < 2 ? 99 : 1);

    const list = this.lights.select(cam, Math.min(256, this.F.lights));
    G.shadows.assignLocals(list); G.writeLights(list);
    const e = this.engine.env;
    G.shadows.fitSun(cam, G.u.sunDir.value, { ...this.env.sun, intensity: e.sunIntensity }, this.sunBounds());
    this.syncShadowU(); this.writeProbes(); this.writeVolumes(); G.buf.flush();
    if (!(settle && this.shadowsDone)) { G.shadows.render(scene, { all: this.engine.fixedStep && !this.shadowsDone }); this.shadowsDone = true; this.stat.shadowCalls = G.shadows.calls; }
    if (!settle) this.drawReflection(cam);
    G.setView(cam);

    // post uniforms
    const L = this.look, P = this.post.resolve(), fu = fr.u, V = this.env.volumetric, mo = this.engine.comfort.motion ?? 1;
    fu.fx.value.set(L.ao, L.contact, L.ssr, L.ssgi);
    fu.vol.value.set(V.density, V.anisotropy, V.sun, V.lights); fu.vol2.value.set(V.ambient, V.noise, V.distance || TUNE.volMaxM, V.falloff); fu.volColor.value.fromArray(V.color); fu.volH.value = V.height;
    fu.bloom.value.set(L.bloom.strength, L.bloom.threshold, L.bloom.radius, 0);
    fu.grade.value.set(L.vignette + P.vignette, L.grain, L.sharpen, L.aberration * mo + P.aberration);
    fu.fade.value.set(...P.fadeColor, P.fade); fu.flash.value.set(...P.flashColor, P.flash); fu.damage.value.set(...P.damageColor, P.damage); fu.tint.value.set(...P.tint, P.tintAmount);
    fu.misc.value.set(P.desaturate, P.blur, P.distort, P.letterbox); fu.misc2.value.set(P.frost, P.wet, this.engine.time, 0);
    let dof = false;
    if (this.focus && L.dof.enabled && this.F.dof) {
      const f = this.focus, d = f.target ? posOf(f.target, _v).distanceTo(cam.getWorldPosition(new THREE.Vector3())) : f.distance ?? 10;
      const k = (f.strength ?? 1) * L.dof.strength; fu.dof.value.set(Math.max(0.05, d), (f.aperture ?? 1) * 1.5 * k, TUNE.dofMaxPx * fr.h / 1080 * Math.min(1.5, Math.max(0.3, k)), 0); dof = k > 0;
    }
    fu.mb.value = (L.motionBlur || 0) * mo;

    const sc = this.scan();
    fr.setCamera(cam); velocity.setProjectionMatrix(fr.proj0);
    const bg = scene.background; if (this.ownBg) scene.background = null;
    r.setClearColor(0x000000, this.o.alpha ? 0 : 1);
    const auto = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false;
    const out = this.outputTarget();
    fr.render(kind => {
      r.opaque = kind === 'opaque'; r.transparent = kind === 'transparent';
      if (kind === 'transparent') scene.background = null;
      if (sc.only) r.setRenderObjectFunction((o, s, c, g, m, gr, ln, cl, pid) => { if (!o.userData?.kit?.shadowOnly) r.renderObject(o, s, c, g, m, gr, ln, cl, pid); });
      r.render(scene, cam); r.setRenderObjectFunction(null); r.opaque = r.transparent = true;
      if (kind === 'opaque') { this.stat.calls = r.info.render.drawCalls; this.stat.tris = r.info.render.triangles; }
    }, out, { transparent: sc.tr, needCopy: sc.copy, vol: !!this.F.vol && (V.density > 0 || G.u.volCount.value > 0), dof, mb: fu.mb.value > 0 && !settle, bloom: L.bloom.strength > 0 });
    scene.background = bg; scene.matrixWorldAutoUpdate = auto;
    fr.restoreCamera(cam); velocity.setProjectionMatrix(null); r.setRenderTarget(null);
    this.frames++;
    this.stat.cpuMs += (performance.now() - t0 - this.stat.cpuMs) * (this.frames < 3 ? 1 : 0.1);
    if (!settle) { if (this.lastT) this.stat.frameMs += (t0 - this.lastT - this.stat.frameMs) * 0.1; this.lastT = t0; }
    if (this.present && !settle) this.present();
  }
  outputTarget() {
    if (!this.offscreen) return null;
    if (!this.outRT) this.outRT = target(this.outW, this.outH, { type: THREE.UnsignedByteType, name: 'out' });
    return this.outRT;
  }

  // ---------- exposure ----------
  meterNow(data) {
    let subj = null;
    if (this.subject) { const p = posOf(this.subject.target, new THREE.Vector3()); if (p) { const d = p.distanceTo(this.engine.camera.getWorldPosition(_v)); p.project(this.engine.camera); if (p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) subj = { x: p.x * 0.5 + 0.5, y: 0.5 - p.y * 0.5, r: Math.max(0.06, (this.subject.radius || 0.5) / Math.max(d, 0.1)) }; } }
    this.metered = S.meter(data, TUNE.meterW, TUNE.meterH, subj, this.subject?.weight ?? this.look.exposure.subject);
    this.evTarget = S.targetEV(this.metered, this.look.exposure);
    if (this.snap) { this.ev = this.evTarget; this.snap = false; }
  }
  updateExposure(dt) {
    const X = this.look.exposure;
    if (!X.auto) this.ev = S.targetEV(0, X);
    else {
      this.ev = S.adaptEV(this.ev, this.evTarget, X, dt);
      this.meterT -= dt;
      if (!this.engine.fixedStep && !this.meterBusy && this.frames > 0 && (this.meterT <= 0 || this.snap)) {
        this.meterT = 1 / TUNE.meterHz; this.meterBusy = true;
        this.frame.readMeter().then(d => { if (!this.disposed) this.meterNow(d); }).catch(() => {}).finally(() => { this.meterBusy = false; });
      }
    }
    this.applyExposure();
  }
  applyExposure() {
    const P = this.post.resolve();
    this.exposure = 2 ** (this.ev + (this.env.exposure || 0) + P.exposure) * (this.engine.env.exposure ?? 1);
    this.engine.env.exposureNow = this.exposure; this.frame.u.exposure.value = this.exposure; this.G.u.exposure.value = this.exposure;
  }

  // ---------- capture ----------
  async readPixels({ settle } = {}) {
    const n = settle ?? (this.F.aa === 'taa' ? (this.engine.fixedStep ? TUNE.taaSettleFrames : 0) : 0);
    if (!this.frames) this.render(0);
    if (this.loading) { await this.loading; this.loading = null; }
    if (this.look.exposure.auto && (this.engine.fixedStep || this.snap)) {
      this.snap = true; this.meterNow(await this.frame.readMeter()); this.applyExposure();
      if (this.engine.fixedStep && n) this.frame.cut();
    }
    for (let i = 0; i < n; i++) { this.render(0, { settle: true }); if (i % 4 === 3) await this.idle(); }
    let rt = this.outRT;
    if (!this.offscreen) { rt = this.capRT ||= target(this.outW, this.outH, { type: THREE.UnsignedByteType, name: 'capture' }); rt.setSize(this.outW, this.outH); }
    this.r.autoClear = true; this.frame.finish(rt); this.r.setRenderTarget(null);
    const data = await this.r.readRenderTargetPixelsAsync(rt, 0, 0, this.outW, this.outH);
    const px = data instanceof Uint8Array ? data : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    if (!this.o.alpha) for (let i = 3; i < px.length; i += 4) px[i] = 255;
    return { data: px, width: this.outW, height: this.outH };
  }
  idle() { return this.r.backend.device ? this.r.backend.device.queue.onSubmittedWorkDone() : Promise.resolve(); }
  async capture(type = 'image/jpeg', opts = {}) {
    if (typeof opts === 'number') opts = { quality: opts };
    const img = await this.readPixels(opts);
    if (type === 'raw') return img;
    const c = typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined' ? new OffscreenCanvas(img.width, img.height) : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.byteLength), img.width, img.height), 0, 0);
    return c.toDataURL(type, opts.quality ?? TUNE.captureQuality);
  }

  // ---------- lifecycle ----------
  async prepare(root) {
    if (this.loading) await this.loading;
    if (!this.outW) this.resize(this.engine.width > 1 ? this.engine.width : 1280, this.engine.height > 1 ? this.engine.height : 720, 1);
    const cam = this.engine.camera; cam.coordinateSystem = THREE.WebGPUCoordinateSystem; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.prepareScene(); this.sync(); this.captureProbes();
    const r = this.r; r.setRenderTarget(this.frame.g); r.setMRT(this.frame.full ? this.frame.mrt : null);
    try { await r.compileAsync(root || this.engine.scene, cam, root && root !== this.engine.scene ? this.engine.scene : null); } finally { r.setMRT(null); r.setRenderTarget(null); }
  }
  invalidate() { this.G.shadows.invalidate(); this.shadowsDone = false; for (const p of this.probes) if (!p.data && !p.texture) p.dirty = true; if (this.autoVolume) this.giDirty = true; }
  clearScene() {
    this.lights.clear(); this.adopted.clear(); this.probes.length = 0; this.volumes.length = 0; this.reflectors.length = 0; this.owned.length = 0; this.autoProbe = null;
    for (const L of [...this.objects]) L.h.remove();
    this.autoVolume = null; this.setIrradiance(null); this.record.items.clear(); this.G.shadows.invalidate(); this.frame.cut();
  }
  setTier(q) {
    const F = resolveFeatures(q.name, this.o.features, search());
    if (JSON.stringify(F) === JSON.stringify(this.F)) return;
    this.F = F; this.teardown(); this.build();
    for (const h of this.lights.all) h.shadowSlot = -1;
    const keep = []; for (let i = 1; i < this.G.envAtlas.slots && keep.length < this.probes.length; i++) { const p = this.probes[keep.length]; p.slot = i; p.ready = false; p.dirty = true; keep.push(p); }
    this.probes = keep; if (this.autoProbe && !keep.includes(this.autoProbe)) this.autoProbe = null;
    this.engine.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m._kit) { m._kit.objSlot = 0; m.needsUpdate = true; } });
    for (const L of this.objects) { L.slot = L.root._kitSlot = this.G.allocObj(); this.G.writeObj(L.slot, L.sample, L.char); }
    this.G.setVolume(this.userVolume || this.autoVolume);
    if (this.sunMask) this.setSunMask(this.sunMask);
    this.applyEnv(0, false); this.lutDirty = true; this.shadowsDone = false;
    if (this.outW) this.resize(this.cssW, this.cssH, this.dpr);
  }
  setSunMask(m) {
    this.sunMask = m; const G = this.G;
    if (!m) { G.u.maskK.value = 0; G.maskNode.value = G.white; return; }
    G.maskNode.value = m.texture; if (m.matrix?.isMatrix4) G.u.mask.value.copy(m.matrix); else if (m.matrix) G.u.mask.value.fromArray(m.matrix); G.u.maskK.value = m.strength ?? 1;
  }
  setDebug(v) {
    const i = Math.max(0, DEBUG_VIEWS.indexOf(v || '')); this.debug = i ? v : null; this.G.u.debug.value = i === 10 ? 0 : i;
    if (!!i !== this.G.debugOn) { this.G.debugOn = !!i; this.lighting.bump(); }
    this.frame.rebuild();
  }
  stats() {
    const m = this.r.info.memory, mb = b => +(b / 1048576).toFixed(1); let extra = 0; for (const b of this.mem.values()) extra += b;
    const tgt = this.frame.bytes() + this.G.shadows.W * this.G.shadows.H * 4;
    return { backend: 'gpu', tier: this.engine.q.name, width: this.frame.w, height: this.frame.h, scale: this.frame.w / (this.outW || 1), fps: this.stat.frameMs ? +(1000 / this.stat.frameMs).toFixed(1) : 0,
      cpuMs: +this.stat.cpuMs.toFixed(2), frameMs: +this.stat.frameMs.toFixed(2), calls: this.stat.calls, tris: this.stat.tris, shadowCalls: this.stat.shadowCalls,
      lights: this.lights.active.length, shadowedLights: this.G.shadows.locals.size, programs: m.programs, textures: m.textures, geometries: m.geometries,
      texMB: mb(Math.max(0, m.texturesSize - tgt) + extra), targetMB: mb(tgt), geoMB: mb(m.attributesSize + m.indexAttributesSize), gpuMB: mb(m.total), exposure: +this.exposure.toFixed(3), hdr: true };
  }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    this.teardown(); this.outRT?.dispose(); this.capRT?.dispose(); this.skyTex?.dispose();
    for (const d of this.disposers || []) d();
    Promise.resolve(this.r.dispose()).catch(() => {}).finally(() => this.onDisposed?.());
  }

  makeImpl() {
    const E = this, I = { _owner: E, backend: 'gpu' };
    for (const k of ['resize', 'render', 'setTier', 'setEnvironment', 'updateEnvironment', 'setLook', 'updateLook', 'addLight', 'addProbe', 'addVolume', 'addReflector', 'setIrradiance', 'bakeIrradiance', 'sampleLight', 'lightObject', 'setSunMask', 'prepare', 'invalidate', 'clearScene', 'capture', 'readPixels', 'stats', 'dispose']) I[k] = (...a) => E[k](...a);
    Object.assign(I, {
      update(dt) { E.forwardsUpdate = true; E.update(dt); },
      lights: () => E.lights.all.filter(h => !h.transient),
      flash: (pos, color, intensity, range = 10, life = 0.15) => E.lights.flash(pos, color, intensity, range, life, E.engine.comfort.flash ?? 1),
      cut() { E.frame.cut(); E.snap = true; },
      setSubject(target, o = {}) { E.subject = target ? { target, ...o } : null; },
      setFocus(d) { E.focus = d == null ? null : typeof d === 'number' ? { distance: d } : d; },
      post: E.post.channels,
      pulse: (c, a, s, col) => E.post.pulse(c, a, s, col),
      addPass(d) {
        const uniforms = {}; for (const [k, v] of Object.entries(d.uniforms || {})) uniforms[k] = kitUniform(v && typeof v === 'object' && 'value' in v && !v.isNode ? v.value : v);
        const c = { stage: d.stage || 'hdr', order: d.order || 0, tsl: d.tsl, uniforms, on: true };
        const h = { uniforms, get enabled() { return c.on; }, set enabled(v) { if (c.on !== !!v) { c.on = !!v; E.frame.rebuild(); } }, set(k, v) { if (uniforms[k]) setUniform(uniforms[k], v); }, remove() { const i = E.passes.indexOf(c); if (i >= 0) { E.passes.splice(i, 1); E.frame.rebuild(); } }, supported: !!d.tsl };
        if (d.tsl) { E.passes.push(c); E.frame.rebuild(); }
        return h;
      },
      buffers: () => E.frame.g ? { color: E.frame.copyRT.texture, depth: E.frame.zRT.texture, rawDepth: E.frame.g.depthTexture, width: E.frame.w, height: E.frame.h, near: E.engine.camera.near, far: E.engine.camera.far, reversed: false, linear: true } : null,
      setHostBuffers() {},
      setCamera(c) { E.engine.camera = c; E.frame.cut(); },
      memory: { track: (k, b) => E.mem.set(k, b), untrack: k => E.mem.delete(k), report: () => Object.fromEntries(E.mem) },
      debug: v => E.setDebug(v),
      lit: (p, h) => lit(E.engine, p, h), kitShader: s => kitShader(E.engine, s),
      setScale(s) { E.scale = s; E.resize(E.cssW, E.cssH, E.dpr); },
      fallback: reason => E.fail?.('requested', reason || 'fallback requested'),
    });
    Object.defineProperties(I, { exposure: { get: () => E.exposure, enumerable: true }, features: { get: () => E.F, enumerable: true }, lib: { get: () => E.lib, enumerable: true }, environment: { get: () => E.env }, look: { get: () => E.look } });
    return I;
  }
}

const vol = b => b ? (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) : 1e12;
function horizon(img, gain) {
  const { width: w, height: h, rgb } = img, o = [0, 0, 0], y0 = Math.floor(h * 0.44), y1 = Math.max(y0 + 1, Math.floor(h * 0.5)); let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { for (let c = 0; c < 3; c++) o[c] += rgb[(x + y * w) * 3 + c]; n++; }
  return o.map(c => c / n * gain);
}
function lerpAny(a, b, k) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((x, i) => lerpAny(x, b[i], k));
  if (S.isObj(a) && S.isObj(b)) { const o = { ...b }; for (const key in b) if (key in a) o[key] = lerpAny(a[key], b[key], k); return o; }
  return k < 0.5 ? a : b;
}

// Forwarders that core/engine.js may not have yet.
export function installForwarders(engine) {
  const add = (n, f) => { if (!(n in engine)) engine[n] = f; };
  for (const n of ['setEnvironment', 'updateEnvironment', 'setLook', 'updateLook', 'addLight', 'addProbe', 'addVolume', 'addReflector', 'setIrradiance', 'lightObject', 'setSubject', 'setFocus', 'pulse', 'addPass', 'prepare', 'cut', 'clearScene', 'stats', 'capture']) add(n, (...a) => engine.impl[n](...a));
  if (!('post' in engine)) Object.defineProperty(engine, 'post', { get: () => engine.impl.post, configurable: true });
  if (!engine.on) { const ev = new Map(); engine.on = (n, f) => { (ev.get(n) || ev.set(n, new Set()).get(n)).add(f); return () => ev.get(n).delete(f); }; engine.emit = (n, d) => { for (const f of ev.get(n) || []) f(d); }; }
  if (!engine.lightAt.length || !/sampleLight/.test(String(Engine.prototype.lightAt))) { const base = engine.lightAt.bind(engine); engine.lightAt = (pos, out) => engine.light ? base(pos, out) : engine.impl.sampleLight(pos, out || makeSample()); }
}
