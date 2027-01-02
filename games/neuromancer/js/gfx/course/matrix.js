// Cyberspace: the void, the mirrored grid and the constructs of each sector.
import * as THREE from '../three.js';
import { C, rgb, tex, fogU, mat4, Many, haze, volLight } from './common.js';
import { envU, voidSky, lightU, dataMat, ghostMat, floorMat, latticeMat, panelMat, galaxy, domeMat, shadowMat } from './cybershade.js';
import { traffic, pillarGeo, pillarMat, glows, halo } from './fx.js';
import { Field } from './field.js';
import { Solid } from './solid.js';
import * as K from './constructs.js';

const TAU = Math.PI * 2;

// Art direction per sector. `build` lays out the constructs.
export const THEMES = {
  dream: { desat: 0.75, gate: '#e0e8ff', bit: '#ffffff', cols: ['#c0c8d8', '#8090a8', '#e0e0e8'],
    sky: { top: '#030305', hor: '#1c1f26', bot: '#08090c', glow: '#8090a8', gk: 0.25, glow2: '#606878', nebc: '#50586a', nk: 0.6, neb: 1.2, stars: 1.5 },
    fog: { c: '#14161c', d: 0.0016 }, grid: { c: '#a0a8b8', k: 0.45, check: 0.05 }, build: dream },
  bama: { gate: '#40e0ff', bit: '#ffe080', cols: ['#2080ff', '#20c0ff', '#5060ff', '#ffb020', '#c040ff', '#20e0c0'],
    sky: { top: '#010208', hor: '#0a1a40', bot: '#030612', glow: '#4080ff', gk: 0.35, glow2: '#6030c0', g2k: 0.5, nebc: '#1838a0', nk: 0.5, neb: 1, stars: 1.2, dir: [0.1, 0.05, -1] },
    fog: { c: '#0a1634', d: 0.0013, glow: '#3050c0', gk: 0.12 }, grid: { c: '#30a0ff', c2: '#80f0ff', k: 0.55, check: 0.06 }, build: bama },
  sensenet: { gate: '#ffe040', bit: '#ffe080', cols: ['#ff3060', '#ff9020', '#ffe020', '#30ff80', '#30a0ff', '#a040ff'],
    sky: { top: '#05010a', hor: '#2a0a3a', bot: '#0a0210', glow: '#ff40c0', gk: 0.3, glow2: '#3060ff', g2k: 0.5, nebc: '#8020a0', nk: 0.5, aurora: 0.25, stars: 0.8 },
    fog: { c: '#160622', d: 0.0016, glow: '#ff40c0', gk: 0.08 }, grid: { c: '#ff40c0', c2: '#40e0ff', k: 0.5, style: 2, circ: 0 }, build: sensenet, ice: '#ff3080' },
  spheres: { gate: '#ffffff', bit: '#ffe080', cols: ['#ff4040', '#ffb020', '#40ff80', '#e060ff', '#40d0ff', '#ff7030'],
    sky: { top: '#020a2c', hor: '#08206a', bot: '#020824', glow: '#4080ff', gk: 0.25, glow2: '#2060c0', g2k: 0.2, nebc: '#2050c0', nk: 0.25, stars: 0.4, sharp: 4 },
    fog: { c: '#061a58', d: 0.0034 }, traffic: 0.4, grid: null, build: spheres, rock: 'c_orbmine' },
  paradise: { gate: '#60a0ff', bit: '#ffe080', cols: ['#ff8020', '#ffc040', '#ff4050', '#ff60a0', '#a0ff60'],
    sky: { top: '#060302', hor: '#3a1c0c', bot: '#0c0603', glow: '#3080ff', gk: 0.35, glow2: '#ff6020', g2k: 0.4, nebc: '#a04a18', nk: 0.45, stars: 1 },
    fog: { c: '#2a140a', d: 0.0017, glow: '#3060ff', gk: 0.1 }, grid: { c: '#ff9030', c2: '#ffd080', k: 0.5, check: 0.04 }, build: paradise, tex: ['glyphs'] },
  berne: { gate: '#c0f0ff', bit: '#ffe080', cols: ['#a0d8ff', '#e0f0ff', '#60a0e0', '#80c0ff'],
    sky: { top: '#02050a', hor: '#16304a', bot: '#050a10', glow: '#c0e0ff', gk: 0.25, dir: [0, 0.18, -1], glow2: '#4080c0', g2k: 0.3, nebc: '#306090', nk: 0.3, aurora: 0.2, stars: 1 },
    fog: { c: '#0a1828', d: 0.0016, glow: '#80b0ff', gk: 0.06 }, grid: { c: '#80c8ff', c2: '#ffffff', k: 0.5, check: 0.03, refl: 1 }, build: berne, ice: '#ff4060' },
  sikkim: { gate: '#fff0a0', bit: '#ffe080', cols: ['#ff60b0', '#ff90c8', '#ff4080', '#ffc040'],
    sky: { top: '#080402', hor: '#3a2408', bot: '#0c0803', glow: '#ffb040', gk: 0.25, glow2: '#ff4090', g2k: 0.4, nebc: '#a06010', nk: 0.45, stars: 0.8 },
    fog: { c: '#2a1a08', d: 0.0015, glow: '#ffa030', gk: 0.1 }, grid: { c: '#ffb030', c2: '#ff60b0', k: 0.4, style: 1 }, build: sikkim },
  freeside: { gate: '#ff60b0', bit: '#ffe080', cols: ['#20ffd0', '#ff50a0', '#ffd060', '#60a0ff'],
    sky: { top: '#010608', hor: '#08343c', bot: '#020a0c', glow: '#ff60b0', gk: 0.3, glow2: '#20ffd0', g2k: 0.35, nebc: '#108080', nk: 0.45, aurora: 0.6, stars: 1 },
    fog: { c: '#06262c', d: 0.0015, glow: '#ff50a0', gk: 0.08 }, grid: { c: '#20e0c0', c2: '#ff60b0', k: 0.5 }, build: freeside },
  ta: { gate: '#60c0ff', bit: '#ffe080', cols: ['#4060c0', '#8090c0', '#2050c0', '#6080ff'],
    sky: { top: '#000002', hor: '#0c1428', bot: '#020308', glow: '#30ff90', gk: 0.22, glow2: '#3040a0', g2k: 0.4, nebc: '#203060', nk: 0.5, stars: 0.7 },
    fog: { c: '#080e1c', d: 0.0014, glow: '#20c070', gk: 0.06 }, grid: { c: '#4070c0', c2: '#40ff90', k: 0.45, refl: 1.1, check: 0.02 }, build: ta },
  kuang: { gate: '#80ffc0', bit: '#ffe080', cols: ['#20ff80', '#60ffc0', '#10c060', '#a0ffd0'],
    sky: { top: '#020403', hor: '#0c2a1e', bot: '#030806', glow: '#30ff90', gk: 0.2, glow2: '#a040ff', g2k: 0.3, nebc: '#108050', nk: 0.3, aurora: 0.25, stars: 1 },
    fog: { c: '#061410', d: 0.0015, glow: '#30ff90', gk: 0.05 }, grid: { c: '#30e080', c2: '#c0ffe0', k: 0.35, style: 3 }, build: kuang },
  core: { gate: '#80e0ff', bit: '#ffe080', cols: ['#3080ff', '#40c0ff', '#80a0ff', '#20e0c0'],
    sky: { top: '#01030a', hor: '#0a2448', bot: '#020610', glow: '#4080ff', gk: 0.45, glow2: '#20e0a0', g2k: 0.35, nebc: '#1848b0', nk: 0.5, stars: 0.8 },
    fog: { c: '#081a38', d: 0.0013, glow: '#3070ff', gk: 0.14 }, grid: { c: '#40a0ff', c2: '#40ffc0', k: 0.55, refl: 1 }, build: core, foe: 'c_leech', iceStyle: 1 },
  shadow: { gate: '#a0c0ff', bit: '#ffe080', cols: ['#2060ff', '#4080ff', '#80a0ff', '#6040ff'],
    sky: { top: '#000010', hor: '#081880', bot: '#020630', glow: '#3060ff', gk: 0.3, glow2: '#20c080', g2k: 0.3, nebc: '#1030e0', nk: 0.6, stars: 0.6, sharp: 8 },
    fog: { c: '#050e48', d: 0.0018 }, grid: { c: '#4080ff', c2: '#a0c0ff', k: 0.5, check: 0.12 }, build: shadow, foe: 'c_leech', iceStyle: 1 },
};

