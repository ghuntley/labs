// The renderer: loads a set, lights it and draws each frame.
import * as THREE from './three.js';
import { pack, setAniso, residency, nextScene, trimTextures, resident } from './assets.js';
import { G, SURF, surface, loadNoise, installFog, fogU, lampU, matQuality, clearGlass, avgColor } from './materials.js';
import { buildClutter, Contacts } from './clutter.js';
import { decode, toGeometry, Volume, Batch } from './geo.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { LOOKS, INSIDE, insideFor } from './looks.js';
import { META } from './meta.js';
import { actorQuality, actorLight } from '../cast/actor.js';
import { packOf, CARS } from '../core/ext.js';
import { buildLand, signMesh } from './land.js';
import { buildBackdrop } from './backdrop.js';
import { buildTrees, leafMaterial } from './flora.js';
import { FX } from './fx.js';
import { installHooks, TEMPORAL, MARKS } from './hooks.js';
import { SCATTER, Scatter } from './scatter.js';
import { SCENE, publish, installSceneLight } from './scenelight.js';
import * as castHost from '../cast/fig/host.js';
import { TUNE } from './tuning.js';
import { ShotLight } from './shotlight.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.4, maxH: 270, mat: 0, shadow: 0, post: false, lights: 1, grass: 0, flora: 0.2, fx: 0.3, morphs: false, aniso: 1, clutter: 0 },
  low: { name: 'Low', scale: 0.6, maxH: 540, mat: 1, shadow: 0, post: true, ao: 6, aoDiv: 3, contact: 0, vol: 0, volLights: 2, dof: 8, bloom: 3, msaa: 0, fxaa: true, lights: 2, grass: 0, flora: 0.4, fx: 0.4, morphs: 'few', aniso: 2, clutter: 0.3 },
  medium: { name: 'Medium', scale: 0.8, maxH: 720, mat: 2, shadow: 1024, post: true, ao: 8, contact: 6, vol: 10, volLights: 3, dof: 12, rays: false, bloom: 4, msaa: 0, fxaa: true, face: 512, lights: 3, grass: 0.35, flora: 0.7, fx: 0.7, morphs: true, aniso: 4, clutter: 0.6, probe: 64 },
  high: { name: 'High', scale: 1, maxH: 1080, mat: 3, shadow: 2048, post: true, ao: 12, contact: 10, gi: true, vol: 20, volLights: 5, dof: 20, rays: true, bloom: 5, msaa: 4, taa: true, blur: 10, face: 1024, scatter: 11, lights: 5, grass: 1, flora: 1, fx: 1, morphs: true, aniso: 8, clutter: 1, probe: 128 },
  ultra: { name: 'Ultra', scale: 1.25, maxH: 1440, mat: 3, shadow: 4096, post: true, ao: 16, contact: 14, gi: true, vol: 32, volLights: 6, dof: 28, rays: true, bloom: 6, msaa: 4, taa: true, blur: 14, face: 2048, scatter: 17, lights: 6, grass: 1.6, flora: 1.3, fx: 1.2, morphs: true, aniso: 8, clutter: 1, probe: 256 },
};

// Switches for comparing and debugging: ?taa=0|1, ?upscale=0.67, ?blur=0, ?light=0, ?sss=0|1.
export function switches(search = globalThis.location?.search || '') {
  const p = new URLSearchParams(search), o = {};
  for (const k of ['taa', 'upscale', 'blur', 'light', 'sss']) if (p.has(k)) { const v = parseFloat(p.get(k)); o[k] = Number.isFinite(v) ? v : 1; }
  return o;
}
function tierFor(q, sw) {
  if (sw.taa === undefined && sw.blur === undefined && sw.sss === undefined) return q;
  const t = { ...q };
  if (sw.sss !== undefined && t.post) { t.scatter = sw.sss > 0 ? t.scatter || 11 : 0; if (t.scatter && !t.taa) t.msaa = 0; }
  if (sw.taa !== undefined && t.post) { t.taa = !!sw.taa; if (t.taa) t.blur ||= 8; }
  if (sw.blur === 0) t.blur = 0;
  return t;
}

// Haze takes half its colour from the sky's horizon, unless the look fixes its own share (`fogOwn`).
function fogFor(look, info) {
  if (look.night || !info) return;
  const k = look.fogOwn ?? 0.4, s = look.fogOwn === undefined ? 0.5 : 1 - k;
  look.fogCol = info.hor.map((c, i) => Math.min(c, 0.9) * look.skyI * s + look.fogCol[i] * k);
}

