// Renderer: lighting moods, shadows, shared PBR materials and the HDR post chain. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { clone as cloneSkinned } from '../vendor/addons/utils/SkeletonUtils.js';
import { TUNE } from './tune.js';
import { U } from './shared.js';
import { makeNoise } from './noise.js';
import { installLighting, hook, STATE, cfg } from './lighting.js';
import { createLibrary } from './materials.js';
import { resolveLook, blendLook, rgb, mag, tame } from './look.js';
import { coverMap } from './cover.js';
import { MOODS } from './moods.js';
import { createSky, HDRIS } from './sky.js';
import { createLights } from './lights.js';
import { createPost } from './post.js';
import { createReflections } from './reflect.js';
import { createShotLight } from './shotlight.js';
import { shotGrade } from './grade.js';
import { createVelocity } from './velocity.js';
import { scales, shutter, phaseOf } from './taa.js';
import { createBounce, setAlbedo, albedoOf } from './bounce.js';
import { terrainOf } from '../engine/terrain.js';
import { collider } from '../engine/world.js';

export { TUNE, MOODS, HDRIS };
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
const Q = (i, scale, maxPixels, shadows, tex, density) => ({ level: i, scale, maxPixels, shadows, tex, density, post: i, lights: [2, 4, 6, 8, 12][i], particles: density, cloth: i >= 2, physics: density, taa: i >= 3 });
export const QUALITY = { min: Q(0, 0.5, 3e5, 0, 256, 0.15), low: Q(1, 0.7, 8e5, 1024, 512, 0.4), medium: Q(2, 0.85, 1.4e6, 1024, 512, 0.7), high: Q(3, 1, 2.4e6, 2048, 1024, 1), ultra: Q(4, 1, 4.2e6, 4096, 1024, 1.4) };

export function pickTier(want) {
  if (QUALITY[want]) return want;
  let name = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'min';
    const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'min';
  } catch { return 'min'; }
  const mem = navigator.deviceMemory || 8, touch = matchMedia('(pointer: coarse)').matches;
  if (touch) return mem <= 3 || /Mali-4|Mali-T|Adreno \(TM\) [345]\d\d|PowerVR/i.test(name) ? 'low' : 'medium';
  if (/Intel/i.test(name) && !/Arc|Iris.*Xe/i.test(name)) return 'medium';
  return 'high';
}

// `?gfx=notaa,nomblur,nofit,upscale=0.67` for comparison.
const debug = {};
try { for (const k of (new URLSearchParams(globalThis.location?.search || '').get('gfx') || '').split(',')) { const [a, b] = k.split('='); if (a) debug[a] = b === undefined ? true : +b; } } catch {}
if (debug.notaa) TUNE.on.taa = false;
if (debug.nomblur) TUNE.on.motionBlur = false;
if (debug.nofit) TUNE.on.fit = false;

const smooth = t => t * t * (3 - 2 * t);
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);