export async function buildMatrix(cv) {
  const { R, d, r, bag, c } = cv, q = R.q, th = cv.th = THEMES[d.theme] || THEMES.bama;
  cv.gateC = th.gate; cv.bitC = th.bit;
  const names = ['circuit', 'cracks', 'clouds', 'cells', ...(th.tex || [])];
  const T = Object.fromEntries(await Promise.all(names.map(async n => [n, await tex(n)])));
  const floor = cv.floor = -d.h - 16;
  const E = envU({ ...th.sky, cloud: T.clouds });
  const F = fogU({ dir: th.sky.dir || [0, 0.1, -1], start: 20, ...th.fog });
  const L = lightU({ key: [-0.5, 0.7, 0.5], keyC: th.sky.glow, keyK: 1.6, top: th.sky.hor, bot: th.sky.bot, ambK: 5, floor, bounce: 0.35, fall: 25 });
  const X = cv.X = { q, E, F, L, ...T };

  const loop = cv.loop ? 1600 : 0, len = loop || c.len;
  const dens = { min: 0.3, low: 0.55, medium: 0.8, high: 1, ultra: 1.2 }[R.tier] || 1;
  const far = { min: 700, low: 1000, medium: 1300, high: 1500, ultra: 1800 }[R.tier] || 1400;
  if (far < 1300) F.uFogC.value.w *= 1300 / far;
  const root = new THREE.Group(); cv.group.add(root);
  const field = new Field(bag, root, { far, loop });
  const sky = voidSky(bag, E, q); cv.group.add(sky);

  await R.setLook({ env: 'night', envI: 0.4, bg: th.sky.top, fog: null, refl: th.grid ? floor : null, reflK: 1,
    grade: { bloom: 0.055, sat: 1.08, contrast: 1.08, streak: 0.3, vig: 0.45, ca: 0.0015, ao: 0.7, ...(th.grade || {}) } });
  R.lamps = [];

  if (th.grid) {
    const g = new THREE.Mesh(bag.own(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2)), floorMat(bag, X, { lane: d.w, ...th.grid }));
    g.position.y = floor; g.frustumCulled = false; g.userData.floor = true; g.renderOrder = 1; cv.group.add(g); cv.follow(g);
  }

  // ---- the kit handed to each sector's builder
  const keep = [], lights = [], glowList = [];
  const W = {
    cv, X, T, r, d, q, bag, field, floor, len, th, loop, dens, far, id: c.id,
    z0: loop ? 0 : 250, z1: loop ? -loop : -len - 700,
    n: k => Math.max(1, Math.round(k * dens * (loop ? loop : len + 950) / 1000)), // per kilometre
    z: () => r.range(W.z1, W.z0),
    at: f => -f * len,
    side: (a, b, p = 1) => (r() < 0.5 ? -1 : 1) * (a + (b - a) * Math.pow(r(), p)),
    pick: (cols = th.cols, k = 1) => rgb(r.pick(cols), k),
    geo: (key, f) => bag.get('g:' + key, f),
    mat: (o = {}) => dataMat(bag, X, { ...(o.style === 1 ? { tex: T.cells, scale: 48 } : o.style === 6 ? { tex: T.cracks } : {}), ...o }),
    ghost: (o = {}) => ghostMat(bag, X, o),
    // keep other scenery out of a circle
    clear: (x, z, rad) => { keep.push([x, z, rad]); },
    free: (x, z, rad = 0) => !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + rad),
    put: (g, m, x, y, z, s = 1, col, o = {}) => {
      const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
      const M = mat4(x, y, z, sx, sy, sz, o.rx || 0, o.ry || 0, o.rz || 0);
      if (!m.transparent && x !== 0) keepClear(g, M, x, d);
      field.put(g, m, M, typeof col === 'string' ? rgb(col, o.k ?? 1) : col, [r(), o.b ?? 1, o.ph ?? r(), o.mv || 0], o.far || o.noRefl ? { far: o.far, noRefl: o.noRefl } : undefined);
    },
    // scatter n things beside the corridor; f(x, z, i)
    scatter: (n, a, b, f, { rad = 10, p = 1.3 } = {}) => { for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) { const x = W.side(a, b, p), z = W.z(); if (!W.free(x, z, rad)) continue; f(x, z, i++); } },
    light: (x, y, z, rad, col, i) => lights.push({ ...volLight(x, y, z, rad, rgb(col), i, rad * rad * 0.05), w: i }),
    glow: (x, y, z, s, col, k = 1, tw = 0) => glowList.push([x, y, z, s, rgb(col, k), tw]),
    pillar: (x, y, z, rad, h, col, k = 0.5) => field.put(W.geo('pillar', pillarGeo), W.geo('pillarM', () => pillarMat(bag, 1, th.fog.d * 0.7)), mat4(x, y, z, rad, h, rad), rgb(col, k)),
    // a one-off object outside the field
    one: (g, m, x, y, z, s = 1, col = '#ffffff', parent = cv.group) => {
      const M = new Many(g, m, 4); M.add(mat4(0, 0, 0, ...(Array.isArray(s) ? s : [s, s, s])), typeof col === 'string' ? rgb(col) : col, [r(), 1, r(), 0]);
      const o = M.build(bag); o.position.set(x, y, z); o.frustumCulled = false; parent.add(o); return o;
    },
    group: (x, y, z, parent = cv.group) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; },
    // something so far off that it barely moves
    afar: (x, y, z, par = 0.9) => { const g = W.group(x, y, z); cv.ticks.push(() => { g.position.z = z - c.s * par; }); return g; },
    lattice: (y, o) => { const g = new THREE.Mesh(W.geo('lat', () => new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2)), latticeMat(bag, X, o)); g.position.y = y; g.frustumCulled = false; g.userData.noRefl = true; cv.group.add(g); cv.follow(g); return g; },
    spin: (o, ax = 0, ay = 0.1, az = 0) => { cv.ticks.push((t, dt) => { o.rotation.x += ax * dt; o.rotation.y += ay * dt; o.rotation.z += az * dt; }); return o; },
    goal: (ahead = 320, y = 0) => W.group(0, y, -len - ahead),
    halo: (parent, col, s, k, x = 0, y = 0, z = 0) => { const h = halo(bag, col, s, k); h.position.set(x, y, z); parent.add(h); return h; },
  };
  W.edge = d.w + 10; // nothing solid nearer the centre line than this
  th.build(W);
  field.build(); field.update(-c.s);
  cv.ticks.push(() => field.update(-c.s));
  cv.field = field;

  if (glowList.length) {
    const g = glows(bag, glowList, { fog: th.fog.d * 0.6 }); root.add(g);
    if (loop) { const g2 = g.clone(); root.add(g2); cv.ticks.push(() => { const k = Math.floor(c.s / loop); g.position.z = -k * loop; g2.position.z = -(k + 1) * loop; }); }
  }
  // data traffic along the lanes
  const tc = th.cols;
  if (th.traffic !== 0) cv.group.add(traffic(bag, Math.round(160 * Math.max(0.4, dens) * (th.traffic || 1)), i => {
    const cross = i % 5 === 0, up = i % 7 === 0;
    const col = rgb(r.pick(tc), r.range(0.5, 1.5));
    if (up) return { x: W.side(d.w + 20, 300), y: r() * 600, z: r() * 1200, v: r.range(40, 120), dir: [0, 1, 0], len: r.range(10, 30), c: col, w: 0.3 };
    if (cross) return { x: r() * 1200, y: r() < 0.5 ? floor + r.range(1, 8) : r.range(d.h + 25, 120), z: r() * 1200, v: r.range(60, 160) * (r() < 0.5 ? 1 : -1), dir: [1, 0, 0], len: r.range(10, 30), c: col, w: 0.3 };
    const under = r() < 0.25;
    return { x: under ? r.range(-d.w, d.w) : W.side(d.w + 6, 260, 1.5), y: under ? floor + r.range(0.5, 6) : r.range(floor + 2, 90), z: r() * 1200, v: r.range(50, 180) * (r() < 0.6 ? 1 : -1), len: r.range(12, 45), c: col, w: r.range(0.15, 0.4) };
  }, { k: 1.6, fog: th.fog.d * 1.5 }));

  // atmosphere
  const vol = haze(R, { d: 0.0016, c: th.fog.c, k: 1.2, far: 400, h: 0.012, y: floor, noise: 0.6 });
  if (vol) bag.own(vol.tex);
  cv.env = { key: { dir: L.uKeyD.value.clone(), k: 0.35 }, vol, aoScale: 4 };
  cv.volLights = lights; cv.volLoop = loop;
  cv.pulse = (x, y, z, col, k = 1) => { L.uPulse.value.set(x, y, z, 1); L.uPulseC.value.set(col).multiplyScalar(k); };
  cv.ticks.push((t, dt) => { L.uPulse.value.w = Math.max(0, L.uPulse.value.w - dt * 0.9); });

  cv.kitLight = { top: th.sky.hor, bottom: th.cols[0], k: 1, side: [], key: [[-0.5, 0.8, -0.2], '#d8e4ff', 2.2], fill: [[0.6, 0.1, -0.7], th.cols[0], 3], rim: [th.gate, 0.7], wear: [0.5, 0.1, 0.6], spec: 1.6 };
  cv.kitAmb = [rgb(th.sky.hor, 8).map(v => v + 0.25), rgb(th.grid?.c || th.cols[0], 0.35)];
  cv.kitFog = [th.fog.c, th.fog.d * 0.6];
  cv.motes = { c: th.grid?.c || th.cols[4] || th.cols[0], c2: '#ffffff', k: 0.9 };
  cv.probeScene = () => studio(W);
  return W;
}

