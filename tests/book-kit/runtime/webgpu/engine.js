// The gpu implementation of engine.impl. Descriptors, lights, exposure, grading and the irradiance solver
// come from core/, so the same input means the same thing on both backends.
import * as THREE from '../three.gpu.js';
import { velocity } from '../tsl.js';
import { makeSample, hemisphereSH, blendSample, copySample, luminance } from '../core/lighting.js';
import { resolveProbe, resolveReflector, resolveVolume, isSkyState, box as toBox, vec } from '../core/descriptors.js';
import { EnvState, deriveEnvironment, applyToEnv, loadHdri } from '../core/envstate.js';
import { LightList, lightToward } from '../core/lightlist.js';
import { solveIrradiance } from './gi.js';
import { sampleVolume, volumeMean, sceneBounds, visible, shRadiance, pickVolume } from '../core/irradiance.js';
import { samplePano, rotateY, downsample, asPano, projectSH, makePano } from '../core/hdri.js';
import { Exposure, targetEV, guessLuminance, meter, centreWeights } from '../core/exposure.js';
import { PostState, comfortOf } from '../core/poststate.js';
import { Governor } from '../core/governor.js';
import { writeCeiling } from '../core/device.js';
import { TIERS } from '../core/quality.js';
import { clamp, smooth } from '../core/util.js';
import { TUNE, resolveFeatures } from './tuning.js';
import { SceneGPU, P_BASE, PROBE_STRIDE, F_BASE, VOL_STRIDE } from './scene-gpu.js';
import { makeLib } from './lib.js';
import { KitLighting, lit, kitShader, DEBUG_VIEWS } from './material.js';
import { Frame } from './frame.js';
import { SkyDome } from './sky.js';
import { isCubeTex } from './env.js';
import { infoOf, forget, OBJ } from './hints.js';
import { equirectTexture, target, fromHalf } from './gfx.js';
import { kitUniform, setUniform } from './tsl-kit.js';
import { bindLib, familyStatus, isStandIn, isOwned } from './lighting.js';
import { hasMaterial } from '../core/engine.js';
import { createCrowd } from './crowd.js';
import { createStrands } from './strands.js';
import { registerFamilies } from './families.js';

const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _up = new THREE.Vector3(), _sh = new Float32Array(12), _info = {};
const search = () => typeof location !== 'undefined' ? location.search : '';
const ENV_OWNER = { env: true }, heads = new WeakMap();
const boxVol = b => b ? (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]) : 1e9;
const refOf = sh => luminance(sh[0], sh[1], sh[2]) / Math.PI;

function worldOf(t, out) {
  if (!t) return null;
  if (t.isVector3) return out.copy(t);
  if (Array.isArray(t) || ArrayBuffer.isView(t)) return out.fromArray(t);
  if (t.root?.isObject3D) { const b = t.bone?.('head'); return b ? b.getWorldPosition(out) : t.root.getWorldPosition(out).add(_up.set(0, (t.height || 1.7) * 0.9, 0)); }
  if (t.isObject3D) return t.getWorldPosition(out);
  return null;
}

// Whether the first row of an equirect texture is the top of the sky.
const topDown = t => !!t.userData?.kitTopDown || (t.flipY === false && !t.isDataTexture && !t.isRenderTargetTexture);

// Reads an equirect DataTexture into a small panorama.
function pixelsOf(t) {
  const im = t?.image; if (!im?.data || isCubeTex(t)) return null;
  const { width: w, height: h, data } = im, n = data.length / (w * h); if (n < 3) return null;
  const get = data instanceof Uint16Array && t.type === THREE.HalfFloatType ? i => fromHalf(data[i]) : data instanceof Uint8Array || data instanceof Uint8ClampedArray ? i => data[i] / 255 : i => data[i];
  const p = makePano(Math.min(64, w), Math.min(32, h)), down = topDown(t);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) {
    const sy = Math.floor((y + 0.5) / p.height * h), i = (Math.floor((x + 0.5) / p.width * w) + (down ? sy : h - 1 - sy) * w) * n;
    for (let c = 0; c < 3; c++) p.rgb[(x + y * p.width) * 3 + c] = get(i + c);
  }
  return p;
}
function textureBytes(t) {
  const im = t.image; if (!im) return 0;
  if (t.mipmaps?.length && t.isCompressedTexture) return t.mipmaps.reduce((s, m) => s + (m.data?.byteLength || 0), 0);
  const one = Array.isArray(im) ? im[0] : im, w = one?.width || 0, h = one?.height || 0, d = (one?.depth || 1) * (Array.isArray(im) ? im.length : 1);
  return w * h * d * (t.type === THREE.FloatType ? 16 : t.type === THREE.HalfFloatType ? 8 : 4) * (t.generateMipmaps || t.mipmaps?.length ? 1.33 : 1);
}

export class GpuEngine {
  constructor(engine, renderer, o) {
    this.engine = engine; this.r = renderer; this.o = o; this.autoLit = o.autoLit !== false; this.over = { ...(o.features || {}) };
    this.F = resolveFeatures(engine.q.name, this.over, search());
    this.state = new EnvState(); this.lights = new LightList(); this.natives = new Map();
    this.probes = []; this.volumes = []; this.reflectors = []; this.objects = []; this.passes = [];
    this.post = new PostState(engine.post); this.chans = this.post.update(0, engine.comfort);
    this.expo = new Exposure(); this.weights = centreWeights(TUNE.meterW, TUNE.meterH); this.meterT = 0; this.meterBusy = false;
    this.scale = o.scale || 1; this.cssW = 1; this.cssH = 1; this.dpr = 1;
    this.mem = new Map(); this.stat = { cpuMs: 0, frameMs: 16, calls: 0, tris: 0, shadowCalls: 0, giMs: 0 };
    this.debug = null; this.frames = 0; this.subjects = []; this.subjectW = 1; this.subjectR = 0.25; this.focus = null;
    this.volume = null; this.volList = null; this.giDirty = false; this.autoPending = true; this.autoProbe = null; this.needCut = true;
    this.hdri = null; this.hdriJob = null; this.derived = null; this.fade = null; this.jobs = new Set();
    this.eye = new THREE.Vector3(); this.fwd = new THREE.Vector3(); this.prevEye = new THREE.Vector3(); this.prevFwd = new THREE.Vector3();
    this.frustum = new THREE.Frustum(); this.vp = new THREE.Matrix4(); this.shakeA = 0; this.shakeT = 0; this.shakeD = 1; this.settled = 0; this.dt = 0;
    this.gov = !engine.fixedStep && (o.governor === true || (o.governor && typeof o.governor === 'object') || (o.governor === undefined && o.autoTier)) ? new Governor(typeof o.governor === 'object' ? o.governor : {}) : null;
    renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = false; renderer.frameAutoUpdate = false; renderer.info.autoReset = false;
    renderer.autoClear = true;
    this.lighting = new KitLighting(this); renderer.lighting = this.lighting;
    this.impl = this.makeImpl(); engine.impl = this.impl;
    this.build();
    // Families served by a stand-in or by plain `standard`, and GLSL that cannot run here.
    this.fellBack = new Map(); this.foreign = new WeakSet();
    const material = engine.material.bind(engine);
    engine.material = (family, params) => {
      if (!hasMaterial('gpu', family)) { this.report(family, 'standard'); return material(family, params); }
      if (isStandIn(family)) { this.report(family, 'stand-in'); return material(family, params); }
      const m = material(family, params);
      // A module that registered a plain three material for gpu is standing in for its gl family.
      if (!isOwned(family) && !m._kit && !m.isNodeMaterial) this.report(family, 'stand-in');
      return m;
    };
    registerFamilies(this);
    this.setLook(o.look || 'neutral');
    this.setEnvironment(o.env || o.environment || 'default');
    if (o.look) this.setLook(o.look);
  }
  report(family, kind) {
    const r = this.fellBack.get(family); if (r) { r.count++; return; }
    this.fellBack.set(family, { family, kind, count: 1 });
    if (this.o.gpu?.warn !== false) console.warn(kind === 'glsl' ? `kit: '${family}' is GLSL and cannot run on gpu` : `kit: material family '${family}' has no gpu version, using ${kind === 'stand-in' ? 'a stand-in' : 'standard'}`);
    this.engine.emit('familyfallback', { family, kind });
  }
  get env() { return this.state.env; }
  get look() { return this.state.lookNow; }
  get exposure() { return this.expo.value; }

  build() {
    this.G = new SceneGPU(this.r, this.F); this.G.debugOn = !!this.debug;
    // A fifth G-buffer target holds albedo for diffusion and bounce light, where the device has room for it.
    const room = this.r.backend?.device?.limits?.maxColorAttachmentBytesPerSample ?? 32, F = this.F;
    this.G.wide = room >= 40 && F.wide !== 0 && !!(F.sss || F.ssgi) && !!(F.ao || F.ssr || F.contact || F.aa === 'taa');
    this.G.screenSSS = this.G.wide && F.sss > 0;
    this.lib = this.G.lib = makeLib(this.engine, this.G); bindLib(this.engine, this.lib);
    this.frame = new Frame(this); this.frame.custom = this.passes; this.frame.wantSSS = !!this.sawSkin;
    this.sky = new SkyDome(this.G, this.engine.q.level);
    this.lighting.bump();
  }
  teardown() { this.frame.dispose(); this.sky.dispose(); this.G.dispose(); this.reflRT?.dispose(); this.reflRT = null; }
  job(p) { const j = p.catch(() => {}).finally(() => this.jobs.delete(j)); this.jobs.add(j); return j; }

