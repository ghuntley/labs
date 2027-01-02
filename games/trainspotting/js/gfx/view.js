// The renderer: loads a set, lights it and draws each frame.
import * as THREE from './three.js';
import { pack, setAniso, residency, nextScene, trimTextures, resident } from './assets.js';
import { G, SURF, surface, loadNoise, installFog, fogU, lampU, matQuality, clearGlass, avgColor } from './materials.js';
import { buildClutter, Contacts } from './clutter.js';
import { decode, toGeometry, Volume, Batch } from './geo.js';
import { Sky } from './sky.js';
import { Post } from './post.js';
import { LOOKS, INSIDE, STOCK, insideFor, stockFor } from './looks.js';
import { Staging, houseLights } from './staging.js';
import { META } from './meta.js';
import { actorQuality, crowdDetail } from '../cast/skin.js';
import { figLight as actorLight, noExposure } from './figlight.js';
import { buildLand, signMesh } from './land.js';
import { buildBackdrop } from './backdrop.js';
import { buildTrees, leafMaterial, canopies } from './flora.js';
import { skyView } from './skyview.js';
import { glaze, glassMesh, glassTarget, glassGeometry, glassOn } from './glassware.js';
import { liftVessels, buildVessels } from './vessels.js';
import { loadFine, fineCar, fineMats, dressCar, parkCar, updateFine, clearFine } from './fine.js';
import { FX, loadFx } from './fx.js';
import { applyGrades } from './grades.js';
import { isDecal } from './surfaces.js';
import { Lighting } from './lighting.js';
import { R } from './tuning.js';
import { findWindows } from './beams.js';

// Prop packs in assets/props/. Each owner builds their own.
export const PACKS = ['base', 'world', 'play', 'leith', 'mates', 'fall', 'london', 'hero', 'north2', 'south2'];

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.4, maxH: 270, mat: 0, shadow: 0, post: false, lights: 1, grass: 0, flora: 0.2, fx: 0.3, morphs: false, aniso: 1, clutter: 0 },
  low: { name: 'Low', scale: 0.6, maxH: 540, mat: 1, shadow: 0, post: true, ao: 6, aoDiv: 3, contact: 0, vol: 0, volLights: 2, dof: 8, bloom: 3, msaa: 0, meter: true, lights: 2, spots: 1, grass: 0, flora: 0.4, fx: 0.4, morphs: 'few', aniso: 2, clutter: 0.3 },
  medium: { name: 'Medium', scale: 0.8, maxH: 720, mat: 2, shadow: 1024, post: true, ao: 8, contact: 6, vol: 10, volLights: 3, dof: 12, bokeh: 20, rays: false, bloom: 4, mirror: 14, msaa: 0, taa: true, motionReach: 15, sharp: 0.3, meter: true, lampShadow: 512, spots: 1, lampShadows: 0, lights: 3, grass: 0.35, flora: 0.7, fx: 0.7, morphs: true, aniso: 4, clutter: 0.6, probe: 64 },
  high: { name: 'High', scale: 1, maxH: 1080, mat: 3, shadow: 2048, post: true, ao: 12, contact: 10, gi: true, vol: 20, volLights: 5, dof: 20, bokeh: 40, rays: true, bloom: 5, mirror: 24, msaa: 0, taa: true, blur: 10, sharp: 0.35, meter: true, lampShadow: 1024, spots: 3, lampShadows: 2, lights: 4, grass: 1, flora: 1, fx: 1, morphs: true, aniso: 8, clutter: 1, probe: 128 },
  ultra: { name: 'Ultra', scale: 1.25, maxH: 1440, mat: 3, shadow: 4096, post: true, ao: 16, contact: 14, gi: true, vol: 32, volLights: 6, dof: 28, bokeh: 56, rays: true, bloom: 6, mirror: 32, msaa: 0, taa: true, blur: 14, sharp: 0.35, meter: true, lampShadow: 2048, spots: 4, lampShadows: 2, lights: 5, grass: 1.6, flora: 1.3, fx: 1.2, morphs: true, aniso: 8, clutter: 1, probe: 256 },
};

let PROPS = null;
// Surfaces are loaded as scenes call for them.
const surf = m => (m === 'leaf' ? leafMaterial() : surface(m));
const propSurf = async m => { const P = PROPS, lv = P.level, mat = await surf(m); if (P.level === lv) P.M[m] = mat; return mat; };
const stand = new THREE.MeshBasicMaterial({ visible: false });
const UNLIT = new Set(['glow', 'clear', 'decal', 'decal2', 'beacon']);

// Loads the library of props and the surfaces of any prop named somewhere in `within`.
export async function loadProps(within) {
  const P = await (PROPS ? PROPS : (loading ||= readProps()));
  if (P.level !== matQuality.level) { P.level = matQuality.level; P.M = {}; }
  const rich = matQuality.level >= 3 && !!(await loadFine());
  const mats = new Set();
  const walk = (o, depth) => {
    if (typeof o === 'string') { if (o.length < 24 && P.has(o)) { for (const g of P.get(o)) mats.add(g.m); if (rich) for (const m of fineMats(o.replace(/_s$/, ''))) mats.add(m); } }
    else if (o && typeof o === 'object' && depth < 12) for (const k in o) walk(o[k], depth + 1);
  };
  walk(within, 0);
  await Promise.all([...mats].map(propSurf));
  return P;
}
let loading = null;
async function readProps() {
  const packs = (await Promise.all(PACKS.map(n => pack(`props/${n}.bin`).catch(() => null)))).filter(Boolean);
  const d = { props: {}, cars: {} };
  for (const p of packs) { for (const k in p.props) d.props[k] = [p, p.props[k]]; Object.assign(d.cars, p.cars); }
  const cache = {};
  const get = name => {
    if (cache[name]) return cache[name];
    if (name.endsWith('_s') && d.cars[name.slice(0, -2)]) {
      const c = d.cars[name.slice(0, -2)], out = get(name.slice(0, -2)).slice();
      for (const [x, y, z] of c.w) for (const g of get('wheel')) {
        const pos = new Float32Array(g.pos.length);
        for (let i = 0; i < pos.length; i += 3) { pos[i] = g.pos[i] * c.r + x; pos[i + 1] = g.pos[i + 1] * c.r + y; pos[i + 2] = g.pos[i + 2] * c.r + z; }
        out.push({ ...g, pos });
      }
      return (cache[name] = out);
    }
    return (cache[name] = d.props[name] ? decode(d.props[name][0], d.props[name][1]) : []);
  };
  const has = n => Object.hasOwn(d.props, n) || (n.endsWith('_s') && Object.hasOwn(d.cars, n.slice(0, -2)));
  PROPS = { get, has, cars: d.cars, M: {}, geos: {}, level: matQuality.level };
  return PROPS;
}

