// Scenery of the built-up outdoor sets. Props are placed here in both the dry and the drawn build.
import * as THREE from '../gfx/three.js';
import { model } from './exteriors_arch.js';
import * as C from './exteriors_civic.js';
import * as T from './exteriors_city.js';
import * as X from './exteriors_kit.js';
import { Fleet } from '../gfx/models.js';
import { floorMark } from '../gfx/marks.js';
import { rng, smooth, lerp } from '../util.js';

const PI = Math.PI, E = PI / 2;
const put = (S, n, x, z, ry = 0, o = {}) => S.prop(n, x, z, ry, o.c, { solid: false, ...o });

// Traffic running along x on lanes [[z, dir, speed]].
export function traffic(S, lanes, { x0 = -300, x1 = 300, y = 0, n = 30, seed = 3, glow = 0.3, buses = 0 } = {}) {
  S.need.add('extaxi'); if (buses) S.need.add('exbus');
  S.after(() => {
    const R = rng(seed), N = Math.round(n * (S.k.lo ? 0.5 : 1));
    const make = (name, cnt, cols) => {
      if (!cnt) return null;
      const f = new Fleet(name, cnt, { shadow: false }); S.fleets.push(f); S.group.add(f.mesh);
      const cars = Array.from({ length: cnt }, (_, i) => ({ l: lanes[i % lanes.length], c: R.pick(cols) }));
      // keep an even spacing within each lane
      cars.forEach((c, i) => { c.s = (Math.floor(i / lanes.length) + R() * 0.6) / Math.ceil(cnt / lanes.length) * (x1 - x0); c.v = c.l[2] * (name === 'exbus' ? 0.8 : 1); });
      return { f, cars };
    };
    const F = [make('extaxi', N, [0x1a1a1c, 0xb8b8b8, 0xd8d8d4, 0x7a1a18, 0x2a3a5a, 0x5a5e62, 0xb89a50]), make('exbus', buses, [0x8a2a24, 0x2a5a8a, 0x4a7a5a])].filter(Boolean);
    const L = x1 - x0;
    S.ticks.push((dt, t) => {
      for (const { f, cars } of F) {
        f.begin();
        for (const c of cars) { const p = ((c.s + t * c.v) % L), a = c.l[1] > 0 ? x0 + p : x1 - p; f.add(a, y, c.l[0], c.l[1] * E, c.c, 1, 0, 0, glow); }
        f.end();
      }
    });
  });
}

// A road along x with kerbs and markings.
export function road(S, z, w, { x0 = -400, x1 = 400, y = 0.012, lanes = 4, kerb = true } = {}) {
  if (S.dry) return;
  const k = S.k, L = x1 - x0, cx = (x0 + x1) / 2;
  const seg = Math.min(6, Math.ceil(L / 80)); k.floor('asphalt', 0x8a8a8a, cx, y, z, L, w, seg);
  for (let i = 1; i < lanes; i++) {
    const zz = z - w / 2 + i * w / lanes;
    if (i === lanes / 2) for (const o of [-0.15, 0.15]) k.floor('matte', 0xb89a40, cx, y + 0.008, zz + o, L, 0.12, seg);
    else for (let x = Math.max(x0, -200); x < Math.min(x1, 200); x += 9) k.floor('matte', 0xb8b8b0, x, y + 0.008, zz, 4, 0.14);
  }
  for (const s of [-1, 1]) k.floor('matte', 0xb8b8b0, cx, y + 0.008, z + s * (w / 2 - 0.4), L, 0.14, seg);
  if (kerb) for (const s of [-1, 1]) k.box('concrete', 0x9a9890, cx, -0.1, z + s * (w / 2 + 0.12), L, 0.25, 0.24, { raw: true });
}

// A gnarled old dead tree, its trunk leaning and its limbs broken.
function deadGiant(k, x, z, s = 1, seed = 3) {
  const R = rng(seed), W = X.woodOf(k, 'darkbark'), c = [0.75, 0.7, 0.66];
  const grow = (p, d, L, r, depth) => {
    const pts = [p]; let q = p, v = d; const n = depth > 1 ? 7 : 4;
    for (let i = 0; i < n; i++) { v = new THREE.Vector3(v[0] + R.range(-0.3, 0.3), v[1] + R.range(-0.15, 0.25), v[2] + R.range(-0.3, 0.3)).normalize().toArray(); q = [q[0] + v[0] * L / n, q[1] + v[1] * L / n, q[2] + v[2] * L / n]; pts.push(q); }
    const broken = depth === 1 && R() < 0.4;
    X.tube(W, pts, t => r * (1 - t * (broken ? 0.4 : 0.7)) * (depth === 3 ? 1 + 0.6 * Math.exp(-t * 8) : 1), { n: [4, 5, 8, 14][depth], col: (t, a) => c.map(e => e * (0.8 + 0.3 * Math.sin(a * 3 + t * 9))), ext: () => [0, 0.04, 0, 0], bump: depth > 1 ? (t, a, l) => 1 + 0.12 * Math.sin(a * 5 + l * 1.5) + 0.06 * Math.sin(a * 3 - l * 3) : null, cap: broken });
    if (!depth) return;
    const kids = depth === 3 ? 4 : depth === 2 ? 4 : 3;
    for (let i = 0; i < kids; i++) {
      const j = Math.floor(n * (depth === 3 ? 0.55 + 0.45 * i / (kids - 1) : R.range(0.3, 1))), a = i * 2.4 + R(), o = pts[Math.min(n, j)];
      const nd = new THREE.Vector3(v[0] * 0.5 + Math.cos(a) * 0.8, v[1] * 0.6 + R.range(0, 0.5), v[2] * 0.5 + Math.sin(a) * 0.6).normalize().toArray();
      grow(o, nd, L * R.range(0.6, 0.95) * (depth === 3 ? 1.2 : 1), r * (depth === 3 ? 0.5 : 0.55), depth - 1);
    }
  };
  grow([x, -0.3, z], [0.12, 1, 0.05], 4.2 * s, 0.5 * s, 3);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(); X.tube(W, [[x, 0.5 * s, z], [x + Math.cos(a) * 0.8 * s, 0.15, z + Math.sin(a) * 0.8 * s], [x + Math.cos(a) * 1.6 * s, -0.1, z + Math.sin(a) * 1.6 * s]], t => 0.22 * s * (1 - t * 0.8), { n: 6, col: () => c, ext: () => [0, 0.03, 0, 0] }); }
}