// Slide a solid construct sideways until none of it stands in the flight corridor.
const _box = new THREE.Box3(), _lane = new THREE.Box3(), _pt = new THREE.Vector3();
function keepClear(g, M, x, d) {
  _lane.min.set(-d.w - 3, -d.h - 3, -1e9); _lane.max.set(d.w + 3, d.h + 3, 1e9);
  if (!g.boundingBox) g.computeBoundingBox();
  if (!_box.copy(g.boundingBox).applyMatrix4(M).intersectsBox(_lane)) return;
  const P = g.attributes.position, s = Math.sign(x); let push = 0;
  for (let i = 0; i < P.count; i++) {
    _pt.fromBufferAttribute(P, i).applyMatrix4(M);
    if (_pt.y > _lane.min.y && _pt.y < _lane.max.y) push = Math.max(push, _lane.max.x - _pt.x * s);
  }
  M.elements[12] += s * push;
}

// What polished hulls reflect in cyberspace: the sector's own sky plus broad strips of its colours,
// so that dark metal keeps a readable form.
function studio(W) {
  const { th, bag, X, q } = W, sc = new THREE.Scene(); sc.add(voidSky(bag, X.E, q));
  const g = bag.own(new THREE.PlaneGeometry(1, 1));
  const strip = (col, k, x, y, z, w, h) => { const m = new THREE.Mesh(g, bag.own(new THREE.MeshBasicMaterial({ color: C(col, k), side: THREE.DoubleSide }))); m.position.set(x, y, z); m.scale.set(w, h, 1); m.lookAt(0, 0, 0); sc.add(m); };
  strip('#e0e8ff', 2.2, -3, 8, 3, 7, 1.5); strip('#e0e8ff', 1.2, 4, 8, -3, 6, 0.8);
  strip(th.cols[0], 3, 9, 1, 0, 14, 1.2); strip(th.cols[1] || th.cols[0], 3, -9, 1.5, -2, 14, 1.2);
  strip(th.gate, 2.5, 0, 2, -9, 10, 1.5); strip(th.cols[2] || th.gate, 1.0, 2, 3, 9, 8, 1.2);
  strip(th.grid?.c || th.cols[0], 0.25, 0, -8, 0, 14, 14);
  for (let i = 0; i < 10; i++) { const a = i * 2.4; strip(th.cols[i % th.cols.length], 4, Math.cos(a) * 9, -1 + (i % 4) * 1.5, Math.sin(a) * 9, 0.4, 2 + (i % 3)); }
  return sc;
}

// ------------------------------------------------------------------ shared dressing
function city(W, { n = 110, a = 0, b = 340, s = [0.6, 1.3], cols, mat, kinds = [0, 1, 2, 3], k = 1, tall = 1 } = {}) {
  const { r } = W, G = kinds.map((kd, i) => W.geo('tw' + i + kd, () => K.tower(i * 5 + 3, kd)));
  const m = mat || W.mat({ style: 0, pat: 0.8, edge: 1.2, scan: 0.6 });
  W.scatter(W.n(n), W.edge + 16 + a, b, (x, z, i) => { const sc = r.range(s[0], s[1]) * (0.8 + Math.abs(x) / 500); W.put(G[i % G.length], m, x, W.floor, z, [sc, sc * tall * r.range(0.7, 1.3), sc], W.pick(cols, k), { ry: r.int(0, 3) * Math.PI / 2, b: r.range(0.6, 1.2) }); });
  return m;
}
function carpet(W, { n = 90, cols, mat, a = -10 } = {}) {
  const { r } = W, G = [0, 1].map(i => W.geo('bl' + i, () => K.blocks(i)));
  const m = mat || W.mat({ style: 1, scale: 32, pat: 0.7, edge: 0.35, ew: 0.08, glow: 1 });
  W.scatter(W.n(n), Math.max(0, W.edge + a), 380, (x, z, i) => { const s = r.range(0.8, 1.5); W.put(G[i % 2], m, x, W.floor, z, [s, s * 0.6, s], W.pick(cols, 0.8), { ry: r.int(0, 3) * Math.PI / 2, far: 1000, noRefl: true }); }, { rad: 20, p: 1 });
  // a low strip under the flight path
  for (let z = W.z0; z > W.z1; z -= 70 / Math.max(0.5, W.dens)) W.put(G[r.int(0, 1)], m, r.range(-10, 10), W.floor, z, [1, 0.22, 1], W.pick(cols, 0.6), { far: 800, noRefl: true, b: 0.4 });
}
function skyline(W, { n = 40, cols, k = 0.8 } = {}) {
  if (W.q.lite) return;
  const { r } = W, g = W.geo('far', () => K.far_(1)), m = W.mat({ style: 1, scale: 80, pat: 1.2, edge: 0.8, ew: 0.5, fogK: 0.6 });
  for (let i = 0; i < W.n(n); i++) { const s = r.range(1, 2.2); W.put(g, m, W.side(380, 900), W.floor, W.z(), [s, s * r.range(0.6, 1.4), s], W.pick(cols, k), { far: 2200 }); }
}
function floaters(W, { n = 50, cols, a = 8, b = 160, s = [0.3, 1], mat } = {}) {
  const { r } = W, G = [0, 1].map(i => W.geo('mod' + i, () => K.module_(i)));
  const m = mat || W.mat({ style: 2, scale: 8, ew: 0.06, depth: 1.5, pat: 1, edge: 1.5, move: [0.6, 0.4, 0.2, 2], alt: '#ffffff', mix: 0.4 });
  W.scatter(W.n(n), W.edge + a, b, (x, z, i) => W.put(G[i % 2], m, x, r.range(W.floor + 10, 70), z, r.range(s[0], s[1]), W.pick(cols), { rx: r() * 3, ry: r() * 3, mv: 1, far: 900 }), { rad: 5 });
}
function motesOf(W, { n = 300, cols, s = [0.4, 1.5], mat } = {}) {
  const { r } = W, g = W.geo('cube', () => K.cube(1)), m = mat || W.mat({ style: 3, pat: 0, edge: 2, ew: 0.08, glow: 2, move: [1, 1, 0.5, 1.5], body: 0.5 });
  for (let i = 0; i < W.n(n); i++) { const under = r() < 0.15; W.put(g, m, under ? r.range(-W.d.w, W.d.w) : W.side(W.edge, 140, 1.6), under ? r.range(W.floor + 2, -W.d.h - 6) : r.range(W.floor + 3, 60), W.z(), r.range(s[0], s[1]), W.pick(cols), { rx: r() * 3, ry: r() * 3, mv: 1, far: 600, noRefl: true }); }
}
function beacons(W, { n = 8, cols, k = 0.35 } = {}) {
  const { r } = W;
  for (let i = 0; i < W.n(n); i++) { const x = W.side(W.edge + 30, 300), z = W.z(), col = r.pick(cols || W.th.cols); W.pillar(x, W.floor, z, r.range(2, 6), r.range(200, 500), col, k); if (i % 2 === 0) W.light(x, W.floor + 20, z, 90, col, 2500); }
}
function bridges(W, { n = 4, cols, mat } = {}) {
  const { r } = W, g = W.geo('bridge', () => K.bridge(100)), m = mat || W.mat({ style: 0, edge: 1.5, glow: 2 });
  for (let i = 0; i < W.n(n); i++) W.put(g, m, 0, W.d.h + r.range(28, 60), W.at((i + r.range(0.2, 0.8)) / W.n(n)), [1.6, 1.2, 1.2], W.pick(cols));
}
function portalGoal(W, col = W.th.gate, ahead = 300) {
  const g = W.goal(ahead, W.floor), m = W.mat({ style: 0, scale: 30, ew: 0.3, fogK: 0.35, edge: 2 });
  W.one(W.geo('portal', K.portal), m, 0, 0, 0, 1.3, col, g);
  const inner = W.group(0, 40, 0, g);
  W.spin(W.one(W.geo('gem', () => K.gem(1, 1.5, 6)), W.mat({ style: 6, scale: 1.2, ew: 0.02, fogK: 0.3, pat: 2, edge: 3 }), 0, 0, 0, 14, col, inner), 0, 0.5);
  W.spin(W.one(W.geo('hoopS', () => K.hoop(24, 1.2, 1.5, 48, 6)), m, 0, 0, 0, 1, col, inner), 0, 0, 0.3);
  W.halo(inner, col, 100, 0.35);
  W.light(0, 20, -W.len - ahead + 30, 200, col, 12000);
  return g;
}