  // ---------- environment ----------
  clearOwned(owner) {
    const keep = x => owner !== undefined && x.owner !== owner;
    this.lights.clear(owner); this.probes = this.probes.filter(keep); this.volumes = this.volumes.filter(keep); this.reflectors = this.reflectors.filter(keep);
    if (owner === undefined || this.autoProbe?.owner === owner) this.autoProbe = null;
  }
  setEnvironment(desc, seconds = 0, partial = false) {
    const ext = isSkyState(desc); if (ext) partial = true;
    const before = seconds > 0 && this.derived ? this.readEnv() : null;
    const d = this.state.setEnv(desc, partial);
    if (ext) { if (d.sunMask !== undefined) this.setSunMask(d.sunMask); desc = { sky: 1, sun: 1, fog: 1 }; }
    if (!partial) {
      this.clearOwned(ENV_OWNER);
      for (const l of d.lights) this.lights.add(l, ENV_OWNER);
      for (const p of d.probes) this.addProbe(p, ENV_OWNER);
      for (const v of d.volumes) this.addVolume(v, ENV_OWNER);
      for (const r of d.reflectors) this.addReflector(r, null, ENV_OWNER);
      if (d.look) this.setLook(d.look, seconds);
      this.needCut = this.needCut || !seconds;
    } else if (desc.look) this.setLook(desc.look, seconds);
    if (d.gi.mode === 'volume') this.setIrradiance(d.gi.volume);
    else if (this.volume?.solved && (!partial || desc.gi)) this.setIrradiance(null);
    this.giDirty = d.gi.mode === 'auto' && (!partial || this.giDirty || (!ext && (!!desc.gi || !!desc.sun || !!desc.sky)));
    const touchesSky = !partial || typeof desc === 'string' || ['sky', 'hdri', 'sun', 'ambient', 'preset', 'background', 'indoor'].some(k => k in Object(desc));
    if (d.hdri?.src && (!this.hdri || this.hdri.src !== d.hdri.src)) {
      const src = d.hdri.src; this.hdri = null;
      this.hdriJob = loadHdri(this.engine.assets, src).then(r => { if (this.disposed || this.env.hdri?.src !== src) return; this.hdri = { ...r, src }; this.derive(); this.giDirty = this.env.gi.mode === 'auto'; },
        e => console.warn('kit: hdri failed', src, e)).finally(() => { this.hdriJob = null; });
    } else if (!d.hdri?.src) this.hdri = null;
    if (!ext && desc?.sunMask !== undefined) this.setSunMask(desc.sunMask);
    if (touchesSky) this.derive(); else this.applyRest(d, desc);
    if (before) { const to = this.readEnv(); this.fade = { from: before, to, t: 0, d: seconds }; this.writeEnv(before); } else if (touchesSky) this.fade = null;
    if (!partial) this.autoPending = true;
    if (touchesSky && !ext) this.dirtyProbes();
    this.G.shadows.invalidate();
    this.engine.emit('environment', d);
    return d;
  }
  updateEnvironment(p, s) { return this.setEnvironment(p, s, true); }
  applyRest(d, p) {
    const e = this.engine.env;
    if (p.fog !== undefined) { e.fogDensity = d.fog.density; if (d.fog.color) e.fogColor.setRGB(...d.fog.color); }
    if (p.wind !== undefined) e.wind.fromArray(d.wind);
    for (const k of ['wet', 'snow', 'rain', 'dust', 'groundY']) if (p[k] !== undefined) e[k] = d[k];
  }
  derive() {
    const d = this.env, e = this.engine.env, S = d.sky, tex = d.hdri?.texture || (!d.hdri && S.texture);
    const D = this.derived = deriveEnvironment(d, { hdri: this.hdri, measured: tex && !S.data ? pixelsOf(tex) : null, width: this.F.env });
    applyToEnv(e, d, D);
    this.envShadow = { sky: [...e.sky], ground: [...e.ground] };
    this.skyTex?.dispose(); this.skyTex = D.pano ? equirectTexture(D.pano) : null;
    this.skyRef = refOf(D.sh); this.envDirty = true;
    // background
    const scene = this.engine.scene, sky = this.sky, u = sky.u;
    if (this.skyObj && this.skyObj !== S.object) { this.skyObj.removeFromParent(); this.skyObj = null; }
    if (S.object) { this.skyObj = S.object; S.object.userData.kit = { ...(S.object.userData.kit || {}), noGI: true, noShadow: true }; if (!S.object.parent) scene.add(S.object); }
    this.bgTex?.dispose(); this.bgTex = null; sky.mesh.removeFromParent();
    const bg = d.background;
    if (Array.isArray(bg)) scene.background = new THREE.Color().setRGB(...bg);
    else if (bg?.isTexture) scene.background = bg;
    else if (bg === 'sky') {
      if (scene.background?.isColor) scene.background = null;
      const showPano = !!(D.source !== 'sky' && (D.background || D.texture) && (!d.hdri || d.hdri.background));
      if (!this.skyObj && !S.external && (showPano || S.type !== 'none')) {
        let flat = !!(S.type === 'flat' || S.studio) && !showPano && !!D.pano, gain = showPano ? D.gain : S.intensity;
        if (showPano) { if (!D.texture) this.bgTex = equirectTexture(downsample(D.background, this.engine.q.level >= 3 ? 2048 : 1024)); sky.setTexture(this.bgTex || D.texture, this.bgTex ? true : topDown(D.texture)); }
        else if (flat) { sky.setTexture(this.skyTex, true); gain = 1; } else sky.setTexture(null);
        u.Z.value.fromArray(S.zenith); u.H.value.fromArray(S.horizon); u.G.value.fromArray(S.ground);
        u.P.value.set(gain, S.clouds || 0, S.glow ?? 1, S.stars || 0);
        const disc = S.sunDisc !== false && !(showPano && D.source === 'custom') && (S.clouds || 0) < 0.85;
        u.P2.value.set(showPano || flat ? 1 : 0, D.rotation, disc ? 12 : 0, Math.max(d.sun.angularRadius * 1.6, 0.006));
        scene.add(sky.mesh);
      }
    }
    const guess = guessLuminance(luminance(D.sh[0], D.sh[1], D.sh[2]), d.indoor ? 0 : D.sun.intensity * 0.5);
    e.exposureSteady = this.steady(guess);
    if (!this.expo.ready) this.expo.ev = this.expo.target = targetEV({ mean: Math.log2(guess), high: Math.log2(guess * 4) }, this.state.look.exposure);
  }
  steady(l) {
    const e = this.state.look.exposure, sg = this.env.suggestedExposure; if (sg && !e.auto) return sg;
    return (e.auto ? 2 ** targetEV({ mean: Math.log2(Math.max(l, 1e-4)), high: -20 }, e) : e.fixed) * 2 ** (e.bias + (this.env.exposure || 0));
  }
  readEnv() { const e = this.engine.env; return { sunDir: e.sunDir.toArray(), sunColor: e.sunColor.toArray(), sunIntensity: e.sunIntensity, sky: [...e.sky], ground: [...e.ground], sh: Array.from(e.sh), fogColor: e.fogColor.toArray(), fogDensity: e.fogDensity }; }
  writeEnv(s) {
    const e = this.engine.env; e.sunDir.fromArray(s.sunDir).normalize(); e.sunColor.fromArray(s.sunColor); e.sunIntensity = s.sunIntensity; e.sky = [...s.sky]; e.ground = [...s.ground]; e.sh = Float32Array.from(s.sh);
    e.fogColor.fromArray(s.fogColor); e.fogDensity = s.fogDensity; this.envShadow = { sky: [...e.sky], ground: [...e.ground] };
  }
  setLook(desc, seconds = 0, partial = false) {
    if (desc && typeof desc === 'object' && desc.ssgi !== undefined) this.giSet = true; else if (!partial || desc?.preset) this.giSet = false;
    const l = this.state.setLook(desc, seconds, partial); this.engine.emit('look', l); return l;
  }
  updateLook(p, s) { return this.setLook(p, s, true); }

