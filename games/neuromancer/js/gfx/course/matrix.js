// Cyberspace: the void, the mirrored grid and the constructs of each sector.
// Every sector is composed in layers: a dark frame close to the corridor, clusters of mid-sized
// masses with open air between them, one or two monuments that carry the sector's accent colour,
// and ranks of megastructure dissolving into the haze.
import * as THREE from '../three.js';
import { C, rgb, tex, fogU, mat4, Many, haze, volLight } from './common.js';
import { envU, voidSky, lightU, dataMat, ghostMat, floorMat, latticeMat, panelMat, galaxy, domeMat, shadowMat, NLAMP } from './cybershade.js';
import { traffic, pillarGeo, pillarMat, glows, halo } from './fx.js';
import { Field } from './field.js';
import { Solid } from './solid.js';
import * as K from './constructs.js';
import * as M from './monuments.js';

const TAU = Math.PI * 2;

// Art direction per sector. cols[0..2] are the quiet family, `accent` is kept for what matters.
// light: key direction and colour, ambient, rim. `build` lays out the constructs.
export const THEMES = {
  dream: { desat: 0.75, gate: '#e0e8ff', bit: '#ffffff', cols: ['#b8c0cc', '#8894a8', '#d8dce4'], accent: '#ffffff',
    sky: { top: '#050608', hor: '#3a3e46', bot: '#0c0d10', glow: '#c0c8d8', gk: 0.35, glow2: '#606878', nebc: '#60666f', nk: 0.5, neb: 1, stars: 0.6, dir: [0, 0.12, -1] },
    fog: { c: '#2a2d34', d: 0.0022 }, light: { keyK: 1.6, mist: 0.5 }, grid: { c: '#a0a8b8', k: 0.4, check: 0.03, way: 0.3 }, traffic: 0.3, build: dream },
  bama: { gate: '#7fe0ff', bit: '#ffe0a0', cols: ['#4a7fc0', '#5a90c8', '#3c68a8', '#6aa0c0'], accent: '#ff2a30',
    sky: { top: '#02040a', hor: '#16284a', bot: '#04070f', glow: '#5a86d0', gk: 0.4, glow2: '#3a4a90', g2k: 0.4, nebc: '#2a4078', nk: 0.5, neb: 0.9, stars: 0.8, dir: [0.15, 0.08, -1], far: 1, farC: '#80a8e0', farL: 0.8 },
    fog: { c: '#101e3a', d: 0.0017 }, light: { key: [0.7, 0.55, 0.2], keyC: '#9ab8f0', keyK: 2.2 }, grid: { c: '#4a90d8', c2: '#a0d8ff', k: 0.5, check: 0.04 }, build: bama },
  sensenet: { gate: '#ffd870', bit: '#ffe0a0', cols: ['#d0407a', '#c05888', '#a03c78'], accent: '#ff9a40',
    sky: { top: '#06030a', hor: '#2e1838', bot: '#0c050e', glow: '#ff6a70', gk: 0.28, glow2: '#5040a0', g2k: 0.4, nebc: '#6a2a60', nk: 0.5, neb: 1, stars: 0.4, dir: [0, 0.1, -1], far: 1, farC: '#ff80a0', farS: 1 },
    fog: { c: '#221430', d: 0.0018 }, light: { key: [-0.7, 0.5, 0.1], keyC: '#ffb0c0', keyK: 1.8 }, grid: { c: '#d0508a', c2: '#ffa050', k: 0.45, style: 2, circ: 0 }, build: sensenet, ice: '#ff3a6a' },
  spheres: { gate: '#ffffff', bit: '#ffe0a0', cols: ['#ffa050', '#50c0f0', '#f06890', '#70e0a0'], accent: '#ffb050',
    sky: { top: '#030a1c', hor: '#12305e', bot: '#040c20', glow: '#6a9ae0', gk: 0.35, glow2: '#3060a0', g2k: 0.2, nebc: '#2a4a88', nk: 0.35, stars: 0.2, sharp: 4, dir: [0, 0.05, -1] },
    fog: { c: '#0e2448', d: 0.003 }, light: { keyC: '#a0c0ff', keyK: 2, mist: 0 }, traffic: 0.3, grid: null, build: spheres, rock: 'c_orbmine' },
  paradise: { gate: '#80b0ff', bit: '#ffe0a0', cols: ['#c87a48', '#b86a50', '#d09858'], accent: '#3a78ff',
    sky: { top: '#080506', hor: '#3e2a2a', bot: '#100a08', glow: '#ff9a60', gk: 0.18, glow2: '#804050', g2k: 0.3, nebc: '#8a5038', nk: 0.5, stars: 0.5, dir: [-0.3, 0.06, -1], far: 1, farC: '#ffb070', farS: 2 },
    fog: { c: '#2e2226', d: 0.0019 }, light: { key: [-0.75, 0.4, -0.2], keyC: '#ffc8a0', keyK: 2.2 }, grid: { c: '#d08850', c2: '#ffc890', k: 0.42, check: 0.03 }, build: paradise, tex: ['glyphs'] },
  berne: { gate: '#d0f0ff', bit: '#ffe0a0', cols: ['#90b8d8', '#b0c8dc', '#7898b8'], accent: '#ffffff',
    sky: { top: '#060c14', hor: '#3c5870', bot: '#0c141c', glow: '#d0e8ff', gk: 0.35, dir: [0, 0.22, -1], glow2: '#5080a8', g2k: 0.3, nebc: '#587890', nk: 0.45, stars: 0.4, far: 0.9, farC: '#c0e0ff', farL: 0.5, farS: 3 },
    fog: { c: '#2c4256', d: 0.002 }, light: { key: [0.6, 0.7, -0.3], keyC: '#d8ecff', keyK: 2.4, mist: 0.6 }, grid: { c: '#90c0e8', c2: '#ffffff', k: 0.42, check: 0.02, refl: 1 }, build: berne, ice: '#ff4060' },
  sikkim: { gate: '#fff0c0', bit: '#ffe0a0', cols: ['#c89858', '#b08050', '#d0a870'], accent: '#f070a8',
    sky: { top: '#08060a', hor: '#3a2c38', bot: '#0e0a0c', glow: '#ffb070', gk: 0.18, glow2: '#a05070', g2k: 0.3, nebc: '#7a5048', nk: 0.5, stars: 0.4, dir: [0.3, 0.08, -1], far: 1, farC: '#ffc080', farS: 1 },
    fog: { c: '#30222a', d: 0.0019 }, light: { key: [0.75, 0.5, 0], keyC: '#ffd8b0', keyK: 2.2 }, grid: { c: '#c89858', c2: '#f080b0', k: 0.4, style: 1 }, build: sikkim },
  freeside: { gate: '#ff80b8', bit: '#ffe0a0', cols: ['#48a8a8', '#5a98b0', '#70b8a8'], accent: '#ff6aa0',
    sky: { top: '#02080c', hor: '#124650', bot: '#041014', glow: '#60c8d0', gk: 0.3, glow2: '#40a0a0', g2k: 0.3, nebc: '#2a7078', nk: 0.5, aurora: 0.25, stars: 0.6, dir: [0, 0.08, -1], far: 0.8, farC: '#ffc890', farH: 0.12, farS: 2 },
    fog: { c: '#12323a', d: 0.0018 }, light: { key: [-0.7, 0.55, 0.1], keyC: '#ffe0c8', keyK: 2 }, grid: { c: '#50b0b0', c2: '#ff90b8', k: 0.45 }, build: freeside },
  ta: { gate: '#80c8ff', bit: '#ffe0a0', cols: ['#5870a8', '#7080a8', '#4860a0'], accent: '#40e890',
    sky: { top: '#03050a', hor: '#28364e', bot: '#05070c', glow: '#50c890', gk: 0.16, glow2: '#405080', g2k: 0.3, nebc: '#34405a', nk: 0.6, neb: 1.1, stars: 0.3, dir: [-0.15, 0.08, -1], far: 1.1, farC: '#8098d0', farL: 0.4, farH: 0.2 },
    fog: { c: '#1e2a40', d: 0.0018 }, light: { key: [0.7, 0.6, -0.3], keyC: '#a8b8e0', keyK: 2.2, mist: 0.6 }, grid: { c: '#5878b8', c2: '#60e0a0', k: 0.42, refl: 1.1, check: 0.02 }, build: ta },
  kuang: { gate: '#a0ffd0', bit: '#ffe0a0', cols: ['#40b888', '#58c8a0', '#38a080'], accent: '#50f0a0',
    sky: { top: '#040506', hor: '#2a3032', bot: '#08090a', glow: '#50d898', gk: 0.18, glow2: '#605878', g2k: 0.3, nebc: '#485050', nk: 0.5, stars: 0.5, dir: [0, 0.08, -1] },
    fog: { c: '#202628', d: 0.0019 }, light: { key: [0.6, 0.7, -0.2], keyC: '#c0e8d8', keyK: 2 }, grid: { c: '#50b890', c2: '#c0ffe0', k: 0.35, style: 3, way: 0 }, build: kuang },
  core: { gate: '#90e0ff', bit: '#ffe0a0', cols: ['#4878c8', '#5a88c8', '#4068b0'], accent: '#3a80ff',
    sky: { top: '#02050e', hor: '#1c3050', bot: '#040a18', glow: '#6aa0ff', gk: 0.35, glow2: '#30808a', g2k: 0.3, nebc: '#2a4c90', nk: 0.55, stars: 0.5, dir: [0, 0.12, -1], far: 1, farC: '#90c0ff', farL: 1.2, farH: 0.2, farS: 3 },
    fog: { c: '#16243e', d: 0.0016 }, light: { key: [-0.7, 0.6, 0], keyC: '#a8c8ff', keyK: 2.2 }, grid: { c: '#5088d8', c2: '#60d8b0', k: 0.48, refl: 1 }, build: core, foe: 'c_leech', iceStyle: 1 },
  shadow: { gate: '#b0c8ff', bit: '#ffe0a0', cols: ['#4068c0', '#5878c8', '#3858b0'], accent: '#40d090',
    sky: { top: '#01030c', hor: '#10205a', bot: '#030820', glow: '#5070e0', gk: 0.35, glow2: '#20806a', g2k: 0.3, nebc: '#203890', nk: 0.5, stars: 0.3, sharp: 8 },
    fog: { c: '#0c1a48', d: 0.0022 }, light: { key: [0.5, 0.7, -0.4], keyC: '#90a8ff', keyK: 2 }, grid: { c: '#5070c8', c2: '#a0c0ff', k: 0.4, check: 0.06, way: 0.4 }, build: shadow, foe: 'c_leech', iceStyle: 1 },
};
// The raid borrows the Tessier-Ashpool sector under a red alert.
const RAID = { ...THEMES.ta, accent: '#ff4050', sky: { ...THEMES.ta.sky, hor: '#262838', glow: '#ff5040', gk: 0.25, nebc: '#3a3c50', dir: [0, 0.1, -1], farC: '#ff7060' }, fog: { c: '#1c1e2c', d: 0.0018 },
  grid: { ...THEMES.ta.grid, c2: '#ff6050' }, light: { ...THEMES.ta.light, keyC: '#c0b0c8' } };

