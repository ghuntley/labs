// Campuses, forests, villages and the places between.
import { shader, fxMesh, ADD, PI, N, E, W, face, THREE, pine, fern, block, works, skyline, streetlamp, motes, smoke, smooth, rng, damp, win, gap, frame, item, beams, crowd, CIV, hall, boulder, swarm, flock, curtain, flags } from './common.js';
import { Kit } from '../gfx/kit.js';
import { slicedShip } from './slices.js';
import * as X from './exteriors_kit.js';
import * as A from './exteriors_arch.js';
import * as PAL from './exteriors_palace.js';
import * as SET from './exteriors_sets.js';
import * as WORKS from './exteriors_works.js';

const WARM = 0xffc890;
const GUARDS = ['guardm', 'guard', 'soldier67', 'corpsf', 'magang', 'cadre'];
// A piece of scenery that moves as one.
function mover(S, build) {
  const k = new Kit({ chunk: 1000 }); k.dry = S.dry; k.lo = S.k.lo; build(k); for (const n of k.need) S.k.need.add(n);
  X.adopt(S, k);
  const g = new THREE.Group(); S.after(() => { k.build(g); S.group.add(g); }); return g;
}

// The sports ground at Tsinghua.
function ground(S, era) {
  const k = S.k, old = era === 'late', F = [];
  // a running track of cinders around a beaten earth field; years later grass has crept back over it
  const oval = (x, z) => Math.hypot(x, Math.max(0, Math.abs(z) - 22)) - 27; // < 0 inside the field
  const worn = old ? [new X.Path([[-30, 30], [-8, 12], [0, -6], [6, -30], [30, -52]], 1.3, { soft: 1.6, k: 0.85 }), new X.Path([[28, 20], [4, -4], [-28, -30]], 1.0, { soft: 1.6, k: 0.6 })]
    : [new X.Path([[2, 60], [1, 30], [0, 10], [0, -8]], 6, { soft: 3 })];
  X.land(S, {
    id: old ? 'pitch' : 'field', core: [-70, -80, 70, 80], step: 4, ext: 900, grow: 1.3, texel: 0.3, like: 'dirt', paths: worn,
    layers: old ? [{ n: 'turf', to: 0x80765a }, { n: 'meadow', to: 0x66683e }, { n: 'packed', to: 0x7a6c5c }, { n: 'cinder', to: 0x6a4a40 }, 'rock']
      : [{ n: 'packed', to: 0x8a7660 }, { n: 'soil', to: 0x6e5c4a }, { n: 'packed', to: 0x6a5a4a }, { n: 'cinder', to: 0x74483a }, 'rock'],
    cover: old ? 0.35 : 0.35, wet: 0.4, sharp: 0.5,
    paint: (x, z, y, o) => {
      const d = oval(x, z);
      o[2] = smooth(-0.3, 0.3, d) * smooth(8.3, 7.7, d) * (old ? 0.75 + 0.3 * X.fbm(x * 0.2, z * 0.2) : 1);
      if (old) { o[1] = Math.max(o[1], smooth(7, 2, Math.hypot(x, (Math.abs(z) - 42) * 1.3)) * 0.9, smooth(5, 1, Math.hypot(x, z)) * 0.5); }
      else { o[1] = Math.max(o[1], smooth(26, 12, Math.hypot(x, (z + 2) * 1.4)) * 0.8); o[0] = smooth(8, 14, d) * 0.6; }
    },
    vert: (x, z, y, ny, o) => { o[0] = 0.6; },
    glsl: `{ // lane lines and pitch markings in lime, mostly scuffed away
      float od = length(vec2(lp.x, max(abs(lp.y) - 22.0, 0.0))) - 27.0, aa = max(fwidth(od), 0.01);
      float ln = (1.0 - smoothstep(0.04, 0.04 + aa, abs(fract(od / 1.25 + 0.5) - 0.5) * 1.25)) * step(-0.1, od) * step(od, 7.6);
      vec2 pq = abs(lp); float pm = min(min(abs(pq.x - 24.0) + step(46.0, pq.y) * 9.0, abs(pq.y - 46.0) + step(24.0, pq.x) * 9.0), min(abs(lp.y) + step(24.0, pq.x) * 9.0, abs(length(lp) - 9.0)));
      pm = min(pm, min(abs(pq.x - 16.0) + step(pq.y, 32.0) * 9.0 + step(46.0, pq.y) * 9.0, abs(pq.y - 32.0) + step(16.0, pq.x) * 9.0));
      ln = max(ln, 1.0 - smoothstep(0.05, 0.05 + aa, pm)) * min(1.0, 0.12 / aa);
      col = mix(col, vec3(0.55, 0.53, 0.5), ln * ${old ? '0.16' : '0.3'} * smoothstep(0.35, 0.6, n4.r * 0.6 + n1.g * 0.5)); }`,
  });
  X.range(S, { r0: 900, r1: 2600, h: 260, arc: [PI * 0.9, PI * 1.75], kind: 'range', canopy: 0.6, canopyC: 0x3a4030, seed: 2 });
  SET.campusGrounds(S, old);
  // poplars and scholar trees ring the ground
  X.later(S, () => {
    const R = rng(21), turn = () => (old ? R.range(0.2, 0.75) : 0), put = (sp, x, z, s, lod) => X.plant(k, sp, x, 0, z, { s, R, lod, turn: sp === 'oldpine' ? 0 : turn() });
    for (let z = -56; z <= 56; z += 8) for (const s of [-1, 1]) { if (old && s > 0 && Math.abs(z) < 28) continue; put(R() < 0.6 ? 'poplar' : 'locust', s * ((old && s < 0 && z > -16 ? 58 : 40) + R() * 3) + (old && s > 0 ? 6 : 0), z + R.range(-1, 1), R.range(0.9, 1.2), Math.abs(z) < 30 ? 0 : 1); }
    for (let x = -52; x <= 52; x += 6.5) put('poplar', x + R.range(-1, 1), 66 + R.range(-1.5, 1.5), R.range(1, 1.3), 1);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(i % 2 ? 'oldpine' : 'elm', s * (30 + i * 7), -64 + R.range(-1, 1), R.range(0.9, 1.2), 1);
    for (let i = 0; i < 260; i++) { const x = R.range(-300, 300), z = R.range(-300, 300); if (Math.abs(x) < 75 && Math.abs(z) < 105) continue; put(R.pick(['poplar', 'elm', 'locust']), x, z, R.range(1, 1.5), 3); }
  });
  if (old) {
    const infield = (x, z) => (x < -39.5 && z > -15.5 && z < 45.5) || (x > 37 && Math.abs(z) < 25.5) ? 0 : smooth(0.5, -1.5, oval(x, z)) + smooth(8, 10, oval(x, z)) * 0.8;
    X.cover(S, { box: [-48, -64, 48, 64], n: 50000, h: [0.12, 0.3], wide: 1.5, at: (x, z) => Math.min(1, infield(x, z)) * (0.35 + 0.65 * X.patchy(0.1, 0.35, 0.6)(x, z)), c0: [1.25, 1.1, 0.85], c1: [1.6, 1.3, 0.85], vary: (x, z) => X.fbm(x * 0.1, z * 0.1, 2), fade: 60 });
    X.cover(S, { box: [-48, -64, 48, 64], n: 9000, cell: X.CELL.dry, h: [0.2, 0.5], wide: 1.3, at: (x, z) => Math.min(1, infield(x, z) + 0.1) * X.patchy(0.12, 0.5, 0.65, 7)(x, z), c0: [0.8, 0.78, 0.7], seed: 3 });
    X.cover(S, { box: [-40, -60, 40, 60], n: 2000, cell: X.CELL.weeds, h: [0.2, 0.35], at: (x, z) => (oval(x, z) < 0 ? X.patchy(0.2, 0.55, 0.7, 2)(x, z) : 0), seed: 4 });
    return F;
  }
  // the platform, knocked together from planks and hung with cloth
  k.box('planks', 0xcccccc, 0, 0, -14, 14, 1.2, 6);
  curtain(S, 0, 0.05, -10.9, 14, 1.12, 0x8a1410, { fold: 0.35, depth: 0.05 });
  WORKS.platform(S);
  for (const s of [-1, 1]) { F.push([s * 8.5, 0, -12, 6, 0xb01810]); S.prop('loudspeaker', s * 11, -12, 0, undefined, { solid: false }); }
  k.box('fabric', 0x5a5a52, 0, 1.2, -17.1, 13.6, 5.8, 0.05);
  curtain(S, 0, 1.2, -16.98, 13.6, 5.6, 0x6e1c18, { fold: 0.6, depth: 0.1 });
  S.pic('banner', 0, 6.1, -16.72, 12); S.pic('banner', 0, 6.1, -17.15, 12, PI, { v: 2 });
  for (const s of [-1, 1]) { S.pic('banner2', s * 5.8, 3.4, -16.74, 0.8, 0, { v: s + 2 }); S.stairs('planks', 0xcccccc, -15, s * 9.5, s * 7, 1.6, 0, 1.2, { axis: 'x', walk: false }); }
  // scaffolding behind the backdrop and a microphone at the front
  if (!S.dry) {
    for (let i = -2; i <= 2; i++) { k.box('wood', 0x887766, i * 2.6, 0, -17.3, 0.12, 6.9, 0.12); k.rod('wood', 0x887766, [i * 2.6, 5, -17.3], [i * 2.6, 0, -20], 0.05); }
    for (const y of [3, 5]) k.box('wood', 0x887766, 0, y, -17.4, 13.6, 0.1, 0.08, { skip: '' });
    k.cyl('metal', 0x333333, 0.75, 1.2, -11.9, 0.14, 0.03, { n: 10 }); k.cyl('metal', 0x777777, 0.75, 1.2, -11.9, 0.012, 1.45, { n: 5 }); k.rod('metal', 0x444444, [0.75, 2.65, -11.9], [0.68, 2.72, -12.05], 0.025);
  }
  S.solid(0, -14, 14, 6);
  for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * 24, z = -20 + (i >> 1) * 16; k.box('planks', 0xbbbbbb, x, 0.35, z, 0.15, 2.25, 8); S.pic('dazibao', x - Math.sign(x) * 0.09, 1.5, z, 4, -Math.sign(x) * E, { v: i }); S.pic('dazibao', x - Math.sign(x) * 0.09, 1.5, z + 2.5, 3, -Math.sign(x) * E, { v: i + 7 }); }
  for (const x of [-11.7, -3.9, 3.9, 11.7]) S.pic('banner2', x, 9.5, -73.4, 1.4, 0, { v: Math.round(x + 20) });
  S.pic('banner', 0, 17.95, -73.0, 18, 0, { v: 3 });
  X.cover(S, { box: [-50, -66, 50, 70], n: 14000, h: [0.15, 0.4], wide: 1.4, at: (x, z) => { const d = oval(x, z); return d > 8.5 ? 0.7 : d < -0.5 ? smooth(-8, -1, d) * X.patchy(0.15, 0.4, 0.6)(x, z) : 0; }, c1: [1.2, 1.1, 0.8] });
  X.strew(S, 150, [-26, -40, 26, 45], (x, z, R) => X.stoneAt(S, R, x, 0, z, R.range(0.03, 0.09), { c: 0xa89888, sy: 0.7 }));
  return F;
}
const mob = (S, x0, z0, x1, z1, n, o = {}) => crowd(S, n, x0, z0, x1, z1, { at: [0, -14], bodies: GUARDS, cheer: 0.22, clips: ['idle', 'angry', 'crossed', 'listen'], stances: ['idle', 'crossed', 'angry', 'behind', 'listen', 'idle2'], raised: ['fist', 'fistL'], dye: 0.35, gap: 0.55, ...o });
const REDS = [0xb01810, 0xa01410, 0xc02018, 0x981410];

function compound(S, night) {
  S.setMood(night ? 'night' : 'overcast', night ? { wet: 0.45, fog: 0.004, stars: 0.8, cloud: 0.2 } : { fog: 0.0016, wet: 0.05, sunK: 2.4, el: 30, az: 40, sun: '#fff0e0', cloud: 0.7, disc: 0.3, top: '#6a7888', hor: '#b8bcc0' });
  S.zone(-10, -8, 10, 10);
  SET.compoundYard(S, night);
  for (const s of [-1, 1]) S.extra('trooper', s * 4, -9, 0, 'guard');
  S.prop('santana', 6, 4, 2.8); S.prop('car', -7, 3, 0.3, 0x3a4430); S.prop('lorry', -16, -3, 1.5, undefined, { solid: false });
  streetlamp(S, -9, -7.5, 0.6, night); streetlamp(S, 9, -7.5, -0.6, night);
  flags(S, [[14, 0, -9, 9.6, 0xc01810]], { pole: 0x999999 });
  S.start(-0.8, 0, E); S.mark('a', 1, -0.3, W);
  S.L.amb = night ? 'night' : 'city'; S.cam('open', [-6, 2.2, 8], [1, 2, -4], 48);
}