  // ---------- lights ----------
  addLight(desc) { return this.lights.add(desc); }
  adoptNatives() {
    if (this.o.adoptLights === false) return;
    const seen = new Set();
    this.engine.scene.traverse(n => {
      if (!(n.isPointLight || n.isSpotLight || n.isRectAreaLight) || n.userData.kitSkip) return;
      seen.add(n); if (this.natives.has(n)) return;
      const l = this.lights.add({ type: n.isSpotLight ? 'spot' : n.isRectAreaLight ? 'area' : 'point', intensity: n.intensity, range: n.distance || undefined, shadow: n.castShadow, angle: n.angle, penumbra: n.penumbra, decay: n.decay,
        ...(n.isRectAreaLight ? { size: [n.width, n.height] } : {}), ...(n.userData.kit || {}) });
      l.native = n; this.natives.set(n, l);
      l.sync = () => {
        let vis = true; for (let p = n; p; p = p.parent) if (!p.visible) { vis = false; break; }
        n.getWorldPosition(l.position); l.color.copy(n.color); l.intensity = n.intensity; l.enabled = vis && !!n.parent;
        if (n.distance) l.range = n.distance;
        if (n.isSpotLight) { n.target.getWorldPosition(_v); l.direction.subVectors(_v, l.position).normalize(); l.angle = n.angle; l.penumbra = n.penumbra; }
        if (n.isRectAreaLight) n.getWorldDirection(l.direction).negate();
      };
    });
    for (const [n, l] of this.natives) if (!seen.has(n)) { l.remove(); this.natives.delete(n); }
  }