export async function buildMatrix(cv) {
  const { R, d, r, bag, c } = cv, q = R.q, th = cv.th = d.raid ? RAID : THEMES[d.theme] || THEMES.bama;
  cv.gateC = th.gate; cv.bitC = th.bit;
  const names = ['circuit', 'cracks', 'clouds', 'cells', 'c2_panels', 'c2_strata', 'c2_skyline', ...(th.tex || [])];
  const T = Object.fromEntries(await Promise.all(names.map(async n => [n, await tex(n)])));
  const floor = cv.floor = -d.h - 16;
  const E = envU({ ...th.sky, cloud: T.clouds, farT: T.c2_skyline });
  const F = fogU({ dir: th.sky.dir || [0, 0.1, -1], start: 30, ...th.fog });
  const li = th.light || {};
  const L = lightU({ key: li.key || [-0.6, 0.6, 0.2], keyC: li.keyC || '#c0c8d8', keyK: (li.keyK ?? 2) * 1.3, top: th.sky.hor, bot: th.sky.bot, ambK: li.ambK ?? 2.6, floor, bounce: 0.12, fall: 20,
    rim: li.rim || th.sky.glow, rimK: li.rimK ?? 0.7, mist: li.mist ?? 0.35, mistH: li.mistH ?? 18, air: 0.75 });
  const X = cv.X = { q, E, F, L, ...T };

  const loop = cv.loop ? 1600 : 0, len = loop || c.len;
  const dens = { min: 0.35, low: 0.6, medium: 0.8, high: 1, ultra: 1.2 }[R.tier] || 1;
  const far = { min: 700, low: 1000, medium: 1200, high: 1500, ultra: 1800 }[R.tier] || 1400;
  if (far < 1200) F.uFogC.value.w *= 1200 / far;
  const root = new THREE.Group(); cv.group.add(root);
  const field = new Field(bag, root, { far, loop, back: 100 });
  const sky = voidSky(bag, E, q); cv.group.add(sky);

  await R.setLook({ env: 'night', envI: 0.4, bg: th.sky.top, fog: null, refl: th.grid ? floor : null, reflK: 1,
    grade: { exposure: 1.15, bloom: 0.055, sat: 1.05, contrast: 1.12, streak: 0.15, vig: 0.4, ca: 0.0008, ao: 0.8, ...(th.grade || {}) } });
  R.lamps = [];

  if (th.grid) {
    const g = new THREE.Mesh(bag.own(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2)), floorMat(bag, X, { lane: d.w + 4, ...th.grid }));
    g.position.y = floor; g.frustumCulled = false; g.userData.floor = true; g.renderOrder = 1; cv.group.add(g); cv.follow(g);
  }

  // ---- the kit handed to each sector's builder
  const keep = [], lights = [], glowList = [], heroes = [];
  const W = {
    cv, X, T, r, d, q, bag, field, floor, len, th, loop, dens, far, id: c.id, heroes,
    z0: loop ? 0 : 200, z1: loop ? -loop : -len - 600,
    n: k => Math.max(1, Math.round(k * dens * (loop ? loop : len + 800) / 1000)), // per kilometre
    z: () => r.range(W.z1, W.z0),
    at: f => -f * len,
    side: (a, b, p = 1) => (r() < 0.5 ? -1 : 1) * (a + (b - a) * Math.pow(r(), p)),
    pick: (cols = th.cols, k = 1) => rgb(r.pick(cols), k),
    geo: (key, f) => bag.get('g:' + key, f),
    mat: (o = {}) => dataMat(bag, X, { ...(o.style === 1 ? { tex: T.cells, scale: 48 } : o.style === 6 ? { tex: T.cracks, scale: 24 } : o.style === 0 || o.style === 2 || o.style === 3 ? { scale: 24 } : {}), ...o }),
    ghost: (o = {}) => ghostMat(bag, X, o),
    // keep other scenery out of a circle
    clear: (x, z, rad) => { keep.push([x, z, rad]); },
    free: (x, z, rad = 0) => !keep.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2] + rad),
    put: (g, m, x, y, z, s = 1, col, o = {}) => {
      const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
      const Mx = mat4(x, y, z, sx, sy, sz, o.rx || 0, o.ry || 0, o.rz || 0);
      if (!m.transparent && x !== 0) keepClear(g, Mx, x, d);
      field.put(g, m, Mx, typeof col === 'string' ? rgb(col, o.k ?? 1) : col, [r(), o.b ?? 1, o.ph ?? r(), o.mv || 0], o.far || o.noRefl ? { far: o.far, noRefl: o.noRefl } : undefined);
    },
    // A monument beside the corridor. The ground around it and the view toward it stay open.
    hero: (name, g, m, x, y, z, s, col, o = {}) => {
      const rad = (o.rad || 100) * (Array.isArray(s) ? s[0] : s);
      W.clear(x, z, rad); for (let k = 1; k < 6; k++) W.clear(x * (1 - k / 7), z + k * 70, rad * 0.5);
      heroes.push({ name, x, y, z });
      W.put(g, m, x, y, z, s, col, { far: 2200, ...o });
      if (o.lamp !== 0) W.light(x * 0.65, y + (o.ly ?? 50), z + rad * 0.5, rad * 1.8, o.lampC || col, o.lamp ?? 9000);
    },
    // scatter n things beside the corridor; f(x, z, i)
    scatter: (n, a, b, f, { rad = 10, p = 1.3 } = {}) => { for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) { const x = W.side(a, b, p), z = W.z(); if (!W.free(x, z, rad)) continue; f(x, z, i++); } },
    // groups of things with open ground between the groups
    clusters: (n, per, a, b, f, { spread = 50, rad = 14 } = {}) => {
      for (let i = 0, k = 0; i < n; i++) {
        const s = i % 2 ? 1 : -1, cx = s * r.range(a, b), cz = W.z0 + (W.z1 - W.z0) * ((i + r()) / n);
        for (let j = 0; j < per; j++) { const x = cx + r.range(-spread, spread), z = cz + r.range(-spread, spread) * 1.4; if (Math.abs(x) < a * 0.8 || !W.free(x, z, rad)) continue; W.clear(x, z, rad * 0.6); f(x, z, k++, j); }
      }
    },
    light: (x, y, z, rad, col, i) => lights.push({ ...volLight(x, y, z, rad, rgb(col), i, rad * rad * 0.05), w: i, col: rgb(col) }),
    glow: (x, y, z, s, col, k = 1, tw = 0) => glowList.push([x, y, z, s, rgb(col, k), tw]),
    pillar: (x, y, z, rad, h, col, k = 0.5) => field.put(W.geo('pillar', pillarGeo), W.geo('pillarM', () => pillarMat(bag, 1, th.fog.d * 0.7)), mat4(x, y, z, rad, h, rad), rgb(col, k)),
    // a one-off object outside the field
    one: (g, m, x, y, z, s = 1, col = '#ffffff', parent = cv.group) => {
      const Mn = new Many(g, m, 4); Mn.add(mat4(0, 0, 0, ...(Array.isArray(s) ? s : [s, s, s])), typeof col === 'string' ? rgb(col) : col, [r(), 1, r(), 0]);
      const o = Mn.build(bag); o.position.set(x, y, z); o.frustumCulled = false; parent.add(o); return o;
    },
    group: (x, y, z, parent = cv.group) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; },
    // something so far off that it barely moves
    afar: (x, y, z, par = 0.9) => { const g = W.group(x, y, z); cv.ticks.push(() => { g.position.z = z - c.s * par; }); return g; },
    // The destination: in sight from the start, drawing nearer as the course runs out.
    goal: (name, { x = 0, y = floor, from = 1100, to = 380 } = {}) => {
      heroes.push({ name, x, y, z: -len - to });
      const g = W.group(x, y, -from), put = () => { const t = Math.min(1, Math.max(0, c.s / len)); g.position.z = -Math.min(c.s, len) - (from + (to - from) * t); };
      put(); cv.ticks.push(put); return g;
    },
    lattice: (y, o) => { const g = new THREE.Mesh(W.geo('lat', () => new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2)), latticeMat(bag, X, o)); g.position.y = y; g.frustumCulled = false; g.userData.noRefl = true; cv.group.add(g); cv.follow(g); return g; },
    spin: (o, ax = 0, ay = 0.1, az = 0) => { cv.ticks.push((t, dt) => { o.rotation.x += ax * dt; o.rotation.y += ay * dt; o.rotation.z += az * dt; }); return o; },
    halo: (parent, col, s, k, x = 0, y = 0, z = 0) => { const h = halo(bag, col, s, k); h.position.set(x, y, z); parent.add(h); return h; },
    shaft: (parent, col, rad, h, k, x = 0, y = 0, z = 0) => { const m = pillarMat(bag, k, 0.0003); m.uniforms.uC.value.set(col); const o = new THREE.Mesh(W.geo('pillar', pillarGeo), m); o.scale.set(rad, h, rad); o.position.set(x, y, z); o.userData.noRefl = true; parent.add(o); return o; },
  };
  W.edge = d.w + 10; // nothing solid nearer the centre line than this
  th.build(W);
  field.build(); field.update(-c.s);
  cv.ticks.push(() => field.update(-c.s));
  cv.field = field; cv.heroes = heroes;

  if (glowList.length) {
    const g = glows(bag, glowList, { fog: th.fog.d * 0.6 }); root.add(g);
    if (loop) { const g2 = g.clone(); root.add(g2); cv.ticks.push(() => { const k = Math.floor(c.s / loop); g.position.z = -k * loop; g2.position.z = -(k + 1) * loop; }); }
  }
  // data traffic, kept to a few ordered lanes low beside the corridor
  const tc = [th.cols[0], th.cols[1], th.grid?.c2 || th.accent];
  if (th.traffic !== 0) {
    const lanes = Array.from({ length: 8 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (d.w + 14 + (i >> 1) * 38 + r() * 10), y: floor + 3 + (i >> 1) * r.range(4, 14), v: r.range(60, 130) * (i % 3 ? -1 : 1), c: rgb(tc[i % 3], 1) }));
    const tr = traffic(bag, Math.round(120 * Math.max(0.4, dens) * (th.traffic || 1)), i => {
      if (i % 9 === 0) return { x: r() * 1200, y: r.range(d.h + 50, 140), z: Math.round(r() * 12) * 100, v: r.range(60, 120) * (r() < 0.5 ? 1 : -1), dir: [1, 0, 0], len: r.range(8, 18), c: rgb(r.pick(tc), 0.7), w: 0.2 };
      const l = lanes[i % 8], k = r.range(0.4, 1.1);
      return { x: l.x + r.range(-1.5, 1.5), y: l.y + r.range(-1, 1), z: r() * 1200, v: l.v * r.range(0.9, 1.1), dir: [0, 0, 1], len: r.range(6, 20), c: l.c.map(v => v * k), w: 0.16 };
    }, { k: 1.5, fog: th.fog.d * 1.5 });
    tr.userData.noRefl = true; cv.group.add(tr);
  }

  // atmosphere
  const vol = haze(R, { d: 0.0014, c: th.fog.c, k: 0.8, far: 400, h: 0.014, y: floor, noise: 0.6 });
  if (vol) bag.own(vol.tex);
  cv.env = { key: { dir: L.uKeyD.value.clone(), k: 0.4 }, vol, aoScale: 4 };
  cv.volLights = lights; cv.volLoop = loop; cv.volK = 0.5;
  cv.pulse = (x, y, z, col, k = 1) => { L.uPulse.value.set(x, y, z, 1); L.uPulseC.value.set(col).multiplyScalar(k * 0.7); };
  cv.ticks.push((t, dt) => { L.uPulse.value.w = Math.max(0, L.uPulse.value.w - dt * 1.1); });
  // the nearest lamps also light the constructs themselves
  cv.light = (dt, live) => {
    cv.kit.lights(live);
    if (q.lite) return;
    const P = L.uLampP.value, Cc = L.uLampC.value, z = -c.s; let n = 0;
    const off = loop ? -Math.floor(c.s / loop) * loop : 0, near = [];
    for (const l of lights) for (const dz of loop ? [off, off - loop] : [0]) { const a = z - (l.p[2] + dz); if (a > -l.p[3] && a < 700) near.push([Math.abs(a - 150), l, dz]); }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, l, dz] of near) { if (n >= NLAMP - 2) break; const k = l.p[3] * l.p[3] * 0.25 * Math.min(1.5, l.w / 8000); P[n].set(l.p[0], l.p[1], l.p[2] + dz, l.p[3] * 1.3); Cc[n++].set(l.col[0] * k, l.col[1] * k, l.col[2] * k); }
    for (const l of live) { if (n >= NLAMP) break; if (l.i < 100) continue; const k = Math.min(l.i, 600) * 2.5; P[n].set(l.x, l.y, l.z, Math.min(l.r, 60) * 2); Cc[n++].set(l.c[0] * k, l.c[1] * k, l.c[2] * k); }
    for (; n < NLAMP; n++) { P[n].set(0, 1e5, 0, 1); Cc[n].set(0, 0, 0); }
  };

  cv.kitLight = { top: th.sky.hor, bottom: th.cols[0], k: 1, side: [], key: [[-0.5, 0.8, 0.3], '#e0e8ff', 2.4], fill: [[0.6, 0.2, -0.7], th.sky.glow, 2.5], rim: [th.gate, 0.45], wear: [0.4, 0.1, 0.6], spec: 1.4 };
  if (cv.craftId === 'kuang') Object.assign(cv.kitLight, { key: [[-0.5, 0.8, 0.4], '#d8e8ff', 1.6], fill: [[0.6, 0.2, -0.7], th.sky.glow, 1.5], rim: [th.accent, 0.5], spec: 1.3 });
  cv.kitAmb = [rgb(th.sky.hor, 4).map(v => v + 0.15), rgb(th.grid?.c || th.cols[0], 0.2)];
  cv.kitFog = [th.fog.c, th.fog.d * 0.5];
  cv.motes = { c: th.grid?.c || th.cols[0], c2: '#ffffff', k: 0.45, size: 0.035, n: 0.6 };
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
  strip('#e0e8ff', 2.4, -3, 8, 3, 7, 1.5); strip('#e0e8ff', 1.2, 4, 8, -3, 6, 0.8);
  strip(th.cols[0], 2.5, 9, 1, 0, 14, 1.2); strip(th.cols[1] || th.cols[0], 2.5, -9, 1.5, -2, 14, 1.2);
  strip(th.sky.glow, 3, 0, 2, -9, 10, 1.5); strip(th.accent, 1.2, 2, 3, 9, 8, 1.2);
  strip(th.grid?.c || th.cols[0], 0.2, 0, -8, 0, 14, 14);
  for (let i = 0; i < 8; i++) { const a = i * 2.4; strip(th.cols[i % th.cols.length], 3, Math.cos(a) * 9, -1 + (i % 4) * 1.5, Math.sin(a) * 9, 0.4, 2 + (i % 3)); }
  return sc;
}