function loess(S, felled) {
  S.setMood(felled ? 'golden' : 'day', felled ? { az: 285, el: 13, fog: 0.0011, fall: 0.006, sunK: 3.0, sun: '#ffc8a0', top: '#34486e', hor: '#c8b0a0', glow: '#ffa070', glowK: 0.3, fogC: '#9894a4', sat: 0.95, exp: 1.2, rays: 0.3, amb: 0.6, env: 1.3 }
    : { az: 75, el: 30, fog: 0.0011, fall: 0.004, top: '#3a6aa0', hor: '#d8d0c0', fogC: '#c4c4c0', sun: '#fff0dc', sunK: 3.6, exp: 1.0, amb: 0.5, cloud: 0.4 });
  // the grove stands on a rise to the north; this is the ground people walk on
  const g = (x, z) => smooth(10, -22, z) * 7;
  S.zone(-12, -40, 12, 26, 0, 0, 'z', { fn: g });
  const trail = new X.Path([[4, 70], [0, 40], [2, 20], [-3, 0], [1, -14], [1, -25]], 2.2, { soft: 0.9 });
  const grove = (x, z) => smooth(1.08, 0.85, Math.hypot(x / 44, (z + 46) / 31) + (X.fbm(x * 0.06, z * 0.06) - 0.5) * 0.5);
  // after the felling only a ragged core of the wood is left standing
  const left = (x, z) => (felled ? smooth(0.62, 0.5, Math.hypot((x + 14) / 40, (z + 62) / 22) + (X.fbm(x * 0.1, z * 0.1) - 0.5) * 0.6) : 1);
  const drag = felled ? [new X.Path([[0, -20], [14, -30], [30, -40], [50, -44]], 3, { ruts: 0.8 }), new X.Path([[-2, -18], [-16, -26], [-30, -30], [-50, -26]], 3, { ruts: 0.8 })] : [];
  // side paths to the caves and the farmyard
  const lanes = [new X.Path([[1.5, 18], [-8, 16], [-15, 15]], 1.6, { soft: 1, k: 0.8 }), new X.Path([[1.5, 16], [10, 15], [17, 14]], 1.6, { soft: 1, k: 0.8 })];
  const yards = (x, z) => Math.max(smooth(9, 4, Math.hypot((x + 15) * 1.2, (z - 15) * 0.4)), smooth(12, 6, Math.hypot(x - 21, z - 9)), smooth(5, 2.5, Math.hypot(x - 9, z - 20)), smooth(4, 2, Math.hypot(x, z - 21)));
  // rough grass on the open ground, thinning toward the trail
  const sward = (x, z) => (1 - yards(x, z)) * smooth(1.5, 5, trail.dist(x, z)) * (0.25 + 0.75 * smooth(0.38, 0.6, X.fbm(x * 0.09 + 2, z * 0.09, 3)));
  // where the hillsides have been cut into terraces
  const terraced = (x, z) => { const r = Math.hypot(x, (z + 10) * 0.8); return smooth(70, 120, r) * smooth(900, 600, r) * smooth(0.4, 0.5, X.fbm(x * 0.006 + 11, z * 0.006, 3)); };
  const G = X.land(S, {
    id: felled ? 'felled' : 'loess', core: [-50, -80, 50, 50], step: 1.5, ext: 1800, grow: 1.055, like: 'dirt', likeC: 0xe0c8a0,
    shape: () => {
      const soft = X.softForm('loess', 4), worn = X.softForm('hills', 3);
      return (x, z) => {
        const d = X.away(S, x, z), base = g(x, z);
        if (d <= 0) return base;
        // the knoll falls away behind the grove into a gully
        const knoll = base * (1 - smooth(70, 130, -z + Math.abs(x) * 0.3)) * (1 - smooth(45, 100, Math.abs(x)));
        const r = Math.hypot(x, (z + 10) * 0.8);
        const small = smooth(1, 12, d) * (X.fbm(x * 0.05, z * 0.05) - 0.45) * 3;
        // the bluff the caves are cut into runs the length of the valley side
        const off = Math.abs(z - 15), face = -21.5 - Math.max(0, off - 12) * 0.45 - (X.fbm(z * 0.05, 5.5) - 0.4) * 14 * smooth(14, 30, off);
        const run = smooth(-35, -5, z) * smooth(110, 60, z);
        const bank = (smooth(face + 0.5 - smooth(14, 30, off) * 6, face - 6 - smooth(14, 30, off) * 8, x) * (8 + 5 * X.fbm(z * 0.03, x * 0.03)) + smooth(face - 6, face - 90, x) * 30) * run;
        // rounded loess ridges with gullies between them
        const f = soft(x, z, 1000, 0.13, 0.4), fine = X.form('loess', x, z, 1000, 0.13, 0.4), f2 = worn(x, z, 700, 0.5, 0.1);
        const dome = smooth(0.15, 0.85, f) * 0.65 + fine * 0.35;
        // lower behind the grove, where the swallows are watched
        const gapN = smooth(1.1, 0.1, Math.abs(x - 6) / Math.max(1, -z - 26)) * smooth(-60, -200, z);
        let far = smooth(70, 400, r) * (20 + 125 * dome) * (1 - gapN * 0.3) + smooth(20, 100, r) * (f2 - 0.4) * 12 + smooth(450, 1300, r) * 170 * worn(x, z, 3000);
        const t = far / 6, terr = (Math.floor(t) + smooth(0.6, 1, t - Math.floor(t))) * 6;
        far += (terr - far) * terraced(x, z) * 0.8;
        const gully = -smooth(90, 160, r) * smooth(300, 170, r) * 10 * (1 - f);
        const yard = Math.max(smooth(14, 6, Math.hypot(x - 23, z - 9)), smooth(16, 8, Math.hypot((x + 14) * 1.5, (z - 15) * 0.6)), x < -14 ? smooth(-30, -5, z) : 0);
        return knoll + (small + far + gully) * (1 - yard) * smooth(0, 10, d) * (1 - smooth(0.2, 0.8, grove(x, z)) * 0.85) + Math.max(0, bank - knoll) * (1 + (f2 - 0.5) * 0.5) + (x < -14 ? smooth(-30, -5, z) * far : 0);
      };
    },
    layers: [{ n: 'loess', to: 0xc4a67c }, { n: 'cracked', to: 0xb49a72 }, { n: 'packed', to: 0xa48a68 }, felled ? { n: 'turf', to: 0x84785a } : { n: 'turf', to: 0x7c7a48 }, { n: 'loesswall', to: 0xb89a70, t: 12 }], cover: 0.2, slope: 0.7, paths: [trail, ...lanes, ...drag], macro: 0.16, strata: 0.4, inside: true,
    far: { d0: 50, d1: 350, k: 8 },
    paint: (x, z, y, o) => {
      const w = grove(x, z);
      o[2] = Math.max(felled ? w * (0.3 + 0.5 * X.fbm(x * 0.2, z * 0.2)) : w * (0.55 + 0.6 * X.fbm(x * 0.15, z * 0.15)), sward(x, z) * (felled ? 0.6 : 0.85));
      o[0] = smooth(0.58, 0.72, X.fbm(x * 0.05 + 7, z * 0.05)) * 0.6;
      o[1] = Math.max(o[1], smooth(7, 3, Math.hypot((x + 16) * 1.3, (z - 15) * 0.35)) * 0.7);
    },
    vert: (x, z, y, ny, o, c) => {
      const f = X.flowAt('loess', x, z, 1000, 0.13, 0.4), n = X.fbm(x * 0.02, z * 0.02), r = Math.hypot(x, z);
      // scrub holds the gullies and the gentler slopes
      o[1] = Math.max(grove(x, z) * 0.8, smooth(40, 90, r) * X.clamp((n - 0.45) * 2.2 + (f - 0.45) * 1.5, 0, 0.7) * (1 - terraced(x, z) * 0.5));
      o[2] *= X.clamp(1.2 - f * 0.8, 0.7, 1);
      c.multiplyScalar(0.9 + 0.2 * n);
    },
    glsl: `{ // contour terraces on the far slopes, each strip sown differently
      float rr = length(vec2(lp.x, (lp.y + 10.0) * 0.8));
      float tw = smoothstep(70.0, 130.0, rr) * (1.0 - smoothstep(700.0, 1300.0, rr)) * smoothstep(0.42, 0.55, n3.r * 0.8 + n2.r * 0.3) * (1.0 - smoothstep(0.97, 0.995, lN.y));
      float ty = (vW.y + n2.r * 3.0) / 3.0, ti = floor(ty), tf = fract(ty), fw = fwidth(ty);
      float hsh = fract(sin(ti * 12.9898 + floor(n3.g * 6.0) * 7.1) * 43758.5453);
      vec3 crop = hsh < 0.25 ? vec3(0.2, 0.19, 0.08) : hsh < 0.6 ? vec3(0.36, 0.28, 0.13) : hsh < 0.8 ? vec3(0.24, 0.17, 0.1) : vec3(0.2, 0.2, 0.09);
      float riser = smoothstep(0.62, 0.7, tf) * (1.0 - smoothstep(0.95, 1.0, tf));
      vec3 tc = mix(crop * (0.8 + 0.4 * n4.r), col * 0.72, riser);
      tc = mix(tc, mix(vec3(0.24, 0.21, 0.1), col * 0.85, 0.4), smoothstep(0.25, 0.7, fw));
      col = mix(col, tc, tw * ${felled ? '0.5' : '0.7'});
      bn.y += tw * (riser - 0.3) * -0.8 * (1.0 - smoothstep(0.25, 0.7, fw)); }`,
  });
  const h = (x, z) => G.h(x, z);
  // cave dwellings cut into the bluff, and more along the far side of the gully
  A.yaodong(S.k, -17.5, 0, 15, E, { n: 4, lit: felled ? 0.6 : 0 });
  A.farmhouse(S.k, 20, 0, 14, -E, { w: 8, d: 5, lit: felled ? 1 : 0, seed: 2 });
  A.farmhouse(S.k, 27, 0, 2, -E - 0.3, { w: 6, d: 4.5, roof: 'thatch', rc: 0xcccccc, seed: 5 });
  WORKS.rick(S.k, 17, 0, 24, 1); S.prop('cart', 9, 20, 0.5);
  WORKS.loessYard(S, felled);
  const R = rng(12), clear = (x, z) => Math.hypot(x - 1, z + 26) < 5 || Math.hypot(x + 6, z + 32) < 5;
  // the same trunks stand, solid, where they always did inside the walkable ground
  const keep = [];
  if (!felled) { const Q = rng(3); for (let i = 0; i < 260; i++) { const x = Q.range(-40, 40), z = Q.range(-75, -16), sc = 0.55 * Q.range(0.8, 1.3); Q(); if (clear(x, z)) continue; if (S.L.zoneAt(x, z, 1)) { if (trail.dist(x, z) < 1.6) continue; S.solid(x, z, 0.6 * sc, 0.6 * sc); keep.push([x, z, sc]); } } }
  const sp = R => { const q = R(); return q < 0.72 ? 'young' : q < 0.84 ? 'poplar' : 'locust'; };
  const size = (n, R) => (n === 'young' ? R.range(0.9, 1.4) : n === 'poplar' ? R.range(0.4, 0.55) : R.range(0.5, 0.65)) * (felled ? 1.25 : 1);
  X.later(S, () => {
    const Q = rng(77), k = S.k, fresh = Q => { const v = Q.range(1.1, 1.5); return [v * Q.range(1.0, 1.25), v * 1.1, v * 0.9]; };
    for (const [x, z, sc] of keep) { X.plant(k, 'young', x, h(x, z) - 0.05, z, { s: sc * 1.9, R: Q, lod: 0, c: fresh(Q) }); G.blob(x, z, 2, 3, 0.3); }
    let n = 0;
    for (let i = 0; i < 700; i++) {
      const x = Q.range(-46, 46), z = Q.range(-80, -14), name = sp(Q), sc = size(name, Q), r = Q();
      if (grove(x, z) < 0.5 || clear(x, z) || X.away(S, x, z) < 1.2) continue;
      if ((i % 2) && k.lo) continue;
      const d = X.away(S, x, z);
      if (left(x, z) > 0.5) { if (r < 0.75) { X.plant(k, name, x, h(x, z) - 0.1, z, { s: sc, R: Q, c: fresh(Q), lod: n++ < (k.lo ? 10 : 30) && d < 12 ? 0 : d < 25 ? 1 : 2 }); G.blob(x, z, 2.5, 3, 0.3); } }
      else if (r < 0.6) {
        X.stumpAt(k, x, h(x, z), z, Q.range(0.07, 0.13), Q.range(0.2, 0.5), { bark: 'darkbark', seed: i });
        if (r < 0.12) { const a = Q() * 6.28, L = Q.range(3, 5), ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L; X.log(k, [x + Math.cos(a) * 0.4, h(x, z) + 0.12, z + Math.sin(a) * 0.4], [ex, h(ex, ez) + 0.1, ez], 0.11, 0.05, { bark: 'darkbark', n: 6 }); X.slash(k, Q, ex, h(ex, ez), ez, 1.1, { cell: X.CELL.locust, turn: 0.3, n: 8 }); }
      }
    }
  });
  if (!felled) {
    X.later(S, () => {
      // this spring's planting, each sapling in a crescent pit that catches the rain
      const Q = rng(5);
      A.model(S.k, 0, 0, 0, 0, m => {
        const E2 = m.c('dirt', 0xa88c68);
        for (let j = 0; j < 5; j++) for (let i = 0; i < 14; i++) {
          const x = -24 + i * 3.6 + (j % 2) * 1.8 + Q.range(-0.8, 0.8), z = -13 + j * 3.8 + Math.sin(i * 0.5) * 1.5 + Q.range(-0.8, 0.8), sc = Q.range(0.32, 0.5) * (1 - j * 0.08), r = Q();
          if (trail.dist(x, z) < 2.8 || r < j * 0.15 || yards(x, z) > 0.1 || (x < -12 && z > -12)) continue;
          const y = h(x, z);
          X.plant(S.k, 'young', x, y, z, { s: sc, R: Q, lod: Math.abs(x) < 12 ? 0 : 1, c: [1.2, 1.25, 1.0] }); G.blob(x, z, 0.9, 1, 0.75); G.blob(x, z, 0.8, 3, 0.35);
          X.log(S.k, [x + 0.15, y - 0.1, z], [x + 0.12, y + 1.3, z], 0.018, 0.012, { bark: 'greybark', n: 4 });
          const arc = []; for (let a = 0; a <= 8; a++) { const t = 0.1 + a / 8 * (PI - 0.2), px = x + Math.cos(t) * 0.75, pz = z + Math.sin(t) * 0.75; arc.push([px, h(px, pz) - 0.02, pz]); }
          E2.tube(arc, t => 0.03 + 0.1 * Math.sin(t * PI), 6, 0.95);
        }
      });
    });
    flock(S, 24, 10, 40, -80, { r: 14, s: 2.5, speed: 0.5 });
  } else {
    for (let i = 0; i < 110; i++) { const x = R.range(-35, 35), z = R.range(-70, -16), s = R.range(0.35, 0.6); if (clear(x, z)) continue; const a = R() * 6; if (!S.dry && Math.abs(x) < 14 && z > -42 && left(x, z) < 0.5) X.stumpAt(S.k, x, g(x, z), z, s * 0.25, s * 0.8, { bark: 'darkbark', seed: i + (a | 0) }); }
    for (const [x, z, a] of [[-9, -24, 0.3], [9, -36, 1.2], [14, -24, 0]]) { S.solid(x, z, 1.4, 2.8, a); X.logStack(S.k, x, g(x, z) - 0.05, z, a + E, { len: 3, rows: 4, r: 0.1, bark: 'darkbark', seed: x + 50 }); }
    S.prop('stump', 2.5, -27.5, 0, undefined, { y: 7, s: 0.7 });
    for (let i = 0; i < 3; i++) S.extra(i % 2 ? 'civm' : 'civm2', -20 + i * 18, -50 - i * 3, i, 'idle', { y: g(-20 + i * 18, -50 - i * 3), chop: true });
    X.later(S, () => { const Q = rng(8); for (let i = 0; i < 26; i++) { const x = Q.range(-30, 30), z = Q.range(-50, -16); if (clear(x, z) || trail.dist(x, z) < 2.5 || Math.hypot(x - 6, z + 36) < 3) continue; X.slash(S.k, Q, x, h(x, z), z, Q.range(0.7, 1.3), { cell: X.CELL.locust, turn: Q.range(0.2, 0.8), n: 8 }); } });
    smoke(S, 20, 8, -50, { size: 1.5, rate: 2, col: 0x777777, life: 8, up: 2, a: 0.18 });
  }
  // grass under the trees, thorn and scrub on the open slopes
  X.cover(S, { box: [-40, -70, 40, 40], n: 22000, h: [0.2, 0.5], wide: 1.3, at: (x, z) => grove(x, z) * (felled ? 0.35 : 0.9) * (clear(x, z) ? 0.4 : 1), c0: [0.9, 1, 0.85], c1: [1.25, 1.1, 0.75] });
  const open = (x, z) => (x < -17 && z > -12 && z < 42 ? 0 : (1 - grove(x, z)) * sward(x, z));
  X.cover(S, { box: [-40, -30, 40, 45], n: 26000, h: [0.15, 0.4], wide: 1.5, at: (x, z) => open(x, z) * 0.8, c0: [1.3, 1.15, 0.8], c1: [1.6, 1.3, 0.85], vary: (x, z) => X.fbm(x * 0.1, z * 0.1, 2), seed: 14 });
  X.cover(S, { box: [-40, -40, 40, 45], n: 14000, cell: X.CELL.dry, h: [0.25, 0.65], wide: 1.2, at: (x, z) => open(x, z) * X.patchy(0.12, 0.4, 0.65, 3)(x, z), c0: [0.95, 0.9, 0.8], c1: [0.8, 0.85, 0.6], seed: 4 });
  X.cover(S, { box: [-30, -60, 30, 30], n: 3000, cell: X.CELL.weeds, h: [0.25, 0.5], at: (x, z) => (felled ? open(x, z) * 0.5 : Math.max(grove(x, z), open(x, z))) * X.patchy(0.2, 0.5, 0.65, 1)(x, z), seed: 6 });
  X.stand(S, 420, [-120, -120, 120, 100], (R, x, z) => (X.away(S, x, z) < 1.5 || grove(x, z) > 0.2 || (x < -12 && x > -32 && z > -14 && z < 46) || Math.hypot(x - 23, z - 9) < 12 || Math.hypot(x - 10, z - 32) < 8 || trail.dist(x, z) < 3 ? null : 'scrub'), { s: [0.6, 1.7], turn: R => R.range(0, 0.4), cap: 24, near: 14, mid: 35, far: 90, seed: 12 });
  // a few low bushes inside the walkable slope, kept off the way up
  X.stand(S, 120, [-12, -10, 12, 26], (R, x, z) => (trail.dist(x, z) < 5 || yards(x, z) > 0.05 || sward(x, z) < 0.6 ? null : 'scrub'), { s: [0.4, 0.75], turn: R => R.range(0, 0.25), cap: 12, seed: 21 });
  X.stand(S, 500, [-450, -500, 450, 250], (R, x, z) => (Math.hypot(x, z) < 50 || grove(x, z) > 0 || X.fbm(x * 0.015, z * 0.015, 3) < 0.5 ? null : R() < 0.6 ? 'locust' : 'poplar'), { s: [0.7, 1.2], cap: 6, near: 10, mid: 50, far: 140, seed: 13 });
  for (const [x, z] of [[-30, 8], [-32, 24], [-27, -6], [-34, 36]]) X.one(S, 'locust', x, z, { s: 0.7, lod: 1 });
  X.one(S, 'elm', -13, 36, { s: 0.8 }); X.one(S, 'locust', 19, -6, { s: 0.8 });
  X.strew(S, 160, [-30, -40, 30, 40], (x, z, R) => { if (trail.dist(x, z) > 1 && !clear(x, z)) X.stoneAt(S, R, x, h(x, z), z, R.range(0.04, 0.16), { c: new THREE.Color(1.8, 1.5, 1.1) }); });
  X.strew(S, 40, [-20, -10, -13, 42], (x, z, R) => { if (Math.abs(z - 15) > 12) X.stoneAt(S, R, x, h(x, z) - 0.1, z, R.range(0.25, 0.8), { mat: 'earthwall', c: new THREE.Color(0.95, 1.15, 1.5), sy: 0.8 }); }, 7);
  S.solid(-8, -36, 5, 4, 0.6);
  A.farmhouse(S.k, -8, 7, -36, 0.6, { w: 5, d: 4, h: 2.6, roof: 'thatch', rc: 0xcccccc, lit: felled ? 1 : 0, seed: 9, rh: 1.5 });
  S.prop('woodtable', -4.5, -31.5, 0.6, undefined, { y: 7 }); S.on('books', -4.6, 7.775, -31.5, 0.3); S.on('books', -4.2, 7.775, -31.7, 1); S.on('book', -4.4, 7.775, -31.2, 2, 0x6a2a24);
  S.prop('telescope', 4, -28, 2.8, undefined, { y: 7, solid: false });
  S.start(1, 22, N); S.mark('a', -0.8, 20);
  S.mark('b', 6, -36, 0, { to: 'bIn' }); S.mark('bIn', 2.4, -27.5);
  S.L.surface = 'soft'; S.L.amb = felled ? 'wind' : 'forest'; S.L.speed = 1.4;
  S.cam('open', [10, 4, 32], [-2, 6, -25], 50);

}