function propGeos(name) {
  let groups = PROPS.get(name); const out = [];
  if (glassOn() && !isCar(name) && groups.some(g => g.m === 'shine' || g.m === 'clear' || g.m === 'gloss')) {
    const L = liftVessels(groups); groups = L.groups;
    if (L.vessels.length) { for (const v of L.vessels) v.near = true; const hi = matQuality.level >= 3; out.push({ m: 'glassware', g: glassGeometry(buildVessels(L.vessels, L.vessels.length > 3 ? (hi ? 28 : 16) : hi ? 40 : 24, hi)) }); }
  }
  return [...groups.map(g => ({ m: g.m, g: toGeometry(g) })), ...out];
}

// A movable copy of a prop.
export function propMesh(name, { shadow = true, own = false } = {}) {
  const P = PROPS, gk = glassOn() ? name : name + '|'; const geos = P.geos[gk] || (P.geos[gk] = propGeos(name));
  const grp = new THREE.Group(); grp.name = name;
  for (const { m, g } of geos) {
    if (m === 'glassware') { grp.add(glassMesh(g)); continue; }
    let mat = P.M[m] && resident(P.M[m]) ? P.M[m] : stand;
    if (own && m === 'headlamp') { mat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(4, 4, 4) }); }
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadow && !UNLIT.has(m) && !isDecal(m); if (isDecal(m)) { mesh.renderOrder = 1; mesh.visible = matQuality.level > 0; } mesh.receiveShadow = true; mesh.userData.m = m; grp.add(mesh);
    if (mat === stand) propSurf(m).then(s => { if (mesh.material === stand) mesh.material = s; }).catch(() => {});
  }
  return grp;
}