// ------------------------------------------------------------------ shared layers
const quiet = (W, o = {}) => W.mat({ style: 8, scale: 36, pat: 1.3, edge: 0.18, glow: 2.2, bodyC: '#4a4e58', rough: 0.4, metal: 0.35, alt: W.th.grid?.c2 || '#ffffff', mix: 0.5, ...o });
const grand = (W, o = {}) => W.mat({ style: 8, scale: 70, pat: 1.6, edge: 0.3, ew: 0.25, glow: 3.4, bodyC: '#5a5e68', rough: 0.35, metal: 0.4, fogK: 0.55, up: 1.2, upH: 70, stain: 0.3, ...o });

// Mid-ground masses in clusters.
function masses(W, { n = 9, per = 4, a = 50, b = 260, s = [0.6, 1.2], cols, mat, kinds = [0, 1, 2, 3], G } = {}) {
  const { r } = W; G ||= kinds.map((kd, i) => W.geo('st' + i + kd, () => M.slabTower(i * 3 + 1, kd)));
  const m = mat || quiet(W);
  W.clusters(W.n(n), Math.max(2, Math.round(per * Math.min(1, W.dens + 0.2))), W.edge + a, b, (x, z, i, j) => {
    const sc = r.range(s[0], s[1]) * (0.8 + Math.abs(x) / 450) * (j ? 0.8 : 1.25);
    W.put(G[i % G.length], m, x, W.floor, z, [sc, sc * r.range(0.75, 1.25), sc], W.pick(cols), { ry: r.int(0, 3) * Math.PI / 2, b: r.range(0.5, 1.1) });
  }, { spread: 45, rad: 16 });
  return m;
}
// Low ground between the masses.
function ground(W, { n = 40, cols, mat, a = 40 } = {}) {
  const { r } = W, G = [0, 1].map(i => W.geo('pl' + i, () => M.plinths(i)));
  const m = mat || quiet(W, { scale: 30, pat: 0.6, glow: 1, edge: 0.08 });
  W.scatter(W.n(n), W.edge + a, 340, (x, z, i) => { const s = r.range(0.8, 1.6); W.put(G[i % 2], m, x, W.floor, z, [s, s * r.range(0.6, 1.2), s], W.pick(cols, 0.8), { ry: r.int(0, 3) * Math.PI / 2, far: 900, noRefl: true }); }, { rad: 20, p: 1 });
}
// Colossal silhouettes far out to either side.
function colossi(W, { n = 7, cols, mat } = {}) {
  if (W.q.lite) return;
  const { r } = W, G = [0, 1, 2, 3].map(i => W.geo('col' + i, () => M.colossus(i))), m = mat || W.mat({ style: 10, scale: 30, pat: 1.5, edge: 0, glow: 2, fogK: 0.8, bodyC: '#40444c' });
  const N = Math.max(3, Math.round(n * W.len / 1000));
  for (let i = 0; i < N; i++) { const s = r.range(0.8, 1.5); W.put(G[i % 4], m, (i % 2 ? 1 : -1) * r.range(480, 800), W.floor, W.z0 + (W.z1 - 400 - W.z0) * (i + r() * 0.7) / N, s, W.pick(cols), { ry: r() * 3, far: 2000, noRefl: true }); }
}
// Dark framing close to the corridor, spaced so the view breathes.
function framing(W, { every = 260, mat, col, off = 34, s = 1 } = {}) {
  const { r } = W, g = W.geo('butt', () => M.buttress(90)), m = mat || quiet(W, { bodyC: '#2a2c32', pat: 0.4, glow: 1.4 });
  let i = 0;
  for (let z = -120; z > W.z1 + 300; z -= every * r.range(0.8, 1.2), i++) for (const sd of i % 3 === 2 ? [-1, 1] : [i % 2 ? 1 : -1]) {
    const x = sd * (W.edge + off); if (!W.free(x, z, 10)) continue;
    W.put(g, m, x, W.floor, z, s * r.range(0.8, 1.1), col || W.pick(), { ry: sd > 0 ? Math.PI : 0, far: 900 });
  }
}
// Markers along the causeway give a steady measure of speed.
function markers(W, { every = 80, col, mat } = {}) {
  const g = W.geo('mark', M.marker), m = mat || W.mat({ style: 10, scale: 8, pat: 0, edge: 0, glow: 1.6, bodyC: '#30343a' });
  for (let z = 0; z > W.z1; z -= every) for (const s of [-1, 1]) W.put(g, m, s * (W.d.w + 12), W.floor, z, [1, 1.1, 1], col || W.th.grid?.c || W.th.cols[0], { far: 700, noRefl: true });
}
// A few drifting motes of data, gathered in loose shoals.
function shoals(W, { n = 6, per = 14, cols, s = [0.3, 1.1], mat, g } = {}) {
  const { r } = W; g ||= W.geo('cube', () => K.cube(1));
  const m = mat || W.mat({ style: 3, pat: 0, edge: 1.2, ew: 0.06, glow: 2, move: [0.8, 0.8, 0.4, 1.5], body: 0.8 });
  for (let i = 0; i < W.n(n); i++) { const cx = W.side(W.edge + 20, 150), cy = r.range(W.floor + 12, 50), cz = W.z(), col = W.pick(cols);
    for (let j = 0; j < per; j++) W.put(g, m, cx + r.range(-14, 14), cy + r.range(-10, 10), cz + r.range(-30, 30), r.range(s[0], s[1]), col, { rx: r() * 3, ry: r() * 3, mv: 1, far: 600, noRefl: true }); }
}
function terminus(W, col = W.th.gate, o = {}) {
  const g = W.goal('terminus', o), m = grand(W, { fogK: 0.4 });
  W.one(W.geo('term', M.terminus), m, 0, 0, 0, 1.3, col, g);
  const inner = W.group(0, 70, 0, g);
  W.spin(W.one(W.geo('gem', () => K.gem(1, 1.6, 6)), W.mat({ style: 6, scale: 1.2, ew: 0.02, fogK: 0.3, pat: 1.6, edge: 1.5 }), 0, 0, 0, 12, col, inner), 0, 0.4);
  W.spin(W.one(W.geo('hoopS', () => K.hoop(30, 1, 1.5, 48, 6)), m, 0, 0, 0, 1, col, inner), 0, 0, 0.2);
  W.halo(inner, col, 110, 0.3); W.shaft(g, col, 10, 700, 0.35, 0, 80, -10);
  return g;
}