// ---------------------------------------------------------------- a cleared lot below the new business district
export function cityLot(S) {
  const k = S.k, tx = -24, tz = -400;
  // props
  put(S, 'rubble', -15, -17, 1); put(S, 'rubble', 9, -22, 2.5, { s: 1.3 }); put(S, 'rubble', -24, -30, 0.4, { s: 1.6 }); put(S, 'rubble', 30, -14, 1, { s: 1.2 });
  put(S, 'exbricks', -10.5, -8, 0.3); put(S, 'exbricks', -12, -6.6, 0.5); put(S, 'exbricks', 11, -12, 2);
  put(S, 'expipes', -19, -9, 1.2); put(S, 'exrebar', 13, -5, 0.2); put(S, 'extricycle', 8.5, 3, -0.6);
  put(S, 'exexcavator', -30, -40, 0.8); put(S, 'exdumper', -8, -44, 1.9); put(S, 'excabin', 44, -30, -1.2); put(S, 'excabin', 44, -30, -1.2, { y: 2.75 }); put(S, 'excabin', 48, -22, -1.4);
  for (let i = 0; i < 6; i++) put(S, 'excone', -7.5 + i * 0.2, -4.5 + i * 2.2, i);
  for (let i = 0; i < 5; i++) put(S, 'exjersey', 9 + i * 3.1, 11, 0.05 * (i % 2));
  for (let x = -90; x <= 120; x += 6) if (Math.abs(x - 20) > 4) put(S, 'exhoarding', x, -62, 0, { shadow: Math.abs(x) < 40 });
  for (let z = -59; z < 30; z += 6) put(S, 'exhoarding', -42, z, E);
  traffic(S, [[-72, 1, 14], [-76, 1, 17], [-84, -1, 17], [-88, -1, 14]], { n: 50, buses: 6 });
  traffic(S, [[-128, 1, 20], [-132, 1, 22], [-140, -1, 22], [-144, -1, 20]], { y: 10.6, n: 50, x0: -500, x1: 500, seed: 8 });
  if (S.dry) return;
  // ground: broken slabs, rubble and weeds
  const slab = (x, z) => Math.max(Math.abs(x - 2) - 12, Math.abs(z - 2) - 10) + (X.fbm(x * 0.25, z * 0.25) - 0.5) * 6;
  const track = new X.Path([[20, -64], [14, -40], [-6, -30], [-30, -36]], 4, { ruts: 1.1, soft: 1 });
  X.land(S, {
    id: 'citylot', core: [-50, -64, 60, 30], step: 1.5, ext: 2500, grow: 1.3, like: 'dirt', paths: [track],
    glsl: `{ // streets, yards and planted strips under the distant city
      float cf = max(step(lp.y, -66.0), smoothstep(120.0, 160.0, length(lp)));
      vec2 gq = abs(fract(lp / 90.0) - 0.5) * 90.0; float st = smoothstep(38.0, 40.0, max(gq.x, gq.y));
      vec3 yard = mix(vec3(0.16, 0.155, 0.15), vec3(0.06, 0.08, 0.035), smoothstep(0.45, 0.6, n2.r));
      col = mix(col, mix(yard, vec3(0.07), st) * (0.8 + 0.4 * n1.r), cf); }`,
    shape: () => (x, z) => { const d = X.away(S, x, z); if (d <= 0 || z < -64) return z < -64 ? -0.05 : 0; const heap = (cx, cz, r, h) => h * smooth(r, 0, Math.hypot(x - cx, z - cz)); return smooth(1, 8, d) * ((X.fbm(x * 0.08, z * 0.08) - 0.45) * 1.2 + heap(-30, -52, 12, 4) + heap(36, -50, 10, 3) + heap(-34, 10, 9, 2.5)); },
    layers: [{ n: 'packed', to: 0x857868 }, { n: 'scree', to: 0x7c766e, t: 1.6 }, { n: 'soil', to: 0x5e5044 }, { n: 'turf', to: 0x6e6c48 }, 'rock'], cover: 0.5,
    paint: (x, z, y, o) => { o[2] = smooth(0.5, 0.65, X.fbm(x * 0.07 + 3, z * 0.07)) * 0.9; o[0] = smooth(6, 0, Math.hypot(x + 4, z + 9)) * 0.8; },
    
  });
  model(k, 0, 0, 0, 0, m => {
    const R = rng(11), Cc = m.c('concrete', 0x8e8a82), Ru = m.c('metal', 0x6a3a24);
    // the remains of a floor slab, cracked into plates
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 2; j++) {
      const x = 2 + i * 4, z = 2 + j * 4, e = slab(x, z); if (e > 0 || R() < 0.08 + Math.max(0, e + 6) * 0.08) continue;
      const g = 0.04 + R() * 0.05, sh = R.range(0.8, 1.05);
      Cc.q([x - 2 + g, 0.015, z + 2 - g], [x + 2 - g, 0.015, z + 2 - g], [x + 2 - g, 0.015, z - 2 + g], [x - 2 + g, 0.015, z - 2 + g], sh, [x - 2, z + 2, x + 2, z + 2, x + 2, z - 2, x - 2, z - 2]);
      if (R() < 0.5) floorMark(k, R.pick(['crack', 'crack2', 'dirt', 'oil']), x + R.range(-1, 1), 0.016, z + R.range(-1, 1), R.range(1.5, 3), undefined, R() * 6, 0.7);
    }
    // heaved plates around the weeds
    const plate = (x, y, z, w, d, th, rx, ry, rz) => m.with(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)), () => {
      const P = []; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, r = R.range(0.8, 1.1); P.push([Math.cos(a) * w / 2 * r * (1 + 0.2 * Math.abs(Math.cos(2 * a))), Math.sin(a) * d / 2 * r]); }
      Cc.slab(P, 0, th, R.range(0.8, 1), { bottom: true, k: 0.96 });
      for (let i = 0; i < 6; i++) { const p = P[R.int(0, 8)]; Ru.tube([[p[0] * 0.9, th / 2, p[1] * 0.9], [p[0] * 1.15, th / 2 + 0.05, p[1] * 1.15], [p[0] * 1.3, th / 2 + R.range(-0.1, 0.25), p[1] * 1.3]], 0.012, 4); }
    });
    plate(-5.4, 0.05, -9.6, 3.2, 2.6, 0.3, 0.12, 0.3, 0.1); plate(-2.6, 0.12, -10.2, 2.6, 2.2, 0.3, -0.1, 1.1, -0.22); plate(-3.6, 0.0, -7.9, 1.8, 1.3, 0.22, 0.15, 2, 0.05); plate(-6.6, 0, -7.8, 1.4, 1.2, 0.25, 0, 0.7, 0.3); plate(-4.4, 0.3, -11, 2, 1.6, 0.25, 0.5, 0.2, 0);
    for (let i = 0; i < 26; i++) { const x = R.range(-38, 50), z = R.range(-58, 20); if (X.away(S, x, z) < 3) continue; plate(x, -0.05, z, R.range(1, 3), R.range(1, 2.5), 0.25, R.range(-0.3, 0.3), R() * 6, R.range(-0.3, 0.3)); }
    // stumps of columns with their bars showing
    for (const [x, z, h] of [[-14, -24, 2.2], [-8, -25, 1.2], [24, -8, 1.6], [-22, 4, 2.8], [4, -36, 3.5], [12, -37, 2]]) {
      Cc.cbox(x, -0.3, z, 0.7, h + 0.3, 0.7, 0.05); m.foot(x, 0, z, 0.7, h, 0.7);
      for (let i = 0; i < 6; i++) { const a = i * 1.05; Ru.tube([[x + Math.cos(a) * 0.25, h - 0.1, z + Math.sin(a) * 0.25], [x + Math.cos(a) * 0.27, h + 0.5, z + Math.sin(a) * 0.27], [x + Math.cos(a) * 0.5, h + R.range(0.7, 1.2), z + Math.sin(a) * 0.5]], 0.014, 4); }
    }
    // the old wall: grey brick under flaking limewash, its top broken away at the near end
    m.at(26, 0, -34, -0.5, () => {
      const B = m.c('greybrick', 0x707074), L = m.c('plaster', 0xa8a296), Rf = m.c('rooftile', 0x505256), top = x => (x < -9 ? lerp(2.2, 6.5, smooth(-15, -9, x)) + (X.vn(x * 1.3, 3) - 0.5) * 1.2 : 6.5);
      const O = [[-15, -0.5], [15, -0.5], [15, 6.5]]; for (let x = -9; x >= -15; x -= 0.5) O.push([x, top(x)]);
      B.prism(O, -0.5, 0.5);
      // old render still clinging in ragged sheets, fallen away at the foot and the broken end
      const st = k.lo ? 0.6 : 0.25, keep = (x, y) => X.fbm(x * 0.22 + 5, y * 0.3, 4) + 0.12 * smooth(0.8, 3, y) - 0.25 * smooth(-4, -10, x) - 0.1 * smooth(5.5, 6.5, y) > 0.56;
      for (let x = -12; x < 15; x += st) {
        let y0 = null;
        for (let y = 0.8; y <= 6.5 + st; y += st) {
          const on = y < Math.min(6.4, top(x) - 0.2) && keep(x, y);
          if (on && y0 === null) y0 = y;
          if (!on && y0 !== null) { L.q([x, y0, 0.53], [x + st, y0, 0.53], [x + st, y, 0.53], [x, y, 0.53], [0.8, 0.8, 1, 1]); L.q([x, y0, 0.5], [x + st, y0, 0.5], [x + st, y0, 0.53], [x, y0, 0.53], 0.6); L.q([x, y, 0.53], [x + st, y, 0.53], [x + st, y, 0.5], [x, y, 0.5]); y0 = null; }
        }
      }
      m.c('ashlar', 0x7a7874).box(0, -0.5, 0, 30.2, 1.3, 1.2);
      for (let x = -6; x <= 15; x += 7) { B.box(x, 0, 0.6, 0.8, 6.5, 0.3, 0.95, 'kb'); }
      m.at(3, 6.5, 0, 0, () => C.gableRoof(Rf, B, 24, 1.6, 0.7, 0.3));
      m.o().pic('s_chai', 4.5, 2.6, 0.57, 1.3, 1.3);
      for (const x of [-2.5, 11.5]) { m.o().pic('win7', x, 2.2, 0.57, 1.6, 2); m.c('concrete', 0x8a8884).surround({ x, y: 2.2, w: 1.6, h: 2 }, 0.55, 0.15, 0.08); }
      m.foot(0, 0, 0, 30, 6, 1);
    });
    // courtyard roofs of the lanes that survive to the east
    for (let i = 0; i < 40; i++) { const x = 60 + (i % 8) * 16 + R.range(-2, 2), z = -50 + Math.floor(i / 8) * 14; C.siheyuan(m, x, 0, z, R() < 0.5 ? 0 : PI, { w: R.range(9, 13), R }); }
    for (let i = 0; i < 16; i++) C.siheyuan(m, -30 + (i % 8) * 16, 0, 40 + Math.floor(i / 8) * 14, PI, { w: 12, R });
    // billboards beside the ring road
    for (const [x, b] of [[-95, 'billboard'], [110, 'billboard2']]) m.at(x, 0, -100, x * -0.004, () => { const G = m.c('metal', 0x55585c); G.cyl(0, 0, 0, 0.7, 14, 10); G.box(0, 13, 0.4, 18.6, 9.6, 0.6, 1, ''); m.o().pic(b, 0, 13.3, 0.72, 18, 9); });
  });
  deadGiant(k, 17, -28, 1.25, 5);
  road(S, -80, 24, { lanes: 6, x0: -900, x1: 900 });
  // weeds
  X.later(S, () => {
    const R = rng(4);
    for (let i = 0; i < (k.lo ? 40 : 110); i++) {
      const a = R() * 6.28, r = Math.sqrt(R()) * 2.6, x = -4 + Math.cos(a) * r * 1.2, z = -9.3 + Math.sin(a) * r * 0.8, h = R.range(0.5, 1.3) * (1.2 - r / 4), q = R();
      const cell = q < 0.25 ? X.CELL.weeds : q < 0.7 ? X.CELL.grass : X.CELL.dry;
      for (let j = 0; j < 2; j++) X.sprig(k, cell, x, 0.1, z, h * 1.1, h, a + j * 1.57, { tilt: R.range(-0.3, 0.3), c: [1.1, 1.15, 0.95] });
    }
    X.plant(k, 'scrub', -4.8, 0.2, -9.9, { s: 0.9, R });
    for (let i = 0; i < 12; i++) { const t = R.range(-14, 14), o = R.range(1.2, 3); X.plant(k, 'scrub', 26 + t * Math.cos(0.5) - o * 0.48, 0, -34 + t * Math.sin(0.5) + o * 0.88, { s: R.range(0.6, 1.2), R, lod: 1 }); }
    for (let x = -200; x < 200; x += 9) { X.plant(k, 'poplar', x, 0, -95, { s: R.range(0.7, 0.9), R, lod: Math.abs(x) < 60 ? 1 : 2 }); if (R() < 0.7) X.plant(k, 'locust', x + 4, 0, -66, { s: R.range(0.7, 0.9), R, lod: Math.abs(x) < 50 ? 1 : 2 }); }
    for (let i = 0; i < 30; i++) X.plant(k, R.pick(['elm', 'locust']), R.range(60, 190), 0, R.range(-55, 20), { s: R.range(0.8, 1.1), R, lod: 2 });
    for (let i = 0; i < 200; i++) X.plant(k, 'elm', R.range(-600, 600), 0, R.range(-700, -150), { s: 1.4, R, lod: 3 });
  });
  const G = S.land;
  X.cover(S, { box: [-45, -62, 55, 28], n: 14000, h: [0.15, 0.45], wide: 1.3, at: (x, z) => (slab(x, z) < -1 ? 0 : 0.04 + 0.8 * X.patchy(0.07, 0.5, 0.66, 3)(x, z)), c1: [1.3, 1.15, 0.8] });
  X.cover(S, { box: [-45, -62, 55, 28], n: 5000, cell: X.CELL.dry, h: [0.4, 0.9], at: (x, z) => (slab(x, z) < 0 ? 0 : X.patchy(0.1, 0.5, 0.65, 8)(x, z)), seed: 3 });
  X.cover(S, { box: [-30, -40, 30, 20], n: 1500, cell: X.CELL.weeds, h: [0.3, 0.6], at: (x, z) => (slab(x, z) < 0 ? 0 : X.patchy(0.2, 0.55, 0.7, 1)(x, z)), seed: 5 });
  X.strew(S, 260, [-40, -58, 50, 25], (x, z, R) => { if (slab(x, z) > -1) X.stoneAt(S, R, x, G.h(x, z), z, R.range(0.05, 0.3), { c: R() < 0.4 ? new THREE.Color(1.5, 0.8, 0.6) : 0xcccccc }); });
  // the business district
  T.loopTower(k, tx, 0, tz, 0.5, 1.0);
  const Cc = T.cityOf(k), R = rng(21);
  T.flyover(Cc, 0, -136, 1600, 0, { y: 9 });
  T.tower(Cc, R, 150, -300, 190, { kind: 1, w: 44, ry: 0.3 }); T.tower(Cc, R, -190, -290, 130, { kind: 0, w: 40, ry: -0.2 }); T.tower(Cc, R, 250, -380, 230, { kind: 4, w: 40, ry: 0.5 });
  T.tower(Cc, R, -300, -360, 150, { kind: 6, w: 36 }); T.tower(Cc, R, 110, -560, 150, { kind: 2, w: 40 }); T.tower(Cc, R, -190, -560, 150, { kind: 3, w: 44 });
  T.frameUp(Cc, R, -150, -215, 36, 30, 64, 0.2); T.crane(Cc, -125, -215, 90, 2.6, 55, k.lo);
  T.frameUp(Cc, R, 200, -210, 40, 30, 56, -0.3); T.crane(Cc, 228, -215, 80, 3.4, 55, k.lo); T.crane(Cc, -60, -560, 200, 0.4, 70, k.lo);
  for (let x = -500; x < 500; x += 70) if (Math.abs(x + 20) > 60) T.tower(Cc, R, x + R.range(-10, 10), -175 - R() * 20, R.range(18, 40), { kind: R.pick([5, 3, 0]), w: 36 });
  const fixed = [[tx, tz, 130], [150, -300, 50], [-190, -290, 50], [250, -380, 50], [-300, -360, 60], [110, -560, 50], [-190, -560, 50], [-150, -215, 50], [200, -210, 50]];
  T.skyline(k, { r0: 260, r1: 1600, n: 260, arc: [PI * 0.5, PI * 1.5], cores: [[200, -650, 350, 220], [-450, -600, 300, 160]], h0: 30, h1: 80, avoid: (x, z) => z > -230 || fixed.some(f => Math.hypot(x - f[0], z - f[1]) < f[2]) });
  T.skyline(k, { r0: 250, r1: 900, n: 60, arc: [-PI * 0.5, PI * 0.5], h0: 20, h1: 60, seed: 9 });
  T.infill(k, { box: [-1300, -1500, 1300, 900], avoid: (x, z) => (z > -215 && z < 130 && x > -120 && x < 240) || (z > -160 && z < -60) || fixed.some(f => Math.hypot(x - f[0], z - f[1]) < f[2] * 0.8) });
}