export const isCar = name => !!PROPS?.cars[name];
// The patch of ground a prop stands over, or null for things too small or flat to shade it.
const prints = new Map();
export function footprint(name) {
  if (prints.has(name)) return prints.get(name);
  if (!PROPS) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const g of PROPS.get(name)) { if (isDecal(g.m) || g.m === 'glow') continue; const P = g.pos; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
  const w = x1 - x0, l = z1 - z0, h = y1 - y0;
  let B = w > 0.25 && l > 0.25 && h > 0.2 && w < 14 && l < 16 && y0 > -0.3 && y0 < 0.4 ? { x: (x0 + x1) / 2, y: Math.min(y0, 0.05), z: (z0 + z1) / 2, w, l, k: 1 } : null;
  if (B && !isCar(name)) { // open frames and scattered heaps shade less, or nothing
    let A = 0;
    for (const g of PROPS.get(name)) {
      if (isDecal(g.m) || g.m === 'glow' || g.m === 'clear') continue; const P = g.pos, I = g.idx;
      for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; A += Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) * 0.5; }
    }
    const fill = Math.min(1, A / (w * l) * 0.8);
    if (fill < 0.3 || w > 6 || l > 12) B = null; else B.k = fill;
  }
  prints.set(name, B); return B;
}
export const hasProp = name => !!PROPS?.has(name);
export function carMesh(name, lit = false, rich = false) {
  const c = PROPS.cars[name], grp = new THREE.Group(); grp.add(propMesh(name, { own: lit }));
  grp.userData.wheels = c.w.map(([x, y, z]) => { const w = new THREE.Group(); w.position.set(x, y, z); const m = propMesh('wheel'); m.scale.setScalar(c.r); w.add(m); grp.add(w); return w; });
  grp.userData.car = c;
  if (rich && matQuality.level >= 3 && fineCar(name)) {
    const need = fineMats(name).filter(m => !PROPS.M[m] || !resident(PROPS.M[m]));
    if (need.length) Promise.all(need.map(propSurf)).then(() => dressCar(grp, name, lit, m => PROPS.M[m])).catch(() => {});
    else dressCar(grp, name, lit, m => PROPS.M[m]);
  }
  return grp;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const propMatrix = e => { const o = e[6] || {}; return _m.compose(_p.set(e[1], e[2], e[3]), _q.setFromEuler(_e.set(o.rx || 0, e[4], o.rz || 0, 'YXZ')), _s.setScalar(e[5])); };

export class View {
  constructor(canvas, quality = 'high') {
    this.canvas = canvas; this.qname = quality; this.q = QUALITY[quality] || QUALITY.high;
    const q = this.q;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !q.post, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!window.__capture });
    r.autoClear = true; r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap;
    const hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    installFog(); setAniso(Math.min(q.aniso, r.capabilities.getMaxAnisotropy()));
    residency(r, q.mat === 1 || q.mat === 2); matQuality.level = q.mat; actorQuality.simple = q.mat === 0; actorQuality.morphs = q.morphs; actorQuality.shadows = q.shadow > 0; actorQuality.msaa = !!q.msaa; actorQuality.taa = !!(q.taa && q.post && hdr); G.uFrame.value = 0;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x888888, 0.005);
    this.cam = new THREE.PerspectiveCamera(55, 16 / 9, 0.08, 1500); this.scene.add(this.cam);
    this.sky = new Sky(r, q.mat > 2); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    if (q.shadow) { this.sun.castShadow = true; this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2; }
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0); this.scene.add(this.hemi);
    this.pool = []; for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffaa66, 0, 10, 1.6); this.scene.add(l); this.pool.push(l); }
    this.lighting = new Lighting(this);
    this.post = q.post && hdr ? new Post(r, q) : null;
    if (!this.post) { r.toneMapping = THREE.ACESFilmicToneMapping; }
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.dyn = new THREE.Group(); this.scene.add(this.dyn);
    this.fx = new FX(this); this.staging = new Staging(this);
    this.contacts = new Contacts(); this.scene.add(this.contacts.mesh); this.blank = G.tVol.value;
    this.time = 0; this.grade = { fade: 0, flash: 0, hurt: 0, dof: 0, focus: 3, bars: 0, mem: 0, exp: 1, sat: 1 };
    this.focus = new THREE.Vector3(); this.sunDir = new THREE.Vector3(0, 1, 0); this.extraLights = [];
    this.settle = this.post?.T ? R.settleFrames : 1; this.movers = [this.dyn];
    this.resize();
  }
  // Before each of `n` frames drawn to settle a still picture.
  still(i, n) { const T = this.post?.T; if (!T) return; if (i === 0) this.post.cut(); T.still = i; T.of = n; }
  // The camera has cut to another shot.
  cut() { this.cutNow = true; if (this.post?.T) this.post.T.reset = true; else if (this.post) this.post.meterCut = true; this.lighting.fresh = true; this.lighting.poolCut = true; }
  async init() { await Promise.all([loadNoise(), loadProps(), loadFx(this.q.mat)]); }

  resize(w = window.innerWidth, h = window.innerHeight) {
    let s = Math.min(window.devicePixelRatio || 1, 2) * this.q.scale * (this.dynScale || 1);
    const short = Math.min(w, h); if (short * s > this.q.maxH) s = this.q.maxH / short;
    if (this.fixed) { w = this.fixed[0]; h = this.fixed[1]; s = 1; }
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.W && H === this.H) return;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false);
    if (this.post) this.post.setSize(W, H);
    glassTarget(this.post && !this.q.msaa ? this.post.main : null);
    this.W = W; this.H = H;
  }

  // Ways for a scene's own drawing to stage light. Each returns a handle whose fields may be changed as it runs.
  dive(o = {}) { const s = this.staging.dive({ own: this.sky.mesh.visible, ...o }); s.held = true; return s; }       // { top, mouth: [x, z, r], k }
  surface() { this.staging.surface(); }
  travel(o = {}) { return this.staging.travel(o, o.scenery !== false); }      // { kind, speed, night, ground, left, right, sweep }
  stretch(o = {}) { return this.staging.stretch(o); }                          // { dir, from, k, squeeze, breathe }

  clear() {
    this.staging.reset(); G.uRain.value = 0;
    this.world.traverse(o => { if (o.userData.own) { if (!o.userData.keepGeo) o.geometry?.dispose(); if (o.userData.ownMat) o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); });
    this.set?.vol?.dispose(); this.set?.sky?.tex.dispose(); if (this.post) { this.post.ao.uniforms.tSkyV.value = null; this.post.ao.uniforms.uSkyK.value.x = 0; this.post.ao.uniforms.uWide.value = 0; } G.uStreet.value.w = 0; G.tVol.value = G.tDir.value = this.blank; G.uWear.value.w = 0; G.uProbe.value.w = 0; this.contacts.begin(); this.contacts.end();
    this.world.clear(); this.dyn.clear(); clearFine(); this.fx.clear(); this.extraLights = []; this.near = []; this.lighting.reset(); this.post?.cut(); this.post?.T?.motion.clear(); this.set = null; this.backdrop = null; this.land = null; this.flora = null;
  }

  async load(name, lookName = 'day', opts = {}) {
    const d = await pack(`sets/${name}.bin`);
    nextScene();
    await loadProps(d.props.filter(e => e[6]?.t || (this.q.mat >= 3 && e[0].endsWith('_s'))).map(e => e[0]));
    this.clear();
    const look = { ...LOOKS[lookName] || LOOKS.day, ...(opts.look || {}) };
    const indoor = !d.hf;
    const ins = indoor ? { ...INSIDE[opts.inside || insideFor(lookName)], ...(opts.ins || {}) } : null;
    this.look = look; this.lookName = lookName; this.ins = ins; this.indoor = indoor; this.opts = opts;
    const groups = decode(d);
    const vol = d.vol ? new Volume(d.vol, d.v.vol) : null;
    const batch = new Batch(), G0 = indoor ? glaze(groups) : { groups, meshes: [] }; batch.add(G0.groups, null);
    const tagged = {}, parked = [];
    for (const e of d.props) {
      const o = e[6] || {};
      if (o.t) {
        let g;
        if (vol) { const b = new Batch(); b.add(PROPS.get(e[0]), propMatrix(e), { vol, tint: o.c }); g = new THREE.Group(); for (const { m, g: geo } of b.build()) { const me = new THREE.Mesh(geo, PROPS.M[m]); me.castShadow = me.receiveShadow = true; me.userData.own = true; g.add(me); } }
        else { g = propMesh(e[0]); g.applyMatrix4(propMatrix(e)); }
        (tagged[o.t] = tagged[o.t] || []).push(g); this.world.add(g);
      } else if (!indoor && this.q.mat >= 3 && !o.c && e[0].endsWith('_s') && isCar(e[0].slice(0, -2)) && fineCar(e[0].slice(0, -2))) {
        const g = new THREE.Group(), ranges = []; g.applyMatrix4(propMatrix(e)); batch.add(PROPS.get(e[0]), propMatrix(e), { vol, ranges }); parked.push([g, e[0].slice(0, -2), ranges]);
      } else batch.add(PROPS.get(e[0]), propMatrix(e), { vol, tint: o.c });
    }
    const built = batch.build();
    if (parked.length) { const by = new Map(built.map(b => [b.m, b.g])); for (const [g, n, r] of parked) this.world.add(parkCar(g, n, m => PROPS.M[m] || stand, r, by)); }
    for (const me of G0.meshes) { me.userData.own = true; this.world.add(me); }
    await Promise.all(built.map(async ({ m, g }) => {
      let mat = await surf(m);
      if (m === 'pane' && d.view) mat = this.glassMat || (this.glassMat = clearGlass(0x101418, 0.08));
      const me = new THREE.Mesh(g, mat); me.userData.own = true; me.userData.m = m;
      if (isDecal(m)) { me.receiveShadow = true; me.renderOrder = 1; me.visible = this.q.mat > 0; this.world.add(me); return; }
      const emis = ['glow', 'lamp', 'pane', 'glass', 'headlamp', 'clear', 'lit', 'beacon'].includes(m) || !!SURF[m]?.lit;
      me.castShadow = !emis && m !== 'window'; me.receiveShadow = !emis;
      if (indoor && me.castShadow) { me.material.shadowSide = THREE.DoubleSide; }
      this.world.add(me);
    }));
    this.set = { name, d, vol, tagged, lights: d.lights.slice(), windows: indoor ? findWindows(groups) : [] };
    G.uWear.value.set(d.wear ?? 0.5, indoor ? 1 : 0, 0, vol ? 1 : 0);
    if (vol) { const t = vol.textures(); G.tVol.value = t.vol; G.tDir.value = t.dir; G.uVolLo.value.set(...t.lo); G.uVolK.value.set(...t.k); }
    this.ground = indoor ? null : avgColor(d.hf.layers[0]);
    this.soak = !indoor && d.hf.layers.some((l, i) => i === 0 && SURF[l]?.wet > 1) ? 1 : !indoor && groups.some(g => SURF[g.m]?.wet > 1 && g.idx.length > 300) ? 0.6 : 0;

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
    if (!look.night && info) look.fogCol = info.hor.map((c, i) => Math.min(c, 0.9) * look.skyI * 0.5 + look.fogCol[i] * 0.4);
    const env = await this.sky.apply(look, this.sunDir, lookName + sunA, indoor ? (d.env || 'room') : null);
    this.scene.environment = this.env = env;
    this.sunA = sunA; this.applyLook(opts);

    if (!indoor) {
      this.land = await buildLand(this, d, opts);
      this.flora = await buildTrees(this, d, opts);
      if (this.post && this.q.ao && d.bounds && !d.bare && !look.sea) {
        const solid = built.filter(b => !isDecal(b.m) && !['glow', 'clear', 'leaf', 'lamp', 'beacon'].includes(b.m)).map(b => ({ pos: b.g.attributes.position.array, idx: b.g.index.array }));
        const S = this.set.sky = skyView(solid, this.land.h, d.bounds, canopies(d.trees, opts.season || d.season), this.q.mat >= 2 ? 40000 : 10000);
        const u = this.post.ao.uniforms; u.tSkyV.value = S.tex; u.uSkyB.value.set(...S.box); this.skyK();
      }
    } else {
      if (d.view) { this.backdrop = await buildBackdrop(this, d, opts); this.backdrop?.(this.sky.u.uI.value / look.skyI); }
      for (const sg of d.signs || []) this.world.add(signMesh(...sg));
    }
    if (d.v.bits) await buildClutter(this, d.v.bits, vol);
    trimTextures();
    for (const f of d.fx) this.fx.add(f);
    if (indoor) this.capture();
    if (look.rain && !indoor && opts.weather !== 'rain') this.fx.weather('rain');
    if (opts.weather) this.fx.weather(opts.weather);
    this.fx.settle();

    this.staging.setup();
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
    if (!look.night && info) look.fogCol = info.hor.map((c, i) => Math.min(c, 0.9) * look.skyI * 0.5 + look.fogCol[i] * 0.4);
    const env = await this.sky.apply(look, dir, lookName + sunA, this.indoor ? (d.env || 'room') : null, () => set === this.set && n === this.relit);
    if (!env || set !== this.set || n !== this.relit) return;
    this.sunDir.copy(dir); this.scene.environment = this.env = env; this.look = look; this.lookName = lookName;
    if (this.indoor) this.ins = { ...INSIDE[insideFor(lookName)], ...(opts.ins || {}) };
    this.applyLook(opts);
    if (this.indoor) this.capture();
    this.staging.setup();
  }

  mirrorK() {
    if (!this.post?.mirror) return;
    const wet = this.indoor ? 0 : G.uWet.value, soak = this.indoor ? 0 : this.soak || 0, u = this.post.mirror.uniforms;
    u.uWetK.value = wet; u.uSoak.value = soak; this.post.u.uMirror.value = wet > 0 || soak > 0 ? (this.look?.lamps ? 0.9 : 0.5) : 0;
  }

  // Photographs the lit room from its middle for reflections.
  capture() {
    const { d, vol } = this.set; if (!this.q.probe || !vol || !this.post) return;
    const b = d.bounds || [vol.lo[0], vol.lo[2], vol.lo[0] + vol.size[0], vol.lo[2] + vol.size[2]], H = Math.min(d.H || vol.size[1], 12);
    const at = new THREE.Vector3((b[0] + b[2]) / 2, Math.min(1.6, H * 0.5), (b[1] + b[3]) / 2);
    const [a, c] = vol.sample(at.x, at.y, at.z), A = G.uBake.value, B = G.uBake2.value;
    G.uPool.value.w = 0;
    const fill = G.uProbeE.value.clone(), keep = this.focus.clone(); this.focus.copy(at); this.placeSun(); this.updateLights();
    const hide = [this.dyn, this.contacts.mesh, ...[this.fx.add_.mesh, this.fx.alpha.mesh, ...this.fx.objs].filter(o => o.visible)];
    hide.forEach(o => (o.visible = false));
    const env = this.sky.probe(this.scene, at, this.q.probe);
    hide.forEach(o => (o.visible = true)); this.focus.copy(keep);
    this.scene.environment = env; this.scene.environmentIntensity = 1;
    G.uProbe.value.set(at.x, at.y, at.z, 1); G.uProbeLo.value.set(b[0] - 0.2, -0.05, b[1] - 0.2); G.uProbeHi.value.set(b[2] + 0.2, Math.max(H, d.H || 0), b[3] + 0.2);
    G.uProbeE.value.set(A.r * a + B.r * c, A.g * a + B.g * c, A.b * a + B.b * c).multiplyScalar(0.8);
    G.uFillL.value.copy(fill).multiplyScalar(Math.PI * 0.8);
  }

  // Photographs the surroundings outdoors, again whenever the action has moved well away.
  survey(dt) {
    const S = G.uStreet.value;
    if (this.indoor || !this.q.probe || !this.post || !this.set || this.sea || this.look.street === 0) { S.w = 0; return; }
    const f = this.focus, c = this.cam.position;
    // between the lens and what it looks at
    const x = (f.x + c.x) / 2, z = (f.z + c.z) / 2, moved = Math.hypot(x - S.x, z - S.z);
    this.surveyT = (this.surveyT || 0) + dt;
    const full = this.look.street ?? 1;
    if (S.w <= 0 || this.cutNow) this.surveying = null;
    let J = this.surveying;
    if (!J) {
      if (S.w > 0 && (moved < R.streetEveryM || this.surveyT < R.streetEverySec && !this.cutNow)) return;
      this.surveyT = 0;
      J = { at: new THREE.Vector3(x, (this.land ? Math.max(this.land.h(x, z), Math.min(f.y, c.y)) : f.y) + 1.6, z), i: 0 };
    }
    const hide = [this.dyn, this.contacts.mesh, this.staging.group, this.fx.add_.mesh, this.fx.alpha.mesh, this.fx.debris?.group, ...this.fx.objs].filter(o => o?.visible);
    hide.forEach(o => (o.visible = false));
    const k = S.w; S.w = 0;
    if (k <= 0 || this.cutNow || this.fixed) { // at a cut, all at once
      G.tStreet.value = this.sky.probe(this.scene, J.at, this.q.probe, 'street'); this.surveying = null;
      S.set(J.at.x, J.at.y, J.at.z, full);
    } else if (J.i < 6) { this.sky.probeFace(this.scene, J.at, J.i++); this.surveying = J; S.w = k; } // on the move, a face a frame
    else { G.tStreet.value = this.sky.filter('street'); this.surveying = null; S.set(J.at.x, J.at.y, J.at.z, full); }
    hide.forEach(o => (o.visible = true));
  }

  applyLook(opts = {}) {
    const L = this.look, I = this.ins, simple = this.q.mat === 0;
    G.uProbe.value.w = 0; G.uStreet.value.w = 0; if (this.env) G.tStreet.value = this.env; if (this.env) this.scene.environment = this.env;
    this.sun.color.setRGB(...L.sunCol);
    this.sun.intensity = I ? L.sunI * I.sun * 1.3 * (this.q.shadow || simple ? 1 : 0.25) : L.sunI; // unshadowed sun would flood a room
    this.sun.visible = true;
    if (this.q.shadow) { // cloud spreads the sun's shadows wide and thin
      const cloud = I || L.night ? 0 : 1 - Math.min(1, Math.max(0, (L.sunI - 1.2) / 2));
      this.sun.shadow.radius = cloud > 0.3 && this.post?.T ? Math.max(3.6, (4 + 5 * cloud) * this.q.shadow / 2048) : 2;
      this.sun.shadow.intensity = 1 - 0.3 * cloud;
    }
    G.uSunDir.value.copy(this.sunDir); G.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(this.sun.intensity);
    const raining = !I && (!!L.rain || opts.weather === 'rain');
    G.uRain.value = raining ? 1 : 0; G.uWet.value = I ? 0 : L.wet ?? (raining ? 0.8 : 0); this.mirrorK();
    const S = this.stock = stockFor(L, I, opts.look), own = I || L, house = this.house = houseLights(I);
    if (house) { S.shade = STOCK.shade; S.high = STOCK.high; S.con = L.con; S.sat = L.sat; S.toe = STOCK.toe; }
    G.uGrime.value = S.grime;
    const air = house ? 1 : (I?.air ?? 1) * R.airGain;
    const ext = I ? 14 : (opts.shadowExt || (this.q.shadow < 2048 ? 24 : 32)); this.shadowExt = ext;
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
    const fog = this.scene.fog;
    if (I) {
      this.scene.environmentIntensity = I.amb * 1.6;
      G.uAmb.value = 0.8;
      const bg = house ? 1 : R.bakeGain;
      G.uBake.value.setRGB(...I.bake).multiplyScalar(I.bakeI * 3 * bg);
      const lc0 = G.uBake2.value.setRGB(...(I.lamp || [1.0, 0.68, 0.4])), ll = lc0.r * 0.3 + lc0.g * 0.6 + lc0.b * 0.1;
      if (!I.show && !I.uneasy && lc0.r > lc0.g && lc0.g > lc0.b) lc0.lerp(new THREE.Color(ll, ll, ll), R.lampCalm);
      lc0.multiplyScalar(I.lampI * 3 * bg);
      // what lies outside keeps its brightness when the room is printed darker
      const out = house || simple ? 1 : (I.out ?? R.outGain) / R.expIndoor;
      this.sky.u.uI.value = L.skyI * out; this.backdrop?.(out);
      lampU.uPane.value.setRGB(...I.pane).multiplyScalar(out); lampU.uLamp.value = I.lampI >= 1 ? 1 : 0.3;
      fog.color.setRGB(0.02, 0.02, 0.02); fog.density = 0; fogU.fogX.value.set(0, 0.05, 0, 0); fogU.fogSun.value.setRGB(0, 0, 0);
      this.hemi.intensity = simple ? 1.2 : 0; this.hemi.color.setRGB(...I.bake); this.hemi.groundColor.setRGB(0.3, 0.25, 0.2);
      if (simple) this.hemi.intensity = I.sun ? 1.6 : 0.9;
      actorLight.uFill.value.setRGB(...(I.fill || [0.03, 0.03, 0.035])); actorLight.uRim.value.setRGB(...(I.rim || [0.05, 0.05, 0.06]));
      if (!this.set?.vol) actorLight.uFill.value.setRGB(0.1, 0.1, 0.1);
      // the middle of this room's light, about which its contrast turns
      const vol = this.set?.vol; let mid = 1;
      if (vol) { if (!vol.mean) { let a = 0, b = 0, n = 0; const D = vol.data; for (let i = 0; i < D.length; i += 2) { if (D[i] + D[i + 1] < 3) continue; a += D[i]; b += D[i + 1]; n++; } vol.mean = [a / Math.max(1, n) / 255, b / Math.max(1, n) / 255]; }
        const A = G.uBake.value, B = G.uBake2.value, lum = c => c.r * 0.3 + c.g * 0.6 + c.b * 0.1; mid = Math.max(0.05, (lum(A) * vol.mean[0] + lum(B) * vol.mean[1]) * R.shapeMid); }
      G.uShape.value.set(vol && !house && I.shape !== 0 ? Math.min(1.2, (I.shape || 0) * R.shapeGain + 0.15) : 0, mid, 0, 0);
      const avg = META.sky[this.set?.d.env || 'room'].avg, e = this.scene.environmentIntensity;
      G.uProbeE.value.set(avg[0] * e, avg[1] * e, avg[2] * e);
      G.uBounce.value.setRGB(0, 0, 0); G.uRimL.value.setRGB(0, 0, 0);
      this.lightK = I.lampI;
    } else {
      G.uShape.value.x = 0; G.uShape.value.z = L.night || L.sea || simple ? 0 : (L.dome ?? R.skyDome) * (1 - 0.6 * Math.min(1, Math.max(0, (L.sunI - 1.5) / 2)));
      this.skyK();
      this.scene.environmentIntensity = L.env;
      G.uAmb.value = 1; G.uBake.value.setRGB(0, 0, 0); G.uBake2.value.setRGB(0, 0, 0);
      lampU.uLamp.value = L.lamps ? 1 : 0; lampU.uPane.value.setRGB(0.2, 0.2, 0.2);
      // under floodlights the air over the pitch is kept clear, whatever the night beyond it holds
      const fogD = L.flood ? Math.min(L.fog, 0.006) : L.fog;
      fog.color.setRGB(...L.fogCol); fog.density = fogD;
      fogU.fogX.value.set(opts.fogBase || 0, L.fogH || 0.03, fogD * 0.1, 0.95);
      fogU.fogSun.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.01 : L.sunI * 0.05); fogU.fogSunDir.value.copy(this.sunDir);
      const avg = L.night ? [0.1, 0.13, 0.2] : META.sky[L.sky].avg;
      this.hemi.color.setRGB(...avg); this.hemi.groundColor.setRGB(avg[0] * 0.4, avg[1] * 0.38, avg[2] * 0.3); this.hemi.intensity = simple ? 2.6 * L.env : 0;
      actorLight.uFill.value.setRGB(avg[0], avg[1], avg[2]).multiplyScalar(L.night ? 0.5 : 0.12);
      actorLight.uRim.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.06 : 0.07 * Math.max(1.2, L.sunI));
      if (L.fill) actorLight.uFill.value.setRGB(...L.fill); if (L.rim) actorLight.uRim.value.setRGB(...L.rim);
      this.lightK = L.lamps ? 3 : 0.6;
      // light the sun throws back off the ground, a little richer than the ground's own colour
      const g = this.ground || [0.1, 0.1, 0.08], gl = (g[0] + g[1] + g[2]) / 3, k = L.sunI * Math.max(0.25, this.sunDir.y) * 1.6;
      G.uBounce.value.setRGB(...[0, 1, 2].map(i => (g[i] * 0.6 + gl * 0.4 + 0.04) * L.sunCol[i] * k));
      G.uRimL.value.setRGB(...L.sunCol).multiplyScalar(L.night ? 0.05 : 0.06 * L.sunI);
    }
    actorLight.uRim2.value.setRGB(...(own.rim2 || [0, 0, 0])); actorLight.uKey.value = own.key || 0; actorLight.uFillK.value = house ? 0.5 : R.figAmbient;
    const cal = house || simple ? 1 : I ? R.expIndoor * (I.cal ?? 1) : L.sea ? 1 : R.expOutdoor * (L.cal ?? 1), base = (I ? (I.exp || 1.15) : L.exp) * cal;
    this.exposure = base * (opts.exp || 1); this.cal = cal;
    this.skyAvg = L.night ? [0.02, 0.026, 0.04] : META.sky[L.sky].avg;
    this.lighting.fresh = true;
    this.aim = undefined; this.baked = 0;
    if (this.post?.meter) {
      // meter: [target, strength, lowest, highest]. The target is the mean log2 luminance wanted before tone mapping.
      const D = L.sea ? [0, 0, 0, 0] : house ? [-3.2, 0.3, -0.5, 0.5] : I ? [I.aim ?? -4.1, 0.65, -1.4, 1.0] : L.night ? [L.aim ?? -5.0, 0.5, -1, 0.7] : [L.aim ?? -3.1, 0.5, -1, 0.35];
      const M = own.meter ?? opts.look?.meter ?? D;
      const [t, k, lo, hi] = M === false || M === 0 ? [0, 0, 0, 0] : Array.isArray(M) ? M : [D[0], M, D[2], D[3]];
      // light chosen for one scene shifts the aim part of the way with it
      let chosen = 0;
      if (I && opts.ins && opts.ins.aim === undefined && !Array.isArray(M)) {
        const B = INSIDE[opts.inside || insideFor(this.lookName)] || INSIDE.day, lv = o => (o.bakeI + o.lampI) * (o.exp || 1.15);
        chosen = Math.max(-1.2, Math.min(0.3, Math.log2(lv(I) / lv(B)) * 0.6));
      } else if (!I && opts.look?.exp && opts.look.aim === undefined && !Array.isArray(M)) chosen = Math.max(-1, Math.min(0.3, Math.log2(opts.look.exp / (LOOKS[this.lookName]?.exp || 1)) * 0.6));
      this.aim = t + chosen - Math.log2(base); this.baked = this.bakedNow();
      if (!k) this.aim = undefined;
      this.meterK = k; this.post.adapt.uniforms.uMeter.value.set(this.aim ?? 0, k, lo, hi);
    }
    if (this.post) {
      const u = this.post.u, v = this.post.vol.uniforms, ao = this.post.ao.uniforms;
      u.uCon.value = S.con * (I && !house ? R.conIndoor : 1); u.uPivot.value = I && !house ? R.conPivot : 0.5; u.uTint.value.setRGB(...S.tint); u.uBloom.value = (house ? null : own.bloom) ?? (I ? 0.14 : L.night ? 0.24 : 0.09);
      u.uShade.value.setRGB(...S.shade); u.uHigh.value.setRGB(...S.high); u.uStock.value.set(S.vib, S.toe, S.halo, S.fringe); u.uVig.value = S.vig; u.uGrain.value = S.grain;
      const film = house || L.sea ? 0 : own.film ?? 1, F = I ? R.filmIn : R.filmOut;
      u.uFilm.value.set(F[0] * film, F[1] * film, F[2] * film, F[3] * film); u.uFilmS.value.setRGB(...R.filmShade); u.uFilmH.value.setRGB(...R.filmHigh);
      const sun = this.sun.intensity;
      ao.uContact.value = sun > 0.3 ? Math.min(0.55, 0.2 + sun * 0.12) : 0; ao.uGI.value = I ? 0.3 : 0.25;
      v.uNoise.value = G.uNoise.value; v.uSunDir.value.copy(this.sunDir);
      const vol = this.set?.vol;
      if (I && vol) { v.uBoxLo.value.set(...vol.lo); v.uBoxHi.value.set(vol.lo[0] + vol.size[0], vol.lo[1] + vol.size[1], vol.lo[2] + vol.size[2]); }
      else { v.uBoxLo.value.setScalar(-1e5); v.uBoxHi.value.setScalar(1e5); }
      if (I) {
        v.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(sun * 2.2); v.uFog.value.set(0.04 * air, 0, 0, 30); v.uOut.value = 0;
        const lc = I.lamp || [1.0, 0.68, 0.4];
        u.uHaze.value = 0.004 * air; u.uHazeCol.value.setRGB(...I.bake).multiplyScalar(0.025 * I.bakeI).add(new THREE.Color(lc[0] * 0.015, lc[1] * 0.015, lc[2] * 0.015).multiplyScalar(I.lampI));
        this.glowK = 0.0006 * Math.sqrt(air);
      } else {
        const clear = L.flood || L.sea ? 0.25 : 1;
        v.uSunCol.value.setRGB(...L.sunCol).multiplyScalar(sun * (L.night ? 1.0 : 0.6) * clear); v.uFog.value.set(Math.min(0.012, 0.003 + L.fog * 0.5), opts.fogBase || 0, 0.06, 70); v.uOut.value = 0.6;
        u.uHaze.value = 0; this.glowK = (L.lamps ? 0.0015 : 0.0005) * (G.uWet.value ? 1.5 : 1) * (L.flood ? 0.3 : 1);
      }
      u.uVol.value = 1;
    }
    this.baseMem = opts.mem ?? (L.memory || 0);
  }

  // Broad shading from the sky counts for most under cloud.
  skyK() {
    const u = this.post?.ao.uniforms; if (!u) return;
    const L = this.look, hard = Math.min(1, Math.max(0, (L.sunI - 1.5) / 2));
    const k = !this.set?.sky || L.flood || L.sea ? 0 : (L.skyShade ?? R.skyShade) * (L.night ? 0.4 : 1 - 0.55 * hard);
    u.uSkyK.value.set(k, this.set?.sky?.usual || 1, 0, 0); u.uWide.value = k > 0 && this.q.mat >= 2 ? R.skyReachM : 0;
  }

  bakedNow() { const m = this.set?.vol?.mean; if (!m || !this.ins) return 0; const A = G.uBake.value, B = G.uBake2.value, l = c => c.r * 0.3 + c.g * 0.6 + c.b * 0.1; return l(A) * m[0] + l(B) * m[1]; }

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
    const masts = this.staging.mode === 'flood' ? this.staging.masts : null;
    let cand = all.filter(l => !l.off && (l.dyn || l.k !== 'lamp' || this.ins || this.look.lamps) && !masts?.has(l)).map(l => ({ l, d: (l.p[0] - f.x) ** 2 + (l.p[2] - f.z) ** 2 - (l.dyn ? 400 : 0) })).sort((a, b) => a.d - b.d);
    this.near = cand.slice(0, 6).map(c => c.l).filter(l => l.k !== 'fill');
    const power = (l, i) => {
      let fl = 1;
      if (l.k === 'fire') fl = 0.82 + 0.1 * Math.sin(this.time * 11 + i) + 0.08 * Math.sin(this.time * 23.7 + i * 2) + 0.06 * Math.sin(this.time * 5.3);
      if (l.k === 'candle') fl = 0.92 + 0.08 * Math.sin(this.time * 9 + i * 3);
      if (!l.dyn) fl *= this.staging.uneasy;
      return l.i * fl * (l.dyn ? 6 : this.ins ? 2.2 * this.lightK : 2.5 * this.lightK);
    };
    const taken = this.lighting.place(cand, power); if (taken.size) cand = cand.filter(c => !taken.has(c.l));
    this.pool.forEach((pl, i) => {
      const l = cand[i]?.l; pl.userData.k = l?.k; if (!l) { pl.intensity = 0; return; }
      pl.position.set(l.p[0], l.p[1], l.p[2]); pl.color.set(l.c); pl.distance = l.r * 1.6;
      pl.intensity = power(l, i);
    });
    this.lit = [...(this.lighting.lamps || []), ...this.pool];
  }

  render(dt) {
    const T = this.post?.T, settling = T && T.still >= 0; if (settling) dt = 0;
    this.time += dt; G.uTime.value = this.time;
    this.sky.mesh.position.copy(this.cam.position);
    this.placeSun();
    // no shadow map is drawn for a sun that is out
    if (this.sun.castShadow) { const lit = this.sun.intensity > 0 || !this.sun.shadow.map; this.sun.shadow.autoUpdate = lit; }
    G.uPlayer.value.copy(this.focus); G.uClear.value = this.clearView ? 1 : 0;
    if (!this.indoor) G.uWear.value.z = this.focus.y;
    this.staging.update(dt);
    this.updateLights();
    this.land?.update(dt); this.flora?.update(dt);
    this.cam.updateMatrixWorld(); crowdDetail(this.dyn, this.cam, !!this.fixed); updateFine(this.cam);
    this.lighting.update(settling ? 0 : dt);
    this.fx.update(dt);
    this.survey(dt); this.cutNow = false;
    const g = this.grade;
    if (this.post) {
      const u = this.post.u, L = this.look || LOOKS.day;
      u.uExp.value = (this.exposure || 1) * g.exp / (this.sea && !this.ins ? this.cal || 1 : 1); u.uSat.value = (this.stock?.sat ?? L.sat) * g.sat * 1.12 * (this.ins && !this.ins.show ? R.satIndoor : 1); u.uFade.value = g.fade; u.uFlash.value = g.flash; u.uHurt.value = g.hurt;
      applyGrades(u, g.fx || {}, this, dt);
      if (this.post.mirror) this.post.mirror.uniforms.uFloor.value = this.focus.y;
      u.uDof.value = g.dof; u.uFocus.value = g.focus; u.uDead.value = g.dead || 0; u.uNearDof.value = g.nearDof ?? 1;
      this.cam.updateMatrixWorld();
      this.post.ao.uniforms.uL.value.copy(this.sunDir).transformDirection(this.cam.matrixWorldInverse);
      const vu = this.post.vol.uniforms;
      for (let i = 0; i < this.post.NL; i++) {
        const pl = this.lit[i], k = pl && pl.intensity > 0 ? ({ fire: 1.6, candle: 1.2, window: 0, fill: 0, lamp: 1 }[pl.userData.k] ?? 1) * (this.glowK || 0) : 0;
        if (k) { vu.uLP.value[i].set(pl.position.x, pl.position.y, pl.position.z, k * pl.intensity); vu.uLC.value[i].copy(pl.color); } else vu.uLP.value[i].w = 0;
      } u.uBars.value = g.bars; u.uMem.value = Math.max(g.mem, this.baseMem || 0);
      let amt = 0; const sp = (this._sp = this._sp || new THREE.Vector2());
      if (!this.indoor && !L.night && L.sunI > 1.5 && !this.sea) {
        this.cam.updateMatrixWorld();
        const dir = this.cam.getWorldDirection(_s), facing = dir.dot(this.sunDir);
        if (facing > 0.2) { _p.copy(this.cam.position).addScaledVector(this.sunDir, 500).project(this.cam); sp.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5); amt = Math.min(1, (facing - 0.2) * 2); u.uRayCol.value.setRGB(...L.sunCol).multiplyScalar(0.06 * L.sunI); }
      }
      if (this.post.meter) this.post.adapt.uniforms.uMeter.value.y = this.sea || g.fx?.scope > 0.3 ? 0 : this.meterK ?? 0;
      if (this.post.meter && this.baked > 0 && this.aim !== undefined) this.post.adapt.uniforms.uMeter.value.x = this.aim + Math.max(-3, Math.min(1, Math.log2(Math.max(1e-3, this.bakedNow() / this.baked)))); // dimming a room on purpose stays dim
      if (this.post.meter) { const S = this.lighting.subject, u = this.post.meter.uniforms.uSubj.value; if (S) { _p.copy(S.at).project(this.cam); u.set(_p.x * 0.5 + 0.5, _p.y * 0.5 + 0.5, _p.z < 1 ? 2 : 0); } else u.z = 0; actorLight.tExpo.value = this.post.eA.texture; } else actorLight.tExpo.value = noExposure;
      const held = (g.fx?.freeze || 0) > 0.5 || this.held;
      this.post.render(this.scene, this.cam, sp, amt, this.time, this.q.shadow ? this.sun : null, { dt: settling ? 1 / 60 : dt, movers: this.movers, shutter: held ? 0 : R.shutter * (this.playing ? R.playShutter : 1) * (this.motion ?? 1) * (g.blur ?? 1) });
      if (settling) T.still = -1;
    } else {
      this.r.toneMappingExposure = (this.exposure || 1) * g.exp * (1 - g.fade);
      this.r.setRenderTarget(null); this.r.render(this.scene, this.cam);
    }
  }
}
