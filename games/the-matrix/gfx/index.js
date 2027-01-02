// Renderer for The Matrix. See README.md for the API, the env schema and conventions.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { TIERS, QUALITY, pickTier, Governor, qualityFor, autoTier, fitDevice } from './tiers.js';
import { probeGpu, restoreGpu, readDevice, readCeiling, writeCeiling } from './device.js';
import { collect, SetTextures } from './residency.js';
import { G, SH_SPOT0 } from './shaders.js';
import { createGlobals, installHook } from './hook.js';
import { createMaterials } from './materials.js';
import { createLights, toColor, toVec, fxLamps } from './lights.js';
import { createShadows } from './shadows.js';
import { createGI, decodeGI, encodeGI, envSH } from './gi.js';
import { createSky, SKIES } from './sky.js';
import { createHdri, chooseHdri, fitSky, fitTint, alignRot, ambientShape, meterOf, panorama, HDRIS, HDRI_IDS } from './hdri.js';
import { createProbes } from './probes.js';
import { createReflections, meshPlane } from './reflect.js';
import { createVolumes } from './volumes.js';
import { createFigures } from './figures.js';
import { createContact } from './contact.js';
import { createShotLight, SHOT_PRESETS } from './shotlight.js';
import { combineTrims, neutralTrim, easeTrim, isNeutral } from './trims.js';
import { WEAPONS } from '../core/vocab.js';
import { createPost } from './post.js';
import { createVelocity } from './velocity.js';
import * as hair from './hair.js';
import { createSunFace } from './closeup.js';
import { createFocus } from './focus.js';
import { createModelLoader } from './model.js';
import { resolveLook, LOOK_DEFS, merge } from './looks.js';
import { fitGrade, cinematic, lowKeyParams } from './lookfit.js';
import { buildState, mixState, lumC } from './lookstate.js';
import { FlashLimiter, Lightning, comfortPost, comfortOf } from './comfort.js';
import { MATLIB } from './matlib.js';
import { install as installRelief } from '../relief/index.js';
import { install as installBake } from '../bake/index.js';
import { autoEv, fogCap, expEquivalent, lampHazeGain } from './exposure.js';

export { TIERS, pickTier, QUALITY, TUNE, LOOK_DEFS, MATLIB, SKIES, HDRI_IDS, SHOT_PRESETS };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const tick = () => new Promise(r => setTimeout(r, 0));
const UP = new THREE.Vector3(0, 1, 0);