// ---------------------------------------------------------------- the square before St Joseph's
export function churchSquare(S) {
  const k = S.k, z = -17;
  for (const s of [-1, 1]) for (const zz of [-8, 2, 12]) { put(S, 'exlantern', s * 11.5, zz, 0, { glow: 1.2 }); S.light(s * 11.5, 3.9, zz, 0xffc080, 9, 0.8, { p: 10 }); }
  for (const s of [-1, 1]) { put(S, 'parkbench', s * 12.3, -3, -s * E); put(S, 'exbin', s * 12.6, 6.5, -s * E); put(S, 'explanter', s * 12.4, -11.5); }
  
  for (let i = 0; i < 4; i++) put(S, 'bicycle', -9 + i * 0.7, 14, 0.1 * (i % 2), 0x222222);
  traffic(S, [[24, 1, 11], [30, -1, 12]], { n: 8, glow: 1 });
  if (S.dry) return;
  k.floor('paving', 0x8a8a8a, 0, -0.02, 0, 900, 900, 3);
  k.floor(X.skin(k, 'flagstone', true), 0xd8d4cc, 0, 0, 1, 30, 30);
  road(S, 27, 16); k.floor('paving', 0x8a8a8a, 0, 0, 17.5, 200, 3);
  C.cathedral(k, 0, 0, z, 0);
  model(k, 0, 0, 0, 0, m => {
    const R = rng(7), D = m.c('ashlar', 0x6a6a6c);
    // inlaid bands in the paving
    const band = (x, zz, w, d) => D.q([x - w / 2, 0.006, zz + d / 2], [x + w / 2, 0.006, zz + d / 2], [x + w / 2, 0.006, zz - d / 2], [x - w / 2, 0.006, zz - d / 2]);
    for (const s of [-1, 1]) band(s * 4, 3, 0.5, 26); for (let i = -1; i < 4; i++) band(0, i * 6 - 2, 27, 0.4);
    for (const s of [-1, 1]) {
      m.at(s * 15, 0, 0, s * E, () => C.railings(m, 28));
      C.bed(m, s * 14, 0, 1.2, 26, { h: 0.35 }); C.hedge(m, s * 14, -12.5, s * 14, 12.5, { y: 0.3, h: 0.8, w: 0.9, seed: s });
    }
    // shops of Wangfujing lining the square
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) m.at(s * 34, 0, 6 - i * 26, -s * E, () => C.shophouse(m, 25, { floors: R.int(3, 6), R, c: R.pick([0xb8ae9c, 0xa8a8a4, 0xc0b0a0, 0x9a8a7a]), mat: R.pick(['tile', 'concrete', 'plaster']), lit: 0.15, glow: 0.8 }));
    for (let i = -2; i <= 2; i++) m.at(i * 27, 0, 44, PI, () => C.shophouse(m, 26, { floors: R.int(3, 7), R, c: R.pick([0xb8ae9c, 0xa8a8a4, 0xc0b0a0]), lit: 0.15, glow: 0.8 }));
  });
  for (const s of [-1, 1]) C.institute(k, s * 23, 0, -34, 0, { w: 14, d: 16, floors: 2, style: 'grey', seed: s + 3, lit: 0.2, which: 'f', detail: 0.5 });
  X.later(S, () => { const R = rng(3); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) X.plant(k, i % 2 ? 'locust' : 'elm', s * 21, 0, 10 - i * 9, { s: R.range(0.8, 1.0), R, lod: i < 3 ? 0 : 1 }); for (let i = 0; i < 6; i++) X.plant(k, 'locust', s * (20 + i * 10), 0, 38, { s: 0.8, R, lod: 1 }); } });
  T.skyline(k, { r0: 220, r1: 900, n: 90, h0: 25, h1: 70, cores: [[400, -500, 250, 150]], avoid: (x, zz) => Math.abs(x) < 120 && zz < 0 && zz > -500 });
}

