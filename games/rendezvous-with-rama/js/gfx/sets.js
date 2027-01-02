// Builders for the places inside Rama that are seen up close.
import * as THREE from './three.js';
import { W, TAU, domeZ, domeR, frame, toXYZ } from '../world.js';
import { CELL, curveY } from '../levels.js';
import { rng, clamp, smooth, lerp } from '../util.js';
import { E } from './env.js';
import { COMMON, BRDF } from './glsl.js';
import { modelMat, part, stdMat, TX } from './mat.js';
import { models } from './assets.js';
import { glow } from './fx.js';
import { V, U, Batch, mesh, put, scatter, M, S, SB, lamp, grid, groundMat, waterMat, ring, shaft } from './kit.js';
import { Decals, contacts, contact, contactFor, clutter, draw } from './dress.js';
import { clearance, beside } from '../layout.js';
import * as A from './actors.js';

const big = () => modelMat({ scale: 8 });
const works = () => modelMat({ scale: 8, works: true });

// A stage holds everything one beat needs.
export function stage() {
  return { root: new THREE.Group(), far: new THREE.Group(), tick: [], cues: {}, lamps: [], eye: V(0, 1.7, 0), look: V(0, 1.7, -10), fov: 62, shadow: 30, near: 0.1, farClip: 4000, cast: null };
}
const on = (st, f) => st.tick.push(f);

function ground(st, F, { cx = 0, cz = 0, R = 700, f = null, x0 = cx - R, x1 = cx + R, z0 = cz - R, z1 = cz + R, n = 96, ...o } = {}) {
  const h = f || ((x) => curveY(F.r, x));
  const m = mesh(grid(x0, x1, z0, z1, n, n, h, 2, cx, cz), groundMat({ fade: R, center: [cx, cz], ...o }), 0, 0, 0, st.root);
  m.castShadow = false; return m;
}

// ---------------------------------------------------------------- stairs
// The endless stair used while travelling. Built around the origin, descending toward -z.
// `set(d, slope)` scrolls it and eases the gradient.
export function stairRig(st, slope = 0.75, i0 = -20, i1 = 40) {
  const g = new THREE.Group(), tilt = new THREE.Group(); st.root.add(g); g.add(tilt);
  // textures ride with the steps; the tile divides the length of a flight
  const stone = SB('tread', { scale: 4, color: 0xd8d4cc, rough: 1.1, local: true, depth: 1.5 }), dark = SB('plain', { scale: 4, color: 0xd0d0cc, local: true, age: 0.5 }), rail = M(0x9a9ea4, 0.35, 0.6);
  const W2 = 6, run = 0.8, rise = run * slope, per = 10, len = per * run, drop = per * rise;
  const L = Math.hypot(len, drop), ang = Math.atan(slope);
  const seg = new THREE.Group(), B = new Batch();
  for (let i = 0; i < per; i++) {
    const y = -i * rise, z = -i * run - run / 2;
    B.box(stone, W2 * 2, rise * 2.4, run, 0, y - rise * 1.2, z, 0, 0, 0, 'xXZy');
    B.box(dark, W2 * 2, 0.04, 0.08, 0, y - 0.01, z - run / 2 + 0.03, 0, 0, 0, 'xXy');
  }
  for (const s of [-1, 1]) {
    B.box(stone, 0.8, 2.0, L + 0.02, s * (W2 + 0.4), -drop / 2 - 0.8, -len / 2, 0, -ang, 0, 'zZ');
    B.box(dark, 1.0, 0.4, 0.7, s * (W2 + 0.4), -drop / 2 + 0.4, -len / 2, 0, -ang); // a pier on every flight
    B.box(rail, 0.16, 0.07, L + 0.02, s * 3.1, -drop / 2 + 1.05, -len / 2, 0, -ang, 0, 'zZ');
    for (let i = 1; i < per; i += 5) { B.cyl(rail, 0.05, 1.15 - rise / 2, s * 3.1, -i * rise + 0.475 - rise / 4, -(i + 0.5) * run, 0, 0, 0, 8); B.cyl(rail, 0.1, 0.06, s * 3.1, -i * rise + 0.03, -(i + 0.5) * run, 0, 0, 0, 10); }
    // the long slots beside the stair
    B.box(M(0x18181a, 0.9), 1.2, 0.1, L + 0.05, s * 14, -drop / 2 - 1.25, -len / 2, 0, -ang);
    B.box(stone, 0.3, 0.3, L + 0.05, s * 13.2, -drop / 2 - 1.2, -len / 2, 0, -ang); B.box(stone, 0.3, 0.3, L + 0.05, s * 14.8, -drop / 2 - 1.2, -len / 2, 0, -ang);
  }
  B.build(seg);
  const segs = [];
  for (let i = i0; i < i1; i++) { const c = i === i0 ? seg : seg.clone(); c.userData.i = i; tilt.add(c); segs.push(c); }
  // the smooth face of the dome either side, scrolling with the steps
  const scroll = U(0);
  const apron = mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), groundMat({ fade: 260, map: 0, tint: [1.05, 1.05, 1.05], tex: 'plain', scale: 6, key: 'apron', depth: 0, bump: 0.3, uniforms: { uScroll: scroll }, fhead: 'uniform float uScroll;\n',
    extra: `vec2 q = vec2(vWP.x, vOP.z - uScroll); float fw = fwidth(q.y) + .01;
float seam = 1. - smoothstep(.08, .08 + fw, abs(mod(q.y, 24.) - 12.)); float seam2 = 1. - smoothstep(.08, .08 + fw, abs(mod(q.x + 12., 24.) - 12.));
float cell = hash12(floor(vec2((q.x + 12.) / 24., q.y / 24.)));
diffuseColor.rgb = vec3(.2) * uT * (.9 + .2 * cell) * (.8 + .4 * texture2D(tNoise, q / 40.).g) * (.85 + .3 * texture2D(tGrime, q / 6.).r) * (1. - .5 * max(seam, seam2) * min(1., .5 / fw));` }), 0, 0, 0, tilt);
  apron.rotation.x = -ang; apron.position.set(0, -1.3, 0); apron.castShadow = false;
  // a terrace that sweeps past: a broad pale band laid across the face, edged with kerbs
  const terr = new THREE.Group(), B3 = new Batch(), pale = S('plain', { scale: 3, color: 0xffffff });
  for (const s of [-1, 1]) {
    B3.box(pale, 500, 0.3, 12, s * 257, -1.2, 0);
    for (const e of [-6, 6]) B3.box(dark, 500, 0.7, 0.8, s * 257, -0.95, e);
    for (let i = 0; i < 6; i++) B3.box(stone, 1.2, 2.4, 1.2, s * (9 + i * 30), -0.2, 0);
  }
  B3.box(pale, W2 * 2 + 0.1, 0.5, 12, 0, -0.15, 0);
  B3.build(terr); terr.visible = false; terr.rotation.x = -ang; tilt.add(terr);
  let k = 1;
  return {
    g, terr, slope, width: W2,
    get grad() { return slope * k; },
    set(d, s = slope) { // d: metres travelled down the slope (horizontal)
      k = s / slope; tilt.scale.y = k; scroll.value = d / Math.cos(ang);
      const o = ((d % len) + len) % len;
      for (const c of segs) { const z = c.userData.i * len - o; c.position.set(0, -z * slope, -z); }
    },
    terrace(ahead) { terr.visible = ahead !== null; if (terr.visible) terr.position.set(0, -ahead * slope, -ahead); },
  };
}
export function ladderRig(st) {
  const g = new THREE.Group(); st.root.add(g);
  const stone = SB('tread', { scale: 3, color: 0xc8c8c8, local: true, depth: 2 }), dark = M(0x151517, 0.9), rung = M(0xc0c4c8, 0.35, 0.6);
  const seg = new THREE.Group(), B = new Batch(), len = 6;
  B.box(dark, 2.4, 0.1, len, 0, -0.4, -len / 2);
  for (const s of [-1, 1]) { B.box(stone, 3, 0.6, len, s * 2.7, -0.3, -len / 2, 0, 0, 0, 'zZ'); B.box(M(0x55585c, 0.5, 0.5), 0.1, 0.45, len, s * 1.2, -0.2, -len / 2, 0, 0, 0, 'zZ'); }
  for (let i = 0; i < 12; i++) B.cyl(rung, 0.03, 2.4, 0, -0.1, -i * 0.5 - 0.25, 0, 0, Math.PI / 2, 8);
  B.build(seg);
  const segs = [];
  for (let i = -10; i < 24; i++) { const c = i === -10 ? seg : seg.clone(); c.userData.i = i; g.add(c); segs.push(c); }
  const scroll = U(0);
  const apron = mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), groundMat({ fade: 260, map: 0, tint: [1.1, 1.1, 1.1], key: 'lad', depth: 0, bump: 0.3, uniforms: { uScroll: scroll }, fhead: 'uniform float uScroll;\n',
    extra: `if (abs(vOP.x) < 4.1) discard; vec2 q = vec2(vOP.x, vOP.z - uScroll); float fw = fwidth(q.y) + .01;
float seam = 1. - smoothstep(.06, .06 + fw, abs(mod(q.y, 18.) - 9.));
diffuseColor.rgb = vec3(.2) * uT * (.8 + .4 * texture2D(tNoise, q / 30.).g) * (.85 + .3 * texture2D(tGrime, q / 5.).r) * (1. - .5 * seam * min(1., .5 / fw));` }), 0, -0.02, 0, g);
  apron.castShadow = false;
  return { g, slope: 0, grad: 0, set(d) { scroll.value = d; const o = ((d % len) + len) % len; for (const c of segs) c.position.set(0, 0, -(c.userData.i * len - o)); }, terrace() {} };
}