// ------------------------------------------------------------------ sectors
function bama(W) {
  const { r, floor } = W;
  const zig = W.geo('zig', () => K.ziggurat(W.q.lite ? 7 : 10, 220, 150));
  const red = grand(W, { bodyC: '#8a3030', stain: 0.5, body: 1.6, scale: 60, edge: 0.35, pat: 1.6, glow: 3.2, up: 1.6, upH: 90, fogK: 0.45, mix: 0.2, alt: '#ff8060' });
  const pyramid = (x, z, s, ry = 0.5) => {
    W.hero('pyramid', zig, red, x, floor, z, s, '#ff2030', { ry, rad: 130, lamp: 14000, ly: 60 });
    const top = floor + zig.userData.top * s;
    W.pillar(x, top - 10, z, 6 * s, 900, '#ff3040', 0.6);
    W.glow(x, floor + 80 * s, z, 240 * s, '#ff1020', 0.18); W.glow(x, top - 25 * s, z, 50 * s, '#ff5040', 0.9);
  };
  const cubes = (x, z, k = 1) => {
    const g = W.geo('bcube', () => M.bankCube(10)), m = W.geo('vaultM', () => W.mat({ style: 2, bodyC: '#1c4a30', stain: 0.5, scale: 10, ew: 0.08, depth: 2, pat: 1.1, edge: 0.7, glow: 0.7, alt: '#c0ffb0', mix: 0.4, fogK: 0.65, move: [0.7, 0, 0, 0.7] }));
    const base = W.geo('bbase', M.bankBase), bm = W.geo('bbaseM', () => grand(W, { glow: 2, up: 0.6 }));
    W.hero('bank', base, bm, x, floor, z, k, '#30e070', { rad: 75, lamp: 7000, ly: 40 });
    const st = 14 * k, N = 6;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const hgt = Math.max(1, Math.round(6 - Math.hypot(i - 2.5, j - 2.5) * 1.5 + r.range(-0.8, 0.8)));
      for (let y = 0; y < hgt; y++) {
        if (y < hgt - 1 && i > 0 && i < N - 1 && j > 0 && j < N - 1 && Math.hypot(i - 2.5, j - 2.5) < 2 && y < 2) continue;
        W.put(g, m, x + (i - 2.5) * st, floor + 14 * k + 6 * k + y * st, z + (j - 2.5) * st, 1.15 * k, r() < 0.08 ? '#a0ffb0' : '#28d868', { mv: 1, ph: (i + j + y) * 0.07, b: r.range(0.6, 1.2), far: 1600 });
      }
    }
    W.glow(x, floor + 50 * k, z, 130 * k, '#20e060', 0.14);
  };
  if (W.id === 'library') {
    const z = W.at(0.8);
    W.hero('library', W.geo('lib', M.library), grand(W, { bodyC: '#8a8070', stain: 0.15, glow: 1.6, pat: 0.6, scale: 50, metal: 0.1, rough: 0.6, up: 1 }), 150, floor, z, 1.1, '#ffc880', { ry: -Math.PI / 2 + 0.6, rad: 110 });
    pyramid(-280, W.at(1.2), 1.1);
  } else if (W.id === 'october') {
    // keep the near left side open for the tier the three figures stand on
    for (let z = 0; z > -W.len - 300; z -= 50) W.clear(-50, z, 70);
    pyramid(-300, W.at(0.75), 1.4); cubes(130, W.at(0.3)); pyramid(280, W.at(1.15), 1.4, 0.2);
  } else {
    pyramid(-230, W.at(W.id === 'home' ? 0.55 : 0.75), 1.35);
    cubes(125, W.at(W.id === 'home' ? 0.42 : 0.55));
    pyramid(300, W.at(1.2), 1.5, 0.2);
    cubes(-140, W.at(1.0), 0.9);
  }
  // spiral arms of military systems
  const gal = W.afar(420, 480, -1500, 0.97); gal.rotation.set(0.8, 0, -0.3);
  gal.add(galaxy(W.bag, W.X, { r: 650, n: Math.round(4500 * W.dens), c: '#e8ecff', c2: '#6888d8', k: 1.5, rnd: r }));
  W.halo(gal, '#90a0e0', 240, 0.35);
  const gal2 = W.afar(-800, 300, -1500, 0.97); gal2.rotation.set(0.7, 0, 0.5);
  gal2.add(galaxy(W.bag, W.X, { r: 240, n: Math.round(1000 * W.dens), c: '#ffe8d8', c2: '#c07060', k: 1, arms: 2, rnd: r }));

  markers(W); framing(W, { every: 320 });
  masses(W, { n: 9, a: 60 });
  ground(W); colossi(W); shoals(W, { n: 4 });
  // the transparent chessboard overhead
  W.lattice(220, { c: '#5080c8', s: 50, k: 0.16, check: 0.04 });
  terminus(W, W.id === 'october' ? '#ff4050' : '#70b8ff', { from: 1500, to: 450 });
}

function dream(W) {
  const { r, floor } = W, cols = W.th.cols;
  const gm = W.ghost({ edge: 1.4, rim: 0.2, fill: 0.01, ew: 0.1, move: [0.5, 0.2, 0.1, 2], grow: [700, 250, 0, 0] });
  const fr = W.geo('brk', () => M.brackets(10, 0.2)), cu = W.geo('cube', () => K.cube(1));
  // lattices unfolding out of the void
  for (let i = 0; i < W.n(12); i++) {
    const cx = (i % 2 ? 1 : -1) * r.range(W.edge + 40, 180), cy = r.range(floor + 25, 60), cz = W.z0 + (W.z1 - W.z0) * (i + 0.5) / W.n(12), s = r.range(1.2, 2.2), n = 3;
    for (let a = 0; a < n; a++) for (let b = 0; b < n + 1; b++) for (let c = 0; c < n; c++) if (r() < 0.4) W.put(fr, gm, cx + (a - 1) * 10 * s, cy + (b - 1.5) * 10 * s, cz + (c - 1) * 10 * s, s, W.pick(cols), { b: r.range(0.4, 1.1), noRefl: true, far: 800 });
    W.put(cu, gm, cx, cy, cz, 5 * s, '#ffffff', { mv: 1, b: 1.6, noRefl: true });
  }
  const m = W.mat({ style: 10, scale: 12, pat: 1, edge: 0.5, ew: 0.1, glow: 1.5, bodyC: '#50545c', grow: [900, 350, 0, 0] });
  masses(W, { n: 7, per: 3, mat: m, a: 70, kinds: [0, 3] });
  const sp = W.geo('dspire', M.dreamSpire), sm = W.mat({ style: 3, pat: 0, edge: 0, glow: 1.0, fogK: 0.6 });
  W.hero('spire', sp, sm, -260, floor, W.at(1.0), 1.1, '#d0d8e8', { rad: 90, lamp: 6000 });
  W.hero('spire', sp, sm, 260, floor, W.at(1.25), 1.3, '#d0d8e8', { rad: 100, lamp: 0 });
  shoals(W, { n: 6 });
  W.lattice(140, { c: '#a0a8b8', s: 40, k: 0.16, check: 0.03 });
  const g = W.goal('unfolding', { y: 90, from: 1000, to: 450 });
  const pm = W.ghost({ edge: 1.6, rim: 0.25, fill: 0.01, ew: 0.8 });
  for (let i = 0; i < 4; i++) W.spin(W.one(W.geo('poly' + (i % 2), () => K.poly(i % 2)), pm, 0, 0, 0, 70 + i * 50, '#c8d0e0', g), 0.04 * (i + 1), 0.06 * (i % 2 ? 1 : -1));
  W.halo(g, '#c0c8e0', 320, 0.35);
}