// ---------------------------------------------------------------- an unmarked military compound in the suburbs
export function compoundYard(S, night) {
  const k = S.k, fz = -17;
  put(S, 'rcsentry', -9, 17.5, PI); put(S, 'rcbarrier', -5, 19.5, 0); put(S, 'exgate', 5.5, 20.2, 0);
  put(S, 'rcjeep', -15, 8.4, E); put(S, 'rcjeep', 15, 2, -E); put(S, 'rcjeep', 15, 8.4, -E); put(S, 'car', 15, -4.4, -E, { c: 0x1c1e22 }); put(S, 'van', -15, 11.6, E); put(S, 'lorry', 24, 8, -0.1); put(S, 'rctrunks', -12.5, -7.5, 0.3);
  for (const s of [-1, 1]) { put(S, 'explanter', s * 9.6, -9.6); put(S, 'exlion', s * 7.2, 21.5, 0, { s: 0.9 }); }
  put(S, 'exnoticeboard', 17.5, -9.6, -0.2); put(S, 'exbin', 11.2, -9.3);
  put(S, 'rcmast', 34, -40, 0.5, { s: 1.2 }); put(S, 'rcyagi', -20, -24, 0.4, { y: 17.2, s: 0.7 }); put(S, 'excabinet', -26, 17.5, PI);
  for (let i = 0; i < 4; i++) put(S, 'excone', 10.5, 12 + i * 1.5);
  if (S.dry) return;
  k.floor('asphalt', 0x8c8c8c, 0, 0, -15, 112, 72);
  X.land(S, { h: () => -0.06, core: [-70, -60, 70, 40], step: 10, ext: 1500, grow: 1.4, texel: 2, like: 'grass', layers: ['turf', 'meadow', 'packed', 'soil', 'rock'], canopy: 0.6, canopyC: 0x34402a });
  road(S, 34, 10, { lanes: 2 });
  C.institute(k, 0, 0, fz - 7, 0, { w: 64, d: 14, floors: 4, style: 'office', wc: 0xb4ae9e, lit: night ? 0.3 : 0, ac: 0.3, seed: 4 });
  for (const s of [-1, 1]) C.institute(k, s * 44, 0, -4, -s * E, { w: 36, d: 12, floors: 3, style: 'office', wc: 0xa8a294, lit: night ? 0.2 : 0, ac: 0.25, seed: s + 7, detail: 0.5, which: 'frl' });
  model(k, 0, 0, 0, 0, m => {
    const R = rng(5), K = m.c('concrete', 0x9a9890), P = m.c('paving', 0x8e8c86);
    // forecourt paving and kerbs
    for (const s of [-1, 1]) { P.box(s * 20, 0, fz + 3.5, 22, 0.15, 7); K.cbox(s * 20, 0, fz + 7.1, 22, 0.17, 0.25); C.hedge(m, s * 11, fz + 1.2, s * 30, fz + 1.2, { y: 0.15, h: 1.0, w: 1.1, seed: s }); }
    // only a number by the door
    m.c('ashlar', 0x6a6864).cbox(-10.6, 0, -9.2, 1.4, 1.8, 0.5, 0.04); m.o().pic('s_num', -10.6, 1.1, -8.94, 1.0, 0.5); m.foot(-10.6, 0, -9.2, 1.4, 1.8, 0.5);
    // parking bays
    const W = m.c('matte', 0xb0b0a8);
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) W.box(s * 15, 0, -6 + i * 3.2, 6, 0.01, 0.12, 1, 'bfklr');
    for (let i = 0; i < 8; i++) floorMark(k, R.pick(['oil', 'tyre', 'dirt']), R.range(-16, 16), 0.002, R.range(-8, 16), R.range(2, 4), undefined, R() * 6, 0.5);
    // flag plinth
    m.c('ashlar', 0x9a968e).cbox(14, 0, -9, 2.2, 0.5, 2.2, 0.05); m.c('ashlar', 0x9a968e).cbox(14, 0.5, -9, 1.2, 0.4, 1.2, 0.04);
    // perimeter and gate
    for (const s of [-1, 1]) {
      m.at(s * 32, 0, 20, PI, () => C.perimeter(m, 46, { h: 3, c: 0xa8a294, wire: true }));
      m.at(s * 55, 0, -15, -s * E, () => C.perimeter(m, 70, { h: 3, c: 0xa8a294, wire: true }));
      const G = m.c('ashlar', 0x8e8a80); G.cbox(s * 9, 0, 20, 1.6, 4.2, 1.6, 0.06); G.cbox(s * 9, 4.2, 20, 2, 0.3, 2, 0.05);
      m.g(night ? 3 : 'satin', night ? 0xffe0b0 : 0xdddddd).ball(s * 9, 4.8, 20, 0.3, 10);
      C.hedge(m, s * 14, 18.6, s * 50, 18.6, { h: 1.1, w: 1, seed: s + 4 });
    }
    m.at(14, 0, 19.8, PI, () => m.o().pic('s_mil', 0, 1.5, 0.05, 3.2, 0.6));
    m.o().pic('s_mil', -14, 1.5, 20.2, 3.2, 0.6);
    // dishes on the roof
    for (const [x, r] of [[8, 2.2], [-4, 1.5], [22, 1.8]]) {
      const y = 17.2, D = m.c('satin', 0xc8c8c4);
      m.c('metal', 0x666666).cyl(x, y, -24, 0.2, 1.5, 6);
      m.with(new THREE.Matrix4().makeRotationX(0.8).setPosition(x, y + 1.5, -24), () => { const p = []; for (let i = 0; i <= 5; i++) p.push([r * i / 5, r * 0.3 * (i / 5) ** 2]); D.lathe(0, 0, 0, p, 16); D.lathe(0, 0, 0, p.slice().reverse(), 16, { s: 0.8 }); D.rod([0, 0, 0], [0, r * 0.8, 0], 0.04, 4); });
    }
  });
  X.later(S, () => {
    const R = rng(9);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) X.plant(k, 'fir', s * (13 + i * 4.2), 0.15, fz + 3, { s: 0.45, sy: 1.5, R, lod: i < 2 ? 0 : 1 });
      for (let i = 0; i < 4; i++) X.plant(k, 'elm', s * 30, 0, -8 + i * 8, { s: R.range(0.8, 1), R, lod: 1 });
      for (let i = 0; i < 8; i++) X.plant(k, 'poplar', s * (14 + i * 5), 0, 26, { s: R.range(0.9, 1.1), R, lod: 1 });
    }
    for (let i = 0; i < 400; i++) { const x = R.range(-400, 400), z = R.range(-400, 300); if (Math.abs(x) < 60 && z > -50 && z < 30) continue; X.plant(k, R.pick(['poplar', 'elm', 'locust']), x, 0, z, { s: R.range(1, 1.4), R, lod: Math.hypot(x, z) < 90 ? 2 : 3 }); }
  });
  X.range(S, { r0: 1200, r1: 3000, h: 380, kind: 'range', canopy: 0.6, canopyC: 0x3a4030, seed: 6, arc: [PI * 0.6, PI * 1.6] });
  T.skyline(k, { cx: 300, cz: -200, r0: 500, r1: 1200, n: 50, arc: [0.3, 2.2], h0: 30, h1: 80 });
  if (night) { S.light(0, 4.5, fz + 5, 0xffe0b0, 14, 1, { p: 25 }); S.light(0, 4, 18, 0xffd8a0, 12, 0.8, { p: 15 }); }
}