let PROPS = null;
// Surfaces are loaded as scenes call for them.
const surf = m => (m === 'leaf' ? leafMaterial() : surface(m));
const propSurf = async m => { const P = PROPS, lv = P.level, mat = await surf(m); if (P.level === lv) P.M[m] = mat; return mat; };
const stand = new THREE.MeshBasicMaterial({ visible: false });

// Loads the packs holding any prop named in `within`, and their surfaces.
export async function loadProps(within) {
  const P = PROPS || (PROPS = makeProps());
  if (P.level !== matQuality.level) { P.level = matQuality.level; P.M = {}; }
  const names = [];
  const walk = (o, depth) => {
    if (typeof o === 'string') { if (o.length < 40 && P.has(o)) names.push(o); }
    else if (o && typeof o === 'object' && depth < 12) for (const k in o) walk(o[k], depth + 1);
  };
  walk(within, 0);
  await Promise.all([...new Set(names.map(packOf))].map(P.open));
  const mats = new Set();
  for (const n of names) for (const g of P.get(n)) mats.add(g.m);
  await Promise.all([...mats].map(propSurf));
  return P;
}
function makeProps() {
  const cache = {}, src = {}, cars = {}, open = {};
  const get = name => {
    if (cache[name]) return cache[name];
    const car = name.endsWith('_s') && cars[name.slice(0, -2)];
    if (car) {
      const out = get(name.slice(0, -2)).slice();
      for (const [x, y, z] of car.w) for (const g of get(car.wheel || 'wheel')) {
        const pos = new Float32Array(g.pos.length);
        for (let i = 0; i < pos.length; i += 3) { pos[i] = g.pos[i] * car.r + x; pos[i + 1] = g.pos[i + 1] * car.r + y; pos[i + 2] = g.pos[i + 2] * car.r + z; }
        out.push({ ...g, pos });
      }
      return (cache[name] = out);
    }
    return src[name] ? (cache[name] = decode(src[name][0], src[name][1])) : [];
  };
  const load = k => (open[k] ||= pack(`props/${k}.bin`).then(async d => {
    for (const n in d.props) if (packOf(n) === k) src[n] = [d, d.props[n]];
    Object.assign(cars, d.cars);
    for (const n in d.cars) { const w = packOf(d.cars[n].wheel || 'wheel'); if (w && w !== k) await load(w); }
  }).catch(e => { delete open[k]; throw e; }));
  return { get, has: n => !!packOf(n), open: load, cars, M: {}, geos: {}, level: matQuality.level };
}
export const isCar = n => CARS.has(n) && !!PROPS?.cars[n];

// A movable copy of a prop.
export function propMesh(name, { shadow = true, own = false } = {}) {
  const P = PROPS, grp = new THREE.Group(); grp.name = name;
  const list = P.get(name);
  if (!list.length && P.has(name)) { loadProps([name]).then(() => { if (P.get(name).length) grp.add(...propMesh(name, { shadow, own }).children); }).catch(() => {}); return grp; }
  const geos = P.geos[name] || (P.geos[name] = list.map(g => ({ m: g.m, g: toGeometry(g) })));
  for (const { m, g } of geos) {
    let mat = P.M[m] && resident(P.M[m]) ? P.M[m] : stand;
    if (own && m === 'headlamp') { mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 4, 4) }); }
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadow && !SURF[m]?.unlit; mesh.receiveShadow = true; mesh.userData.m = m; grp.add(mesh);
    if (mat === stand) propSurf(m).then(s => { if (mesh.material === stand) mesh.material = s; }).catch(() => {});
  }
  return grp;
}