export async function createRenderer(canvas, o = {}) {
  const capture = !!o.capture;
  const debug = {};
  try { const d = new URLSearchParams(globalThis.location?.search || '').get('gfx'); if (d) for (const k of d.split(',')) debug[k] = true; } catch { /* no location */ }
  let auto = !QUALITY[o.tier];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: true, preserveDrawingBuffer: capture, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.05, 2000);
  const fog = new THREE.FogExp2(0x000000, 0); scene.fog = fog;

  const globals = createGlobals();
  const caps = probeGpu(renderer.getContext(), debug);
  renderer.state.reset();
  let device = fitDevice(readDevice(), caps);
  if (debug.handheld) device = { ...device, mobile: true, phone: true };
  // `?gfx=upscale=0.67` draws the scene smaller and lets temporal upscaling restore it
  let upscale = 1;
  for (const k in debug) { const m = /^upscale=([\d.]+)$/.exec(k); if (m) upscale = clamp(+m[1] || 1, TUNE.taaMinScale, 1); }
  const choose = () => autoTier(caps, device, capture ? null : readCeiling());
  const first = auto ? choose() : o.tier;
  const R = { software: caps.software, hdr: caps.hdr, caps, device, debug, THREE, renderer, scene, camera, canvas, tier: first, q: qualityFor(first, caps, device), assets: o.assets, settings: o.settings || {}, capture, tune: TUNE, env: {}, look: null };
  const lib = createMaterials(R);
  const hook = installHook(renderer, globals, lib); hook.state.scene = scene; hook.state.units = caps.units;
  const lights = createLights(R, globals), shadows = createShadows(R, globals), gi = createGI(R, globals), sky = createSky(R);
  const hdri = createHdri(R);
  const probes = createProbes(R, globals), refl = createReflections(R, globals), vols = createVolumes(R, globals), post = createPost(R, globals);
  const figures = createFigures(R, fn => { hook.state.around = fn; });
  shadows.figures = refl.figures = figures;
  shadows.suspend = refl.suspend;
  const contact = createContact(R, { lights, shadows, gi, figures });
  const shot = createShotLight(R, globals, { lights, shadows, gi });
  hook.state.target = () => post.target;
  const velocity = createVelocity(R); velocity.draw = hook.draw; velocity.onReactive = () => post.taa.grabOpaque(post.target);
  post.taa.velocity = velocity; hook.state.trackCam = camera; hook.state.closeup = post.closeup;
  const sunFace = createSunFace(R, globals, shadows, G.VIEW), focusOn = createFocus(R);
  // Surface relief lives in ../relief and plugs in here.
  let X = {};
  let BK = {};
  const bk = (k, ...a) => { try { return BK[k]?.(...a); } catch (e) { console.warn('bake: ' + k, e); } };
  const ext = (k, ...a) => { if (k === 'enter') bk(k, ...a); let r; try { r = X[k]?.(...a); } catch (e) { console.warn('relief: ' + k, e); } if (k !== 'enter') bk(k, ...a); return r; };
  probes.measure = tex => post.measureCube(tex);
  const rig = new THREE.Group(); rig.name = 'mx:rig'; rig.add(lights.group, sky.mesh); scene.add(rig);

  // shared noise
  const nz = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); nz.needsUpdate = true;
  globals.U.mxNoise.value = nz; sky.U.noiseTex.value = nz;
  globals.set(G.GI3, 1, 1, 1, 1); globals.set(G.TINT, 1, 1, 1, 1); globals.set(G.MISC, 0.1, 1, 0, 1); globals.set(G.MISC2, 0, 1, 1, 1); globals.set(G.GI1, 1, 1, 1, 0);
  if (R.assets) {
    try { const t = await R.assets.texture('assets/gfx/noise.webp', { repeat: true, aniso: 1 }); globals.U.mxNoise.value = t; sky.U.noiseTex.value = t; }
    catch (e) { console.warn('gfx: noise texture missing'); }
  }

  const gov = new Governor(), limiter = new FlashLimiter(), bolt = new Lightning(7), fx = {};
  const hooks = [];
  let lastDpr = 0, disposed = false, w = 1, h = 1, S = null, stashes = new Set(), lost = false, lastNow = 0, clock = 0, realClock = 0, forceCut = true;
  let cur = null, from = null, to = null, blendT = 0, blendDur = 0, lookKey = '';
  const stats = { calls: 0, tris: 0, ms: 0, loadMs: 0 };
  const clearC = new THREE.Color();
  const _v = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color(), _fwd = new THREE.Vector3();
  // Light summary for effects. Colours are outgoing radiance of a white surface (irradiance / pi).
  // `exposure` multiplies emissive effect colours so they keep their apparent brightness.
  const fxLight = { sunDir: [0, 1, 0], sunColor: [0, 0, 0], ambient: [0.1, 0.1, 0.1], ground: [0.05, 0.05, 0.05], fog: [0, 0, 0], fogDensity: 0, fog2: [0, 0, 0, 1], fogExp2: false, exposure: 1, lightGain: 1, sceneExposure: 1, steadyExposure: 1, key: 0.13, interior: false, lights: [] };
  // R.exposure is the multiplier from scene light to exposed light, before tone mapping.
  R.exposure = 1; R.steadyExposure = 1; R.lowered = 0;
  const charLimits = R.charLimits = { light: TUNE.charLightLimit, specular: TUNE.charSpecularLimit, radius: TUNE.charLightRadius };

  // ---------------------------------------------------------------- per-set state
  const newSet = (def = {}, variant = '') => ({ def, variant, env: { ...(def.env || {}) }, root: null, building: true, adopt: [], giFile: null, baked: 0, lmSun: false, foreign: 0, hooks: [], box: null, solved: '', est: 1, rigCfg: null, floor: def.floor ?? 0, owned: [] });
  S = newSet(); S.building = false; S.idle = true;

  function applyQuality(t) {
    R.tier = t; R.q = qualityFor(t, caps, device);
    hook.setQuality(R.q); ext('quality', R.q); sky.setQuality(R.q); vols.setQuality();
    renderer.shadowMap.enabled = R.q.shadows > 0;
    gov.reset();
  }
  function layout() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2) * R.q.scale;
    let k = capture ? 1 : Math.min(dpr, Math.sqrt(R.q.maxPixels / (w * h)));
    if (lost) return;
    const turned = (w > h) !== (camera.aspect > 1), lim = caps.maxTexture / Math.max(w, h);
    const temporal = !!R.q.taa && TUNE.taa !== false && !debug.notaa && !debug.noaa;
    let inner = 1;
    if (temporal && !debug.noup) {
      // the canvas keeps full size; what is saved in resolution is rebuilt over frames
      const full = capture ? 1 : Math.min(Math.min(globalThis.devicePixelRatio || 1, 2), Math.sqrt(R.q.maxPixels / (w * h)));
      const want = k * gov.scale * upscale;
      k = Math.min(Math.max(full, k), lim); inner = clamp(want / k, TUNE.taaMinScale, 1);
      if (inner > 0.97) inner = 1;
    } else k = Math.min(k * gov.scale, lim);
    renderer.setDrawingBufferSize(w, h, k);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const W = Math.max(1, renderer.domElement.width), H = Math.max(1, renderer.domElement.height);
    const iw = Math.max(1, Math.round(W * inner)), ih = Math.max(1, Math.round(H * inner));
    post.setSize(iw, ih, W, H); refl.setSize(iw, ih);
    if (fxBuf.rt && (fxBuf.rt.width !== iw || fxBuf.rt.height !== ih)) sizeFx();
    if (turned) { forceCut = true; lights.snap = true; gov.reset(); lastNow = 0; }
  }

  // ---------------------------------------------------------------- looks
  const envFor = () => ({ ...S.env, look: S.def.look });
  function stateFor(id, over) {
    const env = envFor(), look = resolveLook(id, env, over || {});
    if (debug.nofit) look.lookFit = false;
    const st = buildState(look, sky, env);
    if (st.fit.on) look.grade = fitGrade(look.grade, st.fit, { skin: TUNE.fitSkin });
    const ch = debug.nohdri || env.void ? null : chooseHdri(st.raw, LOOK_DEFS[st.id]);
    if (ch) {
      ch.rotNow = ch.rot ?? (ch.kind === 'sky' ? alignRot(ch.id, st.sunDir) : 0);
      ch.skyRot = ch.sky === ch.id ? ch.rotNow : ch.sky ? alignRot(ch.sky, st.sunDir) : 0;
      ch.shape = ambientShape(ch.id, ch.rotNow, TUNE.hdriShape * Math.min(ch.intensity, 1.5), ch.kind === 'sky');
    }
    st.hdri = ch;
    return st;
  }

  // ---------------------------------------------------------------- photographed environments
  const rgb = c => [c.r, c.g, c.b];
  // The panorama behind the set, fitted to the sky the look describes.
  function skyFit(st) {
    const ch = st.hdri; if (!ch?.sky) return null;
    if (ch.fit !== undefined) return ch.fit;
    if (HDRIS[ch.sky].kind === 'sky') {
      if (st.sky.flat && !(ch.veiled && lumC(st.sky.horizon) > 1e-4)) return (ch.fit = null);
      const f = fitSky(ch.sky, sky.drawn, { rot: ch.skyRot, match: ch.match, contrast: ch.contrast });
      f.tint = ch.sky === ch.id ? [ch.intensity, ch.intensity, ch.intensity] : [1, 1, 1];
      return (ch.fit = f);
    }
    const l = Math.max(0.02, lumC(st.sky.horizon));
    return (ch.fit = { id: ch.sky, rot: ch.skyRot, tint: [l * ch.intensity, l * ch.intensity, l * ch.intensity] });
  }
  function showPhoto(st) {
    const B = st.hdriBlend;
    if (B && R.q.hdri > 0) {
      const a = B.from.hdri, b = B.to.hdri;
      if ((a && a.fit === undefined && a.sky) || (b && b.fit === undefined && b.sky)) for (const s of [B.from, B.to, st]) { dome(s); if (s !== st) skyFit(s); }
      const fa = a && skyFit(B.from), fb = b && skyFit(B.to);
      const ta = fa && a.background > 0 ? hdri.get(fa.id) : null, tb = fb && b.background > 0 ? hdri.get(fb.id) : null;
      hdri.current = st.hdri;
      if (ta && tb && fa.gains && fb.gains) { sky.setPhoto(fb, tb, a.background + (b.background - a.background) * B.t); sky.blendFrom(fa, ta, 1 - B.t); return; }
      if (ta && !tb) { sky.setPhoto(fa, ta, a.background * (1 - B.t)); return; }
      if (tb && !ta) { sky.setPhoto(fb, tb, b.background * B.t); return; }
    }
    const ch = st.hdri; hdri.current = ch;
    const f = ch && R.q.hdri > 0 ? skyFit(st) : null;
    if (!f) { sky.setPhoto(null); return; }
    // `intensity` scales the light; the picture itself follows only an explicit choice
    sky.setPhoto(f, ch.background > 0 ? hdri.get(f.id) : null, ch.background);
  }
  // What reflections take from the panorama. `level` is the mean radiance wanted.
  function photoEnv(st, target, mix) {
    const ch = st.hdri; if (!ch) return null;
    const tex = hdri.get(ch.id); if (!tex) return null;
    let e, at;
    if (ch.kind === 'sky') {
      const f = skyFit(st);
      const fit = f?.at ? f : fitSky(ch.id, (x, y, z, o) => { o[0] = target[0]; o[1] = target[1]; o[2] = target[2]; return o; }, { rot: ch.rotNow, match: ch.match });
      const k = ch.intensity, cid = HDRIS[ch.id].city, ctex = cid && hdri.get(cid);
      const hz = fit.at(1, 0.05, 0, [0, 0, 0]), hz2 = fit.at(-1, 0.05, 0, [0, 0, 0]), hl = hz.map((v, i) => (v + hz2[i]) * 0.5);
      const gnd = f?.at ? rgb(st.sky.ground) : target.map(v => v * 0.4);
      e = { id: ch.id, tex, rot: ch.rotNow, fit, tint: [k, k, k], ground: gnd.map(v => v * k) };
      const city = ctex ? { id: cid, tex: ctex, rot: ch.rotNow, tint: fitTint(cid, hl.map(v => v * (cid === 'city_day' ? 0.6 : 1.5)), ch.match * 0.7), k: TUNE.hdriCity } : null;
      const cAt = city && panorama(cid, city.rot, city.tint), t = [0, 0, 0];
      at = (x, y, z, o) => {
        fit.at(x, y, z, o);
        if (cAt) { const w = city.k * (1 - THREE.MathUtils.smoothstep(y, 0.05, 0.45)); cAt(x, y, z, t); for (let i = 0; i < 3; i++) o[i] += (t[i] - o[i]) * w; }
        else { const w = THREE.MathUtils.smoothstep(-y, 0, 0.1); for (let i = 0; i < 3; i++) o[i] += (gnd[i] - o[i]) * w; }
        return o;
      };
      if (city) e.city = { ...city, tint: city.tint.map(v => v * k) };
    } else {
      const tint = fitTint(ch.id, target, ch.match * 0.85);
      e = { id: ch.id, tex, rot: ch.rotNow, tint: tint.map(v => v * ch.intensity) };
      at = panorama(ch.id, ch.rotNow, tint);
    }
    e.mean = meterOf(at); e.gain = 1; e.intensity = ch.intensity; e.mix = ch.mix ?? mix;
    return e;
  }
  // A panorama asked for after the set was built arrives a moment later.
  function wantPhoto(st) {
    const ch = st.hdri; if (!ch || hdri.ready(ch)) return;
    const me = S;
    hdri.prepare(ch).then(() => {
      if (me !== S || S.building || S.idle || disposed || lost || to !== st) return;
      applyStatic(cur); genEnv(to); pushGlobals(to, 0);
      if (R.q.env && probes.list.length) captureProbes(to);
      pushGlobals(cur, 0);
    });
  }

  function genEnv(st) {
    if (!R.q.env) { probes.release(); probes.photo = null; return; } // the minimal tier lights without an environment map
    if (lost) return;
    probes.photo = null;
    const ch = st.hdri;
    if (ch && ch.kind !== 'sky' && !st.interior && st.sky.flat && lumC(st.sky.horizon) >= 0.01) {
      // a white void mirrors a studio of the same level
      const l = lumC(st.sky.horizon), e = photoEnv(st, [l, l, l], ch.chosen ? 1 : TUNE.hdriStudio);
      if (e) { probes.generate({ interior: false, sky: sky.mesh, mean: l, photo: e, over: e.mix }); return; }
    }
    if (st.interior || (st.sky.flat && lumC(st.sky.horizon) < 0.01)) {
      const A = st.raw.autoLight || {}, lamp = toColor(A.color ?? '#ffffff');
      const base = st.ambSky.clone().multiplyScalar(0.35);
      const win = st.sky.flat ? base.clone() : st.sky.horizon.clone().multiplyScalar(0.8);
      const o2 = { interior: true, top: base.clone().multiplyScalar(0.8), bottom: st.ambGround.clone().multiplyScalar(0.5), wall: base, lamp: lamp.multiplyScalar(6 * Math.max(0.2, st.dim) * (A.intensity || 0.6)), win, lamps: 1, windows: st.daylight > 0.3 ? 1 : 0.3 };
      o2.mean = Math.max(0.01, lumC(base) * 1.3);
      // about what the generated room averages, lamps and windows included
      const lvl = lumC(base) * 0.85 + lumC(o2.lamp) * 0.018 + lumC(win) * 0.06 * o2.windows, tk = lvl / Math.max(lumC(base), 1e-5);
      const e = ch && photoEnv(st, [base.r * tk, base.g * tk, base.b * tk], ch.chosen ? TUNE.hdriMixChosen : TUNE.hdriMixInside);
      if (e) o2.photo = e;
      probes.generate(o2); probes.photo = e || null;
    } else {
      // Where the panorama is the sky, captures hold it already; elsewhere some is blended in.
      const seen = !S.ownSky && !st.sky.hidden && ch && ch.sky === ch.id ? ch.background : 0;
      const e = ch && photoEnv(st, rgb(st.sky.horizon), (ch.chosen ? TUNE.hdriMixChosen : TUNE.hdriMixOutside) * (1 - seen));
      probes.generate({ interior: false, sky: sky.mesh, mean: Math.max(0.01, lumC(st.sky.horizon)), photo: e && (seen < 1 || e.city) ? e : null, over: seen < 1 ? 1 : TUNE.hdriCityGen });
      probes.photo = e || null;
    }
  }

  const dome = st => sky.apply(st.sky, st.sunDir, _c.copy(st.sunCol).multiplyScalar(Math.min(st.sunI, 4) * 0.5), st.fogCol, st.fogD > 0 ? clamp(st.fogD * (st.fogSq > 0.5 ? 250 : 150), 0, 0.85) : 0);
  function applyStatic(st) {
    dome(st);
    showPhoto(st);
    vols.sunDir.copy(st.sunDir); vols.sunCol.copy(st.sunCol).multiplyScalar(st.sunI);
  }

  function setLook(id, over = {}, dur = 0) {
    if (id && typeof id === 'object') { over = id; id = R.lookId || 'neutral'; }
    over = over || {};
    const key = id + JSON.stringify(over);
    if (key === lookKey && cur) return;
    lookKey = key; R.lookId = id; R.lookOver = over;
    const next = stateFor(id, over);
    R.look = next.raw;
    if (dur > 0 && cur && !S.building) { from = cur; to = next; blendT = 0; blendDur = dur; post.setGrade(next.raw.grade, false); }
    else { cur = to = next; from = null; blendDur = 0; post.setGrade(next.raw.grade, true); applyStatic(cur); }
    if (S.building && next.hdri) hdri.prepare(next.hdri);
    if (S.building || S.idle) { applyStatic(next); genEnv(next); S.envKey = key; post.resnap(); publishExposure(next); return; }
    relight(next, !(dur > 0));
    wantPhoto(next);
  }

  // Lighting changed inside a live set.
  function relight(next, instant) {
    const needSun = castsSun(next);
    if (needSun && !shadows.on) { S.rigCfg = { ...S.rigCfg, sun: true }; configureRig(); }
    const sig = lightSig(next);
    if (sig !== S.solved) {
      if (S.autoLit) placeAutoLights(next);
      const prev = cur; cur = next; applyStatic(next); pushGlobals(next, 0);
      solveGI(next);
      if (R.q.env && probes.list.length) { genEnv(next); pushGlobals(next, 0); captureProbes(next); } else genEnv(next);
      S.solved = sig; S.envKey = lookKey;
      if (!instant) { cur = prev; applyStatic(cur); }
    }
    else settle(next);
    if (instant) { post.resnap(true); forceCut = true; }
    publishExposure(next);
  }
  const lightSig = st => [st.interior, st.skyType, st.sunI.toFixed(2), st.sunDir.toArray().map(v => v.toFixed(2)), st.sunCol.getHexString(), st.ambSky.getHexString(), lumC(st.ambSky).toFixed(3), st.practical.toFixed(2), st.gi > 0, st.lightmap.toFixed(2), st.lmTint.getHexString(), st.hdri ? `${st.hdri.id},${st.hdri.sky},${st.hdri.rotNow.toFixed(2)},${st.hdri.intensity},${st.hdri.background},${st.hdri.mix},${st.hdri.match},${st.hdri.contrast}` : ''].join('|');

  // ---------------------------------------------------------------- frame-constant uniforms
  function pushGlobals(st, boltK) {
    const g = globals;
    const pulse = st.pulse > 0 ? 1 - st.pulse * 0.35 * comfortOf(R.settings, 'flash') * (0.5 + 0.5 * Math.sin(clock * 4.2)) : 1;
    const code = Math.max(st.code, fx.code || 0);
    if (lights.list.length || lights.flashes.length) S.liteLights = true;
    hook.lite(!!S.liteLights);
    g.set(G.TIME, clock, st.wet, st.rain, code);
    const bk = boltK * (st.interior ? 0 : 1);
    _c.copy(st.sunCol).multiplyScalar(st.sunI);
    let sunI = st.sunI, sunDir = st.sunDir;
    if (bk > 0.01) { _c2.copy(sky.U.boltCol.value).multiplyScalar(bk * 2.5); _c.add(_c2); sunI = Math.max(_c.r, _c.g, _c.b); _c.multiplyScalar(1 / sunI); if (st.sunI < bk * 2.5) sunDir = _v.copy(sky.U.boltDir.value).setY(Math.max(0.5, sky.U.boltDir.value.y)).normalize(); }
    else _c.copy(st.sunCol);
    shadows.setSun(sunDir, _c, sunI, st.sunSoft, st.sunShadow);
    const useGI = !!gi.vol && st.gi > 0 && !debug.nogi;
    // light baked offline is balanced by its baker
    const [unFill, unGI] = useGI && gi.vol.baked && st.unthin ? st.unthin : [1, 1];
    g.get(G.GI1)[3] = useGI ? 1 : 0; g.get(G.GI0)[3] = st.gi * unGI * pulse;
    const lift = bk * 0.25;
    const la = R.q.detail === 0 ? S.liteAmb || 0 : 0;
    g.set(G.AMB0, st.ambSky.r * pulse + lift * 0.6 + la, st.ambSky.g * pulse + lift * 0.8 + la, st.ambSky.b * pulse + lift + la, st.ambFill * unFill);
    g.set(G.AMB1, st.ambGround.r * pulse + la * 0.5, st.ambGround.g * pulse + la * 0.5, st.ambGround.b * pulse + la * 0.5, st.fogSq);
    const shp = st.hdri?.shape;
    if (shp) for (let i = 0; i < 12; i += 4) g.set(G.ENV0 + i / 4, shp[i], shp[i + 1], shp[i + 2], shp[i + 3]); else g.get(G.ENV0)[3] = 0;
    g.set(G.FOG0, st.fogD, st.fogH, st.fogF, st.fogS);
    const fc = fitFog(st);
    g.set(G.FOG1, fc.r + lift * 0.2, fc.g + lift * 0.26, fc.b + lift * 0.33, st.fogMax);
    g.setC(G.FOG2, st.fogSun, 8);
    fog.color.copy(fc); fog.density = st.fogD * (st.fogSq > 0.5 ? 1 : 0.6);
    g.set(G.MISC, st.windows, st.windowGlow, S.floor ?? 0, st.lightmap * pulse);
    g.set(G.MISC2, R.q.ssr ? st.ssr : 0, st.emissive, st.sunSoft, st.daylight);
    g.setC(G.TINT, st.lmTint, 1);
    const est = publishExposure(st);
    g.setC(G.GI3, st.giTint, est);
    // darker looks hold characters to a lower level
    const cl = debug.nolimits ? 0 : st.charLimit * clamp(Math.sqrt(st.key / 0.1), 0.65, 1.4);
    charLimits.light = cl > 0 ? TUNE.charLightLimit * cl : 0; charLimits.specular = cl > 0 ? TUNE.charSpecularLimit * cl : 0; charLimits.radius = cl > 0 ? TUNE.charLightRadius : 0;
    g.set(G.EXT0, est / TUNE.specularLimit, cl > 0 ? est / charLimits.specular : 0, cl > 0 ? est / charLimits.light : 0, charLimits.radius);
    const fk = TUNE.charFill && !debug.nofill ? TUNE.charFillScale : 0;
    _v.set(-0.55, 0.6, 0.58).normalize();
    g.set(G.KEY0, _v.x, _v.y, _v.z, 0.4);
    g.setC(G.KEY1, st.fillKey, Math.max(0.02, (st.key / Math.max(est, 0.05)) * Math.PI * 1.4), fk);
    const rk = debug.norim ? 0 : fk * (st.interior ? 1 : 1 + (TUNE.rimDaylight - 1) * st.daylight);
    g.setC(G.RIM, st.fillRim, 3, debug.norim ? 0 : fk);
    g.setC(G.RIM2, st.rimTint, TUNE.rimPower, rk * TUNE.rimGain);
    scene.environmentIntensity = st.envI * (probes.current?.intensity ?? 1);
    lights.dim = st.practical * pulse;
    const ev = (from && st === cur ? to : st).ev; lights.fixedExposure = !ev[0] && !ev[1];
    refl.gain = debug.norefl ? 0 : st.refl;
    vols.ambient.copy(st.ambSky).multiplyScalar(0.5);
    if (useGI && gi.vol.mean) vols.ambient.setScalar(gi.vol.mean / Math.PI * 1.2).lerp(_c2.copy(st.ambSky).multiplyScalar(gi.vol.mean / Math.PI / Math.max(lumC(st.ambSky), 1e-3)), 0.5);
    // authored atmosphere cards
    const cardK = Math.pow(1 / Math.max(est, 1), TUNE.cardCompensation);
    const mean = Math.max(S.avg || 0.1, 1e-3);
    g.set(G.EXT1, cardK, est / TUNE.cardCeiling, TUNE.beamCardGain, S.avg ? TUNE.ownEnvLevel : 0);
    g.set(G.EXT2, 1 / (mean * TUNE.hazeCardLight * 2), TUNE.hazeCardOpacity, mean, 0);
    sky.U.fogCol.value.copy(fc);
    clearC.copy(st.sky.flat || st.sky.hidden ? st.sky.horizon : st.fogCol);
    const showSky = !st.sky.hidden && !S.ownSky;
    sky.mesh.visible = showSky;
    renderer.setClearColor(clearC, 1);
  }

  // ---------------------------------------------------------------- set analysis
  function sceneBox(root, def) {
    const geo = new THREE.Box3(), b = new THREE.Box3();
    root.updateMatrixWorld(true);
    root.traverseVisible(n => {
      if (!n.isMesh || n.userData.noGI || !n.geometry) return;
      const m = [].concat(n.material)[0]; if (!m || m.isShaderMaterial || (m.transparent && !m.depthWrite)) return;
      if (n.isInstancedMesh) { if (!n.boundingBox) n.computeBoundingBox(); b.copy(n.boundingBox); } else { if (!n.geometry.boundingBox) n.geometry.computeBoundingBox(); b.copy(n.geometry.boundingBox); }
      b.applyMatrix4(n.matrixWorld);
      if (b.max.x - b.min.x > 3000 || !Number.isFinite(b.min.x)) return;
      geo.union(b);
    });
    const d = def.bounds ? new THREE.Box3(new THREE.Vector3(def.bounds[0], def.bounds[1], def.bounds[2]), new THREE.Vector3(def.bounds[3], def.bounds[4], def.bounds[5])) : null;
    return { geo, def: d };
  }
  function anchorCentre(def, box) {
    const a = Object.values(def.anchors || {});
    const c = new THREE.Vector3();
    if (def.anchors?.start) return c.fromArray(def.anchors.start);
    if (a.length) { for (const p of a) c.add(_v.fromArray(p)); return c.divideScalar(a.length); }
    box.getCenter(c); c.y = def.floor ?? box.min.y; return c;
  }
  function playBox(st) {
    const { geo, def } = S.boxes, e = S.env.giBox || S.env.gi?.box;
    if (Array.isArray(e)) return new THREE.Box3(new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[3], e[4], e[5]));
    let box = def ? def.clone() : geo.clone();
    if (box.isEmpty()) box.set(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 5, 10));
    if (!geo.isEmpty() && def) { const i = box.clone().intersect(geo.clone().expandByScalar(0.5)); if (!i.isEmpty() && i.max.y - i.min.y > 1) box = i; else if (!i.isEmpty()) { box.min.x = i.min.x; box.min.z = i.min.z; box.max.x = i.max.x; box.max.z = i.max.z; } }
    const c = anchorCentre(S.def, box), lim = st.interior ? 40 : 45;
    for (const ax of ['x', 'z']) if (box.max[ax] - box.min[ax] > lim * 2) { const m = clamp(c[ax], box.min[ax] + lim, box.max[ax] - lim); box.min[ax] = m - lim; box.max[ax] = m + lim; }
    // vertical span of the places play happens; `floor` may be a street far below a rooftop
    const ys = Object.values(S.def.anchors || {}).map(a => a[1]); if (!ys.length) ys.push(c.y);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (S.def.floor != null && S.def.floor > lo - 8) lo = Math.min(lo, S.def.floor);
    const cap = st.interior ? 30 : 40;
    if (hi - lo > cap) { lo = clamp(c.y - cap / 2, lo, hi - cap); hi = lo + cap; }
    S.floor = S.def.floor != null && S.def.floor > lo - 8 ? S.def.floor : lo;
    box.min.y = Math.max(Math.min(box.min.y, lo), lo - (st.interior ? 1 : 4));
    box.max.y = Math.min(Math.max(box.max.y, hi + 3), hi + (st.interior ? 16 : 14));
    if (box.max.y - box.min.y < 2.5) box.max.y = box.min.y + 3;
    return box;
  }

  function placeAutoLights(st) {
    for (const l of [...lights.list]) if (l.auto) l.remove();
    const A = st.raw.autoLight || {}; if (!(A.intensity > 0)) return;
    const box = S.box, size = box.getSize(new THREE.Vector3()), c = anchorCentre(S.def, box);
    const fl = S.floor ?? c.y;
    let sp = A.spacing || 6;
    const maxN = R.q.detail === 0 ? 4 : st.interior ? 16 : 10;
    while (Math.ceil(size.x / sp) * Math.ceil(size.z / sp) > maxN * 1.5 && sp < 60) sp *= 1.2;
    const nx = Math.max(1, Math.round(size.x / sp)), nzc = Math.max(1, Math.round(size.z / sp));
    const pts = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nzc; j++) pts.push([box.min.x + ((i + 0.5) / nx) * size.x, box.min.z + ((j + 0.5) / nzc) * size.z]);
    pts.sort((a, b) => Math.hypot(a[0] - c.x, a[1] - c.z) - Math.hypot(b[0] - c.x, b[1] - c.z));
    const V = gi.V;
    let n = 0;
    for (const [x, z] of pts) {
      if (n >= maxN) break;
      let y = fl + (st.interior ? Math.min(2.7, Math.max(1.8, box.max.y - fl - 0.4)) : 5);
      if (V) {
        const id = V.at(x, fl + 1.2, z); if (id >= 0 && V.occ[id]) continue;
        if (st.interior && V.trace(x, fl + 1.2, z, 0, 1, 0, 12) >= 0) y = Math.max(fl + 1.8, Math.min(fl + 1.2 + V.tHit - 0.45, fl + 5));
      }
      const hgt = y - fl, k = A.intensity * (hgt * hgt) * 1.5 * clamp(sp / 5, 0.7, 2.5);
      lights.add({ type: 'point', pos: [x, y, z], color: A.color, intensity: k, range: Math.max(8, sp * 1.9), radius: 0.3, auto: true, volumetric: 0.3, specular: 0.6, flicker: st.pulse ? 'pulse' : null });
      n++;
    }
  }

  function giLights() {
    const out = [];
    for (const l of lights.list) {
      if (!l.visible || l.intensity <= 0 || l.only === 'chars' || l.bounce <= 0 || l.temp || !inScene(l)) continue;
      lights.eval(l, 0);
      const k = l.intensity * l.bounce * (l.noDim ? 1 : lights.dim) * (l.flicker && /strobe|police|beacon|alarm/.test(l.flicker) ? 0.5 : 1), spot = l.kind === 'spot';
      out.push({ p: l.wpos.toArray(), c: [l.color.r * k, l.color.g * k, l.color.b * k], r: l.distance, decay: l.decay, eq: l.equiv, d: l.wdir.toArray(), co: spot ? Math.cos(l.angle) : -2, ci: spot ? Math.cos(l.angle * (1 - l.penumbra)) : -1 });
    }
    // native three.js lights placed by set authors
    S.root?.traverseVisible(l => {
      if (!(l.isPointLight || l.isSpotLight) || l.intensity <= 0 || l.__mxAdopted) return;
      const p = l.getWorldPosition(new THREE.Vector3()), r = l.distance || 30;
      // approximate other decay exponents at a third of the range
      const dref = Math.max(1, r / 3), k = l.intensity * Math.pow(dref, 2 - (l.decay ?? 2));
      const d = l.isSpotLight ? l.target.getWorldPosition(new THREE.Vector3()).sub(p).normalize().toArray() : [0, -1, 0];
      out.push({ p: p.toArray(), c: [l.color.r * k, l.color.g * k, l.color.b * k], r, d, co: l.isSpotLight ? Math.cos(l.angle) : -2, ci: l.isSpotLight ? Math.cos(l.angle * (1 - l.penumbra)) : -1 });
    });
    return out;
  }
  function inScene(n) { for (let p = n; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; }

  function solveGI(st) {
    lights.dim = st.practical;
    const L = giLights();
    const baked = S.giFile || st.gi <= 0 || debug.nogi || !BK.solve ? null : bk('solve', { root: S.root, def: S.def, variant: S.variant, env: S.env, st, lights: L, box: S.box, look: R.lookId, sig: lightSig(st) });
    if (S.giFile && st.gi > 0) gi.upload(S.giFile);
    else if (baked?.sh) { if (gi.vol !== baked) gi.upload(baked); }
    else if (gi.V && st.gi > 0 && !debug.nogi) {
      const sun = st.sunI > 0 ? { d: st.sunDir.toArray(), c: [st.sunCol.r * st.sunI, st.sunCol.g * st.sunI, st.sunCol.b * st.sunI] } : null;
      // outdoors the look's ambient sets the overall level and the sky its colour
      const up = sky.plain(0, 1, 0), hz = sky.plain(1, 0.1, 0);
      const skyE = Math.PI * (0.2126 * (up[0] + hz[0]) + 0.7152 * (up[1] + hz[1]) + 0.0722 * (up[2] + hz[2])) * 0.5;
      const ambE = lumC(st.ambSky);
      let k = st.interior ? (st.raw.skyLight ?? 1) * (skyE > 0 ? Math.min(1.5, (ambE * 2.5) / skyE + 0.2) : 0) : skyE > 1e-6 ? ambE / skyE : 0;
      const gnd = st.ambGround, ch = R.q.hdri > 0 ? st.hdri : null, fit = ch && sky.photo?.at ? sky.photo : null;
      const flat = skyE <= 1e-6 || st.sky.hidden || (S.ownSky && !st.interior && !fit);
      const gain = fit && ch.sky === ch.id ? ch.intensity : 1;
      if (fit && !flat) {
        // the panorama brings the same total light the procedural sky did
        const E = fn => { const e = envSH((x, y, z, o) => { if (y < 0) { o[0] = o[1] = o[2] = 0; return o; } return fn(x, y, z, o); }); return 0.2126 * (e[0] + e[2]) + 0.7152 * (e[4] + e[6]) + 0.0722 * (e[8] + e[10]); };
        const was = E(sky.plain), now = E(fit.at);
        if (now > 1e-8 && was > 1e-8) k *= was / now;
      }
      const keepHue = fit ? (S.ownSky ? 0.75 : 0.5) : 0.5;
      const skyFn = (x, y, z, out) => {
        if (flat) { const c = y > 0 ? st.ambSky : gnd, s = st.interior ? 0.3 : 1; out[0] = (c.r * s) / Math.PI; out[1] = (c.g * s) / Math.PI; out[2] = (c.b * s) / Math.PI; return out; }
        if (fit) fit.at(x, y, z, out); else sky.plain(x, y, z, out);
        if (y < 0 && !st.interior) { out[0] = gnd.r / Math.PI; out[1] = gnd.g / Math.PI; out[2] = gnd.b / Math.PI; return out; }
        if (fit && y < 0) { sky.plain(x, y, z, out); }
        out[0] *= k; out[1] *= k; out[2] *= k;
        // keep half of the authored ambient hue
        if (!st.interior) { const l = (0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2]) / Math.max(ambE, 1e-5); out[0] += (st.ambSky.r * l - out[0]) * keepHue; out[1] += (st.ambSky.g * l - out[1]) * keepHue; out[2] += (st.ambSky.b * l - out[2]) * keepHue; }
        if (gain !== 1) { out[0] *= gain; out[1] *= gain; out[2] *= gain; }
        return out;
      };
      if (fit && S.ownSky && !st.interior) {
        // sets with a sky of their own were lit by flat ambient; hold that level
        const e = envSH((x, y, z, o) => { if (y < 0) { o[0] = o[1] = o[2] = 0; return o; } return skyFn(x, y, z, o); });
        const now = (0.2126 * e[0] + 0.7152 * e[4] + 0.0722 * e[8]) / Math.max(gain, 1e-6);
        if (now > 1e-8) k *= (ambE * 0.5) / now;
      }
      const q = R.q.detail;
      gi.solve(L, sun, skyFn, {
        rays: q >= 3 ? 64 : q >= 2 ? 48 : 32, bounces: q >= 2 ? 2 : 1, bounce: st.bounce * (st.interior ? 1.3 : 1), maxT: st.interior ? 30 : 60,
        // one gather alone carries no bounced sky
        skyBounce: fit && q < 2 && !st.interior ? TUNE.hdriSkyBounce : 0,
        lend: ch && st.interior ? ch.shape : null, lendK: TUNE.hdriLend,
      });
    } else if (gi.vol) { gi.tex?.dispose(); gi.tex = null; gi.vol = null; }
    // exposure estimate, used where GPU metering is off and to scale view-dependent effects
    let E = lumC(st.ambSky) * (gi.vol ? st.ambFill : 1) + (gi.vol ? gi.vol.mean * st.gi : 0);
    E += lumC(st.sunCol) * st.sunI * Math.max(0.2, st.sunDir.y) * (st.interior ? 0.1 : 0.4);
    // irradiance at a typical distance, which grows with the light's reach
    let lamps = 0;
    if (L.length) { for (const l of L) { const d = clamp(l.r / 3, 2, 60); lamps += (0.2126 * l.c[0] + 0.7152 * l.c[1] + 0.0722 * l.c[2]) / Math.pow(d, l.decay ?? 2); } lamps *= (st.interior ? 0.8 : 0.3) / L.length; E += lamps; }
    // the minimal tier draws two lights per spot; a share of the rest arrives as ambient
    S.liteAmb = Math.min(lamps, 2) * 0.5;
    if (S.baked > 0.3 && !gi.vol) E = Math.max(E, 1.2 * st.lightmap);
    // calibrated against metered frames of real sets
    const avg = Math.max(1e-3, (E * (gi.vol ? 0.12 : 0.16)) / Math.PI + (!st.interior ? lumC(st.sky.horizon) * 0.04 : 0));
    S.guess = avg; S.avg = avg; S.measured = 0;
    settle(st);
  }
  // The set's steady exposure: what auto exposure settles on for the set as a whole.
  function settle(st) {
    if (!S.avg) return;
    S.est = TUNE.autoExposure && !debug.noexp ? Math.pow(2, autoEv(S.avg, st.key, st.adapt, st.ev)) : 1;
  }
  function publishExposure(st) {
    const base = Math.pow(2, st.exposure);
    const live = (post.metered || S.est) * base, steady = S.est * base;
    R.exposure = fxLight.sceneExposure = globals.U.mxExposure.value = live;
    R.steadyExposure = fxLight.steadyExposure = steady; R.lowered = post.lowered || 0;
    fxLight.key = st.key;
    return live;
  }
  // Fog scatters the light that is actually around. Outdoors that is far less than open sky
  // inside a street canyon, so its level is held near what the set is exposed for.
  const fogNow = new THREE.Color();
  function fitFog(st) {
    fogNow.copy(st.fogCol);
    if (!(st.fogFit > 0) || !S.avg) return fogNow;
    const cap = fogCap(st.key, S.est, st.interior), l = lumC(fogNow);
    if (l > cap) fogNow.multiplyScalar(1 + (cap / l - 1) * st.fogFit);
    // a look's own indoor haze takes the level of the light in the room
    if (st.fogGlow > 0 && l > 1e-6) {
      const now = lumC(fogNow), want = ((st.key * TUNE.fogGlowInside) / Math.max(S.est, 0.05)) * Math.max(st.dim, 0.3);
      fogNow.multiplyScalar(1 + (clamp(want / now, 0.5, 12) - 1) * st.fogGlow * st.fogFit);
    }
    return fogNow;
  }

  const flatWhite = st => st.sky.flat && !st.interior && lumC(st.sky.horizon) > 1;
  function autoProbes(st) {
    if (probes.list.length || S.env.probes === false || st.raw.probe === false) return;
    const box = S.box, c = anchorCentre(S.def, box);
    const p = new THREE.Vector3(clamp(c.x, box.min.x, box.max.x), c.y + 1.6, clamp(c.z, box.min.z, box.max.z));
    if (st.interior) {
      const mid = box.getCenter(new THREE.Vector3()); mid.y = p.y;
      const V = gi.V; let pb = box.clone();
      if (V) {
        const free = q => { const i = V.at(q.x, q.y, q.z); return i < 0 || !V.occ[i]; };
        if (free(mid) && (!V.occ[V.at(mid.x, mid.y, mid.z)])) { const d = mid.clone().sub(p), l = d.length(); if (l < 0.1 || V.trace(p.x, p.y, p.z, d.x / l, d.y / l, d.z / l, l) < 0) p.copy(mid); }
        // fit the projection box to the surrounding walls
        // farthest of a few parallel rays, so a pillar does not shrink the room
        const hit = (x, y, z, dflt) => {
          let best = -1;
          for (const o of y ? [[0, 0, 0], [1.5, 0, 0], [-1.5, 0, 0], [0, 0, 1.5], [0, 0, -1.5]] : [[0, 0, 0], [z * 2, 0, x * 2], [-z * 2, 0, -x * 2], [0, 1.2, 0], [z * 4, 0.5, x * 4], [-z * 4, 0.5, -x * 4]]) {
            const ox = p.x + o[0], oy = p.y + o[1], oz = p.z + o[2], id = V.at(ox, oy, oz); if (id >= 0 && V.occ[id]) continue;
            if (V.trace(ox, oy, oz, x, y, z, 40) >= 0) best = Math.max(best, V.tHit + V.cell * 0.5); else if (!o[0] && !o[1] && !o[2]) return dflt;
          }
          return best > 0 ? best : dflt;
        };
        const fb = new THREE.Box3(new THREE.Vector3(p.x - hit(-1, 0, 0, p.x - box.min.x), p.y - hit(0, -1, 0, 1.6), p.z - hit(0, 0, -1, p.z - box.min.z)), new THREE.Vector3(p.x + hit(1, 0, 0, box.max.x - p.x), p.y + hit(0, 1, 0, Math.max(1.5, box.max.y - p.y)), p.z + hit(0, 0, 1, box.max.z - p.z)));
        const s = fb.getSize(new THREE.Vector3()); if (s.x > 2 && s.y > 1.5 && s.z > 2) pb = fb;
      } else pb.min.y = Math.max(pb.min.y, S.def.floor ?? pb.min.y);
      probes.add({ pos: p.toArray(), box: pb, auto: true });
    } else probes.add({ pos: p.toArray(), auto: true, normalize: gi.vol ? 0.5 : 0 });
  }
  function captureProbes(st) {
    if (!probes.list.length || !R.q.env || lost) return;
    const max = R.q.probes;
    probes.list.slice(0, max).forEach(p => {
      const e = gi.sample(p.pos.toArray());
      let m = e ? ((0.2126 * e[0] + 0.7152 * e[1] + 0.0722 * e[2]) * st.gi + lumC(st.ambSky) * st.ambFill) / Math.PI : lumC(st.ambSky) / Math.PI;
      if (!st.interior) m += (lumC(st.sunCol) * st.sunI * 0.5 * 0.5) / Math.PI;
      else if (!e) m = probes.mean;
      if (S.baked > 0.3 && !e) { m = 0.3 * st.lightmap; p.normalize ??= 0.3; }
      p.mean = p.fixedMean ?? Math.max(2e-3, m);
      if (!e && p.normalize === undefined) p.normalize = 0.3;
      probes.capture(p);
    });
    probes.select(probes.list[0]);
    // the capture is a better guide to the set's brightness than any estimate from its lights
    let sum = 0, n = 0;
    for (const p of probes.list) if (p.measured > 0) { sum += Math.log2(p.measured); n++; }
    if (n && !debug.nomeasure) { S.measured = S.avg = Math.pow(2, sum / n); settle(st); }
  }
  R.captureScope = fn => {
    const hidden = [];
    for (const c of scene.children) if (c !== rig && c !== S.root && c.visible) { c.visible = false; hidden.push(c); }
    const t = globals.get(G.TIME), code = t[3]; t[3] = 0;
    const m2 = globals.get(G.MISC2), ssr = m2[0]; m2[0] = 0; refl.disable();
    const camSave = camera.position.clone(), qSave = camera.quaternion.clone();
    const pc = probes.capturing, figs = shadows.figures; shadows.figures = null;
    if (pc) { camera.position.copy(pc); camera.updateMatrixWorld(); }
    const s0 = globals.get(G.SHOT0), shotK = s0[3]; s0[3] = 0;
    lights.snap = true; lights.shareTrim = S.env.shareTrim !== false; lights.update(camera, 0, 0, shadows.assign(lights, camera, 0), true);
    shadows.update(camera, true);
    const disc = sky.U.sk.value.y; sky.U.sk.value.y = Math.min(disc, 2);
    try { fn(); } finally {
      sky.U.sk.value.y = disc; shadows.figures = figs;
      for (const c of hidden) c.visible = true;
      t[3] = code; m2[0] = ssr; s0[3] = shotK; camera.position.copy(camSave); camera.quaternion.copy(qSave); camera.updateMatrixWorld();
      lights.snap = true; forceCut = true;
    }
  };

  function autoReflectors(st) {
    if (!R.q.refl || S.env.reflections === false || refl.list.length) return;
    const planes = new Map(); let mirrors = 0;
    S.root.traverseVisible(n => {
      if (!n.isMesh || n.isInstancedMesh || n.isSkinnedMesh) return;
      const cfg = [].concat(n.material)[0]?.userData?.mx; if (!cfg) return;
      if (cfg.kind === 'mirror') { if (mirrors++ < 4) refl.add(n, { auto: true, hide: true, priority: 0.5, distort: 0, tolerance: 0.05 }); return; }
      const wetK = Math.max(cfg.wet, st.wet * cfg.wettable);
      const k = Math.max(cfg.refl, wetK > 0.5 ? wetK : 0); if (k <= 0) return;
      const pl = meshPlane(n, UP); if (!pl || pl.area < 4) return;
      const key = Math.round(pl.p.y * 10);
      const e = planes.get(key);
      if (e) { e.area += pl.area; e.box.union(pl.box); e.k = Math.max(e.k, k); } else planes.set(key, { ...pl, k, mesh: n });
    });
    [...planes.values()].sort((a, b) => b.area - a.area).slice(0, 3).forEach(p => { if (p.area >= 12) refl.add(p.mesh, { auto: true, plane: p, strength: Math.min(1, p.k * 1.1), hide: false }); });
    if (!planes.size && S.env.reflections === true && S.def.floor !== null) refl.add({ y: S.def.floor || 0, auto: true });
  }
  R.makeReflective = (obj, p = {}) => {
    obj.traverse(n => {
      if (!n.isMesh) return;
      const m = [].concat(n.material)[0]; if (!m) return;
      const cfg = m.userData?.mx;
      if (p.mirror || (!cfg && p.keep !== true && (m.isMeshBasicMaterial || p.mirror !== false && m.metalness === 0 && m.roughness > 0.5 && !m.map))) n.material = lib.material('mirror', p.color ? { color: p.color, double: m.side === THREE.DoubleSide } : { double: m.side === THREE.DoubleSide });
      else if (cfg && !cfg.glossy) { const c = lib.clone(m); c.userData.mx.glossy = true; n.material = c; }
    });
  };

  // A sun whose shadows are switched off needs no shadow maps, unless haze is marched through them.
  const castsSun = st => (st.sunI > 0 || (st.lightning > 0 && !st.interior)) && (st.sunShadow > 0 || (st.volD > 0 && st.volSun > 0));
  function configureRig() { shadows.configure(S.rigCfg || { sun: false, cascades: 3, spots: 0 }); }

  // Draw the scene for a probe face or a reflection. Software rasterisers compile a separate
  // variant per framebuffer layout, so there these views borrow a corner of the main target.
  R.auxRender = (cam, dst, face = 0) => {
    const t = post.target;
    if (!R.software || !t || !t.samples || debug.noaux) { renderer.setRenderTarget(dst, face); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); return; }
    const W = Math.min(dst.width, t.width), H = Math.min(dst.height, t.height);
    t.viewport.set(0, 0, W, H); t.scissor.set(0, 0, W, H); t.scissorTest = true;
    try { renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, cam); }
    finally { t.viewport.set(0, 0, t.width, t.height); t.scissor.set(0, 0, t.width, t.height); t.scissorTest = false; }
    renderer.setRenderTarget(dst, face);
    const gl = renderer.getContext(), sp = renderer.properties.get(t), dp = renderer.properties.get(dst);
    const to = dst.isWebGLCubeRenderTarget ? dp.__webglFramebuffer[face] : dp.__webglFramebuffer;
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, sp.__webglFramebuffer);
    renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    renderer.state.setScissorTest(false);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, dst.width, dst.height, gl.COLOR_BUFFER_BIT, W === dst.width && H === dst.height ? gl.NEAREST : gl.LINEAR);
    if (dst.texture.generateMipmaps) { renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(dst.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); }
    renderer.setRenderTarget(null);
  };

  // ---------------------------------------------------------------- lifecycle
  function adoptPending() {
    for (const { root, info } of S.adopt) {
      if (!inScene(root)) continue;
      root.updateMatrixWorld(true);
      const M = root.matrixWorld, P = a => (a ? new THREE.Vector3().fromArray(a).applyMatrix4(M).toArray() : a), D = a => (a ? new THREE.Vector3().fromArray(a).transformDirection(M).toArray() : a);
      const xf = d => ({ ...d, pos: P(d.pos), target: P(d.target), to: P(d.to), dir: D(d.dir) });
      for (const d of info.lights) R.addLight({ baked: info.baked > 0, ...xf(d) });
      for (const d of info.volumes) R.addVolume(xf(d));
      for (const d of info.probes) { const x = xf(d); if (d.box) { const b = new THREE.Box3(new THREE.Vector3(...d.box.slice(0, 3)), new THREE.Vector3(...d.box.slice(3))).applyMatrix4(M); x.box = b; } R.addProbe(x); }
      for (const [n, r] of info.refl || []) R.addReflector(n, typeof r === 'number' && r !== 1 ? { strength: r } : {});
    }
    S.adopt.length = 0;
  }
  R._adopt = (root, info) => { S.adopt.push({ root, info }); if (!S.building) queueMicrotask(adoptPending); };
  R._baked = (root, frac, sun) => { S.baked = Math.max(S.baked, frac); S.lmSun ||= sun; };
  R._giFile = buf => { S.giFile = decodeGI(buf); };

  // Free GPU copies of a finished set's geometry. three.js uploads them again if reused.
  function freeGeometry(root) { root?.traverse(n => { if (n.geometry && !n.userData.keepGpu) { n.geometry.dispose(); if (n.isInstancedMesh) n.dispose(); } }); }
  let epoch = 0;
  const shared = new Set(); for (const k in globals.U) if (globals.U[k].value?.isTexture) shared.add(globals.U[k].value);
  const setTex = new SetTextures(t => shared.has(t) || lib.owns(t) || loadModel.owns(t));
  function releaseLive() {
    if (!S.idle) { ext('leave', S.root); ext('drop', S.root); freeGeometry(S.root); setTex.note(S.root, epoch); }
    lights.clear(); refl.clear(); vols.clear(); probes.clear(); gi.clear(); contact.clear(); shot.clear(); velocity.clear();
    for (const f of S.owned) try { f(); } catch (e) { console.warn(e); }
    S.owned = []; S.hooks = [];
  }

  function beginSet(def = {}, variant = '') {
    if (!S.idle) releaseLive();
    S = newSet(def, variant); R.env = def.env || {}; lib.next();
    lookKey = ''; lights.seedN = 1; vols.n = 0; clock = 0; sky.t = 0; bolt.reset(hashStr(String(def.id) + variant)); limiter.reset();
    camera.near = S.env.near ?? 0.05; camera.far = S.env.far ?? 2000; camera.updateProjectionMatrix();
    setLook(def.look || 'neutral', {}, 0);
    lookKey = ''; // the caller sets the real look next
  }

  async function endSet(def, root) {
    const t0 = performance.now(), me = S;
    S.def = def || S.def; S.root = root || new THREE.Group();
    lib.touch(S.root); // materials cached elsewhere may have lost their maps
    if (lib.pending) await lib.settle();
    if (me !== S) return;
    lib.fit(liveRoots());
    if (lib.pending) { await lib.settle(); if (me !== S) return; }
    if (X.prepare) { try { await X.prepare(S.root, S.def, S.variant); } catch (e) { console.warn('relief: prepare', e); } if (me !== S) return; lib.touch(S.root); if (lib.pending) { await lib.settle(); if (me !== S) return; } }
    adoptPending();
    for (const d of S.env.lights || []) R.addLight(d);
    for (const d of S.env.volumes || []) R.addVolume(d);
    for (const d of [].concat(S.env.probes || [])) if (d && typeof d === 'object') R.addProbe(d);
    for (const d of [].concat(S.env.reflectors || [])) R.addReflector(d);
    if (BK.prepare) { try { await BK.prepare(S.root, S.def, S.variant, S.env); } catch (e) { console.warn('bake: prepare', e); } if (me !== S) return; }
    if (typeof S.env.gi === 'string') { try { S.giFile = decodeGI(await loadModel.grid(S.env.gi)); } catch (e) { console.warn('gfx: probe grid missing', S.env.gi); } }

    if (to.hdri && !hdri.ready(to.hdri)) { await hdri.prepare(to.hdri); if (me !== S) return; }
    const st = to;
    S.boxes = sceneBox(S.root, S.def); S.box = playBox(st);
    let foreign = 0, meshes = 0;
    S.root.traverse(n => {
      if (n.isLight && (n.isPointLight || n.isSpotLight || n.isRectAreaLight || n.isDirectionalLight)) { if (n.intensity > 0 || !lights.adopt(n)) { foreign++; lights.adopt(n); } }
      if (n.isMesh) {
        meshes++;
        const cfg = [].concat(n.material)[0]?.userData?.mx;
        if (cfg?.noShadow) n.castShadow = false;
        if (st.interior && st.sunI > 0 && n.castShadow) { const m = [].concat(n.material)[0]; if (m && cfg && m.shadowSide == null) m.shadowSide = THREE.DoubleSide; }
      }
    });
    S.foreign = foreign; S.meshes = meshes;
    S.ownSky = false;
    S.root.traverse(n => {
      const m = n.isMesh && !Array.isArray(n.material) ? n.material : null;
      if (m && (n.userData.sky || (m.side === THREE.BackSide && m.depthWrite === false && !m.transparent && (n.renderOrder < 0 || !n.frustumCulled)))) { S.ownSky = true; n.userData.noGI = true; }
    });
    // narrow cones are too thin for the global march; give them their own
    if (st.volD > 0 && R.q.vol > 0) {
      let n = 0;
      for (const l of lights.list) if (l.kind === 'spot' && !l.beam && !l.native && l.angle < 0.45 && l.volumetric > 0 && (!l.castShadow || l.baked || !R.q.spotShadows) && n < 16) { n++; attachBeam(l, { intensity: Math.min(l.volumetric, 2) * st.volL * clamp(st.volD / 0.03, 0.3, 1.5) }); }
    }
    const spots = lights.list.filter(l => l.castShadow && !l.baked && (l.kind === 'spot' || l.castShadow === 'down')).length;
    const size = S.box.getSize(new THREE.Vector3());
    S.rigCfg = { sun: castsSun(st) || !!S.env.sunRig, cascades: S.env.cascades ?? 3, spots: Math.max(spots, S.env.spotShadows || 0), fixed: st.interior && Math.max(size.x, size.z) < 70, bounds: S.box, range: S.env.shadowRange ?? clamp(Math.max(size.x, size.z) * 0.8, 30, 120) };
    configureRig();
    applyStatic(st); if (st.hdri) genEnv(st); pushGlobals(st, 0);

    const wantGI = R.q.gi > 0 && st.gi > 0 && S.env.gi !== false && !S.giFile && meshes > 0 && !debug.nogi && !S.env.void;
    if (wantGI) { if (!capture) await tick(); if (me !== S) return; gi.prepare(S.root, S.box, Math.round(R.q.gi * (S.env.gi?.density ?? 1))); if (!gi.filled) gi.V = null; }
    const authored = lights.list.some(l => !l.persist) || foreign > 0 || S.baked > 0.2;
    const A = st.raw.autoLight || {};
    S.autoLit = !S.env.void && A.intensity > 0 && (A.force || (!authored && (st.interior || st.sunI < 0.6) && meshes > 0));
    if (S.autoLit) placeAutoLights(st);
    if (wantGI && !capture) await tick();
    if (me !== S) return;
    solveGI(st); S.solved = lightSig(st);
    bk('solved', S.root, S.def);
    pushGlobals(st, 0);
    hook.pre(S.root);
    if (R.q.env && meshes > 0 && !flatWhite(st)) { autoProbes(st); captureProbes(st); }
    autoReflectors(st);
    contact.prepare(S.env.void ? null : S.root); S.props = contact.props;
    S.building = false;
    // warm programs
    if (R.q.detail > 0 && !debug.nowarm && !lost) {
      try {
        const c = anchorCentre(S.def, S.box), save = camera.position.clone();
        camera.position.set(c.x, c.y + 1.7, c.z); camera.updateMatrixWorld();
        renderer.setRenderTarget(post.target);
        const p = renderer.extensions.has('KHR_parallel_shader_compile') ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), null);
        renderer.setRenderTarget(null); camera.position.copy(save); camera.updateMatrixWorld();
        await Promise.race([p, new Promise(r => setTimeout(r, 8000))]);
      } catch (e) { renderer.setRenderTarget(null); console.warn('gfx: warm-up failed', e); }
    }
    enterLive();
    stats.loadMs = Math.round(performance.now() - t0);
  }
  function enterLive() { if (!S.idle) ext('enter', S.root, S.def); post.resnap(); if (to) publishExposure(to); post.histValid = false; forceCut = true; lights.snap = true; gov.reset(); lastNow = 0; }
  function idle() { S = newSet(); S.building = false; S.idle = true; lookKey = ''; R.env = {}; }

  function clearSet() { releaseLive(); idle(); lastFrame = null; }

  // Keep a built set's lighting alive off screen so returning to it is instant.
  function stashSet(root) {
    if (S.idle || S.building || (root && S.root && root !== S.root)) { if (!S.idle) clearSet(); return null; }
    const tok = { id: S.def.id, S, lights: lights.stash(), refl: refl.stash(), vols: vols.stash(), gi: gi.stash(), probes: probes.stash(), clock, skyT: sky.t, look: { id: R.lookId, over: R.lookOver, key: lookKey, st: to } };
    // lights the caller parented straight to the scene travel with the stash
    tok.loose = tok.lights.filter(l => l.parent === scene); for (const l of tok.loose) { scene.remove(l); if (l.target.parent === scene) { scene.remove(l.target); l.looseT = true; } }
    ext('leave', S.root); contact.clear(); shot.clear(); stashes.add(tok); idle();
    return tok;
  }
  async function unstashSet(tok, def, root) {
    if (!tok || !stashes.has(tok)) { beginSet(def || {}, ''); await endSet(def, root); return; }
    if (!S.idle) releaseLive();
    stashes.delete(tok);
    S = tok.S; if (def) S.def = def; if (root) S.root = root; R.env = S.def.env || {};
    camera.near = S.env.near ?? 0.05; camera.far = S.env.far ?? 2000; camera.updateProjectionMatrix();
    for (const l of tok.loose) if (!l.dead) { scene.add(l); if (l.looseT) scene.add(l.target); }
    lights.unstash(tok.lights); refl.unstash(tok.refl); vols.unstash(tok.vols); gi.unstash(tok.gi); probes.unstash(tok.probes);
    contact.clear(); contact.props = S.props || [];
    clock = tok.clock; sky.t = tok.skyT; bolt.reset(hashStr(String(S.def.id) + S.variant)); limiter.reset();
    cur = to = tok.look.st; from = null; blendDur = 0; lookKey = tok.look.key; R.lookId = tok.look.id; R.lookOver = tok.look.over; R.look = cur.raw;
    post.setGrade(cur.raw.grade, true);
    configureRig(); applyStatic(cur); pushGlobals(cur, 0);
    lib.next(); lib.touch(S.root); if (lib.pending) await lib.settle();
    if (cur.hdri && !hdri.ready(cur.hdri)) { await hdri.prepare(cur.hdri); applyStatic(cur); }
    if (S.tier !== R.tier || (!probes.rt && R.q.env)) { S.tier = R.tier; refreshForTier(); }
    hook.pre(S.root);
    enterLive();
  }
  function dropSet(tok) {
    if (!tok || !stashes.has(tok)) return;
    stashes.delete(tok);
    ext('drop', tok.S.root); freeGeometry(tok.S.root); setTex.note(tok.S.root, epoch);
    for (const l of tok.lights) l.remove();
    for (const v of tok.vols) v.remove();
    gi.drop(tok.gi);
    if (tok.probes.rt && scene.environment === tok.probes.rt.texture) { scene.environment = null; probes.rt = null; }
    probes.drop(tok.probes);
    for (const f of tok.S.owned) try { f(); } catch (e) { console.warn(e); }
    tok.S = null; tok.lights = tok.loose = tok.vols = tok.refl = []; tok.gi = tok.probes = tok.look = null;
  }

  const liveRoots = () => [scene, ...[...stashes].map(t => t.S.root)];
  // Between chapters. Frees what the last `keep` chapters did not use; anything still in the
  // scene or in a stashed set stays. Returns counts of what went.
  function trim(o = {}) {
    let keep = Math.max(0, (typeof o === 'number' ? o : o?.keep) ?? R.q.keep);
    if (S.building) keep = Math.max(keep, 1); // a set under construction holds things not yet attached
    const roots = liveRoots(), live = collect(null);
    for (const r of roots) collect(r, live);
    const out = { ...loadModel.trim(keep, live), ...lib.trim(keep, roots) };
    ext('trim', keep, roots);
    hdri.trim(keep, [to?.hdri, cur?.hdri, ...[...stashes].map(t => t.look.st.hdri)]);
    epoch++;
    out.setTextures = setTex.trim(epoch, keep, live.texs);
    try { R.assets?.trim?.(keep); } catch (e) { console.warn('gfx: asset trim failed', e); }
    if (S.idle) {
      lastFrame = null; probes.trim(); post.trim();
      shadows.configure({ sun: false }); volF.spots = [];
      if (fxBuf.rt && !fxBuf.asked) { fxBuf.rt.dispose(); fxBuf.rt = null; fxBuf.on = fxBuf.want = false; sentinel.visible = false; globals.U.mxDepth.value = null; Object.assign(fxBuf.api, { color: null, depth: null, valid: false }); }
    }
    stats.trimmed = out;
    return out;
  }
  function refreshForTier() {
    if (to.hdri && !hdri.ready(to.hdri)) {
      if (S.idle || S.building) hdri.prepare(to.hdri).then(() => { if (!disposed && !lost && cur && (S.idle || S.building)) { applyStatic(cur); genEnv(to); } });
      else wantPhoto(to);
    }
    if (S.idle || S.building) { genEnv(to); return; }
    configureRig(); applyStatic(to); pushGlobals(to, 0);
    if (R.q.gi > 0 && !gi.V && !S.giFile && to.gi > 0 && S.env.gi !== false && S.meshes && !S.env.void) { gi.prepare(S.root, S.box, R.q.gi); if (!gi.filled) gi.V = null; solveGI(to); }
    pushGlobals(to, 0);
    genEnv(to);
    if (R.q.env && S.meshes && !flatWhite(to)) { autoProbes(to); captureProbes(to); }
    for (const r of [...refl.list]) if (r.o.auto) r.remove();
    autoReflectors(to);
    contact.prepare(S.env.void ? null : S.root); S.props = contact.props;
    enterLive();
  }

  // ---------------------------------------------------------------- fx buffers
  // Copies of scene colour and depth for refraction and soft particles. Asking during the main
  // pass (from an onBeforeRender) copies what has been drawn so far, once per frame. Asking
  // outside it arms a copy taken after opaque geometry on following frames.
  const fxBuf = { on: false, rt: null, frame: -1, inMain: false, n: 0, api: { color: null, depth: null, near: 0.05, far: 2000, width: 1, height: 1, texel: [1, 1], valid: false } };
  const sentinel = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ transparent: true, colorWrite: false, depthWrite: false, depthTest: false }));
  sentinel.frustumCulled = false; sentinel.renderOrder = -1e9; sentinel.name = 'mx:grab'; sentinel.visible = false; sentinel.material.userData.noMx = true;
  rig.add(sentinel);
  function sizeFx() {
    fxBuf.rt?.dispose();
    const W = post.w, H = post.h, d = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter;
    fxBuf.rt = new THREE.WebGLRenderTarget(W, H, { type: post.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthTexture: d, depthBuffer: true });
    if (!post.hdr) fxBuf.rt.texture.colorSpace = THREE.SRGBColorSpace;
    renderer.initRenderTarget(fxBuf.rt); fxBuf.checked = false;
    globals.U.mxDepth.value = d;
    Object.assign(fxBuf.api, { color: fxBuf.rt.texture, depth: d, width: W, height: H, texel: [1 / W, 1 / H], valid: false });
  }
  function grabFx() {
    const src = renderer.getRenderTarget();
    if (!fxBuf.inMain || src !== post.target || fxBuf.frame === fxBuf.n || fxBuf.broken) return;
    if (!fxBuf.rt) { fxBuf.want = true; return; }
    const gl = renderer.getContext(), sp = renderer.properties.get(src), dp = renderer.properties.get(fxBuf.rt);
    const from = sp.__webglMultisampledFramebuffer || sp.__webglFramebuffer, dst = dp.__webglFramebuffer;
    if (!from || !dst) return;
    if (!fxBuf.checked) for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i++);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst);
    gl.blitFramebuffer(0, 0, src.width, src.height, 0, 0, src.width, src.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    if (!fxBuf.checked) {
      fxBuf.checked = true;
      // a driver that refuses the copy gets effects without scene buffers
      if (gl.getError() !== gl.NO_ERROR) { fxBuf.broken = true; fxBuf.api.valid = false; sentinel.visible = false; return; }
    }
    globals.set(G.EXT3, 1 / post.w, 1 / post.h, camera.near, camera.far);
    fxBuf.frame = fxBuf.n; fxBuf.api.valid = true; fxBuf.api.near = camera.near; fxBuf.api.far = camera.far;
  }
  sentinel.onBeforeRender = grabFx;
  hook.state.wantDepth = () => { if (!fxBuf.on && R.q.detail > 0 && !fxBuf.broken) { fxBuf.on = true; sentinel.visible = true; fxBuf.want = true; } };
  hook.state.cards = !debug.nocards;
  function getSceneBuffers() {
    fxBuf.asked = true;
    if (fxBuf.inMain) { if (renderer.getRenderTarget() !== post.target) return null; grabFx(); return fxBuf.api.valid ? fxBuf.api : null; }
    if (!fxBuf.on) { fxBuf.on = true; sentinel.visible = !fxBuf.broken; if (post.w && !fxBuf.rt && !lost) sizeFx(); }
    return fxBuf.api;
  }

  // ---------------------------------------------------------------- frame
  const volF = { on: false, outside: 0, spots: [], sunC: new THREE.Color(), ambC: new THREE.Color(), tint: new THREE.Color() };
  const frameF = { vol: volF, volumes: vols, fx, clear: clearC, fadeC: [0, 0, 0], flashC: [1, 1, 1] };
  const domBars = () => !!globalThis.document?.getElementById?.('bars');
  let hasBars = null;

  function govern(rdt) {
    const now = performance.now(), el = lastNow ? (now - lastNow) / 1000 : 0; lastNow = now;
    if (el > 0) stats.ms = stats.ms ? stats.ms * 0.95 + el * 5 : el * 1000;
    if (capture || !auto || !(rdt > 0) || R.q.detail === 0 || debug.nogov) return;
    if (globalThis.document?.hidden) return;
    const r = gov.update(el, TIERS.indexOf(R.tier) > 1);
    if (r === 'scale') layout();
    else if (r === 'drop') { applyQuality(TIERS[TIERS.indexOf(R.tier) - 1]); if (device.mobile) writeCeiling(R.tier); layout(); refreshForTier(); S.tier = R.tier; if (canvas?.dataset) canvas.dataset.quality = R.tier; }
  }

  function render(f = {}) {
    if (lost || disposed) return;
    lastFrame = f;
    const dt = Math.max(0, f.dt || 0), rdt = Math.max(0, f.rdt ?? dt);
    if (!cur) setLook('neutral');
    govern(rdt);
    clock += dt; realClock = f.realTime ?? realClock + rdt;
    const cut = !!f.cut || forceCut; forceCut = false;

    if (from) {
      blendT += rdt; const u = clamp(blendT / blendDur, 0, 1), e = u * u * (3 - 2 * u);
      cur = mixState(from, to, e); post.lutMix = e; applyStatic(cur);
      if (u >= 1) { from = null; cur = to; post.lutMix = 1; post.lutA = post.lutB; }
    }
    const st = cur, p = f.post || {};
    comfortPost(p, R.settings, limiter, rdt, fx);
    const bk = bolt.update(dt, st.interior ? 0 : st.lightning, fx.flashK);
    if (bolt.t >= 0) sky.U.boltDir.value.set(Math.cos(bolt.az) * Math.cos(bolt.el), Math.sin(bolt.el), Math.sin(bolt.az) * Math.cos(bolt.el));
    sky.bolt = bk; sky.update(dt);

    camera.updateMatrixWorld();
    for (const fn of hooks) fn(renderer, scene, camera);
    for (const fn of S.hooks) fn(renderer, scene, camera);
    camera.updateMatrixWorld();

    pushGlobals(st, bk);
    probes.update(camera.position);
    const shadowed = shadows.assign(lights, camera, clock);
    try { shot.update({ lowered: Math.max(0, post.lowered || 0) * TUNE.lowKeyFace, g: f.g, figs: f.figs, focus: f.focus, rdt, cut, st, env: S.env, clock, code: Math.max(st.code, fx.code || 0), idle: !!S.idle || !!S.building }); }
    catch (e) { if (!shot.failed) { shot.failed = true; console.warn('gfx: shot light', e); } shot.clear(); }
    frameF.lowKey = lowKeyFor(f, st, rdt, cut || post.snap, Math.max(st.code, fx.code || 0));
    if (R.q.closeup) sunFace(S.idle ? null : f.figs, camera, st, Math.max(st.code, fx.code || 0)); else globals.get(G.VIEW)[3] = 0;
    if (cut) lights.snap = true;
    lights.shareTrim = S.env.shareTrim !== false; lights.easeDt = rdt;
    lights.update(camera, dt, clock, shadowed);
    shadows.update(camera, cut);
    vols.update();
    ext('frame', f, dt, rdt, cut);
    post.begin(camera, cut);

    // lighting summary for effects
    const exposure = Math.pow(2, st.exposure + fx.exposure);
    updateFxLight(st);

    renderer.info.reset();
    figures.env = S.env;
    figures.update(f.figs, f.g, camera, cut, !shadows.queued() && !(refl.list.length && R.q.refl));
    frameF.contact = S.idle || S.env.void ? null : contact.update({ figs: f.figs, g: f.g, root: S.root, camera, st, focus: f.focus, rdt, cut, strength: st.contact * TUNE.contactStrength, ground: st.grounding * TUNE.groundStrength });
    if (refl.list.length && R.q.refl) {
      const s2 = globals.get(G.MISC2), keep = s2[0]; s2[0] = 0;
      refl.render(camera); s2[0] = keep;
    } else refl.disable();
    const code = Math.max(st.code, fx.code);
    if (hasBars === null) hasBars = domBars();
    const fc = p.fadeColor;
    frameF.fadeC = Array.isArray(fc) ? fc : fc !== undefined && fc !== null ? toColor(fc).convertLinearToSRGB().toArray() : [0, 0, 0];
    frameF.letterbox = hasBars && !R.drawLetterbox ? 0 : fx.letterbox;
    frameF.code = code; frameF.codeOverlay = S.meshes ? 0.25 : 0.8;

    globals.set(G.EXT3, 1, 1, 0, 0);
    if (fxBuf.want && !fxBuf.rt) sizeFx();
    renderer.setRenderTarget(post.target);
    renderer.clear();
    fxBuf.inMain = true; fxBuf.n++;
    ext('pass', true);
    const taa = post.taa;
    post.closeup.begin({ figs: f.figs, camera, st, env: S.env, lights, shadows, shot, gi, code, scene: post.target, on: taa.on && !S.idle });
    if (taa.on) { taaInfo.frame = taa.phase; taaInfo.phase = ((taa.phase % 64) * 0.61803398875) % 1; taaInfo.scale = 1 / taa.ratio; taa.apply(camera); if (taa.still < 0) hook.state.track = velocity; }
    try { renderer.render(scene, camera); } finally { post.closeup.end(); hook.state.track = null; taa.restore(camera); ext('pass', false); figures.done(); fxBuf.inMain = false; globals.set(G.EXT3, 1, 1, 0, 0); }
    renderer.setRenderTarget(null);
    hook.retain();
    stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;

    // post inputs
    volF.on = R.q.vol > 0 && st.volD > 0 && code < 0.5;
    if (volF.on) {
      // lamps glow more in thin haze; dense haze keeps its balance
      const lampK = 1 + (lampHazeGain(st.volD) - 1) * (st.volLift ?? 1);
      Object.assign(volF, { density: st.volD, aniso: st.volA, ambient: st.volAmb * TUNE.volGain, dist: st.volDist, near: st.interior ? 3 : 8, sun: shadows.intensity > 0 ? st.volSun * (st.interior ? 0.6 : 1.0) * TUNE.volGain : 0, lights: st.volL * TUNE.volGain * lampK, noise: st.volN, height: st.volH, falloff: st.volF });
      volF.sunC.copy(shadows.color).multiplyScalar(shadows.intensity); volF.ambC.copy(st.ambSky).multiplyScalar(1 / Math.PI); volF.tint.copy(st.volTint);
      volF.outside = st.interior ? 0 : 0.6;
      volF.spots = shadows.spots.slice(0, 3).filter(s => s.src && s.drawn && s.src.volumetric > 0).map(s => ({ i: s.i - SH_SPOT0, light: s.light, src: s.src, k: s.src.volumetric, dir: new THREE.Vector3().subVectors(s.light.target.position, s.light.position).normalize() }));
    }
    vols.fogGain = 1 - code; vols.lightGain = (1 - code) * TUNE.shaftGain;
    vols.gain = vols.lightGain * Math.pow(1 / Math.max(R.exposure, 0.05), TUNE.shaftCompensation);
    frameF.flashC = Array.isArray(p.flashColor) ? p.flashColor : [1, 1, 1];
    Object.assign(frameF, {
      look: st, rdt, time: clock, realTime: realClock, cut, exposure, baseExposure: Math.pow(2, st.exposure), estExposure: S.est, liveExposure: R.exposure, key: st.key, halC: st.halC,
      focus: f.focus > 0 ? f.focus : 5, aperture: f.aperture || 0, follow: f.g?.cam?.mode === 'follow', playDof: playDof(f, st, code),
    });
    updateTrim(f, st, rdt, cut);
    frameF.hold = null;
    if (R.q.dof && f.aperture > 0.02 && f.focus > 0) {
      const hold = focusOn({ focus: f.focus, aperture: f.aperture, g: f.g, figs: f.figs, cut, rdt, camera, subject: shot.info.subject, off: (st.raw?.eyeFocus ?? S.env.eyeFocus) === false || shot.eyeFocus === false });
      frameF.focus = hold.focus; frameF.hold = hold;
    }
    post.render(camera, frameF);
    publishExposure(st);
  }
  // Cutscenes sit darker than play.
  const lowKey = { level: 0, slope: 0, max: 0, lift: 0, spare: 0 }; let cineK = 0;
  function lowKeyFor(f, st, rdt, cut, code) {
    const fit = st.fit; if (!fit?.on || debug.nolowkey || !(fit.max > 0 || fit.lift > 0 || fit.shape > 0)) return null;
    const want = cinematic(f.g);
    cineK = cut ? want : cineK + (want - cineK) * (1 - Math.exp(-rdt * TUNE.lowKeyPerSec));
    lowKeyParams(fit, cineK, st.raw || {}, lowKey);
    // in a close-up the lit face fills the frame; a modest excess there is the face itself
    lowKey.spare = TUNE.lowKeyClose * (shot.info.close || 0);
    const k = 1 - clamp(code * 2, 0, 1); lowKey.max *= k; lowKey.lift *= k;
    return lowKey;
  }
  // Grade trims from the set, a standing request and the shot.
  const trimNow = neutralTrim(); let trimStand = null, trimG, trimGen, trimSeen = false, trimTo = neutralTrim();
  function updateTrim(f, st, rdt, cut) {
    const g = f.g;
    if (trimStand !== null) { if (trimG === undefined) { trimG = g; trimGen = g?.gen; } else if ((trimG !== g || g?.gen !== trimGen) && !trimStand?.hold) trimStand = null; }
    const src = [st.raw?.gradeTrim, g?.gradeTrim, trimStand, shot.info.grade];
    if (src.some(v => v !== undefined && v !== null)) { trimTo = combineTrims(...src); trimSeen = true; } else if (trimSeen) { trimTo = neutralTrim(); trimSeen = false; }
    const fade = (src[3] || src[2] || src[1])?.fade ?? TUNE.shotFadeSec;
    easeTrim(trimNow, trimTo, cut || !(fade > 0) ? 1 : 1 - Math.exp(-rdt / fade));
    frameF.trim = trimNow; frameF.trimOn = !isNeutral(trimNow);
  }
  // Gameplay depth of field gives way while aiming and in gunfights, where distance must stay sharp.
  function playDof(f, st, code) {
    const g = f.g; if (g?.cam?.mode !== 'follow' || code > 0.5 || S.env.void) return 0;
    const p = g.player?.f; if (p && (p.aiming || p.aimHold > 0)) return 0;
    // players reach it through the motion setting until the shell offers one of its own
    const k = st.playDof * comfortOf(R.settings, R.settings.dof === undefined || R.settings.dof === null ? 'motion' : 'dof');
    return g.combat?.enc && WEAPONS[g.player?.weapon]?.kind === 'gun' ? k * 0.5 : k;
  }
  const _e1 = [0, 0, 0], _e2 = [0, 0, 0];
  function updateFxLight(st) {
    const F = fxLight, k = 1 / Math.PI, total = R.exposure;
    F.sunDir[0] = shadows.dir.x; F.sunDir[1] = shadows.dir.y; F.sunDir[2] = shadows.dir.z;
    // indoors most of the air is in shadow
    const sk = shadows.intensity * k * (st.interior ? 0.25 : 1);
    F.sunColor[0] = shadows.color.r * sk; F.sunColor[1] = shadows.color.g * sk; F.sunColor[2] = shadows.color.b * sk;
    camera.getWorldDirection(_fwd);
    const at = [camera.position.x + _fwd.x * 3, camera.position.y + _fwd.y * 3, camera.position.z + _fwd.z * 3];
    const useGI = globals.get(G.GI1)[3] > 0.5;
    if (useGI) { gi.sample(at, [0, 1, 0], _e1); gi.sample(at, [0, -1, 0], _e2); }
    // clustered lights are invisible to a scene scan, so fold their local average in
    const { loc, best, bw } = fxLamps(lights.active, at, F.lights, st.raw?.fxShare);
    const amb = globals.get(G.AMB0), gnd = globals.get(G.AMB1), floorV = 0.02 / total;
    for (let i = 0; i < 3; i++) {
      const up = useGI ? _e1[i] * st.gi + amb[i] * st.ambFill : amb[i], dn = useGI ? _e2[i] * st.gi + gnd[i] * st.ambFill : gnd[i];
      F.ambient[i] = Math.max(floorV, (up + loc[i]) * k); F.ground[i] = Math.max(floorV * 0.5, (dn + loc[i] * 0.4) * k);
    }
    if (best && shadows.intensity * (st.interior ? 0.25 : 1) < bw) {
      _v.set(best.x - at[0], best.y - at[1] + 1, best.z - at[2]).normalize();
      F.sunDir[0] = _v.x; F.sunDir[1] = _v.y; F.sunDir[2] = _v.z;
      for (let i = 0; i < 3; i++) F.sunColor[i] = Math.max(F.sunColor[i], loc[i] * k * 1.5);
    }
    F.fog[0] = fogNow.r; F.fog[1] = fogNow.g; F.fog[2] = fogNow.b; F.interior = st.interior;
    F.fogDensity = expEquivalent(st.fogD, st.fogSq > 0.5, st.interior); F.fogExp2 = st.fogSq > 0.5;
    F.fog2[0] = st.fogH; F.fog2[1] = st.fogF; F.fog2[2] = st.fogS; F.fog2[3] = st.fogMax;
    // partial compensation: effects stay punchy at night without blowing out
    F.exposure = clamp(Math.pow(1 / total, 0.6), 0.35, 2.5);
    F.lightGain = clamp(Math.pow(1 / total, 0.5), 0.5, 2);
  }
  // ---------------------------------------------------------------- context loss
  const onLost = e => {
    e.preventDefault?.(); lost = true; R.contextLost = true;
    // Usually memory pressure. The next visit starts one tier lower.
    const i = TIERS.indexOf(R.tier);
    if (auto && !capture && device.mobile && i > 1 && !globalThis.document?.hidden) writeCeiling(TIERS[i - 1]);
  };
  const onRestored = () => {
    lost = false; R.contextLost = false;
    restoreGpu(renderer.getContext());
    post.reset(); refl.reset(); probes.reset(); shadows.reset(); fxBuf.rt = null; fxBuf.api.valid = false; fxBuf.broken = false;
    if (fxBuf.on) { fxBuf.want = true; sentinel.visible = true; }
    globals.U.mxDepth.value = null;
    for (const t of stashes) { t.probes.rt = null; t.probes.current = null; for (const p of t.probes.list) p.rt = null; }
    hook.reset(); hook.setQuality(R.q); ext('reset');
    layout(); configureRig(); if (cur) { applyStatic(cur); refreshForTier(); }
    // a paused page draws nothing by itself
    if (lastFrame) render({ ...lastFrame, dt: 0, rdt: 0, cut: true });
  };
  let lastFrame = null;
  canvas?.addEventListener?.('webglcontextlost', onLost, false);
  canvas?.addEventListener?.('webglcontextrestored', onRestored, false);

  function attachBeam(l, d) { const v = vols.add({ type: 'cone', light: l, ...d }); l.beam = v; const rm = l.remove.bind(l); l.remove = c => { if (!c && !v.dead) v.remove(); return rm(c); }; return v; }

  // ---------------------------------------------------------------- public surface
  const loadModel = createModelLoader(R, lib);
  Object.assign(R, {
    contextLost: false,
    setTier(t) {
      auto = !QUALITY[t]; if (auto && !capture) writeCeiling(null); const n = auto ? choose() : t; gov.scale = 1; gov.strikes = 0;
      const changed = n !== R.tier; applyQuality(n); layout();
      if (changed && cur) { configureRig(); refreshForTier(); S.tier = R.tier; }
    },
    resize(W, H) {
      if (!(W > 0 && H > 0)) return;
      const dpr = globalThis.devicePixelRatio || 1;
      if (W === w && H === h && dpr === lastDpr && post.target) return; // rotation fires several of these
      w = W; h = H; lastDpr = dpr; layout();
    },
    loadMaterials: ids => lib.load(ids || Object.keys(MATLIB)),
    // Photographed environments env.hdri accepts.
    hdris: HDRI_IDS,
    material: (id, p) => lib.material(id, p),
    materialParams: (m, p) => lib.params(m, p),
    cloneMaterial: m => lib.clone(m),
    materialInfo: id => lib.info(id),
    loadModel,
    beginSet, async endSet(def, root) { await endSet(def, root); S.tier = R.tier; }, clearSet, stashSet, unstashSet, dropSet, setLook, trim,
    // Live tweak of the current look: R.setEnv({fog: 0.02, exposure: -1}, 0.5)
    setEnv(over, dur = 0) { setLook(R.lookId, merge(R.lookOver || {}, over), dur); },
    addLight(d = {}) {
      const l = lights.add(d);
      if (d.beam || d.cone) attachBeam(l, { temp: d.temp, ...(typeof (d.beam || d.cone) === 'object' ? d.beam || d.cone : {}) });
      if (!S.building && l.castShadow && !l.baked && (l.kind === 'spot' || l.castShadow === 'down') && S.rigCfg && shadows.spots.length < R.q.spotShadows && !S.idle) { S.rigCfg = { ...S.rigCfg, spots: shadows.spots.length + 1 }; shadows.reserveSpots(S.rigCfg.spots); forceCut = true; }
      return l;
    },
    // Sustained light owned by the effects system; it manages the lifetime itself.
    fxAddLight(d = {}) { const l = lights.add({ radius: 0.2, volumetric: 0.5, ...d, persist: true, noDim: true, bounce: 0 }); l.fxOwned = true; l.userData.fxOwned = true; return l; },
    flashLight: (pos, color, intensity, dur, range) => lights.flash(pos, color, intensity, dur, range),
    lightning(power = 1, dir) { const d = dir ? toVec(dir).normalize() : null; bolt.strike(power, d ? Math.atan2(d.z, d.x) : undefined, d ? Math.asin(clamp(d.y, -1, 1)) : undefined); },
    // Standing light for staged shots; null hands back to the set's default. See README "Shot lighting".
    shotLight: desc => shot.set(desc),
    shotInfo: shot.info, skinLight: shot.skin,
    // Light spreading under skin on screen: {strength, scale, profile: [r, g, b] mm}. See README "Skin and hair in close-up".
    skinScatter: { strength: 1, scale: 1, profile: null, through: 1, detail: 1, always: false, get on() { return !!R.q.closeup && post.taa.on; }, get active() { return post.closeup.info.on; } },
    hair: { use: hair.useHair, strandMaterial: hair.strandMaterial, strandDepth: hair.strandDepth, strandGeometry: hair.strandGeometry, glsl: { vertex: hair.HAIR_VERT, fragment: hair.HAIR_FRAG, depth: hair.HAIR_DEPTH } },
    // Effects may hold auto exposure (0..1) and bias it in stops: R.fxExposure = {hold, bias}.
    fxExposure: { hold: 0, bias: 0 },
    holdExposure(k = 1) { R.fxExposure = { ...(R.fxExposure || {}), hold: clamp(+k || 0, 0, 1) }; return R.fxExposure; },
    // fn({stage, color, depth, target, exposure, code, time, rdt, camera, width, height, renderer}) after the code pass.
    // Return true when `target` was drawn into.
    onPost(fn) { post.hooks.push(fn); return () => { const i = post.hooks.indexOf(fn); if (i >= 0) post.hooks.splice(i, 1); }; },
    // Standing grade trim over the look; null clears it.
    gradeTrim(t) { trimStand = t ?? null; trimG = undefined; return trimNow; },
    addReflector: (mesh, p) => refl.add(mesh, p || {}),
    addVolume: d => vols.add(d),
    addProbe(d = {}) {
      const p = probes.add(d); p.fixedMean = d.mean;
      if (!S.building && !S.idle && R.q.env) { for (const a of [...probes.list]) if (a.auto) a.remove(); p.mean = p.fixedMean ?? probes.mean; probes.capture(p); probes.select(p); }
      return p;
    },
    // Recompute bounce light and reflections after large changes to a live set.
    rebake() { if (S.idle || S.building) return; solveGI(to); pushGlobals(to, 0); if (R.q.env) captureProbes(to); },
    exportGI: () => (gi.vol ? encodeGI(gi.vol) : null),
    // Irradiance arriving at a point (linear rgb), for gameplay or effects that care about light levels.
    lightAt(pos, n) {
      const p = toVec(pos).toArray(), e = gi.sample(p, n) || [0, 0, 0], k = gi.vol ? cur.ambFill : 1;
      const out = [e[0] * cur.gi + cur.ambSky.r * k, e[1] * cur.gi + cur.ambSky.g * k, e[2] * cur.gi + cur.ambSky.b * k];
      for (const l of lights.active) { const d2 = (l.x - p[0]) ** 2 + (l.y - p[1]) ** 2 + (l.z - p[2]) ** 2; if (d2 < l.r * l.r) { const a = 1 / Math.pow(Math.max(d2, 0.25), (l.decay ?? 2) / 2); for (let i = 0; i < 3; i++) out[i] += l.c[i] * a; } }
      return out;
    },
    onBeforeRender(fn, opt = {}) {
      const list = opt.set && !S.idle ? S.hooks : hooks;
      list.push(fn); return () => { const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1); };
    },
    // Register cleanup tied to the current set (runs on clearSet or dropSet).
    onDispose(fn) { S.owned.push(fn); return fn; },
    precompile(obj) { if (lost) return Promise.resolve(); lib.touch(obj); hook.pre(obj); renderer.setRenderTarget(post.target); try { return renderer.extensions.has('KHR_parallel_shader_compile') ? renderer.compileAsync(obj, camera, scene) : Promise.resolve(renderer.compile(obj, camera, scene)); } finally { renderer.setRenderTarget(null); } },
    getSceneBuffers, fxLight,
    // Not `R.gradeColor`: fx takes that name to mean the grading table cannot be edited.
    grade: post.grade,
    uniforms: globals.U,
    render,
    // Copy a settled frame into a 2D canvas. `redraw` draws the same moment again.
    grab(c, redraw) {
      const again = redraw || (() => lastFrame && render({ ...lastFrame, dt: 0, rdt: 0, cut: false }));
      const taa = post.taa;
      if (taa.on && !lost) {
        const n = Math.max(1, Math.round(R.grabFrames ?? TUNE.taaSettle));
        if (post.snap || forceCut || !taa.valid) again(); // lets exposure and anything pending land
        taa.still = 0; taa.phase = 0;
        try { for (let i = 0; i < n; i++) { taa.quiet = i < n - 1; again(); } }
        finally { taa.still = -1; taa.quiet = false; }
      } else again();
      c?.getContext?.('2d')?.drawImage(renderer.domElement, 0, 0);
      return c;
    },
    settleFrames: 0,
    stats: () => ({ calls: stats.calls, tris: stats.tris, tier: R.tier, scale: +gov.scale.toFixed(2), size: [post.outW || post.w, post.outH || post.h], ...(post.taa.on ? { taa: true, inner: [post.w, post.h] } : {}), frameMs: +stats.ms.toFixed(1), lights: lights.active.length, lightsTotal: lights.list.length, programs: renderer.info.programs?.length || 0, textures: renderer.info.memory.textures, geometries: renderer.info.memory.geometries, giMs: Math.round(gi.ms || 0), loadMs: stats.loadMs, stashed: stashes.size, look: R.lookId, texMB: lib.stats().texMB, ...(gov.capMs ? { capFps: Math.round(1000 / gov.capMs) } : {}) }),
    // What the renderer is holding on to.
    memory: () => ({ ...lib.stats(), ...loadModel.stats(), ...hdri.stats(), budgetMB: R.q.texBudget, trimmed: stats.trimmed || null }),
    dispose() {
      if (disposed) return;
      for (const t of [...stashes]) dropSet(t); clearSet();
      disposed = true; lastFrame = null; hooks.length = 0; ext('dispose');
      loadModel.dispose(); setTex.trim(epoch, -1);
      for (const s of [velocity, post, shadows, refl, probes, gi, lights, vols, sky, hdri, lib]) s.dispose();
      fxBuf.rt?.dispose(); fxBuf.rt = null; nz.dispose(); sentinel.geometry.dispose(); sentinel.material.dispose();
      canvas?.removeEventListener?.('webglcontextlost', onLost); canvas?.removeEventListener?.('webglcontextrestored', onRestored);
      renderer.dispose();
    },
    debug, sys: { giLights, lights, shadows, shot, figures, contact, gi, sky, hdri, probes, refl, vols, post, lib, hook, globals, gov, get set() { return S; }, get state() { return cur; } },
  });
  R.fxScene = getSceneBuffers;
  // While temporal antialiasing runs: {frame, phase, jitter, scale}. Otherwise null.
  const taaInfo = { frame: 0, phase: 0, jitter: post.taa.jitter, scale: 1 };
  Object.defineProperty(R, 'taa', { get: () => (post.taa.on ? taaInfo : null), enumerable: true });
  try { X = (await installRelief(R)) || {}; } catch (e) { console.warn('relief: install', e); }
  R.ext = hook.state.ext = X;
  try { BK = (await installBake(R)) || {}; } catch (e) { console.warn('bake: install', e); }
  R.bake = hook.state.bake = BK;

  applyQuality(first); layout();
  configureRig();
  setLook('neutral');
  return R;
}