function sensenet(W) {
  const { r, floor } = W, cols = W.th.cols, maze = W.id === 'probe';
  const px = W.mat({ style: 4, scale: 1.2, mix: 1, alt: '#ff8a40', pat: 1.4, edge: 0.15, ew: 0.08, glow: 1.4, bodyC: '#3a3040', rough: 0.3 });
  const dark = quiet(W, { bodyC: '#403848', alt: '#ff9a50', glow: 1.4 });
  // Sense/Net's pyramid of media waits at the end
  const g = W.goal('media pyramid', { from: 1150, to: 480 });
  W.one(W.geo('mpyr', M.mediaPyramid), W.mat({ style: 4, scale: 3.5, mix: 1, alt: '#ff9040', pat: 1.3, edge: 0.4, ew: 0.4, glow: 2.5, fogK: 0.4, bodyC: '#4a3848', up: 1.2, upH: 90 }), 0, 0, 0, 1.7, '#ff4a90', g).rotation.y = 0.6;
  W.halo(g, '#ff5090', 420, 0.25, 0, 220, 0); W.shaft(g, '#ff70a0', 14, 900, 0.4, 0, 380, 0);
  // broadcast masts
  const masts = [0, 1].map(i => W.geo('mast' + i, () => M.mast(i))), mm = grand(W, { bodyC: '#4a4050', alt: '#ff9a50', glow: 2.2 });
  [[-150, 0.55], [170, 0.8], [-190, 1.05]].forEach(([x, f], i) => W.hero('mast', masts[i % 2], mm, x, floor, W.at(f), 1.5, i % 2 ? '#ff9a50' : '#ff5a98', { rad: 50, ry: i, lamp: 6000, ly: 80 }));

  const walls = [0, 1, 2].map(i => W.geo('maze' + i, () => M.mazeRun(i)));
  let k = 0;
  for (let z = W.z0; z > W.z1; z -= 60, k++) for (const s of [-1, 1]) {
    const open = !maze && (k + (s > 0 ? 2 : 0)) % 5 < 2, x = s * (W.edge + (maze ? 16 : 34));
    if (!open && W.free(x, z, 10)) W.put(r.pick(walls), k % 2 ? dark : px, x, floor, z, [1, r.range(0.8, 1.2), 1], W.pick(cols));
    if (!W.q.lite && r() < 0.55 && W.free(x + s * 60, z, 20)) W.put(r.pick(walls), px, x + s * 60, floor, z, [1.4, r.range(1.4, 2.4), 1], W.pick(cols), { ry: r() < 0.3 ? Math.PI / 2 : 0, noRefl: true });
  }
  masses(W, { n: 6, a: 130, mat: dark, s: [0.9, 1.5] }); colossi(W);
  // translucent planes shuffling like a trick deck
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2));
  const pm = panelMat(W.bag, W.X, { mode: 1, k: 1.4, mix: 0.12, move: [0.7, 0.4, 0.4, 1.2] });
  const pm2 = panelMat(W.bag, W.X, { mode: 1, k: 1.3, mix: 0.15, move: [0.5, 0.6, 0, 1.5] });
  const deckC = ['#ff5a98', '#ff9a50', '#a070ff', '#50c8e8'];
  const decks = W.n(maze ? 8 : 16);
  for (let i = 0; i < decks; i++) {
    const s = i % 2 ? 1 : -1, x = s * r.range(W.edge + 16, 70), y = r.range(4, 34), z = W.at((i + r()) / decks * 1.1), col = W.pick(deckC), n = r.int(6, 9), sc = r.range(4, 7), fan = i % 3 !== 0;
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1) - 0.5;
      if (fan) W.put(quad, pm2, x + t * sc * 3, y - Math.abs(t) * sc, z + j * 0.8, [sc * 0.7, sc, 1], col, { rz: -t * 1.6, ry: -s * 0.5, mv: 0.5, ph: j * 0.1, far: 800, noRefl: true });
      else W.put(quad, pm, x + s * j * 1.5, y + j * 0.5, z - j * sc * 0.8, [sc * 0.7, sc, 1], col, { ry: -s * 0.9, mv: 1, ph: j * 0.07, far: 800, noRefl: true });
    }
  }
  const big = panelMat(W.bag, W.X, { mode: 1, k: 0.7, mix: 0.1 });
  for (let i = 0; i < W.n(4); i++) { const s = i % 2 ? 1 : -1, x = s * r.range(110, 180), y = r.range(50, 90), z = W.z(), col = r.pick(deckC); W.put(quad, big, x, y, z, [36, 20, 1], col, { ry: -s * 0.9 }); W.light(x * 0.8, y - 20, z, 120, col, 4000); }
  shoals(W, { n: 4, cols: deckC });
}

function spheres(W) {
  const { r, d } = W, S = 28, cols = W.th.cols;
  const ball = W.geo('ball', () => K.sphere(W.q.detail > 1 ? 18 : 12)), ballB = W.geo('ballB', () => K.sphere(40));
  const frost = W.mat({ style: 5, scale: 3, depth: 0.6, pat: 1.8, edge: 0, bodyC: '#404850', rough: 0.2, metal: 0, mix: 0.6, move: [0.7, 0, 0, 0.5] });
  const vault = W.mat({ style: 5, scale: 2.5, depth: 0.8, pat: 1.6, edge: 0, rough: 0.4, metal: 0, fogK: 0.55 });
  const cage = W.geo('cage', M.orbCage), cm = grand(W, { bodyC: '#58647a', scale: 50, up: 0, glow: 2.5, fogK: 0.5 });
  const big = [[-190, 30, 0.7, 0.9, '#ffa050'], [230, -20, 1.0, 1.1, '#50c0f0'], [-260, 90, 1.3, 1.0, '#f06890']];
  for (const [x, y, f, s, col] of big) {
    W.hero('vault sphere', cage, cm, x, y, W.at(f), s, col, { rad: 120, lamp: 8000, ly: 0 });
    W.put(ballB, vault, x, y, W.at(f), 96 * s, col, { far: 2200 });
  }
  const rm = W.mat({ style: 3, pat: 0, edge: 0, body: 0, glow: 1 });
  const lit = W.geo('rodL', () => new Solid().set(1, 1).box(0, -0.5, 0, 1, 1, 1, '').build());
  const hoop = W.geo('hoop1', () => K.hoop(1.35, 0.02, 0.02, 32)), hm = W.ghost({ edge: 0, rim: 0.4, fill: 0.9, ew: 0.05, move: [0.8, 1, 0.4, 0] });
  const span = W.q.lite ? 4 : 5;
  const inside = (x, y, m) => Math.abs(x) < d.w + m && Math.abs(y) < d.h + m;
  let zi = 0;
  for (let z = Math.floor(W.z0 / S) * S; z > W.z1; z -= S, zi++) {
    const band = Math.floor(zi / 5), col0 = cols[((band % 4) + 4) % 4];
    for (let i = -span; i < span; i++) for (let j = -4; j < 4; j++) {
      const x = i * S + S / 2, y = j * S + S / 2; if (inside(x, y, 12) || !W.free(x, z, 10)) continue;
      if (r() > 0.09 * Math.max(0.6, W.dens)) continue;
      const rad = r.pick([3, 4, 4, 5.5, 7.5]), col = r() < 0.75 ? col0 : r.pick(cols);
      W.put(ball, frost, x, y, z, rad, col, { mv: 1, b: r.range(0.6, 1.1), far: 520 });
      if (rad > 5) W.put(hoop, hm, x, y, z, rad, col, { rx: r() * 3, ry: r() * 3, mv: 1, far: 450 });
    }
    // the grid they hang on, drawn sparingly
    if (zi % 3 === 0) {
      for (let j = -4; j <= 4; j += 2) { const y = j * S; if (Math.abs(y) < d.h + 8) { for (const s of [-1, 1]) W.put(lit, rm, s * (d.w + 14 + span * S / 2), y, z, [span * S, 0.12, 0.12], '#80a8e8', { b: 0.6, far: 520 }); } else W.put(lit, rm, 0, y, z, [span * S * 2, 0.12, 0.12], '#80a8e8', { b: 0.6, far: 520 }); }
      for (let i = -span; i <= span; i += 2) { const x = i * S; if (Math.abs(x) < d.w + 10) continue; W.put(lit, rm, x, 0, z, [0.12, 8 * S, 0.12], '#80a8e8', { b: 0.6, far: 520 }); }
      for (let i = -span; i <= span; i += 2) for (let j = -4; j <= 4; j += 2) { const x = i * S, y = j * S; if (!inside(x, y, 10)) W.put(lit, rm, x, y, z - S * 1.5, [0.1, 0.1, S * 3], '#80a8e8', { b: 0.4, far: 450 }); }
    }
  }
  const g = W.goal('core sphere', { y: 20, from: 1000, to: 380 });
  W.one(ballB, W.mat({ style: 5, scale: 2.5, depth: 0.8, pat: 1.2, edge: 0, rough: 0.4, metal: 0, fogK: 0.3 }), 0, 0, 0, 96, '#ffb050', g);
  W.spin(W.one(cage, W.geo('cageG', () => grand(W, { bodyC: '#58647a', scale: 50, up: 0, glow: 2.5, fogK: 0.3 })), 0, 0, 0, 1, '#ffc070', g), 0, 0.05);
  const ring = W.one(W.geo('gring', () => M.greatRing(150, 5, 8, 64, 8)), cm, 0, 0, 0, 1, '#a0c8ff', g); ring.rotation.x = 1.2; W.spin(ring, 0, 0, 0.05);
  W.halo(g, '#ffb060', 300, 0.3);
}