export function carMesh(name, lit = false) {
  const c = PROPS.cars[name], grp = new THREE.Group(); grp.add(propMesh(name, { own: lit }));
  grp.userData.wheels = c.w.map(([x, y, z]) => { const w = new THREE.Group(); w.position.set(x, y, z); const m = propMesh(c.wheel || 'wheel'); m.scale.setScalar(c.r); w.add(m); grp.add(w); return w; });
  grp.userData.car = c; return grp;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const propMatrix = e => { const o = e[6] || {}; return _m.compose(_p.set(e[1], e[2], e[3]), _q.setFromEuler(_e.set(o.rx || 0, e[4], o.rz || 0, 'YXZ')), _s.setScalar(e[5])); };

export class View {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.qname = quality; this.sw = switches(); this.q = tierFor(QUALITY[quality] || QUALITY.high, this.sw);
    const q = this.q;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !q.post, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!window.__capture });
    r.autoClear = true; r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap;
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    installHooks(); installFog(); installSceneLight(); setAniso(Math.min(q.aniso, r.capabilities.getMaxAnisotropy()));
    residency(r, q.mat === 1 || q.mat === 2); matQuality.level = q.mat; actorQuality.simple = q.mat === 0; actorQuality.morphs = q.morphs; actorQuality.shadows = q.shadow > 0; actorQuality.msaa = !!q.msaa && !q.taa;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x888888, 0.005);
    this.cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.08, 1500); this.scene.add(this.cam);
    this.sky = new Sky(r, q.mat > 2); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    if (q.shadow) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2; }
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0); this.scene.add(this.hemi);
    this.pool = []; for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffaa66, 0, 10, 1.6); this.scene.add(l); this.pool.push(l); }
    this.spot = new THREE.SpotLight(0xfff0d8, 0, 40, 0.5, 0.5, 1.2); this.scene.add(this.spot, this.spot.target);
    MARKS.auto = this.sw.sss > 0 ? Math.min(1, this.sw.sss) : TUNE.scatterAuto; MARKS.hair = TUNE.taaHairSteady; MARKS.groom = TUNE.taaGroomSteady;
    this.post = q.post && hdr ? new Post(r, q) : null;
    if (!this.post) { r.toneMapping = THREE.ACESFilmicToneMapping; MARKS.on = false; Scatter.off(); TEMPORAL.on = false; }
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.fx = new FX(this);
    this.contacts = new Contacts(); this.scene.add(this.contacts.mesh); this.blank = G.tVol.value;
    this.time = 0; this.grade = { fade: 0, flash: 0, hurt: 0, dof: 0, focus: 3, bars: 0, mem: 0, exp: 1, sat: 1 };
    this.focus = new THREE.Vector3(); this.sunDir = new THREE.Vector3(0, 1, 0); this.extraLights = [];
    this.upscale = this.sw.upscale || 1; this.flow = null; this.comfort = { shake: 1, flash: 1, motion: 1 };
    // actorQuality.taa tells the cast that dithered coverage will be resolved over frames
    actorQuality.taa = !!this.post?.taa;
    // the same state for code that has no hold of the view
    this.temporal = actorQuality.temporal = TEMPORAL;
    this.scatter = actorQuality.scatter = SCATTER;
    this.sceneLight = actorLight.scene = SCENE;
    if (this.post?.taa) { this.settle = n => this.converge(n); this.settleFrames = TUNE.taaSettleFrames; }
    this.rig = new ShotLight(this); this.shotLights = this.rig.on;
    this.resize();
  }

  // The camera has cut: nothing gathered from earlier frames applies.
  cut() { this.post?.taa?.cut(); this.cutNow = true; }

  // Gathers more frames of the moment just drawn, for a still.
  converge(n = TUNE.taaSettleFrames) {
    const T = this.post?.taa, L = this.last; if (!T || !L) return;
    n = Math.max(1, Math.min(48, Math.round(n || TUNE.taaSettleFrames)));
    if (T.up) n = Math.min(48, Math.round(n * Math.min(2, T.ratio * T.ratio)));
    const sm = this.r.shadowMap, auto = sm.autoUpdate; sm.autoUpdate = false;
    T.still = T.valid ? 1 : 0;
    try { for (let i = 0; i < n; i++) { T.quiet = i < n - 1; this.post.render(this.scene, this.cam, L.sp, L.amt, this.time, L.light, 0); } }
    finally { T.still = -1; T.quiet = false; sm.autoUpdate = auto; }
  }
  async init() { await Promise.all([loadNoise(), loadProps()]); }

  resize(w = window.innerWidth, h = window.innerHeight) {
    // under temporal upscaling the canvas keeps its size and only the scene is drawn smaller
    const up = !!this.post?.taa;
    let s = Math.min(window.devicePixelRatio || 1, 2) * this.q.scale * (up ? 1 : this.dynScale || 1);
    const short = Math.min(w, h); if (short * s > this.q.maxH) s = this.q.maxH / short;
    if (this.fixed) { w = this.fixed[0]; h = this.fixed[1]; s = 1; }
    let k = up ? Math.min(1, Math.max(TUNE.taaMinScale, (this.fixed ? 1 : this.dynScale || 1) * (this.upscale || 1))) : 1;
    if (k > 0.97) k = 1;
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.W && H === this.H && k === this.inner) return;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    if (this.post) this.post.setSize(W, H, k);
    this.W = W; this.H = H; this.inner = k;
  }

  clear() {
    this.world.traverse(o => { if (o.userData.own) { if (!o.userData.keepGeo) o.geometry?.dispose(); if (o.userData.ownMat) o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    this.set?.vol?.dispose(); G.tVol.value = G.tDir.value = this.blank; G.uWear.value.w = 0; G.uProbe.value.w = 0; this.contacts.begin(); this.contacts.end();
    this.world.clear(); this.dyn.clear(); this.fx.clear(); this.extraLights = []; this.spot.intensity = 0; this.set = null; this.land = null; this.flora = null; this.backdrop = null;
    this.rig?.clear(); this.post?.taa?.clear(); this.flow = null; this.last = null; this.cutNow = true;
  }

  async load(name, lookName = 'day', opts = {}) {
    const d = await pack(`sets/${name}.bin`);
    nextScene();
    await loadProps(d.props.map(e => e[0]));
    this.clear();
    const look = { ...LOOKS[lookName] || LOOKS.day, ...(opts.look || {}) };
    const indoor = !d.hf;
    const ins = indoor ? { ...INSIDE[opts.inside || insideFor(lookName)], ...(opts.ins || {}) } : null;
    this.look = look; this.lookName = lookName; this.ins = ins; this.indoor = indoor; this.opts = opts;
    const groups = decode(d);
    const vol = d.vol ? new Volume(d.vol, d.v.vol) : null;
    const batch = new Batch(); batch.add(groups, null);
    const tagged = {};
    for (const e of d.props) {
      const o = e[6] || {};
      if (o.t) {
        let g;
        if (vol) { const b = new Batch(); b.add(PROPS.get(e[0]), propMatrix(e), { vol, tint: o.c }); g = new THREE.Group(); for (const { m, g: geo } of b.build()) { const me = new THREE.Mesh(geo, PROPS.M[m]); me.castShadow = me.receiveShadow = true; me.userData.own = true; g.add(me); } }
        else { g = propMesh(e[0]); g.applyMatrix4(propMatrix(e)); }
        (tagged[o.t] = tagged[o.t] || []).push(g); this.world.add(g);
      } else batch.add(PROPS.get(e[0]), propMatrix(e), { vol, tint: o.c });
    }
    for (const t in d.parts || {}) {
      const b = new Batch(); b.add(decode(d, d.parts[t]), null); const g = new THREE.Group();
      for (const { m, g: geo } of b.build()) { const me = new THREE.Mesh(geo, await surf(m)); const em = !!SURF[m]?.unlit; me.castShadow = !em; me.receiveShadow = !em; me.userData.own = true; g.add(me); }
      (tagged[t] = tagged[t] || []).push(g); this.world.add(g);
    }
    const built = batch.build();
    await Promise.all(built.map(async ({ m, g }) => {
      let mat = await surf(m);
      if (m === 'pane' && d.view) mat = this.glassMat || (this.glassMat = clearGlass(0x101418, 0.08));
      const me = new THREE.Mesh(g, mat); me.userData.own = true; me.userData.m = m;
      if (m === 'decal') { me.receiveShadow = true; me.renderOrder = 1; me.visible = this.q.mat > 0; this.world.add(me); return; }
      const emis = !!SURF[m]?.unlit || ['lamp', 'pane', 'glass', 'clear'].includes(m);
      me.castShadow = !emis && m !== 'window' && !SURF[m]?.cut; me.receiveShadow = !emis;
      if (SURF[m]?.cut) me.renderOrder = 1;
      if (indoor && me.castShadow) { me.material.shadowSide = THREE.DoubleSide; }
      this.world.add(me);
    }));
    this.set = { name, d, vol, tagged, lights: d.lights.map(l => (l.t ? { ...l } : l)) };
    this.rig.load(groups);
    // Lights that belong to a tag follow a hidden marker the stage switches with the rest of that tag's dressing.
    for (const l of this.set.lights) if (l.t) { l.gate = new THREE.Object3D(); (tagged[l.t] = tagged[l.t] || []).push(l.gate); }
    G.uWear.value.set(d.wear ?? 0.5, indoor ? 1 : 0, 0, vol ? 1 : 0);
    if (vol) { const t = vol.textures(); G.tVol.value = t.vol; G.tDir.value = t.dir; G.uVolLo.value.set(...t.lo); G.uVolK.value.set(...t.k); }
    this.ground = indoor ? null : avgColor(d.hf.layers[0]);

    // sun direction
    let sunA = opts.sun || d.sun || look.sun;
    if (indoor && !opts.sun && !d.sun) {
      // aim the sun in through the largest run of glazing
      const pg = groups.find(g => g.m === 'pane') || groups.find(g => g.m === 'glass');
      if (pg) { const acc = {}; for (let i = 0; i < pg.nor.length; i += 3) { const k = Math.round(Math.atan2(-pg.nor[i], -pg.nor[i + 2]) * 4); acc[k] = (acc[k] || 0) + 1; }
        const k = Object.keys(acc).sort((a, b) => acc[b] - acc[a])[0]; sunA = [Math.max(22, Math.min(35, look.sun[0])), k / 4 * 180 / Math.PI + 25]; }
    }
    const [el, az] = sunA.map(a => a * Math.PI / 180);
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const info = META.sky[look.sky];
    fogFor(look, info);
    const env = await this.sky.apply(look, this.sunDir, lookName + sunA, indoor ? (d.env || 'room') : null);
    this.scene.environment = this.env = env;
    this.sunA = sunA; this.applyLook(opts);

    if (!indoor) {
      this.land = await buildLand(this, d, opts);
      this.flora = await buildTrees(this, d, opts);
      if (d.view) await buildBackdrop(this, d, opts);
    } else {
      if (d.view) await buildBackdrop(this, d, opts);
      for (const sg of d.signs || []) this.world.add(signMesh(...sg));
    }
    if (d.v.bits) await buildClutter(this, d.v.bits, vol);
    trimTextures();
    for (const f of d.fx) this.fx.add(f);
    if (indoor) this.capture();
    if (look.rain && !indoor) this.fx.weather('rain');
    if (opts.weather) this.fx.weather(opts.weather);
    return this.set;
  }

  // Change the light on the set already standing.
  async relight(lookName) {
    const set = this.set; if (!set) return;
    const n = this.relit = (this.relit || 0) + 1;
    const d = set.d, opts = this.opts, look = { ...LOOKS[lookName] || LOOKS.day, ...(opts.look || {}) };
    const sunA = this.indoor ? this.sunA : (opts.sun || d.sun || look.sun);
    const [el, az] = sunA.map(a => a * Math.PI / 180), dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    const info = META.sky[look.sky];
    fogFor(look, info);
    const env = await this.sky.apply(look, dir, lookName + sunA, this.indoor ? (d.env || 'room') : null, () => set === this.set && n === this.relit);
    if (!env || set !== this.set || n !== this.relit) return;
    this.sunDir.copy(dir); this.scene.environment = this.env = env; this.look = look; this.lookName = lookName;
    if (this.indoor) this.ins = { ...INSIDE[opts.inside || insideFor(lookName)], ...(opts.ins || {}) };
    this.applyLook(opts); this.backdrop?.relight();
    if (this.indoor) this.capture();
  }

  // Photographs the lit room from its middle for reflections.
  capture() {
    const { d, vol } = this.set; if (!this.q.probe || !vol || !this.post) return;
    const b = d.bounds || [vol.lo[0], vol.lo[2], vol.lo[0] + vol.size[0], vol.lo[2] + vol.size[2]], H = Math.min(d.H || vol.size[1], 12);
    const at = d.probe ? new THREE.Vector3(...d.probe) : new THREE.Vector3((b[0] + b[2]) / 2, Math.min(1.6, H * 0.5), (b[1] + b[3]) / 2);
    const [a, c] = vol.sample(at.x, at.y, at.z), A = G.uBake.value, B = G.uBake2.value;
    const fill = G.uProbeE.value.clone(), keep = this.focus.clone(); this.focus.copy(at); this.placeSun(); this.updateLights();
    const hide = [this.dyn, this.contacts.mesh, this.fx.add_.mesh, this.fx.alpha.mesh, ...this.fx.objs.filter(o => o.visible)];
    hide.forEach(o => (o.visible = false));
    const env = this.sky.probe(this.scene, at, this.q.probe);
    hide.forEach(o => (o.visible = true)); this.focus.copy(keep);
    this.scene.environment = env; this.scene.environmentIntensity = 1;
    G.uProbe.value.set(at.x, at.y, at.z, 1); G.uProbeLo.value.set(b[0] - 0.2, -0.05, b[1] - 0.2); G.uProbeHi.value.set(b[2] + 0.2, Math.max(H, d.H || 0), b[3] + 0.2);
    G.uProbeE.value.set(A.r * a + B.r * c, A.g * a + B.g * c, A.b * a + B.b * c).multiplyScalar(0.8);
    G.uFillL.value.copy(fill).multiplyScalar(Math.PI * 0.8);
  }

  applyLook(opts = {}) {
    const L = this.look, I = this.ins, simple = this.q.mat === 0;
    G.uProbe.value.w = 0; if (this.env) this.scene.environment = this.env;
    this.sun.color.setRGB(...L.sunCol);
    this.sun.intensity = I ? L.sunI * I.sun * 1.3 * (this.q.shadow || simple ? 1 : 0.25) : L.sunI; // unshadowed sun would flood a room
    this.sun.visible = true;
    G.uSunDir.value.copy(this.sunDir); G.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(this.sun.intensity);
    G.uWet.value = I ? 0 : (L.wet || 0);
    const ext = I ? (opts.shadowExt || 14) : (opts.shadowExt || (this.q.shadow < 2048 ? 24 : 32)); this.shadowExt = ext;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
    const fog = this.scene.fog;
    if (I) {
      this.scene.environmentIntensity = I.amb * 1.6;
      G.uAmb.value = 0.8;
      G.uBake.value.setRGB(...I.bake).multiplyScalar(I.bakeI * 3);
      G.uBake2.value.setRGB(...(I.lamp || [1.0, 0.68, 0.4])).multiplyScalar(I.lampI * 3);
      lampU.uPane.value.setRGB(...I.pane); lampU.uLamp.value = I.lampsOn ?? (I.lampI >= 1 ? 1 : 0.3);
      fog.color.setRGB(0.02, 0.02, 0.02); fog.density = 0; fogU.fogX.value.set(0, 0.05, 0, 0); fogU.fogSun.value.setRGB(0, 0, 0);
      this.hemi.intensity = simple ? 1.2 : 0; this.hemi.color.setRGB(...I.bake); this.hemi.groundColor.setRGB(0.3, 0.25, 0.2);
      if (simple) this.hemi.intensity = I.sun ? 1.6 : 0.9;
      actorLight.uFill.value.setRGB(0.03, 0.03, 0.035); actorLight.uRim.value.setRGB(0.04, 0.04, 0.05);
      if (!this.set?.vol) actorLight.uFill.value.setRGB(0.1, 0.1, 0.1);
      const avg = META.sky[this.set?.d.env || 'room'].avg, e = this.scene.environmentIntensity;
      G.uProbeE.value.set(avg[0] * e, avg[1] * e, avg[2] * e);
      G.uBounce.value.setRGB(0, 0, 0); G.uRimL.value.setRGB(0, 0, 0);
      this.lightK = I.lampI;
    } else {
      this.scene.environmentIntensity = L.env;
      G.uAmb.value = 1; G.uBake.value.setRGB(0, 0, 0); G.uBake2.value.setRGB(0, 0, 0);
      lampU.uLamp.value = L.lamps ? 1 : 0; lampU.uPane.value.setRGB(0.2, 0.2, 0.2);
      fog.color.setRGB(...L.fogCol); fog.density = L.fog;
      fogU.fogX.value.set(opts.fogBase || 0, L.fogH || 0.03, L.fog * 0.1, 0.95);
      fogU.fogSun.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.01 : L.sunI * (L.fogSun ?? 0.05)); fogU.fogSunDir.value.copy(this.sunDir);
      const avg = L.night ? (L.fill || [0.1, 0.13, 0.2]) : META.sky[L.sky].avg;
      this.hemi.color.setRGB(...avg); this.hemi.groundColor.setRGB(avg[0] * 0.4, avg[1] * 0.38, avg[2] * 0.3); this.hemi.intensity = simple ? 2.6 * L.env : 0;
      actorLight.uFill.value.setRGB(avg[0], avg[1], avg[2]).multiplyScalar(L.night ? 0.5 : 0.12);
      actorLight.uRim.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.06 : 0.05 * L.sunI);
      this.lightK = L.lamps ? (L.lightK ?? 3) : 0.6;
      // light the sun throws back off the ground, a little richer than the ground's own colour
      const g = this.ground || [0.1, 0.1, 0.08], gl = (g[0] + g[1] + g[2]) / 3, k = L.sunI * Math.max(0.25, this.sunDir.y) * 1.6;
      G.uBounce.value.setRGB(...[0, 1, 2].map(i => (g[i] * 0.6 + gl * 0.4 + 0.04) * L.sunCol[i] * k));
      G.uRimL.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.05 : 0.06 * L.sunI);
    }
    this.exposure = (I ? (I.exp || 1.15) : L.exp) * (opts.exp || 1);
    if (this.post) {
      const u = this.post.u, v = this.post.vol.uniforms, ao = this.post.ao.uniforms;
      u.uCon.value = I?.con ?? L.con; u.uTint.value.setRGB(...(I?.tint || L.tint));
      u.uShade.value.fromArray((I ? I.shade : L.shade) || [0, 0, 0]); u.uHigh.value.fromArray((I ? I.high : L.high) || [0, 0, 0]); u.uBloom.value = (I?.bloom ?? L.bloom) ?? (I ? 0.14 : L.night ? 0.24 : 0.09);
      const sun = this.sun.intensity;
      ao.uContact.value = sun > 0.3 ? Math.min(0.55, 0.2 + sun * 0.12) : 0; ao.uGI.value = I ? 0.3 : 0.25;
      v.uNoise.value = G.uNoise.value; v.uSunDir.value.copy(this.sunDir);
      const vol = this.set?.vol;
      if (I && vol) { v.uBoxLo.value.set(...vol.lo); v.uBoxHi.value.set(vol.lo[0] + vol.size[0], vol.lo[1] + vol.size[1], vol.lo[2] + vol.size[2]); }
      else { v.uBoxLo.value.setScalar(-1e5); v.uBoxHi.value.setScalar(1e5); }
      if (I) {
        v.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(sun * 2.2 * (I.vol ?? 1)); v.uFog.value.set(0.04, 0, 0, 30); v.uOut.value = 0;
        u.uHaze.value = I.haze ?? 0.004; u.uHazeCol.value.setRGB(...I.bake).multiplyScalar(0.025 * I.bakeI).add(new THREE.Color(0.015, 0.01, 0.006).multiplyScalar(I.lampI));
        this.glowK = I.glow ?? 0.0006;
      } else {
        v.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(sun * (L.night ? 1.0 : 0.6)); v.uFog.value.set(L.vol ?? Math.min(0.012, 0.003 + L.fog * 0.5), opts.fogBase || 0, 0.06, 70); v.uOut.value = 0.6;
        u.uHaze.value = 0; this.glowK = L.glow ?? (L.lamps ? 0.0015 : 0.0005);
      }
      u.uVol.value = 1;
    }
    this.baseMem = opts.mem ?? (L.memory || 0);
  }

  placeSun() {
    // snap the shadow frustum to texels to avoid shimmering
    const ext = this.shadowExt || 30, texel = ext * 2 / (this.q.shadow || 1024);
    const c = _p.copy(this.focus); c.x = Math.round(c.x / texel) * texel; c.z = Math.round(c.z / texel) * texel;
    this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.sunDir, 90);
    this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld();
  }

  addLight(p, c = '#ff9a50', i = 1, r = 10, k = 'fire') { const l = { p, c, i, r, k, dyn: true }; this.extraLights.push(l); return l; }
  removeLight(l) { const i = this.extraLights.indexOf(l); if (i >= 0) this.extraLights.splice(i, 1); }

  updateLights() {
    const all = this.set ? this.set.lights.concat(this.extraLights) : this.extraLights;
    const f = this.focus;
    const cand = all.filter(l => !l.off && !(l.mute >= 1) && (!l.gate || l.gate.visible) && (l.dyn || l.gate || l.k !== 'lamp' || this.ins || this.look.lamps)).map(l => ({ l, d: (l.p[0] - f.x) ** 2 + (l.p[2] - f.z) ** 2 - (l.dyn ? 400 : 0) })).sort((a, b) => a.d - b.d);
    this.pool.forEach((pl, i) => {
      const l = cand[i]?.l; pl.userData.k = l?.k; pl.userData.spill = !!l?.mute; pl.userData.src = l; if (!l) { pl.intensity = 0; return; }
      let fl = 1;
      if (l.k === 'fire') fl = 0.82 + 0.1 * Math.sin(this.time * 11 + i) + 0.08 * Math.sin(this.time * 23.7 + i * 2) + 0.06 * Math.sin(this.time * 5.3);
      if (l.k === 'candle') fl = 0.92 + 0.08 * Math.sin(this.time * 9 + i * 3);
      pl.position.set(l.p[0], l.p[1], l.p[2]); pl.color.set(l.c); pl.distance = l.r * 1.6;
      pl.intensity = l.i * fl * (1 - (l.mute || 0)) * (l.dyn ? 6 : this.ins ? 2.2 * (l.gate ? Math.max(1, this.lightK) : this.lightK) : 2.5 * this.lightK);
    });
  }

  render(dt) {
    this.time += dt; G.uTime.value = this.time;
    this.sky.mesh.position.copy(this.cam.position);
    this.placeSun();
    G.uPlayer.value.copy(this.focus); G.uClear.value = this.clearView ? 1 : 0;
    if (!this.indoor) G.uWear.value.z = this.focus.y;
    publish(this);
    // the cast meters against the exposure the set is shown at
    if (castHost.host) castHost.host.override = SCENE.exposure;
    this.rig.prepare();
    this.updateLights();
    this.rig.update(dt);
    this.land?.update(dt); this.flora?.update(dt); this.fx.update(dt);
    const g = this.grade;
    if (this.post) {
      const u = this.post.u, L = this.look || LOOKS.day;
      u.uExp.value = (this.exposure || 1) * g.exp; u.uSat.value = (this.ins?.sat ?? L.sat) * g.sat * 1.12; u.uFade.value = g.fade; u.uFlash.value = g.flash; u.uHurt.value = g.hurt;
      u.uDof.value = g.dof; u.uFocus.value = g.focus; u.uDead.value = g.dead || 0; u.uNearDof.value = g.nearDof ?? 1;
      this.cam.updateMatrixWorld();
      this.post.ao.uniforms.uL.value.copy(this.sunDir).transformDirection(this.cam.matrixWorldInverse);
      const vu = this.post.vol.uniforms;
      for (let i = 0; i < this.post.NL; i++) {
        const pl = this.pool[i], k = pl && pl.intensity > 0 ? ({ fire: 1.6, candle: 1.2, window: 0, fill: 0, lamp: 1 }[pl.userData.k] ?? 1) * (this.glowK || 0) : 0;
        if (k) { vu.uLP.value[i].set(pl.position.x, pl.position.y, pl.position.z, k * pl.intensity); vu.uLC.value[i].copy(pl.color); } else vu.uLP.value[i].w = 0;
      } u.uBars.value = g.bars; u.uMem.value = Math.max(g.mem, this.baseMem || 0);
      let amt = 0; const sp = (this._sp = this._sp || new THREE.Vector2());
      if (!this.indoor && !L.night && L.sunI > 1.5) {
        this.cam.updateMatrixWorld();
        const dir = this.cam.getWorldDirection(_s), facing = dir.dot(this.sunDir);
        if (facing > 0.2) { _p.copy(this.cam.position).addScaledVector(this.sunDir, 500).project(this.cam); sp.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5); amt = Math.min(1, (facing - 0.2) * 2); u.uRayCol.value.setRGB(...L.sunCol).multiplyScalar(0.06 * L.sunI); }
      }
      const light = this.q.shadow ? this.sun : null, T = this.post.taa;
      if (T) { T.flow = this.flow; T.motion = (this.comfort?.motion ?? 1) * (g.blur ?? 1); this.last = { sp, amt, light }; }
      this.post.render(this.scene, this.cam, sp, amt, this.time, light, dt);
    } else {
      this.r.toneMappingExposure = (this.exposure || 1) * g.exp * (1 - g.fade);
      this.r.setRenderTarget(null); this.r.render(this.scene, this.cam);
    }
    this.cutNow = false;
  }
}