  // ---------- probes, volumes, reflectors ----------
  addProbe(desc, owner = null) {
    if (!owner && this.autoProbe) { this.autoProbe.remove(); this.autoProbe = null; }
    const r = resolveProbe(desc); r.data = asPano(r.data);
    const p = { ...r, owner, ready: false, slot: -1, ref: 0.2, enabled: true, gen: 0, refresh() { p.ready = false; }, remove: () => { const i = this.probes.indexOf(p); if (i >= 0) this.probes.splice(i, 1); } };
    p.dispose = p.remove; this.probes.push(p); return p;
  }
  dirtyProbes() { for (const p of this.probes) if (!p.data && !p.texture) p.ready = false; }
  liveProbes() { return this.probes.filter(p => p.enabled).sort((a, b) => b.priority - a.priority || boxVol(a.box) - boxVol(b.box)).slice(0, this.G.envAtlas.slots - 1); }
  addVolume(desc, owner = null) {
    const v = { ...resolveVolume(desc), src: { ...desc }, owner, enabled: true, set(p) { Object.assign(v.src, p); Object.assign(v, resolveVolume(v.src)); return v; }, remove: () => { this.volumes = this.volumes.filter(x => x !== v); } };
    v.dispose = v.remove; this.volumes.push(v); return v;
  }
  addReflector(desc, extra, owner = null) {
    const d = resolveReflector(extra ? { ...(desc.isObject3D ? { mesh: desc } : desc), ...extra } : desc);
    const r = { ...d, owner, enabled: true, remove: () => { const i = this.reflectors.indexOf(r); if (i >= 0) this.reflectors.splice(i, 1); } };
    r.dispose = r.remove; this.placeReflector(r); this.reflectors.push(r); return r;
  }
  placeReflector(r) {
    if (!r.mesh || r.fixed) return;
    const b = new THREE.Box3().setFromObject(r.mesh); if (b.isEmpty()) return;
    const p = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()), ax = s.x < s.y && s.x < s.z ? 0 : s.z < s.y ? 2 : 1;
    r.normal = [0, 0, 0]; r.normal[ax] = 1; r.pos = p.toArray(); if (ax === 1) r.pos[1] = b.max.y;
  }

  // ---------- irradiance ----------
  setIrradiance(v) {
    if (Array.isArray(v)) { this.volList = v.length ? v : null; for (const x of v) x.dims ||= x.n; this.engine.camera.getWorldPosition(_v); return this.bindVolume(this.volList ? pickVolume(this.volList, _v.x, _v.y, _v.z) : null); }
    this.volList = null; return this.bindVolume(v);
  }
  bindVolume(v) {
    this.volume = v || null;
    if (v) {
      v.dims ||= v.n; v.mean = volumeMean(v);
      if (this.env.indoor && v.mean > 0) {
        this.engine.env.exposureSteady = this.steady((v.mean * 0.3) / Math.PI * 1.5);
        // Indoors the default fog takes the colour of the light in the room, not of the sky outside.
        if (!this.env.fog.color) { const n = v.sh.length / 12, c = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) c[k] += v.sh[i * 12 + k]; const g = (v.intensity ?? 1) / n / Math.PI; this.engine.env.fogColor.setRGB(c[0] * g, c[1] * g, c[2] * g); }
      }
    }
    this.G.setVolume(this.volume);
    return this.volume;
  }
  skyRadiance() {
    const d = this.derived;
    if (d.small && !this.env.ambient.sky) return (x, y, z, out) => { const r = rotateY([x, y, z], -d.rotation); samplePano(d.small, r[0], r[1], r[2], out); for (let c = 0; c < 3; c++) out[c] *= d.gain * d.tint[c]; return out; };
    const sh = this.engine.env.sh; return (x, y, z, out) => shRadiance(sh, x, y, z, out);
  }
  solveGI(o = {}) {
    const d = this.env, e = this.engine.env, root = o.root || this.engine.scene, F = this.F;
    this.adoptNatives(); this.lights.update(0, 1); this.engine.camera.getWorldPosition(this.eye);
    let b = toBox(o.bounds) || d.gi.bounds || d.bounds;
    if (!b) { const sb = sceneBounds(root, d.indoor ? null : this.eye, 48); if (!sb) return null; if (!d.indoor) sb.max.y = Math.min(sb.max.y, sb.min.y + 16); b = toBox(sb); }
    const t0 = performance.now();
    const v = solveIrradiance(root, { indoor: !!d.indoor && d.gi.solver !== 'core', bounds: b, probes: o.probes || d.gi.probes || F.gi || 600, rays: o.rays || F.giRays || 32, bounces: o.bounces || 3,
      bounce: (o.bounce ?? d.gi.bounce ?? 1) * this.state.look.bounce, intensity: d.gi.intensity ?? 1, lights: this.lights.items,
      sun: e.sunIntensity > 0 ? { dir: e.sunDir.toArray(), color: [e.sunColor.r, e.sunColor.g, e.sunColor.b].map(c => c * e.sunIntensity) } : null, sky: this.skyRadiance() });
    this.stat.giMs = performance.now() - t0; this.giDirty = false;
    if (v) { v.bounds = b; if (o.apply !== false) { this.setIrradiance(v); this.dirtyProbes(); } }
    return v;
  }
  async bakeIrradiance(o) { return this.solveGI(o); }

  sampleLight(pos, out = makeSample()) {
    const [x, y, z] = vec(pos), e = this.engine.env;
    out.sh.set(e.sh); out.sun = 1; out.spec = 1; out.rim = null; out.live = true; out.sky = 1;
    const vol = this.volList ? pickVolume(this.volList, x, y, z) : this.volume;
    if (vol) {
      sampleVolume(vol, x, y, z, _sh, _info);
      for (let i = 0; i < 12; i++) out.sh[i] += (_sh[i] - out.sh[i]) * _info.inside;
      if (vol.sun) out.sun = 1 + (_info.sun - 1) * _info.inside;
      out.sky = 1 + (_info.vis - 1) * _info.inside;
    }
    out.keys = this.lights.keysAt(x, y, z, { visible: vol?.voxels ? (l, a, b, c) => visible(vol, a, b, c, l.world.x, l.world.y, l.world.z) : null });
    return out;
  }
  lightObject(obj, opts = {}) {
    const root = obj.root?.isObject3D ? obj.root : obj;
    root[OBJ]?.remove();
    const h = { root, slot: this.G.allocObj(), sample: makeSample(), offset: new THREE.Vector3().fromArray(vec(opts.offset, [0, obj.root ? 1.2 : 0.5, 0])), auto: opts.auto ?? !opts.sample, fresh: true, rate: opts.rate ?? 6,
      set: s => { h.auto = false; copySample(s, h.sample); this.G.writeObj(h.slot, h.sample); return h; },
      remove: () => { this.G.freeObjSlot(h.slot); h.slot = 0; if (root[OBJ] === h) delete root[OBJ]; this.objects = this.objects.filter(t => t !== h); forget(root); } };
    h.dispose = h.remove; root[OBJ] = h; this.objects.push(h); forget(root);
    if (opts.sample) h.set(opts.sample); else this.followLight(h, 0);
    return h;
  }
  followLight(h, dt) {
    if (!h.auto) return;
    const s = this._smp ||= makeSample();
    h.root.getWorldPosition(_v).add(h.offset); this.engine.lightAt(_v, s);
    if (h.fresh || !dt) { copySample(s, h.sample); h.fresh = false; } else { blendSample(h.sample, s, 1 - Math.exp(-h.rate * dt)); h.sample.live = !!s.live; }
    this.G.writeObj(h.slot, h.sample);
  }

  // ---------- per-frame state ----------
  update(dt) {
    this.dt += dt; if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
    this.lights.update(dt, comfortOf(this.engine.comfort, 'flash'));
    this.state.step(dt); this.chans = this.post.update(dt, this.engine.comfort);
    const f = this.fade;
    if (f) {
      f.t += dt; const k = smooth(0, 1, Math.min(1, f.t / f.d)), s = {};
      for (const n in f.to) s[n] = typeof f.to[n] === 'number' ? f.from[n] + (f.to[n] - f.from[n]) * k : f.to[n].map((v, i) => f.from[n][i] + (v - f.from[n][i]) * k);
      this.writeEnv(s); if (f.t >= f.d) this.fade = null;
    }
  }

  sync() {
    const e = this.engine.env, d = this.env, u = this.G.u, L = this.look, ex = this.expo.value || 1, s = this.envShadow;
    if (s && (e.sky.some((v, i) => v !== s.sky[i]) || e.ground.some((v, i) => v !== s.ground[i]))) { hemisphereSH(e.sky, e.ground, e.sh); this.envShadow = { sky: [...e.sky], ground: [...e.ground] }; }
    u.time.value = this.engine.time; u.frame.value = this.F.aa === 'taa' ? this.frame.jitter % 64 : 0; u.exposure.value = ex;
    u.wind.value.copy(e.wind); u.weather.value.set(e.wet || 0, e.snow || 0, e.rain || 0, e.groundY || 0);
    const si = Math.max(0, e.sunIntensity), sc = [e.sunColor.r * si, e.sunColor.g * si, e.sunColor.b * si];
    u.sunDir.value.copy(e.sunDir).normalize(); u.sunColor.value.fromArray(sc);
    if (d.sun2) { u.sun2Dir.value.fromArray(d.sun2.dir); u.sun2Color.value.fromArray(d.sun2.color).multiplyScalar(d.sun2.intensity); } else u.sun2Color.value.set(0, 0, 0);
    for (let i = 0; i < 4; i++) u.sh[i].value.set(e.sh[i * 3], e.sh[i * 3 + 1], e.sh[i * 3 + 2]);
    if (this.volume) u.volParams.value.y = this.volume.intensity ?? 1;
    u.vol2.value.y = +d.ambient.fill || 0;
    u.env.value.set(d.reflections.intensity, d.reflections.normalize, this.skyRef, 0);
    const f = d.fog;
    u.fog.value.set(f.height + (f.height === 0 ? e.groundY : 0), f.falloff, f.start, f.max); u.fogColor.value.set(e.fogColor.r, e.fogColor.g, e.fogColor.b, 1);
    u.fog2.value.set(TUNE.fogSunExponent, f.color || d.indoor ? 0 : f.aerial * 0.7, e.fogDensity, 0);
    const fs = d.indoor ? 0 : f.sun * TUNE.fogSunGain; u.fogSun.value.fromArray(f.sunColor ? f.sunColor.map(c => c * f.sun) : sc.map(c => c * fs));
    const c = L.character; u.look.value.set(c.rim, c.fill, c.limit > 0 ? (ex / Math.PI / TUNE.charLightLimit) / c.limit : 0, (TUNE.charMinLevel * Math.PI * 0.5) / ex);
    u.charKey.value.set(-0.5, 0.5, 0.7).normalize().transformDirection(this.engine.camera.matrixWorld);
    u.specMax.value = TUNE.specularClamp / Math.max(ex, 0.05);
    this.sky.u.fog.value.set(e.fogColor.r, e.fogColor.g, e.fogColor.b, e.fogDensity > 0 ? Math.min(f.max, 1 - Math.exp(-e.fogDensity * (f.falloff > 0 ? 1 / f.falloff : 400) * 2)) * (f.color ? 1 : 0.5) : 0);
  }

  writeProbes() {
    const b = this.G.buf, k = this.env.reflections.intensity; let n = 0;
    for (const p of this.liveProbes()) {
      if (!p.ready) continue;
      const o = P_BASE + n++ * PROBE_STRIDE, [x, y, z] = p.pos, r = p.radius, bx = p.box || [x - r, y - r, z - r, x + r, y + r, z + r];
      let ref = 0; if (this.volume) { sampleVolume(this.volume, x, y, z, _sh, _info); if (_info.inside > 0.5) ref = refOf(_sh); }
      b.set(o, x, y, z, p.slot); b.set(o + 1, bx[0], bx[1], bx[2], p.blend); b.set(o + 2, bx[3], bx[4], bx[5], p.project ? 1 : 0); b.set(o + 3, p.intensity * k, ref || p.ref, p.box ? 0 : 1, r);
    }
    this.G.u.probeCount.value = n;
  }
  writeVolumes() {
    const b = this.G.buf, e = this.engine.env, eye = this.eye, dist = v => (v.pos[0] - eye.x) ** 2 + (v.pos[1] - eye.y) ** 2 + (v.pos[2] - eye.z) ** 2;
    const near = t => this.volumes.filter(v => v.enabled && v.type === t).sort((p, q) => dist(p) - dist(q)).slice(0, 4);
    const fogs = near('fog'), shafts = near('shaft');
    fogs.forEach((v, i) => {
      const o = F_BASE + i * VOL_STRIDE, x = v.box;
      b.set(o, ...v.pos, v.density); b.set(o + 1, (x[3] - x[0]) / 2, (x[4] - x[1]) / 2, (x[5] - x[2]) / 2, v.falloff); b.set(o + 2, ...v.color, v.noise); b.set(o + 3, ...v.emissive, v.sphere ? 1 : 0);
    });
    shafts.forEach((v, i) => {
      const o = F_BASE + (i + 4) * VOL_STRIDE, A = v.sun ? e.sunDir.clone().negate() : new THREE.Vector3().fromArray(v.dir);
      const R = new THREE.Vector3().crossVectors(A, Math.abs(A.y) > 0.99 ? _up.set(1, 0, 0) : _up.set(0, 1, 0)).normalize(), U = new THREE.Vector3().crossVectors(R, A);
      const col = v.sun ? [e.sunColor.r, e.sunColor.g, e.sunColor.b].map(c => c * e.sunIntensity * v.intensity * 0.5) : v.color.map(c => c * v.intensity);
      b.set(o, ...v.pos, v.length); b.set(o + 1, A.x, A.y, A.z, v.spread); b.set(o + 2, R.x, R.y, R.z, v.size[0] / 2); b.set(o + 3, U.x, U.y, U.z, v.size[1] / 2); b.set(o + 4, ...col, Math.max(0.02, v.softness) * (v.round ? -1 : 1));
    });
    this.G.u.volCount.value = fogs.length; this.frame.u.shafts.value = shafts.length;
  }

  // ---------- secondary views ----------
  drawView(cam, rt, face, mode, hide) {
    const r = this.r;
    this.G.setView(cam); this.G.u.viewMode.value = mode;
    r.setMRT(null); r.autoClear = true; r.setRenderTarget(rt, face || 0);
    r.setRenderObjectFunction((o, s, c, g, m, gr, ln, cl, pid) => { const i = infoOf(o); if (i.flags.shadowOnly || m._kit?.hooks.scene || hide(o, i)) return; r.renderObject(o, s, c, g, m, gr, ln, cl, pid); });
    try { r.render(this.engine.scene, cam); } finally { r.setRenderObjectFunction(null); this.G.u.viewMode.value = 0; }
  }
  ensureAutoProbe() {
    const d = this.env, eye = this.eye;
    if (!this.F.probes || !d.reflections.auto || this.probes.length || !(d.indoor || d.gi.mode !== 'off')) return;
    let b = d.bounds || this.volume?.bounds; if (!b) { const sb = sceneBounds(this.engine.scene, d.indoor ? null : eye, 40); if (!sb) return; b = toBox(sb); }
    const c = [(b[0] + b[3]) / 2, b[1] + Math.min(1.6, (b[4] - b[1]) / 2), (b[2] + b[5]) / 2];
    if (!d.indoor) { c[0] = clamp(eye.x, b[0], b[3]); c[2] = clamp(eye.z, b[2], b[5]); c[1] = Math.max(b[1], d.groundY) + 2; }
    this.autoProbe = this.addProbe({ pos: c, box: b, project: !!d.indoor, blend: d.indoor ? 0.3 : 4, intensity: 1 }, ENV_OWNER);
  }
  captureProbes(limit = 99) {
    const G = this.G, e = this.engine.env; let n = 0, lit0 = false;
    this.liveProbes().forEach((p, i) => {
      if (p.slot !== i + 1) { p.slot = i + 1; p.ready = false; }
      if (p.ready || n >= limit) return; n++;
      const gen = ++p.gen, measure = () => this.job(G.envAtlas.measure(p.slot).then(v => { if (p.gen === gen && v > 0) p.ref = v; }));
      if (p.data) { const tx = equirectTexture(p.data); G.envAtlas.fill(p.slot, tx, { flip: true }); tx.dispose(); p.ref = refOf(projectSH(p.data)); }
      else if (p.texture) { G.envAtlas.fill(p.slot, p.texture, { flip: topDown(p.texture) }); const px = pixelsOf(p.texture); if (px) p.ref = refOf(projectSH(px)); else measure(); }
      else {
        const pos = new THREE.Vector3().fromArray(p.pos);
        if (!lit0) {
          lit0 = true; const all = this.lights.select(this.eye, null, this.F.lights).slice().sort((a, b) => b.score - a.score);
          G.shadows.assignLocals(all); G.writeLights(all);
          G.shadows.fitSun(this.engine.camera, e.sunDir, { ...this.env.sun, intensity: e.sunIntensity }, this.sunBounds() || [pos.x - 40, pos.y - 20, pos.z - 40, pos.x + 40, pos.y + 30, pos.z + 40]);
          this.syncShadowU(); G.buf.flush(); G.shadows.render(this.engine.scene, { all: true }); this.shadowsDone = false;
        }
        this.writeProbes(); G.buf.flush();
        const pk = G.u.planarK.value.x; G.u.planarK.value.x = 0;
        const cube = G.envAtlas.capture(pos, 500, (c, rt, f) => this.drawView(c, rt, f, 2, (o, i) => i.flags.noProbe || i.flags.dynamic || i.flags.fx || i.char));
        G.u.planarK.value.x = pk;
        G.envAtlas.fill(p.slot, cube);
        p.ref = this.skyRef; measure();
      }
      p.ready = true;
    });
  }
  sunBounds() {
    const d = this.env, b = d.bounds;
    if (d.sun.bounds) return toBox(d.sun.bounds);
    return d.indoor && b && Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 < TUNE.interiorFixedMaxM ? b : null;
  }
  // The character nearest the camera, which gets dense shadows.
  closeUp(cam) {
    if (!this.F.inset || !cam.isPerspectiveCamera) return null;
    const c = this._close ||= { center: new THREE.Vector3(), radius: 0.5, tight: false }, tan = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1);
    let best = null, bd = TUNE.insetMaxM;
    const consider = (t, lift = 0) => {
      if (!worldOf(t, _v)) return; _v.y += lift;
      const dist = _v.distanceTo(this.eye); if (dist >= bd || dist < 0.05) return;
      if (_up.subVectors(_v, this.eye).dot(this.fwd) < dist * 0.5) return;
      bd = dist; best = c.center.copy(_v);
    };
    if (this.subjects.length) consider(this.subjects[0]);
    else if (this.focus?.target) consider(this.focus.target);
    if (!best) for (const o of this.chars || []) {
      if (o.isBone) consider(o, 0.06); else if (o.geometry) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); _c.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); consider(_c); }
    }
    if (!best) return null;
    const half = bd * tan;   // half the visible height at that distance
    c.radius = Math.ceil(clamp(half * 1.5, 0.3, 2.5) * 10) / 10; c.tight = half < TUNE.insetTightM;
    return c;
  }
  syncShadowU() { const sh = this.G.shadows, s = this.env.sun; this.G.u.sunShadow.value.set(sh.sunViews || 0, s.strength ?? 1, s.softness ?? 1, sh.range); this.G.u.splits.value.fromArray(sh.splits); }

  drawReflection(cam) {
    const G = this.G, u = G.u; u.planarK.value.x = 0;
    if (!this.F.planar || !this.reflectors.length || !cam.isPerspectiveCamera) return;
    const eye = this.eye, n = new THREE.Vector3(), p = new THREE.Vector3(); let best = null, bs = -1e9;
    for (const r of this.reflectors) {
      if (!r.enabled || r.strength <= 0 || (r.mesh && !r.mesh.parent)) continue;
      this.placeReflector(r); n.fromArray(r.normal); p.fromArray(r.pos);
      let d = n.dot(eye) - n.dot(p); r.flip = 1;
      if (d < 0 && r.mesh && !r.fixed && r.normal[1] === 0) { r.flip = -1; d = -d; }
      if (d <= 0.01) continue;
      const s = r.priority * 100 - (r.mesh || r.size ? eye.distanceTo(p) : d);
      if (s > bs) { bs = s; best = r; }
    }
    if (!best) return;
    const w = Math.max(16, Math.round(this.frame.w * this.F.planar)), h = Math.max(16, Math.round(this.frame.h * this.F.planar));
    if (!this.reflRT) { this.reflRT = target(w, h, { depth: true, mips: true, name: 'planar' }); this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.coordinateSystem = THREE.WebGPUCoordinateSystem; }
    else if (this.reflRT.width !== w || this.reflRT.height !== h) this.reflRT.setSize(w, h);
    n.fromArray(best.normal).multiplyScalar(best.flip); p.fromArray(best.pos);
    const rc = this.reflCam, plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p);
    const refl = v => v.addScaledVector(n, -2 * plane.distanceToPoint(v));
    const rot = new THREE.Matrix4().extractRotation(cam.matrixWorld);
    rc.position.copy(refl(eye.clone())); rc.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); rc.lookAt(refl(new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(eye)));
    rc.near = cam.near; rc.far = cam.far; rc.layers.mask = cam.layers.mask; rc.updateMatrixWorld(true);
    rc.projectionMatrix.copy(cam.projectionMatrix);
    u.planar.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
    // oblique near plane (Lengyel) for WebGPU clip depth 0..1
    const cpl = plane.clone().applyMatrix4(rc.matrixWorldInverse), c = new THREE.Vector4(cpl.normal.x, cpl.normal.y, cpl.normal.z, cpl.constant), e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(1 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z; e[14] = c.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    G.planarNode.value = G.black;
    const vis = best.mesh?.visible; if (best.mesh) best.mesh.visible = false;
    try { this.drawView(rc, this.reflRT, 0, 1, (o, i) => i.flags.noReflect); } finally { if (best.mesh) best.mesh.visible = vis; }
    G.planarNode.value = this.reflRT.texture;
    u.planarPlane.value.set(n.x, n.y, n.z, n.dot(p)); u.planarK.value.set(best.strength, best.distortion, best.tolerance, Math.log2(Math.max(w, h)) * 0.75);
  }

  // ---------- frame ----------
  resize(w, h, dpr = 1) {
    this.cssW = Math.max(1, w); this.cssH = Math.max(1, h); this.dpr = dpr || 1;
    const lim = Math.min(1, Math.sqrt((this.engine.q.maxPx || 2e6) / Math.max(w * h * this.dpr * this.dpr, 1)));
    const k = this.dpr * (this.engine.fixedStep && this.o.native !== false ? 1 : lim);
    this.outW = Math.max(1, Math.round(w * k)); this.outH = Math.max(1, Math.round(h * k));
    this.r.setPixelRatio(1); this.r.setSize(this.outW, this.outH, false);
    const s = this.scale * (this.F.taau || 1) * (this.gov ? this.gov.scale : 1);
    this.frame.resize(Math.max(1, Math.round(this.outW * s)), Math.max(1, Math.round(this.outH * s)), this.outW, this.outH);
    if (this.outRT) this.outRT.setSize(this.outW, this.outH);
    this.shadowsDone = false; this.settled = 0;   // history restarts; exposure carries over
  }

  prepareFrame(force) {
    const cam = this.engine.camera, G = this.G, e = this.engine.env, d = this.env, eye = this.eye, flash = comfortOf(this.engine.comfort, 'flash');
    if (cam.coordinateSystem !== THREE.WebGPUCoordinateSystem) { cam.coordinateSystem = THREE.WebGPUCoordinateSystem; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); this.engine.scene.updateMatrixWorld();
    cam.getWorldPosition(eye); cam.getWorldDirection(this.fwd);
    if (eye.distanceTo(this.prevEye) > TUNE.cutDistanceM || this.fwd.angleTo(this.prevFwd) > TUNE.cutAngleRad) this.needCut = true;
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.vp, THREE.WebGPUCoordinateSystem);
    if (this.volList?.length > 1) { const v = pickVolume(this.volList, eye.x, eye.y, eye.z); if (v !== this.volume) this.bindVolume(v); }
    if (this.frames % 30 === 0 || this.needCut || force) this.adoptNatives();
    this.lights.update(0, flash);
    if (this.giDirty && !this.hdriJob) { this.giDirty = false; if (this.F.gi && !(this.volume && !this.volume.solved)) this.solveGI(); }
    for (const h of this.objects) this.followLight(h, this.dt);
    // compile-time switches, enabled on first use
    const V = G.variant; let bump = false; const want = (k, on) => { if (on && !V[k]) bump = V[k] = true; };
    want('shapes', this.lights.items.some(h => h.type === 'tube' || h.type === 'area'));
    want('objects', G.freeObj.length < TUNE.maxObjectSamples);
    want('planar', this.F.planar && this.reflectors.length); want('mask', this.sunMask?.texture);
    if (bump) this.lighting.bump();
    if (!this.F.ssgi && this.state.look.ssgi > 0 && this.over.ssgi === undefined) { this.over.ssgi = true; this.applyFeatures(); return this.prepareFrame(force); }
    this.sync();
    if (this.envDirty) { const D = this.derived, t = this.skyTex || D.texture; if (t) G.envAtlas.fill(0, t, { rotation: D.rotation, gain: D.gain, tint: D.tint, flip: this.skyTex ? true : topDown(t) }); this.envDirty = false; }
    if ((this.autoPending || force) && !this.hdriJob) { this.autoPending = false; this.ensureAutoProbe(); }
    this.captureProbes(this.engine.fixedStep || force || this.needCut ? 99 : 1);
    const list = this.lights.select(eye, this.frustum, this.F.lights).slice().sort((a, b) => b.score - a.score);
    const near = this.closeUp(cam);
    G.shadows.assignLocals(list, near); G.writeLights(list);
    G.shadows.fitSun(cam, G.u.sunDir.value, { ...d.sun, intensity: e.sunIntensity }, this.sunBounds(), near);
    this.syncShadowU(); this.writeProbes(); this.writeVolumes(); G.buf.flush();
  }

  scan() {
    let tr = false, copy = !!this.wantCopy, only = false; const chars = this.chars = [];
    this.engine.scene.traverseVisible(o => {
      if (!o.material) return;
      if (this.F.inset && chars.length < 16) {
        const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
        if (o.isSkinnedMesh || m0?._kit?.char || o.userData?.kit?.character) {
          let head = null;
          if (o.isSkinnedMesh && o.skeleton) { head = heads.get(o.skeleton); if (head === undefined) heads.set(o.skeleton, head = o.skeleton.bones.find(b => b.name === 'head') || null); }
          if (head) { if (!chars.includes(head)) chars.push(head); } else if (!o.isSkinnedMesh || !chars.length) chars.push(o);
        }
      }
      if (o.userData?.kit?.shadowOnly || (!o.castShadow && o.parent?.userData?.kit?.shadowOnly)) only = true;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.transparent || m.transmission > 0) { tr = true; if (m._kit?.hooks.scene) copy = true; }
        else if (!this.frame.wantSSS && m._kit?.hooks.model === 'skin') { this.sawSkin = this.frame.wantSSS = true; if (this.G.screenSSS) this.frame.rebuild(); }
        if (!m._kit && !m.isNodeMaterial && (m.isShaderMaterial || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) && !this.foreign.has(m)) { this.foreign.add(m); this.report('glsl:' + (m.name || m.userData?.family || m.type), 'glsl'); }
      }
    });
    this.G.shadows.anyOnly = only;
    return { tr, copy, only };
  }

  render(dt = 0, { settle = false } = {}) {
    if (this.dead || this.disposed) return;
    if (!this.outW) this.resize(this.engine.width > 1 ? this.engine.width : 1280, this.engine.height > 1 ? this.engine.height : 720, 1);
    const t0 = performance.now(), r = this.r, cam = this.engine.camera, scene = this.engine.scene, fixed = this.engine.fixedStep;
    if (!settle) {
      if (this.lastT) {
        const el = (t0 - this.lastT) / 1000; if (el > 0 && (!this.gov || el < 1)) this.stat.frameMs += (el * 1000 - this.stat.frameMs) * 0.05;
        if (this.gov) {
          const i = TIERS.indexOf(this.engine.q.name), floor = TIERS.indexOf(this.o.governor?.minTier || 'low'), g = this.gov.update(el, i > Math.max(floor, 1) && this.o.governor?.dropTier !== false);
          if (g === 'scale') this.resize(this.cssW, this.cssH, this.dpr);
          else if (g === 'drop') { writeCeiling(TIERS[i - 1]); this.engine.setTier(TIERS[i - 1]); this.o.onTier?.(this.engine.q); }
        }
      }
      this.lastT = t0;
      if (!this.forwardsUpdate && dt) this.update(dt); else if (!dt) this.chans = this.post.update(0, this.engine.comfort);
    }
    r.info.reset(); r.updateFrame(settle ? 0 : dt);
    if (!this.frame.g) this.resize(this.cssW, this.cssH, this.dpr);
    const sc = this.scan();
    if (settle && this.shadowsDone && !this.needCut) { this.sync(); this.writeProbes(); this.G.buf.flush(); }
    else {
      if (this.perFrame) for (const f of this.perFrame) f();
      this.prepareFrame(false);
      if (!this.frame.g) this.resize(this.cssW, this.cssH, this.dpr);
      this.G.shadows.render(scene, { all: fixed || this.needCut }); this.shadowsDone = true; this.stat.shadowCalls = this.G.shadows.calls;
      this.drawReflection(cam);
      this.G.setView(cam);
    }
    const step = settle ? 0 : this.dt; if (!settle) { this.dt = 0; this.settled = 0; }
    const G = this.G, fr = this.frame, cut = this.needCut;
    if (cut) { fr.cut(); this.expo.settled = false; }
    this.updateExposure(step, cut);

    // post uniforms
    const L = this.look, P = this.chans, fu = fr.u, d = this.env, V = d.volumetric, e = this.engine.env, mo = P.motion ?? 1;
    fr.setGrade(this.debug ? {} : L.grade);
    fu.fx.value.set(L.ao, L.contact, L.ssr, !this.F.ssgi ? 0 : this.giSet && this.over.ssgi === undefined ? L.ssgi : L.ssgi || 1);
    // Where a volume already holds the bounce, gathered light mostly replaces it.
    fu.giK.value.set(TUNE.giGain * (L.bounce ?? 1), this.volume ? 0.8 : 0.35, 0, 0);
    fu.vol.value.set(V.density, V.anisotropy, e.sunIntensity > 0 ? V.sun * TUNE.volSunGain : 0, V.lights * TUNE.volLightGain);
    fu.vol2.value.set(V.ambient, V.noise, Math.min(V.distance, d.indoor ? 200 : Math.max(TUNE.volMaxDistanceM, V.distance)), V.falloff);
    fu.vol3.value.set(V.height, d.indoor ? 0 : 1, 0, 0); fu.volColor.value.fromArray(V.color);
    fu.bloom.value.set(L.bloom.strength * 2, L.bloom.threshold, L.bloom.radius, 0);
    fu.grade.value.set(L.vignette + P.vignette, this.engine.q.level ? L.grain : 0, L.sharpen, L.aberration * mo + P.aberration);
    fu.fade.value.set(...P.fadeColor, P.fade); fu.flash.value.set(...P.flashColor, P.flash * 2); fu.damage.value.set(...P.damageColor, P.damage); fu.tint.value.set(...P.tint, P.tintAmount);
    fu.misc.value.set(P.desaturate, P.blur, P.distort, P.letterbox); fu.misc2.value.set(P.frost, P.wet, this.engine.time, P.heat); fu.misc3.value.set(P.glitch, 0, 0, 0);
    const waves = (P.waves || []).map(w => { const s = this.project(w.pos, w.radius ?? 1); return s && [...s, w.strength ?? 1]; }).filter(Boolean);
    fu.waves.forEach((u, i) => waves[i] ? u.value.fromArray(waves[i]) : u.value.set(0, 0, 0, 0));
    const dof = this.focusParams();
    if (dof) { const k = Math.min(fr.pw, fr.ph) / 1080 / 2; fu.dof.value.set(dof.focus, dof.scale * (fr.ph / 2), TUNE.dofMaxPx * k * clamp(dof.strength, 0.5, 1.5), 0); }
    fu.mb.value = (this.F.forceMotionBlur || L.motionBlur || 0) * mo;
    let shake = null;
    if (this.shakeT > 0) { const a = this.shakeA * (this.shakeT / this.shakeD) * comfortOf(this.engine.comfort, 'shake') * 0.02, t = this.engine.time * 40; shake = [Math.sin(t * 1.3) * a + Math.sin(t * 2.9) * a * 0.5, Math.sin(t * 1.7 + 1) * a]; }

    fr.setCamera(cam, shake, fixed); velocity.setProjectionMatrix(fr.proj0);
    const bg = scene.background; r.setClearColor(0x000000, this.o.alpha ? 0 : 1);
    const auto = scene.matrixWorldAutoUpdate; scene.matrixWorldAutoUpdate = false;
    try {
      fr.render(kind => {
        r.opaque = kind === 'opaque'; r.transparent = kind === 'transparent';
        if (kind === 'transparent') scene.background = null;
        if (sc.only) r.setRenderObjectFunction((o, s, c, g, m, gr, ln, cl, pid) => { if (!infoOf(o).flags.shadowOnly) r.renderObject(o, s, c, g, m, gr, ln, cl, pid); });
        r.render(scene, cam); r.setRenderObjectFunction(null); r.opaque = r.transparent = true;
        if (kind === 'opaque') { this.stat.calls = r.info.render.drawCalls; this.stat.tris = r.info.render.triangles; }
      }, this.outputTarget(), { transparent: sc.tr, needCopy: sc.copy, vol: !!this.F.vol && (V.density > 0 || G.u.volCount.value > 0 || fu.shafts.value > 0), dof: !!dof, mb: fu.mb.value > 0 && !cut && !settle, bloom: L.bloom.strength > 0, blur: P.blur > 0, occ: L.ao > 0 || L.contact > 0 });
    } finally {
      scene.background = bg; scene.matrixWorldAutoUpdate = auto; r.opaque = r.transparent = true; r.autoClear = true; r.setMRT(null); r.setRenderObjectFunction(null);
      fr.restoreCamera(cam); velocity.setProjectionMatrix(null); r.setRenderTarget(null);
    }
    this.prevEye.copy(this.eye); this.prevFwd.copy(this.fwd); this.needCut = false; this.frames++;
    if (!settle) { this.stat.cpuMs += (performance.now() - t0 - this.stat.cpuMs) * (this.stat.cpuMs ? 0.1 : 1); this.present?.(); }
  }
  outputTarget() {
    if (!this.offscreen) return null;
    if (!this.outRT) this.outRT = target(this.outW, this.outH, { type: THREE.UnsignedByteType, name: 'out' });
    return this.outRT;
  }
  // Screen position (top-left origin) and radius of a world point.
  project(t, radius) {
    if (!worldOf(t, _v)) return null; const cam = this.engine.camera, z = -_v.clone().applyMatrix4(cam.matrixWorldInverse).z; if (z <= 0) return null;
    _v.project(cam); return [_v.x * 0.5 + 0.5, 0.5 - _v.y * 0.5, (radius / z) * cam.projectionMatrix.elements[5] * 0.5];
  }
  focusParams() {
    const L = this.look, f = this.focus; if (!f || !L.dof.enabled || !this.F.dof) return null;
    const cam = this.engine.camera; let dist = f.distance;
    if (f.target && worldOf(f.target, _v)) dist = -_v.applyMatrix4(cam.matrixWorldInverse).z;
    if (!(dist > 0)) return null;
    const strength = (f.strength ?? 1) * L.dof.strength; if (strength <= 0) return null;
    // thin lens; aperture is an f-number
    const focal = (TUNE.dofSensorM / 2) * cam.projectionMatrix.elements[5], N = f.fstop ?? f.aperture ?? 2.8, A = focal / Math.max(N, 0.5), S1 = Math.max(dist, focal * 2);
    return { focus: S1, scale: ((A * focal) / (S1 - focal) / TUNE.dofSensorM) * strength, strength };
  }

  // ---------- exposure ----------
  meterNow(logs) {
    const W = TUNE.meterW, H = TUNE.meterH; let ss = 0, sw = 0;
    const subs = this.subjects.slice(0, 2).map(s => this.project(s, this.subjectR)).filter(s => s && Math.abs(s[0] - 0.5) <= 0.55 && Math.abs(s[1] - 0.5) <= 0.55);
    if (subs.length) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let k = 0; for (const s of subs) k = Math.max(k, 1 - smooth(0.6, 1.2, Math.hypot(((x + 0.5) / W - s[0]) * W / H, (y + 0.5) / H - s[1]) / Math.max(0.04, s[2])));
      ss += logs[x + y * W] * k; sw += k;
    }
    this.expo.measure(meter(logs, this.weights), this.look.exposure, sw > 0.3 ? ss / sw : null, this.subjectW); this.expo.settled = true;
  }
  baseExposure(E) { const b = this.engine.env.exposure ?? 1, sg = this.env.suggestedExposure; return sg ? (E.auto && this.F.meter ? 1 : b !== 1 ? b : sg / (E.auto ? 2 ** this.expo.ev : 1)) : b; }
  updateExposure(dt, cut) {
    const X = this.look.exposure;
    if (this.debug && this.expo.ready) { this.applyExposure(0); return; }   // debug views keep the exposure of the lit image
    if (cut && X.auto) this.expo.reset();
    this.meterT -= dt;
    if (X.auto && this.F.meter && !this.engine.fixedStep && !this.meterBusy && this.frames > 0 && !cut && (this.meterT <= 0 || !this.expo.ready)) {
      this.meterT = 1 / TUNE.meterHz; this.meterBusy = true;
      this.frame.readMeter().then(d => { if (!this.disposed) this.meterNow(d); }).catch(() => {}).finally(() => { this.meterBusy = false; });
    }
    this.applyExposure(dt);
  }
  applyExposure(dt = 0, snap = false) {
    const X = this.look.exposure;
    const v = this.expo.update(dt, X, (this.env.exposure || 0) + this.chans.exposure, this.baseExposure(X), snap);
    this.engine.env.exposureNow = v; this.frame.u.exposure.value = Math.max(v, 1e-3); this.G.u.exposure.value = v;
  }

  // ---------- capture ----------
  async readPixels({ settle } = {}) {
    if (this.hdriJob) { await this.hdriJob; this.needCut = true; }
    if (!this.frames || this.needCut) this.render(0);
    if (this.jobs.size) { await Promise.all([...this.jobs]); if (this.engine.fixedStep) this.render(0, { settle: true }); }
    const fixed = this.engine.fixedStep; let n = settle ?? (fixed ? (this.F.aa === 'taa' ? TUNE.taaSettleFrames : 1) : 0);
    if (this.look.exposure.auto && this.F.meter && (fixed && !this.debug ? !this.settled : !this.expo.ready)) {
      const was = this.expo.value; this.expo.reset(); this.meterNow(await this.frame.readMeter()); this.applyExposure(0, true);
      // bloom and volumetrics depend on exposure, so draw once more with the metered value
      if (fixed && !this.testing && Math.abs(Math.log2(this.expo.value / was)) > 0.05) { this.frame.cut(); n = Math.max(n, 1); }
    }
    for (let i = this.settled; i < n; i++) { this.render(0, { settle: true }); if (i % 4 === 3) await this.idle(); }
    this.settled = Math.max(this.settled, n);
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
    const img = await this.readPixels(opts || {});
    if (type === 'raw') return img;
    const c = typeof document === 'undefined' ? new OffscreenCanvas(img.width, img.height) : Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.data.buffer, img.data.byteOffset, img.data.byteLength), img.width, img.height), 0, 0);
    return c.toDataURL(type, opts?.quality ?? TUNE.captureQuality);
  }

  // ---------- lifecycle ----------
  async prepare(root) {
    if (this.hdriJob) await this.hdriJob;
    if (!this.outW) this.resize(this.engine.width > 1 ? this.engine.width : 1280, this.engine.height > 1 ? this.engine.height : 720, 1);
    const cam = this.engine.camera, r = this.r;
    if (this.perFrame) for (const f of this.perFrame) f(); this.scan(); this.prepareFrame(true);
    r.setRenderTarget(this.frame.g); r.setMRT(this.frame.full ? this.frame.mrt : null);
    try { await r.compileAsync(root || this.engine.scene, cam, root && root !== this.engine.scene ? this.engine.scene : null); }
    catch (e) { console.warn('kit: warm-up failed', e); } finally { r.setMRT(null); r.setRenderTarget(null); }
    await Promise.all([...this.jobs]);
    this.needCut = true; this.gov?.reset();
  }
  invalidate() {
    this.G.shadows.invalidate(); this.shadowsDone = false; this.dirtyProbes();
    if (this.autoProbe) { this.autoProbe.remove(); this.autoProbe = null; }
    if (this.env.gi.mode === 'auto') this.giDirty = true; forget(this.engine.scene); this.autoPending = true;
  }
  clearScene() {
    this.clearOwned(); this.setIrradiance(null); this.natives.clear(); for (const h of [...this.objects]) h.remove();
    this.giDirty = false; this.needCut = true; this.autoPending = true; this.G.shadows.invalidate();
  }
  setTier() { this.applyFeatures(); }
  applyFeatures() {
    const F = resolveFeatures(this.engine.q.name, this.over, search());
    if (JSON.stringify(F) === JSON.stringify(this.F)) return;
    this.F = F; this.teardown(); this.build();
    for (const h of this.lights.items) h.shadowSlot = -1;
    for (const p of this.probes) { p.ready = false; p.slot = -1; }
    this.engine.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m._kit) { m._kit.objSlot = 0; m.needsUpdate = true; } });
    for (const h of this.objects) { h.slot = this.G.allocObj(); this.G.writeObj(h.slot, h.sample); }
    this.G.setVolume(this.volume); if (this.volume?.solved) this.giDirty = true;
    if (this.sunMask) this.setSunMask(this.sunMask);
    if (this.debug) this.setDebug(this.debug);
    this.derive(); this.shadowsDone = false; this.needCut = true;
    if (this.outW) this.resize(this.cssW, this.cssH, this.dpr);
  }
  setSunMask(m) {
    this.sunMask = m?.texture ? m : null; const G = this.G;
    if (!this.sunMask) { G.u.maskK.value = 0; G.maskNode.value = G.white; return; }
    G.maskNode.value = m.texture; if (m.matrix?.isMatrix4) G.u.mask.value.copy(m.matrix); else if (m.matrix) G.u.mask.value.fromArray(m.matrix); G.u.maskK.value = m.strength ?? 1;
  }
  setDebug(v) {
    const i = Math.max(0, DEBUG_VIEWS.indexOf(v || '')); this.debug = i ? v : null; this.G.u.debug.value = i >= 10 ? 0 : i;
    if (!!i !== this.G.debugOn) { this.G.debugOn = !!i; this.lighting.bump(); }
    this.frame.rebuild(); this.needCut = true;
  }
  memoryReport() {
    const seen = new Set(), geos = new Set(); let tex = 0, geo = 0;
    const addT = t => { if (t?.isTexture && !seen.has(t)) { seen.add(t); tex += textureBytes(t); } };
    this.engine.scene.traverse(n => {
      if (n.geometry && !geos.has(n.geometry)) { geos.add(n.geometry); for (const a of Object.values(n.geometry.attributes)) geo += a.array?.byteLength || a.data?.array?.byteLength || 0; geo += n.geometry.index?.array.byteLength || 0; }
      for (const m of n.material ? [].concat(n.material) : []) { for (const k in m) if (m[k]?.isTexture) addT(m[k]); for (const t of m._kit?.textures || []) addT(t); if (m._kit?.bake) { addT(m._kit.bake.map); addT(m._kit.bake.dirMap); } }
    });
    let extra = 0; for (const b of this.mem.values()) extra += b;
    const G = this.G, targets = this.frame.bytes() + G.shadows.W * G.shadows.H * 4 + G.envAtlas.bytes() + G.buf.data.byteLength + G.clusterAttr.array.byteLength + G.volTex.image.data.byteLength + (this.reflRT ? this.reflRT.width * this.reflRT.height * 14 : 0);
    const mb = b => Math.round(b / 104857.6) / 10;
    return { texMB: mb(tex + extra), geoMB: mb(geo), targetMB: mb(targets), tracked: Object.fromEntries([...this.mem].map(([k, b]) => [k, mb(b)])) };
  }
  stats() {
    const m = this.r.info.memory, r = this.memoryReport(), s = this.stat, info = this.impl.gpuInfo || {};
    return { backend: 'gpu', tier: this.engine.q.name, width: this.frame.w, height: this.frame.h, scale: this.frame.w / (this.outW || 1), fps: Math.round(1000 / Math.max(s.frameMs, 1e-3)),
      cpuMs: +s.cpuMs.toFixed(2), frameMs: +s.frameMs.toFixed(2), calls: s.calls, tris: s.tris, shadowCalls: s.shadowCalls,
      lights: this.G.u.lightCount.value, totalLights: this.lights.items.length, shadowedLights: this.G.shadows.locals.size, cascades: this.G.shadows.sunViews || 0, probes: this.probes.length,
      programs: m.programs, textures: m.textures, geometries: m.geometries, texMB: r.texMB, targetMB: r.targetMB, geoMB: r.geoMB,
      exposure: +this.expo.value.toFixed(3), ev: +this.expo.ev.toFixed(2), hdr: true, giMs: Math.round(s.giMs), fallbackFamilies: [...this.fellBack.keys()], gpu: `${info.vendor || ''} ${info.architecture || ''}`.trim() };
  }
  // Hands the camera back in the convention WebGL expects.
  releaseCamera() { const cam = this.engine.camera; if (cam.coordinateSystem === THREE.WebGPUCoordinateSystem) { cam.coordinateSystem = THREE.WebGLCoordinateSystem; cam.updateProjectionMatrix(); } }
  dispose() {
    if (this.disposed) return; this.disposed = true;
    this.teardown(); this.outRT?.dispose(); this.capRT?.dispose(); this.skyTex?.dispose(); this.bgTex?.dispose();
    this.releaseCamera();
    for (const d of this.disposers || []) d();
    Promise.resolve(this.r.dispose()).catch(() => {}).finally(() => this.onDisposed?.());
  }

  makeImpl() {
    const E = this, I = { _owner: E, backend: 'gpu', state: E.state, mode: { lighting: 'kit', post: true, embedded: false } };
    for (const k of ['resize', 'render', 'setTier', 'setEnvironment', 'updateEnvironment', 'setLook', 'updateLook', 'addLight', 'bakeIrradiance', 'sampleLight', 'lightObject', 'setSunMask', 'prepare', 'invalidate', 'clearScene', 'capture', 'readPixels', 'stats', 'dispose']) I[k] = (...a) => E[k](...a);
    const ch = E.engine.post, postFn = Object.setPrototypeOf(s => { E.post.setLayer(s); return ch; }, ch);
    for (const k of Object.keys(ch)) Object.defineProperty(postFn, k, { get: () => ch[k], set: v => { ch[k] = v; }, enumerable: true });
    const buffers = () => { E.wantCopy = true; return E.frame.g ? { color: E.frame.copyRT.texture, depth: E.frame.zRT.texture, rawDepth: E.frame.g.depthTexture, width: E.frame.w, height: E.frame.h, near: E.engine.camera.near, far: E.engine.camera.far, reversed: false, linear: true } : null; };
    Object.assign(I, {
      update(dt) { E.forwardsUpdate = true; E.update(dt); },
      beforeRender() { E.prepareFrame(false); },
      addProbe: d => E.addProbe(d), addVolume: d => E.addVolume(d), addReflector: (d, x) => E.addReflector(d, x),
      setIrradiance(v) { E.giDirty = false; return E.setIrradiance(v); },
      lights: () => E.lights.items.slice(),
      lightsNear(pos, max = 4) {
        const [x, y, z] = vec(pos), o3 = [0, 0, 0];
        return E.lights.items.concat(E.lights.flashes).filter(l => l.power > 0).map(l => [lightToward(l, x, y, z, o3) * l.power, l]).filter(e => e[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, max)
          .map(([, l]) => ({ pos: l.world.clone(), color: [l.color.r, l.color.g, l.color.b], intensity: l.power, range: l.range, handle: l }));
      },
      flash: (pos, color, intensity, range, life) => E.lights.flash(pos, color, intensity, range, life, comfortOf(E.engine.comfort, 'flash')),
      cut() { E.needCut = true; E.expo.settled = false; },
      setSubject(t, o = {}) { E.subjects = !t ? [] : Array.isArray(t) && typeof t[0] !== 'number' ? t : [t]; E.subjectW = o.weight ?? 1; E.subjectR = o.radius ?? 0.25; },
      setFocus(d) { E.focus = d == null ? null : typeof d === 'number' ? { distance: d } : d; },
      post: postFn,
      pulse: (c, a, s, col) => E.post.pulse(c, a, s, col), fadeTo: (c, v, s) => E.post.to(c, v, s),
      shake(a = 0.5, dur = 0.4) { E.shakeA = Math.max(a, E.shakeT > 0 ? E.shakeA * (E.shakeT / E.shakeD) : 0); E.shakeT = E.shakeD = Math.max(dur, 0.01); },
      getExposure: () => E.expo.value,
      addPass(d) {
        const uniforms = {}; for (const [k, v] of Object.entries(d.uniforms || {})) uniforms[k] = kitUniform(v && typeof v === 'object' && 'value' in v && !v.isNode ? v.value : v);
        const ok = typeof d.tsl === 'function', c = { stage: d.stage || 'hdr', order: d.order || 0, tsl: d.tsl, uniforms, enabled: ok };
        const h = { uniforms, stage: c.stage, order: c.order, supported: ok, get enabled() { return c.enabled; }, set enabled(v) { if (ok && c.enabled !== !!v) { c.enabled = !!v; E.frame.rebuild(); } },
          set(k, v) { if (uniforms[k]) setUniform(uniforms[k], v); return h; }, remove() { const i = E.passes.indexOf(c); if (i >= 0) { E.passes.splice(i, 1); E.frame.rebuild(); } } };
        if (ok) { E.passes.push(c); E.frame.rebuild(); } else if (d.glsl) E.report('pass:' + (d.name || c.stage), 'glsl');
        return h;
      },
      buffers, sceneBuffers: buffers,
      setHostBuffers() {}, postProcess() {},
      setCamera(c) { E.engine.camera = c; E.needCut = true; },
      setScene(s) { E.engine.scene = s; if (E.sky.mesh.parent) s.add(E.sky.mesh); E.needCut = true; },
      memory: { track: (k, b) => E.mem.set(k, b), untrack: k => E.mem.delete(k), report: () => E.memoryReport() },
      debug: v => E.setDebug(v),
      lit: (p, h) => lit(E.engine, p, h), kitShader: s => kitShader(E.engine, s), shader: s => kitShader(E.engine, s), adopt: root => root,
      setScale(s) { E.scale = s; E.resize(E.cssW, E.cssH, E.dpr); },
      setFeatures(f) { Object.assign(E.over, f); E.applyFeatures(); },
      families: () => ({ ...familyStatus(), used: [...E.fellBack.keys()], fellBack: [...E.fellBack.values()].map(r => ({ ...r })) }),
      crowd: d => createCrowd(E.engine, d), strands: d => createStrands(E.engine, d),
      fallback: reason => E.fail?.('requested', reason || 'fallback requested'),
    });
    Object.defineProperties(I, {
      exposure: { get: () => E.expo.value, enumerable: true }, features: { get: () => E.F, enumerable: true }, lib: { get: () => E.lib, enumerable: true },
      environment: { get: () => E.state.env }, look: { get: () => E.state.look }, irradiance: { get: () => E.volume }, contextLost: { get: () => !!E.dead }, uniforms: { get: () => E.G.u },
    });
    return I;
  }
}