export const EXTERIORS = {
  campus(S) {
    S.setMood('haze', { az: 110, el: 28, fog: 0.0022, sat: 0.75, sunK: 2.8, top: '#5a6a80', hor: '#b8b0a4', exp: 0.9 }); const F = ground(S, 'then');
    S.zone(-14, 6, 14, 36); S.start(1.5, 30, N);
    // the mass of the crowd, thinning into stragglers toward the back
    const R = rng(4);
    mob(S, -20, -10, 20, 8, 600, { real: 12, near: [0, 8], avoid: (x, z) => (Math.abs(x) < 1.1 && z > 4.5) || Math.abs(x) > 21 - Math.max(0, z) * 1.3 + Math.sin(x) || (z > 3 && R() < (z - 3) * 0.12) });
    for (const [b, x, z, c] of [['guardm', -4.5, 15, 'crossed'], ['corpsf', -3.7, 14.4, 'listen'], ['soldier67', 5.5, 19, 'idle'], ['magang', 6.3, 18.2, 'angry'], ['cadre', -6, 22, 'idle2'], ['guard', 4.5, 12.5, 'idle'], ['soldier67', -2.6, 11.5, 'idle'], ['corpsf', 2.9, 11, 'crossed']]) S.extra(b, x, z, face(x, z, 0, -14), c);
    for (let i = 0; i < 10; i++) { const x = (i % 2 ? 1 : -1) * (3.5 + (i >> 1) * 3.6), z = -7 + (i * 5) % 11; F.push([x, 0, z, 4.2 + (i % 3) * 0.4, REDS[i % 4]]); }
    flags(S, F, { wind: 0.25 });
    S.extra('zhetai', 0, -13, 0, 'idle', { y: 1.2 }); S.extra('guardm', -1.2, -13, 0.5, 'angry', { y: 1.2 }); S.extra('guard', 1.2, -13, -0.5, 'angry', { y: 1.2 });
    smoke(S, -120, 10, -200, { size: 12, rate: 2, col: 0x333333, life: 14, up: 5, a: 0.4 }); smoke(S, 160, 10, -150, { size: 10, rate: 2, col: 0x444444, life: 14, up: 5, a: 0.4 });
    S.litter(90, -12, 8, 12, 36, 0.02); S.prop('bicycle', -7, 27, 1, 0x222222, { rz: 1.5, y: 0.1 }); S.prop('lorry', -11, 19, 0.3);
    for (let i = 0; i < 7; i++) S.prop('bicycle', 15.5 + (i % 2) * 0.2, 24 + i * 0.9, E + (i % 3 - 1) * 0.15, 0x222222, { solid: false });
    S.prop('cart', 10, 26, 2.4); S.prop('crate', -10, 15, 0.3); S.prop('crate', -10.6, 16.2, 1); S.prop('trestle', 10, 17, -1.2); S.on('papers', 10, 0.765, 17, 0.4);
    S.spot('crowd', 0, 8, 1.6, { r: 3 }); S.L.amb = 'crowd'; S.L.surface = 'soft';
    S.cam('open', [6, 3.4, 22], [-1, 2.6, -12], 45);
  },
  stage(S) {
    S.setMood('haze', { az: 110, el: 26, fog: 0.0025, sat: 0.7, sunK: 2.6, top: '#5a6a80', hor: '#b8b0a4', exp: 0.9 }); const F = ground(S, 'then');
    S.zone(-8, -9, 8, 6); S.start(0, 2, N);
    S.mark('mid', 0, -12.5, 0, { fy: 1.2, fixed: true }); S.mark('left', -1.3, -12.7, 0.6, { fy: 1.2 }); S.mark('right', 1.3, -12.7, -0.6, { fy: 1.2 });
    S.mark('wing', 6.5, -15, W, { fy: 1.2, to: 'wingIn' }); S.mark('wingIn', 3.2, -13, -0.3, { fy: 1.2, direct: true });
    S.extra('guard', -4, -14.5, 0.3, 'guard', { y: 1.2 }); S.extra('guard', 4.8, -14.8, -0.3, 'crossed', { y: 1.2 });
    // she can push only so far before the crowd closes
    mob(S, -15, -10, 15, 9, 640, { real: 14, near: [0, -1], avoid: (x, z) => Math.abs(x - Math.sin(z * 0.8) * 0.15) < 0.8 && z > -2 && z < 3.4 });
    S.L.keep = 11.5; S.solid(0, -6.5, 16, 9); S.solid(-5.2, 0, 7, 14); S.solid(5.2, 0, 7, 14); S.solid(0, 5.5, 16, 3);
    for (let i = 0; i < 8; i++) F.push([(i % 2 ? 1 : -1) * (6 + (i >> 1) * 3), 0, -7 + (i >> 1) * 4 + (i % 2) * 1.5, 4.2 + (i % 3) * 0.4, REDS[i % 4]]);
    flags(S, F, { wind: 0.25 });
    S.L.amb = 'crowd'; S.L.surface = 'soft'; S.cam('open', [3.2, 3.0, 6.5], [0, 2.6, -13], 45);
  },
  stageafter(S) {
    S.setMood('dusk', { az: 250, el: 9, fog: 0.003, sat: 0.7, stars: 0, sunK: 2.4, sun: '#d8b0a8', top: '#2a3450', hor: '#a08888', glow: '#d08060', glowK: 0.25, amb: 0.7, env: 1.6 }); flags(S, ground(S, 'then'), { wind: 0.25, droop: 0.6 });
    S.zone(-10, -10.5, 10, 14); S.start(1, 8, N);
    S.mark('down', 0, -8.5, 1.2, { pose: 'lie', r: 1.8 }); S.spot('press', 0.3, -8.5, 0.3);
    S.cam('press', [2.6, 1.6, -5.6], [0.2, 0.5, -8.2], 40);
    S.litter(120, -14, -10, 14, 20, 0.02); S.prop('redflag', -6, -2, 1, 0x901810, { rz: 1.5, y: 0.1, s: 0.7, solid: false }); S.prop('stool', 5, 0, 1, undefined, { rx: 1.5, y: 0.18 });
    S.L.amb = 'wind'; S.L.surface = 'soft'; S.L.speed = 0.8; S.cam('open', [-8, 4, 6], [0, 0.5, -8], 45);
  },
  grounds(S) {
    S.setMood('overcast', { fog: 0.002, sat: 0.9, sunK: 2.4, el: 25, az: 120, sun: '#ffe8d0', cloud: 0.8, exp: 1.15, wet: 0.1 }); ground(S, 'late');
    S.zone(-14, -20, 14, 24); S.start(0, 20, N); S.spot('meet', 0, -6, 1.5, { r: 2, a: N });
    ['a', 'b', 'c'].forEach((n, i) => { S.mark(n, -3 + i * 3, -19, 0, { to: n + 'In', pace: 1.8 }); S.mark(n + 'In', -1.3 + i * 1.3, -9 - (i === 1 ? 0.4 : 0)); });
    S.mark('exitFor', 0, -19.5, N); S.prop('parkbench', -10, -4, E);
    S.L.amb = 'wind'; S.L.surface = 'soft'; S.cam('open', [10, 3, 10], [0, 1.5, -8], 45);
  },
  forest(S) {
    S.setMood('golden', { az: 262, el: 30, fog: 0.0016, fall: 0.03, rays: 0.3, fogC: '#8494a4', sun: '#ffdcb4', hor: '#b8bcc0', glowK: 0.15, exp: 1.15, sat: 1.05, contrast: 1.08 });
    S.zone(-14, -16, 14, 14); S.shadowR = 36; X.air(S, 0.45);
    // the felling site opens south-east onto stripped slopes; standing forest closes in to the north and west
    const felled = (x, z) => smooth(-0.1, 0.25, (x * 0.6 + z * 0.8) / 60 + (X.fbm(x * 0.03, z * 0.03) - 0.5) * 0.8) * smooth(18, 30, Math.hypot(x, z));
    const edge = (x, z) => Math.hypot(x * 0.9, z) + (X.fbm(x * 0.08, z * 0.08) - 0.5) * 10;
    const track = new X.Path([[30, 60], [16, 30], [9, 16], [7, 6], [8, -6], [14, -20], [30, -40]], 3.2, { ruts: 0.9, soft: 0.8 });
    const G = X.land(S, {
      core: [-40, -40, 40, 40], step: 1, ext: 1600, like: 'needles',
      shape: () => (x, z) => {
        const d = X.away(S, x, z); if (d <= 0) return 0;
        const near = smooth(2, 14, d) * ((X.fbm(x * 0.07, z * 0.07) - 0.4) * 2.2);
        const open = felled(x, z), r = Math.hypot(x, z);
        const hills = smooth(30, 260, r) * (40 + 150 * X.form('hills', x, z, 1400)) * (1 - open * 0.75) - open * smooth(25, 120, r) * 14;
        return near + hills + smooth(300, 1200, r) * 260 * X.form('range', x, z, 2600);
      },
      layers: ['duff', 'moss', 'mud', 'litter', 'rock'], cover: 0.45, paths: [track], canopy: 0.8, canopyC: 0x4a4a22,
      paint: (x, z, y, o) => {
        o[0] = smooth(14, 26, edge(x, z)) * 0.7;
        o[2] = smooth(0.45, 0.65, X.fbm(x * 0.12 + 4, z * 0.12)) * 0.9;
        o[1] = Math.max(o[1], smooth(5, 1, Math.hypot(x + 3, (z - 0) * 0.4)) * 0.5);
      },
      vert: (x, z, y, ny, o, c) => { const f = felled(x, z); o[0] = 0.6 * (1 - f); o[1] = f * 0.8; o[3] = f; },
    });
    const g = (x, z) => G.h(x, z);
    WORKS.forestCamp(S);
    const camp = (x, z) => Math.hypot(x + 18, z + 7) < 8 || Math.hypot(x - 20, z + 7) < 5 || Math.hypot(x + 12, z + 17.5) < 3;
    const gold = (R, sp) => (sp === 'larch' ? R.range(0.1, 0.65) : sp === 'birch' ? R.range(0.3, 0.8) : sp === 'aspen' ? R.range(0.4, 0.9) : 0);
    const mixF = (R, x, z) => { const q = R(), grove = X.fbm(x * 0.05 + 3, z * 0.05); return grove > 0.58 ? (q < 0.7 ? 'birch' : 'aspen') : q < 0.6 ? 'larch' : q < 0.8 ? 'pine' : q < 0.93 ? 'fir' : 'birch'; };
    X.stand(S, 260, [-60, -60, 60, 60], (R, x, z) => (edge(x, z) < 21 || camp(x, z) || felled(x, z) > 0.4 || track.dist(x, z) < 4 ? null : mixF(R, x, z)), { s: [0.9, 1.35], gap: 4, turn: gold, cap: 40, near: 22, seed: 4 });
    X.stand(S, 2600, [-400, -400, 400, 400], (R, x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 58 || felled(x, z) > 0.5 ? null : mixF(R, x, z)), { s: [1.1, 1.6], turn: gold, cap: 10, near: 0, mid: 70, far: 120, seed: 5 });
    X.stand(S, 90, [-40, -40, 40, 40], (R, x, z) => (edge(x, z) < 15 || camp(x, z) || track.dist(x, z) < 3 ? null : R() < 0.5 ? 'shrub2' : 'shrub'), { s: [0.7, 1.5], turn: R => R.range(0, 0.9), cap: 30, near: 10, mid: 30, far: 60, seed: 6 });
    // the larch that falls
    const hero = { s: 1.1, v: 1, ry: 0.4, turn: 0.4 };
    const T = mover(S, k => X.plant(k, 'oldstem', 0, -0.3, 0, { ...hero, R: rng(5) })); T.position.set(-3, 0.6, -9);
    const crown = mover(S, k => X.plant(k, 'oldlarch', 0, -0.3, 0, { ...hero, R: rng(5) })); crown.position.copy(T.position);
    // once down, the crown lies crushed and spread along the ground
    const down = mover(S, k => X.plant(k, 'oldlarch', 0, 0, 0, { ...hero, R: rng(5) })); down.visible = false;
    down.rotation.order = 'YXZ'; down.rotation.x = 1.5; down.scale.set(0.75, 0.62, 0.32); down.position.set(-3.6, 0.35, -9 + 18 * 1.1 * 0.32 * 0.5);
    S.layer('fall', () => {}, { rate: 0.5 }); S.cam('fall', [12, 3, 12], [-3, 6, -2], 55);
    S.tick(() => { const v = S.lv('fall'), e = v * v; T.rotation.x = crown.rotation.x = e * 1.5; T.scale.set(1, 1 - 0.2 * smooth(0.95, 1, v), 1); crown.visible = v < 0.97; down.visible = v >= 0.97; });
    S.prop('stump', -3, -9, 0, undefined, { s: 1.2 }); S.solid(-3, 0, 0.8, 17);
    S.spot('b3', -3, -9, 0.8); S.spot('b1', -2.6, 0, 0.8); S.spot('b2', -2.6, 5, 0.6);
    const R = rng(4); for (let i = 0; i < 16; i++) { const x = R.range(-18, 18), z = R.range(-18, 18); if (Math.abs(x) < 6 || Math.hypot(x - 6, z + 4) < 4) continue; S.prop('stump', x, z, i, undefined, { s: R.range(0.7, 1.1) }); }
    for (const [x, z, a] of [[10, 6, 0.4], [-11, 4, -0.2]]) { S.solid(x, z, 2.4, 4.6, a); X.logStack(S.k, x, -0.03, z, a + E, { len: 4.8, rows: 4, r: 0.24, seed: x + 20 }); } S.prop('trunk', 12, -10, 1.2, undefined, { solid: false, s: 0.8 });
    S.prop('stump', 5, -3, 0, undefined, { s: 0.8 }); item(S, 'book', 'book', 5, 0.5, -3, 0.4);
    S.extra('civm2', 9, -6, 2, 'idle', { chop: true, tint: [0.8, 0.9, 0.7] }); S.extra('corpsf', -9, -4, 1, 'idleF', { chop: true });
    S.start(1, 10, N); S.mark('stump', 8, -12, 0, { to: 'stumpIn', pace: 2.2 }); S.mark('stumpIn', 3.6, -2); S.mark('side', 13, 0, W, { to: 'sideIn', pace: 2.2 }); S.mark('sideIn', 4.5, 0.5); S.mark('exitFor', 10, -14, N);
    X.later(S, () => {
      const free = X.clearance(S), k = S.k, R = rng(31);
      const lane = (x, z) => Math.abs(x + 3) < 2.5 && z > -11 && z < 14;
      // stumps of the trees already taken
      for (let i = 0; i < 160; i++) { const x = R.range(-30, 90), z = R.range(-30, 90); if (edge(x, z) < 17 && X.away(S, x, z) < 1) continue; if (felled(x, z) < 0.3 && edge(x, z) > 22) continue; if (track.dist(x, z) < 3 || camp(x, z) || !free(x, z, 1)) continue; X.stumpAt(k, x, g(x, z), z, R.range(0.18, 0.35), R.range(0.3, 0.6), { seed: i }); }
      X.logStack(k, 20, 0, 14, 1.9, { len: 6, rows: 4, r: 0.24, ground: g }); X.logStack(k, 24, 0, 24, 2.1, { len: 6, rows: 3, r: 0.26, ground: g, seed: 5 });
      X.logStack(k, -19, 0, 10, 0.3, { len: 5, rows: 3, r: 0.22, ground: g, seed: 8 });
      for (const [x, z, a] of [[-8, 12, 0.4], [17, 0, 1.4], [-22, 4, 1.6], [2, -20, 0.1]]) { const dx = Math.cos(a) * 5, dz = Math.sin(a) * 5; if (X.away(S, x, z) < 0.5 && !free(x, z, 3)) continue; X.log(k, [x - dx, g(x - dx, z - dz) + 0.25, z - dz], [x + dx, g(x + dx, z + dz) + 0.2, z + dz], 0.3, 0.2); }
      for (const [x, z] of [[-7, -12], [-7.5, 8], [12, 13], [-13, -6], [6, -15], [18, 4], [-16, 16], [10, 20], [26, 8]]) X.slash(k, R, x, g(x, z), z, R.range(1.3, 2.2));
      for (let i = 0; i < 70; i++) { const x = R.range(-20, 20), z = R.range(-20, 20); if (free(x, z, 0.3) && !lane(x, z)) X.stick(k, R, x, g(x, z), z, R.range(0.6, 2), R.range(0.015, 0.04), { ground: g }); }
      for (let i = 0; i < 40; i++) { const x = R.range(-35, 35), z = R.range(-35, 35); if (camp(x, z)) continue; if (X.away(S, x, z) > 0.5 || (free(x, z, 1) && !lane(x, z) && i % 4 === 0)) X.stoneAt(S, R, x, g(x, z), z, X.away(S, x, z) > 0.5 ? R.range(0.3, 1.1) : R.range(0.1, 0.22), { mat: 'mossrock' }); }
      for (let i = 0; i < (k.lo ? 80 : 220); i++) { const x = R.range(-32, 32), z = R.range(-32, 32); if (edge(x, z) < 12 + R() * 8 || camp(x, z) || !free(x, z) || track.dist(x, z) < 2.5) continue; fern(k, R, x, z, R.range(0.6, 1.2), g(x, z), R() < 0.3 ? 0xd8b070 : 0xffffff); }
      X.cover(S, { box: [-36, -36, 36, 36], n: 26000, h: [0.2, 0.5], wide: 1.3, at: (x, z) => (lane(x, z) || camp(x, z) ? 0.1 : 0.3 + 0.7 * X.patchy(0.1, 0.35, 0.6)(x, z)), c0: [0.85, 0.95, 0.8], c1: [1.2, 1.05, 0.7] });
      X.cover(S, { box: [-36, -36, 36, 36], n: 5000, cell: X.CELL.dry, h: [0.3, 0.7], c0: [0.8, 0.8, 0.75], at: (x, z) => (camp(x, z) ? 0 : X.patchy(0.08, 0.5, 0.65, 2)(x, z)), seed: 8 });
      X.cover(S, { box: [-30, -30, 30, 30], n: 1500, cell: X.CELL.weeds, h: [0.3, 0.5], at: X.patchy(0.15, 0.55, 0.7, 4), seed: 9 });
    }, 3);
    motes(S, -12, 0, -12, 12, 6, 12, 0xffd8a0, 10, 0.02);
    S.L.surface = 'soft'; S.L.amb = 'forest'; S.cam('open', [8, 1.5, 14], [-3, 8, -8], 55);
  },
  compound(S) { compound(S, false); S.spot('car', 4.4, 4.6, 1.2, { r: 1.6 }); },
  compoundnight(S) {
    compound(S, true); S.spot('filter', 0.8, -0.2, 1.3, { r: 3 });
    frame(S, 'proj', 0, 2.2, -6, 2.4, 1.5); S.light(0, 3, 1, 0x90a8e0, 8, 1, { p: 10 });
  },
  city(S) {
    // a clear Sunday morning; the sun catches the glass of the new towers
    S.setMood('day', { az: 62, el: 24, fog: 0.0007, fall: 0.003, top: '#3a68a4', hor: '#c8ccd0', fogC: '#b4bcc4', sun: '#ffe8cc', sunK: 3.4, cloud: 0.35, sat: 1.0 });
    S.zone(-6, -4, 6, 8); S.shadowR = 40;
    SET.cityLot(S);
    S.spot('p2', -20, -320, 120, { fy: 0, far: 130, pad: 90 });
    S.spot('p1', -4, -9, 1, { pad: 3 });
    S.spot('p3', 17, -28, 6, { far: 10, pad: 7 });
    S.prop('bicycle', 3, 5, 0.8, 0x222222);
    S.start(0, 4, N); S.cam('aim', [0, 1.7, 4], [0, 10, -50], 60); S.cam('open', [5, 1.2, 9], [10, 20, -100], 55); S.L.amb = 'city';
  },
  miyun(S) {
    // the last of the dusk: a cool sky with an ember low in the west
    S.setMood('dusk', { az: 235, el: 5, fog: 0.0012, fall: 0.004, sunK: 1.8, sun: '#b0bce8', top: '#101a38', hor: '#6a6480', glow: '#e08050', glowK: 0.3, cloudC: '#4a4a68', fogC: '#3c4460', stars: 1.0, cloud: 0.25, hdri: 'dawn', grade: 1, exp: 1.9, amb: 0.8, env: 1.8, sat: 0.9, tint: [[0.9, 0.97, 1.12], [1.06, 1.0, 0.94]] });
    S.zone(-6, -50, 6, 20);
    const road = new X.Path([[0, 80], [0.4, 30], [0, 0], [-0.5, -40], [0.5, -120], [0, -420]], 3.6, { soft: 0.8, ruts: 0 });
    const G = X.land(S, {
      core: [-40, -90, 40, 50], step: 1.5, ext: 2200, like: 'drygrass',
      shape: () => (x, z) => {
        const d = Math.max(0, Math.abs(x - 6) - 22) + Math.max(0, -z - 460) + Math.max(0, z - 60);
        const near = smooth(0, 30, d) * (X.fbm(x * 0.03, z * 0.03) - 0.4) * 5;
        return near + smooth(40, 700, d) * (60 + 260 * X.form('range', x, z, 2200, 0.3, 0.7));
      },
      layers: ['turf', { n: 'meadow', g: 0.9 }, { n: 'scree', to: 0x6e6a64 }, 'soil', 'rock'], cover: 0.45, paths: [road], canopy: 0.5, canopyC: 0x2a3226,
      paint: (x, z, y, o) => { o[2] = smooth(4.5, 3, Math.abs(x - 14)) * 0.7 + smooth(12, 8, Math.hypot(x + 22, z - 24)); },
    });
    for (let i = 0; i < 28; i++) S.prop('midish', 14, 20 - i * 16, -1.9, undefined, { solid: false });
    for (let i = 0; i < 28; i++) S.k.cyl('concrete', 0x888888, 14, -0.2, 20 - i * 16, 2.6, 0.4, { n: 16 });
    S.k.box('concrete', 0x777777, 10.5, -0.1, -200, 0.5, 0.3, 460, { raw: true }); // cable duct
    X.cover(S, { box: [-40, -90, 40, 45], n: 30000, h: [0.25, 0.6], wide: 1.4, at: (x, z) => (Math.abs(x - 14) < 3.5 || Math.hypot(x + 22, z - 24) < 11 ? 0 : 0.4 + 0.6 * X.patchy(0.08)(x, z)), c0: [0.9, 0.95, 0.85], c1: [1.2, 1.1, 0.8], fade: 80 });
    X.cover(S, { box: [-40, -90, 40, 45], n: 8000, cell: X.CELL.dry, h: [0.4, 0.9], at: (x, z) => (Math.abs(x - 14) < 4 || Math.hypot(x + 22, z - 24) < 11 ? 0 : X.patchy(0.06, 0.45, 0.6, 5)(x, z)), seed: 3, fade: 80 });
    X.stand(S, 500, [-400, -700, 400, 200], (R, x, z) => (Math.abs(x - 5) < 45 && z < 70 || (x > 0 && x < 90) ? null : R.pick(['poplar', 'poplar', 'elm', 'pine'])), { s: [0.9, 1.4], cap: 12, near: 40, mid: 80, far: 150 });
    X.stand(S, 80, [-60, -120, 60, 60], (R, x, z) => (Math.abs(x) < 9 || Math.abs(x - 14) < 8 || Math.hypot(x + 22, z - 24) < 13 ? null : 'shrub'), { s: [0.7, 1.6], cap: 14, seed: 4 });
    X.strew(S, 60, [-30, -70, 30, 30], (x, z, R) => { if (Math.abs(x) > 3 && Math.abs(x - 14) > 4) X.stoneAt(S, R, x, G.h(x, z), z, Math.abs(x) < 7 ? R.range(0.05, 0.15) : R.range(0.2, 0.7)); });
    SET.observatory(S, -22, 24); S.light(-12, 2.5, 24, WARM, 12, 1, { p: 20 });
    for (let z = 10; z > -60; z -= 20) { S.k.cyl('metal', 0x444444, -3, 0, z, 0.06, 1); S.k.ball(3, 0xffd8a0, -3, 1.05, z, 0.1); S.light(-3, 1.2, z, WARM, 8, 0.8, { p: 8 }); }
    S.start(0, 16, N); S.mark('a', 1.4, 14); S.L.lead = true; S.spot('dishes', 0, -40, 1.5, { r: 3 }); S.L.speed = 1.3;
    S.L.surface = 'soft'; S.L.amb = 'night'; S.cam('open', [-10, 3, 30], [14, 6, -60], 50);
  },
  planetarium(S) {
    S.setMood('night', { wet: 0.2, fog: 0.004, stars: 0.6, cloud: 0.1 }); S.L.sky = 'night'; S.skies = { night: { stars: 0.8, milky: 0.3, hor: '#2a2a3a', glow: '#ff8a40' } };
    S.zone(-10, -6, 10, 10);
    SET.planetariumHall(S);
    for (const s of [-1, 1]) streetlamp(S, s * 12, -4, -s * E);
    S.prop('trestle', 2, 1, -0.5); S.on('goggles', 2, 0.76, 1, -0.5); S.spot('press', 2, 1, 0.9); S.extra('civm', 2.8, 0, -2, 'idle');
    S.start(0, 3, N); S.cam('code', [0, 1.6, 3], [0, 30, -40], 70); S.cam('sky', [0, 1.6, 3], [5, 25, -40], 65);
    S.L.amb = 'night'; S.cam('open', [-8, 2, -8], [2, 8, 25], 55);
  },
  church(S) {
    // pale first light from the east
    S.setMood('dawn', { az: 55, el: 12, fog: 0.0014, fall: 0.006, top: '#5a7098', hor: '#e0d4cc', glow: '#ffc8a8', glowK: 0.25, sun: '#ffd8c0', sunK: 3.0, fogC: '#b0b4c0', cloud: 0.4, wet: 0.1, amb: 0.6, env: 1.3, night: 0.45 });
    S.zone(-10, -8, 10, 12); S.shadowR = 40;
    SET.churchSquare(S);
    S.light(0, 4, -14, WARM, 14, 1, { p: 30 });
    S.prop('car', 8, 9, 2.6, 0x5a6068); S.start(5.5, 10, face(5.5, 10, 0, -6)); S.spot('steps', 0, -6.5, 1.5, { r: 2, a: N }); S.L.speed = 0.9; S.L.amb = 'city'; S.cam('open', [6, 1.5, 12], [0, 10, -20], 55);
  },
  moat(S) {
    // low sun from the west rakes along the wall and gilds the roofs
    S.setMood('sunset', { az: 300, el: 10, fog: 0.0008, fall: 0.004, sun: '#ffa860', sunK: 4.0, top: '#3a5284', hor: '#f0a870', glow: '#ff8038', glowK: 0.4, fogC: '#b09c94', cloud: 0.4, cloudC: '#f0a880', exp: 1.1, sat: 1.08, amb: 0.5, env: 1.1, rays: 0.4, night: 0.3, grade: 0.75 });
    S.shadowR = 60;
    const k = S.k, cx = -40, cz = -59;
    {
      const sh = (x, z) => { const inner = Math.max(cx - 9 - x, z - (cz + 9)), outer = Math.min(-z, x - (cx - 59)); return z > cz + 9 ? Math.min(-z, z - (cz + 9), x - (cx - 59)) : Math.min(inner, outer); };
      S.water = { y: -2, amp: 0.03, deep: 0x14201a, shallow: 0x34402a, bed: 0x4a4430, murk: 0.9, chop: 0.5, scale: 0.7, flow: [0.15, 0.02], foam: 0.2, foamW: 0.5, refl: 1.3, distort: 0.7, scum: 0.45, gloss: 0.8,
        map: { box: [-110, -400, 400, 2], depth: (x, z) => 0.6 + Math.min(3, Math.max(0, sh(x, z)) * 0.4), shore: sh, max: 6, reach: 25 } };
    }
    k.box('block', 0x999999, 0, -4, 40, 800, 4, 80, { top: 'paving', topC: 0xaaaaaa }); S.zone(-14, 1, 14, 12);
    k.box('block', 0x888888, cx - 59 - 150, -4, -300, 300, 4.5, 600, { top: 'grass', topC: 0x889070 });
    PAL.forbiddenCity(k, cx, cz);
    A.model(k, 0, 0, 0, 0, m => {
      const G = () => m.c('plaster', 0xb8b2a6);
      PAL.balustrade(m, G, -24, 0.35, 24, 0.35, 0, { h: 1.05 });
      PAL.balustrade(m, G, -100, 0.35, -24, 0.35, 0, { h: 1.05, fine: false }); PAL.balustrade(m, G, 24, 0.35, 160, 0.35, 0, { h: 1.05, fine: false });
      G().box(30, -0.3, 0.3, 260, 0.32, 0.9, 0.9);
      // across the road, the grey roofs and red walls of the neighbouring park
      m.at(0, 0, 30, PI, () => PAL.yardWall(m, 240, { h: 4 }));
    });
    SET.road(S, 21, 13, { lanes: 4 });
    SET.traffic(S, [[17.5, 1, 10], [24, -1, 11]], { n: 16, buses: 2, glow: 0.8 });
    for (const x of [-18, 18, -42, 42]) { S.prop('exhuadeng', x, 13.8, 0, undefined, { solid: false, glow: 0.6 }); }
    S.prop('exbin', -8.5, 12.2, PI, undefined, { solid: false }); S.prop('parkbench', 16, 5, PI, undefined, { solid: false });
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) S.prop('exguardrail', s * (20 + i * 3), 14.2, 0, undefined, { solid: false });
    X.later(S, () => {
      const R = rng(8);
      for (let x = -84; x <= 120; x += 12) X.plant(k, x % 24 ? 'willow' : 'locust', x, 0, 12.6, { s: R.range(0.85, 1.05), R, lod: Math.abs(x) < 30 ? 0 : 1 });
      for (let z = -10; z > -400; z -= 11) X.plant(k, 'willow', cx - 63 - R() * 3, 0.5, z, { s: R.range(1, 1.3), R, lod: z > -120 ? 1 : 3 });
      for (let i = 0; i < 160; i++) X.plant(k, R.pick(['elm', 'locust', 'oldpine', 'poplar']), cx - 70 - R() * 200, 0.5, R.range(-500, 60), { s: R.range(1, 1.5), R, lod: 3 });
      for (let i = 0; i < 90; i++) X.plant(k, R.pick(['oldpine', 'elm', 'locust']), R.range(-150, 200), 0, R.range(36, 120), { s: R.range(1, 1.4), R, lod: i < 20 ? 2 : 3 });
      for (let i = 0; i < 50; i++) { const x = R.range(cx + 30, cx + 300), z = R.range(cz - 300, cz - 20); X.plant(k, 'oldpine', x, 0.6, z, { s: R.range(1.2, 1.6), R, lod: 3 }); }
    });
    S.prop('car', 5, 9.5, E, 0x5a6068); S.prop('santana', -6, 9.5, E); S.prop('parkbench', -1, 6, PI);
    S.start(2, 4, N); S.mark('car', -5, 7.6, 0.8, { to: 'carIn' }); S.mark('carIn', 0.4, 3.6); S.mark('exitFor', -5, 7.8, 0);
    frame(S, 'proj', 1, 3.2, -6, 3, 1.9);
    S.L.amb = 'lake'; S.cam('open', [12, 2.5, 8], [-20, 10, -55], 50);
  },
  temple(S) {
    S.setMood('gloom', { top: '#1a2440', hor: '#6a6a88', glow: '#c08060', sun: '#b0b8e0', sunK: 1.4, cloud: 0.4, stars: 1, fog: 0.004, wet: 0, el: 25, az: 200 });
    const k = S.k;
    X.land(S, { core: [-40, -50, 40, 40], step: 2, ext: 1600, like: 'forest', layers: ['moss', 'litter', 'soil', 'duff', 'rock'], canopy: 0.8, canopyC: 0x26341e, slope: 0.7,
      shape: () => (x, z) => { const r = Math.hypot(x, z + 10), back = 1 - 0.8 * smooth(0, 60, z); return -0.05 + smooth(32, 360, r) * 240 * (0.2 + X.form('hills', x, z, 1500, 0.4, 0.1)) * back; } });
    k.floor('paving', 0xa8a49c, 0, 0, -2, 30, 36); S.zone(-12, -14, 12, 14);
    // the main hall, open at the front
    const hz = -20; PAL.templeCourt(k, hz); S.stairs('block', 0xa8a49c, 0, -13.2, -14.3, 6, 0, 0.6, { walk: false });
    S.prop('buddha', 0, hz - 2, 0, undefined, { y: 0.6, s: 1.3, solid: false }); S.light(0, 3, hz + 1, 0xffa050, 12, 1.5, { p: 30, fl: 1 });
    for (const s of [-1, 1]) { S.prop('candles', s * 3, hz - 1, 0, undefined, { y: 0.6, solid: false }); S.prop('stonelantern', s * 5, -10); S.prop('stonelantern', s * 5, 4); S.light(s * 5, 1.5, -10, WARM, 7, 1, { p: 8 }); S.light(s * 5, 1.5, 4, WARM, 7, 1, { p: 8 }); }
    for (const s of [-1, 1]) S.light(s * 4.5, 4.3, hz + 6.5, 0xff7040, 8, 0.8, { p: 8 });
    S.prop('censer', 0, -6); smoke(S, 0, 1.4, -6, { size: 0.3, rate: 4, col: 0xaaaaaa, a: 0.2 });
    X.one(S, 'oldpine', -10, -2, { s: 1.1, y: 0 }); X.one(S, 'oldpine', 10.5, 8, { s: 0.9, y: 0 }); S.solid(-10, -2, 0.8, 0.8); S.solid(10.5, 8, 0.8, 0.8);
    X.stand(S, 1500, [-250, -300, 250, 150], (R, x, z) => (Math.abs(x) < 32 && z > -30 && z < 22 ? null : R.pick(['pine', 'fir', 'fir', 'elm'])), { s: [1, 1.5], cap: 20, near: 20 });
    S.prop('lowtable', 6, -1); S.on('scroll', 6, 0.43, -1); S.litter(12, 5, -2, 8, 1);
    S.start(4, 1, N); S.mark('a', -4, -11); frame(S, 'orbit', 3, 4, -6, 3, 3);
    S.mark('gate', 0, 13.5, N, { to: 'gateIn', pace: 2.4 }); S.mark('gateIn', 2.4, 1.6); S.mark('pray', 0.5, -12.8, N, { pose: 'pray', pace: 2.6 });
    S.L.amb = 'night'; S.cam('open', [-3, 3, 12], [1, 3.5, -15], 50);
  },
  ambulance(S) {
    S.setMood('night', { wet: 0.6, fog: 0.005 });
    const k = S.k; S.zone(-8, -6, 8, 8);
    SET.factoryYard(S);
    S.prop('tank', 30, -20, 0, undefined, { s: 3, solid: false }); S.prop('tank', -32, -22, 1, undefined, { s: 2.5, solid: false });
    // an ambulance with its back open
    S.prop('ambulance', 0, -3.5, PI, 0xe8e8e8, { solid: false });
    k.panel(1.1, 0x8a9aa8, 0, 0.6, -0.68, 1.8, 1.6); for (const s of [-1, 1]) k.box('satin', 0xe8e8e8, s * 1.3, 0.5, -0.3, 0.06, 1.8, 1, { ry: s * 0.6, skip: '' });
    S.prop('gurney', 0, 0.6, 0, undefined, { solid: false }); S.mark('cot', 0, 0.9, 0, { fy: 0.42, pose: 'sit' });
    S.light(0, 2.4, 0.5, 0xd8e8ff, 8, 1.2, { p: 14 });
    const L = S.light(2, 3, -2, 0xff2020, 16, 1.2, { p: 40 }), L2 = S.light(-8, 3, 0, 0x2040ff, 16, 1.2, { p: 40 });
    S.tick((dt, t) => { const f = (t * 3 | 0) % 2; L.c.set(f ? 0xff2020 : 0x2040ff); L2.c.set(f ? 0x2040ff : 0xff2020); });
    S.prop('car', -8, 0, 0.6, 0xdddddd, { solid: false }); S.prop('lorry', 10, -6, 1.2, undefined, { solid: false }); S.prop('ambulance', 9, 4, 2, 0xe8e8e8, { solid: false });
    for (let i = 0; i < 5; i++) S.extra('trooper', -6 + i * 3 + (i === 2 ? 1.5 : 0), -8 + (i % 2) * 2, i, 'guard');
    crowd(S, 20, -14, -12, 14, -9, { real: 0, at: [0, 0] });
    k.box('satin', 0xd8b020, 0, 1, 2.4, 8, 0.08, 0.01, { skip: '' });
    S.start(0.8, 3.6, N); S.L.cast.expert = 'x'; S.mark('x', -1.8, 1.6);
    S.L.amb = 'city'; S.cam('open', [6, 2.5, 9], [0, 1.5, -2], 48);
  },
  gatehouse(S) {
    S.setMood('golden', { az: 110, el: 32, fog: 0.0015, fogC: '#a0a4a8', exp: 1.1 });
    S.zone(-8, -8, 8, 8);
    const road = new X.Path([[-200, 10], [-60, 4], [0, 3], [60, 6], [200, 0]], 5, { soft: 1.2, reach: 14 });
    const G = X.hillLand(S, { r0: 25, amp: 150, seed: 3, core: [-40, -40, 40, 40], paths: [road], layers: ['turf', 'meadow', { n: 'scree', to: 0x7a7064, t: 1.4 }, 'duff', 'rock'],
      flat: (x, z) => smooth(1, 10, X.away(S, x, z)) * smooth(3, 14, road.dist(x, z)) * smooth(6, 12, Math.hypot(x, z + 8)) * smooth(3, 8, Math.hypot(x + 14, z + 12)),
      paint: (x, z, y, o) => { o[1] = Math.max(o[1], smooth(8, 4, Math.hypot(x, z + 2)) * 0.8); o[2] = smooth(14, 24, Math.hypot(x, z)) * 0.8; } });
    const g = (x, z) => G.h(x, z);
    S.solid(0, -8, 7, 5); A.farmhouse(S.k, 0, 0, -8, 0, { w: 7, d: 5, h: 3, wall: 'brick', wc: 0xcccccc, seed: 3, rh: 1.8 });
    S.prop('blackboard', 3.5, -3.5, -0.4); S.pic('chalk', 3.5 - Math.sin(0.4) * 0.03, 1.45, -3.5 + Math.cos(0.4) * 0.03, 2.35, -0.4);
    S.k.box('concrete', 0x888888, -8, 0, 0.2, 0.4, 1.2, 0.4); S.k.rod('satin', 0xdddddd, [-8, 1.1, 0.2], [-8, 2.4, 7], 0.06);
    S.prop('watchtower', -14, -12, 0, undefined, { solid: false });
    const dish = S.prop('bigdish', 60, -260, -0.5, undefined, { y: 100, s: 1.5, solid: false });
    X.later(S, () => { dish.y = g(60, -260) + 20; boulder(S, 60, -260, 60, { y: g(60, -260) - 30, sy: 1.2, solid: false }); });
    const off = (x, z) => Math.hypot(x, z) < 16 || (x > 0 && x < 50 && Math.abs(z + 5) < 22) || road.dist(x, z) < 6 || Math.hypot(x + 14, z + 12) < 6 || Math.hypot(x - 60, z + 260) < 60;
    X.stand(S, 1800, [-260, -300, 260, 200], (R, x, z) => (off(x, z) ? null : R.pick(['larch', 'larch', 'pine', 'fir', 'birch'])), { s: [0.9, 1.3], cap: 30, near: 25 });
    X.stand(S, 80, [-35, -35, 35, 35], (R, x, z) => (Math.hypot(x, z) < 10 || road.dist(x, z) < 4 ? null : 'shrub2'), { cap: 20, seed: 5 });
    X.cover(S, { box: [-36, -36, 36, 36], n: 20000, h: [0.2, 0.55], wide: 1.3, at: (x, z) => (Math.abs(x) < 4 && z < -5 && z > -11 ? 0 : 0.4 + 0.6 * X.patchy()(x, z)), c1: [1.3, 1.15, 0.8] });
    X.strew(S, 200, [-30, -30, 30, 30], (x, z, R, i) => { if (off(x, z) && Math.hypot(x, z) < 10 || road.dist(x, z) < 3.5) return; if (i % 6) fern(S.k, R, x, z, R.range(0.6, 1.1), g(x, z)); else X.stoneAt(S, R, x, g(x, z), z, R.range(0.3, 1), { mat: 'mossrock' }); });
    for (const [x, z] of [[-1, 0], [0.5, 0.6], [-2, -1]]) S.prop('stool', x, z, 0, undefined, { solid: false });
    S.start(2, -2.2, -0.8); S.mark('a', 0, -0.8); S.mark('b', 1.2, 0.2); 
    S.L.surface = 'soft'; S.L.amb = 'forest'; S.cam('open', [-3.5, 1.8, 5], [1.5, 1.4, -3], 48);
  },
  village(S) {
    S.setMood('golden', { az: 200, el: 20, fog: 0.003 }); S.L.sky = 'stable'; S.skies = { stable: { el: 20, fog: 0.003, cloud: 0.4 }, dusk: { fog: 0.003, sunK: 1.6 } }; S.skyAz = 200;
    const yard = (x, z) => Math.max(Math.abs(x) - 11, z - 13, -12 - z);
    const G = X.hillLand(S, { r0: 45, amp: 140, seed: 5, y0: -0.03, core: [-45, -45, 45, 50], like: 'dirt', inside: true, layers: [{ n: 'packed', to: 0x7e6c58 }, { n: 'soil', to: 0x6e5e4c }, { n: 'soil', to: 0x6a5a48 }, 'turf', 'rock'], cover: 0.3,
      flat: (x, z) => smooth(30, 45, Math.hypot(x, z)), paths: [new X.Path([[0, 60], [0, 13], [1, 4], [1.5, -5]], 2, { k: 0.7 }), new X.Path([[-40, 18], [0, 17], [40, 16]], 3.5, { ruts: 0.9 })],
      paint: (x, z, y, o) => { const d = yard(x, z); o[2] = Math.max(smooth(0, 4, d) * (0.4 + 0.6 * X.fbm(x * 0.1, z * 0.1)), smooth(-2.5, -0.3, d) * 0.6 * X.fbm(x * 0.4, z * 0.4)); o[0] = 0.5 * X.fbm(x * 0.3, z * 0.3); o[1] = Math.max(o[1], smooth(3, 1.5, Math.hypot(x + 6, z - 6)) * 0.8); }, vert: (x, z, y, ny, o) => { o[1] = 0.8; } });
    const g = (x, z) => G.h(x, z);
    // a farmhouse open to its yard
    const r = S.room(8, 6, 3.2, { cz: -8, wall: 'oldplaster', wc: 0xd8c8a8, floor: 'dirt', fc: 0xa89888, ceil: 'planks', cc: 0xcccccc, trim: null, frame: 0x4a3626, holes: { s: [gap(5.5, 1.6, 2.3), win(2, 1.8, 1.1, 2.3)] } });
    S.zone(-10, -4.8, 10, 12); S.zone(0.8, -5.7, 2.2, -4.1, 0, 0, 'z', { h: 2.3, room: true });
    beams(S, r, 1.6);
    S.prop('kang', -2.3, -9.9); S.spot('stove', -2.3, -9.2, 0.9, { r: 2.4 }); S.on('oilamp', -1.4, 0.8, -10.4); S.light(-1.4, 1.4, -10, 0xffa050, 7, 1.4, { p: 10, fl: 1 });
    S.against(r, 'e', 1.5, 'chest'); S.on('thermos', 3.6, 0.65, -9.5); S.wallPic(r, 'n', 6, 1.8, 'art', 1, { frame: 0x8a1a14, v: 3 }); S.wallPic(r, 'e', 4, 1.7, 'lattice', 1.2);
    S.prop('woodtable', 2.6, -8.2, E); S.on('meal', 2.6, 0.775, -8.2, E); S.bulb(0.5, 3.2, -7.5, WARM, { r: 7, p: 8 });
    // the yard
    WORKS.farmyard(S);
    S.prop('well', -6, 6); S.spot('yard', -6, 6, 1.3, { r: 2.6 }); S.solid(8.6, 10.2, 2.2, 2.2); WORKS.rick(S.k, 8.6, 0, 10.2, 0.85); S.prop('cart', 7.5, 2.5, 2.6); S.solid(-9, -3, 1.4, 2.8); X.logStack(S.k, -9, 0, -3, E, { len: 2.8, rows: 4, r: 0.14, bark: 'darkbark', seed: 2 });
    X.one(S, 'elm', -7, 0, { s: 1.05, turn: 0.45, y: 0 }); S.solid(-7, 0, 0.7, 0.7);
    [[-24, 4, E, 1], [24, -2, W, 0], [6, 30, PI, 1], [-14, -24, 0.3, 0], [-30, -14, 1.2, 0], [28, 22, -2, 1]].forEach(([x, z, a, t], i) => A.farmhouse(S.k, x, 0, z, a, { w: 8, d: 5, h: 3, lit: 1, seed: i + 20, rh: 2, ...(t ? { roof: 'thatch', rc: 0xcccccc } : {}) }));
    smoke(S, -3.6, 6.6, -9.5, { size: 0.5, rate: 2, life: 7, up: 1, a: 0.18 }); smoke(S, -24, 5.5, 6, { size: 0.8, rate: 2, life: 8, up: 1 }); smoke(S, 24, 5.5, 0, { size: 0.8, rate: 2, life: 8, up: 1 });
    X.stand(S, 1600, [-260, -260, 260, 260], (R, x, z) => (Math.hypot(x, z) < 38 ? null : R.pick(['larch', 'birch', 'birch', 'pine', 'elm', 'aspen'])), { s: [0.9, 1.3], cap: 16, near: 40, turn: (R, sp) => (sp === 'pine' ? 0 : R.range(0.2, 0.8)) });
    X.cover(S, { box: [-40, -40, 40, 45], n: 20000, h: [0.2, 0.5], wide: 1.3, at: (x, z) => { const d = yard(x, z); return d > 0.5 ? 0.8 : d > -1.8 && z > -6 ? 0.5 * smooth(-1.8, -0.4, d) : 0; }, c1: [1.35, 1.15, 0.75] });
    S.start(1, 6, N); S.mark('a', -0.8, 4.6); S.mark('b', 0.6, -8.6);
    S.L.surface = 'soft'; S.L.amb = 'garden'; S.cam('open', [8, 3.5, 12], [-1, 1.5, -6], 50);
  },
  loess(S) {
    loess(S, false); S.spot('grove', 1, -25.5, 1.5, { r: 2.5, a: N }); S.spot('books', -4.5, -31.5, 1);
    frame(S, 'swallow', 8, 34, -62, 14, 9, face(2, -26, 8, -62), { fy: 0 }); S.cam('track', [2, 16, -26], [8, 34, -62], 30);
  },
  felled(S) { loess(S, true); S.spot('stump', 1, -25.5, 1, { r: 2.5, a: N }); },
  deck(S) {
    S.setMood('golden', { az: 112, el: 17, fog: 0.0006, fall: 0.002, sun: '#ffd4a4', glowK: 0.3 });
    { const hull = (x, z) => Math.max(Math.abs(x) - WORKS.beam(z), z - 80, -100 - z); S.water = { y: -12, amp: 0.9, deep: 0x08202e, shallow: 0x1c5060, chop: 1.1, scale: 1.3, foam: 0.7, foamW: 3, caps: 0.8,
      map: { box: [-80, -160, 80, 140], depth: () => 30, shore: hull, max: 30, reach: 40 } }; }
    // the foredeck of Judgment Day; the bow points to -z
    WORKS.tanker(S);
    S.prop('bigdish', 0, 40, PI, undefined, { s: 0.8, solid: false });
    S.stairs('steel', 0x777777, 0, -25.5, -27.5, 3, 0, 0.9);
    S.zone(-1.5, -25.5, 1.5, 6); S.zone(-4, -32.5, 4, -27.5, 0.9); S.zone(-3, 0, 3, 8);
    S.pic('game', 0, 4, -32.42, 3.4, 0, { frame: 0x111111 });
    S.start(0, 6, N); S.mark('a', 1.5, 4);
    crowd(S, 500, -12, -24, 12, 20, { at: [0, -30], avoid: (x, z) => Math.abs(x) < 2 || Math.abs(x) > 10 || Math.hypot(Math.abs(x) - 9.4, z - 14) < 1.4, real: 8, cheer: 0.15, bodies: [...CIV, 'exec', 'writer'], raised: ['fist', 'cheer'], stances: ['idle', 'crossed', 'listen', 'behind', 'angry', 'idle2'] });
    S.spot('bow', 0, -29, 1.5, { r: 1.5, a: 0 }); S.L.arrive = { bow: [['evans', 'a2']] }; S.mark('a2', 2.2, -29.5, 0);
    S.L.surface = 'metal'; S.L.amb = 'sea'; S.L.speed = 1.3; S.cam('open', [40, 14, -70], [0, 4, 0], 50);
  },
  canal(S) {
    S.setMood('golden', { az: 62, el: 22, fog: 0.0007, fall: 0.003, sat: 1.08, cloud: 0.5, sun: '#ffdcb4', hor: '#d8c8b0', glowK: 0.25, fogC: '#a8b4b4', rays: 0.35 });
    // the cut runs along x; the watchers stand on the south bank
    const { bankD, siteAt } = WORKS, Y = 15;
    // distance outside the levelled observation post
    const pad = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - 10), Math.max(0, Math.abs(z - 105) - 7));
    const g = (x, z) => {
      const d = bankD(x, z); if (d < 0) return Math.max(-15, d * 0.6);
      const nat = smooth(20, 110, Math.hypot(x, (z - 80) * 0.7)), n = X.fbm(x * 0.02 + 5, z * 0.02, 3) - 0.5;
      // a rounded toe, a berm, then the long rise
      const toe = 3.2 * (1 - Math.exp(-d / 5)) * (1 - nat * 0.3);
      return toe + smooth(18 + n * 16, 56, d) * 11.8 * (1 - nat) + smooth(4, 100 + n * 60, d) * 16 * nat;
    };
    // stretches of fresh cutting where the canal is being widened
    const works = (x, z) => Math.max(siteAt(x, z, 30), smooth(0.5, 0.58, X.fbm(x * 0.005 + 3, z * 0.006)) * smooth(320, 200, bankD(x, z)) * smooth(60, 120, Math.abs(x)) * 0.8);
    X.land(S, {
      core: [-60, 60, 60, 150], mesh: [-200, -180, 240, 180], step: 5, ext: 2400, grow: 1.07, like: 'grass', reflect: true, water: 0, shore: 2.5,
      shape: () => {
        const soft = X.softForm('hills', 3);
        return (x, z) => {
          const d = bankD(x, z); let b = g(x, z);
          if (d > 0) {
            const st = siteAt(x, z, 22);
            if (d >= 12) {
              const f = soft(x, z, 1600, 0.2, 0.6), f2 = X.form('range', x, z, 3200, 0.5, 0.2);
              let up = smooth(50, 700, d) * (20 + 240 * f * f) + smooth(600, 2000, d) * 260 * f2;
              // benches left by the excavators
              const t = up / 12, terr = (Math.floor(t) + smooth(0.5, 1, t - Math.floor(t))) * 12;
              up += (terr - up) * 0.7 * works(x, z);
              b += up + smooth(14, 60, d) * (X.fbm(x * 0.04, z * 0.04) - 0.5) * 6 + smooth(6, 20, d) * (X.vn(x * 0.15, z * 0.15) - 0.5) * 0.8;
            }
            if (st > 0) b = X.lerp(b, WORKS.SITE_Y, st * smooth(2, 12, d));
            const p = pad(x, z);
            if (p < 40) b = X.lerp(Y, b, smooth(0, 34, p + (X.vn(x * 0.1, z * 0.1) - 0.5) * 8 * smooth(0, 8, p)));
          }
          return b;
        };
      },
      layers: [{ n: 'meadow', to: 0x4e6028, t: 4 }, { n: 'turf', to: 0x76703c }, { n: 'packed', to: 0x8a7050 }, { n: 'soil', to: 0x8e6a48, t: 6 }, { n: 'loesswall', to: 0x86704e, t: 14 }],
      cover: 0.3, slope: 0.6, canopy: 0.95, canopyC: 0x2a4018, far: { d0: 60, d1: 400, k: 8 }, strata: 0.6,
      paths: [new X.Path([[-80, 116], [-30, 113], [-12, 110], [0, 109], [14, 110], [30, 109], [80, 118]], 3.4, { ruts: 1 })],
      paint: (x, z, y, o) => { const p = pad(x, z) + (X.fbm(x * 0.3, z * 0.3) - 0.5) * 6; o[2] = smooth(2, -3, p) * 0.75; o[1] = Math.max(o[1], smooth(8, 3, Math.hypot(x, z - 104)) * 0.85); },
      vert: (x, z, y, ny, o, c) => { const d = bankD(x, z), w = works(x, z); o[1] = Math.max(w, smooth(3 + X.vn(x * 0.05, 2) * 7, 0.5, d) * 0.85, smooth(16, 10, Math.hypot(x, Math.abs(z) - 55))); o[3] = Math.max(w, smooth(30, 12, d), smooth(30, 10, pad(x, z))); },
    });
    S.water = { y: 0, amp: 0.1, deep: 0x1e2c1c, shallow: 0x4a5430, bed: 0x7a6440, murk: 0.5, chop: 0.8, scale: 1.6, flow: [0.4, 0.05], foam: 0.25, foamW: 1.0, refl: 1.1, scum: 0.25,
      map: { box: [-1600, -500, 1600, 500], depth: (x, z) => -g(x, z), shore: (x, z) => -bankD(x, z), max: 16, reach: 40 } };
    S.zone(-6, 100, 6, 108, Y); S.fieldY = Y;
    WORKS.canalWorks(S, Y);
    // keep the sight lines of the cameras and the pillars' swing clear
    const sight = (x, z) => (Math.abs(x) < 12 && Math.abs(z) < 95) || (z < 100 && z > 0 && Math.abs(x) < 10 + (100 - z) * 0.6) || pad(x, z) < 3 || Math.hypot(x - 10, z - 95) < 8 || Math.hypot(x - 150, z - 95) < 14 || (x > 50 && x < 130 && Math.abs(z - (80 - (120 - x) * 0.41)) < 14);
    const wood = (R) => { const q = R(); return q < 0.45 ? 'jungle' : q < 0.9 ? 'canopy' : 'palm'; };
    X.stand(S, 9000, [-1100, -800, 1100, 700], (R, x, z) => { const d = bankD(x, z); return d < 40 || (Math.abs(x) < 40 && z > 0 && z < 170) || works(x, z) > 0.35 ? null : wood(R); }, { s: [0.9, 1.6], from: [0, 104], cap: 10, near: 60, mid: 150, far: 300, seed: 3 });
    X.stand(S, 2600, [-450, -230, 450, 230], (R, x, z) => { const d = bankD(x, z); return d < 12 + X.vn(x * 0.03, 4) * 14 || sight(x, z) || (z > 0 && Math.abs(x) < 45 && z < 150) || works(x, z) > 0.4 ? null : R() < 0.12 ? 'palm' : R() < 0.3 ? 'jungle' : 'canopy'; }, { s: [0.6, 1.1], from: [0, 60], cap: 10, near: 120, mid: 170, far: 300, seed: 8 });
    X.stand(S, 1400, [-260, -130, 260, 170], (R, x, z) => { const d = bankD(x, z); return d < 7 || sight(x, z) || works(x, z) > 0.5 || (Math.abs(z - 112) < 3 && Math.abs(x) < 80) ? null : R() < 0.85 ? 'tropicbush' : 'palm'; }, { s: [1.0, 2.6], from: [0, 100], cap: 36, near: 30, mid: 80, far: 240, seed: 9 });
    X.cover(S, { box: [-50, 70, 50, 140], n: 26000, h: [0.3, 0.9], wide: 1.4, at: (x, z) => Math.max(smooth(-3, 4, pad(x, z) + (X.fbm(x * 0.3, z * 0.3) - 0.5) * 6), 0.5 * smooth(3, 7, Math.hypot(x, z - 104)) * X.patchy(0.4, 0.45, 0.6)(x, z)), c0: [0.9, 1.05, 0.8], c1: [1.3, 1.2, 0.8], fade: 90 });
    X.strew(S, 160, [-30, 85, 30, 130], (x, z, R, i) => { const y = S.land.h(x, z); if (pad(x, z) < 1) { if (X.away(S, x, z) > 0.3) X.stoneAt(S, R, x, y, z, R.range(0.05, 0.15)); return; } if (i % 4) fern(S.k, R, x, z, R.range(1, 1.8), y); else X.stoneAt(S, R, x, y, z, R.range(0.3, 0.9), { mat: 'mossrock' }); });
    S.prop('canopy', -3, 106, 0, undefined, { y: Y }); S.prop('trestle', -3, 106.5, 0, undefined, { y: Y }); S.on('radio', -3, Y + 0.83, 106.5); S.on('laptop', -3.6, Y + 0.76, 106.5, PI);
    S.prop('telescope', 3, 101, PI, undefined, { y: Y }); S.prop('fieldkit', 4.5, 106, 0.3, undefined, { y: Y });
    S.start(0.5, 102, N); S.mark('a', -1.3, 102.3);
    // the zither
    const P = [S.live('p1', 'pillar', 0, 2.5, 52, -E, undefined, 1.3), S.live('p2', 'pillar', 0, 2.5, -52, E, undefined, 1.3)];
    S.layer('zither', () => {}); S.layer('ship', () => {}); S.layer('cut', () => {}, { rate: 0.16 });
    const ship = S.live('ship', 'tanker', -700, 0, 0, E, undefined, 1, { shadow: false });
    let up = 0, sx = -700;
    // the sight rides on the foremast as it comes up to the wires and passes through
    frame(S, 'ship', 0, 18, 0, 110, 45, PI, { pan: true });
    S.cam('track', [150, 42, 95], [0, 18, 0], 34); S.cam('ship', [-60, 16, 40], [-230, 16, 0], 34);
    S.cam('zither', [-85, 20, 30], [0, 15, -2], 55); S.cam('cut', [10, 50, 95], [150, 6, -10], 52);
    let wires = null, cutShip = null, wake = null, shown = -1; const R = rng(5);
    S.after(() => {
      cutShip = slicedShip(S, ship.obj, S.dens < 0.7 ? 14 : 24); cutShip.root.visible = false; S.add(cutShip.root);
      // foam trailing from the hull
      const wm = shader(S, `uniform float uA; void main(){ vec2 p = vU * 2. - 1.; float w = mix(.25, 1., vU.y);
        float n = texture2D(tN, vec2(p.x * 1.5, vU.y * 3. - uTime * .08)).r, n2 = texture2D(tN, vec2(p.x * 5., vU.y * 9. - uTime * .15)).g;
        float body = smoothstep(w, w * .2, abs(p.x)) * (1. - vU.y) * smoothstep(0., .25, vU.y);
        gl_FragColor = vec4(vec3(.7, .66, .6), body * smoothstep(.62, .9, n * .6 + n2 * .6) * uA); }`, { uA: { value: 0.6 } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
      wake = S.add(fxMesh(new THREE.PlaneGeometry(90, 260).rotateX(-PI / 2).translate(0, 0, -150), wm, 2));
      const m = shader(S, `uniform vec3 uW; void main(){ float r = vU.y * 20., i = floor(r), d = abs(fract(r) - .5), fw = fwidth(r);
        float line = smoothstep(.03 + fw, .0, d) * clamp(.1 / (fw + .08), .2, 1.);
        float on = step(fract(i * .618), uW.x), glint = .55 + .45 * sin(vU.x * 9. - uTime * 1.5 + i * 1.7);
        gl_FragColor = vec4(vec3(1., .93, .8) * line * on * (glint * uW.y + uW.z * 2. * (.5 + .5 * sin(vU.x * 3.14))), 1.); }`, { uW: { value: new THREE.Vector3() } }, { ...ADD, side: THREE.DoubleSide });
      wires = S.add(fxMesh(new THREE.PlaneGeometry(102, 28).translate(0, 14, 0).rotateY(PI / 2), m)); wires.position.y = 4;
    });
    S.tick((dt, t, cam, fx, G) => {
      const B = G?.beat; let want = S.layers.zither.on ? 1 : 0;
      if (B?.k === 'zither') want = 1;
      up = damp(up, want, 2.5, dt); S.pluck = damp(S.pluck || 0, 0, 2.5, dt);
      for (const p of P) p.obj.rotation.x = -(1 - up) * 1.5;
      if (wires) { wires.visible = up > 0.9; wires.material.uniforms.uW.value.set(B?.k === 'zither' ? 0.2 + B.prog * 0.8 : 1, B?.k === 'zither' ? 1.5 : 0.35, S.pluck); }
      const on = S.layers.ship.on; ship.obj.visible = on; if (wake) wake.visible = on;
      if (!on) { sx = -700; if (cutShip) cutShip.root.visible = false; return; }
      const cut = S.lv('cut');
      let goal = -230; if (B?.k === 'track') goal = -85 + B.motes[0].x * 110; else if (S.passed || cut > 0) goal = 20;
      if (B?.k === 'track') S.passed = true; else if (G && !S.passed) S.passed = G.scene.beats.slice(0, G.index).some(b => b.k === 'track');
      if (cut > 0) sx = 110 + 30 * (1 - (1 - cut) ** 2);
      else sx = Math.abs(goal - sx) > 120 || (B?.k === 'track' && B.t < 0.3) ? goal : damp(sx, goal, B?.k === 'track' ? 8 : 0.5, dt);
      // the bow slews into the far bank, then the slices fan out behind it
      const slew = smooth(0, 0.4, cut), spread = smooth(0.12, 1, cut);
      const O = cut > 0 && cutShip ? cutShip.root : ship.obj;
      if (cutShip) { cutShip.root.visible = cut > 0; ship.obj.visible = cut <= 0; if (cut > 0 && cut !== shown) { shown = cut; cutShip.fan(spread); } }
      O.position.set(sx, 0, -slew * 26); O.rotation.y = E + slew * 0.12;
      if (wake) { wake.position.set(sx + spread * 30, 0.15, -slew * 12); wake.rotation.y = E; wake.scale.x = 1 + spread * 0.6; wake.material.uniforms.uA.value = 0.4 + (cut > 0 && cut < 1 ? 0.3 : 0); }
      if (fx && cut > 0.05 && cut < 0.95) {
        if (R() < dt * 14) fx.puff(sx + 60 + R() * 90, 1, -44 + R() * 30, 1, { col: 0xc8c0b4, size: 5, sp: 6, life: 2, a: 0.25, up: 7 });
        if (R() < dt * 20) for (let i = 0; i < 6; i++) fx.emit({ x: sx - 60 + R() * 150, y: 3 + R() * 8, z: -25 + R() * 40, vx: (R() - 0.3) * 30, vy: R() * 18, vz: (R() - 0.5) * 30, life: 0.5 + R() * 0.5, size: 0.7, col: 0xffa040, gain: 6, grav: 25, stretch: 0.04 });
      }
      if (fx && cut > 0.4 && R() < dt * 4) fx.puff(sx + 20 + R() * 80, 8, -20 + R() * 25, 1, { col: 0x3a3632, size: 7, sp: 2, life: 7, a: 0.22, up: 8, grow: 3.5 });
    });
    S.L.amb = 'forest'; S.cam('open', [120, 45, 80], [-100, 5, -10], 50);
  },
  highway(S) {
    S.setMood('golden', { az: 200, el: 16, fog: 0.0009, fogC: '#b0aaa0' });
    X.land(S, { core: [-40, -700, 40, -600], mesh: [-60, -1400, 60, 200], step: 8, ext: 1500, grow: 1.15, like: 'drygrass', layers: ['turf', 'meadow', 'packed', { n: 'turf', to: 0xa08a50 }, 'rock'],
      shape: () => (x, z) => -0.05 - smooth(9, 13, Math.abs(x)) * smooth(20, 14, Math.abs(x)) * 0.8 + smooth(80, 900, -x) * 260 * X.form('range', x, z, 2600) * smooth(-100, -900, z),
      vert: (x, z, y, ny, o) => { const q = X.vn(Math.floor(x / 90) * 3.7 + 0.5, Math.floor(z / 130) * 5.1 + 0.5); if (Math.abs(x) > 24 && y < 20) { o[1] = q > 0.5 ? 1 : 0; o[0] = q > 0.5 ? 0 : 1; } } });
    S.k.floor('asphalt', 0xaaaaaa, 0, 0, -600, 16, 1600);
    for (let z = 100; z > -1300; z -= 12) for (const x of [-2, 2]) S.k.floor('matte', 0xcccccc, x, 0.01, z, 0.15, 5);
    for (const s of [-1, 1]) { S.k.floor('matte', 0xcccccc, s * 7.2, 0.01, -600, 0.2, 1600); S.k.box('metal', 0x999999, s * 9, 0.5, -600, 0.1, 0.3, 1600, { raw: true }); }
    S.zone(-8, -1300, 8, 20); S.L.track = { x: 0, z: 0, a: PI }; S.start(0, 0, N);
    X.later(S, () => { // poplar shelterbelts line the expressway
      const R = rng(4);
      for (let z = 100; z > -1400; z -= 7) for (const s of [-1, 1]) for (let r = 0; r < (S.k.lo ? 1 : 2); r++) if (R() > 0.1) X.plant(S.k, 'poplar', s * (17 + r * 5) + R.range(-0.5, 0.5), -0.3, z + r * 3, { s: R.range(0.9, 1.2), R, lod: r || S.k.lo ? 3 : 1 });
      for (let i = 0; i < 500; i++) { const x = (R() < 0.5 ? -1 : 1) * R.range(60, 500), z = R.range(-1500, 100); X.plant(S.k, R.pick(['poplar', 'elm']), x, S.land.h(x, z) - 0.5, z, { s: 1.4, R, lod: 3 }); }
    });
    skyline(S, 0, 150, 120, 450, 50, { h0: 30, h1: 120, arc: [-1.6, 1.6] });
    SET.expressway(S);
    S.need.add('lorry'); S.need.add('veh');
    S.L.amb = 'wind'; S.cam('open', [8, 3, 12], [0, 1, -10], 50);
  },
  wheat(S) {
    S.setMood('golden', { az: 215, el: 20, fog: 0.0009, fall: 0.006, sun: '#ffdcb0', hor: '#d8c8b0', glowK: 0.25, fogC: '#b8b4ac', rays: 0.4, sat: 1.0 });
    S.zone(-14, -30, 14, 10);
    const path = new X.Path([[0.3, 11], [0.7, 5], [0, 0], [-1.3, -10], [-1.4, -20], [-1, -25]], 1.7, { soft: 0.6 });
    // 1 where wheat stands
    const crop = (x, z) => {
      const edgeN = (X.vn(x * 0.3, 1) - 0.5) * 0.8;
      let a = smooth(8.6, 7.6, z + edgeN) + smooth(19.5, 20.5, z - edgeN);
      a *= smooth(0.7, 1.5, path.dist(x, z) + edgeN * 0.5) * smooth(2.6, 3.8, Math.hypot(x, z - 5) + edgeN) * smooth(2.2, 3.4, Math.hypot(x + 1, z + 22.5) + edgeN);
      // balks between holdings and a farm track
      const bx = Math.abs(((x + 60) % 120 + 120) % 120 - 60), bz = Math.abs(((z + 110) % 160 + 160) % 160 - 80);
      return Math.min(1, a) * (1 - WORKS.reaped(x, z)) * smooth(0.8, 2, 60 - bx) * (z < -60 ? smooth(1.5, 3, bz) : 1);
    };
    const G = X.land(S, {
      id: 'wheat', core: [-60, -80, 60, 40], step: 2, ext: 2200, grow: 1.12, like: 'drygrass',
      shape: () => (x, z) => { const d = X.away(S, x, z), r = Math.hypot(x, z); return smooth(5, 60, d) * smooth(6, 20, Math.abs(z - 14)) * ((X.fbm(x * 0.01, z * 0.01) - 0.5) * 3) + smooth(700, 2000, r) * smooth(0, -800, x - 400) * 220 * X.form('range', x, z, 3000); },
      layers: ['turf', 'meadow', { n: 'packed', to: 0x8a7458 }, { n: 'turf', to: 0xa88a48, t: 5 }, 'rock'], cover: 0.35, paths: [path],
      paint: (x, z, y, o) => { o[2] = Math.max(crop(x, z), WORKS.reaped(x, z) * 0.8); o[3] = crop(x, z) * 0.45; o[1] = Math.max(o[1], smooth(6.5, 4.5, Math.abs(z - 14)) * 0.8); },
      vert: (x, z, y, ny, o, c) => {
        // a patchwork of holdings running to the horizon
        const i = Math.floor((x + 60) / 120), j = Math.floor((z + 110) / 160), q = X.vn(i * 7.3 + 0.5, j * 3.1 + 0.5);
        const far = smooth(500, 900, Math.hypot(x, z));
        o[1] = (Math.abs(z - 14) < 6 ? 0 : q > 0.62 && (Math.abs(i) > 0 || j < -1) ? 0.1 : 1) * (1 - far);
        o[0] = 0.8; if (o[1] < 0.5 && Math.abs(z - 14) > 8) c.setRGB(0.8, 1.0, 0.7);
      },
      glsl: `{ // drill rows and the slow waves of the wind over the crop
        float rows = sin(lp.x * 12.0) * 0.5 + 0.5, fine = texture2D(tNoise, lp * vec2(1.7, 0.9)).g;
        float wave = sin(lp.x * 0.08 + lp.y * 0.05 - uTime * 1.2 + n2.r * 8.0) * 0.5 + 0.5;
        col *= mix(1.0, (0.8 + 0.25 * mix(rows, 0.5, lFar) ) * (0.75 + 0.5 * fine) * (0.92 + 0.16 * wave), wD); }`,
    });
    S.k.box('asphalt', 0xaaaaaa, 0, -0.3, 14, 1600, 0.32, 8, { raw: true });
    SET.road(S, 14, 8, { x0: -800, x1: 800, y: 0.025, lanes: 2, kerb: false });
    WORKS.harvest(S);
    S.prop('santana', -5, 11.5, E, undefined, { solid: false });
    const vary = (x, z) => smooth(0.35, 0.65, X.fbm(x * 0.06, z * 0.06, 3));
    // wind has laid the crop flat in places
    const laid = (x, z) => smooth(0.6, 0.7, X.fbm(x * 0.11 + 8, z * 0.11, 2)) * smooth(4, 8, path.dist(x, z));
    const tall = (x, z, d) => (0.7 + 0.3 * d) * (0.88 + 0.24 * X.vn(x * 0.25, z * 0.25)) * (1 - 0.55 * laid(x, z));
    const W0 = { grid: true, cell: X.CELL.wheat, c0: [0.85, 0.86, 0.68], c1: [1.3, 1.14, 0.9], vary, size: tall };
    const inner = (x, z) => Math.abs(x) < 9 && z > -32;
    X.meadow(S, { ...W0, box: [-9, -32, 9, 9], n: 9000, h: [0.85, 1.1], aspect: 1.1, at: crop, fade: 60, wind: 1.3, chunk: 16 });
    X.meadow(S, { ...W0, box: [-28, -50, 28, 9], n: 13000, h: [0.85, 1.1], aspect: 1.5, cards: 2, at: (x, z) => (inner(x, z) ? 0 : crop(x, z)), fade: 80, wind: 1.3, chunk: 28, seed: 4 });
    X.meadow(S, { ...W0, box: [-110, -170, 110, 9], n: 16000, h: [0.9, 1.15], aspect: 2.8, cards: 2, at: (x, z) => (Math.abs(x) < 27 && z > -49 ? 0 : crop(x, z)), fade: 200, chunk: 80, seed: 6 });
    X.meadow(S, { ...W0, box: [-90, 19, 90, 90], n: 6000, h: [0.9, 1.15], aspect: 2.8, cards: 2, at: crop, fade: 160, chunk: 90, seed: 7 });
    // weeds along the path and the headland
    X.cover(S, { box: [-20, -30, 20, 10], n: 2500, cell: X.CELL.weeds, h: [0.2, 0.45], at: (x, z) => { const c = crop(x, z); return c > 0.05 && c < 0.8 ? 0.8 : 0; }, seed: 11 });
    X.cover(S, { box: [-50, 7, 50, 21], n: 5000, h: [0.2, 0.45], wide: 1.4, at: (x, z) => (Math.abs(z - 14) < 4.3 ? 0 : 0.8) });
    // shelterbelts of poplar along the field boundaries, a village in the haze
    X.later(S, () => {
      const R = rng(3), k = S.k, g = G.h;
      const row = (x0, z0, x1, z1, gap) => { const n = Math.floor(Math.hypot(x1 - x0, z1 - z0) / gap); for (let i = 0; i <= n; i++) { if (R() < 0.08) continue; const x = X.lerp(x0, x1, i / n) + R.range(-0.5, 0.5), z = X.lerp(z0, z1, i / n) + R.range(-0.5, 0.5), d = Math.hypot(x, z); X.plant(k, R() < 0.9 ? 'poplar' : 'willow', x, g(x, z) - 0.2, z, { s: R.range(0.9, 1.25), R, lod: d < 125 ? 2 : 3 }); } };
      row(-500, -110, 500, -110, 5); row(-60, -110, -60, -600, 7); row(60, -110, 60, -600, 7); row(-180, -110, -180, -600, 9); row(180, -110, 180, -600, 9); row(-600, -270, 600, -270, 9); row(-600, -430, 600, -430, 12);
      row(-500, 60, -60, 60, 8); row(60, 130, 500, 130, 8); row(-180, 20, -180, 400, 9);
      for (let i = 0; i < 40; i++) { const x = R.range(-260, -150), z = R.range(-230, -170); if (i < 16) A.farmhouse(k, x, g(x, z), z, R.range(-0.1, 0.1), { w: 9, d: 5, wall: 'brick', wc: 0xd0c0b0, seed: i }); else X.plant(k, 'elm', x, g(x, z), z, { s: 1.3, R, lod: 3 }); }
      // concrete poles and sagging wires beside the road
      for (let x = -400; x <= 400; x += 40) {
        k.cyl('concrete', 0x999999, x, 0, 20.5, 0.16, 9, { r2: 0.1, n: 8 }); k.box('metal', 0x555555, x, 8.2, 20.5, 0.1, 0.1, 1.8, { skip: '' });
        for (const o of [-0.8, 0, 0.8]) { k.cyl('satin', 0xdddddd, x, 8.3, 20.5 + o, 0.05, 0.18, { n: 6 }); if (x < 400 && Math.abs(x) < 250) for (let i = 0; i < 8; i++) { const P = t => [x + 40 * t, 8.45 - Math.sin(t * PI) * 0.9, 20.5 + o]; k.rod('matte', 0x222222, P(i / 8), P(i / 8 + 0.125), 0.015, 3); } }
      }
    });
    S.layer('swarm', () => {}, { rate: 0.3 });
    swarm(S, 12000, { c: 0x2e2210, size: 0.05, spread: [16, 5, 16], at: [0, 4.5, 0], speed: 3, layer: 'swarm', follow: true, clear: 1.8 });
    swarm(S, 14000, { c: 0x2a2012, size: 0.55, spread: [170, 34, 50], at: [-20, 45, -170], speed: 1, layer: 'swarm', bands: 0.85 });
    swarm(S, 5000, { c: 0x2e2210, size: 0.16, spread: [60, 16, 30], at: [-10, 18, -85], speed: 1.5, layer: 'swarm', bands: 0.6, clear: 20 });
    swarm(S, 600, { c: 0x3a2a14, size: 0.035, spread: [14, 1, 14], at: [0, 1, 0], speed: 2, follow: true, clear: 1.2 });
    S.start(0.5, 6, N); S.mark('a', -1, 4.6); S.mark('b', 1.8, 4.4);
    S.spot('field', -1, -22, 1.5, { r: 2.5, a: N });
    S.L.arrive = { field: [['shi', 'a2'], ['ding', 'b2']] }; S.cam('swarm', [1.0, 1.4, -15.5], [-10, 14, -80], 60); S.mark('a2', -2.6, -23); S.mark('b2', 0.8, -23.2);
    S.L.surface = 'soft'; S.L.amb = 'wind'; S.cam('open', [8, 2.5, 16], [-2, 1.5, -10], 50);
  },
};