// ------------------------------------------------------------------ sectors
function bama(W) {
  const { r, floor } = W, cool = ['#2070ff', '#20b0ff', '#5050ff', '#20d0d0'], warm = ['#ffb020', '#c040ff', '#ff6030'];
  const zig = W.geo('zig', () => K.ziggurat(11, 220, 150));
  const red = W.mat({ style: 0, bodyC: '#a02830', body: 2.2, scale: 40, ew: 0.25, edge: 1.8, pat: 1.8, glow: 4, scan: 1, fogK: 0.5, rough: 0.35 });
  const pyramid = (x, z, s, ry = 0.5) => {
    W.clear(x, z, 130 * s); for (let k = 1; k < 6; k++) W.clear(x * (1 - k / 7), z + k * 70, 60); W.put(zig, red, x, floor, z, s, '#ff1424', { ry, far: 2400 });
    W.pillar(x, floor + zig.userData.top * s - 10, z, 7 * s, 900, '#ff2030', 0.9);
    W.glow(x, floor + 90 * s, z, 260 * s, '#ff1020', 0.35); W.glow(x, floor + zig.userData.top * s - 20 * s, z, 60 * s, '#ff4030', 1.2);
    W.light(x * 0.6, floor + 40, z + 60, 220, '#ff2030', 16000);
  };
  const cubes = (x, z, nx = 6, ny = 4, nz = 6) => {
    const g = W.geo('vault', () => K.vault(10)), m = W.geo('vaultM', () => W.mat({ style: 2, bodyC: '#104020', scale: 10, ew: 0.12, depth: 2, pat: 1.4, edge: 2, glow: 1.6, alt: '#c0ff80', mix: 0.5, fogK: 0.7, move: [0.8, 0, 0, 0.8] }));
    W.clear(x, z, 70); for (let k = 1; k < 4; k++) W.clear(x * (1 - k / 5), z + k * 60, 40); const st = 15;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      if (i > 0 && i < nx - 1 && k > 0 && k < nz - 1 && j < ny - 1) continue;
      if (j > 1 && r() < 0.25 * j) continue;
      W.put(g, m, x + (i - nx / 2) * st, floor + 8 + j * st, z + (k - nz / 2) * st, 1.2, r() < 0.1 ? '#80ff60' : '#18ff50', { mv: 1, ph: (i + j + k) * 0.08, b: r.range(0.7, 1.3) });
    }
    W.glow(x, floor + 30, z, 150, '#20ff50', 0.25); W.light(x * 0.7, floor + 30, z, 150, '#20ff50', 7000);
  };
  if (W.id === 'library') {
    // the public library: a colonnaded hall of primitive ice
    const lib = W.geo('lib', () => { const S = new Solid(); S.box(0, 0, 0, 160, 8, 80); S.box(0, 8, 0, 150, 6, 70); S.set(0.6, 0.3); S.box(0, 14, -8, 120, 40, 40);
      for (let i = 0; i < 14; i++) { S.set(1, 0, i / 14); S.prism(-65 + i * 10, 14, 28, 2.6, 2.2, 40, 10, 0, false); }
      S.set(1, 0, 0.5); S.box(0, 54, 0, 146, 8, 66, ''); S.set(1, 1); S.box(0, 57, 33.2, 140, 1.5, 0.5, ''); S.set(1, 0.1);
      S.at(0, 62, 0, 0, s => s.prism(0, 0, 0, 100, 0, 22, 4, Math.PI / 4, false, 1, 1, 0.45)); return S.build(); });
    const z = W.at(0.75); W.clear(130, z, 110); W.put(lib, W.mat({ style: 1, scale: 40, ew: 0.3, edge: 2, fogK: 0.6, bodyC: '#605848' }), 140, floor, z, 1, '#ffd090', { ry: -Math.PI / 2 + 0.4 });
    W.light(90, floor + 40, z, 160, '#ffc080', 8000);
    pyramid(-230, W.at(0.3), 0.9);
  } else if (W.id === 'october') {
    // keep the near left side open for the tier the three figures stand on
    for (let z = 0; z > -W.len - 300; z -= 50) W.clear(-50, z, 70);
    pyramid(-300, W.at(0.75), 1.3); cubes(110, W.at(0.25)); pyramid(260, W.at(1.1), 1.3, 0.2);
  } else {
    pyramid(-175, W.at(W.id === 'home' ? 0.42 : 0.35), 1.1);
    cubes(105, W.at(W.id === 'home' ? 0.62 : 0.6));
    pyramid(260, W.at(1.15), 1.3, 0.2);
    cubes(-120, W.at(0.95), 5, 3, 5);
  }
  // spiral arms of military systems
  const gal = W.afar(-380, 420, -1500, 0.97); gal.rotation.set(0.75, 0, 0.3);
  gal.add(galaxy(W.bag, W.X, { r: 650, n: Math.round(5000 * W.dens), c: '#e0e8ff', c2: '#5070ff', k: 1.6, rnd: r }));
  W.halo(gal, '#8090ff', 260, 0.5);
  const gal2 = W.afar(700, 260, -1500, 0.97); gal2.rotation.set(0.7, 0, -0.5);
  gal2.add(galaxy(W.bag, W.X, { r: 260, n: Math.round(1200 * W.dens), c: '#ffe0c0', c2: '#ff6040', k: 1.2, arms: 2, rnd: r }));

  const m = city(W, { n: 80, cols: cool, a: 14, s: [0.5, 1.2] });
  city(W, { n: 18, cols: warm, a: 60, mat: W.mat({ style: 1, alt: '#ffffff', pat: 1, edge: 1, scale: 40 }), kinds: [1, 2] });
  carpet(W, { cols: cool }); skyline(W, { cols: [...cool, '#ff3040', '#20ff60'] });
  floaters(W, { n: 30, cols: [...cool, ...warm] }); motesOf(W, { n: 160, cols: cool }); beacons(W, { n: 6, cols: cool });
  
  // the transparent chessboard overhead
  W.lattice(190, { c: '#3080ff', s: 40, k: 0.22, check: 0.05 });
  if (W.q.detail) { const g = W.geo('cube', () => K.cube(1)), gm = W.ghost({ edge: 0.8, rim: 0.1, fill: 0.02, ew: 0.5 });
    for (let i = 0; i < W.n(14); i++) W.put(g, gm, Math.round(W.side(80, 400) / 40) * 40 + 20, 170 - r.int(0, 2) * 40, Math.round(W.z() / 40) * 40 + 20, 40, '#4080ff', { noRefl: true }); }
  portalGoal(W, W.id === 'october' ? '#ff3040' : '#40c0ff', 400);
}

function dream(W) {
  const { r, floor } = W, cols = W.th.cols;
  const gm = W.ghost({ edge: 1.6, rim: 0.25, fill: 0.015, ew: 0.12, move: [0.5, 0.3, 0.1, 2], grow: [700, 250, 0, 0] });
  const fr = W.geo('frame', () => K.frame(10, 0.25)), cu = W.geo('cube', () => K.cube(1));
  // lattices unfolding
  for (let i = 0; i < W.n(26); i++) {
    const cx = W.side(W.edge + 25, 200), cy = r.range(floor + 20, 70), cz = W.z(), s = r.range(0.8, 1.6), n = r.int(2, 4);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) if (r() < 0.55) W.put(fr, gm, cx + (a - n / 2) * 10 * s, cy + (b - n / 2) * 10 * s, cz + (c - n / 2) * 10 * s, s, W.pick(cols), { b: r.range(0.4, 1.2), noRefl: true });
    W.put(cu, gm, cx, cy, cz, 4 * s, '#ffffff', { mv: 1, b: 1.5 });
  }
  const m = W.mat({ style: 0, pat: 0.6, edge: 1.4, bodyC: '#40444c', grow: [800, 300, 0, 0] });
  city(W, { n: 50, mat: m, a: 30, s: [0.5, 1.1] });
  floaters(W, { n: 40 }); motesOf(W, { n: 200 });
  W.lattice(120, { c: '#a0a8b8', s: 30, k: 0.2, check: 0.04 });
  const g = W.afar(0, 60, -900, 0.6);
  for (let i = 0; i < 4; i++) W.spin(W.one(W.geo('poly' + (i % 2), () => K.poly(i % 2)), W.ghost({ edge: 1.5, rim: 0.3, fill: 0.01, ew: 0.6 }), 0, 0, 0, 60 + i * 40, '#c0c8d8', g), 0.05 * (i + 1), 0.08 * (i % 2 ? 1 : -1));
  W.halo(g, '#c0c8e0', 300, 0.4);
}