function paradise(W) {
  const { r, floor } = W;
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2)), gl = panelMat(W.bag, W.X, { tex: W.T.glyphs, mode: 0, k: 1.4, move: [0.6, 0.3, 0, 0.8] });
  const vivid = ['#ff9040', '#ffc060', '#ff5070', '#e070d0', '#90e080'];
  // the blue glyph of Bell Europa, visible from the start
  const g = W.goal('bell', { y: 150, from: 1000, to: 420 });
  const bm = W.mat({ style: 3, pat: 0.6, scale: 30, edge: 0, glow: 3, fogK: 0.2, bodyC: '#3050a0', stain: 0.6, metal: 0.8, rough: 0.2, body: 2 });
  const b = W.one(W.geo('bellc', M.bellCore), bm, 0, 0, 0, 2.4, '#3a78ff', g); W.cv.ticks.push(t => { b.rotation.z = Math.sin(t * 0.8) * 0.08; });
  W.spin(W.one(W.geo('bellr', M.bellRing), W.mat({ style: 3, pat: 0, edge: 0, glow: 3, fogK: 0.15 }), 0, 0, 0, 2.4, '#3a78ff', g), 0, 0, 0.05);
  W.halo(g, '#2a60ff', 380, 0.45); W.halo(g, '#80b0ff', 120, 0.25);
  W.one(W.geo('term', M.terminus), grand(W, { fogK: 0.5, bodyC: '#5a4a44' }), 0, floor - 150, -40, [2.6, 1.6, 2], '#ff9a60', g);

  const tw = W.geo('ctower', M.campusTower), tm = grand(W, { bodyC: '#6a5a50', stain: 0.2, metal: 0.2, rough: 0.55, glow: 2, scale: 50 });
  W.hero('faculty', tw, tm, 170, floor, W.at(0.72), 1.3, '#ffa060', { rad: 90, ry: -0.6 });
  W.hero('faculty', tw, tm, -210, floor, W.at(1.05), 1.5, '#ffa060', { rad: 90, ry: 0.8 });
  // boards of posted codes
  const board = W.geo('board', () => { const S = new Solid(); S.set(1, 0, 0.3); S.box(0, 20, 0, 70, 44, 3, ''); for (const s of [-1, 1]) S.box(s * 28, 0, 0, 4, 20, 4); S.set(1, 1); S.box(0, 64, 0, 70, 0.6, 3.2); return S.build(); });
  for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, x = s * (W.edge + 50), z = W.at(0.25 + i * 0.22), ry = -s * 0.9;
    if (!W.free(x, z, 30)) continue; W.clear(x, z, 40); W.put(board, tm, x, floor, z, 1, '#ff9a60', { ry });
    for (let a = 0; a < 5; a++) for (let c = 0; c < 3; c++) { if (r() < 0.25) continue; const u = (a - 2) * 13; W.put(quad, gl, x + Math.cos(ry) * u + Math.sin(ry) * 2.5, floor + 28 + c * 13.5, z - Math.sin(ry) * u + Math.cos(ry) * 2.5, 5.5, W.pick(vivid), { ry, b: r.range(0.6, 1.2) }); }
    W.light(x * 0.8, floor + 40, z + 10, 80, '#ff9050', 3000); }

  const G = [0, 1, 2].map(i => W.geo('camp' + i, () => K.campus(i)));
  const m = W.mat({ style: 1, scale: 36, pat: 0.8, edge: 0.15, glow: 1.2, bodyC: '#6a5a50', stain: 0.15, metal: 0.2, rough: 0.5, alt: '#ffe0a0', mix: 0.6 });
  masses(W, { n: 8, per: 3, G, mat: m, a: 60, s: [1, 1.7] });
  ground(W, { n: 25 }); colossi(W, { n: 5 });
  // graffiti hung at the junctions of the grid
  for (let i = 0; i < W.n(14); i++) { const cx = W.side(W.edge + 15, 140), cy = r.range(0, 40), cz = W.z(), col = W.pick(vivid);
    for (let j = 0; j < 6; j++) { const x = Math.round((cx + r.range(-15, 15)) / 10) * 10, z = Math.round((cz + r.range(-25, 25)) / 10) * 10, s = r.range(2, 6);
      W.put(quad, gl, x, Math.round((cy + r.range(-12, 12)) / 10) * 10, z, s, r() < 0.7 ? col : W.pick(vivid), { ry: -Math.sign(x) * r.range(0.3, 1), mv: 1, b: r.range(0.4, 1.1), far: 800, noRefl: true }); } }
  shoals(W, { n: 3 });
}

function berne(W) {
  const { r, floor } = W;
  // Wintermute: a simple cube of white light, held high
  const g = W.goal('white cube', { from: 1100, to: 520 });
  W.one(W.geo('cradle', M.cradle), grand(W, { fogK: 0.5, bodyC: '#6a7480', scale: 90, up: 0.5, glow: 2 }), 0, 0, 0, 1, '#c0e0ff', g);
  const cg = W.group(0, 330, 0, g);
  const cube = W.one(W.geo('wcube', () => new Solid().set(1, 0).box(0, -0.5, 0, 1, 1, 1, '').build()), W.mat({ style: 5, scale: 1.5, depth: 0.3, pat: 3.2, edge: 1.5, ew: 0.6, mix: 0.8, fogK: 0.08, bodyC: '#ffffff', rough: 0.5, metal: 0 }), 0, 0, 0, 110, '#f0f8ff', cg);
  W.spin(cube, 0, 0.08); cube.rotation.y = 0.6;
  W.halo(cg, '#b0d8ff', 380, 0.35); W.halo(cg, '#ffffff', 150, 0.3);

  const vt = [0, 1].map(i => W.geo('vt' + i, () => M.vaultTower(i))), vm = grand(W, { bodyC: '#7a8490', stain: 0.1, metal: 0.6, rough: 0.25, glow: 1.6, scale: 50, up: 0.6 });
  [[160, 0.62], [-180, 0.85], [220, 1.1]].forEach(([x, f], i) => W.hero('vault tower', vt[i % 2], vm, x, floor, W.at(f), 1.2 + i * 0.15, '#a8d0f0', { rad: 50, lamp: 6000, ly: 80 }));
  const G = [0, 1, 2, 3].map(i => W.geo('bank' + i, () => M.bankBlock(i)));
  const m = W.mat({ style: 8, scale: 30, pat: 0.6, ew: 0.08, edge: 0.2, glow: 1.3, bodyC: '#6a7480', stain: 0.1, metal: 0.6, rough: 0.25, alt: '#ffffff' });
  // banks in strict ranks, broken into districts
  let row = 0;
  for (let z = W.z0; z > W.z1; z -= 60, row++) for (const s of [-1, 1]) {
    if ((row + (s > 0 ? 3 : 0)) % 7 < 2) continue;
    for (let k = 0; k < (W.q.lite ? 2 : 3); k++) { const x = s * (W.edge + 45 + k * 55); if (!W.free(x, z, 15)) continue; const sc = 1 + k * 0.35;
      W.put(G[(k + row) & 3], m, x, floor, z, [sc, sc * (1 + ((row * 7 + k * 3) % 4) * 0.3), sc], W.pick(), { b: r.range(0.7, 1.1), noRefl: k > 0 }); }
  }
  const sp = W.geo('spire0', () => K.spire(0, 3));
  const cm = W.mat({ style: 6, scale: 30, pat: 0.5, edge: 0.4, ew: 0.2, bodyC: '#8098b0', rough: 0.15, metal: 0.4, alt: '#ffffff', fogK: 0.8 });
  W.scatter(W.n(14), 320, 600, (x, z) => W.put(sp, cm, x, floor, z, r.range(2.5, 4.5), W.pick(), { ry: r() * 3, far: 1800, noRefl: true }));
  // levels of light strobing past
  const fr = W.geo('brk', () => M.brackets(10, 0.15)), gm = W.ghost({ edge: 1.2, rim: 0.1, fill: 0.01, ew: 0.1, move: [1.5, 0, 0, 3] });
  for (let i = 0; i < W.n(6); i++) { const x = W.side(W.edge + 16, 60), z = W.z(); for (let j = 0; j < 6; j++) W.put(fr, gm, x, floor + 10 + j * 14, z, [1.4, 1.2, 1.4], '#80b8ff', { mv: 1, ph: j * 0.12, ry: j * 0.2, noRefl: true, far: 700 }); }
  for (const y of [90, 170]) W.lattice(y, { c: '#90c0f0', s: 30, k: 0.13, check: 0.015 });
  markers(W, { every: 60 });
}

function sikkim(W) {
  const { r, floor } = W, pink = ['#f070a8', '#e888b0', '#e06098'];
  const pm = W.mat({ style: 5, scale: 20, depth: 4, pat: 1.4, edge: 0, glow: 1.2, rough: 0.25, metal: 0.2, mix: 0.5, bodyC: '#604050' });
  const pmB = W.mat({ style: 5, scale: 60, depth: 10, pat: 1.2, edge: 0, rough: 0.25, metal: 0.2, mix: 0.5, bodyC: '#604050', fogK: 0.55 });
  const steel = grand(W, { bodyC: '#6a5c50', stain: 0.2, glow: 2.2, scale: 50 });
  // the steel combine
  const cf = W.geo('comb', M.combineFrame), cs = W.geo('combs', M.combineSpheres);
  for (const [x, f, s] of [[-230, 0.9, 1.2], [280, 1.3, 1.4]]) { W.hero('combine', cf, steel, x, floor, W.at(f), s, '#ffb060', { rad: 110, lampC: '#f070a8', ly: 100 }); W.put(cs, pmB, x, floor, W.at(f), s, '#f070a8', { far: 2200 }); W.glow(x, floor + 150 * s, W.at(f), 160 * s, '#f060a0', 0.15); }
  // the ladder of fronts
  W.hero('ladder', W.geo('glad', M.greatLadder), steel, 170, floor, W.at(0.75), 1.1, '#ffb860', { rad: 60, ry: -0.7, ly: 90 });
  const v = W.geo('bcube', () => M.bankCube(10)), vm = W.mat({ style: 2, scale: 10, depth: 2, pat: 1, edge: 0.6, glow: 0.8, move: [0.5, 0.5, 0, 1] });
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, x = s * (W.edge + 24), z = W.at(0.1 + i * 0.16), y = floor + 25 + i * 8, col = i === 5 ? '#50e090' : '#ffc060';
    W.put(v, vm, x, y, z, 1.3, col, { mv: 1 }); W.glow(x, y, z, 30, col, 0.3); }

  const G = [0, 1].map(i => W.geo('mol' + i, () => M.molecule(i, W.q.lite ? 3 : 5)));
  masses(W, { n: 6, per: 3, G, mat: pm, cols: pink, a: 50, s: [0.9, 1.6] });
  const st = [0, 1].map(i => W.geo('stack' + i, () => K.stack(i)));
  masses(W, { n: 6, per: 3, G: st, mat: quiet(W, { bodyC: '#5a5048', glow: 1.3 }), a: 90, s: [1, 1.8] });
  ground(W, { n: 25 }); colossi(W, { n: 5 });
  taCore(W, { from: 1500, to: 700 });
}

