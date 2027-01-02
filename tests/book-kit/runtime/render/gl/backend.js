// The gl backend: owns the frame on three.js WebGLRenderer.
import * as THREE from '../../three.gl.js';
import { createContext, litWith, shaderWith, STATE } from './lighting.js';
import { G } from './glsl.js';
import { createClusters } from './clusters.js';
import { createShadows } from './shadows.js';
import { createProbes, panoTexture } from './probes.js';
import { createReflections } from './reflect.js';
import { createSky } from './sky.js';
import { createPost, halton } from './post.js';
import { installHook, adopt, forget, OBJ } from './hook.js';
import { TUNE, featuresFor } from '../tuning.js';
import { resolveEnvironment, resolveProbe, resolveReflector, resolveVolume, resolveLight, isSkyState, box as toBox, vec } from '../../core/descriptors.js';
import { EnvState, fitHaze, giGains, daylightOf, INDOOR, deriveEnvironment, applyToEnv, loadHdri } from '../../core/envstate.js';
import { LightList, lightToward } from '../../core/lightlist.js';
import { solveIrradiance, sampleVolume, volumeMean, volumeColor, sceneBounds, visible, shRadiance, pickVolume } from '../../core/irradiance.js';
import { samplePano, rotateY, downsample, asPano } from '../../core/hdri.js';
import { Exposure, METER, targetEV, guessLuminance, whiteBalance } from '../../core/exposure.js';
import { PostState, CHANNELS, comfortOf } from '../../core/poststate.js';
import { Governor } from '../../core/governor.js';
import { writeCeiling } from '../../core/device.js';
import { TIERS } from '../../core/quality.js';
import { makeSample, blendSample, copySample, hemisphereSH, luminance } from '../../core/lighting.js';
import { clamp } from '../../core/util.js';
import { resolveCutaway, focusParams as focusOf, targetPoint } from '../../core/view.js';
import { createView } from './view.js';
import { createMotion } from './motion.js';
import { createSunProbe } from './sunprobe.js';

const LITE_FX = ['desaturate', 'tintAmount', 'damage', 'flash', 'letterbox', 'frost', 'glitch', 'radialBlur', 'warp', 'swirl', 'ripple', 'ghost', 'posterize', 'static', 'thermal', 'warmth', 'aberration'];
const DEBUG = ['', 'albedo', 'normal', 'rough', 'light', 'indirect', 'ao', 'shadow', 'cascades', 'clusters'];
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function volumeTexture(v) {
  const [nx, ny, nz] = v.dims, W = nx * 4, d = new Uint16Array(W * ny * nz * 4), h = THREE.DataUtils.toHalfFloat;
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    const s = i * 12, row = W * (y + ny * z);
    for (let c = 0; c < 3; c++) { const o = (row + x + c * nx) * 4; for (let q = 0; q < 4; q++) d[o + q] = h(v.sh[s + q * 3 + c]); }
    const o = (row + x + 3 * nx) * 4; d[o] = h(v.vis ? v.vis[i] : 1); d[o + 1] = h(v.sun ? v.sun[i] : 1);
  }
  const t = new THREE.Data3DTexture(d, W, ny, nz); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; t.name = 'kit:volume';
  return t;
}

function worldOf(t, out) {
  if (!t) return null;
  if (t.isVector3) return out.copy(t);
  if (Array.isArray(t)) return out.fromArray(t);
  if (t.root?.isObject3D) { const b = t.bone?.('head'); return b ? b.getWorldPosition(out) : t.root.getWorldPosition(out).add(_up.set(0, (t.height || 1.7) * 0.9, 0)); }
  if (t.isObject3D) return t.getWorldPosition(out);
  return null;
}
const _up = new THREE.Vector3();

function textureBytes(t) {
  const im = t.image; if (!im) return 0;
  if (t.mipmaps?.length && t.isCompressedTexture) return t.mipmaps.reduce((s, m) => s + (m.data?.byteLength || 0), 0);
  const one = Array.isArray(im) ? im[0] : im, w = one?.width || 0, h = one?.height || 0, d = (one?.depth || 1) * (Array.isArray(im) ? im.length : 1);
  const bpp = t.type === THREE.FloatType ? 16 : t.type === THREE.HalfFloatType ? 8 : 4;
  return w * h * d * bpp * (t.generateMipmaps || t.mipmaps?.length ? 1.33 : 1);
}