function sensenet(W) {
  const { r, floor } = W, cols = W.th.cols;
  const px = W.mat({ style: 4, scale: 1.0, mix: 0.8, pat: 0.9, edge: 0.9, ew: 0.08, bodyC: '#201828', rough: 0.2 });
  const walls = [0, 1, 2].map(i => W.geo('maze' + i, () => K.mazeWall(i)));
  const maze = W.id === 'probe';
  // the pixel maze
  for (let z = W.z0; z > W.z1; z -= 40) for (const s of [-1, 1]) {
    if (r() < (maze ? 0.85 : 0.5)) W.put(r.pick(walls), px, s * (W.edge + (maze ? 14 : 24) + r.pick([0, 0, 10])), floor, z, [1, r.range(0.7, 1.3), 1], W.pick(cols));
    for (let k = 1; k < (W.q.lite ? 2 : 4); k++) if (r() < 0.6) W.put(r.pick(walls), px, s * (W.edge + 12 + k * 45), floor, z, [1.5, r.range(1, 2.6), 1], W.pick(cols), { ry: r() < 0.3 ? Math.PI / 2 : 0 });
  }
  city(W, { n: 40, a: 150, mat: W.mat({ style: 4, scale: 2.5, mix: 0.7, pat: 0.8, edge: 1, ew: 0.2 }), s: [0.9, 1.6] });
  skyline(W, {});
  // translucent planes shuffling like a trick deck
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2));
  const pm = panelMat(W.bag, W.X, { mode: 1, k: 1.5, mix: 0.35, move: [0.8, 0.5, 0.5, 1.5] });
  const pm2 = panelMat(W.bag, W.X, { mode: 1, k: 1.3, mix: 0.5, move: [0.6, 0.8, 0, 2] });
  const decks = W.n(maze ? 10 : 26);
  for (let i = 0; i < decks; i++) {
    const s = r() < 0.5 ? -1 : 1, x = s * r.range(W.edge + 14, 110), y = r.range(0, 45), z = W.z(), col = W.pick(cols), n = r.int(5, 10), sc = r.range(3, 6), fan = r() < 0.5;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1) - 0.5;
      if (fan) W.put(quad, pm2, x + t * sc * 3, y - Math.abs(t) * sc, z + j * 0.8, [sc * 0.7, sc, 1], col, { rz: -t * 1.6, ry: -s * 0.5, mv: 0.6, ph: j * 0.1, far: 800 });
      else W.put(quad, pm, x + s * j * 1.5, y + j * 0.5, z - j * sc * 0.8, [sc * 0.7, sc, 1], j % 2 ? col : W.pick(cols), { ry: -s * 0.9, mv: 1, ph: j * 0.07, far: 800 });
    }
  }
  for (let i = 0; i < W.n(maze ? 60 : 140); i++) { const sc = r.range(2, 7); W.put(quad, pm2, W.side(W.edge + 8, 160, 1.5), r.range(floor + 10, 70), W.z(), [sc * 0.7, sc, 1], W.pick(cols), { ry: r() * 3, rz: r.range(-0.4, 0.4), mv: 1, far: 800 }); }
  // big screens
  const big = panelMat(W.bag, W.X, { mode: 1, k: 0.8, mix: 0.6 });
  for (let i = 0; i < W.n(8); i++) { const s = r() < 0.5 ? -1 : 1, x = s * r.range(90, 200), y = r.range(40, 90), z = W.z(), col = r.pick(cols); W.put(quad, big, x, y, z, [30, 18, 1], col, { ry: -s * 1.0 }); W.light(x * 0.8, y - 20, z, 120, col, 4000); }
  motesOf(W, { n: 200, mat: W.mat({ style: 4, scale: 0.25, mix: 0.5, edge: 1.5, ew: 0.05, move: [1, 1, 0.5, 1.5] }) });
  beacons(W, { n: 6 });
  // Sense/Net's pyramid of media
  const g = W.goal(420, floor);
  W.one(W.geo('zigS', () => K.ziggurat(7, 200, 170)), W.mat({ style: 4, scale: 4, mix: 0.9, pat: 1.2, edge: 2, ew: 0.5, fogK: 0.4 }), 0, 0, 0, 1.4, '#ff40c0', g).rotation.y = 0.6;
  W.halo(g, '#ff40c0', 350, 0.35, 0, 150, 0);
}

function spheres(W) {
  const { r, d } = W, S = 24, cols = W.th.cols;
  const ball = W.geo('ball', () => K.sphere(W.q.detail > 1 ? 24 : 14)), ballB = W.geo('ballB', () => K.sphere(48));
  const frost = W.mat({ style: 5, scale: 3, depth: 0.6, pat: 1.5, edge: 0, bodyC: '#404850', rough: 0.2, metal: 0, mix: 0.6, move: [0.7, 0, 0, 0.5] });
  const rm = W.mat({ style: 3, pat: 0, edge: 0, body: 0, glow: 1.3 });
  const lit = W.geo('rodL', () => new Solid().set(1, 1).box(0, -0.5, 0, 1, 1, 1, '').build());
  const hoop = W.geo('hoop1', () => K.hoop(1.35, 0.025, 0.025, 40)), hm = W.ghost({ edge: 0, rim: 0.5, fill: 1.2, ew: 0.05, move: [0.8, 1, 0.4, 0] });
  const span = W.q.lite ? 5 : 7, step = W.q.lite ? 2 : 1;
  const inside = (x, y, m) => Math.abs(x) < d.w + m && Math.abs(y) < d.h + m;
  let zi = 0;
  for (let z = Math.floor(W.z0 / S) * S; z > W.z1; z -= S * step, zi++) {
    const band = Math.floor(zi / 6);
    for (let i = -span; i <= span; i++) for (let j = -5; j <= 5; j++) {
      const x = i * S + S / 2, y = j * S + S / 2; if (inside(x, y, 12)) continue;
      if (r() > 0.065 * Math.max(0.6, W.dens)) continue;
      const rad = r.pick([3, 4, 4, 5.5, 7]), col = cols[(Math.abs(i * 3 + j * 5 + band) + (r() < 0.3 ? 1 : 0)) % cols.length];
      W.put(ball, frost, x, y, z, rad, col, { mv: 1, b: r.range(0.7, 1.3), far: 560 });
      if (rad > 4 && r() < 0.6) W.put(hoop, hm, x, y, z, rad, col, { rx: r() * 3, ry: r() * 3, mv: 1, far: 500 });
    }
    // the grid they hang on
    if (zi % 2 === 0) {
      for (let j = -5; j <= 6; j += 1) { const y = j * S - S / 2; if (Math.abs(y) < d.h + 8) { for (const s of [-1, 1]) W.put(lit, rm, s * (d.w + 14 + span * S / 2), y, z, [span * S, 0.16, 0.16], '#80b0ff', { b: 0.9, far: 600 }); } else W.put(lit, rm, 0, y, z, [span * S * 2, 0.16, 0.16], '#80b0ff', { b: 0.9, far: 600 }); }
      for (let i = -span; i <= span; i++) { const x = i * S + S / 2; if (Math.abs(x) < d.w + 10) continue; W.put(lit, rm, x, 0, z, [0.16, 12 * S, 0.16], '#80b0ff', { b: 0.9, far: 600 }); }
    }
    for (let i = -span; i <= span; i += 2) for (let j = -5; j <= 5; j += 2) { const x = i * S + S / 2, y = j * S + S / 2; if (!inside(x, y, 10)) W.put(lit, rm, x, y, z - S * step / 2, [0.14, 0.14, S * step], '#80b0ff', { b: 0.6, far: 500 }); }
  }
  // great vaults further out
  const vault = W.mat({ style: 5, scale: 2, depth: 0.8, pat: 0.8, edge: 0, rough: 0.4, metal: 0, fogK: 0.6 });
  for (let i = 0; i < W.n(6); i++) { const x = W.side(150, 260), y = r.range(-80, 100), z = W.z(), col = r.pick(cols), s = r.range(25, 45); W.put(ballB, vault, x, y, z, s, col); W.put(hoop, hm, x, y, z, s, col, { rx: 1.2, mv: 1 }); W.light(x * 0.7, y, z, 160, col, 6000); }
  const g = W.goal(300, 0);
  W.one(ballB, W.mat({ style: 5, scale: 2, depth: 0.8, pat: 1.1, edge: 0, rough: 0.4, metal: 0, fogK: 0.3 }), 0, 0, 0, 50, '#ffb020', g);
  for (let i = 0; i < 3; i++) { const h = W.one(hoop, W.ghost({ edge: 0, rim: 0.5, fill: 1.2, ew: 0.05 }), 0, 0, 0, 55 + i * 10, '#c0e0ff', g); h.rotation.x = i; W.spin(h, 0.1 * i, 0.2, 0.1); }
  W.halo(g, '#ffb040', 220, 0.4);
}

function paradise(W) {
  const { r, floor } = W, cols = W.th.cols;
  const G = [0, 1, 2].map(i => W.geo('camp' + i, () => K.campus(i)));
  const m = W.mat({ style: 1, scale: 36, pat: 0.9, edge: 1.3, bodyC: '#4a3a30', alt: '#ffe0a0', mix: 0.6 });
  const gm = W.ghost({ edge: 0.7, rim: 0.1, fill: 0.01, ew: 0.15 });
  W.scatter(W.n(60), W.edge + 35, 300, (x, z, i) => { const s = r.range(0.9, 1.8), ry = r() * 3; W.put(G[i % 3], m, x, floor, z, s, W.pick(['#ff8030', '#c06030', '#ff5040', '#d09050']), { ry, b: r.range(0.5, 1) }); if (i % 3 === 0) W.put(G[i % 3], gm, x, floor, z, s * 1.04, '#ff9040', { ry, noRefl: true }); }, { rad: 25 });
  skyline(W, { cols: ['#ff8030', '#ff4040'] });
  // graffiti hung at the junctions of the grid
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2)), gl = panelMat(W.bag, W.X, { tex: W.T.glyphs, mode: 0, k: 1.3, move: [0.7, 0.4, 0, 1] });
  const vivid = ['#ff8020', '#ffc040', '#ff4060', '#ff60c0', '#80ff60', '#c060ff'];
  for (let i = 0; i < W.n(220); i++) { const x = Math.round(W.side(W.edge + 6, 200, 1.5) / 10) * 10, z = Math.round(W.z() / 10) * 10, s = r.range(2, 8) * (Math.abs(x) > 100 ? 1.8 : 1);
    W.put(quad, gl, x, r.range(floor + s, 70), z, s, W.pick(vivid), { ry: -Math.sign(x) * r.range(0.2, 1.1), rz: r.range(-0.3, 0.3), mv: 1, b: r.range(0.4, 1.3), far: 900 }); }
  for (let i = 0; i < W.n(40); i++) W.put(quad, gl, r.range(-60, 60), floor + 0.3, W.z(), r.range(4, 9), W.pick(vivid), { rx: -Math.PI / 2, rz: r() * 3, b: 0.6, noRefl: true, far: 600 });
  motesOf(W, { n: 120, cols }); beacons(W, { n: 5, cols });
  // the blue glyph of Bell Europa, visible from the start
  const g = W.afar(0, 70, -700, 0.75), bm = W.mat({ style: 3, pat: 0, edge: 2, ew: 0.4, glow: 3, fogK: 0.15 });
  const b = W.one(W.geo('bell', K.bell), bm, 0, 0, 0, 1.6, '#2a70ff', g); W.cv.ticks.push(t => { b.rotation.y = Math.sin(t * 0.5) * 0.35; });
  W.halo(g, '#2060ff', 220, 0.6); W.halo(g, '#80b0ff', 80, 0.4);
  W.cv.ticks.push(() => { g.position.z = Math.min(-W.len - 250, -700 - W.cv.c.s * 0.6) ; });
}