// ---------------------------------------------------------------- camp
// Height of the dome's face `d` metres beyond the foot of a stairway.
const footH = d => (d <= 0 ? 0 : W.R - domeR(W.footZ - d));
// The last flight of a great stairway and the face of the dome it lies on.
function stairFoot(st, { z0 = 60, x0 = 0, R = 800, n = 420 } = {}) {
  const B = new Batch(), stone = SB('tread', { scale: 3, color: 0xd8d4cc, rough: 1.1, depth: 2 }), far = S('tread', { scale: 3, color: 0xd8d4cc, rough: 1.1, depth: 0 }), dark = S('worn', { scale: 4, color: 0x9a9a98 }), rail = M(0xc4c8cc, 0.3, 0.6);
  const run = 0.6;
  for (let i = 0; i < n; i++) {
    const d = i * run, y = footH(d + run) + 0.25, z = z0 + d + run / 2;
    B.box(i < 80 ? stone : far, 12, 1.6, run, x0, y - 0.8, z, 0, 0, 0, 'xXZy');
    if (i % 8 === 3) for (const s of [-1, 1]) B.cyl(rail, 0.05, 1.3, x0 + s * 3.1, y + 0.5, z, 0, 0, 0, 6);
  }
  for (let i = 0; i < n; i += 10) {
    const a = i * run, b = (i + 10) * run, ya = footH(a) + 0.4, yb = footH(b) + 0.4;
    for (const s of [-1, 1]) {
      B.rod(rail, [x0 + s * 3.1, ya + 1.1, z0 + a], [x0 + s * 3.1, yb + 1.1, z0 + b], 0.09, 6);
      B.rod(dark, [x0 + s * 6.4, ya - 0.1, z0 + a], [x0 + s * 6.4, yb - 0.1, z0 + b], 0.6, 6);
    }
  }
  B.build(st.root);
  // beyond the modelled steps a pale band carries on up the face
  const H = (x, z) => { const r = W.R - footH(z - z0); return W.R - r * Math.cos((x - x0) / W.R); };
  const dome = mesh(grid(x0 - R, x0 + R, z0, z0 + R * 1.6, 64, 64, H, 1.6, x0, z0 + 150), groundMat({ fade: R * 1.5, map: 0, tint: [1.1, 1.1, 1.1], tex: 'plain', scale: 6, center: [x0, z0], key: 'foot', rough: 3, uniforms: { uFoot: U(new THREE.Vector2(x0, z0)) }, fhead: 'uniform vec2 uFoot;\n',
    extra: `vec2 q = vWP.xz - uFoot; float fw = fwidth(q.y) + .02;
float seam = 1. - smoothstep(.1, .1 + fw, abs(mod(q.y, 24.) - 12.)), seam2 = 1. - smoothstep(.1, .1 + fw, abs(mod(q.x + 12., 24.) - 12.));
float cell = hash12(floor(vec2((q.x + 12.) / 24., q.y / 24.)));
diffuseColor.rgb *= (.9 + .2 * cell) * (1. - .45 * max(seam, seam2) * min(1., .6 / fw));
float band = 1. - smoothstep(6., 6. + fw, abs(q.x)); float stp = .8 + .2 * mix(step(.5, fract(q.y / 1.2)), .5, sat(fw));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .41, .39) * stp, band);
diffuseColor.rgb *= 1. - .8 * (1. - smoothstep(.6, .6 + fw, abs(abs(q.x) - 14.)));` }), 0, 0, 0, st.root);
  dome.castShadow = false;
  st.footH = (x, z) => (z > z0 ? H(x, z) : 0);
}

function camp(st, L, o, q) {
  const F = L.F, has = p => (o.props || []).includes(p);
  ground(st, F, { z1: 61, R: 600, seams: 16 });
  stairFoot(st, { z0: 60 });
  props(st, L);
  for (const p of L.props) if (p.lamp) st.lamps.push({ p: V(p.x, 4.6, p.z), c: [1, 0.85, 0.65], i: o.night ? 60 : 40, d: 40 });
  if (has('camp')) {
    const B2 = new Batch();
    for (const [x, z] of [[-9, -12], [10, -6], [-10, 12], [12, 14]]) B2.rod(M(0x2a2a2a, 0.9), [-4, 0.012, -18], [x, 0.012, z], 0.012, 4);
    B2.build(st.root, { shadow: false });
    for (const l of st.lamps) { const g = glow(l.c, 3, 0.6); g.position.copy(l.p); st.root.add(g); }
  }
  const can = st.root.children.find(c => c.name === 'can');
  if (can) { can.scale.setScalar(1.6); const g = glow([1, 0.7, 0.3], 1.2, 0.5); g.position.set(can.position.x, 0.3, can.position.z); st.root.add(g); st.cues.read = () => { can.visible = g.visible = false; }; }
  st.cues.zap = v => { v.burst(V(20, 1.5, 4), [0.5, 0.8, 1], 40); v.flash(0.25, [0.6, 0.8, 1]); };
  if (has('spiders')) {
    const R = rng(4), n2 = Math.round(14 * q.density) + 4;
    for (let i = 0; i < n2; i++) {
      const s = A.spider(); s.root.scale.setScalar(1.3); st.root.add(s.root);
      const climb = i % 3 === 0, cx = climb ? (i % 2 ? 1 : -1) * R.range(10, 40) : R.range(-45, -15), cz = climb ? 60 : R.range(-55, -25), ph = R() * 9, rad = R.range(5, 14);
      on(st, (dt, t, v) => {
        if (climb) { const d = ((t * 5 + ph * 20) % 110), z = 60 + d; s.root.position.set(cx, st.footH(cx, z), z); s.root.rotation.x = -Math.atan(footH(d + 1) - footH(d)); }
        else { // keep a little clear of the observer
          const a = t * 0.5 + ph; let x = cx + Math.cos(a) * rad, z = cz + Math.sin(a * 1.3) * rad; const dx = x - v.camPos.x, dz = z - v.camPos.z, d = Math.hypot(dx, dz) || 1;
          if (d < 5) { x = v.camPos.x + dx / d * 5; z = v.camPos.z + dz / d * 5; }
          s.root.position.set(x, 0, z); }
        s.update(dt, 6);
      });
    }
  }
  st.eye.set(6, 1.7, 14); st.look.set(0, 2, -10);
  if (has('camp')) { st.eye.set(1.5, 1.5, 4); st.look.set(0, 1.3, -10); }
  const R = rng(77), D = new Decals();
  if (has('camp')) {
    const hubs = [[-14, -6], [-16, 8], [15, -12], [-4, -18], [19, -3], [-21, -20], [26, -22], [3, -30], [30, -40]];
    // keep the middle of camp and the ways out of it open
    const paths = [[0, 8, 0, -8, 2.5], [0, 8, 0, 45, 3], [0, -12, 24, -48, 2.5], [-4, -14, -21, -20, 1.5], [6, 0, 20, 4, 1.5], [6, -2, 30, -40, 1.5], [-4, -10, -30, -40, 2]];
    const extra = [[0, 0, 7], [1.5, 4, 5], [3, -4, 4], [11, 8, 4.5], [-3, 6, 4], [6, 10, 3]];
    gear(st, L, q, { seed: 5, around: beside(hubs, 2.5, 6), groups: 12, paths, extra, D, R });
    gear(st, L, q, { seed: 6, around: beside([[-26, -14], [24, -30], [-8, -34], [34, 0], [-26, 16]], 1, 6), groups: 5, kinds: STORES, paths, extra, spread: 2.2, per: [1, 3], D, R });
    // small things set down within reach of the tables and bunks
    const near = clearance(L, { pad: 1.3, paths: [[0, 8, 0, -8, 1.5], [0, 8, 0, 45, 2]], extra: [[1.5, 4, 3], [0, -1, 3], [11, 8, 3.2], [6.5, -0.8, 0.6], [5.2, -3.2, 0.6], [-5.5, 0.2, 0.6], [-7, -2.3, 0.6], [2, 3, 0.6]] });
    gear(st, L, q, { seed: 11, around: beside([[8.5, -1], [-8.5, -2], [2.8, -11.5], [-6, -10], [8, 10.5], [15.5, 9], [-10.5, -3], [10.5, -9]], 0.2, 1.5), groups: 8, kinds: ['pack', 'case', 'o2', 'toolbox', 'jerrycan', 'coil'], spread: 0.7, per: [1, 3], D, R, ok: near });
    for (const [x0, z0, x1, z1] of paths) D.trail('steps', [x0, z0], [x1, z1], 2.2, R, { a: 0.5 });
    for (const p of L.props) if (p.b || p.r) D.floor('grime', p.x, p.z, (p.b ? Math.max(...p.b) * 2 : p.r * 2) + 2.5, { rot: R() * 6, a: 0.5 });
    D.floor('oil', -3.2, -17, 2.2, { rot: 1 }); D.floor('hazard', -4, -16.6, 2.4, { rot: 0.2, a: 0.8 }); D.floor('warn', -2.6, -16.4, 0.7, { rot: 0.2 });
    D.floor('roundel', 0, -6.5, 2.6, { a: 0.4 }); D.floor('scorch', 21.5, 5.5, 3, { a: 0.6 });
    for (let i = 0; i < 14; i++) D.floor(R.pick(['scuff', 'dust', 'grime']), R.range(-20, 20), R.range(-25, 20), R.range(2, 5), { rot: R() * 6, a: 0.4 });
    for (const p of L.props) if (p.k === 'generator' || p.k === 'tank') D.add(p.k === 'tank' ? 'stencil' : 'warn', [p.x + Math.sin(p.ry) * (p.k === 'tank' ? 0.61 : -0.46), p.k === 'tank' ? 0.85 : 0.6, p.z + Math.cos(p.ry) * (p.k === 'tank' ? 0.61 : -0.46)], p.k === 'tank' ? [Math.sin(p.ry), 0, Math.cos(p.ry)] : [-Math.sin(p.ry), 0, -Math.cos(p.ry)], 0.4, 0.4, { lift: 0.01, col: p.k === 'tank' ? [0.1, 0.15, 0.3] : [1, 1, 1] });
  } else {
    gear(st, L, q, { seed: 8, around: beside([[-12, 34], [12, 36], [-16, 28]], 0.5, 3), groups: 4, kinds: ['pack', 'case', 'o2', 'coil', 'crate'], D, R });
    D.trail('steps', [0, 58], [0, 10], 2.2, R, { a: 0.45 });
  }
  D.floor('mark', 0, 44, 3, { a: 0.8 }); D.floor('mark', 9, 52, 1.6, { a: 0.7, rot: 0.4 });
  for (let i = 0; i < 10; i++) D.floor(R.pick(['crack', 'dust', 'dust']), R.range(-60, 60), R.range(-80, 50), R.range(3, 8), { rot: R() * 6, a: 0.35 });
  D.build(st.root);
}