// mode: { lighting: 'kit'|'host', post: bool, embedded: bool }
export function createBackend(engine, o, caps, mode) {
  const renderer = engine.renderer, kitLit = mode.lighting === 'kit', usePost = mode.post && caps.hdr;
  const ctx = createContext(engine, kitLit ? 'kit' : 'host');
  ctx.embedded = mode.embedded; ctx.units = Math.min(16, caps.units || 16);
  const state = new EnvState(), lights = new LightList(), clusters = createClusters(ctx);
  const shadows = kitLit ? createShadows(renderer, ctx) : null;
  const probes = createProbes(renderer, ctx), refl = createReflections(renderer, ctx);
  const post = usePost ? createPost(renderer, ctx) : null;
  const exposure = new Exposure(), postState = new PostState(engine.post);
  const sky = kitLit && !mode.embedded ? createSky(ctx) : null;
  const hook = installHook(renderer, ctx, { auto: kitLit && o.autoLit !== false });
  const over = { ...(o.features || {}) };
  if (typeof location !== 'undefined') { const q = new URLSearchParams(location.search); for (const k of (q.get('off') || '').split(',').filter(Boolean)) over[k] = false; for (const k of (q.get('on') || '').split(',').filter(Boolean)) over[k] = true; }

  let F, derived = null, hdri = null, hdriJob = null, envToken = 0, volume = null, volTex = null, giDirty = false, skyObject = null, bgTex = null;
  let volumes = [], tracked = [], subjects = [], subjectW = 1, subjectR = 0.25, focus = null, needCut = true, frameNo = 0, lastNow = 0, cpuMs = 0, frameMs = 16, lost = false, pendingDt = 0;
  let pendingReal = 0, skipped = 0, cutaway = null, cutAmt = 0, liteOn = false;
  const views = new Set(), motion = createMotion(renderer), sunProbe = shadows ? createSunProbe(renderer, shadows) : null;
  let charLive = null, charLook = null, stale = false;
  const touch = () => { settled = 0; stale = true; };
  let W = 1, H = 1, outW = 1, outH = 1, scale = o.scale || 1, debugView = 0, stats = { calls: 0, tris: 0 }, chans = postState.update(0, engine.comfort), autoProbe = null, autoPending = true, hostBuf = null, nextKey = null, settled = 0;
  const mem = new Map(), natives = new Map();
  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), invVP = new THREE.Matrix4(), reproj = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const eye = new THREE.Vector3(), prevEye = new THREE.Vector3(), fwd = new THREE.Vector3(), prevFwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  const gov = !engine.fixedStep && !mode.embedded && (o.governor === true || (o.governor && typeof o.governor === 'object') || (o.governor === undefined && o.autoTier)) ? new Governor(typeof o.governor === 'object' ? o.governor : {}) : null;
  let envShadow = null; // last values written to engine.env, to notice outside writes

  // ---------------------------------------------------------------- features
  function applyFeatures() {
    F = featuresFor(engine.q.name, over, { hdr: caps.hdr, handheld: caps.handheld, maxTexture: caps.maxTexture });
    if (!usePost) Object.assign(F, { ao: 0, contact: 0, vol: 0, ssr: 0, aa: 'none', post: 0 });
    if (!kitLit) Object.assign(F, { shadow: 0, cascades: 0, localShadows: 0, planar: 0, ssr: 0, contact: 0, vol: 0 });
    probes.configure(F.env, F.probes);
    syncDefines();
    if (post && W > 1) resize(engine.width, engine.height, engine.dpr);
  }
  function syncDefines() {
    ctx.cutaway = !!cutaway || !!ctx.cutaway; ctx.cutAll = !!cutaway?.all;
    ctx.setFeatures({ q: engine.q.level, shadows: F.shadow ? 1 : 0, taps: Math.max(1, F.taps), env: !!F.env, volume: true, screen: !!(F.ao || F.contact), planar: !!F.planar && refl.list.length > 0, ssr: F.ao || F.contact ? F.ssr : 0,
      taa: F.aa === 'taa', debug: debugView > 0, hostEnv: !kitLit && probes.list.length > 0 });
  }
  function resize(w, h, dpr = 1) {
    const px = w * h * dpr * dpr, lim = Math.min(1, Math.sqrt((engine.q.maxPx || 2e6) / Math.max(px, 1)));
    const k = engine.fixedStep && o.native !== false ? 1 : lim;
    outW = Math.max(1, Math.round(w * dpr * k)); outH = Math.max(1, Math.round(h * dpr * k));
    const s = (engine.fixedStep ? 1 : F.scale) * scale * (gov ? gov.scale : 1);
    W = Math.max(1, Math.round(outW * s)); H = Math.max(1, Math.round(outH * s));
    if (!mode.embedded) { renderer.setPixelRatio(1); renderer.setSize(post ? outW : W, post ? outH : H, false); }
    if (post) { post.setup(W, H, F); needCut = true; }
  }

  // ---------------------------------------------------------------- environment
  const ENV_OWNER = { env: true };
  function clearOwned(owner) {
    lights.clear(owner); probes.clear(owner); refl.clear(owner);
    volumes = owner === undefined ? [] : volumes.filter(v => v.owner !== owner);
    if (owner === undefined || autoProbe?.owner === owner) autoProbe = null;
  }
  function setEnvironment(desc, seconds = 0, partial = false) {
    touch();
    // A sky module feeding its state updates the environment in place.
    const ext = isSkyState(desc); if (ext) partial = true;
    const d = state.setEnv(desc, partial), token = ++envToken;
    if (ext) { if (d.sunMask !== undefined) setSunMask(d.sunMask); desc = { sky: 1, sun: 1, fog: 1 }; }
    if (!partial) {
      clearOwned(ENV_OWNER);
      for (const l of d.lights) lights.add(l, ENV_OWNER);
      for (const p of d.probes) { const r = resolveProbe(p); r.data = asPano(r.data); probes.add(r, ENV_OWNER); }
      for (const v of d.volumes) addVolume(v, ENV_OWNER);
      for (const r of d.reflectors) refl.add(resolveReflector(r), ENV_OWNER);
      if (d.look) setLook(d.look, seconds);
      needCut = needCut || !seconds;
    } else if (desc.look) setLook(desc.look, seconds);
    if (d.gi.mode === 'volume') setIrradiance(d.gi.volume);
    else if (volume?.solved && (!partial || desc.gi)) setIrradiance(null);
    giDirty = d.gi.mode === 'auto' && (!partial || giDirty || (!ext && (!!desc.gi || !!desc.sun || !!desc.sky)));
    const touchesSky = !partial || ['sky', 'hdri', 'sun', 'ambient', 'preset', 'background', 'indoor'].some(k => k in Object(desc)) || typeof desc === 'string';
    if (d.hdri?.src && (!hdri || hdri.src !== d.hdri.src)) {
      const src = d.hdri.src; hdri = null;
      hdriJob = loadHdri(engine.assets, src).then(r => { if (token !== envToken && state.env.hdri?.src !== src) return; hdri = { ...r, src }; derive(); giDirty = state.env.gi.mode === 'auto'; }, e => console.warn('kit: hdri failed', src, e)).finally(() => { hdriJob = null; });
    } else if (!d.hdri?.src) hdri = null;
    if (!ext && desc?.sunMask !== undefined) setSunMask(desc.sunMask);
    if (touchesSky) derive(); else applyRest(d, desc);
    if (!partial) autoPending = true;
    for (const p of probes.list) if (!p.data && !p.texture && touchesSky && !ext) p.ready = false;
    syncDefines();
    engine.emit('environment', d);
    return d;
  }
  function applyRest(d, p) {
    const e = engine.env;
    if (p.fog !== undefined) { e.fogDensity = d.fog.density; if (d.fog.color) e.fogColor.setRGB(...d.fog.color); }
    if (p.wind !== undefined) e.wind.fromArray(d.wind);
    for (const k of ['wet', 'snow', 'rain', 'dust', 'groundY', 'glow']) if (p[k] !== undefined) e[k] = d[k];
  }
  function derive() {
    const d = state.env, tex = d.hdri?.texture || (!d.hdri && d.sky.texture);
    const measured = tex && !d.sky.data ? probes.measure(tex) : null;
    derived = deriveEnvironment(d, { hdri, measured, width: F.env });
    if (kitLit || o.environment !== false) applyToEnv(engine.env, d, derived);
    envShadow = { sky: [...engine.env.sky], ground: [...engine.env.ground] };
    indoorFog();
    if (F.env && (derived.pano || derived.texture)) probes.setSky({ pano: derived.pano, texture: derived.texture, gain: derived.gain, tint: derived.tint, sh: derived.sh });
    probes.rotation = derived.rotation; probes.intensity = d.reflections.intensity; probes.normalize = d.reflections.normalize;
    // background
    if (skyObject && skyObject !== d.sky.object) { skyObject.removeFromParent(); skyObject = null; }
    if (d.sky.object && !mode.embedded) { skyObject = d.sky.object; skyObject.userData.kit = { ...(skyObject.userData.kit || {}), noGI: true, noShadow: true }; if (!skyObject.parent) engine.scene.add(skyObject); }
    if (sky) {
      bgTex?.dispose(); bgTex = null; sky.mesh.removeFromParent();
      const bg = d.background, u = sky.u, S = d.sky;
      if (Array.isArray(bg)) engine.scene.background = new THREE.Color().setRGB(...bg);
      else if (bg?.isTexture) engine.scene.background = bg;
      else if (bg === 'sky') {
        if (engine.scene.background?.isColor) engine.scene.background = null;
        const showPano = derived.source !== 'sky' && (derived.background || derived.texture) && (!d.hdri || d.hdri.background);
        const cubeTex = derived.texture && (derived.texture.isCubeTexture || derived.texture.isRenderTargetTexture && derived.texture.mapping === THREE.CubeReflectionMapping);
        if (!skyObject && !S.external && !cubeTex && (showPano || S.type !== 'none')) {
          if (showPano) { if (!derived.texture) bgTex = panoTexture(downsample(derived.background, engine.q.level >= 3 ? 2048 : 1024)); u.tPano.value = bgTex || derived.texture; }
          else u.tPano.value = ctx.blank.black;
          u.uZ.value.fromArray(S.zenith); u.uH.value.fromArray(S.horizon); u.uG.value.fromArray(S.ground);
          u.uP.value.set((showPano ? derived.bgGain ?? derived.gain : S.intensity) * (d.indoor && d.hdri?.backgroundIntensity === undefined && S.backgroundIntensity === undefined ? INDOOR.outside : 1) * (showPano ? 1 : S.backgroundIntensity ?? 1), S.clouds || 0, S.glow ?? 1, S.stars || 0);
          const flat = S.type === 'flat' || S.studio;
          if (flat && !showPano && derived.pano) { bgTex = panoTexture(derived.pano); u.tPano.value = bgTex; u.uP.value.x = 1; }
          const disc = S.sunDisc !== false && !(showPano && derived.source === 'custom') && !(showPano && derived.ownSun) && (S.clouds || 0) < 0.85;
          u.uP2.value.set(showPano || (flat && bgTex) ? 1 : 0, derived.rotation, disc ? 12 : 0, Math.max(d.sun.angularRadius * 1.6, 0.006));
          engine.scene.add(sky.mesh);
        }
      }
    }
    anchorExposure(!exposure.ready);
  }
  function sceneGuess() {
    const d = state.env, e = engine.env, amb = luminance(e.sh[0], e.sh[1], e.sh[2]);
    if (d.suggestedExposure) return state.look.exposure.key / d.suggestedExposure;
    if (volume && volume.mean > 0) return guessLuminance(volume.mean * (d.indoor ? 1.6 : 1.2), d.indoor ? 0 : e.sunIntensity * 0.6);
    if (d.indoor) { let p = 0; for (const l of lights.items) p += l.intensity * (l.desc.power ?? 1); const b = d.bounds, area = b ? (b[3] - b[0]) * (b[5] - b[2]) : 100; return guessLuminance(Math.max(p > 0 ? (p * 4) / Math.max(area, 10) : amb, 0.02), 0); }
    return guessLuminance(amb, e.sunIntensity);
  }
  const balance = [1, 1, 1], illuminant = [1, 1, 1];
  // Colour of the light that dominates the scene, for partial white balance.
  function findIlluminant() {
    const d = state.env, e = engine.env, c = [0, 0, 0], add = (r, g, b, k) => { c[0] += r * k; c[1] += g * k; c[2] += b * k; };
    const amb = volume ? volumeColor(volume) : [e.sh[0], e.sh[1], e.sh[2]];
    add(amb[0], amb[1], amb[2], 1); add(e.sunColor.r, e.sunColor.g, e.sunColor.b, e.sunIntensity * (d.indoor ? 0.03 : 0.4));
    if (d.indoor || e.sunIntensity < 1) { const b = d.bounds || volume?.bounds, area = b ? Math.max(20, (b[3] - b[0]) * (b[5] - b[2])) : 150; for (const l of lights.items) if (l.enabled) add(l.color.r, l.color.g, l.color.b, (l.intensity * (l.desc.power ?? 1) * (l.type === 'spot' ? 1 : 3)) / area); }
    for (let i = 0; i < 3; i++) illuminant[i] = c[i];
    illumVersion = lights.version;
  }
  let illumVersion = -1;
  const daylight = () => { const e = engine.env; return daylightOf(e.sunIntensity, luminance(e.sky[0], e.sky[1], e.sky[2])); };
  function anchorExposure(jump) {
    findIlluminant();
    const g = Math.log2(Math.max(sceneGuess(), 1e-4));
    const sg = state.env.suggestedExposure; exposure.setScene(g, sg ? Math.log2(sg) : null, !!state.env.indoor && daylight() >= 0.5); engine.env.exposureSteady = steady(g);
    if (jump || !exposure.ready) exposure.ev = exposure.target = sg ? Math.log2(sg) : targetEV({ mean: g, high: -20 }, sceneExposure(), null, 1, g);
  }
  const sceneExposure = () => (exposure.daylit ? { ...state.look.exposure, dim: (state.look.exposure.dim ?? 1) * METER.daylitDim } : state.look.exposure);
  function steady(g) { const e = sceneExposure(), sg = state.env.suggestedExposure; if (sg) return sg * Math.pow(2, e.bias + (state.env.exposure || 0)); return (e.auto ? Math.pow(2, targetEV({ mean: g, high: -20 }, e, null, 1, g)) : e.fixed) * Math.pow(2, e.bias + (state.env.exposure || 0)); }
  function setLook(desc, seconds = 0, partial = false) { touch(); charLook = null; const l = state.setLook(desc, seconds, partial); if (derived) engine.env.exposureSteady = steady(exposure.anchor ?? exposure.guess ?? -3); engine.emit('look', l); return l; }

  // ---------------------------------------------------------------- irradiance
  let volList = null;
  function setIrradiance(v) {
    if (Array.isArray(v)) { volList = v.length ? v : null; for (const x of v) x.dims ||= x.n; engine.camera.getWorldPosition(tmp); return bindVolume(volList ? pickVolume(volList, tmp.x, tmp.y, tmp.z) : null); }
    volList = null; return bindVolume(v);
  }
  function bindVolume(v) {
    volTex?.dispose(); volTex = null; volume = v || null;
    if (!v) { ctx.U.kitVol.value = ctx.blank.vol; ctx.set(G.VOL1, 1, 1, 1, 0); ctx.set(G.VOL2, 1, 1, 1, 0); ctx.set(G.VOL3, 1, 0, 0, 0); return null; }
    v.dims ||= v.n; volTex = volumeTexture(v); ctx.U.kitVol.value = volTex; v.mean = volumeMean(v);
    const ext = v.dims.map((n, i) => Math.max(1e-3, (n - 1) * v.step[i]));
    ctx.set(G.VOL0, ...v.min, v.intensity ?? 1); ctx.set(G.VOL1, 1 / ext[0], 1 / ext[1], 1 / ext[2], 1);
    ctx.set(G.VOL2, ...v.dims, v.offset ?? Math.min(1.6, Math.max(...v.step) * 0.6));
    ctx.set(G.VOL3, 1 / Math.max(v.fade ?? Math.max(...v.step), 1e-3), v.sun ? 1 : 0, v.mean, v.margin ?? (state.env.indoor ? 1 : 0));
    indoorFog();
    anchorExposure(!exposure.ready);
    return v;
  }
  // Indoors, haze takes the colour of the light in the room, not of the sky outside.
  function indoorFog() {
    const d = state.env; if (!kitLit || !d.indoor || d.fog.color || !volume) return;
    const c = volumeColor(volume).map(x => (x / Math.PI) * 0.6); engine.env.fogColor.setRGB(c[0], c[1], c[2]);
  }
  function skyRadiance() {
    const d = derived;
    if (d.small && !state.env.ambient.sky) return (x, y, z, out) => { const r = rotateY([x, y, z], -d.rotation); samplePano(d.small, r[0], r[1], r[2], out); for (let c = 0; c < 3; c++) out[c] *= d.gain * d.tint[c]; return out; };
    const sh = engine.env.sh; return (x, y, z, out) => shRadiance(sh, x, y, z, out);
  }
  function solve(opts = {}) {
    const d = state.env, e = engine.env; lights.update(0, 1); adoptNatives(); lights.update(0, 1);
    engine.camera.getWorldPosition(eye);
    let b = toBox(opts.bounds) || d.gi.bounds || d.bounds;
    if (!b) { const sb = sceneBounds(opts.root || engine.scene, d.indoor ? null : eye, 48); if (!sb) return null; if (!d.indoor) sb.max.y = Math.min(sb.max.y, sb.min.y + 16); b = toBox(sb); }
    const t0 = now(), gains = giGains(d, opts, daylight());
    const v = solveIrradiance(opts.root || engine.scene, { bounds: b, probes: opts.probes || d.gi.probes || F.gi || 600, rays: opts.rays || d.gi.rays || (F.giRays || 32) * (d.indoor ? 1.5 : 1) | 0, bounces: opts.bounces || 4, outdoor: !d.indoor, indoor: !!d.indoor, saturation: opts.saturation ?? d.gi.saturation, skyGain: gains.sky,
      bounce: gains.bounce * state.look.bounce, intensity: d.gi.intensity ?? 1, lights: lights.items,
      sun: e.sunIntensity > 0 ? { dir: e.sunDir.toArray(), color: [e.sunColor.r, e.sunColor.g, e.sunColor.b].map(c => c * e.sunIntensity) } : null, sky: skyRadiance() });
    stats.giMs = now() - t0; giDirty = false;
    if (v) { v.bounds = b; setIrradiance(v); }
    return v;
  }
  const _sh = new Float32Array(12), _info = {};
  function sampleLight(pos, out = makeSample()) {
    _info.inside = 0;
    const [x, y, z] = pos.isVector3 ? [pos.x, pos.y, pos.z] : pos, e = engine.env;
    out.sh.set(e.sh); out.sun = 1; out.spec = 1; out.rim = null; out.live = true;
    const vol = volList ? pickVolume(volList, x, y, z) : volume;
    out.sky = 1;
    if (vol) {
      sampleVolume(vol, x, y, z, _sh, _info);
      for (let i = 0; i < 12; i++) out.sh[i] += (_sh[i] - out.sh[i]) * _info.inside;
      if (vol.sun) out.sun = 1 + (_info.sun - 1) * _info.inside;
      out.sky = 1 + (_info.vis - 1) * _info.inside;
    }
    if (sunProbe && e.sunIntensity > 0) { const s = sunProbe.at(x, y, z); if (s >= 0) out.sun = s; }
    out.keys = lights.keysAt(x, y, z, { visible: vol?.voxels ? (l, a, b, c) => visible(vol, a, b, c, l.world.x, l.world.y, l.world.z) : null });
    return out;
  }
  function lightObject(obj, opts = {}) {
    const root = obj.root?.isObject3D ? obj.root : obj;
    root[OBJ]?.remove();
    const h = { root, slot: ctx.allocSlot(), sample: makeSample(), offset: new THREE.Vector3().fromArray(vec(opts.offset, [0, obj.root ? 1.2 : 0.5, 0])), auto: opts.auto ?? !opts.sample, fresh: true, rate: opts.rate ?? 6,
      set(s) { h.auto = false; copySample(s, h.sample); ctx.writeSample(h.slot, h.sample); return h; },
      remove() { ctx.freeSlot(h.slot); h.slot = 0; if (root[OBJ] === h) delete root[OBJ]; tracked = tracked.filter(t => t !== h); forget(root); } };
    h.dispose = h.remove; root[OBJ] = h; tracked.push(h); forget(root);
    if (opts.sample) h.set(opts.sample); else trackOne(h, 0);
    return h;
  }
  const _smp = makeSample();
  function trackOne(h, dt) {
    if (!h.auto) return;
    h.root.getWorldPosition(tmp).add(h.offset); engine.lightAt(tmp, _smp);
    if (h.fresh || !dt) { copySample(_smp, h.sample); h.fresh = false; } else { blendSample(h.sample, _smp, 1 - Math.exp(-h.rate * dt)); h.sample.live = !!_smp.live; }
    ctx.writeSample(h.slot, h.sample);
  }

  // ---------------------------------------------------------------- native three lights
  function adoptNatives() {
    if (!kitLit || o.adoptLights === false) return;
    const seen = new Set();
    engine.scene.traverse(n => {
      if (!(n.isPointLight || n.isSpotLight) || n.userData.kitSkip) return;
      seen.add(n); let l = natives.get(n);
      if (!l) {
        l = lights.add({ type: n.isSpotLight ? 'spot' : 'point', intensity: n.intensity, range: n.distance || undefined, shadow: n.castShadow, angle: n.angle, penumbra: n.penumbra, decay: n.decay, ...(n.userData.kit || {}) });
        l.native = n; l.mask = n.layers.mask; natives.set(n, l);
        l.sync = () => {
          let vis = true; for (let p = n; p; p = p.parent) if (!p.visible) { vis = false; break; }
          n.getWorldPosition(l.position); l.color.copy(n.color); l.intensity = n.intensity; l.enabled = vis && !!n.parent;
          if (n.distance) l.range = n.distance;
          if (n.isSpotLight) { n.target.getWorldPosition(tmp); l.direction.subVectors(tmp, l.position).normalize(); l.angle = n.angle; l.penumbra = n.penumbra; }
        };
        n.layers.disableAll(); // hidden from three's own light loop; the object stays usable
      }
    });
    for (const [n, l] of natives) if (!seen.has(n)) { n.layers.mask = l.mask; l.remove(); natives.delete(n); }
  }

  // ---------------------------------------------------------------- host lighting mirror (embedded)
  const pool = [];
  function mirrorHost() {
    const e = engine.env; let best = null, bi = 0; const amb = [0, 0, 0], up = [0, 0, 0], dn = [0, 0, 0]; const found = [];
    engine.scene.traverseVisible(n => {
      if (!n.isLight) return; const c = [n.color.r * n.intensity, n.color.g * n.intensity, n.color.b * n.intensity];
      if (n.isDirectionalLight || n.isSunLight) { const w = luminance(...c); if (w > bi) { bi = w; best = n; } }
      else if (n.isAmbientLight) for (let i = 0; i < 3; i++) amb[i] += c[i];
      else if (n.isHemisphereLight) { const g = [n.groundColor.r, n.groundColor.g, n.groundColor.b]; for (let i = 0; i < 3; i++) { up[i] += c[i]; dn[i] += g[i] * n.intensity; } }
      else if (n.isPointLight || n.isSpotLight) found.push(n);
    });
    if (best) { best.getWorldPosition(e.sunDir); if (best.target) e.sunDir.sub(best.target.getWorldPosition(tmp)); e.sunDir.normalize(); e.sunColor.copy(best.color); e.sunIntensity = best.intensity; } else e.sunIntensity = 0;
    let any = amb.some(Boolean) || up.some(Boolean);
    if (!any && engine.scene.environment) { const k = engine.scene.environmentIntensity ?? 1; for (let i = 0; i < 3; i++) amb[i] = k; any = true; }
    if (any || o.readHostAmbient) { e.sky = up.map((v, i) => v + amb[i]); e.ground = dn.map((v, i) => v + amb[i]); hemisphereSH(e.sky, e.ground, e.sh); }
    const f = engine.scene.fog;
    if (f) { e.fogColor.copy(f.color); e.fogDensity = f.isFogExp2 ? f.density * f.density * 40 : 1.5 / Math.max(f.far, 1); } else e.fogDensity = 0;
    // pooled real lights for kit lights and flashes
    const n = o.poolSize ?? 4;
    if (n && (lights.items.length || lights.flashes.length) && !pool.length) for (let i = 0; i < n; i++) { const p = new THREE.PointLight(0xffffff, 0, 10, 2); p.userData.kitInternal = true; engine.scene.add(p); pool.push(p); }
    const act = lights.select(eye, null, pool.length);
    pool.forEach((p, i) => { const l = act[i]; if (!l) { p.intensity = 0; return; } p.position.copy(l.world); p.color.copy(l.color); p.intensity = l.power; p.distance = l.range; });
    // mirror for kitShader materials
    const mirror = found.filter(l => l.intensity > 0).slice(0, 16).map(l => {
      const m = (l.__kitMirror ||=  { desc: resolveLight({ type: l.isSpotLight ? 'spot' : 'point' }), world: new THREE.Vector3(), worldDir: new THREE.Vector3(0, -1, 0), color: l.color, radius: 0.05, specular: 1, diffuse: 1, volumetric: 1, priority: 1 });
      m.type = l.isSpotLight ? 'spot' : 'point'; l.getWorldPosition(m.world); m.power = l.intensity; m.range = l.distance || 50; m.desc.decay = l.decay; m.color = l.color;
      if (l.isSpotLight) { m.worldDir.subVectors(l.target.getWorldPosition(tmp), m.world).normalize(); m.cosOuter = Math.cos(l.angle); m.cosInner = Math.cos(l.angle * (1 - l.penumbra)); }
      return m;
    });
    clusters.build(mirror, eye, { ...F, maxLights: 16, perCell: Math.max(F.perCell, 8) });
  }

  // ---------------------------------------------------------------- volumes
  function addVolume(desc, owner = null) {
    const v = { ...resolveVolume(desc), src: { ...desc }, owner, enabled: true, set(p) { Object.assign(v.src, p); Object.assign(v, resolveVolume(v.src)); return v; }, remove() { volumes = volumes.filter(x => x !== v); } };
    v.dispose = v.remove; volumes.push(v); return v;
  }
  function volumeInputs() {
    const d = state.env, V = d.volumetric, e = engine.env, near = a => a.filter(v => v.enabled).sort((p, q) => eye.distanceToSquared(tmp.fromArray(p.pos)) - eye.distanceToSquared(new THREE.Vector3().fromArray(q.pos))).slice(0, 4);
    const fogs = near(volumes.filter(v => v.type === 'fog')).map(v => { const b = v.box; return { a: [...v.pos, v.density], b: [(b[3] - b[0]) / 2, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2, v.falloff], c: [...v.color, v.noise], d: [...v.emissive, v.sphere ? 1 : 0] }; });
    const shafts = near(volumes.filter(v => v.type === 'shaft')).map(v => {
      const A = v.sun ? e.sunDir.clone().negate() : new THREE.Vector3().fromArray(v.dir), R = new THREE.Vector3().crossVectors(A, Math.abs(A.y) > 0.99 ? _up.set(1, 0, 0) : _up.set(0, 1, 0)).normalize(), U = new THREE.Vector3().crossVectors(R, A);
      const col = v.sun ? [e.sunColor.r, e.sunColor.g, e.sunColor.b].map(c => c * e.sunIntensity * v.intensity * 0.5) : v.color.map(c => c * v.intensity);
      return { a: [...v.pos, v.length], b: [...A.toArray(), v.spread], c: [...R.toArray(), v.size[0] / 2], d: [...U.toArray(), v.size[1] / 2], e: [...col, Math.max(0.02, v.softness) * (v.round ? -1 : 1)] };
    });
    return { ...V, density: V.raw ? V.density : fitHaze(V.density, d.indoor), distance: Math.min(V.distance, 200), outside: d.indoor ? 0 : 1, indoor: !!d.indoor, fogs, shafts };
  }

  // ---------------------------------------------------------------- frame
  function pushGlobals() {
    const e = engine.env, d = state.env, L = state.lookNow, ex = exposure.value || 1;
    if (envShadow && kitLit && (e.sky.some((v, i) => v !== envShadow.sky[i]) || e.ground.some((v, i) => v !== envShadow.ground[i]))) { hemisphereSH(e.sky, e.ground, e.sh); envShadow = { sky: [...e.sky], ground: [...e.ground] }; }
    ctx.set(G.TIME, engine.time, F.aa === 'taa' ? frameNo % 16 : 0, ex, 0);
    ctx.set(G.WEATHER, e.wind.x, e.wind.y, e.wind.z, e.wet); ctx.set(G.WEATHER2, e.snow, e.rain, e.indoor ? 1 : 0, e.groundY);
    const si = Math.max(0, e.sunIntensity), sc = [e.sunColor.r * si, e.sunColor.g * si, e.sunColor.b * si];
    ctx.set(G.SUN, e.sunDir.x, e.sunDir.y, e.sunDir.z, si > 0 && shadows ? (shadows.cascades.every(t => t.drawn) ? shadows.cascades.length : 0) : 0);
    ctx.set(G.SUNC, ...sc, d.sun.strength);
    if (d.sun2) { ctx.set(G.SUN2, ...d.sun2.dir, 0); ctx.set(G.SUN2C, ...d.sun2.color.map(c => c * d.sun2.intensity), d.sun.range); } else ctx.set(G.SUN2C);
    // Seen from inside a lit room, the world beyond the windows is held down with the sky.
    const ok = d.indoor && volume && !d.ambient.sky ? INDOOR.outside : 1, s = ok === 1 ? e.sh : e.sh.map(v => v * ok);
    ctx.set(G.SH0, s[0], s[1], s[2], d.ambient.fill); ctx.set(G.SH1, s[3], s[4], s[5], 1); ctx.set(G.SH2, s[6], s[7], s[8], 0); ctx.set(G.SH3, s[9], s[10], s[11], 0);
    if (volume) ctx.get(G.VOL0)[3] = volume.intensity ?? 1;
    const f = d.fog; ctx.set(G.FOG0, e.fogDensity, f.height + (f.height === 0 ? e.groundY : 0), f.falloff, f.start); ctx.set(G.FOG1, e.fogColor.r, e.fogColor.g, e.fogColor.b, f.max);
    const fs = d.indoor ? 0 : f.sun * TUNE.fogSunGain, fsc = f.sunColor ? f.sunColor.map(c => c * f.sun) : sc.map(c => c * fs); ctx.set(G.FOG2, fsc[0], fsc[1], fsc[2], TUNE.fogSunExponent);
    ctx.set(G.FOG3, f.color || d.indoor ? 0 : f.aerial * 0.7, 1, 0, 0);
    const c = charLive ? { ...L.character, ...charLive } : L.character; ctx.set(G.CHAR, c.rim, c.fill, c.limit > 0 ? (ex / Math.PI / TUNE.charLightLimit) / c.limit : 0, (TUNE.charMinLevel * Math.PI * 0.5) / ex);
    if (c.dir) tmp.fromArray(vec(c.dir)); else tmp.set(-0.5, 0.5, 0.7);
    tmp.normalize().transformDirection(engine.camera.matrixWorld); ctx.set(G.CHARKEY, tmp.x, tmp.y, tmp.z, c.closeUp ?? 0);
    pushCutaway();
    ctx.set(G.MISC, 0, debugView, TUNE.specularClamp / Math.max(ex, 0.05), 0);
    if (sky) { sky.u.uSunD.value.copy(e.sunDir); sky.u.uSunC.value.set(...sc); sky.u.uFogC.value.set(e.fogColor.r, e.fogColor.g, e.fogColor.b, e.fogDensity > 0 ? Math.min(f.max, 1 - Math.exp(-e.fogDensity * (f.falloff > 0 ? 1 / f.falloff : 400) * 2)) * (f.color ? 1 : 0.5) : 0); }
  }

  const cutAt = new THREE.Vector3();
  function pushCutaway() {
    const c = cutaway;
    if (!c || !targetPoint(c.target, cutAt, 0.6)) { ctx.set(G.CUT1); return; }
    cutAt.x += c.offset[0]; cutAt.y += c.offset[1]; cutAt.z += c.offset[2];
    ctx.set(G.CUT0, cutAt.x, cutAt.y, cutAt.z, c.radius); ctx.set(G.CUT1, c.amount * cutAmt, c.softness, Math.max(c.margin, 0.01), c.floor === null ? -1e6 : cutAt.y - c.floor); ctx.set(G.CUT2, eye.x, eye.y, eye.z, c.near);
  }
  function drawWith(pass, fn) {
    const prevPass = hook.pass, s2 = Array.from(ctx.get(G.SCREEN2)), r1 = Array.from(ctx.get(G.REFL1));
    hook.pass = pass; ctx.set(G.SCREEN2, 0, 0, 0, 0); ctx.set(G.REFL1);
    if (post && kitLit && post.occTarget()) ctx.U.kitScreenTex.value = post.occTarget();
    const prevT = renderer.getRenderTarget();
    try { fn(); } finally { hook.pass = prevPass; ctx.set(G.SCREEN2, ...s2); ctx.set(G.REFL1, ...r1); renderer.setRenderTarget(prevT); }
  }
  // Draws a secondary view. A view of another scene brings its own sun, ambient and lights.
  function drawView(v, rt) {
    if (lost) return null;
    const scene = v.scene || engine.scene, cam = v.camera, own = scene !== engine.scene || !!v.env;
    cam.updateMatrixWorld(); scene.updateMatrixWorld();
    const at = cam.getWorldPosition(new THREE.Vector3()), saved = ctx.g.slice(), main = exposure.value || 1;
    let ex = v.exposure ?? main;
    const draw = () => {
      const ac = renderer.autoClear, tm = renderer.toneMapping; renderer.autoClear = false;
      if (!caps.hdr) renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setRenderTarget(rt); renderer.setClearColor(scene.background?.isColor ? scene.background : 0x000000, v.desc.alpha ? 0 : 1); renderer.clear();
      try { renderer.render(scene, cam); } finally { renderer.autoClear = ac; renderer.toneMapping = tm; }
    };
    if (!kitLit) { draw(); return { exposure: ex, main }; }
    if (scene !== engine.scene && frameNo % 30 === 0 || !v.adopted) { if (scene !== engine.scene) hook.prewarm(scene); v.adopted = true; }
    ctx.set(G.SCREEN, 1 / rt.width, 1 / rt.height, cam.near, cam.far); ctx.set(G.CUT1); ctx.set(G.CONTACT, -1, 0, engine.env.glow ?? 1);
    const keep = clusters.list;
    if (own) {
      if (!v.own || v.own.env !== v.env || v.own.src !== v.lights) {
        const d = resolveEnvironment(v.env || 'studio'), der = deriveEnvironment(d, { width: 0 }), list = new LightList();
        for (const l of [...d.lights, ...v.lights]) list.add(l);
        v.own = { env: v.env, src: v.lights, d, der, list };
      }
      const { d, der, list } = v.own, s = der.sh, si = der.sun.intensity;
      list.update(0, 1);
      ctx.set(G.SUN, ...der.sun.dir, 0); ctx.set(G.SUNC, ...der.sun.color.map(c => c * si), 0); ctx.set(G.SUN2C);
      for (let i = 0; i < 4; i++) ctx.set(G.SH0 + i, s[i * 3], s[i * 3 + 1], s[i * 3 + 2], i === 1 ? 1 : 0);
      ctx.get(G.VOL1)[3] = 0; ctx.set(G.VOL3, 1, 0, 0, 0); ctx.get(G.FOG0)[0] = 0; ctx.get(G.ENV)[1] = 0; ctx.get(G.SUNMASK)[1] = 0;
      // reflections come from the main sky, scaled to this view's ambient
      ctx.get(G.ENV)[0] = clamp(luminance(s[0], s[1], s[2]) / Math.PI / Math.max(probes.skyRef, 1e-3), 0, 4) * d.reflections.intensity;
      clusters.build(list.select(at, null, Math.min(F.maxLights, 16)), at, F); ctx.flush();
      ex = v.exposure ?? (d.preset === 'studio' ? 1 : 0.125 / guessLuminance(luminance(s[0], s[1], s[2]), si));
    } else { clusters.build(lights.select(at, null, F.maxLights), at, F, shadows.of); ctx.flush(); }
    ctx.get(G.TIME)[2] = ex;
    const hidden = [];
    if (scene === engine.scene) { // a screen cannot show the texture being drawn
      if (!v.screens || frameNo % 60 === 0) { v.screens = [].concat(v.desc.hide || []); scene.traverse(n => { const m = Array.isArray(n.material) ? n.material[0] : n.material; if (m && (m.map === v.texture || m.emissiveMap === v.texture)) v.screens.push(n); }); }
      for (const n of v.screens) if (n.visible) { n.visible = false; hidden.push(n); }
    }
    try { drawWith('view', draw); } finally { for (const n of hidden) n.visible = true; ctx.g.set(saved); clusters.build(keep, eye, F, shadows.of); ctx.flush(); }
    return { exposure: ex, main };
  }
  function ensureAutoProbe() {
    const d = state.env;
    if (!kitLit || !F.probes || !d.reflections.auto || probes.list.length || !(d.indoor || d.gi.mode !== 'off')) return;
    let b = d.bounds || volume?.bounds; if (!b) { const sb = sceneBounds(engine.scene, d.indoor ? null : eye, 40); if (!sb) return; b = toBox(sb); }
    const c = [(b[0] + b[3]) / 2, b[1] + Math.min(1.6, (b[4] - b[1]) / 2), (b[2] + b[5]) / 2];
    if (!d.indoor) { c[0] = clamp(eye.x, b[0], b[3]); c[2] = clamp(eye.z, b[2], b[5]); c[1] = Math.max(b[1], d.groundY) + 2; }
    autoProbe = probes.add(resolveProbe({ pos: c, box: b, project: !!d.indoor, blend: d.indoor ? 0.3 : 4, intensity: 1 }), ENV_OWNER);
  }
  function captureProbes(limit) {
    if (!probes.pending()) return;
    if (kitLit) { const all = lights.select(eye, null, F.maxLights); clusters.build(all, eye, F, shadows.of); ctx.flush(); }
    drawWith('probe', () => probes.capture(cc => cc.update(renderer, engine.scene), limit));
  }
  const refAt = p => { if (!volume) return 0; sampleVolume(volume, p[0], p[1], p[2], _sh, _info); return _info.inside > 0.5 ? luminance(_sh[0], _sh[1], _sh[2]) / Math.PI : 0; };

  let reuseShadows = false;
  function prepareFrame(force) {
    const cam = engine.camera, e = engine.env, d = state.env;
    cam.updateMatrixWorld(); engine.scene.updateMatrixWorld();
    cam.getWorldPosition(eye); cam.getWorldDirection(fwd);
    if (eye.distanceTo(prevEye) > TUNE.cutDistanceM || fwd.angleTo(prevFwd) > TUNE.cutAngleRad) needCut = true;
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(vp); ctx.U.kitViewProj.value.copy(vp);
    if (volList && volList.length > 1) { const v = pickVolume(volList, eye.x, eye.y, eye.z); if (v !== volume) bindVolume(v); }
    lights.update(0, comfortOf(engine.comfort, 'flash'));
    if (!kitLit) { mirrorHost(); for (const h of tracked) trackOne(h, pendingDt); pushGlobals(); captureProbes(1); probes.upload(refAt); ctx.set(G.CONTACT, -1, 0, engine.env.glow ?? 1); if (ctx.dirty) { ctx.flush(); ctx.dirty = false; } return; }
    if (frameNo % 30 === 0 || needCut) { adoptNatives(); lights.update(0, comfortOf(engine.comfort, 'flash')); }
    if (giDirty && !hdriJob) { giDirty = false; if (F.gi && !(volume && !volume.solved)) solve(); }
    for (const h of tracked) trackOne(h, pendingDt);
    pushGlobals(); probes.flushSky();
    const sunOn = e.sunIntensity > 0 && d.sun.shadow !== false, b = d.bounds;
    const fixed = !!(d.indoor && b && Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2 < TUNE.interiorFixedMaxM);
    shadows.configure(F, { sun: sunOn, cascades: d.sun.cascades, fixed, local: lights.items.some(l => l.shadow && !l.baked) ? 1 : 0 });
    const active = lights.select(eye, frustum, F.maxLights, o.lightFade !== false && F.maxLights >= 8);
    // Settle frames repeat a still view; its shadows are already drawn.
    if (!(reuseShadows && !needCut && !force)) {
      if (sunOn) shadows.updateSun(cam, e.sunDir, { range: d.sun.range, soft: d.sun.softness, bounds: b, force: force || needCut || engine.fixedStep });
      shadows.assign(active, eye, force);
      shadows.render(engine.scene, cam);
    }
    ctx.get(G.SUN)[3] = sunOn && shadows.cascades.every(t => t.drawn) ? shadows.cascades.length : 0;
    if (sunOn && sunProbe.wanted && !reuseShadows) sunProbe.update(engine.fixedStep, needCut || force);
    if ((autoPending || force) && !hdriJob) { autoPending = false; ensureAutoProbe(); }
    if (probes.pending()) { probes.upload(refAt); captureProbes(engine.fixedStep || force || needCut ? 99 : 1); }
    probes.upload(refAt);
    clusters.build(active, eye, F, shadows.of);
    ctx.flush(); ctx.dirty = false;
  }

  function focusParams() {
    const L = state.lookNow; if (!focus || !L.dof.enabled || !F.dof) return null;
    const cam = engine.camera; let dist = focus.distance;
    if (focus.target && worldOf(focus.target, tmp)) dist = tmp.applyMatrix4(cam.matrixWorldInverse).z * -1;
    return focusOf(focus, L.dof, cam.projectionMatrix.elements[5], dist, comfortOf(engine.comfort, 'dof'), TUNE.dofSensorM);
  }
  function subjectInputs() {
    const out = [];
    for (const s of subjects.slice(0, 2)) {
      if (!worldOf(s, tmp)) continue; const z = -tmp.clone().applyMatrix4(engine.camera.matrixWorldInverse).z; if (z <= 0) continue;
      tmp.project(engine.camera); if (Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) continue;
      out.push([tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, Math.max(0.04, (subjectR / z) * engine.camera.projectionMatrix.elements[5] * 0.5), 1]);
    }
    return out;
  }

  let shakeA = 0, shakeT = 0, shakeD = 1;
  // dt is world time; real keeps running while the world is frozen.
  function update(dt, real = dt) {
    pendingDt += dt; pendingReal += real; skipped++; if (shakeT > 0) shakeT = Math.max(0, shakeT - real);
    lights.update(dt, comfortOf(engine.comfort, 'flash'));
    state.step(real); chans = postState.update(real, engine.comfort);
    if (cutaway) cutAmt = cutaway.fade > 0 ? Math.min(1, cutAmt + real / cutaway.fade) : 1;
    if (mode.embedded && !post) { frameNo++; prepareFrame(false); pendingDt = 0; }
  }

  // With a sky module suggesting an exposure, metering replaces the suggestion instead of stacking on it.
  const baseExposure = E => { const b = engine.env.exposure ?? 1, sg = state.env.suggestedExposure; return sg ? (E.auto && F.meter ? 1 : b !== 1 ? b : sg / (E.auto ? Math.pow(2, exposure.ev) : 1)) : b; };
  function waveInputs() {
    return (chans.waves || []).map(w => { if (!worldOf(w.pos, tmp)) return null; const z = -tmp.clone().applyMatrix4(engine.camera.matrixWorldInverse).z; if (z <= 0) return null; tmp.project(engine.camera);
      return [tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, ((w.radius ?? 1) / z) * engine.camera.projectionMatrix.elements[5] * 0.5, w.strength ?? 1]; }).filter(Boolean);
  }
  function setSunMask(m) { ctx.sunMask = !!m?.texture; ctx.U.kitSunMaskTex.value = m?.texture || ctx.blank.white; if (m?.matrix) m.matrix.isMatrix4 ? ctx.U.kitSunMaskMat.value.copy(m.matrix) : ctx.U.kitSunMaskMat.value.fromArray(m.matrix); ctx.set(G.SUNMASK, m?.strength ?? 1, m ? 1 : 0); syncDefines(); }
  const postFn = Object.setPrototypeOf(s => { postState.setLayer(s); return engine.post; }, engine.post);
  for (const k of Object.keys(engine.post)) Object.defineProperty(postFn, k, { get: () => engine.post[k], set: v => { engine.post[k] = v; }, enumerable: true });

  function render(dt = 0, inner = false) {
    if (lost) return;
    if (mode.embedded && !post) { if (!dt) prepareFrame(false); return; }
    const t0 = now(); let stall = 0;
    if (gov && !inner) {
      const el = lastNow ? (t0 - lastNow) / 1000 : 0; lastNow = t0; if (el > 0 && el < 1) frameMs += (el * 1000 - frameMs) * 0.05;
      const i = TIERS.indexOf(engine.q.name), floor = TIERS.indexOf(o.governor?.minTier || 'low');
      const r = gov.update(el, i > Math.max(floor, 1) && o.governor?.dropTier !== false);
      if (r === 'scale') resize(engine.width, engine.height, engine.dpr);
      else if (r === 'drop') {
        const next = TIERS[i - 1], apply = () => { writeCeiling(next); engine.setTier(next); o.onTier?.(engine.q); };
        if (typeof o.governor?.onDrop === 'function') o.governor.onDrop(next, apply); else apply();
      }
    } else if (!inner) { if (lastNow) frameMs += (t0 - lastNow - frameMs) * 0.05; lastNow = t0; }
    if (!inner && !dt) chans = postState.update(0, engine.comfort);
    const step = inner ? 0 : pendingReal || dt;
    // Many updates without a frame: the world has moved on, so history is stale.
    if (!inner) { if (skipped > TUNE.staleAfterUpdates && F.aa === 'taa') post?.reset(); skipped = 0; }
    renderer.info.autoReset = false; renderer.info.reset(); hook.calls = 0;
    const cam = engine.camera, scene = engine.scene;
    prepareFrame(false);
    const cut = needCut; if (cut) { post?.reset(); prevVP.copy(vp); }
    const L = state.lookNow, still = !cut && vp.equals(prevVP);

    if (views.size && !inner) for (const v of views) v.tick();
    renderer.info.reset(); // stats count the scene and its reflection; shadows are counted apart
    // Without a post chain, gameplay effects and custom passes still need one while they are active.
    liteOn = !!post && !F.post && (post.hasCustom() || LITE_FX.some(k => chans[k]));
    if (post && (F.post || liteOn)) {
      if (liteOn) { renderer.toneMapping = THREE.NoToneMapping; ctx.set(G.CONTACT, -1, 0, engine.env.glow ?? 1); }
      post.setCamera(cam);
      if (kitLit) {
        refl.render(cam, W, H, F.planar, (c, rt) => drawWith('reflect', () => { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, c); }));
        const valid = post.occValid && !cut;
        ctx.U.kitScreenTex.value = valid ? post.occ : post.occTarget() || ctx.blank.hwhite; ctx.U.kitHistTex.value = post.hist || ctx.blank.hblack; ctx.U.kitPrevVP.value.copy(prevVP);
        ctx.set(G.SCREEN, 1 / W, 1 / H, cam.near, cam.far); ctx.set(G.SCREEN2, valid ? 1 : 0, valid && F.contact ? 1 : 0, post.hist && !cut ? L.ssr : 0, 0);
        hook.onScene = () => { const b = post.copyScene(); ctx.U.kitColorTex.value = b.color; ctx.U.kitDepthTex.value = b.depth; ctx.get(G.SCREEN2)[3] = 2; renderer.setRenderTarget(post.scene); };
      } else ctx.set(G.SCREEN, 1 / W, 1 / H, cam.near, cam.far);
      ctx.set(G.CONTACT, nextKey && clusters.index.has(nextKey) ? clusters.index.get(nextKey) : -1, F.ao ? Math.min(1, TUNE.aoDirect * L.ao) : 0, engine.env.glow ?? 1);
      const pe = cam.projectionMatrix.elements, jx = pe[8], jy = pe[9];
      if (shakeT > 0) { const a = shakeA * (shakeT / shakeD) * comfortOf(engine.comfort, 'shake') * 0.02, t = engine.realTime * 40; pe[8] += Math.sin(t * 1.3) * a + Math.sin(t * 2.9) * a * 0.5; pe[9] += Math.sin(t * 1.7 + 1) * a; }
      if (F.aa === 'taa' && cam.isPerspectiveCamera) { const k = (frameNo % 8) + 1; pe[8] += ((halton(k, 2) - 0.5) * 2) / W; pe[9] += ((halton(k, 3) - 0.5) * 2) / H; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
      const ac = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(post.scene); renderer.setClearColor(scene.background?.isColor ? scene.background : 0x000000, 1); renderer.clear();
      hook.pass = 'main';
      ctx.U.kitViewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      try { renderer.render(scene, cam); } finally { pe[8] = jx; pe[9] = jy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); renderer.autoClear = ac; hook.onScene = null; }
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
      invVP.copy(vp).invert(); reproj.multiplyMatrices(prevVP, invVP);
      const velocity = motion.size && (F.aa === 'taa' || F.mblur) ? motion.render(cam, vp, prevVP, post.scene.depthTexture, W, H, cut) : null;
      let key = null; if (F.contact && kitLit) for (const l of clusters.list) if (!shadows.of(l) && !l.isFlash && !l.baked && (!key || l.score > key.score)) key = l;
      nextKey = key;
      if (illumVersion !== lights.version) findIlluminant();
      const E = L.exposure, extra = (state.env.exposure || 0) + chans.exposure, base = baseExposure(E);
      const doMeter = E.auto && F.meter && (cut || !exposure.ready || (engine.fixedStep ? !inner || frameNo % 4 === 0 : frameNo % TUNE.meterEveryFrames === 0));
      const snap = cut || (engine.fixedStep && (inner || !exposure.settled));
      const meterFn = src => {
        if (src && doMeter) { const tm = now(); post.readMeter(src, subjectInputs(), engine.fixedStep || cut, (m, s) => { exposure.measure(m, state.lookNow.exposure, s, subjectW); exposure.settled = true; }); stall += now() - tm; }
        return exposure.update(step, E, extra, base, snap);
      };
      post.render({ camera: cam, look: L, ch: chans, time: engine.time, realTime: engine.realTime, comfort: engine.comfort, exposure: exposure.value, forward: kitLit, sunOn: engine.env.sunIntensity > 0, sunDir: engine.env.sunDir, keyPos: key?.world,
        vol: kitLit && F.vol ? volumeInputs() : null, reproj, velocity, cut, still: still && engine.fixedStep, dof: focusParams(), meter: meterFn, waves: waveInputs(), steady: engine.env.exposureSteady, grade: debugView ? {} : undefined, levels: F.meter ? exposure.lv : null, balance: kitLit ? whiteBalance(illuminant, L.exposure.balance ?? 0, balance) : null }, o.target || null);
    } else {
      ctx.set(G.SCREEN, 1 / W, 1 / H, cam.near, cam.far); ctx.set(G.CONTACT, -1, 0, engine.env.glow ?? 1);
      const E = L.exposure; exposure.update(step, E, (state.env.exposure || 0) + chans.exposure, baseExposure(E), true);
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure.value * (1 - chans.fade);
      renderer.setRenderTarget(null); renderer.render(scene, cam);
      stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
    }
    engine.env.exposureNow = exposure.value;
    prevVP.copy(vp); prevEye.copy(eye); prevFwd.copy(fwd); needCut = false; frameNo++; stale = false;
    if (engine.fixedStep) for (let i = 0; i < CHANNELS.length; i++) drawnCh[i] = engine.post[CHANNELS[i]];
    if (!inner) { pendingDt = pendingReal = 0; const c = now() - t0 - stall; cpuMs = frameNo < 4 || !cpuMs ? c : cpuMs + (c - cpuMs) * 0.1; settled = 0; }
  }

  // Whether the frame on the canvas still shows the current camera and channels.
  const drawnCh = [];
  function current() {
    if (!engine.fixedStep || !frameNo || stale || needCut || lost) return false;
    for (let i = 0; i < CHANNELS.length; i++) if (drawnCh[i] !== engine.post[CHANNELS[i]]) return false;
    const cam = engine.camera; cam.updateMatrixWorld();
    return vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).equals(prevVP);
  }
  function settle(n) {
    if (!post) { chans = postState.update(0, engine.comfort); render(0, true); return; }
    const cam = engine.camera; cam.updateMatrixWorld();
    if (needCut || stale || !vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).equals(prevVP)) settled = 0;
    const want = n ?? (engine.fixedStep ? (F.aa === 'taa' ? (caps.software ? TUNE.taaSettleSoftware : TUNE.taaSettleFrames) : F.ao || F.ssr ? 2 : 1) : 0);
    try { for (let i = settled; i < want; i++) { reuseShadows = i > 0 && engine.fixedStep; render(0, true); } } finally { reuseShadows = false; }
    settled = Math.max(settled, want);
    if (!want) { chans = postState.update(0, engine.comfort); render(0, true); }
  }

  // ---------------------------------------------------------------- context loss
  const canvas = renderer.domElement;
  const onLost = ev => { ev.preventDefault(); lost = true; if (gov) writeCeiling(TIERS[Math.max(1, TIERS.indexOf(engine.q.name) - 1)]); engine.emit('contextlost'); o.onContextLost?.(); };
  const onRestored = () => {
    lost = false; hook.reset(); motion.reset(); sunProbe?.clear(); shadows?.reset(); probes.reset(); refl.reset(); post?.restore();
    ctx.tex.needsUpdate = true; if (volTex) volTex.needsUpdate = true;
    for (const m of ctx.materials) m.needsUpdate = true;
    if (derived) derive();
    W = 0; resize(engine.width, engine.height, engine.dpr); needCut = true;
    engine.emit('contextrestored'); o.onContextRestored?.();
  };
  canvas?.addEventListener?.('webglcontextlost', onLost); canvas?.addEventListener?.('webglcontextrestored', onRestored);

  function memoryReport() {
    const seen = new Set(), geos = new Set(); let tex = 0, geo = 0;
    const addT = t => { if (t?.isTexture && !seen.has(t) && !t.isRenderTargetTexture) { seen.add(t); tex += textureBytes(t); } };
    engine.scene.traverse(n => {
      if (n.geometry && !geos.has(n.geometry)) { geos.add(n.geometry); for (const a of Object.values(n.geometry.attributes)) geo += a.array?.byteLength || a.data?.array?.byteLength || 0; geo += n.geometry.index?.array.byteLength || 0; }
      for (const m of n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : []) {
        for (const k in m) if (m[k]?.isTexture) addT(m[k]);
        const st = m[STATE]; for (const u of [st?.uniforms, st?.own, st ? null : m.uniforms]) if (u) for (const k in u) addT(u[k]?.value);
      }
    });
    let extra = 0; for (const b of mem.values()) extra += b;
    const targets = (post?.bytes() || 0) + motion.bytes() + (shadows?.bytes() || 0) + probes.bytes() + refl.bytes() + ctx.data.byteLength + (volTex ? volTex.image.data.byteLength : 0);
    const mb = b => Math.round(b / 104857.6) / 10;
    return { texMB: mb(tex + extra), geoMB: mb(geo), targetMB: mb(targets), tracked: Object.fromEntries([...mem].map(([k, b]) => [k, mb(b)])) };
  }

  const impl = {
    kitContext: ctx, backend: 'gl', caps, mode, post: postFn, uniforms: ctx.U, state,
    // internals for tooling and tests; not part of the public API
    internals: { exposure, post, shadows, probes, refl, clusters, lights, motion, sunProbe, tune: TUNE, get derived() { return derived; } },
    get features() { return F; }, get exposure() { return exposure.value; }, get contextLost() { return lost; }, get environment() { return state.env; }, get look() { return charLive ? (charLook ||= { ...state.look, character: { ...state.look.character, ...charLive } }) : state.look; },
    lit: (m, h) => litWith(ctx, m, h), shader: p => shaderWith(ctx, p), kitShader: p => shaderWith(ctx, p),
    adopt(root) { root.traverse(n => { if (n.material) for (const m of Array.isArray(n.material) ? n.material : [n.material]) adopt(ctx, m); }); return root; },
    resize, render: dt => render(dt), update,
    beforeRender() { prepareFrame(false); },
    setTier() { applyFeatures(); shadows?.invalidate(); if (derived) derive(); if (volume?.solved) giDirty = true; needCut = true; },
    setScale(s) { s = clamp(+s || 1, 0.25, 2); if (Math.abs(s - scale) < 1e-3) return; scale = s; resize(engine.width, engine.height, engine.dpr); },
    get scale() { return scale; },
    setCutaway(d) { const was = cutaway; cutaway = resolveCutaway(d); touch(); if (cutaway) { cutaway.fade = d.fade ?? 0; if (!was) cutAmt = cutaway.fade > 0 && !engine.fixedStep ? 0 : 1; } syncDefines(); },
    view(d) { const v = createView(engine, d, { ctx, post, drawView, kitLit, hdr: caps.hdr, onDispose: () => views.delete(v) }); views.add(v); return v; },
    trackMotion(obj, opts) { return motion.add(obj, opts); },
    // Live override of look.character: { fill, rim, closeUp, limit, dir (view space) }. null clears it.
    setCharacterLight(d) { charLive = d || null; charLook = null; touch(); },
    setFeatures(f) { touch(); Object.assign(over, f); applyFeatures(); },
    setEnvironment: (d, s) => setEnvironment(d, s, false), updateEnvironment: (d, s) => setEnvironment(d, s, true),
    setLook: (d, s) => setLook(d, s, false), updateLook: (d, s) => setLook(d, s, true),
    addLight: d => { touch(); return lights.add(d); }, lights: () => lights.items.slice(),
    flash: (p, c, i, r, l) => lights.flash(p, c, i, r, l, comfortOf(engine.comfort, 'flash')),
    addProbe(d) { if (autoProbe) { autoProbe.remove(); autoProbe = null; } const r = resolveProbe(d); r.data = asPano(r.data); const p = probes.add(r); syncDefines(); return p; },
    addVolume: d => addVolume(d),
    addReflector(d, extra) { const r = refl.add(resolveReflector(extra ? { ...(d.isObject3D ? { mesh: d } : d), ...extra } : d)); syncDefines(); return r; },
    setIrradiance(v) { giDirty = false; return setIrradiance(v); },
    async bakeIrradiance(opts) { return solve(opts); },
    get irradiance() { return volume; },
    sampleLight, lightObject,
    setSunMask,
    async prepare(root) {
      if (hdriJob) await hdriJob;
      hook.prewarm(root || engine.scene); adoptNatives();
      (root || engine.scene).traverse(n => { const k = n.userData?.kit; if (k && (k.motion || k.reactive) && typeof k.motion !== 'function') motion.add(n, { ...(typeof k.motion === 'object' ? k.motion : {}), keep: k.motion === 'keep' || k.motion?.keep, motion: !!k.motion, reactive: k.reactive ?? k.motion?.reactive }); });
      if (kitLit) { prepareFrame(true); anchorExposure(false); }
      const prev = renderer.getRenderTarget(); if (post) renderer.setRenderTarget(post.scene);
      try { if (renderer.compileAsync) await renderer.compileAsync(root || engine.scene, engine.camera, root ? engine.scene : null); else renderer.compile(root || engine.scene, engine.camera); }
      catch (e) { console.warn('kit: warm-up failed', e); } finally { renderer.setRenderTarget(prev); }
      needCut = true; gov?.reset();
    },
    invalidate(opts) { touch(); shadows?.invalidate(); if (opts?.shadowsOnly) return; for (const p of probes.list) if (!p.data && !p.texture) p.ready = false; if (autoProbe) { autoProbe.remove(); autoProbe = null; } if (state.env.gi.mode === 'auto') giDirty = true; forget(engine.scene); autoPending = true; },
    clearScene() { clearOwned(); setIrradiance(null); for (const [n, l] of natives) n.layers.mask = l.mask; natives.clear(); for (const h of [...tracked]) h.remove(); motion.clear(); sunProbe?.clear(); giDirty = false; needCut = true; autoPending = true; shadows?.invalidate(); syncDefines(); },
    cut() { needCut = true; exposure.settled = false; },
    setSubject(t, opts = {}) { touch(); subjects = !t ? [] : Array.isArray(t) && typeof t[0] !== 'number' ? t : [t]; subjectW = opts.weight ?? 1; subjectR = opts.radius ?? 0.25; },
    setFocus(d) { touch(); focus = d == null ? null : typeof d === 'number' ? { distance: d } : d; },
    pulse: (n, a, s, c) => postState.pulse(n, a, s, c), fadeTo: (n, v, s) => postState.to(n, v, s),
    addPass: d => (post ? post.addPass(d) : { enabled: false, supported: false, uniforms: {}, set() { return this; }, remove() {}, dispose() {} }),
    // Called while transparents draw, this copies the opaque scene on demand.
    buffers() {
      if (hostBuf) return hostBuf; if (!post || !kitLit) return null;
      if (hook.onScene) { const f = hook.onScene; hook.onScene = null; f(); }
      if (!post.T.sdepth) post.copyScene();
      return { color: post.T.scopy.texture, depth: post.T.sdepth.texture, width: W, height: H, near: engine.camera.near, far: engine.camera.far, linear: true, reversed: false };
    },
    sceneBuffers() { return impl.buffers(); },
    lightsNear(pos, max = 4) {
      const [x, y, z] = vec(pos), o3 = [0, 0, 0];
      return lights.items.concat(lights.flashes).filter(l => l.power > 0).map(l => [lightToward(l, x, y, z, o3) * l.power, l]).filter(e => e[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, max)
        .map(([, l]) => ({ pos: l.world.clone(), color: [l.color.r, l.color.g, l.color.b], intensity: l.power, range: l.range, handle: l }));
    },
    shake(amount = 0.5, dur = 0.4) { shakeA = Math.max(amount, shakeT > 0 ? shakeA * (shakeT / shakeD) : 0); shakeT = shakeD = Math.max(dur, 0.01); },
    getExposure: () => exposure.value,
    setHostBuffers(b) {
      hostBuf = b || null; if (!b) { ctx.get(G.SCREEN2)[3] = 0; return; }
      ctx.U.kitDepthTex.value = b.depth || ctx.blank.white; ctx.U.kitColorTex.value = b.color || ctx.blank.black;
      const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
      ctx.set(G.SCREEN, 1 / (b.width || sz.x), 1 / (b.height || sz.y), b.near ?? engine.camera.near, b.far ?? engine.camera.far); ctx.get(G.SCREEN2)[3] = b.depth ? (b.linear ? 2 : 1) : 0;
    },
    // Runs only the post chain over textures a host rendered.
    postProcess(color, depth, out = null) {
      if (!post) return; const cam = engine.camera; cam.updateMatrixWorld(); post.setCamera(cam);
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (needCut) { post.reset(); prevVP.copy(vp); }
      reproj.multiplyMatrices(prevVP, invVP.copy(vp).invert());
      const E = state.lookNow.exposure;
      post.render({ color, depth, camera: cam, look: state.lookNow, ch: chans, time: engine.time, realTime: engine.realTime, comfort: engine.comfort, exposure: exposure.value, forward: false, sunDir: engine.env.sunDir, reproj, cut: needCut, dof: focusParams(), levels: exposure.lv,
        meter: src => { if (src && E.auto && (needCut || frameNo % TUNE.meterEveryFrames === 0)) post.readMeter(src, subjectInputs(), engine.fixedStep || needCut, (m, s) => exposure.measure(m, E, s, subjectW)); return exposure.update(pendingReal, E, chans.exposure, engine.env.exposure ?? 1, needCut); } }, out);
      prevVP.copy(vp); needCut = false; frameNo++; pendingDt = pendingReal = 0; engine.env.exposureNow = exposure.value;
    },
    setCamera(c) { engine.camera = c; needCut = true; }, setScene(s) { engine.scene = s; if (sky?.mesh.parent) s.add(sky.mesh); needCut = true; },
    capture(type = 'image/jpeg', opts = {}) { if (typeof opts === 'number') opts = { quality: opts }; if (type === 'raw') return impl.readPixels(opts); if (!(opts.settle === 0 && current())) settle(opts.settle ?? (engine.fixedStep ? undefined : 1)); return canvas.toDataURL(type, opts.quality ?? 0.92); },
    async readPixels(opts = {}) {
      if (!(opts.settle === 0 && current())) settle(opts.settle); // settle 0 reuses the frame just drawn
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(w * h * 4), out = new Uint8Array(w * h * 4);
      renderer.setRenderTarget(null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let y = 0; y < h; y++) out.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      return { data: out, width: w, height: h };
    },
    debug(v) { touch(); debugView = Math.max(0, DEBUG.indexOf(v || '')); syncDefines(); needCut = true; },
    memory: { track: (k, b) => mem.set(k, b), untrack: k => mem.delete(k), report: memoryReport },
    stats() {
      const i = renderer.info, m = memoryReport();
      return { backend: 'gl', tier: engine.q.name, width: W, height: H, scale: W / Math.max(outW, 1), fps: Math.round(1000 / Math.max(frameMs, 1e-3)), cpuMs: +cpuMs.toFixed(2), frameMs: +frameMs.toFixed(2),
        calls: stats.calls, tris: stats.tris, shadowCalls: shadows?.calls || 0, totalCalls: stats.calls + (shadows?.calls || 0), lights: clusters.list.length, totalLights: lights.items.length, droppedLights: lights.overflow || 0, shadowedLights: shadows?.assigned.size || 0, cascades: shadows?.cascades.length || 0,
        probes: probes.list.length, programs: i.programs?.length || 0, textures: i.memory.textures, geometries: i.memory.geometries, texMB: m.texMB, targetMB: m.targetMB, geoMB: m.geoMB,
        exposure: +exposure.value.toFixed(3), ev: +exposure.ev.toFixed(2), hdr: !!caps.hdr, giMs: Math.round(stats.giMs || 0), gpu: caps.gpu };
    },
    dispose() {
      canvas?.removeEventListener?.('webglcontextlost', onLost); canvas?.removeEventListener?.('webglcontextrestored', onRestored);
      for (const [n, l] of natives) n.layers.mask = l.mask;
      for (const p of pool) p.removeFromParent();
      for (const v of [...views]) v.dispose();
      hook.dispose(); motion.dispose(); sunProbe?.dispose(); shadows?.dispose(); probes.dispose(); refl.dispose(); post?.dispose(); sky?.dispose(); volTex?.dispose(); bgTex?.dispose(); ctx.dispose();
      if (!mode.embedded) renderer.dispose();
    },
  };

  applyFeatures();
  if (typeof location !== 'undefined') { const dv = new URLSearchParams(location.search).get('kitdebug'); if (dv) impl.debug(dv); }
  if (kitLit) { setLook(o.look || 'neutral'); setEnvironment(o.env || o.environment || 'default'); if (o.look) setLook(o.look); }
  else { setLook(o.look || 'neutral'); derived = deriveEnvironment(state.env, { width: 0 }); if (o.depth) impl.setHostBuffers({ depth: o.depth }); }
  return impl;
}