function berne(W) {
  const { r, floor } = W, cols = W.th.cols;
  const G = [0, 1, 2, 3].map(i => W.geo('bank' + i, () => K.bank(i)));
  const m = W.mat({ style: 2, scale: 14, depth: 2, ew: 0.08, pat: 0.6, edge: 1.3, glow: 0.9, bodyC: '#3a4654', metal: 0.8, rough: 0.2, alt: '#ffffff', scan: 0.8 });
  // banks in strict ranks
  for (let z = W.z0; z > W.z1; z -= 55 / Math.max(0.6, W.dens)) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    if (r() < 0.4) continue; const sc = r.range(0.8, 1.3) * (1 + k * 0.25);
    W.put(G[(k + ((z / 55) | 0) & 3)], m, s * (W.edge + 35 + k * 60), floor, z, [sc, sc * r.range(0.8, 1.6), sc], W.pick(cols), { b: r.range(0.7, 1.1) });
  }
  const sp = [0, 1].map(i => W.geo('spire' + i, () => K.spire(i)));
  const cm = W.mat({ style: 6, scale: 20, pat: 0.8, edge: 1.5, ew: 0.15, bodyC: '#6080a0', rough: 0.1, metal: 0.5, alt: '#ffffff' });
  W.scatter(W.n(30), 280, 500, (x, z, i) => W.put(sp[i % 2], cm, x, floor, z, r.range(1.5, 3), W.pick(cols), { ry: r() * 3, far: 2000 }));
  // levels of light strobing past
  const fr = W.geo('frame', () => K.frame(10, 0.15)), gm = W.ghost({ edge: 1.2, rim: 0.1, fill: 0.01, ew: 0.1, move: [1.5, 0, 0, 3] });
  for (let i = 0; i < W.n(16); i++) { const x = W.side(W.edge + 15, 120), z = W.z(); for (let j = 0; j < 8; j++) W.put(fr, gm, x, floor + 10 + j * 14, z, [1.6, 1.2, 1.6], '#60a0ff', { mv: 1, ph: j * 0.12, ry: j * 0.2, noRefl: true }); }
  for (const y of [60, 110, 170]) W.lattice(y, { c: '#80b8ff', s: 25, k: 0.16, check: 0.02 });
  floaters(W, { n: 30, mat: W.mat({ style: 2, scale: 8, ew: 0.06, depth: 1.5, move: [0.5, 0.3, 0, 1.5], bodyC: '#3a4654', pat: 0.7 }) });
  motesOf(W, { n: 120 }); beacons(W, { n: 6, k: 0.25 });
  // Wintermute: a simple cube of white light
  const g = W.afar(0, 150, -800, 0.7);
  const cube = W.one(W.geo('cubeL', () => new Solid().set(1, 1).box(0, -0.5, 0, 1, 1, 1, '').build()), W.mat({ style: 3, pat: 0, edge: 0, glow: 4, fogK: 0.05 }), 0, 0, 0, 60, '#f0f8ff', g);
  W.spin(cube, 0, 0.15); cube.rotation.x = 0.3;
  for (let i = 0; i < 3; i++) W.spin(W.one(fr, W.ghost({ edge: 0.8, rim: 0, fill: 0, ew: 0.06 }), 0, 0, 0, 8 + i * 4, '#80c0ff', g), 0.1 + i * 0.05, -0.1 * (i + 1));
  W.halo(g, '#a0d0ff', 220, 0.35); W.halo(g, '#ffffff', 100, 0.35);
  W.cv.ticks.push(() => { g.position.z = Math.min(-W.len - 250, -800 - W.cv.c.s * 0.6); });
}

function sikkim(W) {
  const { r, floor } = W, pink = ['#ff50a8', '#ff80c0', '#ff3070', '#e060ff'], gold = ['#ffb030', '#ff9020', '#ffd070'];
  const G = [0, 1, 2].map(i => W.geo('clu' + i, () => K.cluster(i)));
  const m = W.mat({ style: 5, scale: 16, depth: 4, pat: 1.3, edge: 0, glow: 1.5, rough: 0.25, metal: 0.2, mix: 0.5 });
  W.scatter(W.n(40), W.edge + 30, 240, (x, z, i) => W.put(G[i % 3], m, x, floor, z, r.range(0.9, 1.8) * (1 + Math.abs(x) / 400), W.pick(pink), { ry: r() * 3 }), { rad: 25 });
  const st = [0, 1].map(i => W.geo('stack' + i, () => K.stack(i))), sm = W.mat({ style: 0, scale: 20, pat: 0.8, edge: 1.2, glow: 2, bodyC: '#504030', scan: 0.8 });
  W.scatter(W.n(28), W.edge + 50, 320, (x, z, i) => W.put(st[i % 2], sm, x, floor, z, r.range(0.8, 1.6), W.pick(gold), { ry: r.int(0, 3) * 0.785 }), { rad: 20 });
  // the ladder of fronts: each rung a holding company, linked to the next
  const lad = W.geo('ladder', K.ladder), lm = W.mat({ style: 7, scale: 10, mix: 0, pat: 1, edge: 1.5, glow: 1.5 });
  const v = W.geo('vault', () => K.vault(10)), vm = W.mat({ style: 2, scale: 10, depth: 2, pat: 1.2, glow: 0.8, pat: 0.8, move: [0.5, 0.5, 0, 1] });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, x = s * (W.edge + 22), z = W.at(0.1 + i * 0.16), y = floor + 20 + i * 12;
    W.put(v, vm, x, y + 10, z, 1.6, i === 5 ? '#30ff90' : '#ffc040', { mv: 1 }); W.put(lad, lm, x, y - 70, z, [1, 0.9, 1], '#ffb030', { ry: s * 0.8 }); W.glow(x, y + 10, z, 40, '#ffb030', 0.4); W.light(x, y + 10, z, 80, '#ffb030', 3000); }
  carpet(W, { cols: gold, n: 60 }); skyline(W, { cols: [...gold, ...pink] });
  const ball = W.geo('ballS', () => K.sphere(14));
  motesOf(W, { n: 100, cols: gold });
  for (let i = 0; i < W.n(60); i++) W.put(ball, m, W.side(W.edge + 6, 150), r.range(0, 70), W.z(), r.range(1, 3.5), W.pick(pink), { far: 700 });
  beacons(W, { n: 5, cols: gold });
  taCore(W, 450);
}

function freeside(W) {
  const { r, floor } = W, cols = W.th.cols;
  const G = [0, 1, 2].map(i => W.geo('ter' + i, () => K.terrace(i)));
  const m = W.mat({ style: 1, scale: 30, pat: 1, edge: 1.5, glow: 1.2, alt: '#ffe0a0', mix: 0.7, bodyC: '#40504c' });
  W.scatter(W.n(80), W.edge + 20, 320, (x, z, i) => { const s = r.range(0.8, 1.5); W.put(G[i % 3], m, x, floor, z, [s, s * r.range(0.7, 1.5), s], W.pick(cols), { ry: r() * 3 }); }, { rad: 15 });
  // the spindle's rings and the phone line riding through them
  const hoop = W.geo('hoopB', () => K.hoop(70, 2.5, 5, 64, 8)), hm = W.mat({ style: 7, scale: 12, mix: 0.2, pat: 0.8, edge: 1.5, ew: 0.2, glow: 1.5 });
  for (let z = -100; z > W.z1; z -= 160) W.put(hoop, hm, 0, 10, z, 1, (z / 160 | 0) % 2 ? '#20ffd0' : '#ff50a0', { rz: z });
  const line = W.geo('rodL', () => new Solid().set(1, 1).box(0, -0.5, 0, 1, 1, 1, '').build()), lm = W.mat({ style: 7, scale: 20, mix: 0, glow: 0.4, pat: 1.2, edge: 0 });
  for (let z = W.z0; z > W.z1; z -= 100) for (let i = 0; i < 4; i++) { const a = 0.5 + i * 0.71; W.put(line, lm, Math.cos(a) * 68, 10 + Math.sin(a) * 68, z - 50, [0.3, 0.3, 100], i % 2 ? '#20ffd0' : '#ffd060'); }
  // records flicking past
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2)), pm = panelMat(W.bag, W.X, { mode: 1, k: 0.9, mix: 0.1, move: [0.6, 0.3, 0, 1] });
  for (let i = 0; i < W.n(90); i++) { const x = W.side(W.edge + 14, 90, 1.4); W.put(quad, pm, x, r.range(floor + 8, 40), W.z(), [4, 2.6, 1], W.pick(cols), { ry: -Math.sign(x) * 1.1, mv: 1, far: 700 }); }
  carpet(W, { n: 60 }); skyline(W, {}); motesOf(W, { n: 120 }); beacons(W, { n: 6 });
  portalGoal(W, '#ff60b0', 320);
}