// ---------------------------------------------------------------- the university around the sports ground
export function campusGrounds(S, old) {
  const k = S.k;
  if (old) {
    put(S, 'exgoal', 0, -46, 0); put(S, 'exgoal', 0, 46, PI);
    for (const s of [-1, 1]) { put(S, 'exhoop', -48, s * 13, s > 0 ? PI : 0); put(S, 'exhoop', -48, 30 + s * 13, s > 0 ? PI : 0); }
    put(S, 'exnoticeboard', 17, 26, -0.6); put(S, 'parkbench', 16, 6, -E); put(S, 'parkbench', -16, 14, E); put(S, 'exbin', 16.5, 8.5, -E);
    for (let i = 0; i < 6; i++) put(S, 'bicycle', 18 + (i % 2) * 0.2, 16 + i * 0.8, -E + (i % 3 - 1) * 0.1, 0x2a3038);
    for (const [x, z] of [[-20, -30], [20, -30], [-20, 34], [22, 34]]) put(S, 'rcpostlamp', x, z, x > 0 ? -E : E, { glow: 0 });
  } else {
    put(S, 'rcsandbags', -30, -58, 0.2); put(S, 'rcsandbags', 30, -58, -0.2); put(S, 'rcsandbags', 33, -57, -0.5);
    put(S, 'exbricks', -19, 30, 0.4); put(S, 'lumber', 18, 12, 1.2); put(S, 'exbricks', 20, -30, 1);
    for (let i = 0; i < 3; i++) put(S, 'loudspeaker', -30 + i * 30, -60, 0);
  }
  if (S.dry) return;
  // the Grand Auditorium closes the axis of the ground
  C.auditorium(k, 0, 0, -80, 0, { s: 1.3 });
  for (const s of [-1, 1]) C.institute(k, s * 58, 0, -92, -s * 0.5, { w: 44, d: 14, floors: 3, style: 'campus', seed: s + 2, broken: old ? 0 : 0.15, detail: 0.5 });
  C.institute(k, -70, 0, 0, E, { w: 70, d: 14, floors: 3, style: 'campus', seed: 5, broken: old ? 0 : 0.2, detail: 0.5 });
  C.institute(k, 72, 0, -10, -E, { w: 64, d: 16, floors: 4, style: 'soviet', seed: 6, detail: 0.5 });
  C.institute(k, -20, 0, 96, PI, { w: 60, d: 14, floors: 3, style: 'grey', seed: 7, detail: 0.5 });
  C.institute(k, 50, 0, 90, PI, { w: 40, d: 12, floors: 2, style: 'campus', seed: 8, detail: 0.5 });
  model(k, 0, 0, 0, 0, m => {
    const R = rng(3);
    // lawn and paved approach before the auditorium
    m.c('flagstone', 0x8a8680).box(0, -0.1, -62, 16, 0.14, 12);
    for (const s of [-1, 1]) { C.hedge(m, s * 10, -60, s * 34, -60, { h: 0.9 }); m.c('grass', 0x5a6a34).box(s * 22, -0.1, -66, 26, 0.13, 10); }
    if (old) {
      // concrete terraces with a shelter over the middle
      const Cc = m.c('concrete', 0x8e8c86), Wd = m.c('satin', 0x3e5a6a);
      for (let i = 0; i < 6; i++) { Cc.box(38 + i * 1.1, 0, 0, 1.1, 0.45 * (i + 1), 50, 0.9 + (i % 2) * 0.08); for (let z = -24; z < 24; z += 8) if (Math.abs(z + 4) > 1) Wd.box(38 + i * 1.1, 0.45 * (i + 1), z + 4, 0.4, 0.06, 6.5, 1, 'b'); }
      Cc.box(44.3, 0, 0, 0.4, 3.8, 50);
      for (let z = -12; z <= 12; z += 6) { m.c('metal', 0x6a6e70).cyl(44, 0, z, 0.15, 7.5, 8); m.c('metal', 0x6a6e70).bar([44.5, 7.4, z], [37, 6.8, z], 0.15, 0.3); }
      m.c('corrugated', 0x5a6a70).bar([44.8, 7.65, 0], [36.8, 7.0, 0], 26, 0.08, 1, { side: [0, 0, 1] });
      m.c('concrete', 0x7a7874).box(-48, -0.1, 15, 16, 0.13, 60);
      m.at(37.44, 0, 18, -E, () => { Cc.box(0, 0, -0.1, 12.4, 1.5, 0.2); m.o().pic('s_sport', 0, 0.3, 0.01, 12, 1.12); });
      // low rail around the track
      const I = m.c('metal', 0x3a4a40);
      for (const s of [-1, 1]) { for (let z = -22; z <= 22; z += 2.75) I.cyl(s * 35.5, 0, z, 0.04, 1, 5); for (const y of [0.5, 1]) I.rod([s * 35.5, y, -22], [s * 35.5, y, 22], 0.03, 5); }
    } else {
      // a water tower and the chimneys of 1967
      const B = m.c('brick', 0x7a4a3a);
      B.lathe(-110, 0, -140, [[4, 0], [3, 22]], 16); m.c('concrete', 0x8a847a).lathe(-110, 22, -140, [[3, 0], [6, 3], [6, 8], [0.5, 11]], 16);
      for (const [x, z] of [[-120, -200], [160, -150]]) { B.lathe(x, 0, z, [[3.5, 0], [1.8, 45]], 12); }
    }
    for (let i = 0; i < 30; i++) { const a = R() * 6.28, r = R.range(150, 260), x = Math.cos(a) * r, z = Math.sin(a) * r, w = R.range(30, 50), h = R.range(10, 18); m.at(x, 0, z, Math.round(a / E) * E, () => { m.c('brick', R.pick([0x7a5040, 0x6e6a64, 0x8a6a58])).box(0, 0, 0, w, h, 13); m.at(0, h, 0, 0, () => C.gableRoof(m.c('rooftile', 0x4a4c50), m.c('brick', 0x7a5040), w, 13, 4, 0.5, true)); for (let f = 1; f < h - 2; f += 3.6) m.c('matte', 0x2a2c2e).box(0, f, 0, w - 3, 1.6, 13.1, 1, 'tblr'); }); }
  });
  if (old) T.skyline(k, { r0: 700, r1: 1500, n: 40, arc: [0.2, 1.8], h0: 30, h1: 70 });
}