function props(st, L, o = {}) {
  const inst = [], shade = [];
  for (const p of L.props) {
    if (p.inst) inst.push({ k: p.k, x: p.x, y: p.y, z: p.z, ry: p.ry, s: p.s || 1 });
    else { put(st.root, p.k, p.x, p.y, p.z, p.ry, p.s || 1, p.hero ? { mat: big() } : {}); if (!p.hero && p.k !== 'raft' && p.k !== 'can') shade.push(contactFor(p)); }
  }
  if (inst.length) scatter(st.root, inst, { mat: big(), ...o });
  (st.shade ||= []).push(...shade.filter(Boolean));
}

const KIT = ['crate', 'case', 'jerrycan', 'coil', 'pack', 'toolbox', 'barrel', 'o2', 'bottles'];
const STORES = ['pallet', 'tarp', 'reel', 'crate', 'barrel', 'bottles'];
// Expedition gear left lying about, with the marks of boots and handling around it.
function gear(st, L, q, { seed, around, groups, kinds = KIT, paths = [], extra = [], spread = 1.4, per = [2, 4], D, R, ok = null }) {
  const free = ok || clearance(L, { paths, extra });
  const list = clutter(st.root, { seed, kinds, groups, around, per, spread, ground: (x, z) => L.ground(x, z), ok: free, density: q.clutter });
  for (const it of list) {
    (st.shade ||= []).push(contactFor(it));
    if (D && R() < 0.3) D.floor(R.pick(['grime', 'scuff', 'dust', 'grime', 'oil']), it.x + R.range(-0.5, 0.5), it.z + R.range(-0.5, 0.5), R.range(1.2, 2.6), { rot: R() * 6, a: 0.55 });
  }
  // stencils on the crates
  if (D) for (const p of [...(D.stencilled ? [] : L.props), ...list]) if (p.k === 'crate') {
    const s = p.s || 1, c = Math.cos(p.ry), n = Math.sin(p.ry);
    D.add('stencil', [p.x - n * 0.405 * s, p.y + 0.36 * s, p.z - c * 0.405 * s], [-n, 0, -c], 0.62 * s, 0.62 * s, { col: [0.15, 0.15, 0.15], lift: 0.004 });
    D.add('roundel', [p.x + 0.0, p.y + 0.8 * s, p.z], [0, 1, 0], 0.5 * s, 0.5 * s, { rot: p.ry, lift: 0.02, up: [n, 0, c] });
  }
  if (D) D.stencilled = true;
  return list;
}

// ---------------------------------------------------------------- valley
function valley(st, L, o, q) {
  const F = L.F, { D, half, run } = L.trench, z0 = 120; // the trench begins at local z = 120
  const wall = S('worn', { scale: 12, color: 0xa0a0a0, side: THREE.DoubleSide, depth: 1, bump: 0.6 });
  for (const s of [-1, 1]) { const x0 = s < 0 ? -700 : half, x1 = s < 0 ? -half : 700; ground(st, F, { x0, x1, z0: -900, z1: z0, cx: s * (half + 1), cz: 0, R: 700, n: 48, clip: { rect: [x0, x1, -5000, 5000] } }); }
  ground(st, F, { x0: -700, x1: 700, z0, z1: 700, cx: 0, cz: z0 + 1, R: 700, n: 48 });
  const inner = half - run;
  const quad = (a, b, c, d, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return mesh(g, mat, 0, 0, 0, st.root); };
  for (const s of [-1, 1]) quad([s * half, 0, z0], [s * half, 0, -3000], [s * inner, -D, -3000], [s * inner, -D, z0 - run], wall);
  quad([-half, 0, z0], [half, 0, z0], [inner, -D, z0 - run], [-inner, -D, z0 - run], wall);
  // milky crystal: light sinks in and wanders, and flaws hang at several depths beneath the face
  const crystal = stdMat({ color: 0x8a949e, roughness: 0.3, metalness: 0, side: THREE.DoubleSide }, {
    key: 'crystal', fhead: 'uniform sampler2D tIce;', uniforms: { tIce: U(TX.iceR) },
    color: `vec3 cv = normalize(vWP - cameraPosition); vec2 par = cv.xz / max(-cv.y, .25);
float n = texture2D(tNoise, vWP.xz / 9.).r; float n2 = texture2D(tNoise, vWP.xz / 1.7).b;
float deep = texture2D(tNoise, (vWP.xz + par * .6) / 5.).b * .6 + texture2D(tNoise, (vWP.xz + par * 1.8) / 13.).g * .5;
vec4 ice = texture2D(tIce, vWP.xz / 7.);
diffuseColor.rgb *= (.6 + .6 * n + .2 * n2) * (.75 + .3 * deep);
gSSS = vec3(.3, .4, .5); gThru = .15; gRim = 0.;`,
    pbr: 'roughnessFactor = .12 + ice.a * .5;',
    normal: 'normal = normalize(normal + mat3(viewMatrix) * vec3(ice.x * 2. - 1., 0., ice.y * 2. - 1.) * .5);',
    emit: `totalEmissiveRadiance += vec3(.5, .65, .8) * (.015 + .07 * n * n + .015 * deep);`,
  });
  quad([-inner, -D, z0 - run], [inner, -D, z0 - run], [inner, -D, -3000], [-inner, -D, -3000], crystal);
  const B = new Batch(); B.rod(M(0xd8a020, 0.7), [half + 3, 0.05, -4], [half, 0.05, -4], 0.03); B.rod(M(0xd8a020, 0.7), [half, 0.05, -4], [inner, -D + 0.05, -4], 0.03);
  B.cyl(M(0x888888, 0.4, 0.8), 0.08, 0.6, half + 3, 0.3, -4); B.build(st.root);
  const R = rng(13), Dc = new Decals(), free = clearance(L, { paths: [[95, 10, half, 0, 2]] });
  gear(st, L, q, { seed: 3, around: beside([[half + 6, -9], [half + 7, 8]], 0.3, 2), groups: 3, kinds: ['coil', 'pack', 'case', 'o2'], D: Dc, R, ok: (x, z, r) => x > half + 4 && free(x, z, r) });
  Dc.trail('steps', [95, 10], [half + 2, 0], 2.2, R, { a: 0.4 }); Dc.floor('mark', half + 4, 4, 1.8, { rot: Math.PI / 2, a: 0.8 });
  for (let i = 0; i < 8; i++) Dc.floor(R.pick(['crack', 'dust']), R.range(half + 5, 105), R.range(-60, 60), R.range(3, 7), { rot: R() * 6, a: 0.35 });
  Dc.build(st.root);
  st.cut = { box: [-half, half, -3000, z0] };
  st.eye.set(-4, -D + 1.7, -44); st.look.set(0, -D + 6, -400);
  st.shadow = 50; st.pool = 90;
}

// ---------------------------------------------------------------- towns
function paris(st, L) {
  ground(st, L.F, { R: 700, tex: 'worn', scale: 8, seams: 16 }); st.pool = 110;
  props(st, L);
  const R = rng(21), D = new Decals(x => curveY(W.R, x));
  for (const p of L.props) if (p.b) {
    const [hw, hd] = p.b;
    for (let i = 0; i < 3; i++) { const s = R() < 0.5 ? -1 : 1, z = p.z + R.range(-hd, hd) * 0.8; D.floor(R.pick(['grime', 'dust', 'crack']), p.x + s * (hw + 2), z, R.range(4, 9), { rot: R() * 6, a: 0.45 }); }
    if (Math.abs(p.x) < 100 && Math.abs(p.z) < 130) D.add('drip', [p.x - Math.sign(p.x) * (hw - 0.8), 14, p.z + R.range(-8, 8)], [-Math.sign(p.x), 0, 0], 14, 20, { a: 0.5, lift: 0.05 });
  }
  D.floor('glyph', 6, 20, 7, { a: 0.5 }); D.floor('glyph', -40, 40, 7, { a: 0.5 });
  D.trail('steps', [0, 100], [0, 40], 2.2, R, { a: 0.35 }); D.floor('mark', 2, 70, 1.8, { a: 0.8 });
  D.build(st.root);
  const B = new Batch(), m = M(0x1c1c1e, 0.6);
  for (const [x0, z0, x1, z1] of L.grooves) B.box(m, Math.max(0.06, Math.abs(x1 - x0)), 0.02, Math.max(0.06, Math.abs(z1 - z0)), (x0 + x1) / 2, curveY(W.R, (x0 + x1) / 2) + 0.01, (z0 + z1) / 2);
  B.build(st.root, { shadow: false });
  st.shadow = 70; st.hideTown = 'paris';
}