function freeside(W) {
  const { r, floor } = W;
  // the spindle itself, turning around the phone line
  const ring = W.geo('sring', () => M.spindleRing(130)), rm = grand(W, { bodyC: '#5a6468', stain: 0.15, scale: 50, up: 0, glow: 2.2, alt: '#ffc890', mix: 0.8, fogK: 0.6 });
  [0.62, 0.95, 1.3].forEach((f, i) => { const z = W.at(f); W.heroes.push({ name: 'spindle', x: 0, y: 40, z });
    for (const s of [-1, 1]) W.clear(s * 120, z, 50);
    W.put(ring, rm, 0, 40, z, 1.15, i % 2 ? '#ff80b0' : '#70d0c8', { rz: 0.52 + i * 0.0, far: 2000 });
    W.light(0, 60, z, 140, i % 2 ? '#ff80b0' : '#60c8c0', 3000); });
  // the phone line riding through
  const line = W.geo('rodL', () => new Solid().set(1, 1).box(0, -0.5, 0, 1, 1, 1, '').build()), lm = W.mat({ style: 7, scale: 20, mix: 0, glow: 0.5, pat: 1.2, edge: 0 });
  for (let z = W.z0; z > W.z1; z -= 200) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) W.put(line, lm, s * (W.d.w + 16 + i * 2.5), floor + 6 + i * 1.5, z - 100, [0.18, 0.18, 200], i === 1 ? '#ff90b8' : '#70d0c8', { noRefl: true, far: 1000 });
  const G = [0, 1, 2].map(i => W.geo('res' + i, () => M.resort(i)));
  const m = W.mat({ style: 1, scale: 30, pat: 0.9, edge: 0, glow: 1.3, alt: '#ffd0a0', mix: 0.8, bodyC: '#6a7474', stain: 0.15, metal: 0.3, rough: 0.3 });
  masses(W, { n: 9, per: 4, G, mat: m, a: 45, s: [0.7, 1.3] });
  // records flicking past in ordered files
  const quad = W.geo('quad', () => new THREE.PlaneGeometry(2, 2)), pm = panelMat(W.bag, W.X, { mode: 1, k: 0.8, mix: 0, move: [0.6, 0.2, 0, 0.6] });
  for (let i = 0; i < W.n(7); i++) { const s = i % 2 ? 1 : -1, x = s * r.range(W.edge + 14, 50), y = r.range(0, 16), z = W.z(), col = i % 3 ? '#70d0c8' : '#ff90b8';
    for (let j = 0; j < 6; j++) W.put(quad, pm, x + s * j * 1.2, y, z - j * 11, [4, 2.6, 1], col, { ry: -s * 1.1, mv: 1, ph: j * 0.1, far: 700, noRefl: true }); }
  ground(W, { n: 30 }); colossi(W, { n: 5 }); shoals(W, { n: 3 });
  terminus(W, '#ff80b8', { from: 1500, to: 480 });
}

// The green rectangle of the Tessier-Ashpool cores behind black ice.
function taCore(W, { x = 0, from = 1300, to = 600, layers = 0, s = 1.3 } = {}) {
  const g = W.goal('core', { x, y: 110, from, to });
  W.one(W.geo('taSlab', M.coreSlab), W.mat({ style: 2, scale: 50, depth: 10, pat: 1.5, edge: 0.6, ew: 0.5, glow: 1.8, fogK: 0.25, alt: '#c0ffd8', mix: 0.5, bodyC: '#18402c', stain: 0.5 }), 0, 0, 0, s, '#30f080', g);
  W.one(W.geo('taHouse', M.coreHousing), grand(W, { bodyC: '#30343c', fogK: 0.4, up: 0, pat: 0.5, scale: 80 }), 0, 0, 0, s, '#40e890', g);
  W.halo(g, '#30f080', 400, 0.1, 0, 0, 60);
  const sg = W.geo('shell', () => new THREE.SphereGeometry(1, 40, 20));
  const cols = layers ? ['#e070a8', '#70b0e8', '#e8c070', '#70e0a0'] : ['#5070b8', '#40c088'];
  (W.q.lite ? cols.slice(0, 2) : cols).forEach((c, i) => { const sh = new THREE.Mesh(sg, domeMat(W.bag, W.X, { c, c2: cols[(i + 1) % cols.length], k: layers ? 0.3 : 0.5, n: 50 + i * 14, outside: true })); const R = 300 + i * 50; sh.scale.set(R * 1.15, R * 0.8, R * 0.8); sh.userData.noRefl = true; g.add(sh); W.spin(sh, 0.02 * i, 0.04 * (i % 2 ? 1 : -1)); });
  return g;
}

function ta(W) {
  const { r, floor } = W, acc = W.th.accent;
  const G = [0, 1, 2].map(i => W.geo('blade' + i, () => M.blade(i)));
  const m = W.mat({ style: 8, scale: 40, pat: 1.1, edge: 0.25, ew: 0.1, glow: 2.6, bodyC: '#4c525e', stain: 0.1, rough: 0.18, metal: 0.7, body: 1.3, mix: 0.2 });
  const gm = grand(W, { bodyC: '#44484f', stain: 0.1, rough: 0.25, metal: 0.6, scale: 90, glow: 3, up: 0.8, upH: 120, pat: 0.8, fogK: 0.5 });
  const gate = W.geo('bgate', M.blackGate), trib = W.geo('trib', M.tribunal);
  if (!W.loop) {
    W.hero('black gate', gate, gm, 300, floor, W.at(0.85), 0.8, acc, { rad: 200, ry: -0.6, ly: 100, lamp: 5000 });
    W.hero('tribunal', trib, gm, -230, 60, W.at(1.0), 1.1, acc, { rad: 110, ry: 0.4, ly: 0 });
    W.pillar(-230, floor, W.at(1.0), 5, 60, acc, 0.8);
    taCore(W, { x: -200, from: 1400, to: 750 });
    masses(W, { n: 10, per: 4, G, mat: m, a: 40, s: [0.6, 1.2] });
  } else {
    // the raid: ranks of black ice either side of the core
    for (let z = 0, i = 0; z > -W.loop; z -= 80, i++) for (const s of [-1, 1]) { if (i % 5 === 4) continue; const sc = r.range(0.7, 1.0); W.put(r.pick(G), m, s * (W.edge + 45 + r() * 10), floor, z, sc, i % 4 === 0 ? acc : W.pick(), { ry: -s * 1.2 }); }
    W.hero('tribunal', trib, gm, 260, 80, -700, 1.2, acc, { rad: 120, ly: 0 }); W.hero('tribunal', trib, gm, -280, 100, -1400, 1.3, acc, { rad: 120, ly: 0 });
    masses(W, { n: 8, per: 3, G, mat: m, a: 110, s: [0.9, 1.5] });
    const g = W.afar(0, floor, -1500, 1); W.heroes.push({ name: 'black gate', x: 0, y: floor, z: -1500 });
    W.one(gate, gm, 0, 0, 0, 1.6, acc, g); W.halo(g, acc, 300, 0.18, 0, 250, 50); W.shaft(g, acc, 14, 1200, 0.3, 0, 0, -40);
  }
  ground(W, { n: 25, a: 50, mat: W.mat({ style: 10, scale: 10, pat: 1, edge: 0.1, glow: 1.2, rough: 0.2, metal: 0.5, bodyC: '#34383f' }) });
  colossi(W); shoals(W, { n: 4, mat: W.mat({ style: 3, scale: 8, pat: 1, edge: 0.8, ew: 0.05, rough: 0.15, metal: 0.8, move: [0.5, 0.4, 0.2, 1.5] }), s: [0.8, 2.2], per: 8 });
  markers(W, { every: 100, col: acc });
}