// ---------------------------------------------------------------- the new planetarium: a curved glass hall with its workings dimly lit inside
export function planetariumHall(S) {
  const k = S.k;
  for (const s of [-1, 1]) { put(S, 'explanter', s * 12, 12); put(S, 'parkbench', s * 13, 6, -s * E); }
  put(S, 'exbin', 13, 3.5, -E); put(S, 'car', -13, -9, 1.4, { c: 0x3a4048 }); put(S, 'armillary', -24, -16, 0.5, { s: 1.6 });
  traffic(S, [[-40, 1, 12], [-46, -1, 13]], { n: 10, glow: 1.2 });
  if (S.dry) return;
  k.floor('paving', 0x808080, 0, 0, 0, 160, 70); k.floor('asphalt', 0x606060, 0, -0.05, 0, 1600, 1600, 2);
  road(S, -43, 14);
  model(k, 0, 0, 0, 0, m => {
    const R = rng(2), M = m.c('metal', 0x8a9098), D = m.c('concrete', 0x3a3c40), Gl = m.c('glass', 0x1a2430), In = m.c('satin', 0x6a7078);
    // the front bows outward in plan
    const W = 64, H = 20, zf = x => 17 + 6 * (1 - (x / (W / 2)) ** 2) * 0.6 - 3.6, n = 32;
    const lit = m.g(0.8, 0x6a90c0), warm = m.g(1.2, 0xffc890), cool = m.g(1.6, 0x90c0ff);
    for (let i = 0; i < n; i++) {
      const x0 = -W / 2 + i * W / n, x1 = x0 + W / n, z0 = zf(x0), z1 = zf(x1), h0 = H + 4 * Math.sin(i / n * PI), h1 = H + 4 * Math.sin((i + 1) / n * PI);
      // back wall glowing faintly, seen through the glass
      lit.q([x1, 0, 40], [x0, 0, 40], [x0, h0, 40], [x1, h1, 40], [0.5, 0.5, 0.12, 0.12]);
      M.bar([x0, 0, z0], [x0, h0, z0], 0.12, 0.3);
      for (let y = 0; y <= H; y += 2.5) M.bar([x0, y, z0], [x1, y, z1], 0.1, 0.2);
      M.bar([x0, h0, z0], [x1, h1, z1], 0.4, 0.6);
      // some panes are fritted, the rest left clear
      for (let j = 0; j < 8; j++) if (Math.abs(x0) > 6 && (j === 7 || (j + Math.floor(Math.abs(x0) / 2)) % 9 === 0)) Gl.q([x1, j * 2.5, z1], [x0, j * 2.5, z0], [x0, j * 2.5 + 2.5, z0], [x1, j * 2.5 + 2.5, z1], 0.6 + R() * 0.6);
      D.qn([x0, h0, z0], [x1, h1, z1], [x1, h1, 40], [x0, h0, 40], [0, 1, 0]);
      D.qn([x0, h0 - 0.1, z0], [x1, h1 - 0.1, z1], [x1, h1 - 0.1, 40], [x0, h0 - 0.1, 40], [0, -1, 0]);
      if (i % 4 === 0) { In.cyl(x0, 0, z0 + 3, 0.35, h0, 10); In.bar([x0, h0 - 0.5, z0], [x0, h0 - 0.5, 40], 0.4, 0.8); }
    }
    for (const s of [-1, 1]) D.box(s * W / 2, 0, 28.5, 0.6, H, 23.5);
    D.box(0, -0.2, 28, W, 0.3, 24);
    // inside: the sphere of the star theatre, ramps and galleries
    const prof = []; for (let i = 0; i <= 14; i++) { const a = -PI / 2 + i / 14 * PI; prof.push([Math.max(0.01, Math.cos(a) * 10), Math.sin(a) * 10]); }
    m.c('satin', 0x9aa4b0).lathe(-14, 11, 30, prof, 32);
    cool.lathe(-14, 11, 30, [[10.05, -0.15], [10.05, 0.15]], 32);
    for (let i = 0; i < 3; i++) { const y = 5 + i * 5; In.box(14, y, 32, 30, 0.5, 12, 1, ''); warm.box(14, y - 0.08, 26.2, 30, 0.08, 0.2, 0.7, 't'); M.box(14, y + 0.5, 26.1, 30, 1, 0.05, 1, 'tb'); }
    In.bar([-4, 0.3, 24], [10, 5.3, 25], 2.5, 0.4); In.bar([10, 5.3, 25], [-2, 10.3, 24], 2.5, 0.4);
    for (let i = 0; i < 9; i++) { const x = -26 + i * 6.5, y = R.range(8, 17); m.g(1.4, R.pick([0xffb070, 0x80b0ff, 0xffe0c0, 0xc08060])).ball(x, y, 24 + R() * 3, R.range(0.4, 1.1), 10); M.rod([x, y, 25], [x, H, 25], 0.02, 3); }
    // entrance
    D.box(0, 4.2, 15.5, 14, 0.5, 5, 1, ''); m.at(0, 0, 13.2, PI, () => m.o(1.5).pic('s_plan', 0, 5, 0.1, 6, 2));
    D.box(0, 4.7, 13.25, 6.4, 2.5, 0.1, 1, '');
    m.at(0, 0, zf(0) - 0.1, PI, () => m.o(1.2).pic('gdoor', 0, 0, 0, 6, 4));
    for (let i = -2; i <= 2; i++) warm.box(i * 2.5, 4.15, 15, 1, 0.05, 0.4, 1, 't');
    for (const s of [-1, 1]) { C.bed(m, s * 17, 4, 4, 16, { h: 0.6 }); C.hedge(m, s * 17, -3.5, s * 17, 11.5, { y: 0.5, h: 0.9, w: 3, seed: s }); }
  });
  S.light(0, 3, 13, 0xffc890, 16, 1, { p: 30 }); S.light(-14, 6, 15, 0x80a8ff, 18, 0.8, { p: 20 }); S.light(14, 6, 15, 0xffc890, 16, 0.6, { p: 15 });
  X.later(S, () => { const R = rng(3); for (let i = 0; i < 40; i++) { const x = (R() < 0.5 ? -1 : 1) * R.range(24, 70), z = R.range(-30, 10); X.plant(k, R.pick(['elm', 'locust']), x, 0, z, { s: R.range(0.8, 1.1), R, lod: Math.abs(x) < 35 ? 0 : 1 }); } });
  T.skyline(k, { r0: 200, r1: 900, n: 110, arc: [PI * 0.55, PI * 1.45], h0: 15, h1: 50, cores: [[250, -600, 250, 140]] });
}