// The green rectangle of the Tessier-Ashpool cores behind black ice.
function taCore(W, ahead = 500, x = 0, layers = 0) {
  const g = W.goal(ahead, 40); g.position.x = x;
  const slab = W.geo('taSlab', () => { const S = new Solid(); S.set(1, 0.5); S.box(0, -60, 0, 320, 120, 60, ''); S.set(1, 1.2);
    for (const s of [-1, 1]) { S.box(0, s * 60 - 1.5, 0, 324, 3, 64, ''); S.box(s * 160, -60, 0, 3, 120, 64, ''); }
    for (let i = 0; i < 15; i++) { S.set(1, 0.15, i / 15); S.box(-140 + i * 20, -50 + (i % 3) * 8, 31, 12, 100 - (i % 3) * 16, 4, ''); } return S.build(); });
  W.one(slab, W.mat({ style: 2, scale: 60, depth: 12, pat: 1.6, edge: 2.5, ew: 0.8, glow: 1.6, fogK: 0.25, alt: '#c0ffd0', mix: 0.5, bodyC: '#103020' }), 0, 0, 0, 1.3, '#20ff70', g);
  W.halo(g, '#20ff70', 450, 0.2);
  const sg = W.geo('shell', () => new THREE.SphereGeometry(1, 48, 24));
  const cols = layers ? ['#ff40a0', '#40c0ff', '#ffc040', '#60ff90', '#a060ff'] : ['#4060c0', '#30c080'];
  cols.forEach((c, i) => { const s = new THREE.Mesh(sg, domeMat(W.bag, W.X, { c, c2: cols[(i + 1) % cols.length], k: layers ? 0.35 : 0.7, n: 50 + i * 14, outside: true })); const R = 260 + i * 45; s.scale.set(R * 1.15, R * 0.8, R * 0.8); g.add(s); W.spin(s, 0.02 * i, 0.04 * (i % 2 ? 1 : -1)); });
  W.light(x, 40, -W.len - ahead + 250, 400, '#20ff70', 20000);
  return g;
}

function ta(W) {
  const { r, floor } = W, cols = W.th.cols;
  const G = [0, 1, 2].map(i => W.geo('mono' + i, () => K.monolith(i)));
  const m = W.mat({ style: 3, scale: 30, pat: 1.2, edge: 1.1, ew: 0.12, glow: 2.5, bodyC: '#202838', rough: 0.12, metal: 0.9, body: 1.5 });
  if (!W.loop) {
    for (let k = 0; k < 8; k++) W.clear(-70 - k * 25, W.at(0.35 + k * 0.12), 70);
    W.scatter(W.n(90), W.edge + 22, 340, (x, z, i) => { const s = r.range(0.6, 1.4); W.put(G[i % 3], m, x, floor, z, [s, s * r.range(0.7, 1.4), s], r() < 0.12 ? '#30ff90' : W.pick(cols), { ry: (x > 0 ? -1 : 1) * r.range(0.3, 1.2) }); }, { rad: 15 });
    taCore(W, 650, -260);
  } else {
    // the raid: ranks of black ice either side of the core
    for (let z = 0; z > -W.loop; z -= 50) for (const s of [-1, 1]) { const sc = r.range(0.7, 1.1); W.put(r.pick(G), m, s * (W.edge + 30 + r() * 10), floor, z, [sc, sc * 1.3, sc], r() < 0.25 ? '#ff3050' : W.pick(cols), { ry: -s * 1.2 }); }
    W.scatter(W.n(70), W.edge + 80, 340, (x, z, i) => { const s = r.range(0.8, 1.6); W.put(G[i % 3], m, x, floor, z, s, W.pick(cols), { ry: r() * 3 }); }, { rad: 15 });
    bridges(W, { n: 5, mat: m, cols });
    const g = W.afar(0, 60, -1300, 1); const sg = W.geo('shell', () => new THREE.SphereGeometry(1, 48, 24));
    ['#ff3050', '#4060ff'].forEach((c, i) => { const s = new THREE.Mesh(sg, domeMat(W.bag, W.X, { c, k: 0.8, n: 60, outside: true })); s.scale.setScalar(300 + i * 80); g.add(s); W.spin(s, 0.02, 0.05 * (i ? -1 : 1)); });
    W.halo(g, '#ff3050', 500, 0.3);
  }
  carpet(W, { n: 40, a: 30, cols, mat: W.mat({ style: 3, pat: 1, edge: 0.4, glow: 1.2, rough: 0.15 }) });
  skyline(W, { cols, k: 0.6 });
  floaters(W, { n: 30, mat: W.mat({ style: 3, scale: 8, ew: 0.06, pat: 1.5, edge: 1.6, glow: 2, rough: 0.1, metal: 0.9, move: [0.5, 0.4, 0.2, 1.5] }) });
  motesOf(W, { n: 100 }); beacons(W, { n: 5, cols: [...cols, '#30ff90'], k: 0.3 });
}

function kuang(W) {
  const { r, floor } = W, cols = W.th.cols, early = W.id === 'kuang';
  const G = [0, 1].map(i => W.geo('arch' + i, () => K.arch(i, 100, 75)));
  const am = W.mat({ style: 7, scale: 14, mix: early ? 0.8 : 0.1, pat: 1, edge: 1.3, ew: 0.12, glow: 1.3, bodyC: '#0c2a1e', flow: 1.5, grow: [900, 350, 0, 0] });
  let i = 0;
  for (let z = -80; z > -W.len - 200; z -= r.range(90, 140) / Math.max(0.6, W.dens), i++) {
    const s = r.range(1.15, 1.7); W.put(G[i % 2], am, r.range(-6, 6), floor, z, [s, s * r.range(0.9, 1.2), s], W.pick(cols), { ry: r.range(-0.25, 0.25) });
    if (i % 3 === 0) W.light(0, floor + 60 * s, z, 90, '#30ff90', 1200);
  }
  // the bridge Kuang builds beneath the flight path
  const deck = W.geo('deck', () => { const S = new Solid(); S.box(0, -2, 0, 16, 2, 50, ''); S.set(1, 1); for (const s of [-1, 1]) S.box(s * 8, -0.5, 0, 0.6, 1, 50, ''); S.set(1, 0.2); for (let k = 0; k < 5; k++) S.box(0, -6, -20 + k * 10, 22, 4, 2, ''); return S.build(); });
  const dm = W.mat({ style: 7, scale: 16, mix: early ? 0.7 : 0.1, pat: 0.5, edge: 0.6, glow: 1, flow: 2, grow: [700, 250, 0, 0] });
  for (let z = W.z0; z > -W.len - 300; z -= 50) W.put(deck, dm, 0, floor + 4, z, 1, '#20ff80');
  // polychrome layers of the virus unfolding
  const sh = W.geo('shell', () => new THREE.SphereGeometry(1, 48, 24));
  if (early) { const g = W.afar(0, 0, -500, 1); ['#ff40a0', '#40c0ff', '#ffc040', '#a060ff'].forEach((c, k) => { const s = new THREE.Mesh(sh, domeMat(W.bag, W.X, { c, c2: '#40ff90', k: 0.22, n: 40 + k * 12 })); s.scale.setScalar(350 + k * 120); s.userData.noRefl = true; g.add(s); W.spin(s, 0.03 * (k + 1), 0.05 * (k % 2 ? 1 : -1)); }); }
  const gr = [0, 1].map(k => W.geo('grow' + k, () => K.growth(k))), gm = W.mat({ style: 7, scale: 8, mix: early ? 0.7 : 0.2, pat: 1, edge: 1.2, ew: 0.08, glow: 1.5, grow: [600, 200, 0, 0] });
  W.scatter(W.n(70), W.edge + 45, 280, (x, z, k) => W.put(gr[k % 2], gm, x, floor, z, r.range(1, 2.6), W.pick(cols), { ry: r() * 3 }), { rad: 15 });
  const sp = W.geo('spire0', () => K.spire(0)), cm = W.mat({ style: 6, scale: 20, pat: 1, edge: 1.5, ew: 0.15, alt: '#c0ffe0', rough: 0.1 });
  W.scatter(W.n(40), 120, 400, (x, z) => W.put(sp, cm, x, floor, z, r.range(0.8, 2.2), W.pick(cols), { ry: r() * 3 }));
  motesOf(W, { n: 160, cols: early ? ['#ff40a0', '#40c0ff', '#ffc040', '#40ff90'] : cols });
  beacons(W, { n: 5 });
  taCore(W, 600, 0, 1);
}