function london(st, L, o, q) {
  ground(st, L.F, { R: 800, cz: L.foot ? 150 : 100, ...(L.foot ? { z1: L.foot + 2 } : {}), tex: 'worn', scale: 8, seams: 16 });
  const near = [], far = [];
  for (const p of L.props) {
    if (!p.inst) { put(st.root, p.k, p.x, p.y, p.z, p.ry, 1, p.hero ? { mat: big() } : {}); continue; }
    const d = Math.hypot(p.x, p.z * 0.6);
    ((d < 200 * q.density + 60 || !models[p.k + '_lo']) ? near : far).push({ k: p.k, x: p.x, y: curveY(W.R, p.x) - 0.5, z: p.z, ry: p.ry, s: p.s || 1 });
  }
  scatter(st.root, near, { mat: big() }); scatter(st.root, far.map(f => ({ ...f, k: f.k + '_lo' })), { mat: big(), shadow: false });
  {
    const G = x => curveY(W.R, x), R = rng(31), D = new Decals(G);
    draw(st.root, L.works.map(p => ({ ...p, y: p.y + G(p.x) })), { mat: modelMat({ scale: 2 }), shadow: q.density > 0.6 });
    st.shade = L.props.filter(p => !p.inst && !p.hero).map(p => contactFor(p));
    gear(st, L, q, { seed: 4, around: beside([[-5, 2], [5, 1], ...L.props.filter(p => p.k === 'crate' || p.k === 'tent' || p.k === 'sled').map(p => [p.x, p.z])], 1, 3.5), groups: L.foot ? 9 : 4, paths: [[0, 8, 0, 340, 3]], extra: [[2.2, -1.5, 2.5], [0, -6, 4], [6, 12, 3]], D, R });
    D.floor('scorch', 0, -9, 6, { a: 0.7 }); D.floor('hazard', 0, -4, 4, { a: 0.7 }); D.floor('mark', -4, 20, 2, { a: 0.8 });
    D.trail('steps', [0, 40], [0, 0], 2.2, R, { a: 0.4 });
    for (let i = 0; i < 24; i++) D.floor(R.pick(['grime', 'crack', 'dust', 'oil']), R.range(-80, 80), R.range(-100, L.foot ? 320 : 80), R.range(3, 10), { rot: R() * 6, a: 0.4 });
    for (const z of [60, -70, 150]) D.floor('glyph', 20, z, 9, { a: 0.45 });
    D.build(st.root);
  }
  st.hideTown = 'london'; st.shadow = 60;
  // the cut doorway, laid on the curve of the wall
  const silo = st.root.children.find(c => c.name === 'silo'); silo.updateMatrixWorld(true);
  const sm = modelMat({ scale: 8, tint: 0xa8a29a, unique: true }); silo.traverse(c => { if (c.isMesh) c.material = sm; }); st.mats = [sm];
  const rc = new THREE.Raycaster(), prof = [];
  for (let i = 0; i <= 50; i++) { rc.set(V(0, i * 0.1, 0), V(0, 0, -1)); const h = rc.intersectObject(silo, true)[0]; prof.push(h ? h.point.z + 24 : 12); }
  st.wallAt = (x, y, off = 0.06) => { const Y = 1.1 + y, f = clamp(Y * 10, 0, 49.99), i = Math.floor(f), r = lerp(prof[i], prof[i + 1], f - i) + off; return V(x, Y, -24 + Math.sqrt(r * r - x * x)); };
  const P = [], I = [], rows = 16;
  for (let j = 0; j <= rows; j++) { const y = j / rows * 2.28, w = y <= 1.58 ? 0.7 : Math.sqrt(Math.max(0, 0.49 - (y - 1.58) ** 2)); P.push(...st.wallAt(-w, y, 0.1).toArray(), ...st.wallAt(w, y, 0.1).toArray()); if (j) I.push(j * 2 - 2, j * 2 - 1, j * 2, j * 2 - 1, j * 2 + 1, j * 2); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); dg.setIndex(I);
  const door = mesh(dg, lamp(0.02, 0.05, 0.1, { side: THREE.DoubleSide }), 0, 0, 0, st.root); door.castShadow = false;
  const cut = (o.props || []).includes('cut');
  door.visible = cut;
  const inner = glow([0.3, 0.6, 1], 4, 0.4); inner.position.copy(st.wallAt(0, 1.1, 0.4)); inner.visible = cut; st.root.add(inner);
  st.cues.slabfall = v => { door.visible = inner.visible = true; v.shake(0.5); v.burst(st.wallAt(0, 1, 0.4), [1, 0.6, 0.3], 30); };
  st.cues.beam = v => { v.beamOn = 1; };
  st.keyDir = V(-0.8, 0.6, 0.3).normalize();
  st.eye.set(6, 1.7, 12); st.look.set(-1, 2.4, -10);
  if (L.foot) {
    // Beta's foot, brought close for the run home
    stairFoot(st, { z0: L.foot, x0: 0, R: 800, n: 300 });
    for (const p of L.props) if (p.beacon) { const g = glow([1, 0.6, 0.2], 2.2, 0.8); g.position.set(p.x, 1.1, p.z); st.root.add(g); on(st, (dt, t) => { g.material.uniforms.uK.value = 0.5 + 0.5 * Math.max(0, Math.sin(t * 4 - p.z * 0.05)); }); }
    const g = glow([1, 0.85, 0.65], 3, 0.7); g.position.set(-10, 4.6, 318); st.root.add(g);
    const hub = glow([0.9, 0.95, 1], 500, 0); hub.position.set(0, 8000, L.foot + W.footZ - 100); st.far.add(hub);
    st.cues.beam = v => { v.beamOn = 1; hub.material.uniforms.uK.value = 2; };
    // biots streaming the other way, toward the Sea
    const R = rng(12), kinds = ['crab', 'spider', 'dozer', 'crab', 'spider', 'crane'];
    kinds.forEach((k, i) => {
      for (let j = 0; j < (k === 'crane' || k === 'dozer' ? 1 : 3); j++) {
        const c = k === 'crab' ? A.crab() : k === 'spider' ? A.spider() : A.walker(k), x = (i % 2 ? 1 : -1) * R.range(k === 'crane' ? 120 : 28, k === 'crane' ? 160 : 60), z0 = R.range(80, 420), sp = k === 'spider' ? 8 : 4;
        c.root.scale.setScalar(k === 'crab' ? 1.6 : k === 'spider' ? 1.5 : 1.3); st.root.add(c.root);
        on(st, (dt, t) => { const z = 420 - ((420 - z0 + t * sp) % 400); c.root.position.set(x, curveY(W.R, x), z); c.update(dt, k === 'crab' || k === 'spider' ? sp : 1.5); });
      }
    });
  }
}

// ---------------------------------------------------------------- shore
function cliff(st, F, { z = 0, top = 0, bottom = -50, color = 0x9a9a9a, tex = 'worn', R = 1500, scale = 9, mat = null }) {
  const g = grid(-R, R, bottom - 5, top, 96, 12, () => 0, 2, 0, (top + bottom) / 2);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getZ(i); P.setXYZ(i, x, y + curveY(F.r, x), z); }
  g.computeVertexNormals();
  const m = mesh(g, mat || S(tex, { scale, color, side: THREE.DoubleSide, macro: 0.35, depth: 1.2, bump: 0.7 }), 0, 0, 0, st.root); m.castShadow = false; return m;
}
function shore(st, L, o, q) {
  const F = L.F, frozen = !o.sea;
  ground(st, F, { z0: 0, z1: 700, cz: 20, R: 700, seams: 16, clip: { rect: [-5000, 5000, 0, 5000] } }); st.pool = 70;
  cliff(st, F, {});
  { // courses and piers break up the face, clear of the stair
    const B = new Batch(), band = S('worn', { scale: 6, color: 0x8a8a8a, depth: 0 });
    for (let x = -700; x <= 700; x += 50) {
      if (x > -160 && x < -30) continue;
      const c = curveY(F.r, x), tilt = Math.asin(x / F.r);
      B.box(band, 3, 50, 1.6, x, -25.5 + c, -0.6, 0, 0, tilt);
      if (x !== -200) for (const y of [-16, -33]) B.box(band, 50.2, 0.8, 0.8, x + 25, y + curveY(F.r, x + 25), -0.3, 0, 0, tilt);
    }
    B.build(st.root, { shadow: false });
  }
  if (frozen) {
    const ice = mesh(grid(-700, 700, -700, 0, 64, 48, x => -50 + curveY(F.r, x), 2, -60, -20), groundMat({ tex: 'ice', scale: 8, map: 0, tint: [0.48, 0.6, 0.72], fade: 650, center: [-60, -20], key: 'ice' }), 0, 0, 0, st.root); ice.castShadow = false;
  } else {
    const w = mesh(grid(-800, 800, -800, 0, 64, 48, x => -50 + curveY(F.r, x), 2, -60, -10), waterMat({ fade: 750 }), 0, 0, 0, st.root); w.material.uniforms.uC.value.set(-60, 0);
  }
  // stair cut into the face
  const B = new Batch(), stone = SB('tread', { scale: 4, color: 0xc0c0c0, depth: 1.5 });
  const n = 125, sx = L.stairX;
  for (let i = 0; i < n; i++) B.box(stone, 0.6, 1.2, 1.6, sx - 15 - i * 0.6, -50 + i * 0.4 - 0.6 + (L.ledge ? 1 : 0), -0.8, 0, 0, 0, 'XZy');
  if (L.ledge) {
    const l = L.ledge; B.box(stone, l.x1 - l.x0 + 2, 3, 6.5, (l.x0 + l.x1) / 2, l.y - 1.5, -3.2, 0, 0, 0, 'Zy');
    for (let x = l.x0; x <= l.x1; x += 7) B.box(stone, 1.2, 2.5, 1, x, l.y - 4, -5.5, 0, 0, 0, 'Y'); // corbels
  }
  B.build(st.root);
  props(st, L);
  const R = rng(41), D = new Decals();
  if (L.ledge) {
    const y = L.ledge.y;
    gear(st, L, q, { seed: 2, around: beside([[-72.5, -1.6], [-57, -1.3], [-42.5, -1.5], [-49, -1.3]], 0.2, 1.2), groups: 5, kinds: ['barrel', 'case', 'coil', 'jerrycan', 'pack', 'crate'], spread: 0.8, per: [1, 3], D: null, R, ok: (x, z, r) => z - r * 0.6 > -2.6 && z < -1.1 && x > -75 && x < -41 && Math.hypot(x + 60, z + 1.6) > 1.5 });
    for (let i = 0; i < 8; i++) D.floor(R.pick(['grime', 'scuff', 'oil', 'crack']), R.range(-73, -42), R.range(-5, -1.5), R.range(1.2, 2.5), { y, rot: R() * 6, a: 0.45 });
    for (const x of [-66, -60, -54]) D.floor('hazard', x, -5.9, 2.4, { y, a: 0.45 });
    st.groundY = y;
  } else if (o.at === 'ice') {
    st.groundY = -50; st.groundCol = [0.4, 0.5, 0.6];
    for (let i = 0; i < 16; i++) D.floor(R.pick(['crack', 'crack', 'dust']), R.range(-100, -20), R.range(-70, -6), R.range(3, 9), { y: -50, rot: R() * 6, a: 0.35, col: [0.6, 0.8, 1] });
    D.trail('steps', [-60, -8], [-50, -30], 2.2, R, { y: -50, a: 0.3 });
    clutter(st.root, { seed: 7, kinds: ['floe'], groups: 30, per: [1, 3], spread: 5, scale: [0.05, 0.3], around: R => [R.range(-200, 60), R() < 0.6 ? R.range(-14, -3) : R.range(-200, -85)], ground: () => -50.1, ok: (x, z, r) => Math.abs(x + 58) > 14 || z < -85, density: q.clutter });
    gear(st, L, q, { seed: 3, around: beside([[-66, -6], [-53, -6]], 0.3, 1.5), groups: 2, kinds: ['case', 'pack', 'coil'], R, ok: (x, z) => z < -4 && z > -9 });
  } else {
    D.trail('steps', [0, 220], [0, 150], 2.2, R, { a: 0.35 }); D.trail('steps', [0, 60], [0, 6], 2.2, R, { a: 0.35 });
    for (const z of [200, 120, 40, 10]) D.floor('mark', 3, z, 2, { a: 0.8 });
    for (let i = 0; i < 20; i++) D.floor(R.pick(['crack', 'dust']), R.range(-100, 100), R.range(8, 250), R.range(3, 9), { rot: R() * 6, a: 0.35 });
  }
  for (let i = 0; i < 14; i++) D.add('drip', [R.range(-160, 100), -12 - R() * 10, -0.02], [0, 0, -1], R.range(8, 16), R.range(16, 26), { a: 0.5, lift: 0.05 });
  D.build(st.root);
  st.cues.beamny = v => { v.spotOn = { p: toXYZ(0, 8000, W.ny.z), r: 2500 }; v.glint = 3; };
  st.cues.chip = v => v.burst(V(-50, -49.9, -30), [0.8, 0.9, 1], 30);
  st.shadow = 40;
}