// The control building of the Miyun array.
export function observatory(S, x, z) {
  const k = S.k;
  put(S, 'rctransformer', x - 4, z + 9, 0.3); put(S, 'rcyagi', x + 2, z - 2, 0.6, { y: 5.2, s: 0.6 }); put(S, 'groundcab', x + 9, z + 6, E); put(S, 'car', x + 12, z + 9, 0.2, { c: 0x8a8a88 });
  for (let i = 0; i < 6; i++) put(S, 'groundcab', 10.5, 12 - i * 32, -E, { s: 0.7 });
  if (S.dry) return;
  model(k, x, 0, z, E, m => {
    const R = rng(4), W = m.c('tile', 0xb8b4aa), T = m.c('concrete', 0x8a8884), F = m.c('metal', 0x8a8c90);
    m.foot(0, 0, 0, 16, 5, 10);
    T.box(0, -0.3, 0, 16.3, 0.9, 10.3);
    m.faces(16, 10, (len, s) => {
      const hs = [];
      if (s === 'f') { hs.push({ x: 0, y: 0.61, w: 2, h: 2.6, door: 1 }); for (const o of [-6, -3, 3, 6]) hs.push({ x: o, y: 1.6, w: 2.2, h: 1.8 }); }
      else if (s !== 'k') for (const o of [-2, 2]) hs.push({ x: o, y: 1.6, w: 2, h: 1.8 });
      W.wall(-len / 2, 0.6, len / 2, 4.6, 0, hs, 0.25);
      for (const o of hs) if (o.door) m.o(1.5).picf('gdoor', o, -0.22); else C.windowIn(m, o, { depth: 0.22, frame: F, trim: T, kind: R.pick(['win0', 'win2', 'win4']), glow: s === 'f' ? 2.2 : 0, sur: 0, bars: [3, 2], shade: [1.2, 1.05, 0.85] });
    });
    T.box(0, 4.6, 0, 16.8, 0.6, 10.8, 1, '');
    m.o().pic('s_obs', 0, 3.75, 5.03, 4.4, 0.8);
    T.box(0, 3.4, 5.9, 3.6, 0.2, 1.8, 1, 'k'); T.box(0, -0.2, 5.8, 3.4, 0.8, 1.6); C.steps(T, 0, 0, 6.6, 3, 0.6, { cheeks: false });
    m.g(4, 0xffd8a0).box(0, 3.35, 6, 0.8, 0.05, 0.3, 1, 't');
    for (const o of [-4.5, 4.5]) { m.c('satin', 0xb0aea8).box(o, 0.8, 5.2, 0.8, 0.55, 0.3, 1, 'k'); m.o().pic('ac', o, 0.8, 5.36, 0.8, 0.55); }
    // cable trays leaving for the array
    m.c('metal', 0x777777).box(0, 0.3, -5.2, 12, 0.2, 0.4, 1, '');
  });
}