function kuang(W) {
  const { r, floor } = W, cols = W.th.cols, early = W.id === 'kuang', alt = early ? '#c070d0' : '#b0ffd8';
  const G = [0, 1].map(i => W.geo('garch' + i, () => M.grownArch(i, 120, 85, W.q.lite ? 2 : 4, W.q.lite ? 16 : 26)));
  const am = W.mat({ style: 9, scale: 30, mix: early ? 1 : 0.4, alt, pat: 1.3, edge: 0, glow: 1.6, bodyC: '#3c5a50', stain: 0.4, rough: 0.25, metal: 0.5, flow: 1.5, grow: [1000, 400, 0, 0] });
  let i = 0;
  for (let z = -100; z > -W.len - 200; z -= r.range(140, 200) / Math.max(0.7, W.dens), i++) {
    const s = r.range(1.1, 1.5); W.put(G[i % 2], am, 0, floor, z, [s, s * r.range(0.95, 1.2), s], early && i % 3 === 1 ? '#d080c0' : W.pick(cols), { ry: r.range(-0.2, 0.2) });
    if (i % 3 === 0) W.light(0, floor + 70 * s, z, 100, early && i % 2 ? '#c070d0' : '#40e090', 2500);
  }
  // the bridge Kuang builds beneath the flight path
  const deck = W.geo('deck', () => { const S = new Solid(); S.box(0, -2, 0, 14, 2, 50, ''); S.set(1, 1); for (const s of [-1, 1]) S.box(s * 7, -0.3, 0, 0.3, 0.5, 50, ''); S.set(1, 0.1); for (let k = 0; k < 5; k++) S.box(0, -5, -20 + k * 10, 20, 3, 1.5, ''); return S.build(); });
  const dm = W.mat({ style: 9, scale: 24, mix: early ? 0.8 : 0.3, alt, pat: 0.5, edge: 0.05, glow: 1, flow: 2, bodyC: '#1c2220', stain: 0.05, rough: 0.7, metal: 0, grow: [800, 300, 0, 0] });
  for (let z = W.z0; z > -W.len - 300; z -= 50) W.put(deck, dm, 0, floor + 4, z, 1, '#40d890');
  // the virus itself, towering and unfolding
  const core = taCore(W, { from: 1500, to: 700, layers: 1 });
  if (early) {
  const bl = W.group(0, 60, 500, core); W.heroes.push({ name: 'bloom', x: 0, y: 170, z: -W.len - 300 });
  [['#e070b0', '#70a0f0'], ['#f0b060', '#e070b0'], ['#60d0a0', '#70a0f0']].forEach(([c, c2], k) => { if (W.q.lite && k > 1) return;
    const o = W.one(W.geo('bloom' + k, () => M.bloom(7 + k * 2, 260 - k * 60, 1 - k * 0.3)), W.mat({ style: 9, scale: 80, alt: c2, mix: 1, pat: 1.6, edge: 0, glow: 2, bodyC: '#50585a', stain: 0.6, fogK: 0.35, side: THREE.DoubleSide, rough: 0.3 }), 0, 0, k * 40, 1.3, c, bl);
    W.spin(o, 0, 0, (k % 2 ? -1 : 1) * (0.03 + k * 0.01)); });
  }
  if (early) { const g = W.afar(0, 0, -500, 1), sh = W.geo('shell', () => new THREE.SphereGeometry(1, 40, 20)); ['#c070b0', '#6090d0'].forEach((c, k) => { const s = new THREE.Mesh(sh, domeMat(W.bag, W.X, { c, c2: '#50d090', k: 0.16, n: 40 + k * 14 })); s.scale.setScalar(400 + k * 150); s.userData.noRefl = true; g.add(s); W.spin(s, 0.03 * (k + 1), 0.04 * (k % 2 ? 1 : -1)); }); }
  else { // one colossal span before the core
    const big = W.geo('garchB', () => M.grownArch(7, 120, 85, 5, 32)); W.heroes.push({ name: 'great arch', x: 0, y: floor, z: W.at(0.85) });
    W.put(big, W.mat({ style: 9, scale: 60, alt, mix: 0.5, pat: 1.6, edge: 0, glow: 2.2, bodyC: '#3c5a50', stain: 0.4, fogK: 0.55 }), 0, floor, W.at(0.85), 3.2, '#50f0a0', { far: 2000 });
    W.light(0, 150, W.at(0.85), 250, '#40e090', 9000); }
  const gr = [0, 1, 2].map(k => W.geo('tend' + k, () => M.tendril(k))), gm = W.mat({ style: 9, scale: 20, mix: early ? 1 : 0.4, alt, pat: 1.1, edge: 0, glow: 1.4, bodyC: '#3c5a50', stain: 0.4, grow: [700, 250, 0, 0] });
  masses(W, { n: 9, per: 4, G: gr, mat: gm, a: 60, s: [1, 2.2], cols: early ? [...cols, '#d080c0', '#e0b070'] : cols });
  shoals(W, { n: 5, cols: early ? ['#e070b0', '#70a0f0', '#f0b060', '#50e0a0'] : cols, g: W.geo('gemS', () => K.gem(0.6, 1.4, 4)) });
}

function core(W) {
  const { r, floor } = W, jewel = ['#e0a050', '#d05878', '#50c0a0', '#9080e0'];
  const deco = W.geo('deco', M.decoTower), dm = W.mat({ style: 1, scale: 40, pat: 1.2, edge: 0.3, ew: 0.12, glow: 2.2, bodyC: '#5a6c8c', stain: 0.3, body: 1.5, alt: '#b0e0ff', mix: 0.6, fogK: 0.65, up: 0.8, upH: 80, metal: 0.4 });
  // a dozen identical blue replicas of the RCA Building
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = s * (W.edge + 70 + (i % 4 > 1 ? 60 : 0)), z = W.at(0.12 + i * 0.08); W.clear(x, z, 35);
    if (i < 2) W.heroes.push({ name: 'replica', x, y: floor, z });
    W.put(deco, dm, x, floor, z, 1.7, '#4a88ff', { ry: -s * 0.9, far: 2000 }); W.glow(x, floor + 215, z, 50, '#5088ff', 0.6);
    if (i % 3 === 0) W.light(x * 0.7, floor + 70, z, 140, '#4078ff', 6000); }
  // endless cityscape, mostly held in blue with jewels set here and there
  const cm = W.mat({ style: 1, scale: 36, pat: 1.5, edge: 0.2, glow: 2.4, alt: '#ffd8a0', mix: 0.5, bodyC: '#444c5c' });
  masses(W, { n: 10, per: 4, a: 110, b: 360, mat: cm, s: [0.7, 1.3] });
  masses(W, { n: 6, per: 3, a: 60, b: 300, mat: cm, cols: jewel, s: [0.5, 0.9] });
  // shards of the shattered jade
  const gem = W.geo('shardG', () => K.gem(1, 2.5, 4)), gm = W.mat({ style: 6, scale: 3, pat: 1, edge: 0.8, ew: 0.04, move: [0.7, 0.8, 0.4, 2], alt: '#e0fff0' });
  shoals(W, { n: W.id === 'breach' ? 9 : 4, per: 10, cols: ['#40d8a0', '#a0f0c8'], g: gem, mat: gm, s: [0.6, 2.4] });
  ground(W, { n: 40, a: 50, cols: [...W.th.cols, ...jewel] }); colossi(W, { n: 8 }); markers(W, { every: 100 });
  // the lock beneath the towers
  const g = W.goal('crown', { from: 1500, to: 560 });
  const big = W.mat({ style: 1, scale: 70, pat: 1.4, edge: 0.3, ew: 0.3, glow: 2.6, fogK: 0.4, alt: '#b0e0ff', bodyC: '#4a6088', stain: 0.45, body: 1.5, up: 1.2, upH: 150 });
  W.one(W.geo('crown', M.decoCrown), big, 0, 0, -120, 1.5, '#4a88ff', g);
  for (const i of [-2, -1, 1, 2]) W.one(deco, big, i * 130, 0, -Math.abs(i) * 30, 3 - Math.abs(i) * 0.5, '#4a88ff', g);
  const lock = W.group(0, 50, 0, g), lm = W.mat({ style: 3, pat: 0, edge: 2, ew: 0.3, glow: 3, fogK: 0.3 });
  for (let i = 0; i < 3; i++) W.spin(W.one(W.geo('hoopS', () => K.hoop(30, 1.2, 1.5, 48, 6)), lm, 0, 0, i * 3, 1.4 - i * 0.35, '#90e0ff', lock), 0, 0, i % 2 ? 0.4 : -0.3);
  W.halo(lock, '#70c0ff', 100, 0.7); W.halo(g, '#4070ff', 400, 0.12, 0, 300, -100);
}

function shadow(W) {
  const { r, floor, len } = W;
  const G = [0, 1].map(i => W.geo('sheaf' + i, () => M.sheaf(i, W.q.lite ? 8 : 14))), nm = W.mat({ style: 6, scale: 14, pat: 0.9, edge: 0.5, ew: 0.06, glow: 1.8, alt: '#90c0ff', bodyC: '#5068a0', grow: [800, 250, 0, 0] });
  // exponential growth: denser and taller the further in
  const tree = W.geo('tree', () => M.fractal(1, W.q.lite ? 4 : 5, 60)), tm = W.mat({ style: 6, scale: 30, pat: 1.1, edge: 0.4, ew: 0.2, glow: 2.2, alt: '#a0c8ff', bodyC: '#5068a0', stain: 0.5, fogK: 0.55, up: 1, upH: 80 });
  [[-190, 0.65, 1.2], [220, 0.9, 1.4], [-260, 1.15, 1.6]].forEach(([x, f, s], i) => W.hero('fractal', tree, tm, x, floor, W.at(f), s, '#6088ff', { rad: 70, ry: i * 2, ly: 120 }));
  const N = W.n(70);
  for (let i = 0; i < N; i++) { const t = Math.sqrt(r()), z = 100 - t * (len + 500), x = W.side(W.edge + 12, 220, 1.4), h = (0.5 + t * 1.6) * r.range(0.6, 1.3); W.put(G[i % 2], nm, x, floor, z, [1.3, h, 1.3], W.pick(), { ry: r() * 3, far: 900, noRefl: i % 2 === 1 }); }
  const small = W.geo('tree2', () => M.fractal(4, 3, 16));
  for (let i = 0; i < W.n(30); i++) { const t = Math.sqrt(r()); W.put(small, nm, W.side(W.edge + 30, 220), floor, -t * (len + 400), (0.8 + t * 1.6) * r.range(0.7, 1.2), W.pick(), { ry: r() * 3 }); }
  // spines pressing down from the dome
  for (let i = 0; i < W.n(22); i++) { const t = Math.sqrt(r()); W.put(G[i % 2], nm, r.range(-220, 220), 150, -t * (len + 400), [2, r.range(0.8, 1.8) * (0.6 + t * 0.5), 2], W.pick(), { rx: Math.PI, noRefl: true }); }
  const dome = W.afar(0, -200, -300, 1), dm = new THREE.Mesh(W.geo('shell', () => new THREE.SphereGeometry(1, 40, 20)), domeMat(W.bag, W.X, { c: '#30c088', c2: '#5070d0', k: 0.45, n: 70 })); dm.scale.setScalar(1100); dm.userData.noRefl = true; dome.add(dm);
  shoals(W, { n: 4 });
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
  const M = new Many(cv.bag.own(S.build()), dataMat(cv.bag, cv.X, { style: 8, bodyC: '#8a3030', stain: 0.5, body: 1.6, scale: 30, ew: 0.12, edge: 0.6, pat: 1.2, glow: 2.5, up: 1.2 }), 4);
  M.add(mat4(0, 0, 0), rgb('#ff1424'), [0.3, 1, 0, 0]);
  const g = new THREE.Group(); g.add(M.build(cv.bag)); cv.group.add(g);
  const h = halo(cv.bag, '#ff3040', 36, 0.5); h.position.set(-4, 8, -16); g.add(h);
  // it lingers alongside long enough to be seen, then falls behind
  const s0 = c.s, rest = Math.max(100, (c.len - s0) * 0.6);
  const put = () => { const t = c.s - s0; g.position.set(x, y, -(c.s + 130 - Math.min(t, rest) / rest * 70 - Math.max(0, t - rest))); };
  put(); cv.late.push(put);
  return g;
}