export async function createRenderer(canvas, o = {}) {
  installLighting();
  const tier0 = pickTier(o.tier);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, preserveDrawingBuffer: !!o.capture, powerPreference: 'high-performance' });
  const floatRT = renderer.extensions.has("EXT_color_buffer_float"), hdr = floatRT || renderer.extensions.has('EXT_color_buffer_half_float');
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.shadowMap.autoUpdate = false; // plain depth, filtered in lighting.js and read by the volumetric pass
  renderer.info.autoReset = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.05, 3000);
  scene.fog = new THREE.Fog(0x808080, 10, 500);
  U.gNoise.value ||= makeNoise();
  const open = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); open.needsUpdate = true; U.gCoverMap.value = open; U.gCover2.value.z = 0;

  const sun = new THREE.DirectionalLight(0xffffff, 3), far = new THREE.DirectionalLight(0xffffff, 0);
  sun.name = 'sun'; far.name = 'sun-far';
  const sunDir = new THREE.Vector3(.5, .8, .3).normalize(); sun.dir = sunDir;
  scene.add(sun, sun.target);

  const R = { THREE, renderer, scene, camera, canvas, assets: o.assets, settings: o.settings || {}, capture: !!o.capture, tier: tier0, q: { ...QUALITY[tier0], tier: tier0 }, env: {}, sun, sunDir, time: 0, exposure: 1, uniforms: U, tune: TUNE, look: null, lightId: 'neutral', wind: new THREE.Vector2(1, 0) };
  cfg.level = R.q.level;

  const lib = createLibrary(R), sky = createSky(R), lights = createLights(R), post = createPost(renderer), refl = createReflections(R), gi = createBounce(R);
  scene.add(sky.dome);
  Object.assign(R, { sky, lights, reflections: refl, gi, lib });

  // Every material drawn passes through here once, so all of them share the lighting.
  const seen = new WeakSet();
  const adopt = (m, obj, g) => {
    if (!m) return;
    let s = STATE.get(m);
    if (!s || (s.hooked && m.onBeforeCompile !== s.fn) || (!s.hooked && !s.skip)) { s = hook(m); if (!s) STATE.set(m, { skip: true }); }
    if (g && s?.surf && !seen.has(g)) { seen.add(g); if (obj.isMesh) lib.prepare(obj); }
  };
  // Draw calls and triangles per pass of the last frame.
  const info = renderer.info.render, passes = {}, blankPass = () => ({ calls: 0, tris: 0 });
  for (const k of ['main', 'shadow', 'reflect', 'post']) passes[k] = blankPass();
  let pass = null, c0 = 0, t0 = 0;
  const enter = k => { if (pass) { pass.calls += info.calls - c0; pass.tris += info.triangles - t0; } c0 = info.calls; t0 = info.triangles; const was = pass; pass = k ? passes[k] : null; return was; };
  const shadowPass = renderer.shadowMap.render;
  // onShadow(fn): fn(true) before shadow maps draw and fn(false) after, to swap in cheaper casters.
  const shadowHooks = new Set(); R.onShadow = fn => { shadowHooks.add(fn); return () => shadowHooks.delete(fn); };
  R.onReflect = fn => { reflHooks.add(fn); return () => reflHooks.delete(fn); }; const reflHooks = new Set();
  renderer.shadowMap.render = function (...a) {
    const sm = renderer.shadowMap; if (!sm.enabled || (!sm.autoUpdate && !sm.needsUpdate) || !a[0].length) return;
    const was = pass; if (was) enter('shadow');
    for (const h of shadowHooks) h(true);
    shadowPass.apply(this, a);
    for (const h of shadowHooks) h(false);
    if (was) { enter(null); pass = was; }
  };
  const direct = renderer.renderBufferDirect;
  const taa = post.taa, velocity = createVelocity(R, direct);
  R.post = post; taa.velocity = velocity; velocity.onReactive = () => taa.grabOpaque(post.target);
  let track = false;
  renderer.renderBufferDirect = function (cam, sc, g, m, obj, grp) {
    if (sc === scene) { adopt(m, obj, g); if (track && cam === camera) velocity.note(g, m, obj, grp); }
    return direct.call(this, cam, sc, g, m, obj, grp);
  };
  // Geometry must be prepared before three uploads it, so look over the scene ahead of each draw.
  const sceneLights = [];
  const scan = n => {
    if (!n.visible) return;
    if (n.isLight && n.layers.mask & 1) sceneLights.push(n);
    if (n.isMesh && n.geometry && !seen.has(n.geometry)) { const m = Array.isArray(n.material) ? n.material[0] : n.material; adopt(m, n, n.geometry); }
    const c = n.children; for (let i = 0; i < c.length; i++) scan(c[i]);
  };
  const draw = renderer.render;
  renderer.render = function (sc, cam) { if (sc === scene) { sceneLights.length = 0; scan(scene); } return draw.call(this, sc, cam); };
  const compile = renderer.compile;
  renderer.compile = function (root, cam, sc) { root.traverse(n => { if (n.material) for (const m of [].concat(n.material)) adopt(m, n, n.geometry); }); return compile.call(this, root, cam, sc); };

  const hooks = new Set(), shafts = [], hazes = new Set();
  let W = 1, H = 1, dyn = 1, dynT = 0, slowT = 0, fastT = 0, avgMs = 16, usePost = true, lost = false;
  let last = null, from = null, to = null, blendT = 1, blendDur = 0, envAge = 0, def = null, setRoot = null, world = null, floorY = 0, fresh = true, frame = 0;
  let focusNow = 6, blurNow = 0, lastClock = null, giDirty = false, over = {};
  const amb = { sky: [0, 0, 0], ground: [0, 0, 0] }, sunCol = new THREE.Color();
  const rigOf = () => over.rig ?? R.env.rig;
  const shotRig = createShotLight(R, { lights, gi, shafts, amb,
    rigOff: () => rigOf() === false,
    rigScale: () => { const v = rigOf()?.level, m = MOODS[R.lightId]?.rig?.level ?? .8; return typeof v === 'number' ? v / m : 1; } });
  R.shotInfo = shotRig.info; R.shotRig = shotRig;
  R.shotLight = d => { shotRig.set(d); return shotRig.info; };

  // ---------------------------------------------------------------- look
  function applyLook(L) {
    R.look = L;
    sunDir.fromArray(L.dir).normalize();
    // keep grazing light usable for shadows
    const sd = sunDir.y < .08 ? new THREE.Vector3(sunDir.x, .08, sunDir.z).normalize() : sunDir;
    lightDir.copy(sd);
    sun.color.setRGB(...L.sunCol); sun.intensity = L.sunI; sunCol.setRGB(...L.sunCol).multiplyScalar(L.sunI);
    sun.shadow.intensity = far.shadow.intensity = L.shadow;
    sun.shadow.radius = TUNE.shadowSoftTexels * L.soft; far.shadow.radius = TUNE.shadowSoftTexels * .8 * L.soft;
    const up = Math.max(.15, sunDir.y);
    amb.sky = L.ambSky.map(v => v * L.ambI * .55);
    amb.ground = L.ambGnd.map((v, i) => v * L.ambI * .5 + v * L.sunCol[i] * L.sunI * up * .12);
    sky.apply(L, amb);
    const set3 = (u, c, w) => u.value.set(c[0], c[1], c[2], w);
    set3(U.gSun, [lightDir.x, lightDir.y, lightDir.z], R.time);
    U.gSunCol.value.set(sunCol.r, sunCol.g, sunCol.b, 1);
    set3(U.gAmb, amb.sky, L.wet); set3(U.gGnd, amb.ground, floorY);
    // fog thickens without bound below its base, so a lava pit lowers the base
    const fogY = R.underY !== undefined && R.env.floor === undefined ? Math.min(floorY, R.underY) : floorY;
    set3(U.gFog, L.fogC, L.fogD); U.gFog2.value.set(fogY + L.fogH, L.fogK, L.fogStart, L.fogMax);
    set3(U.gFogSun, tame(L.glowC, TUNE.glowMax / L.exposure).map(v => v * L.fogSun * .6), 6);
    set3(U.gFog3, L.mistC, L.mistD); U.gFog4.value.set(L.mistH, .6, 0, 0);
    const ch = TUNE.on.rim ? 1 : 0;
    // character fill borrows the hue of the scene and is capped by how much light the scene has
    const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    const scn = amb.sky.map((v, i) => v + L.sunCol[i] * L.sunI * .12), sl = Math.max(lum(scn), 1e-4), fl = Math.max(lum(L.fill), 1e-4);
    const cap = Math.min(1, sl * TUNE.charFillMax / fl), tie = TUNE.charFillTie;
    set3(U.gFill, L.fill.map((v, i) => (v * (1 - tie) + scn[i] / sl * fl * tie) * cap * 1.6 * TUNE.charFill * ch), .6 * ch);
    set3(U.gRim, L.rim.map(v => v * .55 * TUNE.charRim * ch), 3.2);
    U.gKey.value.w = ch;
    U.gChar.value.set(L.charK, L.charKnee, .55, .35);
    // In dim moods characters keep their own exposure, whatever it takes to show the dark set around them.
    const rig = ch * L.rig, lvl = L.rigLevel * L.charK / L.exposure;
    const expect = Math.max(.05, mag(amb.sky) * Math.PI * (L.interior ? .7 : 1) + mag(L.sunCol) * L.sunI * (L.interior ? .25 : .6));
    const gain = Math.min(4, Math.max(.08, (lvl / expect) ** .85));
    set3(U.gRig, L.rigTint, L.rigClean);
    U.gRig2.value.set(gain, L.rigLamps * lvl, lvl * L.rigCap, rig);
    U.gRig3.value.set(L.rigUnder * lvl / Math.PI, L.rigFlat * rig, L.rigKey * lvl / Math.PI, L.rigFloor);
    if (rig > 0) {
      U.gChar.value.y = L.charKnee ? L.charKnee + (lvl / Math.PI * TUNE.rigKnee - L.charKnee) * rig : lvl / Math.PI * TUNE.rigKnee;
    }
    U.gDapple.value.set(TUNE.on.dapple ? L.dapple : 0, .035, .004, 0);
    U.gCanopy.value.set(TUNE.on.dapple ? L.canopy : 0, L.canopyOpen, L.canopyScale, 0);
    U.gShape.value.set(R.q.level >= 1 ? L.glint : 0, 0, L.emit, L.canopy > 0 ? L.poolAmb : 0);
    // Sets built from very dark stone need more light to read; give it to the set alone.
    const sg = L.adapt > 0 && R.setAlbedo ? Math.min(5, Math.max(.6, (L.adapt / R.setAlbedo) ** L.adaptK)) : 1;
    R.setGain = sg; U.gShape2.value.set(sg, L.beamHard, L.adapt * 2, L.sheen);
    U.gLeaf.value.set(TUNE.on.dapple && !L.interior ? L.leaf : 0, L.leafOpen, 0, 0);
    const ug = R.underGlow && !(L.under[0] + L.under[1] > 0) && R.env.under !== false ? R.underGlow : null;
    set3(U.gUnder, ug || L.under, L.underY ?? R.underY ?? floorY); U.gUnder2.value.set(ug ? ug[3] : L.underH, L.interior ? 0 : .12, L.interior, 1);
    if (U.gUnder.value.x + U.gUnder.value.y > 0) U.gFog4.value.z = L.pitGlow;
    U.gCover2.value.w = L.coverK;
    // the glow comes from low on the side opposite the key, so crests read against the cool light
    const ex = -lightDir.x * .8 - lightDir.z * .6, ez = -lightDir.z * .8 + lightDir.x * .6, el = Math.hypot(ex, ez) || 1;
    const ek = L.ember + (ug && !L.interior ? .6 * L.emberAuto : 0);
    if (L.emberDir) U.gEmber.value.set(L.emberDir[0], L.emberDir[1], L.emberDir[2], ek); else U.gEmber.value.set(ex / el * .98, -.2, ez / el * .98, ek);
    const wl = Math.hypot(L.wind[0], L.wind[1]); R.wind.set(L.wind[0], L.wind[1]);
    U.gWind.value.set(wl ? L.wind[0] / wl : 1, wl ? L.wind[1] / wl : 0, wl, 0);
    U.gMisc.value.x = L.glow; U.gMisc.value.z = L.stars > .2 || L.moon > .2 ? 1 : 0;
    scene.fog.color.setRGB(...L.fogC); scene.fog.near = 5; scene.fog.far = 2.5 / Math.max(L.fogD, 1e-4);
    scene.environmentIntensity = 1;
  }
  const lightDir = new THREE.Vector3(0, 1, 0);
  R.lightDir = lightDir;

  function giLight() {
    const L = R.look, v = new THREE.Vector3();
    return { dir: lightDir.toArray(), sun: L.sunCol.map(c => c * L.sunI * .6), sky: amb.sky,
      lamps: lights.list.filter(e => e.l.visible && !e.d.dynamic).slice(0, 24).map(e => { e.l.getWorldPosition(v); return { pos: v.toArray(), col: [e.l.color.r, e.l.color.g, e.l.color.b].map(c => c * e.l.intensity * .5 * L.lampK * L.bounce), range: (e.l.distance || 12) * L.lampReach }; }) };
  }

  // ---------------------------------------------------------------- shadows
  const cascades = () => (R.q.level >= 2 ? [sun, far] : R.q.level >= 1 ? [sun] : []);
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), ctr = new THREE.Vector3(), fwd = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function fit(L, c, r, depth) {
    const cam = L.shadow.camera, size = L.shadow.mapSize.x;
    lx.crossVectors(UP, lightDir); if (lx.lengthSq() < 1e-6) lx.set(1, 0, 0); lx.normalize(); ly.crossVectors(lightDir, lx);
    const tx = 2 * r / size, x = Math.round(c.dot(lx) / tx) * tx, y = Math.round(c.dot(ly) / tx) * tx, z = Math.round(c.dot(lightDir) / 4) * 4;
    ctr.set(0, 0, 0).addScaledVector(lx, x).addScaledVector(ly, y).addScaledVector(lightDir, z);
    if (cam.right !== r || cam.far !== depth * 2) { Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, near: .5, far: depth * 2 }); cam.updateProjectionMatrix(); }
    L.target.position.copy(ctr); L.position.copy(ctr).addScaledVector(lightDir, depth);
    L.target.updateMatrixWorld(); L.updateMatrixWorld();
    L.shadow.normalBias = tx * 1.5; L.shadow.bias = -(.02 + tx * .5) / (depth * 2);
  }
  const focusPt = new THREE.Vector3(), farAt = new THREE.Vector3(1e9, 0, 0), farDir = new THREE.Vector3();
  let nearR = TUNE.shadowNearM;
  function shadows(f) {
    const cs = cascades(); if (!cs.length) { sun.position.copy(lightDir).multiplyScalar(100); sun.target.position.set(0, 0, 0); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); return; }
    const env = R.env.shadow || {};
    // sized to the subject so that tiny heroes still get crisp shadows
    const want = env.range || Math.min(24, Math.max(1.5, (f.focus || 6) * 1.3));
    const q = 2 ** (Math.round(Math.log2(want) * 2) / 2);
    if (f.cut || fresh || Math.abs(Math.log2(want / nearR)) > .6) nearR = q;
    camera.getWorldDirection(fwd);
    focusPt.copy(camera.position).addScaledVector(fwd, Math.min(f.focus || 6, nearR) + nearR * .35);
    const depth = Math.max(60, env.depth || 80);
    if (cs.length === 1) { fit(sun, focusPt, nearR * 1.8, depth); }
    else {
      fit(sun, focusPt, nearR, depth);
      const fr = env.far || Math.max(TUNE.shadowFarM, nearR * 4);
      const c = camera.position.clone().addScaledVector(fwd, fr * .45);
      if (fresh || f.cut || R.capture || frame % TUNE.shadowFarEveryFrames === 0 || c.distanceTo(farAt) > fr * .2 || farDir.dot(lightDir) < .9995) {
        fit(far, c, fr, Math.max(depth, 120)); far.shadow.needsUpdate = true; farAt.copy(c); farDir.copy(lightDir);
      }
    }
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- characters
  const tagged = new WeakMap();
  function tagFigure(root) {
    let n = 0;
    root.traverse(o => {
      if (!o.isMesh) return; n++;
      const one = m => {
        if (!m?.isMeshStandardMaterial || m.userData.gfx === false || m.userData.rim === false) return m;
        let s = STATE.get(m);
        if (s?.shared) { m = m.clone(); s = STATE.get(m); }
        s = hook(m);
        if (s && !s.defs.GFX_CHAR && TUNE.on.rim) { s.defs.GFX_CHAR = true; m.needsUpdate = true; }
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    return n;
  }

  // ---------------------------------------------------------------- models
  async function model(path, p = {}) {
    const gltf = await R.assets.gltf(path);
    let skinned = false; gltf.scene.traverse(n => { if (n.isSkinnedMesh) skinned = true; });
    const root = skinned ? cloneSkinned(gltf.scene) : gltf.scene.clone(true);
    const ids = new Set(), waits = [];
    const swap = (m, n) => {
      if (!m) return m;
      const u = m.userData || {};
      if (m.name?.startsWith('lib_')) {
        const id = m.name.slice(4).split(/__|\./)[0], opt = {};
        for (const k in u) if (!['name', 'gltfExtensions'].includes(k)) opt[k] = u[k];
        if (u.tint !== undefined) { opt.color = u.tint; delete opt.tint; }
        if (n.geometry.attributes.color && u.vcol !== false) opt.vertexColors = true;
        if (m.side === THREE.DoubleSide) opt.side = 'double';
        ids.add(id);
        let out = lib.material(id, { ...opt, ...(p.materials?.[id] || {}) });
        const lm = u.lightmap ? null : p.lightmap;
        if (lm || m.aoMap) {
          out = out.clone();
          if (m.aoMap) { out.aoMap = m.aoMap; out.aoMapIntensity = m.aoMapIntensity; }
          if (lm) waits.push(lightmap(out, lm, u.lightmapIntensity ?? p.lightmapIntensity));
        }
        return out;
      }
      if (!STATE.get(m)?.surf && p.surface !== false) {
        const o2 = typeof u.finish === 'string' ? { finish: safeJson(u.finish) } : {};
        if (typeof u.pom === 'string') o2.pom = safeJson(u.pom);
        if (u.pomDepth) o2.pom = { depth: u.pomDepth, map: u.pomMap, channel: u.pomChannel };
        if (m.transparent || (m.emissiveIntensity > 0 && m.emissiveMap)) o2.finish ??= false;
        lib.surface(m, o2);
        if (u.lightmap || p.lightmap) waits.push(lightmap(m, u.lightmap || p.lightmap, u.lightmapIntensity ?? p.lightmapIntensity));
      }
      return m;
    };
    const mirrors = [];
    root.traverse(n => {
      if (!n.isMesh) return;
      if (n.name.startsWith('col_') || n.parent?.name.startsWith('col_')) { n.visible = false; return; }
      n.material = Array.isArray(n.material) ? n.material.map(m => swap(m, n)) : swap(n.material, n);
      const m0 = [].concat(n.material)[0];
      n.castShadow = !(n.userData.noshadow || n.parent?.userData.noshadow || p.noshadow || m0?.transparent);
      n.receiveShadow = true;
      if (m0?.userData.mirror || m0?.userData.reflect || n.userData.reflect) mirrors.push(n);
    });
    await Promise.all([lib.load([...ids]), ...waits]);
    root.traverse(n => { if (n.isMesh && n.visible) { seen.add(n.geometry); lib.prepare(n); } });
    for (const n of mirrors) refl.add(n, typeof n.userData.reflect === 'number' ? { strength: n.userData.reflect } : {});
    root.userData.gltf = gltf; return root;
  }
  const lightmap = (m, src, k = 1) => lib.baked(m, 'lightMap', src, k);

  // ---------------------------------------------------------------- frame
  let cineK = 1, burstK = 0, gradeOf = null, gradeTo = null;
  const gradeNow = { fit: 1, ev: 0, contrast: 1, sat: 1, tint: [1, 1, 1], vignette: 0 }, plain = { fit: 1, ev: 0, contrast: 1, sat: 1, tint: [1, 1, 1], vignette: 0 };
  function easeGrade(k) {
    const t = gradeTo || plain;
    for (const n of ['fit', 'ev', 'contrast', 'sat', 'vignette']) gradeNow[n] += (t[n] - gradeNow[n]) * k;
    for (let i = 0; i < 3; i++) gradeNow.tint[i] += (t.tint[i] - gradeNow.tint[i]) * k;
  }
  const tmpV = new THREE.Vector3(), hazeOut = [], shaftOut = [];
  const temporal = () => usePost && !!R.q.taa && TUNE.on.taa !== false;
  function resize() {
    const k = Math.min(Math.min(devicePixelRatio || 1, 2) * R.q.scale, Math.sqrt(R.q.maxPixels / (W * H)));
    const on = temporal(), force = Math.min(1, Math.max(TUNE.taaMinScale, R.upscale || debug.upscale || 1));
    let pr = o.capture ? 1 : k * dyn, inner = 1;
    if (on) { if (o.capture) inner = force; else ({ out: pr, inner } = scales(W, H, devicePixelRatio, R.q, dyn, force)); }
    renderer.setPixelRatio(pr); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    R.outWidth = v.x; R.outHeight = v.y; R.width = Math.max(1, Math.round(v.x * inner)); R.height = Math.max(1, Math.round(v.y * inner));
    if (usePost) post.size(R.width, R.height, R.q.level, on ? v.x : 0, on ? v.y : 0);
    R.settleFrames = on ? TUNE.taaSettleFrames : 0;
    if (!on) U.gTaa.value.set(0, 0, 0, 0);
  }
  const taaInfo = { frame: 0, phase: 0, jitter: taa.jitter, scale: 1 };
  Object.defineProperty(R, 'taa', { get: () => (taa.on ? taaInfo : null), enumerable: true });
  R.setUpscale = k => { R.upscale = k; resize(); };
  function govern(rdt) {
    if (o.capture || !TUNE.on.dynamicRes || !usePost || rdt <= 0 || rdt > .25) return;
    avgMs = damp(avgMs, rdt * 1000, 2, rdt); dynT += rdt;
    const budget = R.q.level <= 2 ? TUNE.frameBudgetMs * 1.5 : TUNE.frameBudgetMs;
    if (avgMs > budget) { slowT += rdt; fastT = 0; } else if (avgMs < budget * .72) { fastT += rdt; slowT = 0; } else slowT = fastT = 0;
    if (dynT < TUNE.dynHoldSec) return;
    let d = dyn;
    if (slowT > 1.5) d = Math.max(TUNE.dynMinScale, dyn - TUNE.dynStepDown); else if (fastT > 5) d = Math.min(1, dyn + TUNE.dynStepUp);
    if (d !== dyn) { dyn = d; dynT = slowT = fastT = 0; resize(); }
  }

  Object.assign(R, {
    setTier(t) {
      const was = R.tier; R.tier = pickTier(t); R.q = { ...QUALITY[R.tier], tier: R.tier }; cfg.level = R.q.level;
      usePost = hdr && R.q.level >= 1; R.hdr = usePost;
      if (debug.taa && usePost) R.q.taa = true;
      R.q.taa = cfg.taa = temporal(); velocity.clear();
      renderer.toneMapping = usePost ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      if (!usePost) post.free();
      const cs = cascades();
      for (const L of [sun, far]) { L.castShadow = cs.includes(L); L.shadow.map?.dispose(); L.shadow.map = null; if (R.q.shadows) L.shadow.mapSize.set(R.q.shadows, R.q.shadows); }
      far.shadow.autoUpdate = false;
      if (cs.includes(far)) scene.add(far, far.target); else { far.removeFromParent(); far.target.removeFromParent(); }
      renderer.shadowMap.enabled = cs.length > 0;
      U.gPom.value.set([0, 0, 10, 20, 32][R.q.level], TUNE.pomFadeEndM * (R.q.level >= 4 ? 1.5 : R.q.level === 2 ? .6 : 1), [0, 0, 0, 6, 10][R.q.level], TUNE.pomShadow);
      lights.setBudget(R.q.lights, R.q.level); sky.setQuality(R.q.level);
      if (was !== R.tier) { lib.retier(); scene.traverse(n => { for (const m of [].concat(n.material || [])) m.needsUpdate = true; }); }
      dyn = 1; fresh = true; resize();
    },
    resize(w, h) { W = Math.max(1, w); H = Math.max(1, h); resize(); },
    loadMaterials: ids => lib.load(ids),
    material: (id, p) => lib.material(id, p),
    surface: (m, p) => lib.surface(m, p),
    lightmap, model,
    // Extend a standard material with custom GLSL while keeping shared lighting. See README.
    shade(m, key, patch, uniforms = {}, defs = {}) { const s = hook(m), prev = s.patch; Object.assign(s.uniforms, uniforms); Object.assign(s.defs, defs); s.key += '|' + key; s.patch = prev ? (sh, r) => { prev(sh, r); patch(sh, r); } : patch; m.needsUpdate = true; return m; },

    beginSet(d, variant) {
      def = d; R.env = d.env || {}; R.variant = variant; R.underY = undefined; R.underGlow = null; R.underAt = null; R.groundLib = undefined; lib.next();
      floorY = d.floor ?? d.terrain?.base ?? 0; if (R.env.floor !== undefined) floorY = R.env.floor;
      U.gWater.value.x = -1e4; U.gMisc.value.w = 0;
    },
    async endSet(d, root) {
      setRoot = root; world = R.world || { terrain: terrainOf(d.terrain) };
      if (world?.terrain && R.env.floor === undefined) { const b = d.bounds || [0, 0, 0, 0, 0, 0]; floorY = world.terrain.height((b[0] + b[3]) / 2, (b[2] + b[5]) / 2); }
      applyLook(R.look);
      root.traverse(n => {
        if (!n.isMesh) return;
        for (const m of [].concat(n.material)) {
          if (!m) continue; lib.touch(m);
          if (m.isMeshStandardMaterial && !STATE.get(m) && !n.isSkinnedMesh && R.q.level >= 1 && (m.userData.finish || m.userData.pom)) lib.surface(m);
          adopt(m, n, n.geometry);
          if (m.userData?.mirror && !n.userData.reflection) refl.add(n);
        }
      });
      await Promise.all([lib.ready(), sky.load(to)]);
      sky.bake(); envAge = 0;
      buildCover(d);
      R.setAlbedo = undefined;
      if ((R.look.adapt > 0 || to?.adapt > 0) && measure()) applyLook(R.look);
      try { gi.voxelise(root, d, world); gi.bake(giLight(), true); gi.update(0); } catch (e) { console.warn('gfx: bounce light', e); gi.clear(); }
      giDirty = false; fresh = true; post.reset();
      for (const pr of cubeProbes) pr.capture();
    },
    clearSet(root) {
      shotRig.clear(); velocity.clear(); taa.reset(); lights.clear(); shafts.length = 0; hazes.clear(); refl.clear(); gi.clear();
      for (const pr of cubeProbes.splice(0)) pr.dispose();
      setRoot = def = world = R.world = R.g = null; R.underGlow = null; R.underAt = null; R.underBox = null; R.setAlbedo = null; dropCover();
    },
    setLight(id, ov = {}, dur = 0) {
      if (id && typeof id === 'object') { dur = typeof ov === 'number' ? ov : 0; ov = id; id = R.lightId; }
      id = id || 'neutral'; ov = ov || {};
      const same = id === R.lightId && JSON.stringify(ov) === JSON.stringify(over) && to && envOf === R.env;
      if (same) return;
      R.lightId = id; over = ov; envOf = R.env;
      // set-level sun placement and the like persist; a different mood chosen mid-scene keeps only placement
      const base = def && def.light && def.light !== id ? persistent(R.env) : R.env;
      const L = resolveLook(id, TUNE.on.fit === false || !usePost ? { ...ov, fit: false } : ov, base);
      if (L.adapt > 0 && setRoot && R.setAlbedo === undefined) measure();
      sky.load(L);
      if (dur > 0 && R.look) { from = R.look; to = L; blendT = 0; blendDur = dur; }
      else { from = null; to = L; blendT = 1; applyLook(L); if (setRoot) { sky.load(L).then(() => { if (to === L) sky.bake(); }); sky.bake(); giDirty = true; } post.reset(); }
    },
    addLight: d => lights.add(d),
    flash: (...a) => lights.flash(...a),
    // { from|pos, to|dir, length, r|radius, r1, color, intensity, noise, aspect, box }
    addShaft(d = {}) {
      const a = new THREE.Vector3().fromArray(d.from || d.pos || [0, 10, 0]);
      const b = d.to ? new THREE.Vector3().fromArray(d.to) : a.clone().addScaledVector(d.dir ? new THREE.Vector3().fromArray(d.dir).normalize() : lightDir.clone().negate(), d.length || 12);
      const r0 = d.r ?? d.radius ?? d.width ?? 1.5;
      const s = { a, b, r0, r1: d.r1 ?? d.spread ?? r0 * 1.25, col: new THREE.Color(), k: 1, base: d.intensity ?? 1, noise: d.noise ?? .5, aspect: d.aspect || 1, box: !!d.box, fixed: d.color !== undefined, on: true, light: d.light ?? 1 };
      if (s.fixed) s.col.set(d.color);
      const h = { shaft: s, set(p) { if (p.from || p.pos) a.fromArray(p.from || p.pos); if (p.to) b.fromArray(p.to); if (p.intensity !== undefined) s.base = p.intensity; if (p.color !== undefined) { s.col.set(p.color); s.fixed = true; } if (p.r) { s.r0 = p.r; s.r1 = p.r1 ?? p.r * 1.25; } return h; }, remove() { const i = shafts.indexOf(s); if (i >= 0) shafts.splice(i, 1); } };
      shafts.push(s); return h;
    },
    // Heat shimmer around a point: { pos: Vector3, r }
    addHaze(h) { hazes.add(h); return () => hazes.delete(h); },
    addReflection: (mesh, d) => refl.add(mesh, d),
    // { pos, color, intensity, radius } adds bounce light; { pos, capture: true, box, materials } captures local reflections.
    addProbe(d = {}) {
      const pos = d.pos || [0, 2, 0];
      if (d.capture || d.reflection) {
        const pr = { rt: null, capture() {
          if (R.q.level < 2 || !hdr) return;
          const ct = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }), cc = new THREE.CubeCamera(.1, 500, ct); cc.position.fromArray(pos); scene.add(cc);
          renderer.shadowMap.needsUpdate = true; cc.update(renderer, scene); cc.removeFromParent();
          const pm = new THREE.PMREMGenerator(renderer); pr.rt?.dispose(); pr.rt = pm.fromCubemap(ct.texture); pm.dispose(); ct.dispose();
          const targets = d.materials || []; if (d.root) d.root.traverse(n => n.isMesh && targets.push(...[].concat(n.material)));
          if (d.box && setRoot) { const bx = new THREE.Box3(new THREE.Vector3(...d.box.slice(0, 3)), new THREE.Vector3(...d.box.slice(3))); setRoot.traverse(n => { if (n.isMesh && !Array.isArray(n.material) && bx.containsPoint(n.getWorldPosition(tmpV))) { if (STATE.get(n.material)?.shared) n.material = n.material.clone(); targets.push(n.material); } }); }
          for (const m of targets) { m.envMap = pr.rt.texture; m.envMapIntensity = d.intensity ?? 1; m.needsUpdate = true; }
        }, dispose() { pr.rt?.dispose(); } };
        cubeProbes.push(pr); if (setRoot) pr.capture(); return pr;
      }
      const c = rgb(d.color ?? '#ffb070'), k = d.intensity ?? 1, p = { pos: [...pos], col: c.map(v => v * k), r: d.radius ?? d.range ?? 6 };
      gi.probes.push(p); if (setRoot) giDirty = true;
      return { set(q) { if (q.pos) p.pos = [...q.pos]; const cc = rgb(q.color ?? d.color ?? '#ffb070'); p.col = cc.map(v => v * (q.intensity ?? k)); giDirty = true; }, remove() { const i = gi.probes.indexOf(p); if (i >= 0) gi.probes.splice(i, 1); giDirty = true; } };
    },
    beforeRender(fn) { hooks.add(fn); return () => hooks.delete(fn); },

    render(f = {}) {
      if (lost) return;
      const dt = f.dt || 0, rdt = f.rdt ?? dt, p = f.post || {};
      // skipped frames (fast-forward in capture) still advance blends
      const clock = f.time ?? R.time + dt; let el = lastClock === null ? dt : clock - lastClock; if (el < 0 || el > 600) el = dt; lastClock = clock;
      R.time = clock; frame++;
      if (f.g?.world) world = f.g.world; if (f.g) R.g = f.g; if (f.figures) R.figures = f.figures;
      govern(rdt);
      for (const h of hooks) h(f);

      if (blendT < 1) {
        blendT = Math.min(1, blendT + Math.max(el, dt) / blendDur);
        applyLook(blendLook(from, to, smooth(blendT))); envAge += Math.max(el, dt);
        if (blendT >= 1) { from = null; giDirty = true; sky.bake(); } else if (envAge > TUNE.envRefreshSec || R.capture && f.cut) { envAge = 0; sky.bake(); }
      } else if (sky.dirty) sky.bake();
      if (giDirty && gi.grid) { giDirty = false; gi.bake(giLight(), R.capture); }
      gi.update(rdt || (R.capture ? 1 : 0));

      U.gSun.value.w = R.time; sky.tick(R.time);
      if (R.underY !== undefined && R.look.underY == null) U.gUnder.value.w = R.underY;
      if (R.underY !== undefined && R.env.floor === undefined) U.gFog2.value.x = Math.min(floorY, R.underY) + R.look.fogH;
      camera.updateMatrixWorld();
      const cut = !!f.cut || fresh;
      const L = R.look, held = taa.still >= 0;
      last = f;

      // characters
      // figures may fill in detail or swap materials later, so look again now and then
      if (f.figures) for (const e of f.figures.values()) { const r = e.fig?.root; if (r && (!tagged.has(r) || frame % 45 === 0)) { tagged.set(r, tagFigure(r)); shotRig.adopt(e.fig); } }

      if (!held) shadows(f);
      const ua = R.underAt; if (ua) U.gEmber2.value.set(ua[0], ua[1], ua[2], Math.max(25, ua[2] * .5)); else U.gEmber2.value.z = 0;
      if (U.gCanopy.value.x > 0 || U.gLeaf.value.x > 0) {
        const k = 1 / Math.max(.25, lightDir.y); let n = 0;
        const near = shafts.length > 8 ? [...shafts].sort((a, b) => a.b.distanceToSquared(camera.position) - b.b.distanceToSquared(camera.position)) : shafts;
        for (const s of near) { if (n >= 8) break; if (s.base <= 0 || (s.fixed && !L.interior)) continue; U.gPools.value[n++].set(s.b.x - lightDir.x * k * s.b.y, s.b.z - lightDir.z * k * s.b.y, Math.max(2.5, s.r1 * 1.5), 1); }
        U.gCanopy.value.w = n;
      }
      camera.getWorldDirection(fwd); focusPt.copy(camera.position).addScaledVector(fwd, Math.min(f.focus || 6, 20));
      lights.update(dt, camera, focusPt, cut, usePost ? L.halo : 0, L);
      renderer.info.reset(); for (const k in passes) passes[k].calls = passes[k].tris = 0;
      enter('shadow');
      try { shotRig.update(f, Math.max(rdt, el > rdt ? el : 0), cut, focusPt, over.shotLight !== undefined ? over.shotLight : R.env.shotLight, def?.look?.shotLight ?? f.g?.env?.sets?.[def?.id]?.look?.shotLight); }
      catch (e) { if (!shotRig.failed) { shotRig.failed = true; console.error('gfx: shot light', e); } shotRig.clear(); }
      enter(null);
      let nb = 0;
      if (L.beam > 0 && shafts.length) {
        const near = shafts.length > 4 ? [...shafts].sort((a, b) => a.b.distanceToSquared(focusPt) - b.b.distanceToSquared(focusPt)) : shafts;
        for (const s of near) {
          if (nb >= 4) break; const k = s.base * s.light * L.beam; if (k <= 0 || s.a.distanceToSquared(s.b) < .01) continue;
          const soft = 1 - L.beamHard; U.gBeamA.value[nb].set(s.a.x, s.a.y, s.a.z, s.r0 * (1 + .2 * soft)); U.gBeamB.value[nb].set(s.b.x, s.b.y, s.b.z, s.r1 * (1 + .3 * soft));
          if (s.fixed) U.gBeamC.value[nb].set(s.col.r * k, s.col.g * k, s.col.b * k, L.beamSpill); else U.gBeamC.value[nb].set(L.sunCol[0] * k, L.sunCol[1] * k, L.sunCol[2] * k, L.beamSpill);
          nb++;
        }
      }
      U.gShape.value.y = nb;

      const exposure = L.exposure * Math.max(0, 1 + (p.exposure || 0)); R.exposure = exposure;
      // cutscenes take the film's full grade; play keeps a gentler share of it
      const cineWant = !f.g || f.g.cine || (p.bars || 0) > .5 || f.shot?.cine ? 1 : 0;
      cineK = cut || Math.abs(cineWant - cineK) < .01 ? cineWant : damp(cineK, cineWant, 3 / TUNE.fitEaseSec, Math.max(rdt, el));
      if (shotRig.grade !== gradeOf) { gradeOf = shotRig.grade; gradeTo = shotGrade(gradeOf, rgb); }
      easeGrade(cut ? 1 : 1 - Math.exp(-Math.max(rdt, el) * 4));
      // a burst of fire or magic should light the frame, so the meter holds while it lasts
      let burst = 0;
      if (lights.passing.length) for (const e of lights.list) if (e.on && e.d.passing && e.pos.distanceTo(camera.position) < 60) burst = Math.max(burst, Math.min(1, Math.max(0, (e.l.intensity - 15) / 40)));
      burstK = cut || burst > burstK ? burst : damp(burstK, burst, 1.5, Math.max(rdt, el));
      const flash = (p.flash || 0) * (R.settings.flash ?? 1);
      enter('main');

      if (!usePost) {
        renderer.toneMappingExposure = Math.max(0, exposure * (1 - (p.fade || 0)) + flash + (p.white || 0) * 3);
        renderer.setRenderTarget(null); renderer.render(scene, camera); enter(null); fresh = false; return;
      }
      if (TUNE.on.reflections && refl.items.length && !held) { enter('reflect'); refl.render(R.width, R.height, c => { for (const h of reflHooks) h(true, c); }, () => { for (const h of reflHooks) h(false); }); enter('main'); }
      const ov = R.overlay && R.q.level >= 2 && floatRT && R.overlay.active() ? R.overlay : null;
      if (ov) ov.object.visible = false;
      // clear water draws after everything else so that it can refract what lies behind it
      const late = R.q.level >= 2 && TUNE.on.refraction && R.late.size ? lateList() : null;
      if (late) for (const m of late) m.visible = false;
      const tOn = taa.on;
      if (tOn) {
        // frames skipped in between leave nothing to follow
        post.begin(camera, cut || el > dt + .02, !!o.capture);
        const live = !taa.seed;
        taaInfo.frame = taa.phase % 64; taaInfo.phase = phaseOf(taa.phase); taaInfo.scale = 1 / taa.ratio;
        if (live) { U.gTaa.value.set(taaInfo.frame, taaInfo.phase, 1, TUNE.taaLodBias - .7 * Math.log2(Math.max(1, taa.ratio))); taa.apply(camera); }
        else U.gTaa.value.set(0, 0, 0, 0);
        track = velocity.on;
      }
      renderer.setRenderTarget(post.target);
      try { renderer.render(scene, camera); } finally { track = false; }
      if (late) {
        grab();
        for (const m of late) { m.visible = true; m.layers.set(LATE); }
        for (const l of sceneLights) l.layers.enable(LATE);
        R.grab.on.value = 1; camera.layers.set(LATE); renderer.autoClear = false; scene.matrixWorldAutoUpdate = false;
        renderer.setRenderTarget(post.target); draw.call(renderer, scene, camera);
        renderer.autoClear = true; scene.matrixWorldAutoUpdate = true; camera.layers.set(0); R.grab.on.value = 0;
        for (const m of late) m.layers.set(0);
      }
      if (ov) {
        // effects that fade against scene depth draw afterwards, reading a copy of it
        ov.object.visible = true;
        if (tOn) taa.grabOpaque(post.target);
        const w = R.width >> 1, h = R.height >> 1;
        if (!depthCopy) depthCopy = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
        else if (depthCopy.width !== w || depthCopy.height !== h) depthCopy.setSize(w, h);
        blit(post.depth, null, depthCopy);
        ov.depth(depthCopy.texture, R.width, R.height, camera.near, camera.far);
        const home = ov.object.parent; ovScene.add(ov.object);
        renderer.autoClear = false; renderer.setRenderTarget(post.target); renderer.render(ovScene, camera); renderer.autoClear = true;
        home.add(ov.object); ov.depth(null);
      }
      if (tOn) { taa.restore(camera); U.gTaa.value.z = 0; U.gTaa.value.y = 0; }

      enter('post');
      const tf = f.focus || 6, tb = f.blur || 0;
      focusNow = cut ? tf : damp(focusNow, tf, TUNE.dofFocusPerSec, rdt); blurNow = cut ? tb : damp(blurNow, tb, 6, rdt);

      shaftOut.length = 0;
      for (const s of shafts) { if (!s.fixed) s.col.setRGB(L.sunCol[0], L.sunCol[1], L.sunCol[2]).multiplyScalar(Math.min(3, .6 + L.sunI * .6)); s.k = s.base * L.shaftK; if (s.k > 0) shaftOut.push(s); }
      if (shaftOut.length > 8) shaftOut.sort((a, b) => a.a.distanceToSquared(camera.position) - b.a.distanceToSquared(camera.position));
      hazeOut.length = 0;
      for (const h of hazes) {
        if (hazeOut.length >= 4) break; tmpV.copy(h.pos); const d = tmpV.distanceTo(camera.position); tmpV.project(camera);
        if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.3 || Math.abs(tmpV.y) > 1.3) continue;
        hazeOut.push(new THREE.Vector4(tmpV.x * .5 + .5, tmpV.y * .5 + .5, Math.min(.6, h.r / d * camera.projectionMatrix.elements[5] * .5), d - h.r));
      }
      const cs = cascades(), sm = cs[cs.length - 1];
      post.render({ camera, look: L, post: p, dt: rdt, cut, focus: focusNow, blur: blurNow, sunDir: lightDir, sunCol, shadow: sm?.shadow.map ? (cs[0].shadow.map && nearR > 6 && L.interior ? cs[0].shadow : sm.shadow) : null,
        shutter: tOn && TUNE.on.motionBlur ? shutter(rdt, (R.settings.motion ?? 1) * (R.settings.motionBlur ?? 1), p.slow || 0) : 0, camBlur: f.shot && f.shot.mode !== 'follow' ? 1 : TUNE.motionBlurPlayCam, sharpen: R.settings.sharpen,
        cine: cineK, grade: gradeNow, burst: burstK, spare: L.fitK > 0 ? shotRig.framed(f, cut, Math.max(rdt, el)) : null,
        volRange: L.interior ? 30 : 50, subject: shotRig.active, shafts: shaftOut, halos: lights.halos, haze: hazeOut, time: R.time, exposure, flash });
      enter(null); fresh = false;
    },
    // Gather several jittered frames of one held moment, for stills.
    converge(f = last, n) {
      if (!taa.on || lost || !f) return;
      n = Math.round(n ?? TUNE.taaSettleFrames); if (n <= 0) return;
      const g = { ...f, dt: 0, rdt: 0, cut: false, still: 1, hold: true };
      if (!taa.valid || fresh) R.render(g);
      const keep = JSON.stringify(passes), c = info.calls, t = info.triangles, mv = velocity.count;
      taa.still = 0; taa.phase = 0;
      try { for (let i = 0; i < n; i++) { taa.quiet = i < n - 1; R.render(g); } }
      finally { taa.still = -1; taa.quiet = false; taa.restore(camera); Object.assign(passes, JSON.parse(keep)); info.calls = c; info.triangles = t; velocity.count = mv; }
    },
    async ready() { await Promise.all([lib.ready(), to && sky.load(to)]); if (sky.dirty) sky.bake(); if (giDirty && gi.grid) { giDirty = false; gi.bake(giLight(), true); } gi.flush(); gi.update(1); },
    trim() { lib.trim(1); refl.free(); renderer.renderLists.dispose(); },
    // `calls` and `tris` count the main pass, which is what set budgets measure; `total` adds shadows, reflections and post.
    stats: () => ({ calls: passes.main.calls, tris: passes.main.tris, total: { calls: info.calls, tris: info.triangles }, passes: Object.fromEntries(Object.entries(passes).map(([k, v]) => [k, { ...v }])), tier: R.tier, scale: +dyn.toFixed(2), ...(taa.on ? { taa: { inner: [R.width, R.height], moving: velocity.count } } : {}), programs: renderer.info.programs?.length, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, light: R.lightId, ...lib.count() }),
    dispose() { shotRig.dispose(); velocity.dispose(); post.dispose(); refl.free(); grabRT?.dispose(); depthCopy?.dispose(); gi.clear(); renderer.dispose(); },
  });
  function measure() {
    try {
      R.setAlbedo = setAlbedo(setRoot);
      if (R.groundLib) { const a = albedoOf({ color: new THREE.Color(1, 1, 1), userData: { lib: R.groundLib } }), g = a[0] * .2126 + a[1] * .7152 + a[2] * .0722; R.setAlbedo = R.setAlbedo ? Math.sqrt(g * R.setAlbedo) : g; }
    } catch { R.setAlbedo = null; }
    return R.setAlbedo;
  }
  let cover = null;
  function dropCover() { cover?.dispose(); cover = null; U.gCoverMap.value = open; U.gCover2.value.z = 0; }
  function buildCover(d) {
    dropCover();
    const y = R.look.underY ?? R.underY;
    if (y === undefined || y === null || d.terrain || R.env.under?.cover === false || !d.colliders?.length) return;
    const b = d.bounds || [-50, -20, -50, 50, 50, 50], u = R.underBox || [b[0], b[2], b[3], b[5]];
    const list = []; for (const c of d.colliders) { try { list.push(collider(c)); } catch {} }
    const M = coverMap(list, y, [Math.max(u[0], b[0] - 20), Math.max(u[1], b[2] - 20), Math.min(u[2], b[3] + 20), Math.min(u[3], b[5] + 20)]);
    if (!M) return;
    cover = new THREE.DataTexture(M.data, M.nx, M.nz); cover.minFilter = cover.magFilter = THREE.LinearFilter; cover.needsUpdate = true;
    U.gCoverMap.value = cover; U.gCover.value.set(M.x0, M.z0, 1 / M.w, 1 / M.d); U.gCover2.value.set(M.y, M.span, 1, R.look.coverK);
  }
  let envOf = null, depthCopy = null, copyQuad = null, grabRT = null; const cubeProbes = [], ovScene = new THREE.Scene();
  function blit(depth, color, target) {
    if (!copyQuad) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      copyQuad = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: null }, c: { value: null }, k: { value: new THREE.Vector3() } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: 'uniform sampler2D t, c; uniform vec3 k; varying vec2 vUv; void main(){ float d = texture2D(t, vUv).x; gl_FragColor = k.x > 0. ? vec4(min(texture2D(c, vUv).rgb, vec3(60.)), min(k.y * k.z / (k.z - d * (k.z - k.y)), 6000.)) : vec4(d, 0., 0., 1.); }' }));
      copyQuad.frustumCulled = false;
    }
    const u = copyQuad.material.uniforms; u.t.value = depth; u.c.value = color; u.k.value.set(color ? 1 : 0, camera.near, camera.far);
    renderer.setRenderTarget(target); renderer.render(copyQuad, camera);
  }
  // Colour and view depth of the opaque scene, for refraction.
  const LATE = 30, lateOut = [], lateFr = new THREE.Frustum(), lateM = new THREE.Matrix4(), lateS = new THREE.Sphere();
  R.late = new Set(); R.grab = { tex: { value: null }, on: { value: 0 }, px: { value: new THREE.Vector4() } };
  function lateList() {
    lateOut.length = 0; lateFr.setFromProjectionMatrix(lateM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of R.late) {
      let o = m; while (o && o.visible && o !== scene) o = o.parent; if (o !== scene) continue;
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      if (lateFr.intersectsSphere(lateS.copy(g.boundingSphere).applyMatrix4(m.matrixWorld))) lateOut.push(m);
    }
    return lateOut.length ? lateOut : null;
  }
  function grab() {
    const k = R.q.level >= 3 ? 1 : .5, w = Math.max(1, (R.width * k) | 0), h = Math.max(1, (R.height * k) | 0);
    if (!grabRT) grabRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    else if (grabRT.width !== w || grabRT.height !== h) grabRT.setSize(w, h);
    blit(post.depth, post.target.texture, grabRT);
    R.grab.tex.value = grabRT.texture; R.grab.px.value.set(1 / R.width, 1 / R.height, camera.near, camera.far);
  }

  canvas.addEventListener?.('webglcontextlost', e => { e.preventDefault(); lost = true; });
  canvas.addEventListener?.('webglcontextrestored', () => { lost = false; post.free(); refl.free(); sky.restore(); for (const L of [sun, far]) L.shadow.map = null; R.setTier(R.tier); });

  R.setTier(tier0); R.setLight('neutral'); sky.bake();
  return R;
}

const safeJson = s => { try { return JSON.parse(s); } catch { return s === 'false' ? false : { kind: s }; } };
// What survives from a set's env when a scene switches it to another mood.
function persistent(env) {
  const o = {};
  for (const k of ['interior', 'wind', 'under', 'ember']) if (env[k] !== undefined) o[k] = env[k];
  if (env.sun && (env.sun.dir || env.sun.azimuth !== undefined)) o.sun = env.sun.dir ? { azimuth: Math.atan2(env.sun.dir[0], env.sun.dir[2]) * 180 / Math.PI } : { azimuth: env.sun.azimuth };
  if (env.keep) Object.assign(o, env.keep === true ? env : Object.fromEntries(env.keep.map(k => [k, env[k]])));
  return o;
}