// ---------------------------------------------------------------- New York
function newyork(st, L, o, q) {
  const F = L.F, hw = W.ny.len / 2, hd = W.ny.wid / 2;
  const cz = L.spawn[2];
  // island: rings from the rim inward
  const P = [], idx = [], N = 256, rings = [[-0.5, -20], [0, 20], [10, 20], [50, 0], [150, 0], [400, 0], [800, 0], [1200, 0], [1500, 0]];
  for (const [e, y] of rings) for (let i = 0; i <= N; i++) {
    const t = i / N * TAU, x = Math.cos(t) * Math.max(0, hw - e), z = Math.sin(t) * Math.max(0, hd - e);
    P.push(x, y + curveY(F.r, x), z);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  const isl = mesh(g, S('worn', { scale: 10, color: 0xb0b0b4, side: THREE.DoubleSide, key: 'ny', depth: 1, bump: 0.8, extra: {
    color: `vec2 c = vec2(gP.x, gP.z); float r = length(c), a = atan(c.y, c.x);
float arc = smoothstep(.6, .2, abs(mod(r, 105.) - 52.)) * step(200., r) * step(r, 1400.);
float spk = smoothstep(.5, .15, abs(mod(a * r, 180.) - 90.)) * step(200., r) * step(r, 1400.);
float pad = smoothstep(60., 58., length(c - vec2(90., 900.)));
float pr = smoothstep(1., .5, abs(length(c - vec2(90., 900.)) - 50.));
diffuseColor.rgb *= (1. - .55 * max(arc, spk)) * (1. + .5 * pad) * (1. - .6 * pr);
sRough = mix(sRough, .3, pad * .7);
// the sea has stained the foot of the wall
float tide = (1. - smoothstep(-15., -6. + 3. * texture2D(tNoise, c / 40.).g, vWP.y)) * (1. - abs(N0.y));
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.45, .6, .4), tide * .8); sRough = mix(sRough, .25, tide);`,
  } }), 0, 0, 0, st.root);
  isl.castShadow = false;
  const near = [], mid = [], lim = 350 + 500 * q.density;
  for (const it of L.layout) {
    const d = Math.hypot(it.lx, it.lz - cz); if (d > 2600) continue;
    (d < lim ? near : mid).push({ k: d < lim ? it.k : it.k + '_lo', x: it.lx, y: curveY(F.r, it.lx) - 1, z: it.lz, ry: it.ry + Math.PI, s: it.s });
  }
  for (const p of L.props) if (p.inst) near.push({ k: p.k, x: p.x, y: p.y, z: p.z, ry: p.ry, s: p.s }); else put(st.root, p.k, p.x, p.y, p.z, p.ry);
  const heavy = p => p.k === 'ny5' || p.k === 'ny7' || p.k === 'pump' || p.k === 'ny4';
  scatter(st.root, near.filter(heavy), { mat: works() }); scatter(st.root, near.filter(p => !heavy(p)), { mat: big() }); scatter(st.root, mid, { mat: big(), shadow: false });
  st.hideNY = true;
  if (!o.at) {
    const G = (x, z) => L.ground(x, z) + curveY(F.r, x), R = rng(51), D = new Decals(G);
    draw(st.root, L.works.map(p => ({ ...p, y: p.y + curveY(F.r, p.x) })), { mat: modelMat({ scale: 2 }), shadow: q.density > 0.6 });
    for (let i = 0; i < 90; i++) D.floor(R.pick(['grime', 'grime', 'crack', 'oil', 'dust']), R.range(-40, 40), R.range(570, 1435), R.range(3, 10), { rot: R() * 6, a: 0.45 });
    for (let z = 1400; z > 600; z -= 105) D.floor('glyph', 0, z - 40, 10, { a: 0.5 });
    D.floor('glyph', 90, 900, 60, { a: 0.35, seg: 8 });
    for (const z of [1410, 1300, 1180, 1000]) D.floor('mark', 4, z, 2, { a: 0.8 });
    D.trail('steps', [0, 1420], [0, 1340], 2.2, R, { a: 0.35 });
    D.build(st.root);
  }
  if (o.at === 'landing') {
    const B = new Batch(), stone = SB('tread', { scale: 4, color: 0xc8c8c8, depth: 1.5 });
    for (let x = -42; x < 20; x += 0.5) { const y = clamp(-15 + (x + 40) * 0.6, -14, 20); B.box(stone, 0.5, 2, 5, x + 0.25, y - 1, 1502, 0, 0, 0, 'Xzy'); }
    B.box(stone, 10, 1, 6, 23, 19.5, 1501, 0, 0, 0, 'z');
    B.build(st.root);
    st.keyDir = V(-0.75, 0.6, 0.45).normalize();
  }
  const w = mesh(grid(-900, 900, cz - 900, cz + 900, 48, 48, x => -15 + curveY(F.r, x), 2, 0, cz), waterMat({ fade: 850 }), 0, 0, 0, st.root);
  w.material.uniforms.uC.value.set(0, cz);
  st.shadow = 90; st.farClip = 6000;
}

// ---------------------------------------------------------------- south
// Each square of the chequerboard: [surface, tile, options].
const CELLS = {
  flat: ['plain', 4, { color: 0xf0f0f0 }],
  grey: ['plain', 6, { color: 0xffffff, rough: 0.25, depth: 0.15, bump: 0.1, age: 0.5, extra: { color: 'diffuseColor.rgb = vec3(.32) * (.95 + .1 * alb.r * 4.6);' } }],
  quartz: ['sand', 3, { color: 0xfff0dc, depth: 1.5, extra: { color: 'float spk = step(.985, hash12(floor(gP.xz * 30.))); diffuseColor.rgb = vec3(.42, .38, .32) * alb * 3.6 + spk * 1.5;' } }],
  pipes: ['plate', 3, { color: 0x8a8a8a, metal: 0.5 }],
  wire: ['weave', 2.6, { metal: 0.8, bump: 0.8, extra: { color: 'diffuseColor.rgb *= .9; sRough = max(sRough, .35);', pbr: 'metalnessFactor = .8 * smoothstep(.1, .4, sH);' } }],
  tiles: ['hex', 7.5, { bump: 0.8, age: 0.4, extra: { color: 'diffuseColor.rgb = mix(vec3(luma(diffuseColor.rgb)), diffuseColor.rgb, .85) * .7;' } }],
  sponge: ['sponge', 3, { color: 0xd8c8a0 }],
  furrows: ['furrow', 5, { color: 0xd0c0b8, depth: 0.7, bump: 0.8, extra: { color: 'diffuseColor.rgb *= 2.2;' } }],
  swirl: ['plain', 6, { depth: 0, bump: 0.05, age: 0.3, sss: [0.2, 0.3, 0.5, 0.2], extra: { color: `vec3 sv = -toEye; vec2 par = sv.xz / max(-sv.y, .3);
vec2 c = (vWP.xz + par * .5) / 26.; float n = textureLod(tNoise, c + textureLod(tNoise, c * .7, 3.5).rg, 2.5).r; float n2 = textureLod(tNoise, (vWP.xz + par * 1.5) / 18. + n, 3.5).r;
vec3 col = .5 + .5 * cos(n * 12. + n2 * 2. + vec3(0., 1.5, 3.)); diffuseColor.rgb = mix(vec3(.05, .1, .2), col * .4, .6); sRough = .08;` } }],
  black: ['plain', 4, { depth: 0, bump: 0, age: 0, extra: { color: 'diffuseColor.rgb = vec3(0.); sRough = 1.;', light: 'reflectedLight.directSpecular *= 0.; reflectedLight.indirectSpecular *= 0.; reflectedLight.indirectDiffuse *= 0.;' } }],
  cage: ['worn', 6, { color: 0xa8b0a8 }],
};
function cellMat(k, x, z) {
  const [tex, scale, o] = CELLS[k] || CELLS.flat;
  return S(tex, { scale, key: 'cell' + k, clip: { rect: [x - 21, x + 21, z - 21, z + 21] }, ...o });
}
function pit(st, p, color = 0xc8c8c8) {
  const g = new THREE.CylinderGeometry(p.r, p.r, p.d, 96, 8, true); g.translate(p.x, -p.d / 2, p.z);
  const D = p.d.toFixed(1);
  const wall = mesh(g, S(p.r > 50 ? 'rock' : 'tread', { scale: p.r > 50 ? 40 : 6, color: p.r > 50 ? color : 0x8a8a8a, side: THREE.BackSide, key: 'pit' + D, bump: 0.7, extra: {
    color: `float deep = clamp(-vWP.y / ${D}, 0., 1.); float course = smoothstep(.0, ${(p.r > 50 ? 0.08 : 0.03).toFixed(2)}, abs(fract(gP.y / ${(p.d / 12).toFixed(1)}) - .5)); diffuseColor.rgb *= mix(1.5, .7, deep) * (.7 + .3 * course);`,
    emit: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.5, .55, .6) * mix(.9, .5, deep) * (.6 + .6 * sH);' } }), 0, 0, 0, st.root); wall.castShadow = false; wall.receiveShadow = false;
  const B = new Batch(), stone = S('worn', { scale: 6, color: 0x999999 });
  if (p.r > 50) {
    // three spiral ramps cut into the wall
    const ramp = S('plain', { scale: 12, color: 0xffffff, key: 'ramp', extra: { color: 'diffuseColor.rgb *= 1.3;', emit: 'totalEmissiveRadiance += diffuseColor.rgb * .18;' } });
    for (let k = 0; k < 3; k++) for (let i = 0; i < 160; i++) {
      const a = k * TAU / 3 + i * 0.04, y = -4 - i * 3.1, r = p.r - 8;
      B.box(ramp, 16, 3, 11, p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r, -a, 0.3);
    }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; B.ball(M(0x000000, 1), 18, p.x + Math.cos(a) * (p.r - 2), -p.d + 10, p.z + Math.sin(a) * (p.r - 2), 1, 1, 1); }
    const w = mesh(new THREE.CircleGeometry(p.r, 64).rotateX(-Math.PI / 2), stdMat({ color: 0x2a3a2c, roughness: 0.25, metalness: 0.3 }, { key: 'pitw', color: 'float pw = texture2D(tNoise, vWP.xz / 160. + uTime * .004).g;', emit: 'totalEmissiveRadiance += vec3(.03, .05, .035) * (.5 + pw);' }), p.x, -p.d + 2, p.z, st.root); w.castShadow = false;
  } else {
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3; B.box(M(0x000000, 1), 6, 6, 2, p.x + Math.cos(a) * (p.r - 0.5), -p.d + 3, p.z + Math.sin(a) * (p.r - 0.5), -a + Math.PI / 2); }
    B.cyl(stone, p.r, 1, p.x, -p.d, p.z, 0, 0, 0, 32);
  }
  B.build(st.root, { shadow: false });
  st.cut = { circle: [p.x, p.z, p.r] };
}

function south(st, L, o, q) {
  const F = L.F, R = rng(9), has = p => (o.props || []).includes(p);
  if (L.site === 'edge') {
    ground(st, F, { z0: -700, z1: 0, cz: -10, R: 700, clip: { rect: [-5000, 5000, -5000, 0] } });
    // "that hard, mirror surface": dark polished plating
    cliff(st, F, { bottom: -500, mat: S('slab', { scale: 20, side: THREE.DoubleSide, bump: 0.6, depth: 3, metal: 0.3, key: 'scliff', extra: { color: `
vec2 q = gP.xy, fw = fwidth(q) + 1e-3; vec2 cell = floor(q / vec2(12., 5.));
vec2 e = abs(fract(q / vec2(12., 5.) - .5) - .5) * vec2(12., 5.);
float seam = (1. - smoothstep(.04, .04 + fw.x, min(e.x, e.y))) * min(1., .3 / fw.x);
float streak = texture2D(tNoise, q / vec2(30., 400.)).g, big = texture2D(tNoise, q / 300.).r;
diffuseColor.rgb = vec3(.13, .135, .15) * (.92 + .16 * hash12(cell)) * (.85 + .3 * streak) * (.8 + .4 * big) * (.8 + alb.r) * (1. - .6 * seam);
sRough = .2 + .25 * streak + .1 * hash12(cell + 7.) + (sRough - .35) * .5;`, emit: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(.5, .56, .65) * .5;' } }) });
    // courses and buttresses give the drop its scale
    const B = new Batch(), band = S('plain', { scale: 4, color: 0x6c6f78, rough: 0.6 });
    for (let x = -600; x <= 600; x += 60) {
      const c = curveY(F.r, x), tilt = Math.asin(x / F.r);
      for (let y = -25; y > -500; y -= 25) B.box(band, 60.2, y % 100 ? 0.6 : 2, y % 100 ? 0.8 : 1.4, x, y + c, 0.3, 0, 0, tilt);
      if (x < 600) B.box(band, 2.4, 500, 2.2, x + 30, -250 + curveY(F.r, x + 30), 0.8, 0, 0, tilt);
    }
    B.build(st.root, { shadow: false });
    const w = mesh(grid(-1500, 1500, 0, 1500, 48, 32, x => -500 + curveY(F.r, x), 2, 0, 50), waterMat({ fade: 1400 }), 0, 0, 0, st.root);
    w.material.uniforms.uC.value.set(0, 50);
    props(st, L);
    const r = st.root.children.find(c => c.name === 'raft'); r.scale.setScalar(5);
    const g = glow([1, 0.75, 0.4], 90, 1.2); g.position.set(0, -488, 560); st.root.add(g);
    const halo = ring(40, 5, [1, 0.8, 0.5], 1.2); halo.position.set(0, -498, 560); st.root.add(halo);
    on(st, (dt, t) => { g.material.uniforms.uK.value = 1 + 0.5 * Math.sin(t * 4); });
    const hanky = mesh(new THREE.PlaneGeometry(0.4, 0.4), M(0xffffff, 0.8, 0, 0.3, { side: THREE.DoubleSide }), 6, 1.5, -2, st.root); hanky.visible = false; let ht = -1;
    st.cues.toss = () => { ht = 0; hanky.visible = true; };
    on(st, (dt, t) => { if (ht < 0) return; ht += dt; hanky.position.set(6 - ht * 0.6, 1.5 - ht * 6, 2 + ht); hanky.rotation.set(t * 2, t, t * 1.3); });
    const D = new Decals(x => curveY(F.r, x));
    for (let i = 0; i < 14; i++) D.floor(R.pick(['crack', 'dust']), R.range(-50, 50), R.range(-70, -6), R.range(3, 8), { rot: R() * 6, a: 0.35 });
    D.build(st.root);
    st.farClip = 5000; return;
  }
  const cz = L.site === 'crash' ? -60 : L.site === 'fields' ? -50 : 0;
  if (L.site === 'farm') {
    ground(st, F, { R: 600, tex: 'soil', scale: 3.5, depth: 1, bump: 0.7, map: 0, tint: [5, 4.7, 4.5], key: 'farm', extra: `float row = smoothstep(.0, .1, abs(fract(gP.x / 6.) - .5)); diffuseColor.rgb *= .5 + .5 * row; sRough = mix(.95, .6, row);` });
    st.groundCol = [0.35, 0.25, 0.18];
  } else ground(st, F, { R: 700, cz, hole: L.pit ? [L.pit.x, L.pit.z, L.pit.r] : null, map: L.cells ? 0.3 : 0.8 });
  if (L.pit) pit(st, L.pit);

  if (L.wreck) {
    const wr = new THREE.Group(); st.root.add(wr); wr.position.set(L.wreck[0] - 0.5, 0.5, L.wreck[2] - 1.5);
    A.skybike('jimmy', { broken: true, pilot: false }).then(c => { wr.add(c.root); c.root.rotation.set(0.12, 1.3, 0.1); c.root.scale.setScalar(0.8); });
    if (has('crabwalk')) wr.visible = false;
  }
  if (L.crabPath) {
    const c = st.crab = A.crab(); c.root.scale.setScalar(1.15); st.root.add(c.root);
    const load = new THREE.Group(); load.position.set(0, 0.75, 0.1); c.body.add(load); st.load = load;
    const B = new Batch();
    for (let i = 0; i < 9; i++) B.rod(M(0x222222, 0.5), [R.range(-0.5, 0.5), R.range(0, 0.3), R.range(-0.6, 0.6)], [R.range(-0.6, 0.6), R.range(0, 0.4), R.range(-0.8, 0.8)], 0.02, 4);
    for (let i = 0; i < 5; i++) B.box(M(0xaabbcc, 0.2, 0.5, 0, { side: THREE.DoubleSide }), 0.5, 0.01, 0.4, R.range(-0.3, 0.3), 0.1 + i * 0.05, R.range(-0.4, 0.4), R() * 3, R() - 0.5);
    B.build(load);
    const kit = new THREE.Group(); load.add(kit); const B2 = new Batch(); B2.cyl(M(0xc0c0c0, 0.3, 1), 0.06, 0.25, 0.3, 0.3, 0.3); B2.box(M(0xd8641e), 0.3, 0.15, 0.2, -0.2, 0.3, 0.4); B2.build(kit);
    if (has('crab')) { // scraps gather on its back
      load.scale.setScalar(0.01); on(st, (dt, t, v) => load.scale.setScalar(Math.max(0.01, v.g.progress)));
    }
    if (L.wreck) { // the gouge Dragonfly left coming down
      const R3 = rng(5), D = new Decals(), [wx, , wz] = L.wreck;
      for (let i = 0; i < 6; i++) D.floor('gouge', wx - 3 - i * 4, wz + 1 + i * 1.6, 5, { h: 7, rot: Math.atan2(4, -1.6) + Math.PI, a: 0.8 - i * 0.1 });
      D.floor('scorch', wx, wz, 7, { a: 0.6 }); D.floor('crack', wx + 1, wz, 8, { a: 0.6 });
      for (let i = 0; i < 8; i++) D.floor(R3.pick(['scuff', 'dust', 'grime']), wx + R3.range(-10, 5), wz + R3.range(-5, 6), R3.range(1.5, 4), { rot: R3() * 6, a: 0.5 });
      D.build(st.root);
      clutter(st.root, { seed: 5, kinds: ['shard'], groups: 16, per: [2, 5], spread: 1.5, scale: [0.4, 1.6], around: R => { const t = R() * 5; return [wx - t * 4 + R.range(-3, 4), wz + t * 1.6 + R.range(-3, 3)]; }, density: q.clutter, shadow: false });
      st.keyDir = V(-0.5, 0.75, 0.4).normalize();
    }
    st.cues.grab = () => { kit.visible = false; };
    let drop = -1;
    st.cues.dump = () => { drop = 0; st.root.attach(load); };
    on(st, dt => { if (drop < 0) return; drop += dt; load.position.y -= dt * (2 + drop * 6); load.position.z -= dt * 2.5; load.rotation.x += dt; if (drop > 12) load.visible = false; });
    if (L.pit) {
      const d = A.walker('dozer'); d.root.visible = false; st.root.add(d.root); let ph = -1;
      const sh = mesh(new THREE.CircleGeometry(40, 24).rotateX(-Math.PI / 2), lamp(0.05, 0.12, 0.1, { transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending }), 0, -L.pit.d + 3, L.pit.z, st.root); sh.visible = false;
      st.cues.phantom = () => { ph = 0; d.root.visible = sh.visible = true; };
      on(st, dt => { if (ph < 0) return; ph += dt; const a = 1.2 + ph * 0.01; d.root.position.set(L.pit.x + Math.cos(a) * (L.pit.r - 6), -L.pit.d + 20 + ph * 2, L.pit.z + Math.sin(a) * (L.pit.r - 6)); d.root.scale.setScalar(3); d.update(dt); sh.position.x = Math.sin(ph * 0.5) * 100; });
    }
  }
  if (L.cells) {
    const cry = [], cols = [], B = new Batch(), wire = M(0x8a8f94, 0.4, 0.8), kerb = SB('tread', { scale: 3, color: 0xffffff, depth: 1.5, age: 0.5 });
    for (const k in L.cells) {
      const [i, j] = k.split(',').map(Number), x = i * CELL, z = -j * CELL, kind = L.cells[k], y = curveY(F.r, x);
      const lift = kind === 'furrows' ? 0.2 : 0.07;
      const g = grid(x - 21, x + 21, z - 21, z + 21, kind === 'furrows' ? 84 : 4, 4, (a) => curveY(F.r, a) + lift + (kind === 'furrows' ? Math.abs(((a / 2.5) % 1 + 1) % 1 - 0.5) * 0.5 : 0));
      const m = mesh(g, cellMat(kind, x, z), 0, 0, 0, st.root); m.castShadow = false;
      // a kerb frames each square
      for (const s of [-1, 1]) { B.box(kerb, 42.8, 0.5, 0.4, x, y + lift - 0.2, z + s * 21.2, 0, 0, Math.asin(x / F.r), 'y'); B.box(kerb, 0.4, 0.5, 42, x + s * 21.2, curveY(F.r, x + s * 21.2) + lift - 0.2, z, 0, 0, 0, 'y'); }
      if (kind === 'quartz') for (let n = 0; n < 40 * q.density + 10; n++) cry.push({ k: 'crystals', x: x + R.range(-19, 19), y, z: z + R.range(-19, 19), ry: R() * 6, s: R.range(0.3, 1.1) });
      if (kind === 'pipes') for (let a = -19; a <= 19; a += 1.9) for (let b = -19; b <= 19; b += 1.9) { if (q.density < 0.6 && R() < 0.4) continue; cols.push({ k: 'column', x: x + a + R.range(-0.3, 0.3), y, z: z + b + R.range(-0.3, 0.3), s: R.range(0.6, 1.3), sy: R.range(0.3, 1.4) }); }
      if (kind === 'cage') {
        for (let a = -20; a <= 20; a += 5) for (const [px, pz] of [[a, -20], [a, 20], [-20, a], [20, a]]) B.cyl(wire, 0.08, 12, x + px, y + 6, z + pz, 0, 0, 0, 5);
        for (let h = 1; h <= 12; h += 1) for (const s of [-20, 20]) { B.box(wire, 40, 0.03, 0.03, x, y + h, z + s); B.box(wire, 0.03, 0.03, 40, x + s, y + h, z); }
        for (let a = -20; a <= 20; a += 2) { B.box(wire, 40, 0.03, 0.03, x, y + 12, z + a); B.box(wire, 0.03, 0.03, 40, x + a, y + 12, z); }
      }
    }
    scatter(st.root, cry); scatter(st.root, cols); B.build(st.root);
    st.shadow = 50;
  }
  if (L.fences) {
    const B = new Batch(), wire = M(0x9a9fa4, 0.4, 0.8);
    for (const f of L.fences) {
      const n = Math.round(f * 2 / 5);
      for (let i = 0; i <= n; i++) { const a = -f + i * f * 2 / n; for (const [x, z] of [[a, -f], [a, f], [-f, a], [f, a]]) B.cyl(wire, 0.06, 1.8, x, 0.9, z, 0, 0, 0, 6); }
      for (let h = 0; h < 6; h++) for (const s of [-f, f]) { B.box(wire, f * 2, 0.02, 0.02, 0, 0.3 + h * 0.28, s); B.box(wire, 0.02, 0.02, f * 2, s, 0.3 + h * 0.28, 0); }
    }
    B.build(st.root);
  }
  if (L.lattice) {
    const B = new Batch(), rod = M(0x8c8a84, 0.5, 0.6), { x, z, h } = L.lattice;
    const step = q.density < 0.6 ? 1.6 : 0.8;
    for (let a = -h; a <= h + 0.01; a += step) for (let b = 0; b <= 3.2; b += 0.8) {
      B.box(rod, h * 2, 0.025, 0.025, x, b, z + a); B.box(rod, 0.025, 0.025, h * 2, x + a, b, z);
    }
    for (let a = -h; a <= h + 0.01; a += step) for (let b = -h; b <= h + 0.01; b += step) B.box(rod, 0.025, 3.2, 0.025, x + a, 1.6, z + b);
    for (let i = -70; i < 70; i += 12) for (let j = -70; j < 70; j += 30) {
      if (Math.abs(i - x) < 18 && Math.abs(j - z) < 30) continue;
      for (let k = 0; k <= 20; k += 5) B.cyl(rod, 0.04, 3, i, 1.5, j + k, 0, 0, 0, 5);
      for (let k = 1; k <= 3; k++) B.box(rod, 0.02, 0.02, 20, i, k * 0.9, j + 10);
    }
    B.build(st.root);
    const fl = st.flower = put(st.root, 'flower', x, 0, z + h - 3, 0, 1.1);
    const g = glow([0.4, 0.6, 1], 1.5, 0.25); g.position.set(x, 1.6, z + h - 3); st.root.add(g);
    let wth = -1;
    st.cues.wither = () => { wth = 0; part(fl, 'bloom').visible = false; g.visible = false; };
    on(st, (dt, t) => { fl.rotation.z = Math.sin(t) * 0.02; if (wth >= 0) { wth += dt; fl.scale.y = Math.max(0.01, 1.1 - wth * 0.3); fl.rotation.y += dt * 2; } });
    // clods turned up by the ploughing
    clutter(st.root, { seed: 17, kinds: ['pebble'], groups: 90, per: [2, 5], spread: 1.2, scale: [0.25, 0.9], around: R => [R.range(-75, 45), R.range(-50, 75)], ground: x => curveY(F.r, x), density: q.clutter, shadow: false, sink: 0.02 });
  }
  if (!L.cells && L.site !== 'farm') {
    const G = x => curveY(F.r, x), D = new Decals(G), b = L.bounds;
    for (let i = 0; i < 26; i++) {
      const x = R.range(b.x0, b.x1), z = R.range(b.z0, b.z1);
      if (L.pit && Math.hypot(x - L.pit.x, z - L.pit.z) < L.pit.r + 6) continue;
      D.floor(R.pick(['crack', 'dust', 'grime']), x, z, R.range(3, 9), { rot: R() * 6, a: 0.35 });
    }
    if (L.crabPath && L.crabPath[1][1] < -10) D.trail('scuff', L.crabPath[0], L.crabPath[1], 3, R, { a: 0.5 });
    if (L.site === 'pen') for (let i = 0; i < 3; i++) { const a = i * TAU / 3; D.floor('glyph', Math.cos(a) * 24, Math.sin(a) * 24, 10, { rot: a, a: 0.5 }); }
    D.build(st.root);
  }
}

// ---------------------------------------------------------------- temple
function temple(st, L, o, q) {
  const floor = mesh(new THREE.PlaneGeometry(60, 200).rotateX(-Math.PI / 2).translate(0, 0, -60), S('slab', { scale: 7.2, color: 0x55585e, rough: 0.8, metal: 0.2 }), 0, 0, 0, st.root); floor.castShadow = false;
  const glass = new THREE.ShaderMaterial({
    uniforms: { uTime: E.uTime, tNoise: E.tNoise, tWear: E.tWear }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; varying vec3 vN; varying vec3 vO; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vO = position; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: COMMON + BRDF + `uniform float uTime; uniform sampler2D tNoise, tWear; varying vec3 vW; varying vec3 vN; varying vec3 vO;
void main(){ vec3 V = cameraPosition - vW; float d = length(V); V /= d; vec3 N = normalize(vN); float nv = abs(dot(N, V)); if (dot(N, V) < 0.) N = -N;
  vec2 q = vec2(atan(vO.z, vO.x) * .3 + vW.x, vW.y * .05 - uTime * .01);
  float n = texture2D(tNoise, q).r; vec3 wr = texture2D(tWear, vec2(atan(vO.z, vO.x) * .5 + vW.z, vW.y * .4)).rgb;
  // crystal: Schlick reflectance, a GGX glint from the lamp overhead, and light carried inside the column
  Surf S = surf(vec3(1.), .08 + .3 * wr.g, 0.); S.f0 = vec3(.05);
  float f = fresnelS(S.f0, nv).x, soft = pow(1. - nv, 2.5);
  float fade = exp(-d / 45.) * smoothstep(14., 2., vW.y);
  vec3 c = mix(vec3(.25, .45, .7), vec3(.6, .8, 1.), n) * (.02 + soft * .42 + f * .12 + n * .04 + wr.r * .05);
  c += min(ggx(S, N, V, normalize(vec3(.3, 1., .2))), vec3(6.)) * vec3(.5, .7, 1.) * .15;
  c += vec3(.3, .55, .9) * nv * nv * .02 * (.5 + n);
  c += vec3(.4, .7, 1.) * exp(-vW.y * 3.) * .25;
  gl_FragColor = vec4(c * fade, 1.); }`,
  });
  const list = L.pillars.slice();
  for (let j = 0; j < 30; j++) for (const i of [-7, -6, -5, 5, 6, 7]) list.push({ x: i * 3.6, z: -6 - j * 4.2, r: 0.6 });
  for (let j = 26; j < 34; j++) for (let i = -4; i <= 4; i++) list.push({ x: i * 3.6, z: -6 - j * 4.2, r: 1 });
  const geo = new THREE.CylinderGeometry(1, 1, 16, 24, 1, true).translate(0, 8, 0);
  const im = new THREE.InstancedMesh(geo, glass, list.length); im.userData.own = true; im.renderOrder = 6;
  const m4 = new THREE.Matrix4();
  list.forEach((p, i) => im.setMatrixAt(i, m4.makeScale(p.r, 1, p.r).setPosition(p.x, 0, p.z)));
  im.frustumCulled = false; st.root.add(im);
  const B = new Batch(), foot = M(0x30343a, 0.4, 0.6);
  for (const p of L.pillars) { B.cyl(foot, p.r * 1.08, 0.12, p.x, 0.06, p.z, 0, 0, 0, 20); B.cyl(foot, p.r * 1.25, 0.04, p.x, 0.02, p.z, 0, 0, 0, 20); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; B.box(foot, 0.08, 0.3, 0.12, p.x + Math.cos(a) * p.r * 1.08, 0.15, p.z + Math.sin(a) * p.r * 1.08, -a); } }
  B.build(st.root, { shadow: false });
  { const R = rng(61), D = new Decals(); for (let i = 0; i < 30; i++) D.floor(R() < 0.3 ? 'glyph' : 'dust', (R.int(-4, 3) + 0.5) * 3.6, -4 - R.int(0, 24) * 4.2, R.range(1.5, 2.5), { rot: R() * 6, a: 0.5 }); D.build(st.root); }
  // shafts of light falling between the columns
  for (let i = 0; i < 4 + 6 * q.clutter; i++) { const s = shaft(0.6, 2.2, 16, [0.35, 0.55, 1], 0.03); s.position.set(((i * 7) % 9 - 4) * 3.6 + 1.8, 16, -8 - i * 11); st.root.add(s); }
  st.relics = [];
  for (const p of L.pillars) if (p.relic) {
    const h = A.holo(p.relic, p.relic === 'harness' ? 0xffd890 : 0x8fd8ff), s = p.relic === 'harness' ? 1.15 : Math.min(1.6, p.r * 2.2);
    h.scale.setScalar(s); h.position.set(p.x, p.relic === 'harness' ? 0.4 : 1.5, p.z); h.rotation.y = p.ang; st.root.add(h);
    st.relics.push({ h, p });
  }
  on(st, (dt, t, v) => {
    const c = v.R.cam.position;
    for (const { h, p } of st.relics) {
      const a = Math.atan2(c.x - p.x, c.z - p.z); let d = Math.abs(((a - p.ang) % TAU + TAU * 1.5) % TAU - Math.PI);
      const dist = Math.hypot(c.x - p.x, c.z - p.z);
      h.userData.holo.uniforms.uA.value = clamp(1.3 - d / 0.8, 0.04, 1.2) * clamp(1.5 - dist / 20, 0, 1);
      h.visible = dist < 32;
    }
  });
  st.indoor = { fog: [0.005, 0.008, 0.014, 0.03], key: 0.3, hemi: 0.25, torch: 0.8, exp: 1.3 };
  st.lamps.push({ follow: true, p: V(0, 3, 0), c: [0.4, 0.65, 1], i: 12, d: 20 });
}

// ---------------------------------------------------------------- hub
export function hubSet(st, o) {
  st.F = frame(0, 0, 0);
  const B = new Batch(), dark = M(0x050506, 1), metal = M(0x9aa0a8, 0.4, 0.8);
  // terraces around the hub, in the plane z = 0
  for (let i = 0; i < 6; i++) {
    const r0 = 20 + i * 18, g = new THREE.RingGeometry(r0, r0 + 18, 96, 1);
    const m = mesh(g, S('worn', { scale: 6, color: i % 2 ? 0x9a9a9a : 0xb4b4b4, side: THREE.DoubleSide, depth: 1, bump: 0.7 }), 0, 0, -i * 1.5 - 0.2, st.root); m.castShadow = false;
    const w = mesh(new THREE.CylinderGeometry(r0 + 18, r0 + 18, 1.5, 96, 1, true).rotateX(Math.PI / 2), S('plain', { scale: 4, color: 0x888888, side: THREE.DoubleSide }), 0, 0, -i * 1.5 - 0.95, st.root); w.castShadow = false;
  }
  const c0 = mesh(new THREE.CircleGeometry(20, 64), S('plain', { scale: 4, color: 0xc0c0c0, side: THREE.DoubleSide }), 0, 0, -0.2, st.root); c0.castShadow = false;
  for (let k = 0; k < 3; k++) {
    const a = W.stairs[k], x = -Math.sin(a) * 55, y = -Math.cos(a) * 55;
    B.cyl(metal, 3.2, 1.2, x, y, -3.6, Math.PI / 2, 0, 0, 24); B.cyl(dark, 2.4, 1.3, x, y, -3.65, Math.PI / 2, 0, 0, 24);
    for (let r = 125; r < 400; r += 1) B.box(metal, 1.6, 0.06, 0.06, -Math.sin(a) * r, -Math.cos(a) * r, -domeZ(r) - 0.3, 0, 0, -a);
    for (const s of [-0.85, 0.85]) { const ox = Math.cos(a) * s, oy = -Math.sin(a) * s; B.rod(metal, [-Math.sin(a) * 125 + ox, -Math.cos(a) * 125 + oy, -domeZ(125) - 0.3], [-Math.sin(a) * 400 + ox, -Math.cos(a) * 400 + oy, -domeZ(400) - 0.3], 0.05, 4); }
    const g = glow(k ? [1, 0.6, 0.3] : [0.4, 0.8, 1], 3, 0.5); g.position.set(x, y, -5); st.root.add(g);
  }
  B.build(st.root, { shadow: false });
  if (o.light === 'arcs' || o.light === 'day') {
    for (let k = 0; k < 3; k++) {
      const a = W.stairs[k] + 0.5, s = put(st.root, 'searchlight', -Math.sin(a) * 40, -Math.cos(a) * 40, -2);
      s.rotation.set(-Math.PI / 2, 0, 0);
      const g = glow([0.85, 0.92, 1], 10, 0.8); g.position.set(-Math.sin(a) * 40, -Math.cos(a) * 40, -5); st.root.add(g);
    }
    const B2 = new Batch(); for (let k = 0; k < 3; k++) { const a = W.stairs[k], b = W.stairs[(k + 1) % 3]; B2.rod(M(0xd8a020, 0.7), [-Math.sin(a) * 58, -Math.cos(a) * 58, -5], [-Math.sin(b) * 58, -Math.cos(b) * 58, -5], 0.03, 4); }
    B2.build(st.root, { shadow: false });
  }
  st.eye.set(6, -60, -14); st.look.set(0, -56, -6); st.fov = 60;
  st.castAt = [[-2.5, -56.5, -7], [2, -56.8, -8], [0, -56.2, -10.5]]; st.outfit = 'eva'; st.float = true;
  st.keyDir = V(0.3, -0.4, -1).normalize();
}

export function buildInside(L, o, q) {
  const st = stage(); st.F = L.F; st.L = L;
  ({ camp, valley, paris, london, shore, newyork, south, temple })[L.id](st, L, o, q);
  if (st.shade) contacts(st.root, st.shade.filter(Boolean));
  if (st.crab) contact(st.crab.root, 3.2, 3.6);
  return st;
}