// ---------------------------------------------------------------- outside the abandoned canteen
export function factoryYard(S) {
  const k = S.k;
  for (let i = 0; i < 4; i++) put(S, 'excone', -10 + i * 2.5, 6 + (i % 2) * 0.3);
  put(S, 'exjersey', -13, 6, 1.3); put(S, 'dumpster', -16, -11, 0.1); put(S, 'barrel', 15, -11); put(S, 'barrel', 15.8, -11.6); put(S, 'barrel', -14, -12.5);
  put(S, 'rubble', 22, -6, 1); put(S, 'exbricks', -20, 2, 0.5); put(S, 'container', 24, 6, 0.3, { c: 0x3a4a5a }); put(S, 'van', -12, -4, 1.2, { c: 0x2a3448 }); put(S, 'generator', 16, 2, 0.5);
  put(S, 'inworklight', -5, -6, 0.8); put(S, 'inworklight', 6, -7, -0.7);
  if (S.dry) return;
  k.floor('concrete', 0x707070, 0, 0, 0, 140, 140); k.floor('asphalt', 0x606060, 0, -0.05, 0, 1200, 1200, 2);
  model(k, 0, 0, -14, 0, m => {
    const R = rng(7), B = m.c('brick', 0x7a4c3e), T = m.c('concrete', 0x7e7c78), F = m.c('metal', 0x3a3e40), Rf = m.c('corrugated', 0x5a5c5e);
    const W = 48, D = 20, H = 9, n = 8, b = W / n;
    m.foot(0, 0, -D / 2, W, H, D);
    const hs = [];
    for (let i = 0; i < n; i++) { const x = -W / 2 + (i + 0.5) * b; if (i === 3 || i === 4) hs.push({ x, y: 0.01, w: 4, h: 4.2, door: i }); else hs.push({ x, y: 1.4, w: 4.2, h: 2.6 }); hs.push({ x, y: 5.4, w: 4.2, h: 2.6 }); }
    B.wall(-W / 2, 0, W / 2, H, 0, hs, 0.4);
    for (const o of hs) {
      if (o.door) { if (o.door === 3) { m.g(0.5, 0xc8d8e8).q([o.x - 2, 0, -0.38], [o.x + 2, 0, -0.38], [o.x + 2, 4.2, -0.38], [o.x - 2, 4.2, -0.38], [1, 1, 0.3, 0.3]); m.o().pic('shutter', o.x, 3.0, -0.3, 4, 1.2); } else m.o().picf('shutter', o, -0.35); continue; }
      const on = R() < 0.25; C.windowIn(m, o, { depth: 0.38, frame: F, trim: T, kind: on ? 'win0' : R.pick(['win0', 'win7', 'win6', 'win0']), glow: on ? 1.6 : 0, sur: 0, bars: [6, 4], shade: on ? [0.9, 1, 1.1] : 1 });
    }
    for (let i = 0; i <= n; i++) T.box(-W / 2 + i * b, 0, 0.2, 0.7, H, 0.4, 1, 'kb');
    T.box(0, 4.6, 0.15, W, 0.4, 0.3, 1, 'k'); T.box(0, H - 0.3, 0.2, W + 0.6, 0.5, 0.5, 1, 'k'); T.box(0, 0, 0.05, W, 0.8, 0.1, 0.8, 'kb');
    m.o().pic('s_works', -15, 4.35, 0.32, 4, 1);
    T.box(-3, 4.4, 1.2, 12, 0.25, 2.4, 1, 'k');
    B.box(0, 0, -D / 2 - 0.3, W, H, D - 0.6, 1, 'bf');
    // sawtooth roof
    for (let i = 0; i < 6; i++) { const x = -W / 2 + i * 8; Rf.qn([x, H, 0], [x + 8, H + 3.5, 0], [x + 8, H + 3.5, -D], [x, H, -D], [-1, 2, 0]); for (const z of [0, -D]) B.tn([x, H, z], [x + 8, H, z], [x + 8, H + 3.5, z], [0, 0, z ? -1 : 1]); m.c('glass', 0x202830).qn([x + 8, H, 0], [x + 8, H, -D], [x + 8, H + 3.5, -D], [x + 8, H + 3.5, 0], [1, 0, 0]); }
    // pipework
    const P = m.c('rust', 0x5a4034);
    P.tube([[-W / 2, 4.9, 0.8], [W / 2, 4.9, 0.8]], 0.22, 8); P.tube([[9, 0, 0.8], [9, 4.9, 0.8]], 0.18, 8); P.tube([[-21, 0, 0.8], [-21, H + 1, 0.8]], 0.3, 8);
    // chimneys with bands and ladders
    for (const [x, z, h] of [[-40, -26, 55], [-30, -46, 45], [40, -36, 60]]) {
      B.lathe(x, 0, z, [[3.4, 0], [2, h]], 16);
      for (let j = 0; j < 6; j++) { const y = h - 18 + j * 3, r = lerp(3.4, 2, y / h) + 0.03; m.c('concrete', j % 2 ? 0xb8b4ac : 0x8a2a20).lathe(x, y, z, [[r, 0], [r - 0.08, 3]], 16); }
      T.lathe(x, h - 1, z, [[2, 0], [2.4, 0.3], [2.4, 1], [1.8, 1]], 16); m.g(6, 0xff2010).ball(x, h + 0.6, z, 0.4, 6);
      F.rod([x + 3.6, 0, z], [x + 2.3, h, z], 0.08, 4);
    }
    // sheds either side
    for (const s of [-1, 1]) m.at(s * 42, 0, 14, -s * E, () => { Rf.box(0, 0, -8, 30, 8, 16, 0.8); m.at(0, 8, -8, 0, () => C.gableRoof(Rf, Rf, 30, 16, 3)); for (const o of [-8, 8]) m.o().pic('shutter', o, 0, 0.03, 5, 5); });
  });
  S.light(-5, 2.6, -5.5, 0xd8e8ff, 10, 1, { p: 14 }); S.light(6, 2.6, -6.5, 0xd8e8ff, 10, 1, { p: 14 }); S.light(-3, 3, -12, 0xc8d8e8, 10, 0.8, { p: 12 });
  T.skyline(k, { r0: 300, r1: 900, n: 60, h0: 20, h1: 60 });
}

// Gantries, guard rails and hoardings of the expressway north.
export function expressway(S) {
  const k = S.k;
  if (S.dry) return;
  model(k, 0, 0, 0, 0, m => {
    const G = m.c('metal', 0x8a8e92);
    for (let z = -150, i = 0; z > -1200; z -= 300, i++) {
      for (const s of [-1, 1]) { G.cyl(s * 10, 0, z, 0.25, 9, 10); m.c('concrete', 0x8a8884).box(s * 10, -0.5, z, 1, 1.2, 1); }
      for (const [y, o] of [[7.6, -0.4], [7.6, 0.4], [8.6, 0]]) G.rod([-10, y, z + o], [10, y, z + o], 0.08, 5);
      for (let x = -10; x < 10; x += 1.25) for (const o of [-0.4, 0.4]) { G.rod([x, 7.6, z + o], [x + 0.6, 8.6, z], 0.04, 3); G.rod([x + 0.6, 8.6, z], [x + 1.25, 7.6, z + o], 0.04, 3); }
      G.box(4, 6.6, z + 0.5, 6.2, 2.45, 0.1, 1, ''); m.o().pic(i < 2 ? 's_road' : 's_road2', 4, 6.7, z + 0.56, 6, 2.25);
    }
    for (const s of [-1, 1]) for (let z = 100; z > -1300; z -= 6) G.box(s * 9.1, -0.3, z, 0.12, 1.1, 0.12, 1, 'b');
    const R = rng(4);
    for (let z = -250; z > -1300; z -= 350) m.at((R() < 0.5 ? -1 : 1) * 40, 0, z, 0.3, () => { G.cyl(0, 0, 0, 0.6, 12, 8); G.box(0, 12, 0.4, 16.4, 8.4, 0.5, 1, ''); m.o().pic(R() < 0.5 ? 'billboard' : 'billboard2', 0, 12.2, 0.67, 16, 8); });
  });
}