function core(W) {
  const { r, floor } = W, cols = W.th.cols, rain = ['#ff3080', '#ff9030', '#ffe040', '#40ff80', '#40c0ff', '#a050ff'];
  const deco = W.geo('deco', K.deco), dm = W.mat({ style: 1, scale: 40, pat: 1.3, edge: 2, ew: 0.14, glow: 2.2, bodyC: '#203860', alt: '#a0e0ff', mix: 0.6, scan: 1, fogK: 0.7 });
  // a dozen identical blue replicas of the RCA Building
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = s * (W.edge + 45 + (i % 4 > 1 ? 50 : 0)), z = W.at(0.08 + i * 0.085); W.clear(x, z, 35);
    W.put(deco, dm, x, floor, z, 1.25, '#3070ff', { ry: -s * 0.9, far: 2000 }); W.glow(x, floor + 160, z, 50, '#4080ff', 0.8); W.pillar(x, floor + 180, z, 3, 400, '#4080ff', 0.6);
    if (i % 2 === 0) W.light(x * 0.7, floor + 60, z, 120, '#3070ff', 5000); }
  // endless neon cityscape, jewel bright
  city(W, { n: 120, a: 30, b: 380, cols: W.id === 'sting' ? rain : [...cols, ...rain], mat: W.mat({ style: 1, scale: 36, pat: 1.3, edge: 1.6, glow: 2.5, alt: '#ffffff', mix: 0.3, scan: 0.8 }), s: [0.6, 1.2] });
  const sp = [0, 1].map(i => W.geo('spire' + i, () => K.spire(i))), cm = W.mat({ style: 6, scale: 16, pat: 1.2, edge: 2, ew: 0.12, rough: 0.08, alt: '#ffffff', mix: 0.4 });
  W.scatter(W.n(45), W.edge + 30, 250, (x, z, i) => W.put(sp[i % 2], cm, x, floor, z, r.range(0.5, 1.3), r() < 0.5 ? '#30ffa0' : W.pick(rain), { ry: r() * 3 }));
  // shards of the shattered jade
  const gem = W.geo('shardG', () => K.gem(1, 2.5, 4)), gm = W.mat({ style: 6, scale: 3, pat: 1.2, edge: 2, ew: 0.04, move: [0.7, 0.8, 0.4, 2], alt: '#e0fff0' });
  for (let i = 0; i < W.n(W.id === 'breach' ? 160 : 60); i++) W.put(gem, gm, W.side(W.edge + 6, 140, 1.5), r.range(floor + 8, 70), W.z(), r.range(0.6, 2.5), r() < 0.5 ? '#20e090' : '#a0f0c8', { rx: r() * 3, ry: r() * 3, mv: 1, far: 700 });
  carpet(W, { n: 110, cols: rain }); skyline(W, { n: 60, cols: [...cols, ...rain], k: 1 });
  beacons(W, { n: 8, cols: rain }); bridges(W, { n: 1.5, cols });
  // the lock beneath the towers
  const g = W.goal(380, floor);
  for (let i = -2; i <= 2; i++) W.one(deco, W.geo('decoG', () => W.mat({ style: 1, scale: 40, pat: 1.5, edge: 2.2, ew: 0.2, glow: 2.5, fogK: 0.35, alt: '#a0e0ff' })), i * 75, 0, -Math.abs(i) * 50 - (i ? 0 : 60), 2.4 - Math.abs(i) * 0.4, '#3070ff', g);
  const lock = W.group(0, 30, 40, g);
  for (let i = 0; i < 3; i++) W.spin(W.one(W.geo('hoopS', () => K.hoop(24, 1.2, 1.5, 48, 6)), W.geo('lockM', () => W.mat({ style: 3, pat: 0, edge: 3, ew: 0.3, glow: 3, fogK: 0.3 })), 0, 0, i * 3, 1.2 - i * 0.3, '#80e0ff', lock), 0, 0, i % 2 ? 0.5 : -0.4);
  W.halo(lock, '#60c0ff', 90, 0.9); W.halo(g, '#3060ff', 400, 0.3, 0, 150, 0);
}

function shadow(W) {
  const { r, floor, len } = W, cols = W.th.cols;
  const nd = W.geo('needle', () => K.needle(40, 0.7)), nm = W.mat({ style: 6, scale: 10, pat: 1.2, edge: 1.5, ew: 0.08, glow: 2, alt: '#80c0ff', grow: [700, 200, 0, 0] });
  const gr = [0, 1].map(k => W.geo('grow' + k, () => K.growth(k + 5))), gm = W.mat({ style: 6, scale: 8, pat: 1.3, edge: 1.6, ew: 0.08, glow: 2, alt: '#a0c0ff', grow: [600, 150, 0, 0] });
  // exponential growth: denser and taller the further in
  const N = W.n(700);
  for (let i = 0; i < N; i++) { const t = Math.sqrt(r()), z = 100 - t * (len + 600), x = W.side(W.edge + 2, 220, 1.6), h = (0.3 + t * 1.8) * r.range(0.4, 1.2); W.put(nd, nm, x, floor, z, [r.range(0.6, 1.6), h, r.range(0.6, 1.6)], W.pick(cols), { rx: r.range(-0.1, 0.1), rz: r.range(-0.1, 0.1), far: 900 }); }
  for (let i = 0; i < W.n(90); i++) { const t = Math.sqrt(r()); W.put(gr[i % 2], gm, W.side(W.edge + 25, 220), floor, -t * (len + 400), (0.6 + t * 1.6) * r.range(0.7, 1.2), W.pick(cols), { ry: r() * 3 }); }
  // spines pressing down from the dome
  for (let i = 0; i < W.n(200); i++) { const t = Math.sqrt(r()); W.put(nd, nm, r.range(-200, 200), 130, -t * (len + 400), [1.2, r.range(0.5, 2) * (0.5 + t * 0.6), 1.2], W.pick(cols), { rx: Math.PI, noRefl: true }); }
  const dome = W.afar(0, -200, -300, 1), dm = new THREE.Mesh(W.geo('shell', () => new THREE.SphereGeometry(1, 48, 24)), domeMat(W.bag, W.X, { c: '#20e080', c2: '#4080ff', k: 0.6, n: 70 })); dm.scale.setScalar(1100); dm.userData.noRefl = true; dome.add(dm);
  motesOf(W, { n: 150 }); beacons(W, { n: 6, k: 0.4 });
}

// The sphere of singing black that hunts the player.
export function chaser(cv) {
  const g = new THREE.Group(), geo = cv.bag.own(new THREE.IcosahedronGeometry(30, cv.R.q.lite ? 3 : 5));
  g.add(new THREE.Mesh(geo, shadowMat(cv.bag, cv.X, { c: '#4060ff', k: 1.5, amp: 0.14 })));
  const h = new THREE.Mesh(cv.bag.own(new THREE.SphereGeometry(40, 32, 16)), domeMat(cv.bag, cv.X, { c: '#3050ff', c2: '#80a0ff', k: 1.2, n: 30, outside: true, tex: cv.X.cracks })); g.add(h);
  g.add(halo(cv.bag, '#2040ff', 110, 0.5));
  cv.ticks.push((t, dt) => { h.rotation.y += dt * 0.3; h.rotation.x += dt * 0.2; });
  return g;
}

// A scarlet tier for the three figures seen on the last run. Returns the group they stand on.
export function ledge(cv) {
  const c = cv.c, x = -(cv.d.w + 16), y = -3, depth = y - cv.floor + 2;
  const S = new Solid(); S.set(1, 0, 0.3); S.box(0, -depth, 0, 26, depth, 26, 'b', 0.5, 1); S.set(1, 1); S.box(0, -2.2, 0, 26.3, 0.6, 26.3, 'bt');
  S.set(1, 0, 0.6); S.box(-5, -depth, -5, 36, depth - 9, 36, 'b', 0.5, 1); S.set(1, 1); S.box(-5, -11, -5, 36.3, 0.6, 36.3, 'bt');
  const M = new Many(cv.bag.own(S.build()), dataMat(cv.bag, cv.X, { style: 0, bodyC: '#802028', body: 1.6, scale: 20, ew: 0.15, edge: 2, pat: 1.2, glow: 3 }), 4);
  M.add(mat4(0, 0, 0), rgb('#ff1424'), [0.3, 1, 0, 0]);
  const g = new THREE.Group(); g.add(M.build(cv.bag)); cv.group.add(g);
  const h = halo(cv.bag, '#ff3040', 36, 0.5); h.position.set(-4, 8, -16); g.add(h);
  // it lingers alongside long enough to be seen, then falls behind
  const s0 = c.s, rest = Math.max(100, (c.len - s0) * 0.6);
  const put = () => { const t = c.s - s0; g.position.set(x, y, -(c.s + 130 - Math.min(t, rest) / rest * 70 - Math.max(0, t - rest))); };
  put(); cv.late.push(put);
  return g;
}
